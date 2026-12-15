/* foodking-panel.js — Authentic SWF Canvas Food King 20-slot Challenge modal.
 * Renders via window.RC_SWF (GenericPopup / BaseButton / game_asset). Zero HTML/CSS UI.
 */
(() => {
  'use strict';

  const SLOTS = 20;
  const DEFAULT_BOARD = [
    ['Tomato', 1, 2], ['Salad', 1, 2], ['Egg', 1, 2], ['Cheese', 1, 3], ['Bread', 1, 3],
    ['Apple', 1, 3], ['Carrot', 1, 3], ['Butter', 1, 4], ['Onion', 1, 4], ['Potato', 1, 4],
    ['Pasta', 2, 5], ['Rice', 2, 5], ['Chicken', 2, 6], ['Pork', 2, 6], ['Beef', 3, 8],
    ['Salmon', 3, 9], ['Strawberry', 3, 9], ['Chocolate', 4, 12], ['Truffle', 5, 16], ['Lobster', 5, 20],
  ];

  const cv = document.createElement('canvas');
  cv.id = 'rc-foodking-canvas';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:66;display:none;cursor:pointer';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let openFlag = false;
    setTimeout(() => window.RC_SWF?.syncTutVisibility?.(), 0);
  let rafId = 0;
  let sp = null;
  let loading = false;
  let hits = [];
  let selectedSlot = 0;
  let toast = '';
  let toastUntil = 0;

  function cells() {
    const sim = window.RC_SIM?.sim;
    const ing = sim?.state?.ingredients || {};
    return DEFAULT_BOARD.map((b, idx) => {
      const name = b[0];
      const need = b[1];
      const gp = b[2];
      const have = Number(ing[name]) || 0;
      return { idx, name, need, gp, have, ready: have >= need };
    });
  }

  function score() {
    const list = cells();
    const filled = list.filter((c) => c.ready).length;
    const totalGp = list.reduce((acc, c) => acc + (c.ready ? c.gp : 0), 0);
    return { filled, slots: SLOTS, totalGp };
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
        itemBtn: pick('BaseButton', 1.0),
        gpIcon: pick(['GourmetPointAsset', 'RatingsStar'], 1.0),
        ings: {},
      };
      for (const b of DEFAULT_BOARD) {
        sp.ings[b[0]] = S.sprite(`ingredient_asset:${b[0]}`, 0, 0.85, 128) || S.sprite(b[0], 0, 0.85, 128);
      }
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

    const scale = Math.min(1.06, Math.max(0.68, Math.min((W - 28) / 620, (H - 36) / 500)));
    const pw = 620 * scale, ph = 490 * scale;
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
    S.text(g, 'Food King Challenge', px(80), py(44), {
      size: Math.round(21 * scale), align: 'left', color: '#ffffff', stroke: '#3c260c', strokeWidth: Math.max(3, 3.6 * scale),
    });

    if (sp.closeBtn) S.drawFit(g, sp.closeBtn, px(582), py(40), 34 * scale, 34 * scale);
    hits.push({ x: px(562), y: py(20), w: 40 * scale, h: 40 * scale, fn: close });

    const list = cells();
    const sc = score();
    S.text(g, `Board: ${sc.filled} / ${SLOTS} ready · Bonus: +${sc.totalGp} GP`, px(310), py(86), {
      size: Math.round(14 * scale), color: '#3c260c', stroke: null,
    });

    // 5 x 4 grid
    const cols = 5, cellW = 104 * scale, cellH = 74 * scale, gapX = 10 * scale, gapY = 8 * scale;
    const startX = px(32), startY = py(104);
    list.forEach((c, idx) => {
      const col = idx % cols, row = Math.floor(idx / cols);
      const cx = startX + col * (cellW + gapX);
      const cy = startY + row * (cellH + gapY);
      const isSel = idx === selectedSlot;

      g.save();
      g.fillStyle = c.ready ? '#e9f9df' : '#ffffff';
      g.strokeStyle = isSel ? '#f8a800' : (c.ready ? '#56a832' : '#c0b69e');
      g.lineWidth = isSel ? 2.5 : 1.5;
      g.beginPath();
      g.roundRect(cx, cy, cellW, cellH, 10 * scale);
      g.fill();
      g.stroke();
      g.restore();

      const ico = sp.ings[c.name];
      if (ico) S.drawFit(g, ico, cx + 26 * scale, cy + 32 * scale, 36 * scale, 36 * scale);
      S.text(g, c.name, cx + 48 * scale, cy + 20 * scale, {
        size: Math.round(11 * scale), align: 'left', color: '#2b241b', stroke: null,
      });
      S.text(g, `${c.have}/${c.need}`, cx + 48 * scale, cy + 38 * scale, {
        size: Math.round(12 * scale), align: 'left', color: c.ready ? '#2b7a2b' : '#7a6950', stroke: null,
      });
      S.text(g, `+${c.gp} GP`, cx + cellW / 2, cy + 60 * scale, {
        size: Math.round(10.5 * scale), color: '#b26b00', stroke: null,
      });

      hits.push({
        x: cx, y: cy, w: cellW, h: cellH,
        fn: () => { selectedSlot = idx; },
      });
    });

    // Trade Selected / Close buttons
    const cur = list[selectedSlot];
    const btnX = px(150), btnY = py(436), btnW = 190 * scale, btnH = 36 * scale;
    g.save();
    g.fillStyle = cur?.ready ? '#6bc235' : '#a9a9a9';
    g.strokeStyle = '#2d4d16';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(btnX, btnY, btnW, btnH, 9 * scale);
    g.fill();
    g.stroke();
    g.restore();
    S.text(g, cur ? `Deliver ${cur.name} (+${cur.gp} GP)` : 'Select Slot', btnX + btnW / 2, btnY + btnH / 2 + 1 * scale, {
      size: Math.round(12 * scale), color: '#ffffff', stroke: '#233b11', strokeWidth: 2.2,
    });
    hits.push({
      x: btnX, y: btnY, w: btnW, h: btnH,
      fn: () => {
        if (!cur) return;
        const sim = window.RC_SIM?.sim;
        const gp = sim?.sellIngredientToGp?.(cur.name, cur.need, cur.gp / cur.need);
        if (gp > 0) {
          try { window.RC_SIM?.save?.(); } catch {}
          toast = `Delivered ${cur.name} for +${Math.round(gp)} GP!`;
          toastUntil = performance.now() + 2500;
        } else {
          toast = `Need ${cur.need}x ${cur.name}!`;
          toastUntil = performance.now() + 2200;
        }
      },
    });

    if (sp.okBtn) S.drawFit(g, sp.okBtn, px(420), py(454), 100 * scale, 36 * scale);
    hits.push({ x: px(370), y: py(436), w: 100 * scale, h: 36 * scale, fn: close });

    if (toast && performance.now() < toastUntil) {
      S.text(g, toast, px(310), py(424), {
        size: Math.round(13 * scale), color: '#ffd633', stroke: '#2b1e08', strokeWidth: 3,
      });
    }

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
    window.RC_SWF?.closeOtherModals?.('RC_FOODKING');
    openFlag = true;
    cv.style.display = 'block';
    document.dispatchEvent(new CustomEvent('rc-foodking-panel-state', { detail: { open: true } }));
    await ensureAssets();
    if (openFlag && !rafId) rafId = requestAnimationFrame(render);
  }

  function close() {
    openFlag = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    cv.style.display = 'none';
    document.dispatchEvent(new CustomEvent('rc-foodking-panel-state', { detail: { open: false } }));
  }

  window.RC_FOODKING = {
    open, close, toggle: () => (openFlag ? close() : open()), isOpen: () => openFlag,
    slots: SLOTS, score, cells, pick: (i) => { selectedSlot = Number(i) || 0; },
  };
})();
