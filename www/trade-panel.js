/* trade-panel.js — Authentic SWF Canvas Ingredient Trade (Ingredients -> GP) modal.
 * Renders via window.RC_SWF (GenericPopup / BaseButton / ingredient_asset). Zero HTML/CSS UI.
 */
(() => {
  'use strict';

  const cv = document.createElement('canvas');
  cv.id = 'rc-trade-canvas';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:66;display:none;cursor:pointer';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let openFlag = false;
    setTimeout(() => window.RC_SWF?.syncTutVisibility?.(), 0);
  let rafId = 0;
  let sp = null;
  let loading = false;
  let hits = [];
  let page = 0;
  let toast = '';
  let toastUntil = 0;

  function gpPer(name) {
    const p = window.RC_ING_SHOP?.unitPriceOf?.(name) ?? 20;
    return Math.max(1, Math.round(p / 10));
  }

  function stock() {
    const ing = window.RC_SIM?.sim?.state?.ingredients || {};
    return Object.keys(ing)
      .filter((k) => Number(ing[k]) > 0)
      .sort()
      .map((name) => ({ name, qty: Number(ing[name]), gp: gpPer(name) }));
  }

  function totalGp() {
    return stock().reduce((s, r) => s + r.qty * r.gp, 0);
  }

  async function ensureAssets() {
    if (sp || loading) return;
    loading = true;
    try {
      const S = window.RC_SWF;
      if (!S) return;
      await S.ensureLibs(['game_asset', 'ingredient_asset']);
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
        gpIcon: pick(['GourmetPointAsset', 'RatingsStar'], 1.0),
        arrowL: pick('Arrow', 1.0),
        arrowR: pick('ArrowRight', 1.0),
        ings: {},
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

    const scale = Math.min(1.06, Math.max(0.68, Math.min((W - 28) / 560, (H - 36) / 460)));
    const pw = 560 * scale, ph = 450 * scale;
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

    if (sp.gpIcon) S.drawFit(g, sp.gpIcon, px(54), py(44), 30 * scale, 30 * scale);
    S.text(g, 'Trade Ingredients -> GP', px(80), py(44), {
      size: Math.round(20 * scale), align: 'left', color: '#ffffff', stroke: '#3c260c', strokeWidth: Math.max(3, 3.6 * scale),
    });

    if (sp.closeBtn) S.drawFit(g, sp.closeBtn, px(522), py(40), 34 * scale, 34 * scale);
    hits.push({ x: px(502), y: py(20), w: 40 * scale, h: 40 * scale, fn: close });

    const sim = window.RC_SIM?.sim;
    const curGp = typeof sim?.getGourmetPoints === 'function' ? Math.floor(sim.getGourmetPoints()) : 0;
    const list = stock();
    const perPage = 4;
    const pages = Math.max(1, Math.ceil(list.length / perPage));
    if (page >= pages) page = pages - 1;

    S.text(g, `Current GP: ${curGp} · Total Stock Value: +${totalGp()} GP`, px(280), py(86), {
      size: Math.round(13.5 * scale), color: '#3c260c', stroke: null,
    });

    const slice = list.slice(page * perPage, page * perPage + perPage);
    if (!slice.length) {
      S.text(g, 'No ingredients in stock to trade.', px(280), py(210), {
        size: Math.round(15 * scale), color: '#6c5a3e', stroke: null,
      });
    } else {
      slice.forEach((row, idx) => {
        const ry = py(106 + idx * 62);
        const rx = px(44), rw = 472 * scale, rh = 52 * scale;
        g.save();
        g.fillStyle = '#ffffff';
        g.strokeStyle = '#c8bea8';
        g.lineWidth = 1.5;
        g.beginPath();
        g.roundRect(rx, ry, rw, rh, 10 * scale);
        g.fill();
        g.stroke();
        g.restore();

        if (!sp.ings[row.name]) {
          sp.ings[row.name] = S.sprite(`ingredient_asset:${row.name}`, 0, 0.85, 128) || S.sprite(row.name, 0, 0.85, 128);
        }
        if (sp.ings[row.name]) S.drawFit(g, sp.ings[row.name], rx + 28 * scale, ry + 26 * scale, 36 * scale, 36 * scale);

        S.text(g, `${row.name} (x${row.qty})`, rx + 54 * scale, ry + 20 * scale, {
          size: Math.round(14 * scale), align: 'left', color: '#2b241b', stroke: null,
        });
        S.text(g, `+${row.gp} GP each`, rx + 54 * scale, ry + 38 * scale, {
          size: Math.round(11.5 * scale), align: 'left', color: '#b26b00', stroke: null,
        });

        const btnX = rx + 356 * scale, btnY = ry + 10 * scale, btnW = 104 * scale, btnH = 32 * scale;
        g.save();
        g.fillStyle = '#6bc235';
        g.strokeStyle = '#2d4d16';
        g.lineWidth = 1.8;
        g.beginPath();
        g.roundRect(btnX, btnY, btnW, btnH, 8 * scale);
        g.fill();
        g.stroke();
        g.restore();
        S.text(g, `Trade 1 (+${row.gp})`, btnX + btnW / 2, btnY + btnH / 2 + 1 * scale, {
          size: Math.round(11.5 * scale), color: '#ffffff', stroke: '#233b11', strokeWidth: 2,
        });
        hits.push({
          x: btnX, y: btnY, w: btnW, h: btnH,
          fn: () => {
            const got = sim?.sellIngredientToGp?.(row.name, 1, row.gp);
            if (got > 0) {
              try { window.RC_SIM?.save?.(); } catch {}
              toast = `Traded 1 ${row.name} for +${Math.round(got)} GP!`;
              toastUntil = performance.now() + 2200;
            }
          },
        });
      });
    }

    if (pages > 1) {
      if (sp.arrowL) S.drawFit(g, sp.arrowL, px(120), py(372), 28 * scale, 28 * scale);
      hits.push({ x: px(102), y: py(354), w: 36 * scale, h: 36 * scale, fn: () => { page = Math.max(0, page - 1); } });
      S.text(g, `${page + 1} / ${pages}`, px(170), py(372), { size: Math.round(13 * scale), color: '#3c260c', stroke: null });
      if (sp.arrowR) S.drawFit(g, sp.arrowR, px(220), py(372), 28 * scale, 28 * scale);
      hits.push({ x: px(202), y: py(354), w: 36 * scale, h: 36 * scale, fn: () => { page = Math.min(pages - 1, page + 1); } });
    }

    if (toast && performance.now() < toastUntil) {
      S.text(g, toast, px(280), py(392), {
        size: Math.round(13 * scale), color: '#ffd633', stroke: '#2b1e08', strokeWidth: 3,
      });
    }

    if (sp.okBtn) S.drawFit(g, sp.okBtn, px(280), py(418), 104 * scale, 36 * scale);
    hits.push({ x: px(228), y: py(400), w: 104 * scale, h: 36 * scale, fn: close });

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
    window.RC_SWF?.closeOtherModals?.('RC_TRADE');
    openFlag = true;
    cv.style.display = 'block';
    document.dispatchEvent(new CustomEvent('rc-trade-panel-state', { detail: { open: true } }));
    await ensureAssets();
    if (openFlag && !rafId) rafId = requestAnimationFrame(render);
  }

  function close() {
    openFlag = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    cv.style.display = 'none';
    document.dispatchEvent(new CustomEvent('rc-trade-panel-state', { detail: { open: false } }));
  }

  window.RC_TRADE = {
    open, close, toggle: () => (openFlag ? close() : open()), isOpen: () => openFlag,
    gpPer, totalGp, stock,
  };
})();
