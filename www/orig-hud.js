/* orig-hud.js — 100% built-in SWF/WASM HUD rendered on <canvas> from game_asset.
 * Matches RoomUi (cid 2511) + EmployeeBar2 (cid 1168) + Money + CashAndAddCash.
 */
(function () {
  'use strict';

  const BODY_CLASS = 'rc-orig-chrome';
  const UNLOCK_LEVELS = [1, 1, 3, 6, 8, 11, 14];

  const css = document.createElement('style');
  css.id = 'rc-orig-hud-css';
  css.textContent = `
    #rc-orig-hud-cv{position:fixed;inset:0;width:100%;height:100%;z-index:40;pointer-events:auto;display:none}
    #rc-orig-hud-cv.on{display:block}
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
    body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-zoom,
    body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-mode-pill,
    body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-furn-toggle{display:none !important}
  `;
  document.head.appendChild(css);

  const cv = document.createElement('canvas');
  cv.id = 'rc-orig-hud-cv';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let ready = false;
  let active = false;
  let rafOn = false;
  let hits = []; // { x, y, w, h, id, tip, onClick }
  let hoverId = null;
  let staffPage = 0;
  let sp = {}; // cached SWF sprites

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function callAction(ns, fns, arg) {
    const obj = window[ns];
    if (!obj) return false;
    for (const fn of fns) {
      if (typeof obj[fn] === 'function') {
        obj[fn](arg);
        return true;
      }
    }
    return false;
  }

  async function boot() {
    if (ready) return true;
    if (!window.RC_SWF) return false;
    await window.RC_SWF.ensureLibs(['game_asset']);
    const S = window.RC_SWF;
    const [money, cash, levelBar, popIcon, zoomPanel, zoomLever, btnDecor, btnMenu, btnMsg, btnAward, btnGift, btnMarket, btnMusic, btnPhoto, btnHire, btnFull, barTrim] = await Promise.all([
      S.loadImg('assets/ui/CoinRewardIcon.png'),
      S.loadImg('assets/ui/CashAndAddCash.png'),
      S.loadImg('assets/ui/HouseLevel.png'),
      S.loadImg('assets/ui/PopularityUiIcon.png'),
      S.loadImg('assets/ui/ZoomPanel.png'),
      S.loadImg('assets/ui/ZoomLever.png'),
      Promise.resolve(S.sprite('game_asset:605', 0, 1.0)),
      Promise.resolve(S.sprite('game_asset:2508', 0, 1.0)),
      Promise.resolve(S.sprite('UnReadMail', 0, 1.0)),
      S.loadImg('assets/ui/ButtonAwards.png'),
      S.loadImg('assets/ui/ButtonIngredientGift.png'),
      Promise.resolve(S.sprite('game_asset:518', 0, 1.0)),
      Promise.resolve(S.sprite('game_asset:479', 0, 1.0)),
      Promise.resolve(S.sprite('game_asset:588', 0, 1.0)),
      Promise.resolve(S.sprite('SearchIcon', 0, 1.0)),
      S.loadImg('assets/ui/ButtonFullscreen.png'),
      S.loadImg('assets/ui/EmployeeBar2.png'),
    ]);
    sp = {
      money, cash, levelBar, popIcon, zoomPanel, zoomLever,
      btnDecor, btnMenu, btnMsg, btnAward, btnGift, btnMarket, btnMusic, btnPhoto, btnHire, btnFull, barTrim,
      levelIcon: S.sprite('game_asset:1092', 0, 1.0),
      stars: S.sprite('game_asset:1841', 0, 1.0),
      arrowL: S.sprite('Arrow', 0, 0.9),
      arrowR: S.sprite('ArrowRight', 0, 0.9),
      empSlot: S.sprite('game_asset:854', 0, 0.95),
      empUnlock: S.sprite('EmployeeContainerUnlock', 0, 0.95),
      empEmpty: S.sprite('EmptyEmployeeContainerButton2', 0, 0.95) || S.sprite('EmptyEmployeeContainerButton', 0, 0.95),
      lock: S.sprite('LockAsset3', 0, 0.9),
      clock: S.sprite('Clock', 0, 0.85),
      btnStreet: S.sprite('game_asset:492', 0, 0.95) || S.sprite('ButtonFriendsStreet', 0, 0.95),
      btnAvatar: S.sprite('game_asset:481', 0, 0.95),
    };
    ready = true;
    show();
    return true;
  }

  function show() {
    active = true;
    document.body.classList.add(BODY_CLASS);
    cv.classList.add('on');
    document.querySelectorAll('button').forEach(b=>{if(b.textContent==='Item (B)')b.style.display='none';});
    if (!rafOn) { rafOn = true; requestAnimationFrame(render); }
  }

  function hide() {
    active = false;
    document.body.classList.remove(BODY_CLASS);
    cv.classList.remove('on');
  }

  function toggle() { active ? hide() : show(); }

  function addHit(x, y, w, h, id, tip, onClick) {
    hits.push({ x, y, w, h, id, tip, onClick });
  }

  function drawAvatarThumb(ctx, staff, idx, cx, cy, size, headOnly) {
    const av = window.RC_AVATAR;
    if (!av || typeof av.sprite !== 'function') return;
    const f = av.sprite(staff.role || 'waiter', idx + 1);
    if (!f) return;
    if (headOnly) {
      ctx.drawImage(f, 20, 4, 88, 70, cx - size / 2, cy - size / 2, size, size);
    } else {
      ctx.drawImage(f, 0, 0, f.width, f.height, cx - size / 2, cy - size / 2, size, size);
    }
  }

  function render() {
    requestAnimationFrame(render);
    if (!active || !ready) return;
    if (window.RC_STREET_VIEW?.isOpen?.() ||
        window.RC_MENU?.isOpen?.() ||
        window.RC_WARDROBE?.isOpen?.()) {
      cv.style.pointerEvents = 'none';
      g.clearRect(0, 0, W, H);
      return;
    }
    cv.style.pointerEvents = 'auto';
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const st = window.RC_SIM?.sim?.state || { coins: 7091, cash: 0, points: 3247, level: 7, popularity: 11.8, staff: [] };

    // 1. Top-left: Coins + Cash + System buttons
    if (sp.money) S.draw(g, sp.money, 14, 14, 1, 1);
    S.text(g, String(st.coins ?? 0), 96, 28, { size: 16, align: 'left' });
    if (sp.cash) S.draw(g, sp.cash, 148, -6, 1, 1);
    S.text(g, String(st.cash ?? 0), 210, 28, { size: 16, align: 'left' });
    addHit(148, 10, 120, 36, 'cash', 'Cash Shop', () => callAction('RC_CASH', ['open', 'toggle']));

    if (sp.btnMusic) {
      S.draw(g, sp.btnMusic, 22, 62, 0.72, 0.72);
      addHit(8, 48, 30, 30, 'sys_music', 'Music', () => callAction('RC_AUDIO', ['toggleMute']));
    }
    if (sp.btnFull) {
      S.draw(g, sp.btnFull, 22, 94, 0.72, 0.72);
      addHit(8, 80, 30, 30, 'sys_full', 'Fullscreen', () => {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
        else document.exitFullscreen?.();
      });
    }

    // 2. Top-center: Level & XP Bar
    const cx = W / 2;
    if (sp.levelBar) S.draw(g, sp.levelBar, cx + 12, 24, 1.15, 1.15);
    if (sp.levelIcon) S.draw(g, sp.levelIcon, cx - 64, 22, 1.05, 1.05);
    if (sp.stars) S.draw(g, sp.stars, cx - 18, 34, 1.0, 1.0);
    S.text(g, String(st.points ?? 0), cx + 32, 24, { size: 15 });
    S.text(g, String(st.level ?? 1), cx + 112, 24, { size: 16 });
    addHit(cx - 80, 6, 220, 42, 'level', 'Restaurant Info', () => callAction('RC_INFO', ['toggle', 'open']));

    // 3. Top-right: Popularity
    const pop = Number(st.popularity ?? 11.8).toFixed(1);
    if (sp.popIcon) S.draw(g, sp.popIcon, W - 125, 10, 0.85, 0.85);
    S.text(g, `${pop} / 50`, W - 52, 28, { size: 15 });
    addHit(W - 135, 8, 125, 40, 'pop', 'Popularity', () => callAction('RC_INFO', ['toggle', 'open']));

    // 4. Right-middle: Zoom Panel
    const zx = W - 44, zy = H * 0.44;
    if (sp.zoomPanel) S.draw(g, sp.zoomPanel, zx, zy, 1.1, 1.1);
    if (sp.zoomLever) {
      const zval = window.RCView?.view?.s || 1;
      const t = Math.max(0, Math.min(1, (1.6 - zval) / 1.0));
      S.draw(g, sp.zoomLever, zx + 4, zy + 18 + t * 44, 1.0, 1.0);
    }
    addHit(zx - 6, zy - 6, 40, 48, 'zoom_in', 'Zoom In', () => {
      const v = window.RCView?.view;
      if (v) v.s = Math.min(2.0, v.s * 1.15);
    });
    addHit(zx - 6, zy + 44, 40, 48, 'zoom_out', 'Zoom Out', () => {
      const v = window.RCView?.view;
      if (v) v.s = Math.max(0.45, v.s / 1.15);
    });

    // 5. Bottom-center: EmployeeBar2 (760x190) + Top Action Buttons
    const scale = Math.min(1.05, Math.max(0.62, (W - 24) / 760));
    const barW = 760 * scale;
    const barH = 190 * scale;
    const bx = (W - barW) / 2;
    const by = H - barH - 6;

    if (!window.RC_FURN?.isOpen?.()) {
      g.save();
      g.fillStyle = '#f5f5f5';
      g.strokeStyle = '#7a7a7a';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(bx, by, barW, barH, 14 * scale);
      g.fill();
      g.stroke();
      g.restore();
      if (sp.barTrim) g.drawImage(sp.barTrim.cv, bx + 4 * scale, by + 2 * scale, barW - 8 * scale, 40 * scale);
    }

    if (window.RC_FURN?.isOpen?.()) return;
    // Action buttons along the top rim of the bottom bar
    const dockBtns = [
      { id: 'street', spr: sp.btnStreet, x: 46, y: -12, tip: 'Street', fn: () => callAction('RC_STREET_VIEW', ['open', 'toggle']) },
      { id: 'decor', spr: sp.btnDecor, x: 108, y: -16, tip: 'Decorate', fn: () => callAction('RC_FURN', ['toggle', 'open']) },
      { id: 'avatar', spr: sp.btnAvatar, x: 162, y: -12, tip: 'Outfit', fn: () => callAction('RC_WARDROBE', ['toggle', 'open']) },
      { id: 'menu', spr: sp.btnMenu, x: 214, y: -10, tip: 'Menu', fn: () => callAction('RC_MENU', ['toggle', 'open']) },
      { id: 'market', spr: sp.btnMarket, x: 274, y: -12, tip: 'Market', fn: () => callAction('RC_SHOP', ['toggle', 'open']) },
      { id: 'msg', spr: sp.btnMsg, x: 515, y: -12, tip: 'Messages', fn: () => callAction('RC_INBOX', ['toggle', 'open']) },
      { id: 'hire', spr: sp.btnHire, x: 576, y: -12, tip: 'Hire', fn: () => callAction('RC_STAFF_PANEL', ['toggle', 'open']) },
      { id: 'photo', spr: sp.btnPhoto, x: 636, y: -12, tip: 'Photo', fn: () => callAction('RC_PHOTO', ['toggle', 'open']) },
      { id: 'gift', spr: sp.btnGift, x: 696, y: -12, tip: 'Gift', fn: () => callAction('RC_GIFT', ['toggle', 'open']) },
    ];
    for (const b of dockBtns) {
      if (!b.spr) continue;
      const sx = bx + b.x * scale;
      const sy = by + b.y * scale;
      const hs = hoverId === b.id ? scale * 1.08 : scale;
      S.drawCenter(g, b.spr, sx, sy, hs * 0.85, hs * 0.85);
      addHit(sx - 26 * scale, sy - 26 * scale, 52 * scale, 52 * scale, b.id, b.tip, b.fn);
    }

    // Left/Right page arrows on EmployeeBar2
    if (sp.arrowL) {
      const ax = bx + 26 * scale, ay = by + 98 * scale;
      S.draw(g, sp.arrowL, ax, ay, scale, scale);
      addHit(ax - 18 * scale, ay - 22 * scale, 36 * scale, 44 * scale, 'emp_prev', 'Previous', () => {
        staffPage = Math.max(0, staffPage - 1);
      });
    }
    if (sp.arrowR) {
      const ax = bx + 734 * scale, ay = by + 98 * scale;
      S.draw(g, sp.arrowR, ax, ay, scale, scale);
      addHit(ax - 18 * scale, ay - 22 * scale, 36 * scale, 44 * scale, 'emp_next', 'Next', () => {
        staffPage = Math.min(1, staffPage + 1);
      });
    }

    // 7 Employee slots (matching EmployeeBar2 x positions: 89, 185.9, 282.8, 379.7, 476.6, 573.5, 670.4)
    const slotXs = [92, 187, 282, 377, 472, 567, 662];
    const staff = st.staff || [];
    const curLevel = st.level || 1;

    for (let i = 0; i < 7; i++) {
      const slotIdx = staffPage * 7 + i;
      const sx = bx + slotXs[i] * scale;
      const sy = by + 96 * scale;
      const emp = staff[slotIdx];
      const reqLvl = UNLOCK_LEVELS[slotIdx] || 14;

      if (emp) {
        // Card frame
        if (sp.empSlot) S.draw(g, sp.empSlot, sx - 32 * scale, sy - 66 * scale, scale * 0.9, scale * 0.9);
        drawAvatarThumb(g, emp, slotIdx, sx, sy - 38 * scale, 42 * scale, true);
        if (sp.clock) S.draw(g, sp.clock, sx - 28 * scale, sy - 10 * scale, scale * 0.78, scale * 0.78);
        const timerSec = Math.round(((emp.stamina ?? 100) / 100) * 14400);
        S.text(g, S.formatTime(timerSec), sx + 6 * scale, sy - 2 * scale, { size: Math.round(12 * scale) });
        drawAvatarThumb(g, emp, slotIdx, sx, sy + 36 * scale, 54 * scale, false);
        S.text(g, emp.name || 'Chef', sx, sy + 72 * scale, { size: Math.round(11 * scale) });
        addHit(sx - 44 * scale, sy - 76 * scale, 88 * scale, 152 * scale, `emp_${slotIdx}`, emp.name || 'Staff', () => {
          if (window.RC_STAFF_DETAIL?.open) window.RC_STAFF_DETAIL.open(slotIdx);
          else callAction('RC_STAFF_PANEL', ['toggle', 'open']);
        });
      } else if (curLevel >= reqLvl) {
        if (sp.empEmpty) S.draw(g, sp.empEmpty, sx - 36 * scale, sy - 68 * scale, scale * 0.92, scale * 0.92);
        addHit(sx - 44 * scale, sy - 76 * scale, 88 * scale, 152 * scale, `emp_empty_${slotIdx}`, 'Hire Staff', () => {
          callAction('RC_STAFF_PANEL', ['toggle', 'open']);
        });
      } else {
        if (sp.empUnlock) S.draw(g, sp.empUnlock, sx - 42 * scale, sy - 70 * scale, scale * 0.96, scale * 0.96);
        if (sp.lock) S.draw(g, sp.lock, sx, sy - 20 * scale, scale * 0.85, scale * 0.85);
        S.text(g, 'Unlocks', sx, sy + 32 * scale, { size: Math.round(12 * scale) });
        S.text(g, `at level ${reqLvl}`, sx, sy + 48 * scale, { size: Math.round(12 * scale) });
      }
    }
  }

  cv.addEventListener('mousemove', (e) => {
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    let found = null;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) {
        found = h.id;
        break;
      }
    }
    hoverId = found;
    cv.style.cursor = found ? 'pointer' : 'default';
    if (!found) cv.style.pointerEvents = 'none';
  });

  // Allow clicks on empty canvas area to pass through to the restaurant WebGL canvas
  window.addEventListener('mousemove', (e) => {
    if (!active || !ready) return;
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const over = hits.some((h) => mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h);
    cv.style.pointerEvents = over ? 'auto' : 'none';
  }, true);

  cv.addEventListener('click', (e) => {
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) {
        e.stopPropagation();
        h.onClick();
        return;
      }
    }
  });

  window.RC_ORIG_HUD = {
    boot,
    show,
    hide,
    toggle,
    refresh: () => {},
    isOpen: () => active,
  };

  setTimeout(() => { boot().catch(() => {}); }, 250);
})();
