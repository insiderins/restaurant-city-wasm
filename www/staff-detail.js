/* staff-detail.js — Clean Employee Detail Modal from SWF EmployeeInstructionPanel (cid 1231). */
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
  let rafId = 0;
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
      bg: S.sprite('game_asset:1206', 0, 1.0),
      myRest: S.sprite('game_asset:1216', 0, 0.55),
      rest: [0, 1, 2].map((f) => S.sprite('ButtonNoJob', f, 1.0)),
      cleaner: [0, 1, 2].map((f) => S.sprite('game_asset_fla.ButtonCleaner_558', f, 1.0)),
      cook: [0, 1, 2].map((f) => S.sprite('game_asset_fla.ButtonChef_552', f, 1.0)),
      waiter: [0, 1, 2].map((f) => S.sprite('game_asset_fla.ButtonWaitor_549', f, 1.0)),
      clock: S.sprite('Clock', 0, 1.0),
      fire: S.sprite('ButtonFire', 0, 1.0),
      gift: S.sprite('ButtonIngredientGift', 0, 1.2),
      uniform: S.sprite('game_asset:1225', 0, 1.15),
      prev: S.sprite('Arrow', 0, 1.15),
      next: S.sprite('ArrowRight', 0, 1.15),
      ok: S.sprite('ButtonOk', 0, 1.0),
      itemBtn: S.sprite('BaseButton', 0, 1.0),
      foods: FOOD_ITEMS.map((it) => S.sprite(it.cls, 0, 0.9) || S.sprite('FoodItem0', 0, 0.9)),
    };
    return sp;
  }

  function render() {
    rafId = 0;
    if (!isOpenFlag) return;
    rafId = requestAnimationFrame(render);
    if (!sp) return;
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const st = window.RC_SIM?.sim?.state;
    const staff = (st?.staff && st.staff.length) ? st.staff : [{ id: 0, name: 'Chef', role: 'cook', energy: 100 }];
    if (staffIdx < 0 || staffIdx >= staff.length) staffIdx = 0;
    const emp = staff[staffIdx];
    const seed = emp.id ?? (staffIdx + 1);

    const pw = 516, ph = 430;
    const scale = Math.min(1.12, (W * 0.92) / pw, (H * 0.88) / ph);
    const ox = (W - pw * scale) / 2;
    const oy = (H - ph * scale) / 2;

    const px = (x) => ox + x * scale;
    const py = (y) => oy + y * scale;
    const hit = (x, y, w, h, fn) => hits.push({ x: px(x), y: py(y), w: w * scale, h: h * scale, fn });

    if (sp.bg) g.drawImage(sp.bg.cv, ox, oy, pw * scale, ph * scale);

    // Top-left Portrait frame inside modal + small house icon right below it
    g.save();
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#707070';
    g.lineWidth = 2;
    g.fillRect(px(22), py(22), 56 * scale, 56 * scale);
    g.strokeRect(px(22), py(22), 56 * scale, 56 * scale);
    g.restore();

    const av = window.RC_AVATAR;
    if (av?.sprite) {
      const fr = av.sprite(emp.role || 'waiter', seed);
      if (fr) g.drawImage(fr, 22, 6, 84, 68, px(26), py(26), 48 * scale, 48 * scale);
    }
    if (sp.myRest) S.drawCenter(g, sp.myRest, px(50), py(94), scale * 0.56, scale * 0.56);

    // 4 Role Buttons: Rest, Janitor, Chef, Waiter
    const role = (emp.role || 'waiter').toLowerCase();
    const roles = [
      { id: 'rest', label: 'Rest', spr: sp.rest, x: 136 },
      { id: 'cleaner', label: 'Janitor', spr: sp.cleaner, x: 204 },
      { id: 'cook', label: 'Chef', spr: sp.cook, x: 272 },
      { id: 'waiter', label: 'Waiter', spr: sp.waiter, x: 340 },
    ];
    for (const r of roles) {
      const active = role === r.id
        || (role === 'chef' && r.id === 'cook')
        || (role === 'janitor' && r.id === 'cleaner');
      if (active) {
        g.save();
        g.fillStyle = '#ffe135';
        g.strokeStyle = '#c48d00';
        g.lineWidth = 2.5 * scale;
        g.beginPath();
        g.roundRect(px(r.x - 28), py(22), 56 * scale, 68 * scale, 10 * scale);
        g.fill();
        g.stroke();
        g.restore();
      }
      const img = r.spr[active ? 2 : 0] || r.spr[0];
      if (img) S.drawCenter(g, img, px(r.x), py(56), scale * (active ? 0.96 : 0.86), scale * (active ? 0.96 : 0.86));
      S.text(g, r.label, px(r.x), py(96), { size: Math.round(12 * scale) });
      hit(r.x - 28, 22, 56, 82, () => {
        const sim = window.RC_SIM?.sim;
        if (!sim) return;
        const ok = sim.setRole?.(emp.id, r.id);
        if (!ok && r.id === 'cleaner') {
          const a = sim.state?.staff?.find((v) => v.id === emp.id);
          if (a) {
            a.role = 'cleaner';
            a.job = null;
            a.path = [];
            for (const c of (sim.state.customers || [])) {
              if (c.claimed === emp.id) c.claimed = null;
            }
          }
        }
        window.RC_SIM?.save?.();
      });
    }

    // Employee name centered below role buttons
    S.text(g, emp.name || 'Chef', px(256), py(124), { size: Math.round(16 * scale) });

    // Top-right Clock & Timer (sim stores staff energy 0..100)
    if (sp.clock) S.drawCenter(g, sp.clock, px(444), py(54), scale * 0.95, scale * 0.95);
    const energy = emp.energy ?? emp.stamina ?? 100;
    const timerSec = Math.round((Math.max(0, Math.min(100, energy)) / 100) * 14400);
    S.text(g, S.formatTime(timerSec), px(444), py(98), { size: Math.round(14 * scale) });

    // Left Sack (fire) button cleanly below house
    if (sp.fire) S.drawCenter(g, sp.fire, px(48), py(184), scale * 0.88, scale * 0.88);
    S.text(g, 'Sack', px(48), py(214), { size: Math.round(12 * scale) });
    hit(20, 152, 56, 68, () => {
      if (staff.length > 1) {
        const ok = window.RC_SIM?.sim?.fire?.(emp.id);
        if (ok) {
          staffIdx = Math.max(0, Math.min(staffIdx, (st?.staff?.length || 1) - 1));
          window.RC_SIM?.save?.();
        }
      }
    });

    // Prev / Next arrows
    if (sp.prev) S.drawCenter(g, sp.prev, px(46), py(264), scale * 1.05, scale * 1.05);
    hit(20, 238, 52, 52, () => { staffIdx = (staffIdx - 1 + staff.length) % staff.length; });
    if (sp.next) S.drawCenter(g, sp.next, px(468), py(264), scale * 1.05, scale * 1.05);
    hit(442, 238, 52, 52, () => { staffIdx = (staffIdx + 1) % staff.length; });

    // Green OK Checkmark
    if (sp.ok) S.drawCenter(g, sp.ok, px(468), py(184), scale * 0.95, scale * 0.95);
    hit(438, 150, 60, 68, () => close());

    // Send Gift & Uniform cards (clean white inner cards)
    g.save();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.roundRect(px(104), py(154), 84 * scale, 108 * scale, 10 * scale);
    g.roundRect(px(326), py(154), 84 * scale, 108 * scale, 10 * scale);
    g.fill();
    g.restore();

    S.text(g, 'Send Gift', px(146), py(172), { size: Math.round(13 * scale) });
    if (sp.gift) S.drawCenter(g, sp.gift, px(146), py(222), scale * 1.05, scale * 1.05);
    hit(104, 154, 84, 108, () => { close(); window.RC_GIFT?.open?.(); });

    S.text(g, 'Uniform', px(368), py(172), { size: Math.round(13 * scale) });
    if (sp.uniform) S.drawCenter(g, sp.uniform, px(368), py(222), scale * 0.95, scale * 0.95);
    hit(326, 154, 84, 108, () => { const idx = staffIdx; close(); window.RC_WARDROBE?.open?.(idx); });

    // Center full avatar
    if (av?.sprite) {
      const fr = av.sprite(emp.role || 'waiter', seed);
      if (fr) g.drawImage(fr, 0, 0, fr.width, fr.height, px(202), py(158), 108 * scale, 108 * scale);
    }

    // Bottom 4 Stamina Food Slots
    const slotXs = [88, 198, 308, 418];
    for (let i = 0; i < 4; i++) {
      const it = FOOD_ITEMS[i];
      const sx = slotXs[i];
      if (sp.itemBtn) S.drawCenter(g, sp.itemBtn, px(sx), py(354), scale * 0.92, scale * 0.92);
      if (sp.foods[i]) S.drawFit(g, sp.foods[i], px(sx), py(346), 48 * scale, 44 * scale);
      S.text(g, String(it.cost), px(sx), py(378), { size: Math.round(13 * scale) });
      hit(sx - 42, 312, 84, 84, () => {
        const sim = window.RC_SIM?.sim;
        if (!sim || (st?.coins || 0) < it.cost) return;
        const prevEnergy = emp.energy ?? 100;
        const ok = sim.feed?.(emp.id, it.cost);
        if (ok) {
          emp.energy = Math.min(100, Math.max(0, prevEnergy + it.stamina));
          window.RC_SIM?.save?.();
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
    const scale = Math.min(1.12, (W * 0.92) / 516, (H * 0.88) / 430);
    const ox = (W - 516 * scale) / 2, oy = (H - 430 * scale) / 2;
    if (mx < ox || mx > ox + 516 * scale || my < oy || my > oy + 430 * scale) close();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpenFlag) close();
  });

  async function open(idx = 0) {
    staffIdx = idx | 0;
    isOpenFlag = true;
    cv.style.display = 'block';
    await ensureSprites();
    if (isOpenFlag && !rafId) rafId = requestAnimationFrame(render);
  }

  function close() {
    isOpenFlag = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    cv.style.display = 'none';
  }

  window.RC_STAFF_DETAIL = { open, close, toggle: (i) => isOpenFlag ? close() : open(i), isOpen: () => isOpenFlag };
})();
