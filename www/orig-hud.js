/* orig-hud.js — chrome HUD dari sprite ASLI, bukan CSS/emoji karangan.
 *
 * Kenapa ada: remake sebelumnya memakai dock HTML + kartu level CSS + emoji
 * 🪙🌾 sebagai pengganti HUD, jadi terlihat seperti UI web biasa, bukan
 * Restaurant City. Padahal HUD aslinya utuh di `game_asset.library.json`
 * characters.2511 (RoomUi, 10.661 tri): satu movie berisi 17 anak
 * (buttonStreet, buttonChangeMenu, mc_level, mc_zoom, mc_stars, ...).
 *
 * Strategi:
 *   1. Render RoomUi frame 0 UTUH lewat wasm -> satu sprite 611x514.
 *      Ini menghasilkan chrome asli apa adanya (teks bitmap & ikon ikut),
 *      termasuk tombol yang tidak punya geometri sendiri (tri=0).
 *   2. Hotspot klik transparan dihitung dari bbox tiap anak
 *      (`window.__rcBox(id)`, fallback ke kotak manual kalau tri=0).
 *   3. Hover = duplikat sprite komposit yang di-clip persis ke kotak tombol
 *      lalu di-brighten, jadi tidak perlu merender tiap tombol terpisah.
 *   4. Angka dinamis (level / GP / demand) ditumpuk dari RC_SIM memakai font
 *      asli yang sudah diekstrak dari SWF.
 *
 * API: window.RC_ORIG_HUD = { show, hide, toggle, refresh, stats, elements,
 *                             hotspots, boot }
 * Matikan lewat URL ?hud=css (atau localStorage rc.hud = 'css').
 */
