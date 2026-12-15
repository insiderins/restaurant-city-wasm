/* place.js — mode penempatan & pemindahan furnitur (Decorate mode).
 *
 * Fitur:
 * - Beli / pilih item dari dock Decorate -> tampilkan ghost preview sprite SWF asli + highlight ubin hijau/merah.
 * - Klik furnitur yang sudah ada di ruangan saat Decorate terbuka -> angkat (pick up) untuk dipindah, diputar, disimpan ke gudang, atau dibatalkan kembali ke posisi asal.
 * - Tombol sentuh mengambang (Rotate / Store / Cancel) di atas dock agar ramah mouse & tablet tanpa perlu keyboard.
 * - Tidak mencegat klik pada dock Decorate (#rc-furn-cv) atau panel UI lain.
 */
(() => {
  'use strict';

  let footprintFn = null;
  import('./sim.mjs').then((m) => { footprintFn = m.footprint; }).catch(() => {});

  const St = {
    active: false, id: null, name: null, x: 0, y: 0, rot: 0, valid: false,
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

  function drawGhostSprite(ctx, cells) {
    const S = window.RC_SWF;
    const A = window.RC_ACTORS;
    if (!S || !A || !A.screenOf || !St.name || !cells.length) return;
    const n = cells.length;
    const ax = cells.reduce((s, c) => s + c.x, 0) / n;
    const ay = cells.reduce((s, c) => s + c.y, 0) / n;
    const p = A.screenOf(ax, ay);
    if (!p) return;

    const rot = ((St.rot % 4) + 4) % 4;
    const isFourDirChair = /^Chair\d+$/i.test(St.name);
    const isStove = /^Stove/i.test(St.name);
    const frame = isFourDirChair ? rot : 0;
    const flip = isFourDirChair ? 1 : ((rot === 1 || rot === 2) ? -1 : 1);
    const spr = S.sprite(St.name, frame, 1.0);
    if (!spr || !spr.cv) return;

    const k = Math.max(0.35, Math.min(2.2, p.k));
    const dw = spr.w * k;
    const dh = spr.h * k;

    ctx.save();
    ctx.globalAlpha = St.valid ? 0.82 : 0.52;
    ctx.translate(p.x, p.y + (isStove ? 22 : 12) * k);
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

    // Ghost SWF furniture preview on top of highlighted tile
    drawGhostSprite(g, cells);

    if (cells.length) {
      const S = window.RC_SWF;
      const scale = Math.min(1.05, Math.max(0.65, (W - 24) / 760));
      const dockTop = window.RC_FURN?.isOpen?.() ? (H - 270 * scale) : (H - 86);
      const barY = Math.max(66, dockTop - 48);
      const txt = St.valid
        ? `${St.name} — tap to place`
        : `${St.name} — blocked`;
      if (S && S.text) {
        S.text(g, txt, W / 2, barY - 14, {
          size: 14,
          color: St.valid ? '#d4ffde' : '#ffd2d2',
          stroke: '#24180c',
          strokeWidth: 3.2,
        });
      }
    }

    drawActionBar(g);
  }
  const queue = () => { if (!raf) raf = requestAnimationFrame(paint); };

  function mark(x, y) {
    const s = sim();
    St.x = x; St.y = y;
    St.valid = !!(s && Number.isFinite(x) && Number.isFinite(y)
      && s.validPosition(x, y, St.id, St.name, St.rot));
    queue();
  }

  function rotateCurrent() {
    if (!St.active) return;
    St.rot = (St.rot + 1) % 4;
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
      valid: St.valid, started: St.started, placed: St.placed, rotated: St.rotated,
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
    if (p && (p.x !== St.x || p.y !== St.y)) mark(p.x, p.y);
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
    if (!tile) return;
    const it = findPlacedItemAt(tile.x, tile.y);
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
