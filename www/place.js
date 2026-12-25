/* place.js — mode penempatan & pemindahan furnitur (Decorate mode).
 *
 * Fitur:
 * - Beli / pilih item dari dock Decorate -> tampilkan ghost preview sprite SWF asli + highlight ubin hijau/merah.
 * - Highlight ubin topi chef di depan kompor dengan diamond putus-putus biru/amber (merah jika terhalang).
 * - Snap & orientasi otomatis item dinding (WallDecoration / Door) di sepanjang dinding x===0 (rot=0) vs y===0 (rot=1).
 * - Klik furnitur yang sudah ada di ruangan saat Decorate terbuka -> angkat (pick up) untuk dipindah, diputar, disimpan ke gudang, atau dibatalkan kembali ke posisi asal.
 * - Tombol sentuh mengambang (Rotate / Store / Cancel) di atas dock agar ramah mouse & tablet tanpa perlu keyboard.
 * - Tidak mencegat klik pada dock Decorate (#rc-furn-cv) atau panel UI lain.
 */
(() => {
  'use strict';

  let footprintFn = null;
  import('./sim.mjs?v=20261225a').then((m) => { footprintFn = m.footprint; }).catch(() => {});

  const WALL_DECOR_CLASSES = new Set([
    'WindowInside', 'WindowInside11', 'WindowInside2', 'WindowInside3', 'WindowInside4',
    'WindowInside5', 'WindowInside6', 'WindowInside7', 'WindowInside8', 'WindowInside9',
    'WindowInside10', 'Picture', 'ChiliPeppersPicture', 'WindowInside12', 'WindowInside13',
    'SpecialsChalkboard', 'DartBoard', 'BambooWallScroll', 'ClassicFireplace', 'SilverMirror',
    'FemaleToiletSign', 'MaleToiletSign', 'RedDrapery', 'BlueDrapery', 'WhiteDrapery',
    'BlackDrapery', 'GreenDrapery', 'BrownDrapery', 'PlantPicture', 'ShipWheelDecor',
    'TribalMask', 'TribalShield', 'KnightShield', 'WallTriCandleHolder', 'FlowerDecor',
    'PersianWallRug', 'Vent', 'WallOilLamp', 'ClassicWhiteFireplace', 'WindowInside14',
    'DeerWallDecor', 'MonsterClock', 'WindowInside15', 'LargeSheild', 'LargeOceanPainting',
    'ChestnutPicture', 'FallWreath', 'WindowInside16', 'WindowInside17', 'EgyptianPainting',
    'KingTutWallDecor', 'EgyptianWallDecor', 'WindowInside18', 'WallMountedOilLamp',
    'WallMountedCowSkull', 'WagonWheel', 'PirateFlag', 'SwordsWallDecor', 'WindowInside19',
    'BulletHoles', 'LuckyWallSticker', 'GoodFortuneCalligraphy', 'HeartWreath',
    'PinkDrapery', 'WindowInside20', 'WindowInside21',
    'MenuHolder', 'AchievementPanel',
    'AwardTrashGold', 'AwardTrashSilver', 'AwardTrashBronze',
    'AwardDishGold', 'AwardDishSilver', 'AwardDishBronze',
  ]);
  const DOOR_CLASSES = new Set([
    'Door', 'Door2', 'Door3', 'Door4', 'Door5', 'Door6', 'Door7', 'Door8', 'Door9',
    'SpaceDoor', 'DoubleGlassDoor', 'MorrocanDoorway', 'InDoor10', 'MetalDoubleDoor',
    'RedRetailDoubleDoors', 'HalloweenDoor', 'GingerbreadDoubleDoors', 'IgloDoor',
    'SaloonDoubleDoor', 'ShipDoor', 'VdayDoor',
    'DoorNorenAnimation', 'SpaceDoorAnimation',
  ]);
  const isDoor = (name) => DOOR_CLASSES.has(name);
  const isWallItem = (name) => DOOR_CLASSES.has(name) || WALL_DECOR_CLASSES.has(name);
  const isStove = (name) => /Stove/i.test(name || '');

  const St = {
    active: false, id: null, name: null, x: 0, y: 0, rot: 0, valid: false,
    invalidReason: '',
    orig: null, // { x, y, rot } when picking up an existing placed item
    placed: 0, rejects: 0, canceled: 0, started: 0, rotated: 0, pickedUp: 0,
  };

  const cv = document.createElement('canvas');
  cv.id = 'rc-place';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;' +
    'pointer-events:none;z-index:58;display:none';
  document.body.append(cv);
  const g = cv.getContext('2d');
  let W = 1, H = 1, DPR = 1;
  let btnHits = [];

  function size() {
    DPR = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  addEventListener('resize', size);
  size();

  const sim = () => window.RC_SIM?.sim || null;
  const cellsOf = (x, y, name = St.name, rot = St.rot) => (footprintFn
    ? footprintFn({ x, y, name, rotation: rot })
    : [{ x, y }]);

  function stoveMatTile(x, y, rotVal) {
    const rot = ((rotVal % 4) + 4) % 4;
    const flip = (rot === 1 || rot === 2) ? -1 : 1;
    return {
      rot,
      flip,
      mat: { x: x + (flip === 1 ? 1 : 0), y: y + (flip === -1 ? 1 : 0) },
    };
  }

  function snapWallCoord(x, y, name) {
    if (!isWallItem(name) || !Number.isFinite(x) || !Number.isFinite(y)) return { x, y };
    const s = sim();
    const rw = s?.state?.width || 8;
    const rh = s?.state?.height || 8;
    if (x < 0 && x >= -3 && y >= 0 && y < rh) return { x: 0, y };
    if (y < 0 && y >= -3 && x >= 0 && x < rw) return { x, y: 0 };
    return { x, y };
  }

  function drawGhostSprite(ctx, cells) {
    const S = window.RC_SWF;
    const A = window.RC_ACTORS;
    if (!S || !A || !A.screenOf || !St.name || !cells.length) return;
    const n = cells.length;
    const ax = cells.reduce((s, c) => s + c.x, 0) / n;
    const ay = cells.reduce((s, c) => s + c.y, 0) / n;
    const maxDiag = cells.reduce((m, c) => Math.max(m, c.x + c.y), ax + ay);
    const p = A.screenOf(ax, ay);
    if (!p) return;

    const rot = ((St.rot % 4) + 4) % 4;
    const isFourDirChair = /^Chair\d+$/i.test(St.name);
    const stove = isStove(St.name);
    const wallItem = isWallItem(St.name);
    const frame = isFourDirChair ? rot : 0;
    let flip = isFourDirChair ? 1 : ((rot === 1 || rot === 2) ? -1 : 1);
    const spr = S.sprite(St.name, frame, 1.0);
    if (!spr || !spr.cv) return;

    const k = Math.max(0.35, Math.min(2.2, p.k));
    const dw = spr.w * k;
    const dh = spr.h * k;

    let ox = 0;
    let oy = (stove ? 22 : 12) * k;
    if (wallItem && (St.x === 0 || St.y === 0)) {
      const side = (St.x === 0 && St.y !== 0) ? 'left'
        : (St.y === 0 && St.x !== 0) ? 'right'
        : ((rot === 1 || rot === 2) ? 'right' : 'left');
      flip = side === 'left' ? 1 : -1;
      ox = (side === 'left' ? -20 : 20) * k;
      const isFp = St.name === 'ClassicFireplace' || St.name === 'ClassicWhiteFireplace';
      const up = isDoor(St.name) ? 0 : (isFp ? 2 : 28);
      oy = -up * k;
    }

    ctx.save();
    ctx.globalAlpha = St.valid ? 0.82 : 0.52;
    ctx.translate(p.x + ox, p.y + oy);
    ctx.scale(flip, 1);
    ctx.drawImage(spr.cv, -dw / 2, -dh, dw, dh);
    ctx.restore();
  }

  function drawActionBar(ctx) {
    btnHits = [];
    const S = window.RC_SWF;
    const scale = Math.min(1.05, Math.max(0.65, (W - 24) / 760));
    const dockTop = window.RC_FURN?.isOpen?.() ? (H - 270 * scale) : (H - 86);
    const barY = Math.max(66, dockTop - 48);
    const btns = [
      { id: 'rotate', label: 'Rotate (R)', bg: '#3f8cff', border: '#1d4f9e', fn: rotateCurrent },
      { id: 'store', label: 'Store', bg: '#f09c2b', border: '#8c5209', fn: storeCurrent },
      { id: 'cancel', label: St.orig ? 'Cancel (Esc)' : 'Cancel', bg: '#d9483b', border: '#7a1c14', fn: () => cancel('escape') },
    ];
    const bw = 112, bh = 34, gap = 10;
    const totalW = btns.length * bw + (btns.length - 1) * gap;
    let x0 = Math.round((W - totalW) / 2);

    for (const b of btns) {
      ctx.save();
      ctx.fillStyle = b.bg;
      ctx.strokeStyle = b.border;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(x0, barY, bw, bh, 9);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (S && S.text) {
        S.text(ctx, b.label, x0 + bw / 2, barY + bh / 2 + 1, {
          size: 13, color: '#ffffff', stroke: b.border, strokeWidth: 2.5,
        });
      } else {
        ctx.save();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.label, x0 + bw / 2, barY + bh / 2);
        ctx.restore();
      }
      btnHits.push({ x: x0, y: barY, w: bw, h: bh, id: b.id, fn: b.fn });
      x0 += bw + gap;
    }
  }

  let raf = 0;
  function paint() {
    raf = 0;
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!St.active) { btnHits = []; return; }
    const A = window.RC_ACTORS;
    if (!A || !A.screenOf) return;

    const cells = cellsOf(St.x, St.y);
    g.beginPath();
    for (const c of cells) {
      const pts = [[c.x - 0.5, c.y - 0.5], [c.x + 0.5, c.y - 0.5],
        [c.x + 0.5, c.y + 0.5], [c.x - 0.5, c.y + 0.5]]
        .map(([gx, gy]) => A.screenOf(gx, gy)).filter(Boolean);
      if (pts.length !== 4) continue;
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      g.closePath();
    }
    g.fillStyle = St.valid ? 'rgba(96,220,128,.36)' : 'rgba(255,86,86,.40)';
    g.fill();
    g.strokeStyle = St.valid ? 'rgba(160,255,190,.98)' : 'rgba(255,140,140,.98)';
    g.lineWidth = 2.4;
    g.stroke();

    // Highlight stove's chef-hat mat tile with a subtle blue/amber dashed diamond (red if blocked)
    if (isStove(St.name) && Number.isFinite(St.x) && Number.isFinite(St.y)) {
      const s = sim();
      const { mat } = stoveMatTile(St.x, St.y, St.rot);
      const matBlocked = !s || !s.inside(mat.x, mat.y) || s.occupied(mat.x, mat.y, St.id);
      const mpts = [[mat.x - 0.5, mat.y - 0.5], [mat.x + 0.5, mat.y - 0.5],
        [mat.x + 0.5, mat.y + 0.5], [mat.x - 0.5, mat.y + 0.5]]
        .map(([gx, gy]) => A.screenOf(gx, gy)).filter(Boolean);
      if (mpts.length === 4) {
        g.save();
        g.beginPath();
        g.moveTo(mpts[0].x, mpts[0].y);
        for (let i = 1; i < mpts.length; i++) g.lineTo(mpts[i].x, mpts[i].y);
        g.closePath();
        g.setLineDash([6, 4]);
        g.fillStyle = matBlocked ? 'rgba(255,86,86,.30)' : 'rgba(80,175,255,.22)';
        g.fill();
        g.strokeStyle = matBlocked ? 'rgba(255,120,120,.96)' : 'rgba(255,196,86,.95)';
        g.lineWidth = 2.2;
        g.stroke();
        g.restore();
      }
    }

    // Ghost SWF furniture preview on top of highlighted tile
    drawGhostSprite(g, cells);

    if (cells.length) {
      const S = window.RC_SWF;
      const scale = Math.min(1.05, Math.max(0.65, (W - 24) / 760));
      const dockTop = window.RC_FURN?.isOpen?.() ? (H - 270 * scale) : (H - 86);
      const barY = Math.max(66, dockTop - 48);
      const txt = St.valid
        ? `${St.name} — tap to place`
        : `${St.name} — ${St.invalidReason || 'blocked'}`;
      if (S && S.text) {
        S.text(g, txt, W / 2, barY - 14, {
          size: 14,
          color: St.valid ? '#d4ffde' : '#ffd2d2',
          stroke: '#24180c',
          strokeWidth: 3.2,
        });
      } else {
        g.save();
        g.font = 'bold 14px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineWidth = 3.2;
        g.strokeStyle = '#24180c';
        g.strokeText(txt, W / 2, barY - 14);
        g.fillStyle = St.valid ? '#d4ffde' : '#ffd2d2';
        g.fillText(txt, W / 2, barY - 14);
        g.restore();
      }
    }

    drawActionBar(g);
  }
  const queue = () => { if (!raf) raf = requestAnimationFrame(paint); };

  function mark(x, y) {
    const s = sim();
    const snapped = snapWallCoord(x, y, St.name);
    St.x = snapped.x;
    St.y = snapped.y;

    if (isWallItem(St.name)) {
      if (St.x === 0 && St.y !== 0) St.rot = 0;
      else if (St.y === 0 && St.x !== 0) St.rot = 1;
      else if (St.x === 0 && St.y === 0) St.rot = (St.rot === 1 || St.rot === 2) ? 1 : 0;
    }

    const baseValid = !!(s && Number.isFinite(St.x) && Number.isFinite(St.y)
      && s.validPosition(St.x, St.y, St.id, St.name, St.rot));
    St.invalidReason = '';

    if (isWallItem(St.name)) {
      const onWall = St.x === 0 || St.y === 0;
      if (!onWall) {
        St.valid = false;
        St.invalidReason = 'needs wall';
      } else if (!baseValid) {
        St.valid = false;
        St.invalidReason = 'blocked';
      } else {
        St.valid = true;
      }
    } else if (isStove(St.name)) {
      const { mat } = stoveMatTile(St.x, St.y, St.rot);
      const matBlocked = !s || !s.inside(mat.x, mat.y) || s.occupied(mat.x, mat.y, St.id);
      if (!baseValid) {
        St.valid = false;
        St.invalidReason = 'blocked';
      } else if (matBlocked) {
        St.valid = false;
        St.invalidReason = 'chef mat blocked';
      } else {
        St.valid = true;
      }
    } else {
      St.valid = baseValid;
      if (!St.valid) St.invalidReason = 'blocked';
    }
    queue();
  }

  function rotateCurrent() {
    if (!St.active) return;
    if (isWallItem(St.name) && St.x === 0 && St.y === 0) {
      St.rot = St.rot === 1 ? 0 : 1;
    } else {
      St.rot = (St.rot + 1) % 4;
    }
    St.rotated++;
    window.RC_AUDIO?.play?.('SfxClick');
    mark(St.x, St.y);
  }

  function storeCurrent() {
    if (!St.active) return;
    // Item is already in sim.state.inventory; just clear orig so it stays stored in crate!
    St.orig = null;
    cancel('stored');
    window.RC_SIM?.save?.();
    window.RC_AUDIO?.play?.('SfxClick');
    document.dispatchEvent(new CustomEvent('rc-room-refresh'));
  }

  function start(detail) {
    if (!detail || !Number.isFinite(detail.id)) return false;
    // If already holding another item, restore its original position or leave in inventory
    if (St.active) cancel('switch');
    St.id = detail.id; St.name = detail.name || '';
    const inv = sim()?.state?.inventory?.find((i) => i.id === detail.id);
    St.rot = ((detail.origRot ?? inv?.rotation ?? 0) % 4 + 4) % 4;
    St.orig = Number.isFinite(detail.origX) && Number.isFinite(detail.origY)
      ? { x: detail.origX, y: detail.origY, rot: St.rot }
      : null;
    St.active = true; St.started++;
    cv.style.display = 'block';
    const startX = Number.isFinite(detail.origX) ? detail.origX : null;
    const startY = Number.isFinite(detail.origY) ? detail.origY : null;
    if (startX !== null && startY !== null) {
      mark(startX, startY);
    } else {
      const p = window.RC_ACTORS?.tileAt?.(innerWidth / 2, innerHeight / 2);
      if (p) mark(p.x, p.y);
      else queue();
    }
    return true;
  }

  function cancel(reason) {
    if (!St.active) return false;
    const s = sim();
    // If cancelling a move of an existing room item, return it to its original tile
    if (St.orig && reason !== 'placed' && reason !== 'stored' && s) {
      const inv = s.state.inventory.find((i) => i.id === St.id);
      if (inv) inv.rotation = St.orig.rot;
      s.restoreItem(St.id, St.orig.x, St.orig.y);
      document.dispatchEvent(new CustomEvent('rc-room-refresh'));
    }
    St.active = false;
    St.orig = null;
    St.invalidReason = '';
    btnHits = [];
    if (reason === 'escape') St.canceled++;
    cv.style.display = 'none';
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, W, H);
    return true;
  }

  function place() {
    const s = sim();
    if (!s || !St.active) return false;
    const inv = s.state.inventory.find((i) => i.id === St.id);
    if (inv) inv.rotation = St.rot;
    if (!St.valid || !s.restoreItem(St.id, St.x, St.y)) {
      St.rejects++;
      window.RC_AUDIO?.play?.('SfxClick');
      return false;
    }
    St.placed++;
    const done = { id: St.id, name: St.name, x: St.x, y: St.y, rotation: St.rot };
    St.orig = null;
    cancel('placed');
    window.RC_SIM?.save?.();
    window.RC_AUDIO?.play?.('SfxPlaceItem');
    document.dispatchEvent(new CustomEvent('rc-room-refresh'));
    document.dispatchEvent(new CustomEvent('rc-place-done', { detail: done }));
    return true;
  }

  function findPlacedItemAt(gx, gy) {
    const s = sim();
    if (!s || !Array.isArray(s.state?.items)) return null;
    for (let i = s.state.items.length - 1; i >= 0; i--) {
      const it = s.state.items[i];
      const cells = cellsOf(it.x, it.y, it.name, it.rotation || 0);
      if (cells.some((c) => c.x === gx && c.y === gy)) return it;
    }
    return null;
  }

  function stats() {
    const s = sim();
    const st = s?.state;
    return {
      active: St.active, id: St.id, name: St.name, x: St.x, y: St.y, rot: St.rot,
      valid: St.valid, invalidReason: St.invalidReason,
      started: St.started, placed: St.placed, rotated: St.rotated,
      pickedUp: St.pickedUp, rejects: St.rejects, canceled: St.canceled,
      items: st ? st.items.length : 0,
      inventory: st ? st.inventory.length : 0,
    };
  }

  function hitActionBtn(mx, my) {
    for (let i = btnHits.length - 1; i >= 0; i--) {
      const b = btnHits[i];
      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return b;
    }
    return null;
  }

  addEventListener('pointermove', (e) => {
    if (!St.active) return;
    if (window.RC_FURN?.isPointOnDock?.(e.clientX, e.clientY)) return;
    if (hitActionBtn(e.clientX, e.clientY)) return;
    const p = window.RC_ACTORS?.tileAt?.(e.clientX, e.clientY);
    if (!p) return;
    const snapped = snapWallCoord(p.x, p.y, St.name);
    if (snapped.x !== St.x || snapped.y !== St.y) mark(p.x, p.y);
  }, { passive: true });

  // Track short click vs drag to pick up existing furniture when Decorate is open
  let pickDown = null;

  addEventListener('pointerdown', (e) => {
    // Never intercept clicks on HUD / Decorate dock / other modals
    if (window.RC_FURN?.isPointOnDock?.(e.clientX, e.clientY)) return;
    if (e.target?.closest?.('button, #rc-hud, #rc-menu-btn, #rc-shop-canvas, #rc-sell-cv, #rc-gift-cv')) return;

    if (St.active) {
      const btn = hitActionBtn(e.clientX, e.clientY);
      if (btn) {
        e.preventDefault();
        e.stopPropagation();
        btn.fn();
        return;
      }
      // Update tile under touch/click before placing (important for touchscreens)
      const p = window.RC_ACTORS?.tileAt?.(e.clientX, e.clientY);
      if (p) mark(p.x, p.y);
      e.preventDefault();
      e.stopPropagation();
      place();
      return;
    }

    // When Decorate dock is open (and not holding an item), remember pointerdown for click-to-pickup
    if (window.RC_FURN?.isOpen?.() && e.button === 0) {
      pickDown = { x: e.clientX, y: e.clientY };
    }
  }, true);

  addEventListener('pointerup', (e) => {
    if (!pickDown || St.active || !window.RC_FURN?.isOpen?.()) { pickDown = null; return; }
    const dist = Math.hypot(e.clientX - pickDown.x, e.clientY - pickDown.y);
    pickDown = null;
    if (dist >= 8) return; // was a camera pan drag
    if (window.RC_FURN?.isPointOnDock?.(e.clientX, e.clientY)) return;
    const tile = window.RC_ACTORS?.tileAt?.(e.clientX, e.clientY);
    let it = tile ? findPlacedItemAt(tile.x, tile.y) : null;
    if (!it && window.RC_ACTORS?.tileAt) {
      // Check slightly lower on screen so clicking upper half of a wall door/decor picks it up
      const tLow = window.RC_ACTORS.tileAt(e.clientX, e.clientY + 54);
      if (tLow) {
        const cand = findPlacedItemAt(tLow.x, tLow.y);
        if (cand && isWallItem(cand.name)) it = cand;
      }
      if (!it && tile) {
        const snapped = snapWallCoord(tile.x, tile.y, 'Door');
        const cand = findPlacedItemAt(snapped.x, snapped.y);
        if (cand && isWallItem(cand.name)) it = cand;
      }
    }
    if (!it) return;
    const s = sim();
    if (!s || typeof s.storeItem !== 'function') return;
    const ox = it.x, oy = it.y, orot = it.rotation || 0, nm = it.name, id = it.id;
    if (s.storeItem(id)) {
      St.pickedUp++;
      document.dispatchEvent(new CustomEvent('rc-room-refresh'));
      start({ id, name: nm, origX: ox, origY: oy, origRot: orot });
      window.RC_AUDIO?.play?.('SfxClick');
    }
  }, true);

  addEventListener('keydown', (e) => {
    if (!St.active) return;
    if (e.key === 'Escape') { e.preventDefault(); cancel('escape'); return; }
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      rotateCurrent();
    }
  });

  document.addEventListener('rc-shop-place', (e) => start(e.detail));

  window.RC_PLACE = {
    start, cancel, place, rotate: rotateCurrent, store: storeCurrent,
    stats, state: St, el: cv,
  };
  Object.defineProperty(window, '__placeStats', { get: stats, configurable: true });
})();
