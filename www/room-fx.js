/* room-fx.js — lapisan efek & koleksi ruangan.
 *
 * 14 kelas beranimasi di library indoor_asset adalah lapisan efek/outline —
 * bukan perabot — jadi tidak pernah masuk katalog furnitur:
 *   10 outline koleksi (Apple/Banana/ChickenLeg/Gem01-04/PizzaSlice/SeaShell01-02/
 *   SodaCan/Starfish) + 2 efek musiman (SnowmanIndoorEffect, StackOfLeavesEffect).
 * Di game asli kelas ini digambar DI ATAS scene sebagai kilau item koleksi dan
 * efek musiman. Panel ini menghidupkan jalur itu: sprite dirender 1:1 dari pack
 * asli lewat window.__rcAtlas (jalur yang sama dengan atlas avatar), lalu
 * dijatuhkan sebagai overlay di ruangan.
 *
 * Pakai:
 *   RC_ROOM_FX.open()        buka panel
 *   RC_ROOM_FX.list()        nama kelas efek yang punya sprite hidup
 *   RC_ROOM_FX.place(name)   tampilkan satu efek di ruangan
 *   RC_ROOM_FX.placeAll()    tampilkan semuanya (dipakai pemeriksa paritas)
 *   RC_ROOM_FX.clear()       bersihkan overlay
 */
