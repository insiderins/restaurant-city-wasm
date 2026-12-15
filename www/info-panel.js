/* info-panel.js — Authentic SWF Canvas Restaurant Info & Expansion modal.
 * Renders via window.RC_SWF (GenericPopup / ButtonOk / game_asset). Zero HTML/CSS UI.
 */
(() => {
  'use strict';

  const cv = document.createElement('canvas');
  cv.id = 'rc-info-canvas';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:66;display:none;cursor:pointer';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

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
        cashIcon: pick(['CashIcon', 'CoinRewardIcon'], 1.1),
        gpIcon: pick(['GourmetPointAsset', 'RatingsStar'], 1.1),
        lvlIcon: pick(['LevelIcon', 'ChefHatIcon'], 1.1),
        popIcon: pick(['PopularityIcon', 'RatingsStar'], 1.1),
        itemBtn: pick('BaseButton', 1.0),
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

    const scale = Math.min(1.06, Math.max(0.68, Math.min((W - 28) / 560, (H - 36) / 480)));
    const pw = 560 * scale, ph = 460 * scale;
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

    const sim = window.RC_SIM?.sim;
    const st = sim?.state || window.RC_SIM?.snapshot?.() || {};
    const restName = (window.RC_WARDROBE?.getNames?.()?.restName) || st.name || 'My Restaurant';
    const chefName = (window.RC_WARDROBE?.getNames?.()?.chefName) || st.staff?.[0]?.name || 'Chef';
    const level = Math.max(1, Number(st.level) || 1);
    const coins = Math.floor(Number(st.coins) || 0);
    const gp = typeof sim?.getGourmetPoints === 'function' ? Math.floor(sim.getGourmetPoints()) : Math.floor(Number(st.points) || 0);
    const pop = Math.max(0, Math.min(50, Number(st.popularity) || 20)).toFixed(1);
    const served = Number(st.served) || 0;
    const staffCount = (st.staff || []).length;
    const menuCount = (st.menu || []).length;
    const seatsCount = (st.items || []).filter((i) => /^chair/i.test(i.name || '')).length;
    const stovesCount = (st.items || []).filter((i) => /stove|oven|grill/i.test(i.name || '')).length;
    const rw = Number(st.width) || 10, rh = Number(st.height) || 10;

    if (sp.lvlIcon) S.drawFit(g, sp.lvlIcon, px(54), py(44), 32 * scale, 32 * scale);
    S.text(g, restName, px(80), py(44), {
      size: Math.round(21 * scale), align: 'left', color: '#ffffff', stroke: '#3c260c', strokeWidth: Math.max(3, 3.6 * scale),
    });

    if (sp.closeBtn) S.drawFit(g, sp.closeBtn, px(522), py(40), 34 * scale, 34 * scale);
    hits.push({ x: px(502), y: py(20), w: 40 * scale, h: 40 * scale, fn: close });

    // Stats grid (2 columns x 4 rows)
    const rows = [
      ['Head Chef', chefName, 'Level', String(level)],
      ['Coins', coins.toLocaleString(), 'Gourmet Points', gp.toLocaleString()],
      ['Popularity', `${pop} / 50`, 'Dishes Served', served.toLocaleString()],
      ['Staff / Menu', `${staffCount} staff · ${menuCount} dishes`, 'Seats / Stoves', `${seatsCount} seats · ${stovesCount} stoves`],
    ];
    rows.forEach((r, idx) => {
      const ry = py(104 + idx * 54);
      [0, 1].forEach((col) => {
        const cx = px(col === 0 ? 44 : 292);
        const cw = 224 * scale, ch = 44 * scale;
        g.save();
        g.fillStyle = '#ffffff';
        g.strokeStyle = '#c8bea8';
        g.lineWidth = 1.5;
        g.beginPath();
        g.roundRect(cx, ry, cw, ch, 10 * scale);
        g.fill();
        g.stroke();
        g.restore();
        S.text(g, r[col * 2], cx + 12 * scale, ry + 14 * scale, {
          size: Math.round(11 * scale), align: 'left', color: '#7a6950', stroke: null,
        });
        S.text(g, r[col * 2 + 1], cx + 12 * scale, ry + 31 * scale, {
          size: Math.round(14 * scale), align: 'left', color: '#2b241b', stroke: null,
        });
      });
    });

    // Restaurant Size & Expansion card
    const expY = py(328);
    g.save();
    g.fillStyle = '#fff9e8';
    g.strokeStyle = '#d6b656';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(px(44), expY, 472 * scale, 64 * scale, 12 * scale);
    g.fill();
    g.stroke();
    g.restore();

    S.text(g, `Restaurant Size: ${rw} x ${rh}`, px(60), expY + 22 * scale, {
      size: Math.round(15 * scale), align: 'left', color: '#3c260c', stroke: null,
    });

    const nextExp = typeof sim?.nextExpansion === 'function' ? sim.nextExpansion() : null;
    if (nextExp) {
      const canLvl = level >= nextExp.level;
      const canCoins = coins >= nextExp.cost;
      S.text(g, `Next: ${nextExp.w}x${nextExp.h} (Req Lv ${nextExp.level} · ${nextExp.cost} coins)`, px(60), expY + 44 * scale, {
        size: Math.round(12 * scale), align: 'left', color: canLvl ? '#5c4b32' : '#b23b3b', stroke: null,
      });
      const btnX = px(374), btnY = expY + 14 * scale, btnW = 128 * scale, btnH = 36 * scale;
      g.save();
      g.fillStyle = canLvl && canCoins ? '#6bc235' : '#a9a9a9';
      g.strokeStyle = '#2d4d16';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(btnX, btnY, btnW, btnH, 9 * scale);
      g.fill();
      g.stroke();
      g.restore();
      S.text(g, `Expand (${nextExp.cost})`, btnX + btnW / 2, btnY + btnH / 2 + 1 * scale, {
        size: Math.round(13 * scale), color: '#ffffff', stroke: '#233b11', strokeWidth: 2.5,
      });
      hits.push({
        x: btnX, y: btnY, w: btnW, h: btnH,
        fn: () => {
          const res = sim?.expandRestaurant?.();
          if (res?.ok) {
            try { window.RC_ROOM?.rebuild?.(); } catch {}
            try { window.RC_SIM?.save?.(); } catch {}
            toast = `Expanded to ${res.width}x${res.height}!`;
            toastUntil = performance.now() + 2500;
          } else if (res?.reason === 'level_too_low') {
            toast = `Need Level ${res.needLevel} to expand!`;
            toastUntil = performance.now() + 2500;
          } else {
            toast = `Need ${nextExp.cost} coins to expand!`;
            toastUntil = performance.now() + 2500;
          }
        },
      });
    } else {
      S.text(g, 'Maximum restaurant size reached!', px(60), expY + 44 * scale, {
        size: Math.round(12 * scale), align: 'left', color: '#2b7a2b', stroke: null,
      });
    }

    if (toast && performance.now() < toastUntil) {
      S.text(g, toast, px(280), py(410), {
        size: Math.round(13 * scale), color: '#ffd633', stroke: '#2b1e08', strokeWidth: 3,
      });
    }

    if (sp.okBtn) S.drawFit(g, sp.okBtn, px(280), py(430), 104 * scale, 40 * scale);
    hits.push({ x: px(228), y: py(410), w: 104 * scale, h: 40 * scale, fn: close });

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
    window.RC_SWF?.closeOtherModals?.('RC_INFO');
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

  window.RC_INFO = { open, close, toggle: () => (openFlag ? close() : open()), isOpen: () => openFlag };
})();
