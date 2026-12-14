/* staff-detail.js — Employee Detail Modal rendered 100% from SWF EmployeeInstructionPanel (cid 1231). */
(function () {
  'use strict';

  const FOOD_ITEMS = [
    { name: 'Wine', cost: 80, stamina: 25, cls: 'DrinkItem01' },
    { name: 'Lollipop', cost: 150, stamina: 45, cls: 'FoodItem0' },
    { name: 'Milkshake', cost: 200, stamina: 65, cls: 'DrinkItem05' },
    { name: 'Cake', cost: 280, stamina: 100, cls: 'FoodItem1' },
  ];

  const cv = document.createElement('canvas');
  cv.id = 'rc-staff-detail-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:65;display:none;cursor:pointer;background:rgba(0,0,0,0.42)';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let isOpenFlag = false;
  let staffIdx = 0;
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
    await window.RC_SWF.ensureLibs(['game_asset']);
    const S = window.RC_SWF;
    sp = {
      bg: S.sprite('game_asset:1206', 0, 1.0) || S.sprite('ItemChoosePanel3', 0, 1.0),
      portrait: S.sprite('game_asset:854', 0, 1.0),
      myRest: S.sprite('game_asset:1216', 0, 0.65),
      rest: [0, 1, 2].map((f) => S.sprite('ButtonNoJob', f, 1.0)),
      cleaner: [0, 1, 2].map((f) => S.sprite('game_asset_fla.ButtonCleaner_558', f, 1.0)),
      cook: [0, 1, 2].map((f) => S.sprite('game_asset_fla.ButtonChef_552', f, 1.0)),
      waiter: [0, 1, 2].map((f) => S.sprite('game_asset_fla.ButtonWaitor_549', f, 1.0)),
      clock: S.sprite('Clock', 0, 1.0),
      fire: S.sprite('ButtonFire', 0, 1.0),
      gift: S.sprite('ButtonIngredientGift', 0, 1.2),
      uniform: S.sprite('game_asset:1226', 0, 1.1),
      prev: S.sprite('Arrow', 0, 1.2),
      next: S.sprite('ArrowRight', 0, 1.2),
      ok: S.sprite('ButtonOk', 0, 1.0),
      itemBtn: S.sprite('BaseButton', 0, 1.0),
      foods: FOOD_ITEMS.map((it) => S.sprite(it.cls, 0, 0.9) || S.sprite('FoodItem0', 0, 0.9)),
    };
    return sp;
  }

  function render() {
    if (!isOpenFlag) return;
    requestAnimationFrame(render);
    if (!sp) return;
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const st = window.RC_SIM?.sim?.state;
    const staff = st?.staff || [];
    if (!staff.length) return;
    if (staffIdx >= staff.length) staffIdx = 0;
    const emp = staff[staffIdx];

    const pw = 516, ph = 430;
    const scale = Math.min(1.15, (W * 0.92) / pw, (H * 0.88) / ph);
    const ox = (W - pw * scale) / 2;
    const oy = (H - ph * scale) / 2;

    const px = (x) => ox + x * scale;
    const py = (y) => oy + y * scale;
    const hit = (x, y, w, h, fn) => hits.push({ x: px(x), y: py(y), w: w * scale, h: h * scale, fn });

    if (sp.bg) S.draw(g, sp.bg, px(8), py(0), scale, scale);

    // Portrait + Restaurant icon
    if (sp.portrait) S.draw(g, sp.portrait, px(2), py(32), scale, scale);
    const av = window.RC_AVATAR;
    if (av?.sprite) {
      const fr = av.sprite(emp.role || 'waiter', staffIdx + 1);
      if (fr) g.drawImage(fr, 20, 4, 88, 70, px(12), py(40), 50 * scale, 48 * scale);
    }
    if (sp.myRest) S.draw(g, sp.myRest, px(26), py(128), scale, scale);

    // Role buttons: Rest, Janitor, Chef, Waiter
    const role = emp.role || 'waiter';
    const roles = [
      { id: 'rest', label: 'Rest', spr: sp.rest, x: 126 },
      { id: 'cleaner', label: 'Janitor', spr: sp.cleaner, x: 196 },
      { id: 'cook', label: 'Chef', spr: sp.cook, x: 266 },
      { id: 'waiter', label: 'Waiter', spr: sp.waiter, x: 336 },
    ];
    for (const r of roles) {
      const active = role === r.id;
      const img = r.spr[active ? 2 : 0] || r.spr[0];
      if (img) S.draw(g, img, px(r.x), py(86), scale * (active ? 1.08 : 0.95), scale * (active ? 1.08 : 0.95));
      S.text(g, r.label, px(r.x + 12), py(118), { size: Math.round(12 * scale) });
      hit(r.x - 24, 54, 62, 74, () => {
        window.RC_SIM?.sim?.setRole?.(emp.id, r.id);
      });
    }

    // Employee name
    S.text(g, emp.name || 'Chef', px(246), py(138), { size: Math.round(16 * scale) });

    // Clock & stamina timer
    if (sp.clock) S.draw(g, sp.clock, px(432), py(66), scale, scale);
    const timerSec = Math.round(((emp.stamina ?? 100) / 100) * 14400);
    S.text(g, S.formatTime(timerSec), px(442), py(114), { size: Math.round(14 * scale) });

    // Sack (fire)
    if (sp.fire) S.draw(g, sp.fire, px(30), py(190), scale, scale);
    S.text(g, 'Sack', px(44), py(222), { size: Math.round(12 * scale) });
    hit(14, 168, 56, 60, () => {
      if (staff.length > 1) {
        window.RC_SIM?.sim?.fire?.(emp.id);
        staffIdx = Math.max(0, staffIdx - 1);
      }
    });

    // Prev / Next arrows
    if (sp.prev) S.draw(g, sp.prev, px(28), py(252), scale * 1.15, scale * 1.15);
    hit(8, 232, 44, 52, () => { staffIdx = (staffIdx - 1 + staff.length) % staff.length; });
    if (sp.next) S.draw(g, sp.next, px(452), py(252), scale * 1.15, scale * 1.15);
    hit(432, 232, 44, 52, () => { staffIdx = (staffIdx + 1) % staff.length; });

    // Green Checkmark (OK / Close)
    if (sp.ok) S.draw(g, sp.ok, px(424), py(150), scale, scale);
    hit(422, 148, 60, 68, () => close());

    // Send Gift + Uniform
    S.text(g, 'Send Gift', px(136), py(162), { size: Math.round(14 * scale) });
    if (sp.gift) S.draw(g, sp.gift, px(136), py(216), scale * 1.15, scale * 1.15);
    hit(98, 174, 76, 80, () => { close(); window.RC_GIFT?.open?.(); });

    S.text(g, 'Uniform', px(356), py(162), { size: Math.round(14 * scale) });
    if (sp.uniform) S.draw(g, sp.uniform, px(356), py(216), scale * 1.15, scale * 1.15);
    hit(318, 174, 76, 80, () => { close(); window.RC_WARDROBE?.open?.(staffIdx); });

    // Center full avatar
    if (av?.sprite) {
      const fr = av.sprite(emp.role || 'waiter', staffIdx + 1);
      if (fr) g.drawImage(fr, 0, 0, fr.width, fr.height, px(190), py(168), 110 * scale, 110 * scale);
    }

    // 4 Stamina Food Slots
    const slotXs = [78, 188, 298, 408];
    for (let i = 0; i < 4; i++) {
      const it = FOOD_ITEMS[i];
      const sx = slotXs[i];
      if (sp.itemBtn) S.drawCenter(g, sp.itemBtn, px(sx), py(356), scale * 0.92, scale * 0.92);
      if (sp.foods[i]) S.drawFit(g, sp.foods[i], px(sx), py(348), 52 * scale, 48 * scale);
      S.text(g, String(it.cost), px(sx), py(392), { size: Math.round(13 * scale) });
      hit(sx - 44, 308, 88, 96, () => {
        if ((st?.coins || 0) >= it.cost) {
          window.RC_SIM?.sim?.feed?.(emp.id, it.stamina, it.cost);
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
    // Click outside panel closes
    const pw = 516 * Math.min(1.15, (W * 0.92) / 516, (H * 0.88) / 430);
    const ph = 430 * Math.min(1.15, (W * 0.92) / 516, (H * 0.88) / 430);
    const ox = (W - pw) / 2, oy = (H - ph) / 2;
    if (mx < ox || mx > ox + pw || my < oy || my > oy + ph) close();
  });

  async function open(idx = 0) {
    staffIdx = idx | 0;
    isOpenFlag = true;
    cv.style.display = 'block';
    await ensureSprites();
    requestAnimationFrame(render);
  }

  function close() {
    isOpenFlag = false;
    cv.style.display = 'none';
  }

  window.RC_STAFF_DETAIL = { open, close, toggle: (i) => isOpenFlag ? close() : open(i), isOpen: () => isOpenFlag };
})();
