/* furniture-panel.js — Decorate / Furniture Shop bottom dock rendered 100% from
 * SWF ItemChooserScene2 (cid 2099) + restaurant-catalog.json (_restaurant.bin).
 */
(function () {
  'use strict';

  const PAGE = 12;
  const CATS = [
    { key: 'Chair', cid: 'ChairIcon', label: 'Chair' },
    { key: 'Table', cid: 'game_asset:1154', label: 'Table' },
    { key: 'Door', cid: 'game_asset:2083', label: 'Door' },
    { key: 'WallDecoration', cid: 'game_asset:2096', label: 'Wall Decor' },
    { key: 'Decor', cid: 'DecorIcon', label: 'Decor' },
    { key: 'FloorTile', cid: 'game_asset:2093', label: 'Floor Tile' },
    { key: 'Wallpaper', cid: 'WallpaperIcon', label: 'Wallpaper' },
    { key: 'Functional', cid: 'FunctionalIcon', label: 'Functional' },
    { key: 'Outdoor', cid: 'game_asset:582', label: 'Outdoor' },
    { key: 'Kitchen', cid: 'game_asset:2087', label: 'Kitchen' },
    { key: 'Award', cid: 'game_asset:183', label: 'Awards' },
  ];

  const TABS = [
    { key: 'new', cls: 'game_asset:73' },
    { key: 'shop', cls: 'game_asset:76' },
    { key: 'cash', cls: 'game_asset:153' },
    { key: 'own', cls: 'InventoryCrate' },
  ];

  const cv = document.createElement('canvas');
  cv.id = 'rc-furn-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:55;display:none;pointer-events:auto';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let isOpenFlag = false;
  let tab = 'shop';
  let cat = 'Table';
  let page = 0;
  let catalog = null;
  let sp = null;
  let hits = [];

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  async function ensureAssets() {
    if (!catalog) {
      const r = await fetch('assets/restaurant-catalog.json');
      catalog = await r.json();
    }
    if (!sp) {
      await window.RC_SWF.ensureLibs(['game_asset', 'indoor_asset', 'outdoor_asset']);
      const S = window.RC_SWF;
      sp = {
        panel: S.sprite('ItemChoosePanel3', 0, 1.0),
        itemBtn: S.sprite('BaseButton', 0, 1.0),
        arrowL: S.sprite('Arrow', 0, 1.0),
        arrowR: S.sprite('ArrowRight', 0, 1.0),
        sell: S.sprite('SellItem', 0, 1.0),
        gift: S.sprite('SendGift', 0, 1.0),
        clear: S.sprite('ButtonClearRoom', 0, 1.0),
        ok: S.sprite('ButtonOk', 0, 1.0),
        cashIcon: S.sprite('CashIcon', 0, 0.7),
        tabs: {},
        cats: {},
      };
      for (const t of TABS) {
        sp.tabs[t.key] = [0, 1, 2].map((f) => S.sprite(t.cls, f, 1.0));
      }
      for (const c of CATS) {
        sp.cats[c.key] = [0, 1, 2, 3].map((f) => S.sprite(c.cid, f, 1.0));
      }
    }
  }

  function currentItems() {
    if (!catalog) return [];
    const st = window.RC_SIM?.sim?.state;
    if (tab === 'own') {
      const inv = st?.inventory || [];
      const counts = new Map();
      for (const it of inv) {
        const n = it.name || it.cls;
        if (n) counts.set(n, (counts.get(n) || 0) + 1);
      }
      const grp = catalog[cat]?.items || [];
      return grp.filter((i) => counts.has(i.cls) || counts.has(i.name)).map((i) => ({
        ...i,
        count: counts.get(i.cls) || counts.get(i.name) || 1,
      }));
    }
    const grp = catalog[cat]?.items || [];
    if (tab === 'cash') return grp.filter((i) => i.cashCost > 0);
    if (tab === 'new') return grp.filter((i) => i.new || i.cashCost > 0).slice(0, 24);
    return grp.filter((i) => i.cost > 0 || i.cashCost > 0);
  }

  function render() {
    if (!isOpenFlag) return;
    requestAnimationFrame(render);
    if (!sp || !catalog) return;
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const scale = Math.min(1.05, Math.max(0.62, (W - 24) / 760));
    const pw = 760 * scale, ph = 248 * scale;
    const bx = (W - pw) / 2;
    const by = H - ph - 6;

    const px = (x) => bx + x * scale;
    const py = (y) => by + y * scale;
    const hit = (x, y, w, h, fn) => hits.push({ x: px(x), y: py(y), w: w * scale, h: h * scale, fn });

    // Panel background (ItemChoosePanel3 is 760x220)
    g.save();
    g.fillStyle = '#f4f4f4';
    g.strokeStyle = '#7a7a7a';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(px(0), py(28), 760 * scale, 220 * scale, 14 * scale);
    g.fill();
    g.stroke();
    g.restore();
    if (sp.panel) g.drawImage(sp.panel.cv, px(0), py(28), 760 * scale, 220 * scale);

    // 4 top tabs: NEW!, SHOP, Cash, Crate
    const tabXs = [52, 116, 180, 244];
    TABS.forEach((t, idx) => {
      const spr = sp.tabs[t.key][tab === t.key ? 2 : 0] || sp.tabs[t.key][0];
      if (spr) S.draw(g, spr, px(tabXs[idx]), py(14), scale, scale);
      hit(tabXs[idx] - 28, -4, 56, 40, () => { tab = t.key; page = 0; });
    });

    // Green OK Checkmark top-right of dock
    if (sp.ok) S.draw(g, sp.ok, px(690), py(-32), scale, scale);
    hit(688, -34, 64, 68, () => close());

    // 11 Category tabs
    const catXs = [88, 138, 196, 255, 313, 371, 429, 488, 546, 605, 665];
    CATS.forEach((c, idx) => {
      const active = cat === c.key;
      const arr = sp.cats[c.key] || [];
      const spr = arr[active ? 2 : 0] || arr[0];
      if (spr) S.draw(g, spr, px(catXs[idx]), py(46), scale * (active ? 1.08 : 0.95), scale * (active ? 1.08 : 0.95));
      hit(catXs[idx] - 24, 24, 48, 44, () => { cat = c.key; page = 0; });
    });

    // Sell, Gift, Clear Room, Arrows
    if (sp.sell) S.draw(g, sp.sell, px(37), py(66), scale, scale);
    hit(14, 42, 46, 48, () => { window.RC_SELL?.toggle?.(); });
    if (sp.gift) S.draw(g, sp.gift, px(721), py(66), scale, scale);
    hit(698, 42, 46, 48, () => { window.RC_GIFT?.open?.(); });
    if (sp.clear) S.draw(g, sp.clear, px(724), py(210), scale * 0.9, scale * 0.9);

    const items = currentItems();
    const pages = Math.max(1, Math.ceil(items.length / PAGE));
    page = Math.min(page, pages - 1);

    if (sp.arrowL) S.draw(g, sp.arrowL, px(32), py(152), scale, scale);
    hit(12, 128, 40, 50, () => { page = (page - 1 + pages) % pages; });
    if (sp.arrowR) S.draw(g, sp.arrowR, px(728), py(152), scale, scale);
    hit(708, 128, 40, 50, () => { page = (page + 1) % pages; });

    // 2x6 grid of ItemButtons
    const slice = items.slice(page * PAGE, (page + 1) * PAGE);
    const colXs = [130, 230, 330, 430, 530, 630];
    const rowYs = [116, 202];

    for (let i = 0; i < slice.length; i++) {
      const it = slice[i];
      const col = i % 6;
      const row = Math.floor(i / 6);
      const cx = colXs[col];
      const cy = rowYs[row];

      if (sp.itemBtn) S.drawCenter(g, sp.itemBtn, px(cx), py(cy), scale * 0.92, scale * 0.92);
      const itemSpr = S.sprite(it.cls, 0, 1.0);
      if (itemSpr) S.drawFit(g, itemSpr, px(cx), py(cy - 6), 62 * scale, 52 * scale);

      if (it.cashCost > 0) {
        if (sp.cashIcon) S.draw(g, sp.cashIcon, px(cx - 22), py(cy + 14), scale * 0.65, scale * 0.65);
        S.text(g, String(it.cashCost), px(cx + 6), py(cy + 26), { size: Math.round(12 * scale) });
      } else {
        S.text(g, String(it.cost), px(cx), py(cy + 26), { size: Math.round(12 * scale) });
      }

      hit(cx - 46, cy - 42, 92, 82, () => {
        const sim = window.RC_SIM?.sim;
        if (sim && typeof sim.buyFurniture === 'function') {
          sim.buyFurniture(it.cls, it.cost);
        } else if (window.RC_PLACE?.start) {
          window.RC_PLACE.start(it.cls);
        }
      });
    }
  }

  // Pass through pointer events outside dock to let player place items in room
  window.addEventListener('mousemove', (e) => {
    if (!isOpenFlag) return;
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const over = hits.some((h) => mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h);
    const scale = Math.min(1.05, Math.max(0.62, (W - 24) / 760));
    const inDock = my >= H - 256 * scale;
    cv.style.pointerEvents = (over || inDock) ? 'auto' : 'none';
  }, true);

  cv.addEventListener('click', (e) => {
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) {
        h.fn();
        return;
      }
    }
  });

  async function open(initialCat) {
    if (initialCat) cat = initialCat;
    isOpenFlag = true;
    cv.style.display = 'block';
    await ensureAssets();
    requestAnimationFrame(render);
  }

  function close() {
    isOpenFlag = false;
    cv.style.display = 'none';
  }

  window.RC_FURN = { open, close, toggle: () => isOpenFlag ? close() : open(), isOpen: () => isOpenFlag };
})();
