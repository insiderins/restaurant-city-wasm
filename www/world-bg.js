/* world-bg.js — Outdoor isometric world around the restaurant using built-in
 * SWF/WASM sprites (indoor_asset, outdoor_asset, game_asset), synced to RCView.
 */
(function () {
  'use strict';

  const cv = document.createElement('canvas');
  cv.id = 'rc-world-bg';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;display:block;';
  document.documentElement.style.background = 'transparent';
  document.body.style.background = 'transparent';
  document.body.prepend(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let spritesReady = false;
  let sprites = {};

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

  async function loadSprites() {
    if (!window.RC_SWF) return;
    try {
      await window.RC_SWF.ensureLibs(['indoor_asset', 'outdoor_asset', 'game_asset']);
      const S = window.RC_SWF;
      sprites = {
        garden: S.sprite('GardenPlot', 3, 1.1) || S.sprite('GardenPlot', 2, 1.1) || S.sprite('HerbGarden', 0, 1.1),
        mailbox: S.sprite('LetterBox', 0, 1.0),
        tree1: S.sprite('PineTree', 0, 1.1),
        bush: S.sprite('BloomingBush', 0, 1.0),
        greenBush: S.sprite('GreenBush', 0, 1.0),
        billboard: S.sprite('BecomeFanBillboard', 0, 1.0),
      };
      spritesReady = true;
    } catch (e) {}
  }

  function isoPoly(ctx, pts, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
  }

  function drawWorld() {
    requestAnimationFrame(drawWorld);
    if (window.RC_STREET_VIEW?.isOpen?.()) {
      cv.style.display = 'none';
      return;
    }
    cv.style.display = 'block';

    // Base grass lawn
    g.fillStyle = '#82c846';
    g.fillRect(0, 0, W, H);

    const view = window.RCView?.view || { x: W * 0.5, y: H * 0.18, s: 1 };
    const vx = view.x, vy = view.y, vs = view.s;
    const toScreen = (wx, wy) => [vx + wx * vs, vy + wy * vs];

    // Isometric road along top-left
    const roadPts = [
      toScreen(-950, 260),
      toScreen(120, -275),
      toScreen(220, -225),
      toScreen(-850, 310),
    ];
    isoPoly(g, roadPts, '#8e9299');

    const [r1x, r1y] = toScreen(-880, 275);
    const [r2x, r2y] = toScreen(160, -245);
    g.save();
    g.strokeStyle = 'rgba(255,255,255,0.48)';
    g.lineWidth = Math.max(2, 4 * vs);
    g.setLineDash([18 * vs, 18 * vs]);
    g.beginPath();
    g.moveTo(r1x, r1y);
    g.lineTo(r2x, r2y);
    g.stroke();
    g.restore();

    // Pink sidewalk strip
    const swPts = [
      toScreen(-850, 310),
      toScreen(220, -225),
      toScreen(290, -190),
      toScreen(-780, 345),
    ];
    isoPoly(g, swPts, '#d8a6a8', '#b88284');

    if (!spritesReady || !window.RC_SWF) return;
    const S = window.RC_SWF;

    // Garden plots on top-right lawn (clear of the restaurant walls)
    if (sprites.garden) {
      const [gx, gy] = toScreen(340, -10);
      S.draw(g, sprites.garden, gx, gy, vs * 0.85, vs * 0.85);
      const [gx2, gy2] = toScreen(440, 40);
      S.draw(g, sprites.garden, gx2, gy2, vs * 0.85, vs * 0.85);
    }

    // Billboard positioned cleanly on the left sidewalk, clear of the restaurant wall
    if (sprites.billboard) {
      const [bx, by] = toScreen(-490, 120);
      S.draw(g, sprites.billboard, bx, by, vs * 0.78, vs * 0.78);
    }

    // Trees & bushes framing the lawn
    if (sprites.tree1) {
      const [tx1, ty1] = toScreen(-460, 370);
      S.draw(g, sprites.tree1, tx1, ty1, vs * 0.95, vs * 0.95);
      const [tx2, ty2] = toScreen(450, 250);
      S.draw(g, sprites.tree1, tx2, ty2, vs * 1.0, vs * 1.0);
    }
    if (sprites.bush) {
      const [bx1, by1] = toScreen(-360, 415);
      S.draw(g, sprites.bush, bx1, by1, vs * 0.85, vs * 0.85);
    }
    if (sprites.greenBush) {
      const [bx2, by2] = toScreen(370, 330);
      S.draw(g, sprites.greenBush, bx2, by2, vs * 0.85, vs * 0.85);
    }
    if (sprites.mailbox) {
      const [mx, my] = toScreen(-345, 255);
      S.draw(g, sprites.mailbox, mx, my, vs * 0.78, vs * 0.78);
    }
  }

  setTimeout(loadSprites, 300);
  requestAnimationFrame(drawWorld);
})();