(function () {
  'use strict';

  const LAYOUT = 'assets/orig-hud-layout.json';
  const STAGE = { w: 760, h: 600 };
  const PAD = 2;
  const COMPOSITE = '2511';   // characters.2511 = RoomUi (frame 0)
  const BODY_CLASS = 'rc-orig-chrome';

  /* Aksi tiap tombol. Semua defensif: modul belum ada -> tombol diam. */
  const ACT = {
    /* Tombol Street/Road asli: keluar-masuk ke taman (street). */
    buttonStreet: { ns: 'RC_GARDEN', fns: ['toggleOutdoor', 'setMode'] },
    buttonChangeMenu: { ns: 'RC_MENU', fns: ['toggle', 'open'] },
    buttonDecorate: { ns: 'RC_FURN', fns: ['toggle', 'open'] },
    buttonHireFriends: { ns: 'RC_STAFF_PANEL', fns: ['toggle', 'open'] },
    buttonMessage: { ns: 'RC_INBOX', fns: ['toggle', 'open'] },
    buttonAvatar: { ns: 'RC_WARDROBE', fns: ['toggle', 'open'] },
    /* Tombol trofi asli membuka daftar pencapaian, bukan panel info level. */
    buttonAward: { ns: 'RC_INBOX', fns: ['openAwards', 'toggle'] },
    buttonMarket: { ns: 'RC_SHOP', fns: ['toggle', 'open'] },
    buttonMusicPlayer: { ns: 'RC_AUDIO', fns: ['toggleMute', 'setEnabled'] },
    buttonPhoto: { ns: 'RC_PHOTO', fns: ['toggle', 'open'] },
    mc_gift: { ns: 'RC_GIFT', fns: ['toggle', 'open'] },
    mc_level: { ns: 'RC_INFO', fns: ['toggle', 'open'] },
    mc_stars: { ns: 'RC_INFO', fns: ['toggle', 'open'] },
    mc_zoom: { ns: 'RC_ORIG_HUD', fns: ['zoomCycle'] },
  };

  /* Nama tombol seperti di game asli (tooltip saat kursor diam di tombol). */
  const LABEL = {
    buttonDecorate: 'Dekorasi',
    buttonChangeMenu: 'Menu Restoran',
    buttonHireFriends: 'Pegawai',
    buttonStreet: 'Street',
    buttonMessage: 'Surat',
    buttonAvatar: 'Penampilan',
    buttonAward: 'Pencapaian',
    buttonMarket: 'Toko',
    buttonMusicPlayer: 'Musik',
    buttonPhoto: 'Kamera',
    mc_gift: 'Hadiah',
    mc_level: 'Level',
    mc_stars: 'Rating',
    mc_zoom: 'Zoom',
  };

  /* Kotak cadangan untuk anak yang geometrinya tidak bisa dirender sendiri
   * (tri=0 walau lewat id numerik). Dipakai hanya untuk area klik. */
  const FALLBACK = {
    /* Konvensi SAMA dengan bbox wasm: anchor layout = pojok kiri-atas.
     * Dulu kotak ini dipusatkan di anchor sehingga bergeser ~34 px ke kiri
     * dan menimpa tombol tetangga di dock. */
    buttonChangeMenu: { x0: 0, y0: 0, x1: 48, y1: 63 },
    buttonHireFriends: { x0: 0, y0: 0, x1: 48, y1: 63 },
    mc_levelIcon: { x0: 20, y0: 22, x1: 44, y1: 44 },
  };

  const root = document.createElement('div');
  root.id = 'rc-orig-hud';
  const stage = document.createElement('div');
  stage.className = 'rc-oh-stage';
  root.appendChild(stage);

  const css = document.createElement('style');
  css.id = 'rc-orig-hud-css';
  css.textContent = `
  #rc-orig-hud{position:fixed;inset:0;pointer-events:none;z-index:40;display:none}
  #rc-orig-hud.on{display:block}
  .rc-oh-stage{position:absolute;left:0;top:0;width:${STAGE.w}px;height:${STAGE.h}px;
    transform-origin:0 0;pointer-events:none}
  .rc-oh-layer,.rc-oh-hot{position:absolute;pointer-events:none;user-select:none;
    -webkit-user-select:none}
  .rc-oh-hot{pointer-events:auto;cursor:pointer}
  .rc-oh-hover{opacity:0;filter:brightness(1.16) saturate(1.08);will-change:opacity}
  .rc-oh-hover.on{opacity:1}
  .rc-oh-num{position:absolute;pointer-events:none;color:#fff;
    font-family:"Fontdinerdotcom Huggable","Trebuchet MS",sans-serif;
    text-shadow:0 1px 0 rgba(0,0,0,.6),0 0 3px rgba(0,0,0,.55);
    line-height:1;white-space:nowrap;letter-spacing:.4px}
  /* Chrome CSS lama dimatikan TOTAL saat HUD asli hidup. Sebelumnya hanya
   * #rc-hud yang disembunyikan dan #rc-dock dibuat transparan, sehingga dock
   * (36.675 px^2) + toolbar (52.160 px^2) menimpa sprite asli dan menelan
   * klik kanvas. Escape hatch untuk alat uji: ?chrome=dev (atau
   * localStorage rc.chrome='dev') memunculkan lagi chrome lama. */
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-hud,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-status,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-unlocks,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-staff,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-wallet,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-pop-pill,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-dock,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-toolbar,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-side,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-sys,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-zoom{display:none !important}
  /* Kotak tutorial dinaikkan supaya tidak menutupi dock HUD asli, dan hotspot
   * HUD tidak menelan klik selama tutorial masih memandu. */
  body.${BODY_CLASS} #rc-tut .rc-tut-box{bottom:calc(15vh + 118px)}
  body.${BODY_CLASS}.rc-tut-on .rc-oh-hot{pointer-events:none}
  .rc-oh-mutemask{position:absolute;pointer-events:none;border-radius:6px;
    background:rgba(0,0,0,.45);box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)}
  `;

  let built = false, scale = 1, ox = 0, oy = 0;
  let composite = null;              // {url,w,h,x0,y0}
  let muteMask = null;               // overlay gelap di tombol musik saat bisu
  const hotspots = [];               // {name, rect:[x,y,w,h], el}
  const nums = new Map();            // key -> span
  const spriteCache = new Map();     // ref|frame -> sprite|null

  /* ---------- sprite dari wasm (terpangkas, skala 1) ------------------- */
  function sprite(ref, frame) {
    const key = ref + '|' + frame;
    if (spriteCache.has(key)) return spriteCache.get(key);
    let out = null;
    const b = window.__rcBox(`${ref};0;0;1;1;${frame | 0}`);
    if (b && (b[4] | 0) > 0) {
      const w = Math.max(1, Math.ceil(b[2] - b[0]));
      const h = Math.max(1, Math.ceil(b[3] - b[1]));
      const S = Math.max(w, h) + PAD * 2;
      const px = window.__rcAtlas(
        `${ref};${(PAD - b[0]).toFixed(2)};${(PAD - b[1]).toFixed(2)};1.0000;1;${frame | 0}`, S);
      if (px && px.length === S * S * 4) {
        let solid = 0;
        for (let i = 3; i < px.length; i += 4) if (px[i] > 8) solid++;
        if (solid > 0) {
          const cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          const g = cv.getContext('2d');
          const full = g.createImageData(S, S);
          full.data.set(px);
          const src = document.createElement('canvas');
          src.width = src.height = S;
          src.getContext('2d').putImageData(full, 0, 0);
          g.drawImage(src, PAD, PAD, w, h, 0, 0, w, h);
          out = { url: cv.toDataURL('image/png'), w, h, x0: b[0], y0: b[1], solid };
        }
      }
    }
    spriteCache.set(key, out);
    return out;
  }

  /* ---------- bbox anak di ruang koordinat RoomUi ---------------------- */
  function childBox(it) {
    /* Dulu: name -> tri 0 untuk hampir semua anak. Id numerik resolve. */
    for (const ref of [String(it.id), it.name]) {
      if (!ref) continue;
      const b = window.__rcBox(`${ref};0;0;1;1;0`);
      if (b && (b[4] | 0) > 0) {
        return { x0: b[0], y0: b[1], x1: b[2], y1: b[3], ref };
      }
    }
    return FALLBACK[it.name] || null;
  }

  /* ---------- tata letak: stage 760x600 di-scan ke viewport ------------ */
  function layout() {
    const vw = innerWidth, vh = innerHeight;
    scale = Math.min(vw / STAGE.w, vh / STAGE.h);
    ox = Math.round((vw - STAGE.w * scale) / 2);
    oy = Math.max(0, Math.round((vh - STAGE.h * scale) / 2));
    stage.style.transform = `translate(${ox}px,${oy}px) scale(${scale.toFixed(4)})`;
  }

  function num(key, x, y, size, color, text) {
    const s = document.createElement('span');
    s.className = 'rc-oh-num';
    s.dataset.num = key;
    s.style.left = x.toFixed(2) + 'px';
    s.style.top = y.toFixed(2) + 'px';
    s.style.fontSize = (size || 14) + 'px';
    if (color) s.style.color = color;
    s.textContent = text == null ? '' : text;
    stage.appendChild(s);
    nums.set(key, s);
    return s;
  }

  /* ---------- hover: clip duplikat komposit ke kotak tombol ------------ */
  let hoverLayer = null;
  function addHover(hot) {
    hot.el.addEventListener('mouseenter', () => {
      if (!hoverLayer) return;
      const [x, y, w, h] = hot.rect;
      const l = composite.x0, t = composite.y0;
      const left = Math.max(0, x - l), top = Math.max(0, y - t);
      const right = Math.max(0, (l + composite.w) - (x + w));
      const bottom = Math.max(0, (t + composite.h) - (y + h));
      hoverLayer.style.clipPath =
        `inset(${top.toFixed(1)}px ${right.toFixed(1)}px ${bottom.toFixed(1)}px ${left.toFixed(1)}px)`;
      hoverLayer.classList.add('on');
    });
    hot.el.addEventListener('mouseleave', () => {
      if (hoverLayer) hoverLayer.classList.remove('on');
    });
  }

  /* ---------- jalankan aksi hotspot ------------------------------------ */
  function fire(name) {
    const act = ACT[name];
    if (!act) return false;
    const mod = window[act.ns];
    if (!mod) return false;
    for (const fn of act.fns) {
      if (typeof mod[fn] === 'function') {
        mod[fn]();
        if (name === 'buttonMusicPlayer') setTimeout(syncMute, 0);
        return true;
      }
    }
    return false;
  }

  /* Tombol musik asli terlihat "mati" saat bisu — bukan cuma diam. */
  function syncMute() {
    if (!muteMask) return;
    const hot = hotspots.find((h) => h.name === 'buttonMusicPlayer');
    const a = window.RC_AUDIO;
    if (!hot || !a || typeof a.enabled !== 'boolean') { muteMask.style.display = 'none'; return; }
    const r = hot.rect;
    muteMask.style.left = r[0] + 'px';
    muteMask.style.top = r[1] + 'px';
    muteMask.style.width = r[2] + 'px';
    muteMask.style.height = r[3] + 'px';
    muteMask.style.display = a.enabled ? 'none' : 'block';
  }

  /* ---------- resolver klik -------------------------------------------
   * Tombol dock asli berjarak ~47 px (buttonPhoto 546, buttonHireFriends 593)
   * dan kotak bbox-nya saling beririsan, jadi hotspot teratas selalu menelan
   * klik tetangganya. Klik karenanya tidak diputuskan oleh tumpukan z, tapi
   * oleh jarak ke pusat hotspot: klik di tengah tombol B selalu milik B. */
  function pickHot(clientX, clientY) {
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height || !scale) return null;
    const sx = (clientX - r.left) / scale;
    const sy = (clientY - r.top) / scale;
    let best = null, bestD = Infinity;
    for (const h of hotspots) {
      const [x, y, w, hh] = h.rect;
      if (sx < x || sy < y || sx > x + w || sy > y + hh) continue;
      const dx = sx - (x + w / 2), dy = sy - (y + hh / 2);
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = h; }
    }
    return best;
  }

  /* ---------- zoom in/out lewat mc_zoom (siklus 3 langkah) ------------- */
  const ZOOMS = [1, 1.35, 0.8];
  let zoomIx = 0;
  function zoomCycle() {
    const view = window.RCView && window.RCView.view;
    if (!view) return;
    zoomIx = (zoomIx + 1) % ZOOMS.length;
    view.s = ZOOMS[zoomIx];
  }

  /* ---------- bangun semua elemen -------------------------------------- */
  function build(list) {
    if (built) return;
    document.head.appendChild(css);
    document.body.appendChild(root);

    composite = sprite(COMPOSITE, 0);
    if (!composite) { root.textContent = ''; css.remove(); return; }
    built = true;

    const base = document.createElement('img');
    base.className = 'rc-oh-layer';
    base.src = composite.url;
    base.width = composite.w; base.height = composite.h;
    base.alt = 'Room HUD';
    base.draggable = false;
    base.style.left = composite.x0 + 'px';
    base.style.top = composite.y0 + 'px';
    stage.appendChild(base);

    hoverLayer = document.createElement('img');
    hoverLayer.className = 'rc-oh-layer rc-oh-hover';
    hoverLayer.src = composite.url;
    hoverLayer.width = composite.w; hoverLayer.height = composite.h;
    hoverLayer.alt = '';
    hoverLayer.draggable = false;
    hoverLayer.style.left = composite.x0 + 'px';
    hoverLayer.style.top = composite.y0 + 'px';
    stage.appendChild(hoverLayer);

    /* Penanda "musik mati" ala game asli: tombol musik digelapkan selama bisu. */
    muteMask = document.createElement('div');
    muteMask.className = 'rc-oh-mutemask';
    muteMask.style.display = 'none';
    stage.appendChild(muteMask);

    /* hotspot hanya untuk anak yang punya aksi */
    for (const it of list) {
      const act = ACT[it.name];
      if (!act) continue;
      const b = childBox(it);
      if (!b) continue;
      const rect = [
        it.x + b.x0, it.y + b.y0,
        Math.max(6, b.x1 - b.x0), Math.max(6, b.y1 - b.y0),
      ];
      /* Tombol dock (pita bawah) berjarak ~47 px. Ada bbox yang dilaporkan
       * 90 px lebar sehingga menelan tetangga kanan-kirinya (buttonPhoto
       * menutupi buttonHireFriends). Batasi ke ukuran tombol dock asli. */
      if (rect[1] > 440) {
        rect[2] = Math.min(rect[2], 52);
        rect[3] = Math.min(rect[3], 64);
      }
      const el = document.createElement('div');
      el.className = 'rc-oh-hot';
      el.dataset.act = it.name;
      el.title = LABEL[it.name] || it.name;
      el.setAttribute('aria-label', el.title);
      el.style.left = rect[0].toFixed(2) + 'px';
      el.style.top = rect[1].toFixed(2) + 'px';
      el.style.width = rect[2].toFixed(2) + 'px';
      el.style.height = rect[3].toFixed(2) + 'px';
      stage.appendChild(el);
      const hot = { name: it.name, rect, el, src: b.ref };
      hotspots.push(hot);
      addHover(hot);
    }

    /* Tumpukan hotspot: kotak besar (mis. bbox fallback tombol) tidak boleh
     * menelan kotak kecil di atasnya. Dulu buttonHireFriends tertutup hotspot
     * lain sehingga kliknya hilang. Area lebih besar -> z-index lebih rendah. */
    hotspots.slice()
      .sort((a, b) => b.rect[2] * b.rect[3] - a.rect[2] * a.rect[3])
      .forEach((h, i) => { h.el.style.zIndex = String(10 + i); });

    /* satu pendengar klik untuk seluruh stage; keputusan tombol lewat
       resolver jarak-tengah supaya tetangga yang beririsan tidak tertelan */
    stage.addEventListener('click', (e) => {
      if (document.body.classList.contains('rc-tut-on')) return;
      const hot = pickHot(e.clientX, e.clientY);
      if (!hot) return;
      e.stopPropagation();
      fire(hot.name);
    });

    /* teks dinamis di posisi aslinya.
     * mc_level @ (346.1,22.2); tf_level lokal (85,-16), tf_point lokal (-64,-8);
     * tf_demand @ (592,14) di samping mc_demandIcon @ (576.45,21.7). */
    num('tf_level', 346.1 + 85 - 14, 22.2 - 16 + 1, 15, '#ffffff', '1');
    num('tf_point', 346.1 - 64 + 4, 22.2 - 8 + 2, 13, '#fff4c2', '0');
    num('tf_demand', 592 + 10, 21.7 + 12, 13, '#ffffff', '0');

    layout();
    syncMute();
    window.addEventListener('resize', layout);
  }

  /* ---------- angka hidup dari sim ------------------------------------- */
  function fmt(n) {
    n = Math.max(0, Math.round(Number(n) || 0));
    return n >= 100000 ? (n / 1000).toFixed(0) + 'k'
      : n >= 10000 ? (n / 1000).toFixed(1) + 'k' : String(n);
  }

  function paint() {
    const st = (window.RC_SIM && window.RC_SIM.sim && window.RC_SIM.sim.state) || null;
    if (!st) return;
    const lv = nums.get('tf_level'), pt = nums.get('tf_point'), dm = nums.get('tf_demand');
    if (lv) lv.textContent = String(st.level == null ? 1 : st.level);
    if (pt) pt.textContent = fmt(st.gp != null ? st.gp : st.points);
    if (dm) dm.textContent = fmt(st.popularity != null ? st.popularity : st.pop);
  }

  /* ---------- siklus hidup --------------------------------------------- */
  function wantsCss() {
    const q = new URLSearchParams(location.search).get('hud');
    if (q === 'css') return true;
    try { return localStorage.getItem('rc.hud') === 'css'; } catch (e) { return false; }
  }

  /* Chrome lama hanya hidup untuk alat uji (?chrome=dev). */
  function devChrome() {
    const q = new URLSearchParams(location.search).get('chrome');
    if (q === 'dev') return true;
    if (q === 'hud') return false;
    try { return localStorage.getItem('rc.chrome') === 'dev'; } catch (e) { return false; }
  }

  let loop = null;
  function show() {
    root.classList.add('on');
    document.body.classList.add(BODY_CLASS);
    document.body.classList.toggle('rc-chrome-dev', devChrome());
    if (!loop) loop = setInterval(paint, 400);
    paint();
  }
  function hide() {
    root.classList.remove('on');
    document.body.classList.remove(BODY_CLASS, 'rc-chrome-dev');
    if (loop) { clearInterval(loop); loop = null; }
  }
  const toggle = () => (root.classList.contains('on') ? hide() : show());

  async function boot() {
    if (wantsCss()) return { disabled: true };
    if (root.classList.contains('on')) return { already: true };
    try { await window.RC_UI_KIT.ready(); } catch (e) { /* pack mungkin sudah ada */ }
    /* Wasm bisa siap SESUDAH DOMContentLoaded. Dulu boot menyerah sekali di
     * sini sehingga HUD tidak pernah muncul (layar cuma kanvas + tutorial).
     * Sekarang tunggu sampai siap, dengan batas waktu supaya tidak menggantung. */
    if (!window.__rcBox) {
      const t0 = Date.now();
      while (!window.__rcBox && Date.now() - t0 < 30000) {
        await new Promise((r) => setTimeout(r, 150));
      }
    }
    if (!window.__rcBox) return { error: 'wasm belum siap' };
    /* library HUD harus dimuat eksplisit; tanpa ini semua bbox = tri 0 */
    try { if (window.__rcAddPack) await window.__rcAddPack('game_asset'); } catch (e) { /* sudah */ }
    try { await window.__rcAddLib('game_asset'); } catch (e) { /* sudah */ }
    const doc = await (await fetch(LAYOUT, { cache: 'no-store' })).json();
    build(doc.items);
    /* Satu percobaan gagal (atlas/GL sempat sibuk) dulu membuat HUD tidak
     * pernah muncul sampai reload. Ulangi beberapa kali sebelum menyerah. */
    for (let i = 0; !composite && i < 3; i++) {
      spriteCache.clear();
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
      build(doc.items);
    }
    if (!composite) return { error: 'sprite RoomUi kosong' };
    show();
    return { composite: { w: composite.w, h: composite.h }, hotspots: hotspots.length };
  }

  window.RC_ORIG_HUD = {
    show, hide, toggle, zoomCycle,
    isOn: () => root.classList.contains('on'),
    refresh: paint,
    elements: () => hotspots.map((h) => h.name),
    hotspots: () => hotspots.map((h) => ({ name: h.name, rect: h.rect.slice(), src: h.src })),
    stats: () => ({
      mode: 'orig-sprite',
      composite: composite ? { w: composite.w, h: composite.h, x0: composite.x0, y0: composite.y0, url: composite.url.length, solid: composite.solid } : null,
      hotspots: hotspots.length,
      texts: [...nums.keys()],
      scale, ox, oy,
    }),
    boot,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => boot().catch((e) => console.warn('[orig-hud]', e.message)));
  } else {
    boot().catch((e) => console.warn('[orig-hud]', e.message));
  }
})();
