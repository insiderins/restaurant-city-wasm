/* furniture-panel.js — dock toko furnitur & dekorasi ala Restaurant City asli (1000438823.jpg).
 * Ruangan restoran tetap terlihat di atas; dock putih di bawah menampilkan 11 tab kategori,
 * sub-tab NEW!/SHOP/RC Cash/Inventory, grid 2x6 sprite asli indoor_asset, dan tombol ✓ Done.
 * API: window.RC_FURN = { open, close, toggle, isOpen }
 */
(() => {
  'use strict';

  let root = null, openState = false, cat = 'table', sub = 'shop', page = 0;
  let LIB = null;
  const thumbCache = new Map();

  const sim = () => window.RC_SIM && window.RC_SIM.sim;

  const CATS = [
    { key: 'chair', label: 'Kursi', ico: '🪑', base: 60 },
    { key: 'table', label: 'Meja', ico: '🍽️', base: 90 },
    { key: 'door', label: 'Pintu', ico: '🚪', base: 80 },
    { key: 'window', label: 'Jendela', ico: '🪟', base: 120 },
    { key: 'walldecoration', label: 'Hiasan', ico: '🖼️', base: 50 },
    { key: 'floortile', label: 'Lantai', ico: '🏁', base: 80 },
    { key: 'wallpaper', label: 'Dinding', ico: '🎨', base: 120 },
    { key: 'functional', label: 'Fungsional', ico: '⚙️', base: 100 },
    { key: 'outdoor', label: 'Outdoor', ico: '🌿', base: 70 },
    { key: 'kitchen', label: 'Dapur', ico: '🍳', base: 150 },
    { key: 'award', label: 'Trofi', ico: '🏆', base: 200 },
  ];

  const css = document.createElement('style');
  css.id = 'rc-furn-style';
  css.textContent = `
  #rc-furn-panel{
    position:fixed;left:0;right:0;bottom:8px;z-index:54;display:none;justify-content:center;
    pointer-events:none;font-family:var(--rc-hfont,"Trebuchet MS",sans-serif);user-select:none;
  }
  #rc-furn-panel.on{display:flex}
  .rc-fn-wrap{position:relative;width:min(760px,calc(100vw - 24px));pointer-events:auto}
  .rc-fn-top{display:flex;align-items:flex-end;justify-content:space-between;padding:0 10px;margin-bottom:-6px;position:relative;z-index:2;gap:6px}
  .rc-fn-subs{display:flex;gap:4px;align-items:flex-end}
  .rc-fn-sub{
    height:30px;padding:0 8px;border-radius:8px 8px 0 0;border:2px solid #75797d;border-bottom:0;
    background:linear-gradient(#f5f5f5,#dcdcdc);cursor:pointer;font-size:11px;color:#fff;text-shadow:var(--rc-hstroke);
  }
  .rc-fn-sub.on{background:linear-gradient(#fff,#ffe58f);border-color:#d99a16}
  .rc-fn-cats{display:flex;gap:4px;align-items:center;flex-wrap:wrap;justify-content:center}
  .rc-fn-cat{
    width:36px;height:36px;border-radius:50%;border:2.5px solid #8c9094;background:linear-gradient(#fff,#e4e6e8);
    cursor:pointer;display:grid;place-items:center;font-size:17px;box-shadow:0 2px 5px rgba(0,0,0,.2);padding:0;
  }
  .rc-fn-cat.on{border-color:#f0a518;background:linear-gradient(#fff7d1,#ffd659);box-shadow:0 0 0 2.5px #fff,0 0 10px rgba(240,165,24,.7)}
  .rc-fn-done{
    flex:none;width:44px;height:44px;border-radius:10px;border:3px solid #2e6b14;
    background:linear-gradient(#7fe043,#4ea822);color:#fff;font-size:26px;font-weight:900;
    cursor:pointer;display:grid;place-items:center;text-shadow:0 2px 0 #24520e;box-shadow:0 3px 0 rgba(0,0,0,.25);
  }
  .rc-fn-dock{
    background:linear-gradient(180deg,#ffffff 0%,#ece9ec 100%);
    border:3px solid #a6abae;border-radius:18px;box-shadow:inset 0 2px 0 #fff,0 6px 18px rgba(0,0,0,.28);
    padding:12px 10px 10px;display:flex;align-items:center;gap:8px;
  }
  .rc-fn-nav{flex:none;width:30px;height:94px;border-radius:8px;border:2px solid #9c6a09;background:linear-gradient(#f5c73d,#e39b14);cursor:pointer;display:grid;place-items:center}
  .rc-fn-nav:disabled{background:linear-gradient(#e0e0e0,#c5c5c5);border-color:#9e9e9e;opacity:.6;cursor:default}
  .rc-fn-grid{flex:1;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-template-rows:repeat(2,66px);gap:7px}
  .rc-fn-item{
    position:relative;border-radius:10px;border:2.5px solid #7d8084;background:linear-gradient(#f8f8f8,#dee0e3);
    cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:3px;overflow:hidden;
    transition:transform .1s,border-color .1s;
  }
  .rc-fn-item:hover{transform:translateY(-2px);border-color:#f0a518}
  .rc-fn-item canvas{width:54px;height:44px;display:block}
  .rc-fn-price{position:absolute;bottom:2px;left:0;right:0;text-align:center;font-size:12px;color:#fff;text-shadow:var(--rc-hstroke);line-height:1}
  .rc-fn-new{position:absolute;top:2px;left:4px;background:#ffd43b;color:#3b2a1e;font-size:9px;font-weight:900;padding:1px 4px;border-radius:4px;border:1px solid #8a6400}
  `;

  function classify(name) {
    const n = name.toLowerCase();
    if (/chair|stool|sofa|bench|booth/.test(n)) return 'chair';
    if (/table|counter|desk/.test(n)) return 'table';
    if (/door/.test(n)) return 'door';
    if (/window/.test(n)) return 'window';
    if (/floortile|floor/.test(n)) return 'floortile';
    if (/wall\d|^wall/.test(n)) return 'wallpaper';
    if (/stove|oven|grill|fridge|blender|kitchen/.test(n)) return 'kitchen';
    if (/award|trophy|cup|medal/.test(n)) return 'award';
    if (/tree|flower|plant|bush|fence|garden/.test(n)) return 'outdoor';
    if (/picture|clock|sign|poster|lamp/.test(n)) return 'walldecoration';
    if (/toilet|sink|trash|bin|arcade|tv|radio/.test(n)) return 'functional';
    return 'walldecoration';
  }

  async function ensureLib() {
    if (LIB) return LIB;
    try {
      const r = await fetch('assets/indoor_asset/library.json');
      const j = await r.json();
      const map = new Map();
      const classes = j.classes || {};
      for (const k of Object.keys(classes)) {
        const c = classify(k);
        if (!map.has(c)) map.set(c, []);
        map.get(c).push(k);
      }
      LIB = map;
    } catch (e) { LIB = new Map(); }
    return LIB;
  }

  function drawThumb(cls, cv) {
    const g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    if (!window.__rcBox || !window.__rcAtlas) return;
    let cached = thumbCache.get(cls);
    if (cached === undefined) {
      try {
        const b = window.__rcBox(`${cls};0;0;1;1;0`);
        if (b && (b[4] | 0) > 0) {
          const w = Math.max(1, Math.ceil(b[2] - b[0])), h = Math.max(1, Math.ceil(b[3] - b[1]));
          const S = Math.max(w, h) + 4;
          const px = window.__rcAtlas(`${cls};${(2 - b[0]).toFixed(2)};${(2 - b[1]).toFixed(2)};1.0;1;0`, S);
          if (px && px.length === S * S * 4) {
            const tmp = document.createElement('canvas');
            tmp.width = tmp.height = S;
            const imgd = tmp.getContext('2d').createImageData(S, S);
            imgd.data.set(px);
            tmp.getContext('2d').putImageData(imgd, 0, 0);
            cached = { tmp, w, h };
          } else cached = null;
        } else cached = null;
      } catch (e) { cached = null; }
      thumbCache.set(cls, cached);
    }
    if (cached) {
      const sc = Math.min((cv.width - 4) / cached.w, (cv.height - 4) / cached.h);
      const dw = cached.w * sc, dh = cached.h * sc;
      g.drawImage(cached.tmp, 2, 2, cached.w, cached.h, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
    }
  }

  async function render() {
    if (!root) return;
    const lib = await ensureLib();
    const s = sim();
    const cObj = CATS.find(c => c.key === cat) || CATS[0];
    let items = [];

    if (sub === 'own') {
      const inv = (s && s.state && s.state.inventory) || [];
      items = inv.map((it, idx) => ({ name: it.name, price: 0, own: true, id: it.id, idx }));
    } else {
      const list = lib.get(cat) || [];
      items = list.map((name, i) => ({ name, price: cObj.base + (i % 6) * 50, isNew: i < 2 }));
      if (sub === 'new') items = items.slice(0, 12);
    }

    const PER = 12;
    const pages = Math.max(1, Math.ceil(items.length / PER));
    if (page >= pages) page = pages - 1;
    const vis = items.slice(page * PER, page * PER + PER);

    const grid = root.querySelector('.rc-fn-grid');
    grid.innerHTML = '';
    for (const it of vis) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rc-fn-item';
      btn.title = `${it.name} (${it.own ? 'Gudang' : it.price + ' koin'})`;
      btn.innerHTML = `
        ${it.isNew ? '<span class="rc-fn-new">NEW!</span>' : ''}
        <canvas width="54" height="44"></canvas>
        <div class="rc-fn-price">${it.own ? 'Taruh' : it.price}</div>
      `;
      drawThumb(it.name, btn.querySelector('canvas'));
      btn.addEventListener('click', () => {
        if (!s) return;
        if (cat === 'floortile' || cat === 'wallpaper') {
          const role = cat === 'floortile' ? 'floor' : 'wall';
          if (s.buySkin && s.buySkin(role, it.name, it.price)) {
            window.RC_SKIN && window.RC_SKIN.apply && window.RC_SKIN.apply();
            window.RC_ORIG_HUD && window.RC_ORIG_HUD.refresh();
            window.RC_PANEL_KIT?.toast?.(`${it.name} diterapkan!`);
          } else {
            window.RC_PANEL_KIT?.toast?.('Koin tidak cukup');
          }
          return;
        }
        if (!it.own) {
          if (s.buyFurniture && !s.buyFurniture(it.name, it.price)) {
            window.RC_PANEL_KIT?.toast?.('Koin tidak cukup');
            return;
          }
          window.RC_ORIG_HUD && window.RC_ORIG_HUD.refresh();
        }
        if (window.RC_PLACE && window.RC_PLACE.start) {
          close();
          window.RC_PLACE.start(it.name);
        } else {
          window.RC_PANEL_KIT?.toast?.(`${it.name} dibeli!`);
        }
      });
      grid.appendChild(btn);
    }

    root.querySelector('#fn-prev').disabled = page <= 0;
    root.querySelector('#fn-next').disabled = page >= pages - 1;
    root.querySelectorAll('.rc-fn-cat').forEach(b => b.classList.toggle('on', b.dataset.cat === cat));
    root.querySelectorAll('.rc-fn-sub').forEach(b => b.classList.toggle('on', b.dataset.sub === sub));
  }

  function build() {
    if (root) return;
    document.head.appendChild(css);
    root = document.createElement('div');
    root.id = 'rc-furn-panel';
    root.innerHTML = `
      <div class="rc-fn-wrap">
        <div class="rc-fn-top">
          <span title="Kasir" style="font-size:24px;margin-right:4px">🧾</span><div class="rc-fn-subs">
            <button type="button" class="rc-fn-sub" data-sub="new">NEW!</button>
            <button type="button" class="rc-fn-sub on" data-sub="shop">SHOP</button>
            <button type="button" class="rc-fn-sub" data-sub="own">Crate</button>
          </div>
          <div class="rc-fn-cats">
            ${CATS.map(c => `<button type="button" class="rc-fn-cat" data-cat="${c.key}" title="${c.label}">${c.ico}</button>`).join('')}
          </div>
          <div style="display:flex;align-items:center;gap:6px"><button type="button" id="fn-gift" title="Hadiah" style="border:0;background:none;cursor:pointer;padding:0;width:36px;height:36px"><img src="assets/ui/ButtonIngredientGift.png" width="36" height="36" alt=""></button><button type="button" class="rc-fn-done" id="fn-done" title="Selesai">&#10003;</button></div>
        </div>
        <div class="rc-fn-dock">
          <button type="button" class="rc-fn-nav" id="fn-prev"><img src="assets/ui/Arrow.png" width="16" alt="<"></button>
          <div class="rc-fn-grid"></div>
          <button type="button" class="rc-fn-nav" id="fn-next"><img src="assets/ui/ArrowRight.png" width="16" alt=">"></button>
        </div>
      </div>
    `;
    document.body.appendChild(root);

    root.querySelector('#fn-done').addEventListener('click', close);
    root.querySelector('#fn-gift')?.addEventListener('click', () => { close(); window.RC_GIFT && window.RC_GIFT.open && window.RC_GIFT.open(); });
    root.querySelector('#fn-prev').addEventListener('click', () => { if (page > 0) { page--; render(); } });
    root.querySelector('#fn-next').addEventListener('click', () => { page++; render(); });
    root.querySelectorAll('.rc-fn-cat').forEach(b => b.addEventListener('click', () => { cat = b.dataset.cat; page = 0; render(); }));
    root.querySelectorAll('.rc-fn-sub').forEach(b => b.addEventListener('click', () => { sub = b.dataset.sub; page = 0; render(); }));
  }

  function open() { build(); openState = true; root.classList.add('on'); render(); }
  function close() { openState = false; if (root) root.classList.remove('on'); }
  function toggle() { openState ? close() : open(); }

  window.RC_FURN = { open, close, toggle, isOpen: () => openState };
})();
