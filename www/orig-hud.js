/* orig-hud.js — Clean built-in SWF/WASM HUD rendered on <canvas> from game_asset. */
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
  document.body.classList.add(BODY_CLASS); // immediate
  /* ?chrome=dev mengembalikan chrome DOM lama (dipakai checker headless yang
   * menguji panel legacy). Tanpa penanda ini seluruh chrome lama disembunyikan. */
  if (/[?&]chrome=dev\b/.test(location.search)) document.body.classList.add('rc-chrome-dev');

  const cv = document.createElement('canvas');
  cv.id = 'rc-orig-hud-cv';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let ready = false;
  let active = false;
  let rafOn = false;
  let hits = [];
  let hoverId = null;
  let staffPage = 0;
  let sp = {};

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
    const [popIcon, zoomPanel, zoomLever, btnGift, btnFull] = await Promise.all([
      S.loadImg('assets/ui/PopularityUiIcon.png'),
      S.loadImg('assets/ui/ZoomPanel.png'),
      S.loadImg('assets/ui/ZoomLever.png'),
      S.loadImg('assets/ui/ButtonIngredientGift.png'),
      S.loadImg('assets/ui/ButtonFullscreen.png'),
    ]);
    sp = {
      cashIcon: S.sprite('CashIcon', 0, 1.0),
      pfCash: S.sprite('game_asset:141', 0, 1.0),
      levelIcon: S.sprite('game_asset:1092', 0, 1.0),
      popIcon,
      zoomPanel,
      zoomLever,
      arrowL: S.sprite('Arrow', 0, 0.9),
      arrowR: S.sprite('ArrowRight', 0, 0.9),
      empUnlock: S.sprite('EmployeeContainerUnlock', 0, 0.95),
      empEmpty: S.sprite('EmptyEmployeeContainerButton2', 0, 0.95),
      lock: S.sprite('LockAsset3', 0, 0.9),
      clock: S.sprite('Clock', 0, 0.8),
      btnStreet: S.sprite('game_asset:492', 0, 0.95),
      btnDecor: S.sprite('game_asset:605', 0, 0.95),
      btnAvatar: S.sprite('game_asset:481', 0, 0.95),
      btnMenu: S.sprite('game_asset:2508', 0, 0.95),
      btnMarket: S.sprite('game_asset:518', 0, 0.95),
      btnMsg: S.sprite('UnReadMail', 0, 0.95),
      btnHire: S.sprite('SearchIcon', 0, 0.95),
      btnPhoto: S.sprite('game_asset:588', 0, 0.95),
      btnGift,
      btnMusic: S.sprite('game_asset:479', 0, 0.85),
      btnFull,
    };
    ready = true;
    show();
    return true;
  }

  function show() {
    active = true;
    document.body.classList.add(BODY_CLASS);
    cv.classList.add('on');
    document.querySelectorAll('button').forEach((b) => {
      if (b.textContent === 'Item (B)') b.style.display = 'none';
    });
    if (!rafOn) {
      rafOn = true;
      requestAnimationFrame(render);
    }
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
      ctx.drawImage(f, 22, 6, 84, 68, cx - size / 2, cy - size / 2, size, size);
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
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const st = window.RC_SIM?.sim?.state || { coins: 1015, cash: 0, points: 1, level: 1, popularity: 20.1, staff: [] };

    // 1. Top-left: Coins (CashIcon) + Fish Cash (141) + System buttons
    if (sp.cashIcon) S.drawCenter(g, sp.cashIcon, 34, 24, 0.9, 0.9);
    S.text(g, String(Math.floor(st.coins ?? 0)), 62, 24, { size: 16, align: 'left' });

    if (sp.pfCash) S.drawCenter(g, sp.pfCash, 154, 24, 0.95, 0.95);
    S.text(g, String(st.cash ?? 0), 174, 24, { size: 16, align: 'left' });
    addHit(134, 8, 70, 34, 'cash', 'Cash Shop', () => callAction('RC_CASH', ['open', 'toggle']));

    if (sp.btnMusic) {
      S.drawCenter(g, sp.btnMusic, 22, 62, 0.72, 0.72);
      addHit(8, 48, 28, 28, 'sys_music', 'Music', () => callAction('RC_AUDIO', ['toggleMute']));
    }
    if (sp.btnFull) {
      S.drawCenter(g, sp.btnFull, 22, 92, 0.85, 0.85);
      addHit(8, 78, 28, 28, 'sys_full', 'Fullscreen', () => {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
        else document.exitFullscreen?.();
      });
    }

    // 2. Top-center: Clean Level & XP Bar
    const cx = W / 2;
    const barLeft = cx - 84, barTop = 15, barLen = 168, barHt = 18;
    const pct = Math.min(1, Math.max(0.08, ((st.points || 0) % 100) / 100));
    g.save();
    g.fillStyle = '#3b2410';
    g.beginPath();
    g.roundRect(barLeft - 2, barTop - 2, barLen + 4, barHt + 4, 10);
    g.fill();
    g.fillStyle = '#f8f6f0';
    g.beginPath();
    g.roundRect(barLeft, barTop, barLen, barHt, 8);
    g.fill();
    g.fillStyle = '#f2b830';
    g.beginPath();
    g.roundRect(barLeft, barTop, barLen * pct, barHt, 8);
    g.fill();
    g.restore();

    if (sp.levelIcon) S.drawCenter(g, sp.levelIcon, barLeft - 6, barTop + barHt / 2, 1.0, 1.0);
    S.text(g, String(Math.floor(st.points ?? 0)), cx, barTop + barHt / 2 + 1, { size: 14 });
    S.text(g, String(st.level ?? 1), barLeft + barLen + 14, barTop + barHt / 2 + 1, { size: 17 });
    addHit(barLeft - 24, 6, barLen + 56, 36, 'level', 'Restaurant Info', () => callAction('RC_INFO', ['toggle', 'open']));

    // 3. Top-right: Popularity
    const pop = Number(st.popularity ?? 20.1).toFixed(1);
    if (sp.popIcon) S.drawCenter(g, sp.popIcon, W - 102, 24, 0.72, 0.72);
    S.text(g, `${pop} / 50`, W - 46, 24, { size: 15 });
    addHit(W - 125, 6, 118, 36, 'pop', 'Popularity', () => callAction('RC_INFO', ['toggle', 'open']));

    // 4. Right-middle: Zoom Panel
    const zx = W - 26, zy = H * 0.48;
    if (sp.zoomPanel) S.drawCenter(g, sp.zoomPanel, zx, zy, 1.0, 1.0);
    if (sp.zoomLever) {
      const zval = window.RCView?.view?.s || 1;
      const t = Math.max(0, Math.min(1, (1.6 - zval) / 1.0));
      S.drawCenter(g, sp.zoomLever, zx, zy - 22 + t * 44, 0.95, 0.95);
    }
    addHit(zx - 18, zy - 48, 36, 48, 'zoom_in', 'Zoom In', () => {
      const v = window.RCView?.view;
      if (v) v.s = Math.min(2.0, v.s * 1.15);
      window.RCView?.mark?.(); // tanpa mark() layar tidak digambar ulang -> tombol terasa mati
    });
    addHit(zx - 18, zy, 36, 48, 'zoom_out', 'Zoom Out', () => {
      const v = window.RCView?.view;
      if (v) v.s = Math.max(0.45, v.s / 1.15);
      window.RCView?.mark?.();
    });

    // Hide bottom dock when Decorate shop is open
    if (window.RC_FURN?.isOpen?.()) return;

    // 5. Bottom-center: EmployeeBar2 (760x178)
    const scale = Math.min(1.02, Math.max(0.62, (W - 24) / 760));
    const barW = 760 * scale;
    const barH = 176 * scale;
    const bx = (W - barW) / 2;
    const by = H - barH - 6;

    g.save();
    g.fillStyle = '#f6f6f4';
    g.strokeStyle = '#6c6c6c';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(bx, by, barW, barH, 14 * scale);
    g.fill();
    g.stroke();
    g.restore();

    // Top-rim Action Buttons (left group: Street, Decorate, Outfit, Menu, Market; right group: Messages, Hire, Photo, Gift)
    const dockBtns = [
      { id: 'street', spr: sp.btnStreet, x: 46, tip: 'Street', fn: () => callAction('RC_STREET_VIEW', ['open', 'toggle']) },
      { id: 'decor', spr: sp.btnDecor, x: 102, tip: 'Decorate', fn: () => callAction('RC_FURN', ['toggle', 'open']) },
      { id: 'avatar', spr: sp.btnAvatar, x: 156, tip: 'Outfit', fn: () => callAction('RC_WARDROBE', ['toggle', 'open']) },
      { id: 'menu', spr: sp.btnMenu, x: 210, tip: 'Menu', fn: () => callAction('RC_MENU', ['toggle', 'open']) },
      { id: 'market', spr: sp.btnMarket, x: 266, tip: 'Market', fn: () => callAction('RC_SHOP', ['toggle', 'open']) },
      { id: 'msg', spr: sp.btnMsg, x: 526, tip: 'Messages', fn: () => callAction('RC_INBOX', ['toggle', 'open']) },
      { id: 'hire', spr: sp.btnHire, x: 582, tip: 'Hire', fn: () => callAction('RC_STAFF_PANEL', ['toggle', 'open']) },
      { id: 'photo', spr: sp.btnPhoto, x: 638, tip: 'Photo', fn: () => callAction('RC_PHOTO', ['toggle', 'open']) },
      { id: 'gift', spr: sp.btnGift, x: 696, tip: 'Gift', fn: () => callAction('RC_GIFT', ['toggle', 'open']) },
    ];
    for (const b of dockBtns) {
      if (!b.spr) continue;
      const sx = bx + b.x * scale;
      const sy = by - 6 * scale;
      const hs = hoverId === b.id ? scale * 0.92 : scale * 0.82;
      S.drawCenter(g, b.spr, sx, sy, hs, hs);
      addHit(sx - 24 * scale, sy - 24 * scale, 48 * scale, 48 * scale, b.id, b.tip, b.fn);
    }

    // Left / Right pagination arrows
    if (sp.arrowL) {
      const ax = bx + 26 * scale, ay = by + 92 * scale;
      S.drawCenter(g, sp.arrowL, ax, ay, scale * 0.9, scale * 0.9);
      addHit(ax - 18 * scale, ay - 22 * scale, 36 * scale, 44 * scale, 'emp_prev', 'Previous', () => {
        staffPage = Math.max(0, staffPage - 1);
      });
    }
    if (sp.arrowR) {
      const ax = bx + 734 * scale, ay = by + 92 * scale;
      S.drawCenter(g, sp.arrowR, ax, ay, scale * 0.9, scale * 0.9);
      addHit(ax - 18 * scale, ay - 22 * scale, 36 * scale, 44 * scale, 'emp_next', 'Next', () => {
        staffPage = Math.min(1, staffPage + 1);
      });
    }

    // Red "ON SALE" mini sign above top-left of dock (like original RC)
    {
      const ox = bx + 20 * scale, oy = by - 36 * scale;
      g.save();
      g.translate(ox, oy);
      g.rotate(-0.08);
      g.fillStyle = '#8b3a2b';
      g.fillRect(-3 * scale, 16 * scale, 6 * scale, 22 * scale);
      g.fillStyle = '#d9362b';
      g.strokeStyle = '#7d1b14';
      g.lineWidth = 2 * scale;
      g.beginPath();
      g.roundRect(-24 * scale, -14 * scale, 48 * scale, 32 * scale, 4 * scale);
      g.fill();
      g.stroke();
      g.restore();
      S.text(g, 'ON', ox, oy - 4 * scale, { size: Math.round(11 * scale), color: '#ffffff' });
      S.text(g, 'SALE', ox, oy + 8 * scale, { size: Math.round(11 * scale), color: '#ffe36e' });
    }

    // 7 Employee / Locked Slots
    const slotXs = [95, 190, 285, 380, 475, 570, 665];
    const staff = st.staff || [];
    const curLevel = st.level || 1;
    const cardW = 86 * scale, cardH = 142 * scale;
    const cardTop = by + 22 * scale;

    for (let i = 0; i < 7; i++) {
      const slotIdx = staffPage * 7 + i;
      const sx = bx + slotXs[i] * scale;
      const emp = staff[slotIdx];
      const reqLvl = UNLOCK_LEVELS[slotIdx] || 14;

      if (emp) {
        // Clean employee card frame with role-colored tint & watermark (like original RC)
        const rKey = (emp.role || 'waiter').toLowerCase();
        const isCook = rKey === 'cook' || rKey === 'chef';
        const isClean = rKey === 'cleaner' || rKey === 'janitor';
        const tint = isCook ? '#d8eef8' : isClean ? '#f5e2a8' : '#e2f0df';
        g.save();
        g.fillStyle = tint;
        g.strokeStyle = '#6c6c6c';
        g.lineWidth = 1.5;
        g.beginPath();
        g.roundRect(sx - cardW / 2, cardTop, cardW, cardH, 6 * scale);
        g.fill();
        g.stroke();

        // White square portrait frame at top
        const pfSize = 44 * scale;
        g.fillStyle = '#ffffff';
        g.strokeStyle = '#7c8a92';
        g.fillRect(sx - pfSize / 2, cardTop + 6 * scale, pfSize, pfSize);
        g.strokeRect(sx - pfSize / 2, cardTop + 6 * scale, pfSize, pfSize);
        g.restore();

        drawAvatarThumb(g, emp, slotIdx, sx, cardTop + 28 * scale, 38 * scale, true);

        // Clock icon + timer cleanly below portrait
        if (sp.clock) S.drawCenter(g, sp.clock, sx - 26 * scale, cardTop + 56 * scale, scale * 0.52, scale * 0.52);
        const timerSec = Math.round(((emp.stamina ?? 100) / 100) * 14400);
        S.text(g, S.formatTime(timerSec), sx + 6 * scale, cardTop + 62 * scale, { size: Math.round(11 * scale) });

        // Soft role icon watermark behind standing avatar
        const rSpr = isCook ? sp.roleChef : isClean ? sp.roleCleaner : sp.roleWaiter;
        if (rSpr) {
          g.save();
          g.globalAlpha = 0.42;
          S.drawFit(g, rSpr, sx, cardTop + 102 * scale, 62 * scale, 62 * scale);
          g.restore();
        }
        // Full avatar standing at bottom of card
        drawAvatarThumb(g, emp, slotIdx, sx, cardTop + 102 * scale, 52 * scale, false);
        S.text(g, emp.name || 'Chef', sx, cardTop + 132 * scale, { size: Math.round(11 * scale) });

        addHit(sx - cardW / 2, cardTop, cardW, cardH, `emp_${slotIdx}`, emp.name || 'Staff', () => {
          if (window.RC_STAFF_DETAIL?.open) window.RC_STAFF_DETAIL.open(slotIdx);
          else callAction('RC_STAFF_PANEL', ['toggle', 'open']);
        });
      } else if (curLevel >= reqLvl) {
        g.save();
        g.fillStyle = '#ececec';
        g.strokeStyle = '#7a7a7a';
        g.lineWidth = 1.5;
        g.beginPath();
        g.roundRect(sx - cardW / 2, cardTop, cardW, cardH, 6 * scale);
        g.fill();
        g.stroke();
        g.restore();
        if (sp.empEmpty) S.drawFit(g, sp.empEmpty, sx, cardTop + cardH / 2, cardW - 10, cardH - 10);
        addHit(sx - cardW / 2, cardTop, cardW, cardH, `emp_empty_${slotIdx}`, 'Hire Staff', () => {
          callAction('RC_STAFF_PANEL', ['toggle', 'open']);
        });
      } else {
        if (sp.empUnlock) {
          g.drawImage(sp.empUnlock.cv, sx - cardW / 2, cardTop, cardW, cardH);
        }
        if (sp.lock) S.drawCenter(g, sp.lock, sx, cardTop + 52 * scale, scale * 0.85, scale * 0.85);
        S.text(g, 'Unlocks', sx, cardTop + 104 * scale, { size: Math.round(12 * scale) });
        S.text(g, `at level ${reqLvl}`, sx, cardTop + 120 * scale, { size: Math.round(12 * scale) });
      }
    }
  }

  window.addEventListener('mousemove', (e) => {
    if (!active || !ready) return;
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
    cv.style.pointerEvents = found ? 'auto' : 'none';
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

  /* Daftar hit aktif — dipakai tools/hudcheck.cjs untuk membuktikan tiap tombol berefek. */
  const hitList = () => hits.map((h) => ({ id: h.id, tip: h.tip, x: h.x, y: h.y, w: h.w, h: h.h }));

  window.RC_ORIG_HUD = {
    boot, show, hide, toggle, refresh: () => {}, isOpen: () => active, hits: hitList,
    state: () => ({ page: staffPage, ready, active }),
    get ready() { return ready; },
  };

  /* boot() hanya jalan bila RC_SWF sudah ada; jangan sekali coba lalu menyerah
   * (gejala: HUD tidak pernah muncul karena script dimuat sebelum wasm siap). */
  let tries = 0;
  const autoBoot = () => {
    boot().then((ok) => {
      if (!ok && tries++ < 80) setTimeout(autoBoot, 250);
    }).catch(() => { if (tries++ < 80) setTimeout(autoBoot, 250); });
  };
  setTimeout(autoBoot, 250);
})();
