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

  const NAMES = [
    'AppleCoreOutline', 'BananaPeelOutline', 'ChickenLegOutline',
    'Gem01Outline', 'Gem02Outline', 'Gem03Outline', 'Gem04Outline',
    'PizzaSliceOutline', 'SeaShell01Outline', 'SeaShell02Outline',
    'SodaCanOutline', 'StarfishOutline',
    'SnowmanIndoorEffect', 'StackOfLeavesEffect',
  ];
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
    try { await window.__rcAddPack('indoor_asset'); } catch { /* sudah dimuat */ }
    await window.__rcAddLib('indoor_asset');
  }

  function canvasOf(px) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = SIZE;
    cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px), SIZE, SIZE), 0, 0);
    return cv;
  }

  /* Render satu kelas jadi sprite; return true bila ada piksel tidak transparan
   * (kelas tanpa geometri = tidak dihitung "hidup"). */
  function build(name) {
    if (sprites.has(name)) return sprites.get(name);
    let cv = null;
    try {
      const px = window.__rcAtlas(`${name};0;0;1;1`, SIZE);
      let peak = 0;
      for (let i = 3; i < px.length; i += 4) { if (px[i] > peak) { peak = px[i]; if (peak > 8) break; } }
      cv = peak > 8 ? canvasOf(px) : null;
    } catch { cv = null; }
    sprites.set(name, cv);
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
    box.getContext('2d').drawImage(cv, 0, 0);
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
    if (box) box.remove();
    placed.delete(name);
  }

  function clear() {
    for (const name of [...placed.keys()]) remove(name);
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
  };
})();
