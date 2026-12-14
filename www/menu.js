/* menu.js — Menu & Ingredients screen rendered 100% from SWF MenuBg, RecipeEntry,
 * MenuViewButtonLayerTop/Bottom, and IngredientItemChooserScene (game_asset + ingredient_asset).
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
  let course = 0;
  let dishPage = 0;
  let ingPage = 0;
  let lockedIngs = new Set();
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
    if (sp) return sp;
    await window.RC_SWF.ensureLibs(['game_asset', 'ingredient_asset']);
    const S = window.RC_SWF;
    sp = {
      bg: S.sprite('MenuBg', 0, 1.0),
      tabStarter: [0, 1, 2].map((f) => S.sprite('ButtonMenuStarter', f, 1.0)),
      tabMain: [0, 1, 2].map((f) => S.sprite('ButtonMenuMain', f, 1.0)),
      tabDessert: [0, 1, 2].map((f) => S.sprite('ButtonMenuDessert', f, 1.0)),
      tabDrink: [0, 1, 2].map((f) => S.sprite('ButtonMenuBase', f, 1.0)),
      dishPlate: [0, 1, 2].map((f) => S.sprite('game_asset:648', f, 1.0) || S.sprite('game_asset:648', 0, 1.0)),
      btnLevelUp: S.sprite('ButtonLevelUp', 0, 1.0),
      btnLearn: S.sprite('LearnButton', 0, 1.0),
      ingSlot: S.sprite('IndredientContainer', 0, 1.0),
      ingBox: S.sprite('IngredientItemChooserScene', 0, 1.0),
      panel5: S.sprite('ItemChoosePanel5', 0, 1.0),
      crate: S.sprite('InventoryCrate', 0, 0.5),
      lock: S.sprite('game_asset_fla.Lock_535', 0, 1.1),
      stars: [0, 1, 2, 3, 4].map((f) => S.sprite('StarRating', f, 1.0)),
      arrowL: S.sprite('Arrow', 0, 1.0),
      arrowR: S.sprite('ArrowRight', 0, 1.0),
      arrow2L: S.sprite('Arrow2', 0, 1.0),
      arrow2R: S.sprite('Arrow2Right', 0, 1.0),
      myRest: S.sprite('game_asset:1216', 0, 0.55),
      market: S.sprite('game_asset:518', 0, 1.0),
      shout: S.sprite('ShoutButton', 0, 1.0),
      levelIcon: S.sprite('game_asset:1092', 0, 1.0),
      levelBar: S.sprite('HouseLevel', 0, 1.0),
      money: await S.loadImg('assets/ui/CoinRewardIcon.png'),
      cash: S.sprite('CashAndAddCash', 0, 1.0),
    };
    return sp;
  }

  function recipesForCourse() {
    const all = window.RRC?.REC || [];
    // Starter: 0..22, Main: 23..59, Dessert: 60..86, Drink: 87..111
    if (course === 0) return all.slice(0, 23).map((r, i) => ({ r, idx: i }));
    if (course === 1) return all.slice(23, 60).map((r, i) => ({ r, idx: 23 + i }));
    if (course === 2) return all.slice(60, 87).map((r, i) => ({ r, idx: 60 + i }));
    return all.slice(87).map((r, i) => ({ r, idx: 87 + i }));
  }

  function dishSprite(idx) {
    const S = window.RC_SWF;
    if (course === 3) {
      const n = String((idx % 20) + 1).padStart(2, '0');
      return S.sprite(`DrinkItem${n}`, 0, 1.0) || S.sprite('DrinkItem01', 0, 1.0);
    }
    return S.sprite(`FoodItem${idx % 93}`, 0, 1.0) || S.sprite('FoodItem0', 0, 1.0);
  }

  function ingSprite(name) {
    const S = window.RC_SWF;
    const clean = String(name).replace(/\s+/g, '');
    return S.sprite(clean, 0, 1.0) || S.sprite(name, 0, 1.0);
  }

  function render() {
    if (!isOpenFlag) return;
    requestAnimationFrame(render);
    if (!sp) return;
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const st = window.RC_SIM?.sim?.state || { coins: 7122, cash: 0, points: 3270, level: 7, menu: [], recipes: {}, ingredients: {} };

    // Background MenuBg stretched smoothly to fill screen
    g.fillStyle = '#ede6d0';
    g.fillRect(0, 0, W, H);
    if (sp.bg) {
      const s = Math.max(W / sp.bg.w, H / sp.bg.h);
      g.drawImage(sp.bg.cv, (W - sp.bg.w * s) / 2, (H - sp.bg.h * s) / 2, sp.bg.w * s, sp.bg.h * s);
    }

    // Top Wallet & Level Bar
    if (sp.money) S.draw(g, sp.money, 14, 12, 1, 1);
    S.text(g, String(st.coins ?? 0), 96, 26, { size: 15, align: 'left' });
    if (sp.cash) S.draw(g, sp.cash, 148, -8, 1, 1);
    S.text(g, String(st.cash ?? 0), 210, 26, { size: 15, align: 'left' });

    const cx = W / 2;
    if (sp.levelBar) S.draw(g, sp.levelBar, cx + 12, 22, 1.1, 1.1);
    if (sp.levelIcon) S.draw(g, sp.levelIcon, cx - 64, 20, 1.0, 1.0);
    S.text(g, String(st.points ?? 0), cx + 32, 22, { size: 15 });
    S.text(g, String(st.level ?? 1), cx + 112, 22, { size: 16 });

    // Course tabs: Starter, Main, Dessert, Drink
    const tabSprites = [sp.tabStarter, sp.tabMain, sp.tabDessert, sp.tabDrink];
    const tabW = 122;
    const startX = cx - (tabW * 4) / 2 + tabW / 2;
    for (let i = 0; i < 4; i++) {
      const tx = startX + i * tabW;
      const arr = tabSprites[i];
      const spr = arr[course === i ? 2 : 0] || arr[0];
      if (spr) S.drawCenter(g, spr, tx, 66, 1.0, 1.0);
      S.text(g, COURSES[i], tx, 66, { size: 14 });
      hits.push({
        x: tx - 56, y: 48, w: 112, h: 36,
        fn: () => { course = i; dishPage = 0; }
      });
    }

    const menuList = st.menu || [];
    S.text(g, `${menuList.length}/1 dishes selected`, cx, 102, { size: 15, color: '#ffcf5c' });

    // 4 Dish Cards
    const recs = recipesForCourse();
    const dPages = Math.max(1, Math.ceil(recs.length / DISH_PAGE));
    dishPage = Math.min(dishPage, dPages - 1);
    const dSlice = recs.slice(dishPage * DISH_PAGE, (dishPage + 1) * DISH_PAGE);

    const cardSpan = Math.min(220, (W - 140) / 4);
    const cardStart = cx - (cardSpan * (dSlice.length - 1)) / 2;
    const dishY = Math.min(285, H * 0.42);

    dSlice.forEach(({ r, idx }, i) => {
      const dx = cardStart + i * cardSpan;
      const name = String(r[0]).replace(/&amp;/g, '&');
      const recState = st.recipes?.[name];
      const unlocked = !!recState?.unlocked || i < 2;
      const selected = menuList.includes(name) || (i === 0 && !menuList.length);
      const lvl = recState?.level || (unlocked ? 2 : 0);

      if (selected) S.text(g, 'Standard', dx, dishY - 122, { size: 13 });
      S.text(g, name, dx, dishY - 102, { size: 13 });

      const plate = sp.dishPlate[selected ? 2 : 0] || sp.dishPlate[0];
      if (plate) S.drawCenter(g, plate, dx, dishY - 30, 1.0, 1.0);

      const dSpr = dishSprite(idx);
      if (dSpr) {
        g.save();
        if (!unlocked) g.globalAlpha = 0.45;
        S.drawFit(g, dSpr, dx, dishY - 30, 88, 66);
        g.restore();
      }

      // Level badge circle
      S.text(g, String(lvl), dx - 44, dishY - 4, { size: 16, color: '#ffffff', stroke: '#1f5c9e', strokeWidth: 4 });

      // Level up or Learn button
      const btn = unlocked ? sp.btnLevelUp : sp.btnLearn;
      if (btn) S.drawCenter(g, btn, dx, dishY + 34, 0.9, 0.9);
      S.text(g, unlocked ? 'Level up' : 'LEARN', dx, dishY + 34, { size: 13 });

      // Ingredients icons
      const ings = r[1] || [];
      const ingStart = dx - ((ings.length - 1) * 28) / 2;
      ings.forEach(([ingName], k) => {
        const ispr = ingSprite(ingName);
        if (ispr) S.drawFit(g, ispr, ingStart + k * 28, dishY + 68, 26, 26);
      });

      hits.push({
        x: dx - 60, y: dishY - 80, w: 120, h: 100,
        fn: () => {
          if (unlocked && window.RC_SIM?.sim?.setMenu) {
            window.RC_SIM.sim.setMenu([name]);
          } else if (!unlocked && window.RC_SIM?.sim?.unlockRecipe) {
            window.RC_SIM.sim.unlockRecipe(name);
          }
        }
      });
    });

    // Dish pagination arrows
    if (sp.arrowL) S.draw(g, sp.arrowL, 28, dishY - 30, 1, 1);
    hits.push({ x: 8, y: dishY - 52, w: 40, h: 44, fn: () => { dishPage = (dishPage - 1 + dPages) % dPages; } });
    if (sp.arrow2L) S.draw(g, sp.arrow2L, 28, dishY + 26, 1, 1);
    hits.push({ x: 8, y: dishY + 4, w: 40, h: 44, fn: () => { dishPage = 0; } });

    if (sp.arrowR) S.draw(g, sp.arrowR, W - 28, dishY - 30, 1, 1);
    hits.push({ x: W - 48, y: dishY - 52, w: 40, h: 44, fn: () => { dishPage = (dishPage + 1) % dPages; } });
    if (sp.arrow2R) S.draw(g, sp.arrow2R, W - 28, dishY + 26, 1, 1);
    hits.push({ x: W - 48, y: dishY + 4, w: 40, h: 44, fn: () => { dishPage = dPages - 1; } });

    // Bottom Ingredient Dock (ItemChoosePanel5 760x200)
    const scale = Math.min(1.05, Math.max(0.62, (W - 24) / 760));
    const pw = 760 * scale, ph = 200 * scale;
    const bx = (W - pw) / 2;
    const by = H - ph - 6;
    const px = (x) => bx + x * scale;
    const py = (y) => by + y * scale;

    g.save();
    g.fillStyle = '#f4f4f4';
    g.strokeStyle = '#7a7a7a';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(px(0), py(0), pw, ph, 14 * scale);
    g.fill();
    g.stroke();
    g.restore();
    if (sp.panel5) g.drawImage(sp.panel5.cv, px(0), py(0), pw, ph);

    S.text(g, 'Your current Ingredients - Click to lock and disable trading for the item.', px(380), py(18), { size: Math.round(12 * scale) });

    // House (back to restaurant), Sale (market), Megaphone (shout)
    if (sp.myRest) S.draw(g, sp.myRest, px(32), py(-6), scale, scale);
    hits.push({ x: px(8), y: py(-30), w: 48 * scale, h: 48 * scale, fn: () => close() });

    if (sp.market) S.draw(g, sp.market, px(88), py(-6), scale, scale);
    hits.push({ x: px(64), y: py(-30), w: 48 * scale, h: 48 * scale, fn: () => { close(); window.RC_SHOP?.open?.(); } });

    if (sp.shout) S.draw(g, sp.shout, px(720), py(-6), scale, scale);

    // 12 Ingredient Slots (2x6)
    const allIngs = window.RRC?.ING || [];
    const iPages = Math.max(1, Math.ceil(allIngs.length / ING_PAGE));
    ingPage = Math.min(ingPage, iPages - 1);
    const iSlice = allIngs.slice(ingPage * ING_PAGE, (ingPage + 1) * ING_PAGE);

    if (sp.arrowL) S.draw(g, sp.arrowL, px(32), py(112), scale, scale);
    hits.push({ x: px(12), y: py(88), w: 40 * scale, h: 48 * scale, fn: () => { ingPage = (ingPage - 1 + iPages) % iPages; } });
    if (sp.arrowR) S.draw(g, sp.arrowR, px(728), py(112), scale, scale);
    hits.push({ x: px(708), y: py(88), w: 40 * scale, h: 48 * scale, fn: () => { ingPage = (ingPage + 1) % iPages; } });

    const colXs = [118, 223, 328, 433, 538, 640];
    const rowYs = [72, 154];

    for (let i = 0; i < iSlice.length; i++) {
      const [ingName, rarity] = iSlice[i];
      const col = i % 6, row = Math.floor(i / 6);
      const ix = colXs[col], iy = rowYs[row];

      if (sp.ingSlot) S.drawCenter(g, sp.ingSlot, px(ix), py(iy), scale * 0.92, scale * 0.92);
      const ispr = ingSprite(ingName);
      if (ispr) S.drawFit(g, ispr, px(ix), py(iy - 4), 48 * scale, 48 * scale);

      if (sp.crate) S.draw(g, sp.crate, px(ix + 12), py(iy - 28), scale * 0.8, scale * 0.8);
      const qty = st.ingredients?.[ingName] ?? 1;
      S.text(g, String(qty), px(ix + 28), py(iy - 28), { size: Math.round(11 * scale) });

      const starSpr = sp.stars[Math.max(0, Math.min(4, (rarity || 1) - 1))];
      if (starSpr) S.draw(g, starSpr, px(ix), py(iy + 32), scale * 0.95, scale * 0.95);

      if (lockedIngs.has(ingName) && sp.lock) {
        S.draw(g, sp.lock, px(ix), py(iy), scale * 0.9, scale * 0.9);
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

  async function open() {
    isOpenFlag = true;
    cv.style.display = 'block';
    await ensureSprites();
    requestAnimationFrame(render);
  }

  function close() {
    isOpenFlag = false;
    cv.style.display = 'none';
  }

  window.RC_MENU = { open, close, toggle: () => isOpenFlag ? close() : open(), isOpen: () => isOpenFlag };
})();
