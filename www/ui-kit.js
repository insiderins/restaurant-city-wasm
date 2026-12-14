/* ui-kit.js — panel "UI Kit": semua kelas UI asli (game_asset) dirender nyata.
 *
 * Kenapa ada: remake memakai chrome HTML/CSS, jadi 798 kelas UI SWF asli
 * (tombol, ikon, panel, frame, tab) tidak pernah tampil padahal geometri dan
 * frame-nya ada di pack. Panel ini menjadikan setiap kelas bisa dilihat dan
 * dipakai sebagai sumber ikon — sama seperti panel Efek & Koleksi untuk animasi.
 *
 * API (window.RC_UI_KIT):
 *   open() / close() / toggle() / isOpen()
 *   list()        -> nama kelas yang sprite-nya sudah hidup
 *   all()         -> seluruh nama kelas UI
 *   stats()       -> {total, live, drawn, filtered}
 *   sprite(name)  -> dataURL PNG (atau null bila kosong)
 *   ready()       -> promise manifest katalog + pack siap
 *   search(q)     -> saring kartu (dipakai checker)
 */
(function () {
  'use strict';

  const CAT = 'assets/catalog.json';
  const LIB = 'game_asset';
  const SIZE = 44;

  let names = [];            // 798 nama kelas UI
  const FRAMES = new Map();  // nama -> jumlah frame (beberapa clip kosong di frame 0)
  let el = null, body = null, input = null, stat = null;
  let open = false, ready = null;
  const cache = new Map();   // name -> dataURL | null
  const cards = new Map();   // name -> {el, img}
  let filter = '';

  function waitApi(limit) {
    return new Promise((resolve) => {
      let n = 0;
      (function tick() {
        if (window.__rcAtlas && window.__rcBox) return resolve(true);
        if (++n > (limit || 300)) return resolve(false);
        setTimeout(tick, 50);
      })();
    });
  }

  async function boot() {
    const ok = await waitApi();
    if (!ok) throw new Error('renderer wasm belum siap');
    try { await window.__rcAddPack(LIB); } catch (e) { /* sudah dimuat */ }
    try { await window.__rcAddLib(LIB); } catch (e) { /* sudah dimuat */ }
    const res = await fetch(CAT, { cache: 'no-store' });
    const cat = await res.json();
    const cls = (cat.libs && cat.libs[LIB] && cat.libs[LIB].classes) || [];
    names = cls.map((c) => c.name);
    names.forEach((n, i) => FRAMES.set(n, cls[i].frames || 1));
    return names.length;
  }

  /* Gotcha terverifikasi: wasm mengekstrak kelas lewat NAMA POLOS
   * (`ButtonOk;0;0;1;1;0`), bukan `game_asset:ButtonOk` — bentuk ber-prefix
   * menghasilkan bbox kosong (tri=0) sehingga semua sprite jadi null. */
  function boxOf(name, frame) {
    const b = window.__rcBox(`${name};0;0;1;1;${frame | 0}`);
    if (!b) return null;
    return { x0: b[0], y0: b[1], x1: b[2], y1: b[3], tris: b[4] | 0 };
  }

  /* Render satu kelas jadi dataURL. Mengembalikan null bila geometry kosong
   * (kelas teks/layout) supaya kartu bisa ditandai "tanpa bentuk". */
  function renderAt(name, frame, S) {
    const box = boxOf(name, frame);
    if (!box || box.tris <= 0) return null;
    const bw = Math.max(0, box.x1 - box.x0), bh = Math.max(0, box.y1 - box.y0);
    if (!(bw > 0 && bh > 0)) return null;
    const inner = S - 8;
    const s = Math.min(inner / bw, inner / bh, 4);
    const bx = (S - bw * s) / 2 - box.x0 * s;
    const by = (S - bh * s) / 2 - box.y0 * s;
    const px = window.__rcAtlas(`${name};${bx.toFixed(2)};${by.toFixed(2)};${s.toFixed(4)};1;${frame | 0}`, S);
    if (!px || px.length !== S * S * 4) return null;
    let solid = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i] > 8) solid++;
    if (!solid) return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d');
    const img = g.createImageData(S, S);
    img.data.set(px);
    g.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  }

  function sprite(name, size) {
    const S = size || SIZE;
    if (cache.has(name)) return cache.get(name);
    /* Beberapa clip UI (CoinsAdded, MoneyEarned, GlowingText) kosong di frame 0
     * karena bentuknya baru muncul belakangan — pindai frame pertama yang
     * menghasilkan piksel, jangan langsung menandai kelas itu mati. */
    const nf = Math.min(Math.max(FRAMES.get(name) || 1, 1), 8);
    let url = null;
    for (let f = 0; f < nf && !url; f++) url = renderAt(name, f, S);
    if (!url) return null;
    cache.set(name, url);
    return url;
  }

  /* ------------------------------------------------------------ panel UI */
  function style() {
    if (document.getElementById('rc-uikit-css')) return;
    const st = document.createElement('style');
    st.id = 'rc-uikit-css';
    st.textContent = `
      .rc-ukpanel{position:fixed;inset:max(18px,4vh) max(18px,6vw);z-index:72;display:none;
        flex-direction:column;background:linear-gradient(180deg,#fffaf0,#f5ead7);
        border:3px solid #c9a86c;border-radius:18px;box-shadow:0 24px 60px rgba(60,40,10,.35);
        font-family:"Trebuchet MS",Verdana,sans-serif;color:#4a3a25;overflow:hidden}
      .rc-ukpanel.is-open{display:flex}
      .rc-ukhead{display:flex;align-items:center;gap:10px;padding:12px 16px;
        background:linear-gradient(180deg,#f9e3a8,#ecc476);border-bottom:2px solid #c9a86c}
      .rc-ukhead b{font-size:15px;letter-spacing:.02em}
      .rc-ukhead small{opacity:.75;font-weight:400}
      .rc-uksearch{margin-left:auto;padding:6px 10px;border-radius:9px;border:1px solid #b89356;
        background:#fffdf7;font:inherit;font-size:12px;min-width:160px}
      .rc-ukclose{border:0;background:transparent;font-size:22px;line-height:1;cursor:pointer;color:#8a6a33}
      .rc-ukbody{flex:1;overflow:auto;padding:14px;display:grid;gap:10px;
        grid-template-columns:repeat(auto-fill,minmax(112px,1fr))}
      .rc-ukcard{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 6px 10px;
        background:#fffdf7;border:1px solid #e4d2b0;border-radius:11px;min-height:86px}
      .rc-ukcard img{width:44px;height:44px;object-fit:contain;image-rendering:auto}
      .rc-ukcard .rc-uk-no{width:44px;height:44px;border:1px dashed #cdb995;border-radius:8px;
        display:flex;align-items:center;justify-content:center;font-size:9px;color:#a8916c}
      .rc-ukcard .rc-ukname{font-size:9.5px;line-height:1.15;text-align:center;word-break:break-word;
        color:#5b4626;max-height:2.3em;overflow:hidden}
      .rc-ukfoot{display:flex;align-items:center;gap:10px;padding:8px 14px;border-top:1px solid #ddc9a4;
        background:#f7ead0;font-size:11px;color:#6b5432}
    `;
    document.head.appendChild(st);
  }

  function build() {
    if (el) return el;
    style();
    const wrap = document.createElement('div');
    wrap.id = 'rc-ui-kit';
    wrap.className = 'rc-ukpanel';
    wrap.innerHTML = '<div class="rc-ukhead"><b>UI Kit</b><small>kelas UI asli game_asset</small>' +
      '<input class="rc-uksearch" type="search" placeholder="cari kelas…" aria-label="Cari kelas UI">' +
      '<button type="button" class="rc-ukclose" title="Tutup">&times;</button></div>' +
      '<div class="rc-ukbody" id="rc-ukbody"></div>' +
      '<div class="rc-ukfoot"><span id="rc-ukstat"></span></div>';
    document.body.appendChild(wrap);
    el = wrap;
    body = wrap.querySelector('#rc-ukbody');
    input = wrap.querySelector('.rc-uksearch');
    stat = wrap.querySelector('#rc-ukstat');
    wrap.querySelector('.rc-ukclose').addEventListener('click', close);
    input.addEventListener('input', () => { filter = input.value.trim().toLowerCase(); search(filter); });
    return wrap;
  }

  /* Bangun kartu bertahap (batch 28 per frame) supaya panel tidak membekukan
   * render loop game saat 798 kelas dirender lewat wasm. */
  let buildToken = 0;
  function fill() {
    const token = ++buildToken;
    cards.clear();
    body.textContent = '';
    const list = names.slice();
    let i = 0;
    const batch = () => {
      if (token !== buildToken) return;
      const end = Math.min(list.length, i + 28);
      for (; i < end; i++) {
        const name = list[i];
        const card = document.createElement('div');
        card.className = 'rc-ukcard';
        card.dataset.name = name;
        card.title = name;
        const url = sprite(name);
        if (url) {
          const img = document.createElement('img');
          img.src = url;
          img.alt = name;
          img.draggable = false;
          card.appendChild(img);
        } else {
          const no = document.createElement('span');
          no.className = 'rc-uk-no';
          no.textContent = 'teks';
          card.appendChild(no);
        }
        const lab = document.createElement('span');
        lab.className = 'rc-ukname';
        lab.textContent = name;
        card.appendChild(lab);
        body.appendChild(card);
        cards.set(name, card);
      }
      sys();
      if (i < list.length) requestAnimationFrame(batch);
    };
    requestAnimationFrame(batch);
  }

  function sys() {
    if (!stat) return;
    const drawn = names.filter((n) => !!cache.get(n)).length;
    stat.textContent = `${names.length} kelas · ${drawn} sprite hidup · ${cards.size} kartu`;
  }

  function search(q) {
    const f = (q == null ? filter : q).toLowerCase();
    filter = f;
    let shown = 0;
    cards.forEach((card, name) => {
      const hit = !f || name.toLowerCase().includes(f);
      card.style.display = hit ? '' : 'none';
      if (hit) shown++;
    });
    if (stat) {
      const drawn = names.filter((n) => !!cache.get(n)).length;
      stat.textContent = `${names.length} kelas · ${drawn} sprite hidup · ${shown} tampil`;
    }
    return shown;
  }

  function openPanel() {
    build().classList.add('is-open');
    open = true;
    if (!names.length) {
      ready = ready || boot();
      ready.then(() => { if (open) { fill(); } }).catch((e) => console.warn('[uikit]', e.message));
    } else if (!cards.size) {
      fill();
    }
    return ready || Promise.resolve(names.length);
  }

  function close() { open = false; if (el) el.classList.remove('is-open'); }
  const toggle = () => (open ? close() : openPanel());

  window.RC_UI_KIT = {
    open: openPanel, close, toggle, isOpen: () => open,
    all: () => names.slice(),
    list: () => names.filter((n) => !!cache.get(n)),
    sprite: (n) => sprite(n),
    stats: () => ({
      total: names.length,
      live: names.filter((n) => !!cache.get(n)).length,
      drawn: cache.size,
      cards: cards.size,
      filtered: search(),
    }),
    search,
    ready: () => (ready = ready || boot()),
  };
})();
