/* place.js — mode penempatan furnitur dari tab "own" panel shop asli.
 *
 * Padanan alur asli `ItemChooserEvent`: `item_mousedown` → tarik ke ruangan →
 * letakkan. Di remake drag diganti dua langkah klik: pilih item gudang di tab
 * `own` (panel menutup, `rc-shop-place`), lalu satu klik di lantai menaruh item
 * lewat `sim.restoreItem(id,x,y)` yang sudah memvalidasi footprint + pintu.
 *
 * Proyeksi memakai `window.RC_ACTORS.screenOf/tileAt` (satu sumber matematika
 * isometrik, tidak disalin), dan `footprint` diimpor dari `sim.mjs` supaya area
 * yang digambar sama persis dengan area yang divalidasi simulasi.
 */
(() => {
  let footprintFn = null;
  import('./sim.mjs').then((m) => { footprintFn = m.footprint; }).catch(() => {});

  const St = {
    active: false, id: null, name: null, x: 0, y: 0, rot: 0, valid: false,
    placed: 0, rejects: 0, canceled: 0, started: 0, rotated: 0,
  };

  const cv = document.createElement('canvas');
  cv.id = 'rc-place';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;' +
    'pointer-events:none;z-index:6;display:none';
  document.body.append(cv);
  const g = cv.getContext('2d');
  let W = 1, H = 1, DPR = 1;
  function size() {
    DPR = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  addEventListener('resize', size); size();

  const sim = () => window.RC_SIM?.sim || null;
  const cellsOf = (x, y) => (footprintFn
    ? footprintFn({ x, y, name: St.name, rotation: St.rot })
    : [{ x, y }]);

  let raf = 0;
  function paint() {
    raf = 0;
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!St.active) return;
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
    g.fillStyle = St.valid ? 'rgba(96,208,128,.30)' : 'rgba(255,96,96,.32)';
    g.fill();
    g.strokeStyle = St.valid ? 'rgba(150,255,180,.95)' : 'rgba(255,140,140,.95)';
    g.lineWidth = 2; g.stroke();

    if (cells.length) {
      const p = A.screenOf(St.x, St.y);
      if (p) {
        g.font = '13px system-ui, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'top';
        g.fillStyle = St.valid ? '#c9ffd8' : '#ffd0d0';
        g.fillText(St.valid
          ? `${St.name} (rot ${St.rot + 1}/4) — klik untuk menaruh · R putar · Esc batal`
          : `${St.name} (rot ${St.rot + 1}/4) — tidak bisa di sini · R putar · Esc batal`,
        p.x, p.y + 26);
      }
    }
  }
  const queue = () => { if (!raf) raf = requestAnimationFrame(paint); };

  function mark(x, y) {
    const s = sim();
    St.x = x; St.y = y;
    St.valid = !!(s && Number.isFinite(x) && Number.isFinite(y)
      && s.validPosition(x, y, St.id, St.name, St.rot));
    queue();
  }

  function start(detail) {
    if (!detail || !Number.isFinite(detail.id)) return false;
    St.id = detail.id; St.name = detail.name || '';
    // rotasi awal mengikuti item di gudang (restoreItem memakai rotasi item)
    const inv = sim()?.state?.inventory?.find((i) => i.id === detail.id);
    St.rot = ((inv?.rotation || 0) % 4 + 4) % 4;
    St.active = true; St.started++;
    cv.style.display = 'block';
    const p = window.RC_ACTORS?.tileAt?.(innerWidth / 2, innerHeight / 2);
    if (p) mark(p.x, p.y);
    return true;
  }

  function cancel(reason) {
    if (!St.active) return false;
    St.active = false;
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
    if (inv) inv.rotation = St.rot;               // validPosition/restoreItem ikut
    if (!St.valid || !s.restoreItem(St.id, St.x, St.y)) {
      St.rejects++;
      window.RC_AUDIO?.play?.('SfxClick');
      return false;
    }
    St.placed++;
    const done = { id: St.id, name: St.name, x: St.x, y: St.y, rotation: St.rot };
    cancel('placed');
    window.RC_SIM?.save?.();
    window.RC_AUDIO?.play?.('SfxPlaceItem');
    document.dispatchEvent(new CustomEvent('rc-place-done', { detail: done }));
    return true;
  }

  function stats() {
    const s = sim();
    const st = s?.state;
    return {
      active: St.active, id: St.id, name: St.name, x: St.x, y: St.y, rot: St.rot,
      valid: St.valid, started: St.started, placed: St.placed, rotated: St.rotated,
      rejects: St.rejects, canceled: St.canceled,
      items: st ? st.items.length : 0,
      inventory: st ? st.inventory.length : 0,
    };
  }

  addEventListener('pointermove', (e) => {
    if (!St.active) return;
    const p = window.RC_ACTORS?.tileAt?.(e.clientX, e.clientY);
    if (p && (p.x !== St.x || p.y !== St.y)) mark(p.x, p.y);
  }, { passive: true });

  addEventListener('pointerdown', (e) => {
    if (!St.active) return;
    // jangan menaruh saat yang diklik chrome UI (tombol menu / HUD / panel shop)
    if (e.target?.closest?.('button, #rc-hud, #rc-menu-btn, #rc-shop-canvas')) return;
    e.preventDefault();
    e.stopPropagation();
    place();
  }, true);

  addEventListener('keydown', (e) => {
    if (!St.active) return;
    if (e.key === 'Escape') { e.preventDefault(); cancel('escape'); return; }
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      St.rot = (St.rot + 1) % 4;
      St.rotated++;
      mark(St.x, St.y);
    }
  });

  document.addEventListener('rc-shop-place', (e) => start(e.detail));

  window.RC_PLACE = { start, cancel, place, stats, state: St, el: cv };
  // getter hidup: probe headless selalu melihat state terbaru
  Object.defineProperty(window, '__placeStats', { get: stats, configurable: true });
})();
