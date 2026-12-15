/* menu.js — Clean Menu & Ingredients screen from SWF MenuBg, ButtonMenuStarter,
 * recipe-icons.json, and IngredientItemChooserScene.
 */
(function () {
  'use strict';

  const COURSES = ['Starter', 'Main', 'Dessert', 'Drink'];
  const ING_PAGE = 12;
  const DISH_PAGE = 4;

  const cv = document.createElement('canvas');
  cv.id = 'rc-menu-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:62;display:none;cursor:pointer';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let isOpenFlag = false;
  let rafId = 0;
  let course = 0;
  let dishPage = 0;
  let ingPage = 0;
  let lockedIngs = new Set();
  let recIcons = null;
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

  async function ensureSprites() {
    if (!recIcons) {
      try {
        recIcons = await fetch('assets/recipe-icons.json').then((r) => r.json());
      } catch { recIcons = { icons: {}, meta: {} }; }
    }
    if (sp) return sp;
    await window.RC_SWF.ensureLibs(['game_asset', 'ingredient_asset']);
    const S = window.RC_SWF;
    sp = {
      bg: S.sprite('MenuBg', 0, 1.0),
      // All 4 course tabs use ButtonMenuStarter (cid 553) in original SWF!
      tabInactive: S.sprite('ButtonMenuStarter', 0, 1.0),
      tabActive: S.sprite('ButtonMenuStarter', 2, 1.0) || S.sprite('ButtonMenuStarter', 1, 1.0),
      btnLevelUp: S.sprite('ButtonLevelUp', 0, 1.0),
      btnLearn: S.sprite('LearnButton', 0, 1.0),
      ingSlot: S.sprite('IndredientContainer', 0, 1.0),
      crate: S.sprite('InventoryCrate', 0, 0.45),
      lock: S.sprite('game_asset_fla.Lock_535', 0, 0.9),
      stars: [0, 1, 2, 3, 4].map((f) => S.sprite('StarRating', f, 1.0)),
      arrowL: S.sprite('Arrow', 0, 1.0),
      arrowR: S.sprite('ArrowRight', 0, 1.0),
      arrow2L: S.sprite('Arrow2', 0, 1.0),
      arrow2R: S.sprite('Arrow2Right', 0, 1.0),
      myRest: S.sprite('game_asset:1216', 0, 0.55),
      market: S.sprite('game_asset:518', 0, 0.95),
      shout: S.sprite('ShoutButton', 0, 0.9),
      levelIcon: S.sprite('game_asset:1092', 0, 1.0),
      cashIcon: S.sprite('CashIcon', 0, 1.0),
      pfCash: S.sprite('game_asset:141', 0, 1.0),
    };
    return sp;
  }

  function recipesForCourse() {
    const all = window.RRC?.REC || [];
    const targetG = COURSES[course];
    const meta = recIcons?.meta || {};
    const filtered = [];
    all.forEach((r, idx) => {
      const name = String(r[0]).replace(/&amp;/g, '&');
      const m = meta[name];
      if (m && m.g) {
        if (m.g === targetG) filtered.push({ r, idx, name });
      } else {
        const gIdx = idx < 23 ? 0 : idx < 60 ? 1 : idx < 87 ? 2 : 3;
        if (gIdx === course) filtered.push({ r, idx, name });
      }
    });
    return filtered;
  }

  function dishSprite(name, idx) {
    const S = window.RC_SWF;
    const mapped = recIcons?.icons?.[name];
    if (mapped) {
      const s = S.sprite(mapped, 0, 1.0);
      if (s) return s;
    }
    if (course === 3) {
      const n = String((idx % 20) + 1).padStart(2, '0');
      return S.sprite(`DrinkItem${n}`, 0, 1.0) || S.sprite('DrinkItem01', 0, 1.0);
    }
    return S.sprite(`FoodItem${idx % 93}`, 0, 1.0) || S.sprite('FoodItem0', 0, 1.0);
  }

  function ingSprite(name) {
    const S = window.RC_SWF;
    const raw = String(name || '');
    const clean = raw.replace(/[^a-zA-Z0-9]/g, '');
    const parts = raw.trim().split(/\s+/);
    const last = parts[parts.length - 1] || '';
    const map = { BayLeaf: 'Bayleaf', BellPepper: 'Pepper', RedPepper: 'Pepper', GreenPepper: 'Pepper', ChiliPepper: 'Chili', Chili: 'Chilli', Beans: 'Bean', GreenBeans: 'Bean' };
    return S.sprite(clean, 0, 1.0)
      || S.sprite(map[clean] || '', 0, 1.0)
      || S.sprite(clean.replace(/s$/, ''), 0, 1.0)
      || S.sprite(last, 0, 1.0)
      || S.sprite(raw, 0, 1.0);
  }

  function toggleMenuDish(name) {
    const sim = window.RC_SIM?.sim;
    if (!sim || !sim.state) return;
    const st = sim.state;
    const menu = Array.isArray(st.menu) ? st.menu : (st.menu = []);
    const isSelected = menu.includes(name);
    if (isSelected) {
      if (sim.setMenu(name, false)) window.RC_SIM?.save?.();
      return;
    }
    if (sim.setMenu(name, true)) {
      window.RC_SIM?.save?.();
      return;
    }
    // When only 1 slot exists at level 1, clicking another unlocked dish swaps it in
    const slots = typeof sim.menuSlots === 'function' ? sim.menuSlots() : 1;
    if (slots === 1 && Number(st.recipes?.[name]) > 0) {
      st.menu = [name];
      sim.emit?.('menu', { name, on: true });
      window.RC_SIM?.save?.();
    }
  }

  function draw() {
    if (!isOpenFlag || !sp) return;
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const sim = window.RC_SIM?.sim;
    const st = sim?.state || { coins: 1030, cash: 0, points: 2, level: 1, menu: [], recipes: {}, ingredients: {} };

    // Background MenuBg + subtle restaurant chair silhouettes (matching 8e4bf117.jpeg)
    g.fillStyle = '#ebe1c8';
    g.fillRect(0, 0, W, H);
    const tableY = Math.round(H * 0.42);
    g.save();
    for (let i = 0; i < 4; i++) {
      const chX = W * (0.12 + i * 0.25);
      g.fillStyle = '#d7ccb2';
      g.beginPath(); g.roundRect(chX - 74, 82, 148, tableY - 72, 68); g.fill();
      g.fillStyle = '#e5dcc5';
      g.beginPath(); g.roundRect(chX - 58, 100, 116, tableY - 90, 52); g.fill();
      g.fillStyle = '#f4eedd';
      g.beginPath(); g.roundRect(chX - 48, 134, 96, tableY - 130, 32); g.fill();
    }
    g.fillStyle = '#f8f5e8';
    g.fillRect(0, tableY, W, H - tableY);
    g.restore();

    // Top-left Wallet (clean CashIcon + Fish Cash)
    if (sp.cashIcon) S.drawCenter(g, sp.cashIcon, 34, 24, 0.9, 0.9);
    S.text(g, String(Math.floor(st.coins ?? 0)), 62, 24, { size: 16, align: 'left' });
    if (sp.pfCash) S.drawCenter(g, sp.pfCash, 154, 24, 0.95, 0.95);
    S.text(g, String(st.cash ?? 0), 174, 24, { size: 16, align: 'left' });

    // Top-center clean XP Bar
    const cx = W / 2;
    const barLeft = cx - 84, barTop = 14, barLen = 168, barHt = 18;
    const pct = Math.min(1, Math.max(0.08, ((st.points || 0) % 100) / 100));
    g.save();
    g.fillStyle = '#3b2410';
    g.beginPath(); g.roundRect(barLeft - 2, barTop - 2, barLen + 4, barHt + 4, 10); g.fill();
    g.fillStyle = '#f8f6f0';
    g.beginPath(); g.roundRect(barLeft, barTop, barLen, barHt, 8); g.fill();
    g.fillStyle = '#f2b830';
    g.beginPath(); g.roundRect(barLeft, barTop, barLen * pct, barHt, 8); g.fill();
    g.restore();
    if (sp.levelIcon) S.drawCenter(g, sp.levelIcon, barLeft - 6, barTop + barHt / 2, 1.0, 1.0);
    S.text(g, String(Math.floor(st.points ?? 0)), cx, barTop + barHt / 2 + 1, { size: 14 });
    S.text(g, String(st.level ?? 1), barLeft + barLen + 14, barTop + barHt / 2 + 1, { size: 17 });

    // 4 Course Tabs (ALL use ButtonMenuStarter — crisp and uniform!)
    const tabW = 124;
    const startX = cx - (tabW * 4) / 2 + tabW / 2;
    for (let i = 0; i < 4; i++) {
      const tx = startX + i * tabW;
      const active = course === i;
      if (active) {
        g.save();
        g.fillStyle = '#7ed321';
        g.strokeStyle = '#3f7a0b';
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(tx - 56, 50, 112, 32, 4);
        g.fill();
        g.stroke();
        g.restore();
      } else if (sp.tabInactive) {
        S.drawCenter(g, sp.tabInactive, tx, 66, 1.0, 1.0);
      }
      S.text(g, COURSES[i], tx, 66, { size: 14 });
      hits.push({ x: tx - 56, y: 48, w: 112, h: 36, fn: () => { course = i; dishPage = 0; } });
    }

    const menuList = typeof sim?.menuList === 'function' ? sim.menuList() : (st.menu || []);
    const slots = typeof sim?.menuSlots === 'function' ? sim.menuSlots() : 1;
    S.text(g, `${menuList.length}/${slots} dishes selected`, cx, 102, { size: 15, color: '#ffcf5c' });

    // 4 Horizontal Dish Cards
    const recs = recipesForCourse();
    const dPages = Math.max(1, Math.ceil(recs.length / DISH_PAGE));
    dishPage = Math.min(dishPage, dPages - 1);
    const dSlice = recs.slice(dishPage * DISH_PAGE, (dishPage + 1) * DISH_PAGE);

    const cardSpan = Math.min(230, (W - 160) / 4);
    const cardStart = cx - (cardSpan * (dSlice.length - 1)) / 2;
    const dishY = Math.min(280, H * 0.41);

    dSlice.forEach(({ r, idx, name }, i) => {
      const dx = cardStart + i * cardSpan;
      const recVal = st.recipes?.[name];
      const lvl = typeof recVal === 'number' ? recVal : (recVal?.level || 0);
      const unlocked = lvl > 0;
      const selected = menuList.includes(name);

      if (selected) S.text(g, 'Active', dx, dishY - 108, { size: 13 });
      S.text(g, name, dx, dishY - 88, { size: 13 });

      // Selection golden ring behind selected dish
      if (selected) {
        g.save();
        g.strokeStyle = '#f5b82e';
        g.lineWidth = 6;
        g.beginPath();
        g.ellipse(dx, dishY - 26, 62, 34, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }

      const dSpr = dishSprite(name, idx);
      if (dSpr) {
        g.save();
        if (!unlocked) g.globalAlpha = 0.45;
        S.drawFit(g, dSpr, dx, dishY - 28, 96, 72);
        g.restore();
      }

      // Blue level badge circle
      g.save();
      g.fillStyle = '#53a5e6';
      g.strokeStyle = '#265c8a';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(dx - 48, dishY - 2, 14, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
      S.text(g, String(lvl), dx - 48, dishY - 1, { size: 14 });

      const btn = unlocked ? sp.btnLevelUp : sp.btnLearn;
      if (btn) S.drawCenter(g, btn, dx, dishY + 34, 0.9, 0.9);
      const btnLabel = !unlocked ? 'LEARN' : (lvl >= 10 ? 'MAX' : 'Level up');
      S.text(g, btnLabel, dx + (unlocked && lvl < 10 ? 6 : 0), dishY + 34, { size: 13 });

      const ings = r[1] || [];
      const ingStart = dx - ((ings.length - 1) * 30) / 2;
      ings.forEach(([ingName], k) => {
        const ispr = ingSprite(ingName);
        if (ispr) S.drawFit(g, ispr, ingStart + k * 30, dishY + 70, 26, 26);
      });

      // Top dish hitbox: select / deselect active dish
      hits.push({
        x: dx - 60, y: dishY - 80, w: 120, h: 94,
        fn: () => {
          if (unlocked) toggleMenuDish(name);
        }
      });

      // Level up / LEARN button hitbox: unlock or upgrade recipe with ingredients
      hits.push({
        x: dx - 52, y: dishY + 16, w: 104, h: 36,
        fn: () => {
          if (lvl < 10 && sim?.unlockRecipe) {
            if (sim.unlockRecipe(name, ings)) {
              window.RC_SIM?.save?.();
            }
          }
        }
      });
    });

    // Dish pagination arrows
    if (sp.arrowL) S.drawCenter(g, sp.arrowL, 30, dishY - 28, 1, 1);
    hits.push({ x: 10, y: dishY - 50, w: 40, h: 44, fn: () => { dishPage = (dishPage - 1 + dPages) % dPages; } });
    if (sp.arrow2L) S.drawCenter(g, sp.arrow2L, 30, dishY + 26, 1, 1);
    hits.push({ x: 10, y: dishY + 4, w: 40, h: 44, fn: () => { dishPage = 0; } });

    if (sp.arrowR) S.drawCenter(g, sp.arrowR, W - 30, dishY - 28, 1, 1);
    hits.push({ x: W - 50, y: dishY - 50, w: 40, h: 44, fn: () => { dishPage = (dishPage + 1) % dPages; } });
    if (sp.arrow2R) S.drawCenter(g, sp.arrow2R, W - 30, dishY + 26, 1, 1);
    hits.push({ x: W - 50, y: dishY + 4, w: 40, h: 44, fn: () => { dishPage = dPages - 1; } });

    // Bottom Ingredient Dock (760x216)
    const scale = Math.min(1.02, Math.max(0.62, (W - 24) / 760));
    const pw = 760 * scale, ph = 216 * scale;
    const bx = (W - pw) / 2;
    const by = H - ph - 8;
    const px = (x) => bx + x * scale;
    const py = (y) => by + y * scale;

    g.save();
    g.fillStyle = '#f6f6f4';
    g.strokeStyle = '#6c6c6c';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(bx, by, pw, ph, 14 * scale);
    g.fill();
    g.stroke();
    g.restore();

    S.text(g, 'Your current Ingredients - Click to lock and disable trading for the item.', px(380), py(18), { size: Math.round(12 * scale) });

    // Small House (back), Market, Megaphone sitting neatly on top rim
    if (sp.myRest) S.drawCenter(g, sp.myRest, px(34), py(-10), scale * 0.62, scale * 0.62);
    hits.push({ x: px(8), y: py(-34), w: 52 * scale, h: 48 * scale, fn: () => close() });

    if (sp.market) S.drawCenter(g, sp.market, px(92), py(-10), scale * 0.82, scale * 0.82);
    hits.push({ x: px(66), y: py(-34), w: 52 * scale, h: 48 * scale, fn: () => { close(); (window.RC_ING_SHOP || window.RC_SHOP)?.open?.(); } });

    if (sp.shout) S.drawCenter(g, sp.shout, px(722), py(-10), scale * 0.88, scale * 0.88);
    hits.push({ x: px(696), y: py(-34), w: 52 * scale, h: 48 * scale, fn: () => { close(); window.RC_TRADE?.open?.(); } });

    const allIngs = window.RRC?.ING || [];
    const iPages = Math.max(1, Math.ceil(allIngs.length / ING_PAGE));
    ingPage = Math.min(ingPage, iPages - 1);
    const iSlice = allIngs.slice(ingPage * ING_PAGE, (ingPage + 1) * ING_PAGE);

    if (sp.arrowL) S.drawCenter(g, sp.arrowL, px(30), py(118), scale * 0.92, scale * 0.92);
    hits.push({ x: px(10), y: py(94), w: 40 * scale, h: 48 * scale, fn: () => { ingPage = (ingPage - 1 + iPages) % iPages; } });
    if (sp.arrowR) S.drawCenter(g, sp.arrowR, px(730), py(118), scale * 0.92, scale * 0.92);
    hits.push({ x: px(710), y: py(94), w: 40 * scale, h: 48 * scale, fn: () => { ingPage = (ingPage + 1) % iPages; } });

    // Cleanly spaced 2x6 Ingredient Slots (no crate/star overlap!)
    const colXs = [122, 225, 328, 431, 534, 637];
    const rowYs = [72, 162];

    for (let i = 0; i < iSlice.length; i++) {
      const [ingName, rarity] = iSlice[i];
      const col = i % 6, row = Math.floor(i / 6);
      const ix = colXs[col], iy = rowYs[row];

      if (sp.ingSlot) S.drawCenter(g, sp.ingSlot, px(ix), py(iy), scale * 0.86, scale * 0.84);
      const ispr = ingSprite(ingName);
      if (ispr) S.drawFit(g, ispr, px(ix), py(iy - 2), 44 * scale, 42 * scale);

      // Compact crate + quantity badge at top-right corner
      if (sp.crate) S.drawCenter(g, sp.crate, px(ix + 18), py(iy - 26), scale * 0.58, scale * 0.58);
      const qty = st.ingredients?.[ingName] ?? 0;
      S.text(g, String(qty), px(ix + 32), py(iy - 26), { size: Math.round(11 * scale) });

      // 5-star rarity cleanly below slot
      const starSpr = sp.stars[Math.max(0, Math.min(4, (rarity || 1) - 1))];
      if (starSpr) S.drawCenter(g, starSpr, px(ix), py(iy + 36), scale * 0.82, scale * 0.82);

      if (lockedIngs.has(ingName) && sp.lock) {
        S.drawCenter(g, sp.lock, px(ix), py(iy), scale * 0.72, scale * 0.72);
      }

      hits.push({
        x: px(ix - 40), y: py(iy - 36), w: 80 * scale, h: 74 * scale,
        fn: () => {
          if (lockedIngs.has(ingName)) lockedIngs.delete(ingName);
          else lockedIngs.add(ingName);
        }
      });
    }
  }

  function frame() {
    rafId = 0;
    if (!isOpenFlag) return;
    draw();
    rafId = requestAnimationFrame(frame);
  }

  function render() {
    draw();
  }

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

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpenFlag) close();
  });

  async function open() {
    isOpenFlag = true;
    cv.style.display = 'block';
    await ensureSprites();
    if (isOpenFlag && !rafId) rafId = requestAnimationFrame(frame);
  }

  function close() {
    isOpenFlag = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    cv.style.display = 'none';
  }

  window.RC_MENU = { open, close, toggle: () => isOpenFlag ? close() : open(), isOpen: () => isOpenFlag, render };
})();
