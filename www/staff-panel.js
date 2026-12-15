/* staff-panel.js — Authentic SWF Canvas Staff Management & Hire modal.
 * Renders via window.RC_SWF (GenericPopup / BaseButton / game_asset). Zero HTML/CSS UI.
 */
(() => {
  'use strict';

  const cv = document.createElement('canvas');
  cv.id = 'rc-staff-canvas';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:66;display:none;cursor:pointer';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  const ROLES = [
    { key: 'cook', label: 'Chef' },
    { key: 'waiter', label: 'Waiter' },
    { key: 'cleaner', label: 'Janitor' },
    { key: 'rest', label: 'Rest' },
  ];
  const HIRE_NAMES = ['Budi', 'Sari', 'Dimas', 'Putri', 'Raka', 'Maya', 'Kenji', 'Chloe'];

  let openFlag = false;
    setTimeout(() => window.RC_SWF?.syncTutVisibility?.(), 0);
  let rafId = 0;
  let sp = null;
  let loading = false;
  let hits = [];
  let toast = '';
  let toastUntil = 0;

  async function ensureAssets() {
    if (sp || loading) return;
    loading = true;
    try {
      const S = window.RC_SWF;
      if (!S) return;
      await S.ensureLibs(['game_asset']);
      const pick = (names, sc = 1.0) => {
        for (const n of [].concat(names)) {
          const s = S.sprite(n, 0, sc, 256);
          if (s) return s;
        }
        return null;
      };
      sp = {
        popup: S.sprite('GenericPopup', 0, 1.0, 512),
        closeBtn: pick(['PopupCloseButton', 'ButtonClose', 'CloseButton'], 1.2),
        okBtn: pick(['ButtonOk', 'ButtonDone'], 1.15),
        hireIcon: pick(['SearchIcon', 'FriendIcon'], 1.1),
        roleIcons: {
          cook: pick(['ChefIcon', 'ChefHatIcon'], 1.0),
          waiter: pick(['WaiterIcon', 'ServeIcon'], 1.0),
          cleaner: pick(['CleanerIcon', 'JanitorIcon'], 1.0),
          rest: pick(['RestIcon', 'BedIcon'], 1.0),
        },
      };
    } finally {
      loading = false;
    }
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth, H = window.innerHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    return { W, H, dpr };
  }

  function render() {
    if (!openFlag) return;
    const S = window.RC_SWF;
    const { W, H, dpr } = resize();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    hits = [];

    g.fillStyle = 'rgba(0, 0, 0, 0.56)';
    g.fillRect(0, 0, W, H);

    if (!S || !sp) {
      rafId = requestAnimationFrame(render);
      return;
    }

    const scale = Math.min(1.06, Math.max(0.68, Math.min((W - 28) / 580, (H - 36) / 480)));
    const pw = 580 * scale, ph = 470 * scale;
    const bx = (W - pw) / 2, by = (H - ph) / 2;
    const px = (x) => bx + x * scale;
    const py = (y) => by + y * scale;

    // Clean Playfish modal card + warm header bar (avoiding GenericPopup's baked-in Layout 1/2 graphic)
    g.save();
    g.fillStyle = '#f8f7f2';
    g.strokeStyle = '#6c6c6c';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(bx, by, pw, ph, 16 * scale);
    g.fill();
    g.stroke();
    const hdrGrad = g.createLinearGradient(bx, by, bx, by + 68 * scale);
    hdrGrad.addColorStop(0, '#ffd43b');
    hdrGrad.addColorStop(1, '#f59f00');
    g.fillStyle = hdrGrad;
    g.beginPath();
    g.roundRect(bx + 3, by + 3, pw - 6, 66 * scale, [13 * scale, 13 * scale, 0, 0]);
    g.fill();
    g.restore();

    if (sp.hireIcon) S.drawFit(g, sp.hireIcon, px(54), py(44), 30 * scale, 30 * scale);
    S.text(g, 'Staff & Hiring', px(80), py(44), {
      size: Math.round(21 * scale), align: 'left', color: '#ffffff', stroke: '#3c260c', strokeWidth: Math.max(3, 3.6 * scale),
    });

    if (sp.closeBtn) S.drawFit(g, sp.closeBtn, px(542), py(40), 34 * scale, 34 * scale);
    hits.push({ x: px(522), y: py(20), w: 40 * scale, h: 40 * scale, fn: close });

    const sim = window.RC_SIM?.sim;
    const st = sim?.state || window.RC_SIM?.snapshot?.() || {};
    const staff = st.staff || [];
    const av = window.RC_AVATAR;

    // Staff list (up to 6 visible rows)
    const maxRows = Math.min(5, staff.length);
    for (let i = 0; i < maxRows; i++) {
      const emp = staff[i];
      const ry = py(92 + i * 56);
      const rx = px(40), rw = 500 * scale, rh = 48 * scale;
      g.save();
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#c8bea8';
      g.lineWidth = 1.5;
      g.beginPath();
      g.roundRect(rx, ry, rw, rh, 10 * scale);
      g.fill();
      g.stroke();
      g.restore();

      if (av?.sprite) {
        const fr = av.sprite(emp.role || 'cook', emp.id || i);
        if (fr) g.drawImage(fr, 22, 6, 84, 68, rx + 8 * scale, ry + 5 * scale, 38 * scale, 38 * scale);
      }

      const energy = Math.round(Math.max(0, Math.min(100, Number(emp.energy ?? emp.stamina ?? 100))));
      S.text(g, emp.name || `Staff ${i + 1}`, rx + 54 * scale, ry + 18 * scale, {
        size: Math.round(14 * scale), align: 'left', color: '#2b241b', stroke: null,
      });
      S.text(g, `Energy: ${energy}%`, rx + 54 * scale, ry + 35 * scale, {
        size: Math.round(11 * scale), align: 'left', color: energy < 25 ? '#c0392b' : '#6c5a3e', stroke: null,
      });

      // Role toggle pills
      ROLES.forEach((rl, rIdx) => {
        const bxRole = rx + (210 + rIdx * 68) * scale;
        const byRole = ry + 10 * scale;
        const bwRole = 62 * scale, bhRole = 28 * scale;
        const active = (emp.role || 'cook') === rl.key;
        g.save();
        g.fillStyle = active ? '#f8c300' : '#ece9df';
        g.strokeStyle = active ? '#8c5d00' : '#b8b09c';
        g.lineWidth = 1.5;
        g.beginPath();
        g.roundRect(bxRole, byRole, bwRole, bhRole, 7 * scale);
        g.fill();
        g.stroke();
        g.restore();
        S.text(g, rl.label, bxRole + bwRole / 2, byRole + bhRole / 2 + 1 * scale, {
          size: Math.round(11 * scale), color: active ? '#3c260c' : '#5c5244', stroke: null,
        });
        hits.push({
          x: bxRole, y: byRole, w: bwRole, h: bhRole,
          fn: () => {
            emp.role = rl.key;
            try { window.RC_SIM?.save?.(); } catch {}
            toast = `${emp.name || 'Staff'} set to ${rl.label}`;
            toastUntil = performance.now() + 2000;
          },
        });
      });

      hits.push({
        x: rx + 6 * scale, y: ry + 4 * scale, w: 196 * scale, h: 40 * scale,
        fn: () => { close(); window.RC_STAFF_DETAIL?.open?.(i); },
      });
    }

    // Hire button if below max staff (8)
    const hireY = py(380);
    const canHire = staff.length < 8 && (Number(st.coins) || 0) >= 200;
    const hireX = px(180), hireW = 220 * scale, hireH = 38 * scale;
    g.save();
    g.fillStyle = canHire ? '#6bc235' : '#a9a9a9';
    g.strokeStyle = '#2d4d16';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(hireX, hireY, hireW, hireH, 10 * scale);
    g.fill();
    g.stroke();
    g.restore();
    S.text(g, staff.length >= 8 ? 'Max Staff Reached (8/8)' : 'Hire New Staff (200 Coins)', hireX + hireW / 2, hireY + hireH / 2 + 1 * scale, {
      size: Math.round(13 * scale), color: '#ffffff', stroke: '#233b11', strokeWidth: 2.4,
    });
    if (staff.length < 8) {
      hits.push({
        x: hireX, y: hireY, w: hireW, h: hireH,
        fn: () => {
          if (!sim || (Number(st.coins) || 0) < 200) {
            toast = 'Need 200 coins to hire!';
            toastUntil = performance.now() + 2200;
            return;
          }
          st.coins -= 200;
          const nid = (st.nextId || 40) + 1;
          st.nextId = nid;
          const nm = HIRE_NAMES[staff.length % HIRE_NAMES.length];
          st.staff.push({ id: nid, name: nm, role: 'waiter', energy: 100, stamina: 100, x: 4, y: 4, path: [], job: null });
          try { window.RC_SIM?.save?.(); } catch {}
          toast = `Hired ${nm} as Waiter!`;
          toastUntil = performance.now() + 2400;
        },
      });
    }

    if (toast && performance.now() < toastUntil) {
      S.text(g, toast, px(290), py(426), {
        size: Math.round(13 * scale), color: '#ffd633', stroke: '#2b1e08', strokeWidth: 3,
      });
    }

    if (sp.okBtn) S.drawFit(g, sp.okBtn, px(290), py(446), 104 * scale, 38 * scale);
    hits.push({ x: px(238), y: py(427), w: 104 * scale, h: 38 * scale, fn: close });

    rafId = requestAnimationFrame(render);
  }

  cv.addEventListener('pointerdown', (e) => {
    if (!openFlag) return;
    const r = cv.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
        h.fn();
        return;
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openFlag) close();
  });

  async function open() {
    window.RC_SWF?.closeOtherModals?.('RC_STAFF_PANEL');
    openFlag = true;
    cv.style.display = 'block';
    await ensureAssets();
    if (openFlag && !rafId) rafId = requestAnimationFrame(render);
  }

  function close() {
    openFlag = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    cv.style.display = 'none';
  }

  window.RC_STAFF_PANEL = { open, close, toggle: () => (openFlag ? close() : open()), isOpen: () => openFlag };
})();