(() => {
  'use strict';

  const FX_NAMES = [
    'AppleCoreOutline', 'BananaPeelOutline', 'ChickenLegOutline',
    'Gem01Outline', 'Gem02Outline', 'Gem03Outline', 'Gem04Outline',
    'PizzaSliceOutline', 'SeaShell01Outline', 'SeaShell02Outline',
    'SodaCanOutline', 'StarfishOutline',
    'SnowmanIndoorEffect', 'StackOfLeavesEffect',
  ];
  /* Kelas yang TERBUKTI animasi (framescript asli, lihat
   * tools/gen-anim-classes.py). Daftar ini menggantikan asumsi lama
   * "frames>=9 = animasi": 185 kelas terbukti, termasuk efek UI game_asset
   * 2..8 frame yang dulu dianggap varian bentuk. */
  let ANIM = new Map();          // nama render -> frames
  const ALIAS = new Map();       // nama pendek -> nama penuh library.json
  let animLoaded = false;
  let animPromise = null;
  const NAMES = FX_NAMES.slice(); // diisi ulang setelah manifest dimuat
  const SIZE = 128;
  const sprites = new Map();      // name -> canvas (null = gagal render)
  const placed = new Map();       // name -> element
  let layer = null;
  let el = null;
  let open = false;

  const label = (n) => String(n)
    .replace(/Outline$/, ' · kilau')
    .replace(/IndoorEffect$/, ' · efek ruangan')
    .replace(/Effect$/, ' · efek')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/(\d+)/g, ' $1');

  async function ensureLib() {
    for (let i = 0; i < 200 && !window.__rcAtlas; i++) await new Promise(r => setTimeout(r, 50));
    if (!window.__rcAtlas) throw new Error('renderer wasm belum siap');
    for (const lib of ['indoor_asset', 'game_asset']) {
      try { await window.__rcAddPack(lib); } catch { /* sudah dimuat */ }
      try { await window.__rcAddLib(lib); } catch { /* sudah dimuat */ }
    }
    await ensureAnim();
  }

  /* Muat manifest kelas animasi terbukti, lalu jadikan nama-nama itu isi panel.
   * Hanya library yang punya sprite di pack (indoor + game) yang dipakai. */
  async function ensureAnim() {
    if (animPromise) return animPromise;
    animLoaded = true;
    animPromise = (async () => {
    let js = null;
    try { js = await (await fetch('assets/anim-classes.json')).json(); } catch (e) { console.warn('[fx] anim manifest gagal:', e && e.message); return; }
    const list = js && js.classes ? js.classes : {};
    for (const rec of Object.values(list)) {
      if (!rec || !rec.name || rec.lib === 'avatar_asset') continue;
      const n = Math.max(1, rec.frames | 0);
      ANIM.set(rec.name, n);
      // Sebagian simbol hanya terdaftar dengan nama kelas penuh (mis.
      // indoor_asset_fla.DoubleGlassDoorAnim_846) — simpan pemetaan agar build
      // bisa mencoba keduanya.
      if (rec.full && rec.full !== rec.name) ALIAS.set(rec.name, rec.full);
    }
    for (const name of ANIM.keys()) if (!NAMES.includes(name)) NAMES.push(name);
    })().catch(() => {});
    return animPromise;
  }

  const framesOf = (name) => ANIM.get(name) || 1;

  function canvasOf(px) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = SIZE;
    cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px), SIZE, SIZE), 0, 0);
    return cv;
  }

  /* Render satu kelas jadi sprite; return true bila ada piksel tidak transparan
   * (kelas tanpa geometri = tidak dihitung "hidup"). */
  function build(name, frame = 0) {
    const key = frame ? name + '#' + frame : name;
    // Jangan cache kegagalan: panel digambar sebelum library selesai dimuat, jadi
    // null awal akan mengunci kelas itu selamanya walau sprite sudah tersedia.
    if (sprites.has(key) && sprites.get(key)) return sprites.get(key);
    let cv = null;
    for (const cand of [name, ALIAS.get(name)].filter(Boolean)) {
      try {
        const px = window.__rcAtlas(`${cand};0;0;1;1${frame ? ';' + frame : ''}`, SIZE);
        let peak = 0;
        for (let i = 3; i < px.length; i += 4) { if (px[i] > peak) { peak = px[i]; if (peak > 8) break; } }
        if (peak > 8) { cv = canvasOf(px); break; }
      } catch { /* coba kandidat berikutnya */ }
    }
    if (cv) sprites.set(key, cv); else sprites.delete(key);
    return cv;
  }

  function buildAll() {
    let n = 0;
    for (const name of NAMES) if (build(name)) n++;
    return n;
  }

  function layerEl() {
    if (layer && layer.isConnected) return layer;
    layer = document.createElement('div');
    layer.id = 'rc-fx-layer';
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:41;overflow:hidden';
    document.body.appendChild(layer);
    return layer;
  }

  function place(name, opts = {}) {
    const cv = build(name);
    if (!cv) return null;
    const i = NAMES.indexOf(name);
    const box = document.createElement('canvas');
    box.width = box.height = SIZE;
    box.className = 'rc-fx-item';
    box.dataset.fx = name;
    const bctx = box.getContext('2d');
    bctx.drawImage(cv, 0, 0);
    // Kelas terbukti animasi: ganti frame di kanvas (frame asli dari pack, bukan
    // sekadar CSS) supaya overlay memperlihatkan siklus animasi sesungguhnya.
    const nF = framesOf(name);
    if (nF > 1) {
      let f = 0;
      box.dataset.frames = String(nF);
      box._rcTimer = setInterval(() => {
        f = (f + 1) % nF;
        const next = build(name, f);
        if (!next) return;
        bctx.clearRect(0, 0, SIZE, SIZE);
        bctx.drawImage(next, 0, 0);
        box.dataset.frame = String(f);
      }, 100);
    }
    const left = opts.x != null ? opts.x : 18 + ((i * 137) % 62);
    const top = opts.y != null ? opts.y : 24 + ((i * 91) % 56);
    box.style.cssText = `position:absolute;left:${left}%;top:${top}%;width:${opts.size || 96}px;height:${opts.size || 96}px;` +
      'image-rendering:pixelated;filter:drop-shadow(0 3px 6px #0008);opacity:.95;' +
      'animation:rcfx-float 3.2s ease-in-out infinite alternate';
    layerEl().appendChild(box);
    placed.set(name, box);
    return box;
  }

  function remove(name) {
    const box = placed.get(name);
    if (box && box._rcTimer) clearInterval(box._rcTimer);
    if (box) box.remove();
    placed.delete(name);
  }

  function clear() {
    for (const name of [...placed.keys()]) remove(name);
  }

  /* Bangun sprite seluruh daftar sambil menyerahkan event loop tiap 20 kelas
   * (satu build = satu readPixels; tanpa jeda UI membeku dan checker membaca
   * hitungan setengah jadi). */
  async function warmAll() {
    let n = 0;
    // 3 putaran: kalau boot wasm masih memuat library saat putaran pertama,
    // kelas yang belum siap dicoba lagi pada putaran berikutnya.
    for (let pass = 0; pass < 3; pass++) {
      n = 0;
      let i = 0;
      for (const name of NAMES.slice()) {
        if (build(name)) n++;
        if (++i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      if (n >= NAMES.length - 2) break;
      await new Promise((r) => setTimeout(r, 350));
    }
    return n;
  }

  function placeAll() {
    for (const name of NAMES) { if (!placed.has(name)) place(name); }
    return placed.size;
  }

  function style() {
    if (document.getElementById('rc-fxstyle')) return;
    const s = document.createElement('style');
    s.id = 'rc-fxstyle';
    s.textContent = `
      @keyframes rcfx-float{from{transform:translateY(-6px)}to{transform:translateY(8px)}}
      .rc-fxpanel{position:fixed;left:18px;top:70px;bottom:18px;width:300px;max-width:92vw;z-index:63;display:none;
        flex-direction:column;background:#1b1712f5;border:1px solid #6b5836;border-radius:14px;box-shadow:0 18px 50px #000a;
        color:#f3e8d2;font:13px/1.4 system-ui,sans-serif;overflow:hidden}
      .rc-fxpanel.is-open{display:flex}
      .rc-fxhead{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#2a2318;border-bottom:1px solid #4c3f26}
      .rc-fxhead b{font-size:13px}
      .rc-fxclose{margin-left:auto;background:none;border:0;color:#d8c9a8;font-size:20px;line-height:1;cursor:pointer}
      .rc-fxbody{flex:1;overflow:auto;padding:8px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
      .rc-fxcard{border:1px solid #4c3f26;border-radius:10px;background:#241e15;padding:6px;cursor:pointer;text-align:center}
      .rc-fxcard[aria-pressed="true"]{border-color:#c89a3f;background:#3a2f1a}
      .rc-fxcard canvas{width:100%;height:56px;object-fit:contain;image-rendering:pixelated}
      .rc-fxcard span{display:block;font-size:10px;color:#c6b795;margin-top:2px;line-height:1.2}
      .rc-fxfoot{padding:8px 12px;border-top:1px solid #4c3f26;font-size:11px;color:#b8a888;background:#221c13;display:flex;gap:6px}
      .rc-fxbtn{font:11px system-ui;padding:3px 8px;border-radius:7px;border:1px solid #4c3f26;background:#2b2418;color:#e8dcc4;cursor:pointer}
    `;
    document.head.appendChild(s);
  }

  function render() {
    if (!el) return;
    const body = el.querySelector('#rc-fxbody');
    body.textContent = '';
    for (const name of NAMES) {
      const cv = build(name);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'rc-fxcard';
      card.setAttribute('aria-pressed', placed.has(name) ? 'true' : 'false');
      card.dataset.fx = name;
      if (cv) {
        const thumb = document.createElement('canvas');
        thumb.width = thumb.height = 64;
        thumb.getContext('2d').drawImage(cv, 0, 0, 64, 64);
        card.appendChild(thumb);
      } else {
        const ph = document.createElement('div');
        ph.style.cssText = 'height:56px;color:#7a6a4c;font-size:10px';
        ph.textContent = 'tidak bisa dirender';
        card.appendChild(ph);
      }
      const sp = document.createElement('span');
      sp.textContent = label(name);
      card.appendChild(sp);
      card.addEventListener('click', () => {
        if (placed.has(name)) remove(name); else place(name);
        render();
      });
      body.appendChild(card);
    }
    const foot = el.querySelector('#rc-fxstat');
    if (foot) foot.textContent = buildAll() + '/' + NAMES.length + ' sprite hidup · ' + placed.size + ' terpasang';
  }

  function build2() {
    if (el) return el;
    style();
    const wrap = document.createElement('div');
    wrap.id = 'rc-room-fx';
    wrap.className = 'rc-fxpanel';
    wrap.innerHTML = '<div class="rc-fxhead"><b>Efek &amp; Koleksi</b><button type="button" class="rc-fxclose" title="Tutup">&times;</button></div>' +
      '<div id="rc-fxbody" class="rc-fxbody"></div>' +
      '<div class="rc-fxfoot"><span id="rc-fxstat"></span>' +
      '<button type="button" class="rc-fxbtn" data-fxall="1" style="margin-left:auto">Pasang semua</button>' +
      '<button type="button" class="rc-fxbtn" data-fxclear="1">Bersihkan</button></div>';
    document.body.appendChild(wrap);
    el = wrap;
    wrap.querySelector('.rc-fxclose').addEventListener('click', close);
    wrap.querySelector('[data-fxall]').addEventListener('click', () => { placeAll(); render(); });
    wrap.querySelector('[data-fxclear]').addEventListener('click', () => { clear(); render(); });
    return wrap;
  }

  function openPanel() {
    build2().classList.add('is-open');
    open = true;
    // Manifest animasi tidak butuh wasm; muat paralel supaya daftar langsung lengkap.
    ensureAnim().then(() => render()).catch(() => {});
    ensureLib().then(() => render()).catch((e) => console.warn('[fx]', e.message));
    render();
  }
  function close() { open = false; if (el) el.classList.remove('is-open'); }
  const toggle = () => (open ? close() : openPanel());

  window.RC_ROOM_FX = {
    open: openPanel, close, toggle, isOpen: () => open, render,
    list: () => NAMES.filter((n) => !!build(n)),
    all: () => NAMES.slice(),
    place, placeAll, clear, placed: () => [...placed.keys()],
    sprites: () => sprites,
    /* Ringkasan animasi untuk checker: jumlah kelas terbukti, yang sprite-nya
     * hidup, dan yang benar-benar berganti frame (frames>1). */
    anim: () => {
      const names = NAMES.filter((n) => ANIM.has(n));
      const live = names.filter((n) => !!build(n));
      const cycling = names.filter((n) => framesOf(n) > 1 && !!build(n) && !!build(n, 1));
      return {
        total: ANIM.size, listed: names.length,
        live: live.length, cycling: cycling.length,
        placed: names.filter((n) => placed.has(n) && placed.get(n).dataset.frames).length,
        frames: names.reduce((a, n) => a + framesOf(n), 0),
      };
    },
    animFrames: (name) => framesOf(name),
    animNames: () => Array.from(ANIM.keys()),
    ready: () => ensureAnim(),
    warmAll,
    _dbg: () => ({ loaded: animLoaded, size: ANIM.size, names: NAMES.length }),
  };
})();
