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

  let loadTries = 0;
  async function loadSprites() {
    if (spritesReady) return;
    if (!window.RC_SWF) {
      if (loadTries++ < 60) setTimeout(loadSprites, 250);
      return;
    }
    try {
      await window.RC_SWF.ensureLibs(['indoor_asset', 'outdoor_asset', 'game_asset']);
      const S = window.RC_SWF;
      sprites = {
        garden: S.sprite('GardenPlot', 3, 1.0) || S.sprite('GardenPlot', 2, 1.0),
        tree1: S.sprite('PineTree', 0, 1.1),
        bush: S.sprite('BloomingBush', 0, 1.0),
        greenBush: S.sprite('GreenBush', 0, 1.0),
        billboard: S.sprite('BecomeFanBillboard', 0, 1.0),
      };
      spritesReady = true;
    } catch (e) {
      if (loadTries++ < 60) setTimeout(loadSprites, 500);
    }
  }

  function isoPoly(ctx, pts, fill, stroke, lw = 1.5) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }

  function drawCartoonTree(ctx, x, y, s) {
    ctx.save();
    // Ground shadow
    ctx.fillStyle = 'rgba(60, 110, 30, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + 6 * s, 34 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Trunk
    ctx.fillStyle = '#8b5a2b';
    ctx.strokeStyle = '#5c3a18';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.roundRect(x - 10 * s, y - 34 * s, 20 * s, 40 * s, 5 * s);
    ctx.fill();
    ctx.stroke();
    // Lush rounded foliage (separate puffs so there are zero chord lines)
    const puffs = [[-20, -48, 26], [20, -48, 26], [0, -74, 30]];
    ctx.strokeStyle = '#3d7018';
    ctx.lineWidth = 4.5 * s;
    for (const [dx, dy, r] of puffs) {
      ctx.beginPath();
      ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#5ca328';
    for (const [dx, dy, r] of puffs) {
      ctx.beginPath();
      ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#6db834';
    for (const [dx, dy, r] of [[-12, -56, 20], [12, -56, 18], [0, -78, 22]]) {
      ctx.beginPath();
      ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGardenBed(ctx, toScreen, vs) {
    // Neat white-fenced isometric garden bed on top-right lawn (matching 1000438821.jpg)
    const ox = 250, oy = -70;
    const u = [110, 55];   // right-down isometric axis
    const v = [100, -50];  // right-up isometric axis
    const pt = (a, b) => toScreen(ox + a * u[0] + b * v[0], oy + a * u[1] + b * v[1]);

    // Soil bed polygon
    const soil = [pt(0, 0), pt(2.2, 0), pt(2.2, 2.2), pt(0, 2.2)];
    isoPoly(ctx, soil, '#b6895a', '#8c6239', 2.5 * vs);

    // Subtle dirt plot rows inside
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const [px, py] = pt(0.35 + r * 0.9, 0.35 + c * 0.65);
        if (sprites.garden && window.RC_SWF) {
          window.RC_SWF.drawFit(ctx, sprites.garden, px, py, 86 * vs, 44 * vs);
        }
      }
    }

    // White picket fence posts around the garden perimeter
    const posts = [
      pt(0, 0), pt(0.55, 0), pt(1.1, 0), pt(1.65, 0), pt(2.2, 0),
      pt(2.2, 0.55), pt(2.2, 1.1), pt(2.2, 1.65), pt(2.2, 2.2),
      pt(1.65, 2.2), pt(1.1, 2.2), pt(0.55, 2.2), pt(0, 2.2),
      pt(0, 1.65), pt(0, 1.1), pt(0, 0.55),
    ];
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, 4 * vs);
    ctx.beginPath();
    posts.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x, y - 10 * vs);
      else ctx.lineTo(x, y - 10 * vs);
    });
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#b9b4a8';
    ctx.lineWidth = 1.2 * vs;
    for (const [x, y] of posts) {
      ctx.beginPath();
      ctx.roundRect(x - 4 * vs, y - 18 * vs, 8 * vs, 18 * vs, 2 * vs);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWorld() {
    requestAnimationFrame(drawWorld);
    if (window.RC_STREET_VIEW?.isOpen?.()) {
      cv.style.display = 'none';
      return;
    }
    cv.style.display = 'block';

    const curDpr = Math.min(2, window.devicePixelRatio || 1);
    if (W !== window.innerWidth || H !== window.innerHeight || DPR !== curDpr) resize();
    g.setTransform(DPR, 0, 0, DPR, 0, 0);

    // Bright original RC grass lawn
    g.fillStyle = '#8ad146';
    g.fillRect(0, 0, W, H);
    if (window.RC_MODE === 'outdoor') return;

    // RCView.view.* is in device pixels (matching WebGL canvas #c), whereas this
    // 2D context is scaled to CSS pixels via setTransform(DPR,...). Divide by devScale
    // so outdoor elements stay 1:1 locked to the room at every DPR, zoom, pan, and resize.
    const rcView = window.RCView;
    let vx, vy, vs;
    if (rcView && rcView.view) {
      const sz = rcView.size?.();
      const devScaleX = (sz && sz.w > 0 ? sz.w / Math.max(1, W) : DPR) || 1;
      const devScaleY = (sz && sz.h > 0 ? sz.h / Math.max(1, H) : devScaleX) || devScaleX;
      vx = rcView.view.x / devScaleX;
      vy = rcView.view.y / devScaleY;
      vs = rcView.view.s / devScaleX;
    } else {
      vx = W * 0.5;
      vy = H * 0.18;
      vs = 1;
    }
    const toScreen = (wx, wy) => [vx + wx * vs, vy + wy * vs];

    // Isometric road along top-left (slope -0.5, extended edge-to-edge for 0.6x-1.6x zoom)
    const roadPts = [
      toScreen(-2400, 950),
      toScreen(1600, -1050),
      toScreen(1600, -940),
      toScreen(-2400, 1060),
    ];
    isoPoly(g, roadPts, '#95989e');

    // Road center lane dashes (midpoint y = -0.5*x - 195)
    const [r1x, r1y] = toScreen(-2400, 1005);
    const [r2x, r2y] = toScreen(1600, -995);
    g.save();
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = Math.max(2, 4 * vs);
    g.setLineDash([22 * vs, 20 * vs]);
    g.beginPath();
    g.moveTo(r1x, r1y);
    g.lineTo(r2x, r2y);
    g.stroke();
    g.restore();

    // Pink brick-tiled isometric sidewalk strip (outer y=-0.5x-140, inner y=-0.5x-60)
    const swPts = [
      toScreen(-2400, 1060),
      toScreen(1600, -940),
      toScreen(1600, -860),
      toScreen(-2400, 1140),
    ];
    isoPoly(g, swPts, '#dba9ac', '#b98387', 1.8 * vs);

    // Sidewalk tile seams strictly within the sidewalk strip
    g.save();
    g.strokeStyle = 'rgba(165, 110, 115, 0.35)';
    g.lineWidth = 1.2 * vs;
    for (let i = -48; i <= 31; i++) {
      const [ax, ay] = toScreen(i * 48, -i * 24 - 140);
      const [bx, by] = toScreen(i * 48 + 80, -i * 24 - 100);
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.stroke();
    }
    g.restore();

    // Top-right white-fenced garden bed
    drawGardenBed(g, toScreen, vs);

    if (spritesReady && window.RC_SWF) {
      const S = window.RC_SWF;
      // Billboard cleanly placed on the far-left sidewalk with -0.5 isometric skew
      // (generous clearance from left restaurant wall at x = -360 across 0.6x-1.6x zoom)
      if (sprites.billboard) {
        const [bx, by] = toScreen(-570, 188);
        g.save();
        g.translate(bx, by);
        g.transform(1, -0.5, 0, 1, 0, 0);
        S.draw(g, sprites.billboard, 0, 0, vs * 0.72, vs * 0.78);
        g.restore();
      }
    }

    // Lush rounded cartoon trees framing bottom-left & bottom-right lawn
    const [t1x, t1y] = toScreen(-470, 430);
    drawCartoonTree(g, t1x, t1y, vs * 1.15);
    const [t2x, t2y] = toScreen(500, 330);
    drawCartoonTree(g, t2x, t2y, vs * 1.25);
    const [t3x, t3y] = toScreen(430, 445);
    drawCartoonTree(g, t3x, t3y, vs * 0.9);
  }

  setTimeout(loadSprites, 300);
  requestAnimationFrame(drawWorld);
})();
