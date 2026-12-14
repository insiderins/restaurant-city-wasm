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
    buttonStreet: { ns: 'RC_GARDEN', fns: ['enter', 'goStreet'] },
    buttonChangeMenu: { ns: 'RC_MENU', fns: ['toggle', 'open'] },
    buttonDecorate: { ns: 'RC_FURN', fns: ['toggle', 'open'] },
    buttonHireFriends: { ns: 'RC_STAFF_PANEL', fns: ['toggle', 'open'] },
    buttonMessage: { ns: 'RC_INBOX', fns: ['toggle', 'open'] },
    buttonAvatar: { ns: 'RC_WARDROBE', fns: ['toggle', 'open'] },
    buttonAward: { ns: 'RC_INFO', fns: ['toggle', 'open'] },
    buttonMarket: { ns: 'RC_SHOP', fns: ['toggle', 'open'] },
    buttonMusicPlayer: { ns: 'RC_AUDIO', fns: ['toggleMute', 'toggle'] },
    buttonPhoto: { ns: 'RC_PHOTO', fns: ['toggle', 'open'] },
    mc_gift: { ns: 'RC_GIFT', fns: ['toggle', 'open'] },
    mc_level: { ns: 'RC_INFO', fns: ['toggle', 'open'] },
    mc_stars: { ns: 'RC_INFO', fns: ['toggle', 'open'] },
    mc_zoom: { ns: 'RC_ORIG_HUD', fns: ['zoomCycle'] },
  };

  /* Kotak cadangan untuk anak yang geometrinya tidak bisa dirender sendiri
   * (tri=0 walau lewat id numerik). Dipakai hanya untuk area klik. */
  const FALLBACK = {
    buttonChangeMenu: { x0: -34, y0: -34, x1: 34, y1: 34 },
    buttonHireFriends: { x0: -42, y0: -36, x1: 42, y1: 36 },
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
  /* Chrome CSS lama disembunyikan saat HUD asli hidup. Dock dibuat transparan
   * (bukan display:none) agar alat uji yang mengklik tab taman masih dapat
   * kotak klik yang sah. Toolbar debug dibiarkan hidup. */
  body.${BODY_CLASS} #rc-hud,
  body.${BODY_CLASS} #rc-status,
  body.${BODY_CLASS} #rc-unlocks,
  body.${BODY_CLASS} #rc-staff,
  body.${BODY_CLASS} #rc-wallet,
  body.${BODY_CLASS} #rc-pop-pill{display:none !important}
  body.${BODY_CLASS} #rc-dock{opacity:0 !important;pointer-events:auto !important}
  `;

  let built = false, scale = 1, ox = 0, oy = 0;
  let composite = null;              // {url,w,h,x0,y0}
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
    hot.el.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = ACT[hot.name];
      if (!act) return;
      const mod = window[act.ns];
      if (!mod) return;
      for (const fn of act.fns) {
        if (typeof mod[fn] === 'function') { mod[fn](); return; }
      }
    });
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
    built = true;
    document.head.appendChild(css);
    document.body.appendChild(root);

    composite = sprite(COMPOSITE, 0);
    if (!composite) return;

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
      const el = document.createElement('div');
      el.className = 'rc-oh-hot';
      el.dataset.act = it.name;
      el.title = it.name;
      el.style.left = rect[0].toFixed(2) + 'px';
      el.style.top = rect[1].toFixed(2) + 'px';
      el.style.width = rect[2].toFixed(2) + 'px';
      el.style.height = rect[3].toFixed(2) + 'px';
      stage.appendChild(el);
      const hot = { name: it.name, rect, el, src: b.ref };
      hotspots.push(hot);
      addHover(hot);
    }

    /* teks dinamis di posisi aslinya.
     * mc_level @ (346.1,22.2); tf_level lokal (85,-16), tf_point lokal (-64,-8);
     * tf_demand @ (592,14) di samping mc_demandIcon @ (576.45,21.7). */
    num('tf_level', 346.1 + 85 - 14, 22.2 - 16 + 1, 15, '#ffffff', '1');
    num('tf_point', 346.1 - 64 + 4, 22.2 - 8 + 2, 13, '#fff4c2', '0');
    num('tf_demand', 592 + 10, 21.7 + 12, 13, '#ffffff', '0');

    layout();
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

  let loop = null;
  function show() {
    root.classList.add('on');
    document.body.classList.add(BODY_CLASS);
    if (!loop) loop = setInterval(paint, 400);
    paint();
  }
  function hide() {
    root.classList.remove('on');
    document.body.classList.remove(BODY_CLASS);
    if (loop) { clearInterval(loop); loop = null; }
  }
  const toggle = () => (root.classList.contains('on') ? hide() : show());

  async function boot() {
    if (wantsCss()) return { disabled: true };
    try { await window.RC_UI_KIT.ready(); } catch (e) { /* pack mungkin sudah ada */ }
    if (!window.__rcBox) return { error: 'wasm belum siap' };
    /* library HUD harus dimuat eksplisit; tanpa ini semua bbox = tri 0 */
    try { if (window.__rcAddPack) await window.__rcAddPack('game_asset'); } catch (e) { /* sudah */ }
    try { await window.__rcAddLib('game_asset'); } catch (e) { /* sudah */ }
    const doc = await (await fetch(LAYOUT, { cache: 'no-store' })).json();
    build(doc.items);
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
