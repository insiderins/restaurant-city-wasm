/* shop.js — panel shop asli (ItemChooserScene, cid 2098) untuk rc-lite-wasm.
 *
 * Menggantikan panel HTML `#rc-panel` dengan chrome dari SWF asli:
 *   ItemChoosePanel (cid 67)        latar 640x298
 *   ButtonInventory/NewItems/ShopItems/CashItems (71/74/77/156)  4 tab atas
 *   ItemButton (cid 152) x10        slot mc_item0..9 (tf_cost, tf_count, mc_level/tf_level)
 *   Arrow (43) / ArrowRight (58)    halaman item
 *
 * Posisi tiap instans diambil dari matriks asli ItemChooserScene lewat
 * tools/gen-shop-layout.py -> assets/shop-layout.json (bukan tebakan).
 *
 * Isi slot memakai data nyata remake (RRC.ING, RRC.REC, RC_SIM.sim.state),
 * karena katalog furnitur berharga milik versi asli tidak ikut terbawa SWF.
 *
 * API: window.RC_SHOP.mount(host) -> { open, close, toggle, state }
 */
(() => {
  const LAYOUT_URL = 'assets/shop-layout.json';
  const ING_COIN = 10;          // harga bahan di remake: price x 10 (Tomato=10)
  const PAGE = 10;

  // empat tab atas: nama instance -> kelas + label
  const TABS = [
    { key: 'own', cls: 'ButtonInventory', label: 'Inventory' },
    { key: 'new', cls: 'ButtonNewItems', label: 'New' },
    { key: 'shop', cls: 'ButtonShopItems', label: 'Shop' },
    { key: 'cash', cls: 'ButtonCashItems', label: 'Cash' },
  ];

  /* 11 tombol kategori asli di ItemChooserScene. Tujuh di antaranya tidak
   * diekspor sebagai kelas, tapi cid-nya tetap ada di characters -> dirender
   * lewat key "game_asset:<cid>" (resolver wasm memakai key apa adanya). */
  const CATS = [
    { name: 'tabChair', label: 'Kursi', cat: 'chair' },
    { name: 'tabTable', label: 'Meja', cat: 'table' },
    { name: 'tabDoor', label: 'Pintu', cat: 'door' },
    { name: 'tabWallDecoration', label: 'Hiasan Dinding', cat: 'walldecoration' },
    { name: 'tabDecor', label: 'Dekorasi', cat: 'decor' },
    { name: 'tabFloorTile', label: 'Lantai', cat: 'floortile' },
    { name: 'tabWallpaper', label: 'Wallpaper', cat: 'wallpaper' },
    { name: 'tabFunctional', label: 'Fungsional', cat: 'functional' },
    { name: 'tabOutdoor', label: 'Outdoor', cat: 'outdoor' },
    { name: 'tabKitchen', label: 'Dapur', cat: 'kitchen' },
    { name: 'tabAward', label: 'Penghargaan', cat: 'award' },
  ];

  /* nama kelas furniture asli -> kategori tombol. Dipakai hanya untuk tab
   * "own" (isi nyata: item milik pemain), supaya filter tidak mengarang data. */
  const CAT_RULES = [
    ['award', /award|trophy|medal/i],
    ['chair', /chair|stool|bench|sofa|seat/i],
    ['table', /table|desk|countertop/i],
    ['door', /door|saloon|gate/i],
    ['kitchen', /stove|oven|counter|sink|fridge|freezer|kitchen|grill|fryer|hood|rack/i],
    ['wallpaper', /wallpaper|wall ?paper/i],
    ['floortile', /floor|tile|carpet|rug/i],
    ['outdoor', /outdoor|garden|tree|bush|fence|patio|umbrella/i],
    ['functional', /functional|sign|bin|trash|register|cash|machine|menu/i],
    ['walldecoration', /painting|picture|clock|mirror|poster|wall ?art/i],
    ['decor', /lamp|plant|flower|vase|decor|light|rug|curtain/i],
  ];
  function catOf(name) {
    for (const [cat, re] of CAT_RULES) if (re.test(name)) return cat;
    return 'decor';
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function when(fn, ms = 120000) {
    return new Promise((res, rej) => {
      const t0 = performance.now();
      (function poll() {
        let v = null;
        try { v = fn(); } catch { v = null; }
        if (v) return res(v);
        if (performance.now() - t0 > ms) return rej(new Error('timeout wasm siap'));
        setTimeout(poll, 50);
      })();
    });
  }

  /* satu kelas + frame -> canvas RGBA via jalur atlas (sama seperti katalog) */
  function tileOf(key, frame, size) {
    const line = (tx, ty) => `${key};${tx.toFixed(2)};${ty.toFixed(2)};1;1;${frame}`;
    const bb = window.__rcBox(line(0, 0));
    if (!bb || !(bb[4] > 0)) return null;
    const [x0, y0, x1, y1, tris] = bb;
    const w = Math.max(1, Math.ceil(x1 - x0)), h = Math.max(1, Math.ceil(y1 - y0));
    if (w > size || h > size) throw new Error(`tile ${key} ${w}x${h} > atlas ${size}`);
    const px = window.__rcAtlas(line(-x0, -y0), size);
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    const img = g.createImageData(w, h);
    let ink = 0;
    for (let y = 0; y < h; y++) {
      const s0 = y * size * 4;
      img.data.set(px.subarray(s0, s0 + w * 4), y * w * 4);
      for (let x = 0; x < w; x++) if (px[s0 + x * 4 + 3] > 8) ink++;
    }
    g.putImageData(img, 0, 0);
    return { cv, ink, tris, x0, y0, w, h };
  }

  let layoutPromise = null;
  function loadLayout() {
    layoutPromise = layoutPromise || fetch(LAYOUT_URL).then((r) => {
      if (!r.ok) throw new Error(`layout ${r.status}`);
      return r.json();
    }).then((j) => j.scenes.shop);
    return layoutPromise;
  }

  /* Halaman game memuat indoor_asset saja; chrome shop ada di game_asset.
   * Registrasi lazy (pola avatar-atlas.js) supaya gameplay biasa tidak menanggung
   * biaya parse library game_asset. Kalau sudah terdaftar (halaman lab), dilewati. */
  async function ensureLib() {
    const ready = () => {
      try {
        const bb = window.__rcBox && window.__rcBox('ItemChoosePanel;0;0;1;1;0');
        return !!(bb && bb[4] > 0);
      } catch { return false; }
    };
    if (ready()) return;
    if (!window.__rcAddLib || !window.__rcAddPack) {
      throw new Error('host wasm tidak punya __rcAddLib/__rcAddPack');
    }
    await window.__rcAddPack('game_asset');
    await window.__rcAddLib('game_asset');
    try { await window.__rcLoadTex?.('game_asset'); } catch { /* vektor saja tetap jalan */ }
    if (!ready()) throw new Error('game_asset terdaftar tapi ItemChoosePanel tetap kosong');
  }

  /* ---- isi slot: data nyata remake ---- */
  function itemsFor(tab, cat) {
    const st = window.RC_SIM?.sim?.state || null;
    if (tab === 'shop') {
      return (window.RRC?.ING || []).map(([name, price]) => ({
        name, cost: price * ING_COIN, count: st?.ingredients?.[name] || 0, buy: name,
      }));
    }
    if (tab === 'own') {
      // furnitur milik pemain, dipisah terpasang vs gudang: klik item gudang =
      // letakkan (sim.restoreItem), klik item terpasang = simpan ke gudang.
      const by = new Map();
      const add = (it, where) => {
        let r = by.get(it.name);
        if (!r) by.set(it.name, r = { name: it.name, count: 0, placed: 0, stored: 0, cost: 0, placedIds: [], storedIds: [] });
        r.count++; r[where]++;
        (where === 'stored' ? r.storedIds : r.placedIds).push(it.id);
      };
      for (const it of (st?.items || [])) if (it && it.name) add(it, 'placed');
      for (const it of (st?.inventory || [])) if (it && it.name) add(it, 'stored');
      const rows = [...by.values()];
      // filter kategori hanya di tab own: isinya item nyata milik pemain,
      // diklasifikasi dari nama kelas furnitur SWF (bukan data karangan)
      return cat ? rows.filter((r) => catOf(r.name) === cat) : rows;
    }
    if (tab === 'new') {
      return (window.RRC?.REC || []).map((r) => ({
        name: String(r[0]).replace(/&amp;/g, '&'), level: r[2] || 1, cost: 0,
        ings: (r[1] || []).map(([n, q]) => `${n} x${q}`).join(', '),
      }));
    }
    // cash: paket dari kontrak server asli (GET /api/cash/tienda). Tanpa server,
    // RC_CASH.packs() kosong dan tab menampilkan status jujur, bukan item karangan.
    return (window.RC_CASH?.packs() || []).map((p) => ({
      name: p.name, cost: p.usd, cur: 'cash', cash: p.cash, coins: p.coins,
      packId: p.id, count: 0,
    }));
  }

  async function mount(host) {
    const scene = await loadLayout();
    await when(() => window.__rcAtlas && window.__rcBox);
    await ensureLib();
    try {
      await Promise.all(['16px Huggable', '20px Huggable'].map((f) => document.fonts.load(f)));
      await document.fonts.ready;
    } catch { /* font fallback tetap jalan */ }

    const B = scene.bounds;                 // [x0, y0, w, h] = [0,-298,640,298]
    const tiles = new Map();
    const tile = (key, frame, size = 512) => {
      const k = `${key}|${frame}`;
      if (!tiles.has(k)) tiles.set(k, tileOf(key, frame, size));
      return tiles.get(k);
    };

    // siapkan semua aset yang dipakai (gagal cepat kalau ada kelas tidak terdaftar)
    const bg = tile('ItemChoosePanel', 0, 1024);
    if (!bg) throw new Error('ItemChoosePanel tidak punya geometri');
    const tabTiles = {};
    for (const t of TABS) tabTiles[t.key] = [0, 1, 2].map((f) => tile(t.cls, f, 256));
    const itemTiles = [0, 1, 2].map((f) => tile('ItemButton', f, 512));
    // tombol jual asli dari ItemChooserScene: SellItem (cid 130), 3 state
    const sellInst = scene.instances.find((i) => i.cls === 'SellItem') || null;
    const sellTiles = sellInst
      ? [0, 1, 2].map((f) => tile(sellInst.key || sellInst.cls, f, 256)) : [];
    const arrowL = [0, 1].map((f) => tile('Arrow', f, 256));
    const arrowR = [0, 1].map((f) => tile('ArrowRight', f, 256));
    // deret kategori asli (11 tombol, semuanya 4 state up/over/down/selected)
    const catInsts = scene.instances
      .filter((i) => CATS.some((c) => c.name === i.name))
      .map((i) => ({ ...i, cat: (CATS.find((c) => c.name === i.name) || {}) }))
      .sort((a, b) => (a.depth || 0) - (b.depth || 0));
    const catTiles = new Map();
    for (const inst of catInsts) {
      const n = Math.max(1, Math.min(4, inst.states || 1));
      const arr = [];
      for (let f = 0; f < n; f++) {
        let t = null;
        try { t = tile(inst.key, f, 256); } catch { t = null; }
        arr.push(t);
      }
      catTiles.set(inst.name, arr);
    }

    const cv = document.createElement('canvas');
    cv.id = 'rc-shop-canvas';
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;' +
      'z-index:60;cursor:pointer;background:rgba(6,8,10,.55)';
    (host || document.body).append(cv);
    const g = cv.getContext('2d');

    const S = { open: false, tab: 'shop', page: 0, pick: -1, hover: -1, bought: 0, drawn: 0, cat: null,
      cashNote: '',
      sellMode: false, sold: 0, lastSell: null, refused: 0 };
    let W = 1, H = 1, DPR = 1;
    function size() {
      DPR = Math.min(2, devicePixelRatio || 1);
      W = innerWidth; H = innerHeight;
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    addEventListener('resize', size); size();

    function fit() {
      const s = Math.max(0.3, Math.min((W * 0.94) / B[2], (H * 0.9) / B[3], 1.6));
      return { s, ox: (W - B[2] * s) / 2, oy: (H - B[3] * s) / 2 };
    }
    const sx = (x, L) => L.ox + (x - B[0]) * L.s;
    const sy = (y, L) => L.oy + (y - B[1]) * L.s;

    // instans statis diurutkan per depth (SWF menumpuk dari depth kecil)
    const isCat = (i) => CATS.some((c) => c.name === i.name);
    const statics = scene.instances
      .filter((i) => (i.cls === 'ItemChoosePanel') || (i.cls && i.name !== null && !isCat(i)))
      .sort((a, b) => (a.depth || 0) - (b.depth || 0));

    const slots = scene.instances
      .filter((i) => /^mc_item\d+$/.test(i.name || ''))
      .sort((a, b) => Number(a.name.slice(7)) - Number(b.name.slice(7)));

    function items() { return itemsFor(S.tab, S.cat); }
    function pageCount() { return Math.max(1, Math.ceil(items().length / PAGE)); }

    const slotRect = (inst, L) => {
      const [x0, y0, w, h] = inst.bbox;
      return { x: sx(inst.tx + x0, L), y: sy(inst.ty + y0, L), w: w * L.s, h: h * L.s };
    };
    const tabRect = (inst, L) => {
      const [x0, y0, w, h] = inst.bbox;
      return { x: sx(inst.tx + x0, L), y: sy(inst.ty + y0, L), w: w * L.s, h: h * L.s };
    };
    // tombol kategori tanpa bbox katalog: rect dihitung dari hasil __rcBox
    const tileRect = (inst, t, L) => ({
      x: sx(inst.tx + t.x0, L), y: sy(inst.ty + t.y0, L), w: t.w * L.s, h: t.h * L.s,
    });
    const catRect = (inst, L) => {
      const arr = (catTiles.get(inst.name) || []).filter(Boolean);
      return arr.length ? tileRect(inst, arr[0], L) : null;
    };

    const txt = (t) => t && window.RCTextLayer ? window.RCTextLayer.draw(g, [t], 0, 0, 1) : 0;

    function drawSlotText(inst, L, item, hot) {
      const RL = window.RCTextLayer;
      if (!RL || !item) return;
      const ox = sx(inst.tx, L), oy = sy(inst.ty, L);
      const u = L.s;
      const face = 'Fontdinerdotcom Huggable';
      // tf_cost di (-53,18) ukuran 107.9 x 20.55, font 16
      if (item.cost > 0) {
        // cash = harga uang nyata (USD) dari server; koin = harga main (GP/koin)
        const price = item.cur === 'cash'
          ? `$${Number(item.cost).toFixed(2)}`
          : `$${item.cost.toLocaleString('en-US')}`;
        RL.draw(g, [{ s: price, x: -53, y: 18, w: 107.9,
          h: 20.55, face, size: 16, color: item.cur === 'cash' ? '#ffe6a8'
            : (item.cost <= coins() ? '#ffffff' : '#ff6b6b'), align: 'center' }], ox, oy, u);
      }
      // tf_count di (30,-45) ukuran 31.95 x 20.55
      if (item.count > 0) {
        RL.draw(g, [{ s: String(item.count), x: 30, y: -45, w: 31.95, h: 20.55,
          face, size: 16, color: '#ffffff', align: 'left' }], ox, oy, u);
      }
      // mc_level (-52.7,-52.75) + tf_level (3.7,28.5) font 20
      if (item.level > 0) {
        RL.draw(g, [{ s: String(item.level), x: 3.7, y: 28.5, w: 38, h: 25.2,
          face, size: 20, color: '#ffffff', align: 'center' }], sx(inst.tx - 52.7, L), sy(inst.ty - 52.75, L), u);
      }
      // nama item sebagai chrome (aset asli tidak membawa label furnitur)
      const nm = item.name.length > 16 ? `${item.name.slice(0, 15)}…` : item.name;
      g.font = `${Math.round(12 * u)}px ${RL.faceOf(face)}`;
      g.fillStyle = hot ? '#0d1216' : '#dfe9f1';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      // slot asli tidak membawa label furnitur, jadi nama ditaruh di pita atas slot
      // (tf_cost ada di y +18, tf_count di y -45 -> nama di -14 tidak bertumpuk)
      g.fillText(nm, ox, oy - 14 * u);
    }

    function coins() { return window.RC_SIM?.sim?.state?.coins ?? 0; }

    // tab cash = dialog toko cash asli (RC_CASH). Tanpa server /api/cash,
    // dialog tidak dibuka dan status di pita panel menyatakan alasannya.
    function openCash(packId) {
      const R = window.RC_CASH;
      if (!R) { S.cashNote = 'modul cash tidak dimuat'; return; }
      Promise.resolve(R.open(() => {
        S.cashNote = 'katalog cash dihitung server (GET /api/cash/tienda) · offline';
      })).then((ok) => {
        if (!ok) return;
        S.cashNote = 'toko cash dari server';
        if (packId) R.select?.(packId);
      }).catch(() => { S.cashNote = 'gagal memuat toko cash'; });
    }

    function draw() {
      if (!S.open) { cv.style.display = 'none'; return; }
      cv.style.display = 'block';
      const L = fit();
      g.clearRect(0, 0, W, H);
      g.fillStyle = 'rgba(6,8,10,.55)';
      g.fillRect(0, 0, W, H);

      // latar panel + chrome statis (tab, panah, kategori)
      const bgR = { x: sx(bg.x0, L), y: sy(-240.6 + bg.y0, L), w: bg.w * L.s, h: bg.h * L.s };
      g.drawImage(bg.cv, bgR.x, bgR.y, bgR.w, bgR.h);

      for (const inst of statics) {
        if (inst.cls === 'ItemChoosePanel') continue;
        if (/^mc_item\d+$/.test(inst.name || '')) continue;
        let img = null;
        const tabRec = TABS.find((t) => inst.cls === t.cls);
        if (tabRec) {
          const on = S.tab === tabRec.key;
          const hot = S.hover === -100 - TABS.indexOf(tabRec);
          img = tabTiles[tabRec.key][on ? 2 : hot ? 1 : 0];
        } else if (inst.cls === 'Arrow') img = arrowL[S.hover === -1 ? 0 : 1] || arrowL[0];
        else if (inst.cls === 'ArrowRight') img = arrowR[S.hover === -2 ? 0 : 1] || arrowR[0];
        else if (inst.cls === 'SellItem') {
          // state down dipakai sebagai penanda mode jual aktif (state asli, bukan
          // warna karangan); mode jual hanya bermakna di tab own
          const live = S.tab === 'own' && !!window.RC_SCENARIO_SELL?.enabled;
          const idx = S.sellMode ? 2 : (live && S.hover === -400 ? 1 : 0);
          img = sellTiles[idx] || sellTiles[0];
          S.sellLive = live;
        }
        if (!img) continue;
        const t = tabRect(inst, L);
        g.drawImage(img.cv, t.x, t.y, t.w, t.h);
      }

      // deret 11 tombol kategori asli (4 state). Filter hanya berlaku di tab own,
      // karena bahan/resep tidak punya kategori furnitur -> tombol diredupkan.
      const catLive = S.tab === 'own';
      catInsts.forEach((inst, ci) => {
        const arr = (catTiles.get(inst.name) || []).filter(Boolean);
        if (!arr.length) return;
        const idx = S.cat === inst.cat.cat ? Math.min(3, arr.length - 1)
          : S.hover === -300 - ci ? Math.min(1, arr.length - 1) : 0;
        const img = arr[idx] || arr[0];
        if (!img) return;
        const r = tileRect(inst, img, L);
        g.globalAlpha = catLive ? 1 : 0.45;
        g.drawImage(img.cv, r.x, r.y, r.w, r.h);
        g.globalAlpha = 1;
      });

      // 10 slot item
      const list = items();
      const start = S.page * PAGE;
      S.drawn = 0;
      slots.forEach((inst, i) => {
        const idx = start + i;
        const item = list[idx];
        const r = slotRect(inst, L);
        const on = !!(item && S.pick === idx);
        const img = itemTiles[on ? 2 : (S.hover === i && item ? 1 : 0)] || itemTiles[0];
        if (img) g.drawImage(img.cv, r.x, r.y, r.w, r.h);
        if (!item) {
          g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1;
          g.strokeRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12);
          return;
        }
        S.drawn++;
        drawSlotText(inst, L, item, on || S.hover === i);
      });

      // status satu baris di pita kosong asli (antara mc_sell/mc_gift dan baris slot 1)
      const face = window.RCTextLayer ? window.RCTextLayer.faceOf('Fontdinerdotcom Huggable') : 'sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#9fb6c9'; g.font = `${Math.round(13 * L.s)}px ${face}`;
      const tabLabel = (TABS.find((t) => t.key === S.tab) || {}).label || S.tab;
      const catRec = CATS.find((c) => c.cat === S.cat);
      const hint = S.tab === 'shop' ? 'klik slot = beli 1'
        : S.tab === 'own' ? (S.sellMode
          ? `mode jual · klik slot = jual 1 (+${window.RC_SCENARIO_SELL?.gpPerItem ?? 2} GP)`
          : catRec ? `kategori ${catRec.label} · klik = taruh/simpan`
            : 'klik: gudang = taruh, terpasang = simpan')
          : S.tab === 'new' ? 'resep katalog asli'
            : (S.cashNote || (list.length ? 'klik paket = buka toko cash'
              : 'katalog cash dari server, kosong tanpa /api/cash/tienda'));
      const catNote = S.tab === 'own' ? '' : ' · kategori khusus tab own';
      g.fillText(`${tabLabel} · ${list.length} item · ${S.page + 1}/${pageCount()} · ${hint}${catNote} · klik luar = tutup`,
        sx(320, L), sy(18, L));

      window.__shopStats = {
        open: S.open, tab: S.tab, page: S.page, pages: pageCount(), items: list.length,
        drawn: S.drawn, slots: slots.length, pick: S.pick, hover: S.hover,
        bgTris: bg.tris, bgInk: bg.ink, itemTris: itemTiles[0]?.tris ?? 0,
        itemInk: itemTiles[0]?.ink ?? 0, tabInk: TABS.map((t) => tabTiles[t.key][0]?.ink ?? 0),
        categories: catInsts.length, cat: S.cat, catTiles: catInsts.filter(
          (i) => (catTiles.get(i.name) || []).some(Boolean)).length,
        catTris: catInsts.reduce((a, i) => a + ((catTiles.get(i.name) || [])[0]?.tris ?? 0), 0),
        catInk: catInsts.map((i) => (catTiles.get(i.name) || [])[0]?.ink ?? 0),
        catItems: S.tab === 'own' ? list.length : null,
        sellMode: S.sellMode, sold: S.sold, lastSell: S.lastSell, refused: S.refused,
        sellScenario: !!window.RC_SCENARIO_SELL?.enabled,
        cashPacks: (window.RC_CASH?.packs() || []).length,
        cashNote: S.cashNote || '', cashOpens: window.RC_CASH?.stats?.opens ?? 0,
        sellInk: sellTiles[0]?.ink ?? 0, sellStates: sellTiles.filter(Boolean).length,
        sceneBounds: B, scale: +L.s.toFixed(3),
        bought: S.bought, coins: coins(), canvas: [cv.width, cv.height],
      };
      requestAnimationFrame(draw);
    }

    // --- interaksi ---
    function hit(e) {
      const L = fit(), mx = e.offsetX, my = e.offsetY;
      const inside = (r) => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;
      for (const t of TABS) {
        const inst = scene.instances.find((i) => i.cls === t.cls);
        if (inst && inside(tabRect(inst, L))) return { kind: 'tab', key: t.key };
      }
      const al = scene.instances.find((i) => i.cls === 'Arrow');
      const ar = scene.instances.find((i) => i.cls === 'ArrowRight');
      if (sellInst && sellTiles.length) {
        const r = tabRect(sellInst, L);
        if (inside(r)) return { kind: 'sell' };
      }
      if (al && inside(tabRect(al, L))) return { kind: 'page', d: -1 };
      if (ar && inside(tabRect(ar, L))) return { kind: 'page', d: 1 };
      for (let ci = 0; ci < catInsts.length; ci++) {
        const r = catRect(catInsts[ci], L);
        if (r && inside(r)) return { kind: 'cat', ci };
      }
      for (let i = 0; i < slots.length; i++) if (inside(slotRect(slots[i], L))) return { kind: 'slot', i };
      return { kind: 'out' };
    }

    function hoverOf(e) {
      const h = hit(e);
      if (h.kind === 'tab') S.hover = -100 - TABS.findIndex((t) => t.key === h.key);
      else if (h.kind === 'cat') S.hover = -300 - h.ci;
      else if (h.kind === 'sell') S.hover = -400;
      else if (h.kind === 'page') S.hover = h.d < 0 ? -1 : -2;
      else if (h.kind === 'slot' && items()[S.page * PAGE + h.i]) S.hover = h.i;
      else S.hover = -999;
      const inert = h.kind === 'out' || (h.kind === 'cat' && S.tab !== 'own')
        || (h.kind === 'sell' && (S.tab !== 'own' || !window.RC_SCENARIO_SELL?.enabled));
      cv.style.cursor = inert ? 'default' : 'pointer';
    }

    function buy(item) {
      const sim = window.RC_SIM?.sim;
      if (!sim || !item.buy) return false;
      const s = sim.state;
      if ((s.coins || 0) < item.cost) return false;
      s.coins -= item.cost;
      s.ingredients[item.buy] = (s.ingredients[item.buy] || 0) + 1;
      S.bought++;
      window.RC_AUDIO?.play?.('SfxCash');
      sim.save?.();
      // diteruskan ke jalur RPC server asli oleh gameplay.js
      document.dispatchEvent(new CustomEvent('rc-shop-buy', {
        detail: { name: item.buy, cost: item.cost, coins: s.coins },
      }));
      return true;
    }

    // aksi tab own: gudang -> mode penempatan (place.js), terpasang -> gudang
    // jual 1 item memakai rumus asli: floor(cost/3) + hadiah 2 GP per item
    function sellOne(item) {
      const sim = window.RC_SIM?.sim, SC = window.RC_SCENARIO_SELL;
      if (!sim || !item) return false;
      if (!SC?.enabled || !sim.sellItem) { S.refused++; return false; }
      const id = item.storedIds?.[0] ?? item.placedIds?.[0];
      if (id === undefined) { S.refused++; return false; }
      const price = SC.sellPrice(item.name);
      if (!sim.sellItem(id, price)) { S.refused++; return false; }
      const gp = SC.gpPerItem || 0;
      if (gp > 0) sim.addGourmetPoints?.(gp);
      S.sold++; S.bought++;
      S.lastSell = { id, name: item.name, price, gp, from: item.storedIds?.length ? 'stored' : 'placed' };
      window.RC_AUDIO?.play?.('SfxCash');
      window.RC_SIM?.save?.();
      document.dispatchEvent(new CustomEvent('rc-shop-sell', {
        detail: { ...S.lastSell, coins: sim.state.coins },
      }));
      return true;
    }

    function ownAction(item) {
      const sim = window.RC_SIM?.sim;
      if (!sim || !item) return false;
      if (S.sellMode) return sellOne(item);
      if (item.storedIds && item.storedIds.length) {
        window.RC_AUDIO?.play?.('SfxClick');
        api.close();
        document.dispatchEvent(new CustomEvent('rc-shop-place', {
          detail: { id: item.storedIds[0], name: item.name },
        }));
        return true;
      }
      if (item.placedIds && item.placedIds.length) {
        if (!sim.storeItem?.(item.placedIds[0])) return false;
        S.bought++;
        window.RC_AUDIO?.play?.('SfxCamera');
        window.RC_SIM?.save?.();
        return true;
      }
      return false;
    }

    function onMove(e) { if (S.open) hoverOf(e); }
    function onLeave() { S.hover = -999; }
    function onClick(e) {
      if (!S.open) return;
      e.preventDefault();
      const h = hit(e);
      if (h.kind === 'tab') {
        S.tab = h.key; S.page = 0; S.pick = -1; S.cat = null; S.sellMode = false;
        if (h.key === 'cash') openCash();
        window.RC_AUDIO?.play?.('SfxClick'); return;
      }
      if (h.kind === 'sell') {
        // tombol jual asli: toggle mode jual (hanya tab own + skenario hidup)
        if (S.tab !== 'own' || !window.RC_SCENARIO_SELL?.enabled) {
          S.refused++; window.RC_AUDIO?.play?.('SfxClick'); return;
        }
        S.sellMode = !S.sellMode; S.pick = -1;
        window.RC_AUDIO?.play?.('SfxClick'); return;
      }
      if (h.kind === 'cat') {
        // kategori hanya bermakna di tab own (item nyata); tab lain diabaikan
        if (S.tab !== 'own') { window.RC_AUDIO?.play?.('SfxClick'); return; }
        const c = catInsts[h.ci]?.cat?.cat || null;
        S.cat = S.cat === c ? null : c;
        S.page = 0; S.pick = -1;
        window.RC_AUDIO?.play?.('SfxClick');
        return;
      }
      if (h.kind === 'page') {
        S.page = Math.max(0, Math.min(pageCount() - 1, S.page + h.d));
        S.pick = -1; window.RC_AUDIO?.play?.('SfxClick'); return;
      }
      if (h.kind === 'slot') {
        const idx = S.page * PAGE + h.i;
        S.pick = idx;
        const item = items()[idx];
        if (item && S.tab === 'shop') { buy(item); return; }
        if (item && S.tab === 'own') ownAction(item);
        if (item && S.tab === 'cash') openCash(item.packId);
        return;
      }
      // klik di luar chrome panel = tutup (tanpa tombol khusus)
      if (h.kind === 'out') api.close();
    }

    cv.addEventListener('mousemove', onMove);
    cv.addEventListener('mouseleave', onLeave);
    cv.addEventListener('click', onClick);
    addEventListener('keydown', (e) => {
      if (!S.open) return;
      if (e.key === 'Escape') {
        if (S.sellMode) { S.sellMode = false; return; }
        api.close(); return;
      }
      if (e.key === 'ArrowRight') S.page = Math.min(pageCount() - 1, S.page + 1);
      if (e.key === 'ArrowLeft') S.page = Math.max(0, S.page - 1);
    });

    const api = {
      el: cv,
      state: S,
      tiles,
      open(tab) {
        if (tab) { S.tab = tab; S.page = 0; S.cat = null; }
        S.open = true; draw();
        document.dispatchEvent(new CustomEvent('rc-shop-state', { detail: { open: true } }));
        return true;
      },
      close() {
        if (!S.open) return false;
        S.open = false; cv.style.display = 'none';
        // draw() berhenti saat tertutup, jadi statistik diperbarui di sini
        if (window.__shopStats) window.__shopStats.open = false;
        document.dispatchEvent(new CustomEvent('rc-shop-state', { detail: { open: false } }));
        return false;
      },
      toggle(tab) { return S.open ? api.close() : api.open(tab); },
      items: () => items(),
      /** rect tiap slot dalam css px — dipakai checker headless untuk klik nyata */
      slotRects: () => { const L = fit(); return slots.map((inst) => ({ ...slotRect(inst, L) })); },
      /** rect tombol jual asli (SellItem) dalam css px, null bila tak ada */
      sellRect: () => (sellInst && sellTiles.length ? { ...tabRect(sellInst, fit()) } : null),
    };
    return api;
  }

  let mounted = null;
  window.RC_SHOP = {
    /** pasang panel; host opsional (default body) */
    mount,
    /** buka/tutup panel yang sudah terpasang */
    async toggle() {
      mounted = mounted || (await mount());
      return mounted.toggle();
    },
    get instance() { return mounted; },
    _HAS_CLASSES: ['ItemChoosePanel', 'ItemButton', 'ButtonShopItems', 'Arrow', 'ArrowRight'],
  };
})();
