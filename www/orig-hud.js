/* orig-hud.js — Clean built-in SWF/WASM HUD rendered on <canvas> from game_asset. */
(function () {
  'use strict';

  const BODY_CLASS = 'rc-orig-chrome';
  const UNLOCK_LEVELS = [1, 1, 3, 6, 8, 11, 14];

  const css = document.createElement('style');
  css.id = 'rc-orig-hud-css';
  css.textContent = `
    #rc-orig-hud-cv{position:fixed;inset:0;width:100%;height:100%;z-index:40;pointer-events:none;display:none}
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

  // Top-left system toggle state
  let musicOn = true;
  let qualityIdx = 2; // 2=High, 1=Med, 0=Low
  const QUALITY_LABELS = ['LOW', 'MED', 'HIGH'];
  let saveFlashUntil = 0;

  // Interactive zoom slider state
  let zoomTrack = null; // { x, y, top, bottom }
  let zoomDragging = false;
  let zoomDragStartY = 0;
  let zoomDragMoved = false;
  let suppressNextClick = false;

  // Blue Folder animated upward 3-button drawer (Change Avatar, Music, Awards)
  let folderOpen = false;
  let folderAnim = 0;
  let folderLastTs = 0;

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

  function devScale() {
    const sz = window.RCView?.size?.();
    return (sz && sz.w > 0 ? sz.w / Math.max(1, W) : DPR) || 1;
  }

  function zoomBounds() {
    const k = devScale();
    return { min: 0.45 * k, max: 2.5 * k };
  }

  function applyZoom(newS) {
    const rc = window.RCView;
    const v = rc?.view;
    if (!v) return;
    const { min, max } = zoomBounds();
    const clamped = Math.max(min, Math.min(max, newS));
    const oldS = v.s || 1;
    const sz = rc.size?.();
    if (sz && sz.w > 0 && sz.h > 0 && oldS > 0) {
      const cx = sz.w / 2;
      const cy = sz.h / 2;
      v.x = cx - (cx - v.x) * (clamped / oldS);
      v.y = cy - (cy - v.y) * (clamped / oldS);
    }
    v.s = clamped;
    rc.mark?.();
  }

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
    const [popIcon, zoomPanel, zoomLever, btnGift, btnFull, btnAwardsImg, btnFolderImg] = await Promise.all([
      S.loadImg('assets/ui/PopularityUiIcon.png'),
      S.loadImg('assets/ui/ZoomPanel.png'),
      S.loadImg('assets/ui/ZoomLever.png'),
      S.loadImg('assets/ui/ButtonIngredientGift.png'),
      S.loadImg('assets/ui/ButtonFullscreen.png'),
      S.loadImg('assets/ui/ButtonAwards.png'),
      S.loadImg('assets/ui/ButtonFolder.png'),
    ]);
    sp = {
      cashIcon: S.sprite('CashIcon', 0, 1.0),
      pfCash: S.sprite('game_asset:141', 0, 1.0),
      levelIcon: S.sprite('game_asset:1092', 0, 1.0),
      popIcon,
      zoomPanel,
      zoomLever,
      empBar: S.sprite('game_asset:1166', 0, 1.0),
      arrowL: S.sprite('Arrow', 0, 0.9),
      arrowR: S.sprite('ArrowRight', 0, 0.9),
      empUnlock: S.sprite('EmployeeContainerUnlock', 0, 1.0),
      empEmpty: S.sprite('EmptyEmployeeContainerButton2', 0, 0.95),
      lock: S.sprite('LockAsset3', 0, 0.9),
      clock: S.sprite('Clock', 0, 0.85),
      roleChef: S.sprite('game_asset_fla.ButtonChef_552', 0, 0.95),
      roleWaiter: S.sprite('game_asset_fla.ButtonWaitor_549', 0, 0.95),
      roleCleaner: S.sprite('game_asset_fla.ButtonCleaner_558', 0, 0.95),
      roleRest: S.sprite('ButtonNoJob', 0, 0.95),
      btnStreet: S.sprite('game_asset:492', 0, 0.95),
      btnDecor: S.sprite('game_asset:605', 0, 0.95),
      btnMenu: S.sprite('game_asset:2508', 0, 0.95),
      btnMarket: S.sprite('game_asset:518', 0, 0.95),
      btnMsg: S.sprite('UnReadMail', 0, 0.95),
      btnFolder: S.sprite('game_asset:485', 0, 0.95) || btnFolderImg,
      btnFolderAvatar: S.sprite('game_asset:481', 0, 0.95),
      btnFolderMusic: S.sprite('game_asset:479', 0, 0.95),
      btnFolderAwards: S.sprite('game_asset:2', 0, 0.95),
      btnHire: S.sprite('SearchIcon', 0, 0.95),
      btnPhoto: S.sprite('game_asset:588', 0, 0.95),
      btnGift,
      btnRibbon: S.sprite('ButtonAwards', 0, 0.95) || btnAwardsImg,
      btnMusic: S.sprite('game_asset:479', 0, 0.85),
      btnSave: S.sprite('SaveIcon', 0, 0.85),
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
    hits = [];
    hoverId = null;
    zoomTrack = null;
    zoomDragging = false;
    cv.style.pointerEvents = 'none';
    cv.style.cursor = 'default';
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
    const seed = staff.id ?? (idx + 1);
    const f = av.sprite(staff.role || 'waiter', seed);
    if (!f) return;
    if (headOnly) {
      ctx.drawImage(f, 26, 24, 76, 62, cx - size / 2, cy - size / 2, size, size);
    } else {
      ctx.drawImage(f, 14, 16, 100, 108, cx - size / 2, cy - size / 2, size, size);
    }
  }

  function drawSysBtn(ctx, cx, cy, size, opts) {
    const { bg = '#ffffff', border = '#5a5046', hovered = false } = opts || {};
    const s = hovered ? size * 1.08 : size;
    const half = s / 2;
    ctx.save();
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(cx - half, cy - half, s, s, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawSlash(ctx, cx, cy, size) {
    const r = size * 0.36;
    ctx.save();
    ctx.strokeStyle = '#d9322c';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.stroke();
    ctx.restore();
  }

  function drawSaleBadge(ctx, S, cx, cy, sc) {
    // Crisp pink-red "Sale!" Huggable badge on Ingredient Market icon (like original RC)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.04);
    S.text(ctx, 'Sale!', 0, 0, {
      size: Math.max(10, Math.round(14 * sc)),
      color: '#f02b5b',
      stroke: '#3a0a16',
      strokeWidth: Math.max(2.6, 3.4 * sc),
    });
    ctx.restore();
  }

  function getUnreadMailCount() {
    if (window.RC_INBOX && typeof window.RC_INBOX.unreadCount === 'function') {
      return window.RC_INBOX.unreadCount();
    }
    const el = document.getElementById('rc-mail-n');
    const n = el ? parseInt(el.textContent || '0', 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function isModalOpen() {
    return !!(
      window.RC_INTRO?.isOpen?.() ||
      window.RC_PERKS?.isOpen?.() ||
      window.RC_DAILY?.isOpen?.() ||
      window.RC_EXTERIOR?.isOpen?.() ||
      window.RC_GIFT?.isOpen?.() ||
      window.RC_SELL_PANEL?.isOpen?.() ||
      window.RC_PHOTO?.isOpen?.() ||
      window.RC_INBOX?.isOpen?.() ||
      window.RC_ING_SHOP?.isOpen?.() ||
      window.RC_STAFF_DETAIL?.isOpen?.() || window.RC_OUTSIDE_MODAL?.isOpen?.()
    );
  }

  let lastHudKey = '';
  let lastHudCleared = false;
  function render() {
    requestAnimationFrame(render);
    if (!active || !ready || document.hidden) return;

    const curDpr = Math.min(2, window.devicePixelRatio || 1);
    if (W !== window.innerWidth || H !== window.innerHeight || DPR !== curDpr) {
      resize();
      lastHudKey = '';
    }

    if (window.RC_STREET_VIEW?.isOpen?.() ||
        window.RC_MENU?.isOpen?.() ||
        window.RC_WARDROBE?.isOpen?.()) {
      if (!lastHudCleared) {
        hits = [];
        hoverId = null;
        zoomTrack = null;
        zoomDragging = false;
        cv.style.pointerEvents = 'none';
        cv.style.cursor = 'default';
        g.setTransform(DPR, 0, 0, DPR, 0, 0);
        g.clearRect(0, 0, W, H);
        lastHudCleared = true;
        lastHudKey = '';
      }
      return;
    }
    lastHudCleared = false;
    const modalOpen = isModalOpen();
    if (modalOpen) {
      hoverId = null;
      zoomDragging = false;
      folderOpen = false;
      folderAnim = 0;
      cv.style.pointerEvents = 'none';
      cv.style.cursor = 'default';
    }
    const nowTs = performance.now();
    const dtFolder = folderLastTs ? Math.min(0.15, Math.max(0, (nowTs - folderLastTs) / 1000)) : 0;
    folderLastTs = nowTs;
    const folderTarget = folderOpen ? 1 : 0;
    if (folderAnim !== folderTarget) {
      const step = dtFolder / 0.20;
      if (folderAnim < folderTarget) folderAnim = Math.min(1, folderAnim + step);
      else folderAnim = Math.max(0, folderAnim - step);
    }
    const simPre = window.RC_SIM?.sim;
    const stPre = simPre?.state;
    const secTick = Math.floor(Date.now() / 500);
    const staffSig = stPre && Array.isArray(stPre.staff)
      ? stPre.staff.map(s => `${s?.id||0}:${s?.role||''}:${Math.round(s?.energy??s?.stamina??100)}:${s?.restUntil?1:0}`).join(',')
      : '';
    const hKey = `${W}|${H}|${DPR}|${modalOpen?1:0}|${hoverId||''}|${zoomDragging?1:0}|${folderOpen?1:0}|${folderAnim.toFixed(3)}|${staffPage}|${stPre?.coins||0}|${stPre?.cash||0}|${stPre?.level||1}|${stPre?.points||0}|${(stPre?.popularity||0).toFixed(1)}|${staffSig}|${getUnreadMailCount()}|${secTick}|${window.RC_AUDIO?.isMuted?.()?1:0}|${window.RC_AUDIO?.isMusicMuted?.()?1:0}`;
    if (hKey === lastHudKey) return;
    lastHudKey = hKey;
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const sim = window.RC_SIM?.sim;
    const st = sim?.state || { coins: 1015, cash: 0, points: 1, level: 1, popularity: 20.1, staff: [] };

    // 1. Top-left 5 system buttons (Sound, Music, Quality, Fullscreen, Save) tucked on far-left margin
    const sysX = 18;
    const sysSize = 21;
    const sysGap = 25;
    const sysY0 = 18;

    // 1a. Sound (SFX / master mute)
    {
      const y = sysY0;
      const muted = window.RC_AUDIO && window.RC_AUDIO.enabled === false;
      drawSysBtn(g, sysX, y, sysSize, { hovered: hoverId === 'sys_sound' });
      g.save();
      g.fillStyle = '#4a3d33';
      g.beginPath();
      g.moveTo(sysX - 6, y - 3);
      g.lineTo(sysX - 2, y - 3);
      g.lineTo(sysX + 2, y - 6);
      g.lineTo(sysX + 2, y + 6);
      g.lineTo(sysX - 2, y + 3);
      g.lineTo(sysX - 6, y + 3);
      g.closePath();
      g.fill();
      if (!muted) {
        g.strokeStyle = '#4a3d33';
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(sysX + 2, y, 4.2, -0.7, 0.7);
        g.stroke();
      }
      g.restore();
      if (muted) drawSlash(g, sysX, y, sysSize);
      addHit(sysX - 12, y - 12, 24, 24, 'sys_sound', 'Sound', () => callAction('RC_AUDIO', ['toggleMute']));
    }

    // 1b. Music
    {
      const y = sysY0 + sysGap;
      drawSysBtn(g, sysX, y, sysSize, { hovered: hoverId === 'sys_music' });
      g.save();
      g.strokeStyle = '#4a3d33';
      g.fillStyle = '#4a3d33';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(sysX - 2, y + 4);
      g.lineTo(sysX - 2, y - 5);
      g.lineTo(sysX + 5, y - 6.5);
      g.lineTo(sysX + 5, y + 2.5);
      g.stroke();
      g.beginPath();
      g.arc(sysX - 4, y + 4.5, 2.2, 0, Math.PI * 2);
      g.arc(sysX + 3, y + 3, 2.2, 0, Math.PI * 2);
      g.fill();
      g.restore();
      if (!musicOn) drawSlash(g, sysX, y, sysSize);
      addHit(sysX - 12, y - 12, 24, 24, 'sys_music', 'Music', () => {
        if (window.RC_EXTERIOR && typeof window.RC_EXTERIOR.openMusic === 'function') {
          window.RC_EXTERIOR.openMusic();
          return;
        }
        musicOn = !musicOn;
        if (window.RC_AUDIO) {
          if (!musicOn && typeof window.RC_AUDIO.stopMusic === 'function') window.RC_AUDIO.stopMusic();
          else if (musicOn && typeof window.RC_AUDIO.music === 'function') window.RC_AUDIO.music();
        }
      });
    }

    // 1c. Quality (diamond icon)
    {
      const y = sysY0 + sysGap * 2;
      const qBg = qualityIdx === 2 ? '#ffffff' : qualityIdx === 1 ? '#fff4d6' : '#e6e6e6';
      drawSysBtn(g, sysX, y, sysSize, { bg: qBg, hovered: hoverId === 'sys_quality' });
      g.save();
      g.strokeStyle = '#4a3d33';
      g.fillStyle = qualityIdx === 2 ? '#4a3d33' : qualityIdx === 1 ? '#c77c1a' : '#888888';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(sysX, y - 6.5);
      g.lineTo(sysX + 6.5, y);
      g.lineTo(sysX, y + 6.5);
      g.lineTo(sysX - 6.5, y);
      g.closePath();
      g.stroke();
      g.beginPath();
      g.arc(sysX, y, 2.3, 0, Math.PI * 2);
      g.fill();
      g.restore();
      addHit(sysX - 12, y - 12, 24, 24, 'sys_quality', `Quality: ${QUALITY_LABELS[qualityIdx]}`, () => {
        qualityIdx = (qualityIdx + 2) % 3;
        window.RC_QUALITY = QUALITY_LABELS[qualityIdx].toLowerCase();
      });
    }

    // 1d. Fullscreen (red square)
    {
      const y = sysY0 + sysGap * 3;
      const hs = hoverId === 'sys_full' ? 0.92 : 0.84;
      if (sp.btnFull) {
        S.drawCenter(g, sp.btnFull, sysX, y, hs, hs);
      } else {
        drawSysBtn(g, sysX, y, sysSize, { bg: '#d93c35', border: '#6b1c18', hovered: hoverId === 'sys_full' });
      }
      addHit(sysX - 12, y - 12, 24, 24, 'sys_full', 'Fullscreen', () => {
        if (!document.fullscreenElement) {
          const p = document.documentElement.requestFullscreen?.();
          if (p && p.catch) p.catch(() => {});
        } else {
          const p = document.exitFullscreen?.();
          if (p && p.catch) p.catch(() => {});
        }
      });
    }

    // 1e. Save (red square + SaveIcon SWF sprite)
    {
      const y = sysY0 + sysGap * 4;
      drawSysBtn(g, sysX, y, sysSize, { bg: '#d93c35', border: '#6b1c18', hovered: hoverId === 'sys_save' });
      if (sp.btnSave) {
        S.drawFit(g, sp.btnSave, sysX, y, 16, 16);
      } else {
        g.save();
        g.fillStyle = '#ffffff';
        g.fillRect(sysX - 5, y - 6, 10, 4);
        g.fillRect(sysX - 5, y + 1, 10, 5);
        g.restore();
      }
      if (performance.now() < saveFlashUntil) {
        S.text(g, 'Saved!', sysX + 18, y + 1, { size: 12, align: 'left', color: '#ffe36e' });
      }
      addHit(sysX - 12, y - 12, 24, 24, 'sys_save', 'Save', () => {
        try { window.RC_SIM?.save?.(); } catch (e) {}
        try { localStorage.setItem('rc.savedAt', String(Date.now())); } catch (e) {}
        saveFlashUntil = performance.now() + 1600;
        if (window.RC_DAILY && typeof window.RC_DAILY.openEarnings === 'function') {
          window.RC_DAILY.openEarnings();
        }
      });
    }

    // 1f. Top-left wallet: Coins (CashIcon) + Fish Cash (game_asset:141) cleanly to the right of system stack
    const coinStr = String(Math.floor(st.coins ?? 0));
    const pfX = Math.max(168, 92 + coinStr.length * 10 + 26);
    if (sp.cashIcon) S.drawFit(g, sp.cashIcon, 58, 24, 28, 28);
    S.text(g, coinStr, 86, 24, { size: 16, align: 'left' });

    if (sp.pfCash) S.drawFit(g, sp.pfCash, pfX, 24, 24, 24);
    S.text(g, String(st.cash ?? 0), pfX + 20, 24, { size: 16, align: 'left' });
    addHit(pfX - 20, 8, 72, 34, 'cash', 'Cash Shop', () => {
      const openFurnCash = () => { if (window.RC_FURN?.open) window.RC_FURN.open('cash'); };
      if (window.RC_CASH && typeof window.RC_CASH.open === 'function') {
        const res = window.RC_CASH.open(openFurnCash);
        Promise.resolve(res).then((ok) => {
          if (ok === false && !document.querySelector('dialog[open]')) openFurnCash();
        }).catch(openFurnCash);
      } else {
        openFurnCash();
      }
    });

    // 2. Top-center: Clean Level & XP Bar (grounded in sim.levelInfo())
    const cx = W / 2;
    const barLeft = cx - 84, barTop = 15, barLen = 168, barHt = 18;
    const li = typeof sim?.levelInfo === 'function' ? sim.levelInfo() : null;
    const rawPct = li ? li.progress : (((st.points || 0) % 100) / 100);
    const pct = Math.min(1, Math.max(0, Number.isFinite(rawPct) ? rawPct : 0));
    g.save();
    g.fillStyle = '#2d241c';
    g.beginPath();
    g.roundRect(barLeft - 2, barTop - 2, barLen + 4, barHt + 4, 10);
    g.fill();
    g.fillStyle = '#473a2f';
    g.beginPath();
    g.roundRect(barLeft, barTop, barLen, barHt, 8);
    g.fill();
    if (pct > 0) {
      const fillW = Math.max(barHt * 0.7, barLen * pct);
      g.fillStyle = '#f2b830';
      g.beginPath();
      g.roundRect(barLeft, barTop, Math.min(barLen, fillW), barHt, 8);
      g.fill();
    }
    g.restore();

    if (sp.levelIcon) S.drawFit(g, sp.levelIcon, barLeft - 8, barTop + barHt / 2, 28, 28);
    const xpLabel = li && li.next != null
      ? `${li.points} / ${li.next}`
      : String(Math.floor(li ? li.points : (st.points ?? 0)));
    S.text(g, xpLabel, cx, barTop + barHt / 2 + 1, { size: 13, maxWidth: barLen - 16 });
    S.text(g, String(li ? li.level : (st.level ?? 1)), barLeft + barLen + 14, barTop + barHt / 2 + 1, { size: 17 });
    addHit(barLeft - 24, 6, barLen + 56, 36, 'level', 'Restaurant Info', () => callAction('RC_INFO', ['toggle', 'open']));

    // 3. Top-right: Popularity (clamped 0..50)
    const popNum = Number(st.popularity);
    const pop = (Number.isFinite(popNum) ? Math.max(0, Math.min(50, popNum)) : 20.0).toFixed(1);
    if (sp.popIcon) S.drawFit(g, sp.popIcon, W - 104, 24, 26, 26);
    S.text(g, `${pop} / 50`, W - 48, 24, { size: 15 });
    addHit(W - 125, 6, 118, 36, 'pop', 'Popularity', () => callAction('RC_INFO', ['toggle', 'open']));

    // 4. Left-edge Gift & Ribbon buttons (cleanly tucked at far-left edge below system stack, clear of wall & dock)
    const leftEdgeX = 28;
    const giftY = Math.max(166, Math.min(H - 270, Math.round(H * 0.30)));
    if (sp.btnGift) {
      const gs = hoverId === 'gift' ? 0.96 : 0.86;
      S.drawFit(g, sp.btnGift, leftEdgeX, giftY, 44 * gs, 44 * gs);
      addHit(leftEdgeX - 22, giftY - 22, 44, 44, 'gift', 'Gift', () => {
        const D = window.RC_DAILY;
        const claimed = !!(D && (
          (typeof D.isGiveawayClaimed === 'function' && D.isGiveawayClaimed()) ||
          (typeof D.canClaimGiveaway === 'function' && !D.canClaimGiveaway()) ||
          D.giveawayClaimed === true ||
          D.state?.giveawayClaimed === true
        ));
        if (D && typeof D.openGiveaway === 'function' && !claimed) {
          const res = D.openGiveaway();
          if (res === false) callAction('RC_GIFT', ['toggle', 'open']);
        } else {
          callAction('RC_GIFT', ['toggle', 'open']);
        }
      });
    }
    const ribbonY = giftY + 56;
    if (sp.btnRibbon) {
      const rs = hoverId === 'ribbon' ? 0.96 : 0.86;
      S.drawFit(g, sp.btnRibbon, leftEdgeX, ribbonY, 44 * rs, 44 * rs);
      addHit(leftEdgeX - 22, ribbonY - 22, 44, 44, 'ribbon', 'Perks & Achievements', () => {
        if (typeof window.RC_PERKS?.open === 'function') {
          window.RC_PERKS.open();
        } else if (window.RC_INBOX?.open) {
          window.RC_INBOX.open('ribbon');
        }
      });
    }

    // 5. Right-middle: Interactive Zoom Panel (click +/- or drag lever)
    const zx = W - 26, zy = H * 0.48;
    const { min: zMin, max: zMax } = zoomBounds();
    zoomTrack = { x: zx, y: zy, top: zy - 22, bottom: zy + 22 };
    if (sp.zoomPanel) S.drawCenter(g, sp.zoomPanel, zx, zy, 1.0, 1.0);
    if (sp.zoomLever) {
      const zval = window.RCView?.view?.s || devScale();
      const t = Math.max(0, Math.min(1, (zMax - zval) / Math.max(0.01, zMax - zMin)));
      S.drawCenter(g, sp.zoomLever, zx, zoomTrack.top + t * (zoomTrack.bottom - zoomTrack.top), 0.95, 0.95);
    }
    addHit(zx - 18, zy - 48, 36, 48, 'zoom_in', 'Zoom In', () => {
      const v = window.RCView?.view;
      if (v) applyZoom(v.s * 1.15);
    });
    addHit(zx - 18, zy, 36, 48, 'zoom_out', 'Zoom Out', () => {
      const v = window.RCView?.view;
      if (v) applyZoom(v.s / 1.15);
    });

    // Hide bottom dock when Decorate shop is open
    if (window.RC_FURN?.isOpen?.()) return;

    // 6. Bottom centered Playfish staff tray (non-full-width, proportional to original 760px dock)
    const scale = Math.min(1.02, Math.max(0.62, Math.min(W / 760, H / 620)));
    const barW = Math.min(W - 16, Math.round(760 * scale));
    const barH = Math.round(176 * scale);
    const bx = Math.round((W - barW) / 2);
    const by = H - barH;

    // Original Playfish SWF EmployeeBar2 panel (game_asset:1166, 760x260) centered
    const empBarSpr = sp.empBar || (sp.empBar = S.sprite('game_asset:1166', 0, 1.0));
    if (empBarSpr && empBarSpr.cv) {
      g.drawImage(empBarSpr.cv, bx, by, barW, barH);
    } else {
      // Crisp fallback only while SWF asset is loading
      g.save();
      g.fillStyle = '#f6f6f4';
      g.strokeStyle = '#6c6c6c';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(bx, by, barW, barH + 8, [12 * scale, 12 * scale, 0, 0]);
      g.fill();
      g.stroke();
      g.restore();
    }

    // Top-rim Action Buttons (left 4: Street, Decorate, Menu, Market+Sale!; right 3: Messages+badge, Folder, Photo)
    const btnGap = 54 * scale;
    const leftX0 = bx + 42 * scale;
    const rightX2 = bx + barW - 42 * scale;
    const dockBtns = [
      { id: 'street', spr: sp.btnStreet, sx: leftX0, tip: 'Street', fn: () => callAction('RC_STREET_VIEW', ['open', 'toggle']) },
      { id: 'decor', spr: sp.btnDecor, sx: leftX0 + btnGap, tip: 'Decorate', fn: () => callAction('RC_FURN', ['toggle', 'open']) },
      { id: 'menu', spr: sp.btnMenu, sx: leftX0 + btnGap * 2, tip: 'Menu', fn: () => callAction('RC_MENU', ['toggle', 'open']) },
      { id: 'market', spr: sp.btnMarket, sx: leftX0 + btnGap * 3, tip: 'Ingredient Market', sale: true, fn: () => callAction('RC_SHOP', ['toggle', 'open']) },
      { id: 'msg', spr: sp.btnMsg, sx: rightX2 - btnGap * 2, tip: 'Inbox', mailBadge: true, fn: () => {
        if (window.RC_INBOX?.isOpen?.()) window.RC_INBOX.close();
        else if (window.RC_INBOX?.open) window.RC_INBOX.open('mail');
      } },
      { id: 'folder', spr: sp.btnFolder || sp.btnHire, sx: rightX2 - btnGap, tip: 'More', fn: () => {
        folderOpen = !folderOpen;
        window.RC_AUDIO?.play?.('SfxClick');
      } },
      { id: 'photo', spr: sp.btnPhoto, sx: rightX2, tip: 'Photo', fn: () => callAction('RC_PHOTO', ['toggle', 'open']) },
    ];
    let folderDrawerHoverTip = null;
    for (const b of dockBtns) {
      if (!b.spr) continue;
      const sx = b.sx;
      const sy = by - 8 * scale;
      if (b.id === 'folder' && folderAnim > 0.01) {
        const t = folderAnim;
        const c1 = 1.35;
        const c3 = c1 + 1;
        const ease = folderOpen
          ? (1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2))
          : (t * t);
        const trayW = 48 * scale;
        const trayH = 166 * scale * Math.max(0, ease);
        const trayX = sx - trayW / 2;
        const trayTop = sy - trayH;
        const trayR = Math.min(24 * scale, trayH * 0.5 + 10 * scale);
        const trayFullH = trayH + 16 * scale;
        g.save();
        g.shadowColor = 'rgba(0,0,0,0.22)';
        g.shadowBlur = 8 * scale;
        g.shadowOffsetY = 2 * scale;
        g.fillStyle = '#ffffff';
        g.strokeStyle = '#7e8694';
        g.lineWidth = Math.max(1.5, 2 * scale);
        g.beginPath();
        g.roundRect(trayX, trayTop, trayW, trayFullH, trayR);
        g.fill();
        g.shadowColor = 'transparent';
        g.stroke();
        g.restore();

        const subBtns = [
          {
            id: 'folder_awards',
            spr: sp.btnFolderAwards || sp.btnRibbon,
            dy: 46,
            tip: 'Awards',
            fn: () => {
              folderOpen = false;
              window.RC_AUDIO?.play?.('SfxClick');
              if (window.RC_PERKS?.open) window.RC_PERKS.open();
              else if (window.RC_INBOX?.open) window.RC_INBOX.open('ribbon');
            },
          },
          {
            id: 'folder_music',
            spr: sp.btnFolderMusic || sp.btnMusic,
            dy: 94,
            tip: 'Music',
            fn: () => {
              folderOpen = false;
              window.RC_AUDIO?.play?.('SfxClick');
              if (window.RC_EXTERIOR?.openMusic) window.RC_EXTERIOR.openMusic();
              else if (window.RC_EXTERIOR?.open) window.RC_EXTERIOR.open('music');
            },
          },
          {
            id: 'folder_avatar',
            spr: sp.btnFolderAvatar,
            dy: 142,
            tip: 'Change Avatar',
            fn: () => {
              folderOpen = false;
              window.RC_AUDIO?.play?.('SfxClick');
              if (window.RC_WARDROBE?.open) window.RC_WARDROBE.open(0);
            },
          },
        ];

        g.save();
        g.beginPath();
        g.rect(trayX - 8 * scale, trayTop - 8 * scale, trayW + 16 * scale, trayH + 8 * scale);
        g.clip();
        g.globalAlpha = Math.min(1, t * 2.2);
        for (const sb of subBtns) {
          const iy = sy - sb.dy * scale * ease;
          const isHov = hoverId === sb.id;
          if (isHov) {
            g.save();
            g.fillStyle = 'rgba(255, 224, 130, 0.45)';
            g.beginPath();
            g.arc(sx, iy, 20 * scale, 0, Math.PI * 2);
            g.fill();
            g.restore();
            folderDrawerHoverTip = { x: sx - trayW / 2 - 8 * scale, y: iy, label: sb.tip };
          }
          if (sb.spr) {
            const box = (isHov ? 40 : 35) * scale;
            S.drawFit(g, sb.spr, sx, iy, box, box);
          }
          if (folderOpen && folderAnim > 0.25) {
            addHit(sx - 22 * scale, iy - 22 * scale, 44 * scale, 44 * scale, sb.id, sb.tip, sb.fn);
          }
        }
        g.restore();
      }
      const btnBox = (hoverId === b.id || (b.id === 'folder' && folderOpen) ? 46 : 41) * scale;
      S.drawFit(g, b.spr, sx, sy, btnBox, btnBox);
      if (b.sale) {
        drawSaleBadge(g, S, sx, sy + 18 * scale, scale);
      }
      if (b.mailBadge) {
        const unread = getUnreadMailCount();
        if (unread > 0) {
          S.text(g, String(unread), sx + 18 * scale, sy + 11 * scale, {
            size: Math.max(10, Math.round(13 * scale)),
            color: '#ffffff',
            stroke: '#2b1e10',
            strokeWidth: Math.max(2.4, 3.2 * scale),
          });
        }
      }
      addHit(sx - 24 * scale, sy - 24 * scale, 48 * scale, 48 * scale, b.id, b.tip, b.fn);
    }
    if (folderDrawerHoverTip) {
      const tipTxt = folderDrawerHoverTip.label;
      const tipSize = Math.max(11, Math.round(12 * scale));
      g.save();
      g.font = `700 ${tipSize}px "Huggable", "Fredoka", sans-serif`;
      const tw = g.measureText(tipTxt).width + 16 * scale;
      const th = 22 * scale;
      const tx = folderDrawerHoverTip.x - tw;
      const ty = folderDrawerHoverTip.y - th / 2;
      g.fillStyle = 'rgba(38, 30, 22, 0.88)';
      g.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.roundRect(tx, ty, tw, th, 8 * scale);
      g.fill();
      g.stroke();
      g.restore();
      S.text(g, tipTxt, tx + tw / 2, folderDrawerHoverTip.y + 1, {
        size: tipSize,
        color: '#ffffff',
        stroke: '#2b1e10',
        strokeWidth: 2,
      });
    }

    // Left / Right pagination arrows anchored cleanly to centered tray edges
    const arrowLX = bx + 20 * scale;
    const arrowRX = bx + barW - 20 * scale;
    if (sp.arrowL) {
      const ay = by + 92 * scale;
      S.drawCenter(g, sp.arrowL, arrowLX, ay, scale * 0.9, scale * 0.9);
      addHit(arrowLX - 18 * scale, ay - 22 * scale, 36 * scale, 44 * scale, 'emp_prev', 'Previous', () => {
        staffPage = Math.max(0, staffPage - 1);
      });
    }
    if (sp.arrowR) {
      const ay = by + 92 * scale;
      S.drawCenter(g, sp.arrowR, arrowRX, ay, scale * 0.9, scale * 0.9);
      addHit(arrowRX - 18 * scale, ay - 22 * scale, 36 * scale, 44 * scale, 'emp_next', 'Next', () => {
        staffPage = Math.min(1, staffPage + 1);
      });
    }

    // 7 Employee / Locked Slots evenly centered inside the centered tray
    const staff = st.staff || [];
    const curLevel = st.level || 1;
    const cardW = 84 * scale, cardH = 142 * scale;
    const cardTop = by + 22 * scale;
    const innerW = Math.max(cardW * 7, (arrowRX - 18 * scale) - (arrowLX + 18 * scale));
    const slotStep = Math.min(96 * scale, Math.max(cardW + 4 * scale, (innerW - cardW) / 6));
    const groupW = cardW + slotStep * 6;
    const slotStartX = bx + (barW - groupW) / 2 + cardW / 2;

    for (let i = 0; i < 7; i++) {
      const slotIdx = staffPage * 7 + i;
      const sx = slotStartX + i * slotStep;
      const emp = staff[slotIdx];
      const reqLvl = UNLOCK_LEVELS[slotIdx] || 14;

      if (emp) {
        // Role-tinted employee card frame (matching original RC)
        const rKey = (emp.role || 'waiter').toLowerCase();
        const isCook = rKey === 'cook' || rKey === 'chef';
        const isClean = rKey === 'cleaner' || rKey === 'janitor';
        const isRest = rKey === 'rest' || rKey === 'idle' || rKey === 'none';
        const tint = isCook ? '#d4edf7' : isClean ? '#f0db95' : isRest ? '#eae4f2' : '#d8efd4';

        g.save();
        g.fillStyle = tint;
        g.strokeStyle = hoverId === `emp_${slotIdx}` ? '#3a2b1c' : '#5e5e5e';
        g.lineWidth = hoverId === `emp_${slotIdx}` ? 2.2 : 1.5;
        g.beginPath();
        g.roundRect(sx - cardW / 2, cardTop, cardW, cardH, 4 * scale);
        g.fill();
        g.stroke();

        // Large prominent role watermark behind standing avatar (clipped to card)
        g.save();
        g.beginPath();
        g.roundRect(sx - cardW / 2 + 1, cardTop + 1, cardW - 2, cardH - 2, 3 * scale);
        g.clip();
        const rSpr = isCook ? sp.roleChef : isClean ? sp.roleCleaner : isRest ? sp.roleRest : sp.roleWaiter;
        if (rSpr) {
          g.globalAlpha = 0.78;
          S.drawFit(g, rSpr, sx, cardTop + 98 * scale, 78 * scale, 68 * scale);
        }
        g.restore();

        // Crisp white square polaroid portrait frame at top (overlapping top edge slightly like original RC)
        const pfSize = 50 * scale;
        const pfTop = cardTop - 5 * scale;
        g.fillStyle = '#ffffff';
        g.strokeStyle = '#686868';
        g.lineWidth = 1.6;
        g.fillRect(sx - pfSize / 2, pfTop, pfSize, pfSize);
        g.strokeRect(sx - pfSize / 2, pfTop, pfSize, pfSize);
        // Subtle inner portrait backdrop
        const pad = 4 * scale;
        g.fillStyle = '#dfe5e8';
        g.fillRect(sx - pfSize / 2 + pad, pfTop + pad, pfSize - pad * 2, pfSize - pad * 2);
        g.restore();

        // Head portrait inside white frame
        drawAvatarThumb(g, emp, slotIdx, sx, pfTop + pfSize / 2 + 1 * scale, 40 * scale, true);

        // Green clock overlapping bottom-left corner of portrait frame
        if (sp.clock) {
          S.drawCenter(g, sp.clock, sx - 27 * scale, pfTop + pfSize - 6 * scale, scale * 0.62, scale * 0.62);
        }

        // Bold timer right below portrait frame (sim.mjs stores energy 0..100)
        const energyPct = Math.max(0, Math.min(100, Number(emp.energy ?? emp.stamina ?? 100)));
        const timerSec = Math.round((energyPct / 100) * 14400);
        S.text(g, S.formatTime(timerSec), sx + 2 * scale, cardTop + 57 * scale, {
          size: Math.max(10, Math.round(12.5 * scale)),
          color: '#ffffff',
          stroke: '#261a0e',
          strokeWidth: Math.max(2.6, 3.2 * scale),
        });

        // Standing full-body avatar in lower half
        drawAvatarThumb(g, emp, slotIdx, sx, cardTop + 101 * scale, 52 * scale, false);

        // Clean staff name at bottom
        S.text(g, emp.name || 'Chef', sx, cardTop + 132 * scale, {
          size: Math.max(9, Math.round(10.5 * scale)),
          color: '#ffffff',
          stroke: '#261a0e',
          strokeWidth: Math.max(2.2, 2.6 * scale),
          maxWidth: cardW - 6,
        });

        addHit(sx - cardW / 2, cardTop - 5 * scale, cardW, cardH + 5 * scale, `emp_${slotIdx}`, emp.name || 'Staff', () => {
          if (window.RC_STAFF_DETAIL?.open) window.RC_STAFF_DETAIL.open(slotIdx);
          else callAction('RC_STAFF_PANEL', ['toggle', 'open']);
        });
      } else if (curLevel >= reqLvl) {
        // Empty unlocked employee slot: crisp card + "Hire Friends" Huggable text + magnifying glass icon
        g.save();
        g.fillStyle = hoverId === `emp_empty_${slotIdx}` ? '#f7f7f7' : '#ededed';
        g.strokeStyle = hoverId === `emp_empty_${slotIdx}` ? '#4a4a4a' : '#858585';
        g.lineWidth = 1.5;
        g.beginPath();
        g.roundRect(sx - cardW / 2, cardTop, cardW, cardH, 4 * scale);
        g.fill();
        g.stroke();
        g.restore();

        // Two-line "Hire / Friends" Huggable text above magnifying-glass icon
        S.text(g, 'Hire', sx, cardTop + 21 * scale, {
          size: Math.max(10, Math.round(13.5 * scale)),
          color: '#ffffff',
          stroke: '#5a5a5a',
          strokeWidth: Math.max(2.4, 3.0 * scale),
        });
        S.text(g, 'Friends', sx, cardTop + 39 * scale, {
          size: Math.max(10, Math.round(13.5 * scale)),
          color: '#ffffff',
          stroke: '#5a5a5a',
          strokeWidth: Math.max(2.4, 3.0 * scale),
        });

        // Magnifying glass icon cleanly below text
        if (sp.btnHire) {
          S.drawFit(g, sp.btnHire, sx, cardTop + 95 * scale, 64 * scale, 68 * scale);
        } else if (sp.empEmpty) {
          S.drawFit(g, sp.empEmpty, sx, cardTop + 95 * scale, cardW - 14, 72 * scale);
        }

        addHit(sx - cardW / 2, cardTop, cardW, cardH, `emp_empty_${slotIdx}`, 'Hire Friends', () => {
          callAction('RC_STAFF_PANEL', ['toggle', 'open']);
        });
      } else {
        // Original Playfish SWF locked slot card with built-in golden padlock (EmployeeContainerUnlock, 87x142)
        const empUnlockSpr = sp.empUnlock || (sp.empUnlock = S.sprite('EmployeeContainerUnlock', 0, 1.0));
        if (empUnlockSpr && empUnlockSpr.cv) {
          g.drawImage(empUnlockSpr.cv, sx - cardW / 2, cardTop, cardW, cardH);
        } else {
          // Crisp fallback only while SWF asset is loading
          g.save();
          g.fillStyle = '#e5e5e5';
          g.strokeStyle = '#7a7a7a';
          g.lineWidth = 1.5;
          g.beginPath();
          g.roundRect(sx - cardW / 2, cardTop, cardW, cardH, 4 * scale);
          g.fill();
          g.stroke();
          g.restore();
          if (sp.lock) S.drawCenter(g, sp.lock, sx, cardTop + 48 * scale, scale * 0.85, scale * 0.85);
        }
        // "Unlocks at level N" in Huggable font positioned cleanly in lower portion below the padlock
        S.text(g, 'Unlocks', sx, cardTop + 100 * scale, {
          size: Math.max(10, Math.round(12 * scale)),
          color: '#ffffff',
          stroke: '#555860',
          strokeWidth: Math.max(2.4, 2.8 * scale),
          maxWidth: cardW - 10 * scale,
        });
        S.text(g, `at level ${reqLvl}`, sx, cardTop + 118 * scale, {
          size: Math.max(10, Math.round(12 * scale)),
          color: '#ffffff',
          stroke: '#555860',
          strokeWidth: Math.max(2.4, 2.8 * scale),
          maxWidth: cardW - 10 * scale,
        });
      }
    }
  }

  function findHit(mx, my) {
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) return h;
    }
    return null;
  }

  function updateHover(clientX, clientY) {
    if (!active || !ready || !hits.length || isModalOpen()) {
      hoverId = null;
      cv.style.cursor = 'default';
      cv.style.pointerEvents = 'none';
      return null;
    }
    const r = cv.getBoundingClientRect();
    const mx = clientX - r.left, my = clientY - r.top;
    const h = findHit(mx, my);
    hoverId = h ? h.id : null;
    cv.style.cursor = h ? 'pointer' : 'default';
    cv.style.pointerEvents = h ? 'auto' : 'none';
    return h;
  }

  function applyZoomFromY(my) {
    if (!zoomTrack) return;
    const t = Math.max(0, Math.min(1, (my - zoomTrack.top) / Math.max(1, zoomTrack.bottom - zoomTrack.top)));
    const { min, max } = zoomBounds();
    applyZoom(max - t * (max - min));
  }

  window.addEventListener('pointermove', (e) => {
    if (!active || !ready) return;
    if (zoomDragging && zoomTrack) {
      const r = cv.getBoundingClientRect();
      const my = e.clientY - r.top;
      if (Math.abs(my - zoomDragStartY) > 3) zoomDragMoved = true;
      if (zoomDragMoved) applyZoomFromY(my);
      cv.style.cursor = 'grabbing';
      cv.style.pointerEvents = 'auto';
      return;
    }
    updateHover(e.clientX, e.clientY);
  }, true);

  // Touch taps do not emit pointermove beforehand; enable cv only if tapping an active HUD hit
  window.addEventListener('pointerdown', (e) => {
    if (!active || !ready) return;
    if (e.pointerType === 'touch') updateHover(e.clientX, e.clientY);
    if (folderOpen && !isModalOpen()) {
      const r = cv.getBoundingClientRect();
      const h = findHit(e.clientX - r.left, e.clientY - r.top);
      const isFolderHit = h && (h.id === 'folder' || h.id.startsWith('folder_'));
      if (!isFolderHit) folderOpen = false;
    }
  }, true);

  cv.addEventListener('pointerdown', (e) => {
    if (!active || !ready || isModalOpen()) return;
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const h = findHit(mx, my);
    if (!h) return;
    // Prevent app.js window pointerdown listener from starting a room pan on HUD clicks/drags
    e.stopPropagation();
    if (h.id === 'zoom_in' || h.id === 'zoom_out') {
      zoomDragging = true;
      zoomDragStartY = my;
      zoomDragMoved = false;
    }
  });

  window.addEventListener('pointerup', () => {
    if (zoomDragging) {
      if (zoomDragMoved) suppressNextClick = true;
      zoomDragging = false;
      zoomDragMoved = false;
    }
  }, true);

  window.addEventListener('pointercancel', () => {
    zoomDragging = false;
    zoomDragMoved = false;
  }, true);

  window.addEventListener('blur', () => {
    zoomDragging = false;
    zoomDragMoved = false;
    hoverId = null;
    cv.style.pointerEvents = 'none';
    cv.style.cursor = 'default';
  });

  document.addEventListener('mouseleave', () => {
    if (zoomDragging) return;
    hoverId = null;
    cv.style.pointerEvents = 'none';
    cv.style.cursor = 'default';
  });

  cv.addEventListener('click', (e) => {
    if (isModalOpen()) return;
    if (suppressNextClick) {
      suppressNextClick = false;
      e.stopPropagation();
      return;
    }
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const h = findHit(mx, my);
    if (h) {
      e.stopPropagation();
      h.onClick();
    }
  });

  /* Daftar hit aktif — dipakai tools/hudcheck.cjs untuk membuktikan tiap tombol berefek. */
  const hitList = () => hits.map((h) => ({ id: h.id, tip: h.tip, x: h.x, y: h.y, w: h.w, h: h.h }));

  window.RC_ORIG_HUD = {
    boot, show, hide, toggle, refresh: () => {}, isOpen: () => active, hits: hitList,
    toggleFolder: () => { folderOpen = !folderOpen; },
    setFolderOpen: (v) => { folderOpen = !!v; folderAnim = folderOpen ? 1 : 0; },
    state: () => ({ page: staffPage, ready, active, musicOn, folderOpen, quality: QUALITY_LABELS[qualityIdx] }),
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
