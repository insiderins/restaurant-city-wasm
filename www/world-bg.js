/* world-bg.js — Outdoor isometric world around the restaurant using built-in
 * SWF/WASM sprites (game_asset, outdoor_asset, indoor_asset), synced 1:1 to RCView.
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

  function getRoomDims() {
    const st = window.RC_SIM?.sim?.state;
    const w = Math.max(6, Math.min(20, Math.round(Number(st?.width) || 8)));
    const h = Math.max(6, Math.min(20, Math.round(Number(st?.height) || 8)));
    return { w, h };
  }

  function getSaleSignAnchor() {
    // Placed on the front-left lawn near the bottom-left corner of the restaurant (not on the road)
    const { h } = getRoomDims();
    return { x: -h * 40 - 34, y: h * 20 + 62, scale: 0.90 };
  }

  function getGardenAnchor() {
    // Placed snug to the top-right wall of the restaurant regardless of room size
    const { w } = getRoomDims();
    return { ox: (w - 1) * 40 - 20, oy: (w - 1) * 20 - 155, u: [105, 52.5], v: [100, -50], size: 2.2 };
  }

  // World-space anchor coordinates (synced 1:1 with RCView / WebGL #c & original RC layout)
  const WORLD_ANCHORS = {
    vendor: { x: 168, y: -62, scale: 0.60 },
    billboard: { x: -392, y: 158, scale: 0.58 },
    saleSign: { x: -358, y: 238, scale: 1.15 },
    trashBin: { x: -308, y: 122, scale: 0.50 },
    fireHydrants: [
      { x: 248, y: -98, scale: 0.62 },
      { x: -508, y: 204, scale: 0.62 },
    ],
    garden: { ox: 260, oy: -15, u: [105, 52.5], v: [100, -50], size: 2.2 },
    grassTufts: [
      { x: -435, y: 318, scale: 0.42 },
      { x: -330, y: 345, scale: 0.38 },
      { x: -210, y: 360, scale: 0.36 },
      { x: 415, y: 268, scale: 0.40 },
      { x: 478, y: 356, scale: 0.44 },
      { x: 328, y: 348, scale: 0.36 },
      { x: 542, y: 192, scale: 0.40 },
    ],
    drains: [
      { x: -360, y: -2 },
      { x: 35, y: -114 },
      { x: -520, y: 164 },
      { x: 450, y: -321 },
    ],
    trees: [
      { id: 'tree_bl_pine', key: 'tree1', x: -575, y: 315, scale: 0.68 },
      { id: 'tree_bl_round', key: 'tree2', x: -485, y: 405, scale: 0.78 },
      { id: 'tree_br_round', key: 'tree2', x: 515, y: 310, scale: 0.86 },
      { id: 'tree_br_pine', key: 'tree1', x: 455, y: 430, scale: 0.72 },
    ],
  };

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

  function isUsableSprite(spr) {
    if (!spr || !spr.cv || !(spr.w > 0 && spr.h > 0)) return false;
    try {
      const ctx = spr.cv.getContext('2d');
      const data = ctx.getImageData(0, 0, spr.pw, spr.ph).data;
      let ink = 0, colored = 0;
      for (let i = 0; i < data.length; i += 16) {
        const a = data[i + 3];
        if (a > 16) {
          ink++;
          const r = data[i], gr = data[i + 1], b = data[i + 2];
          const isBlack = r < 20 && gr < 20 && b < 20;
          const isWhite = r > 235 && gr > 235 && b > 235;
          if (!isBlack && !isWhite) colored++;
        }
      }
      return ink > 16 && (colored / ink) > 0.15;
    } catch {
      return true;
    }
  }

  function safeSprite(S, key, frame = 0, scale = 1.0) {
    const spr = S.sprite(key, frame, scale);
    return isUsableSprite(spr) ? spr : null;
  }

  let loadTries = 0;
  async function loadSprites() {
    if (spritesReady) return;
    if (!window.RC_SWF) {
      if (loadTries++ < 60) setTimeout(loadSprites, 250);
      return;
    }
    try {
      await window.RC_SWF.ensureLibs(['indoor_asset', 'outdoor_asset', 'game_asset', 'ingredient_asset']);
      const S = window.RC_SWF;
      sprites = {
        tree1: safeSprite(S, 'Tree1', 0, 1.0) || safeSprite(S, 'PineTree', 0, 1.0),
        tree2: safeSprite(S, 'Tree2', 0, 1.0),
        grass: safeSprite(S, 'Grass', 0, 1.0),
        fireHydrant: safeSprite(S, 'FireHydrantRoom', 0, 1.0),
        ingredientsStand: safeSprite(S, 'IngredientsStand', 0, 1.0),
        ingredientSeller: safeSprite(S, 'IngredientSeller', 0, 1.0),
        ingredientCrate: safeSprite(S, 'game_asset:301', 0, 1.0),
        restaurantBillboard: safeSprite(S, 'RestaurantBillBoard', 0, 1.0),
        billboardGeneric: safeSprite(S, 'BillBoardGeneric01', 0, 1.0),
        becomeFanBillboard: safeSprite(S, 'BecomeFanBillboard', 0, 1.0),
        herbGardenBase: safeSprite(S, 'indoor_asset:1621', 0, 1.0),
        gardenHover: safeSprite(S, 'GardenPlot', 0, 1.0),
        gardenWeeds: safeSprite(S, 'GardenPlot', 1, 1.0) || safeSprite(S, 'GardenPlot', 3, 1.0),
        gardenDry: safeSprite(S, 'GardenPlot', 2, 1.0),
        gardenDirt: safeSprite(S, 'GardenPlot', 3, 1.0) || safeSprite(S, 'GardenPlot', 4, 1.0),
        gardenMoist: safeSprite(S, 'GardenPlot', 4, 1.0),
        gardenWet: safeSprite(S, 'GardenPlot', 5, 1.0),
        seed0: safeSprite(S, 'Seed', 0, 1.0),
        seed1: safeSprite(S, 'Seed', 1, 1.0),
        seed2: safeSprite(S, 'Seed', 2, 1.0),
        gardenTooltip: safeSprite(S, 'game_asset:1884', 0, 1.0),
        seedPopup: safeSprite(S, 'game_asset:2543', 0, 1.0),
        harvestPopup: safeSprite(S, 'game_asset:1972', 0, 1.0),
        cashIcon: safeSprite(S, 'CashIcon', 0, 1.0),
        trashBin: safeSprite(S, 'TrashBin', 0, 1.0),
        outsideAreaSign: safeSprite(S, 'OutsideAreaSign', 0, 1.0),
      };
      spritesReady = true;
    } catch (e) {
      if (loadTries++ < 60) setTimeout(loadSprites, 500);
    }
  }

  // Exact 1:1 projection matching app.js WebGL2 shader (u_view) in CSS pixels
  function getViewTransform() {
    const rcView = window.RCView;
    if (rcView && rcView.view) {
      const sz = rcView.size?.();
      const devScaleX = (sz && sz.w > 0 ? sz.w / Math.max(1, W) : DPR) || 1;
      const devScaleY = (sz && sz.h > 0 ? sz.h / Math.max(1, H) : devScaleX) || devScaleX;
      const vx = rcView.view.x / devScaleX;
      const vy = rcView.view.y / devScaleY;
      const vsX = rcView.view.s / devScaleX;
      const vsY = rcView.view.s / devScaleY;
      return {
        vx,
        vy,
        vs: vsX,
        vsX,
        vsY,
        toScreen: (wx, wy) => [vx + wx * vsX, vy + wy * vsY],
      };
    }
    const vx = W * 0.5;
    const vy = H * 0.18;
    const vs = 1;
    return {
      vx,
      vy,
      vs,
      vsX: vs,
      vsY: vs,
      toScreen: (wx, wy) => [vx + wx * vs, vy + wy * vs],
    };
  }

  function isoPoly(ctx, pts, fill, stroke, lw = 1.5) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }

  function pointInPoly(px, py, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1];
      const xj = pts[j][0], yj = pts[j][1];
      const intersect = ((yi > py) !== (yj > py)) &&
        (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function drawFallbackTree(ctx, x, y, s) {
    ctx.save();
    ctx.fillStyle = 'rgba(60, 110, 30, 0.32)';
    ctx.beginPath();
    ctx.ellipse(x, y + 4 * s, 32 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8b5a2b';
    ctx.strokeStyle = '#5c3a18';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.roundRect(x - 9 * s, y - 34 * s, 18 * s, 38 * s, 4 * s);
    ctx.fill();
    ctx.stroke();
    const puffs = [[-18, -46, 24], [18, -46, 24], [0, -70, 28]];
    ctx.fillStyle = '#5ca328';
    ctx.strokeStyle = '#3d7018';
    ctx.lineWidth = 4 * s;
    for (const [dx, dy, r] of puffs) {
      ctx.beginPath();
      ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSwfProp(ctx, spr, x, y, scale, fallbackKind) {
    if (spr && spr.cv) {
      const dw = spr.w * scale;
      const dh = spr.h * scale;
      ctx.drawImage(spr.cv, x - dw * 0.5, y - dh * 0.9, dw, dh);
      return;
    }
    if (fallbackKind === 'tree') {
      drawFallbackTree(ctx, x, y, scale * 1.15);
    }
  }

  function drawSidewalkAndCurb(ctx, toScreen, vs) {
    const X_MIN = -2400;
    const X_MAX = 1600;
    const swPt = (x, offset) => toScreen(x, -0.5 * x + offset);

    // 1. Far road shoulder / top concrete curb along y = -0.5*x - 192
    const farCurb = [
      swPt(X_MIN, -198),
      swPt(X_MAX, -198),
      swPt(X_MAX, -192),
      swPt(X_MIN, -192),
    ];
    isoPoly(ctx, farCurb, '#cbc7c0', '#8d9096', Math.max(0.8, 1.2 * vs));

    // 2. Asphalt gutter shadow & vertical curb drop face along y = -0.5*x - 82
    ctx.save();
    ctx.strokeStyle = 'rgba(42, 46, 52, 0.42)';
    ctx.lineWidth = Math.max(1.2, 2.8 * vs);
    const [g1x, g1y] = swPt(X_MIN, -87);
    const [g2x, g2y] = swPt(X_MAX, -87);
    ctx.beginPath();
    ctx.moveTo(g1x, g1y);
    ctx.lineTo(g2x, g2y);
    ctx.stroke();
    ctx.restore();

    const curbFace = [
      swPt(X_MIN, -86),
      swPt(X_MAX, -86),
      swPt(X_MAX, -82),
      swPt(X_MIN, -82),
    ];
    isoPoly(ctx, curbFace, '#6d7076');

    // 3. Warm pink-tan isometric brick-paved sidewalk body (offset -75 to -2, snug to restaurant wall)
    const swBody = [
      swPt(X_MIN, -75),
      swPt(X_MAX, -75),
      swPt(X_MAX, -2),
      swPt(X_MIN, -2),
    ];
    isoPoly(ctx, swBody, '#dfadaf');

    // Clipped isometric running-bond brick paving strictly inside sidewalk body
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(swBody[0][0], swBody[0][1]);
    for (let i = 1; i < swBody.length; i++) ctx.lineTo(swBody[i][0], swBody[i][1]);
    ctx.closePath();
    ctx.clip();

    const courses = 4;
    const innerSpan = 73; // -133 to -60
    const rowStep = innerSpan / courses;
    const brickLen = 44; // world-x span per brick along the road

    // Subtle deterministic warm pink-tan brick tonal variation (no flicker, 0px drift)
    for (let r = 0; r < courses; r++) {
      const o0 = -75 + r * rowStep;
      const o1 = o0 + rowStep;
      const stagger = (r % 2) * (brickLen * 0.5);
      for (let col = -56; col <= 38; col++) {
        const h = ((col * 73 + r * 31) % 11 + 11) % 11;
        if (h !== 0 && h !== 4 && h !== 8) continue;
        const bx0 = col * brickLen + stagger;
        const bx1 = bx0 + brickLen;
        // Moving across the course along iso +0.5 axis shifts x by rowStep and y by +0.5*rowStep
        const quad = [
          swPt(bx0, o0),
          swPt(bx1, o0),
          swPt(bx1 + rowStep, o1),
          swPt(bx0 + rowStep, o1),
        ];
        const tint = h === 0
          ? 'rgba(255, 232, 224, 0.22)'
          : (h === 4 ? 'rgba(196, 134, 130, 0.16)' : 'rgba(228, 174, 158, 0.18)');
        isoPoly(ctx, quad, tint);
      }
    }

    // Longitudinal brick course mortar lines & subtle upper highlights
    for (let r = 1; r < courses; r++) {
      const off = -75 + r * rowStep;
      const [hx1, hy1] = swPt(X_MIN, off + 1.3);
      const [hx2, hy2] = swPt(X_MAX, off + 1.3);
      ctx.strokeStyle = 'rgba(255, 240, 236, 0.24)';
      ctx.lineWidth = Math.max(0.7, 1.0 * vs);
      ctx.beginPath();
      ctx.moveTo(hx1, hy1);
      ctx.lineTo(hx2, hy2);
      ctx.stroke();

      const [lx1, ly1] = swPt(X_MIN, off);
      const [lx2, ly2] = swPt(X_MAX, off);
      ctx.strokeStyle = 'rgba(162, 108, 108, 0.34)';
      ctx.lineWidth = Math.max(0.8, 1.15 * vs);
      ctx.beginPath();
      ctx.moveTo(lx1, ly1);
      ctx.lineTo(lx2, ly2);
      ctx.stroke();
    }

    // Staggered running-bond cross-joints along the +0.5 isometric axis
    ctx.strokeStyle = 'rgba(162, 108, 108, 0.34)';
    ctx.lineWidth = Math.max(0.8, 1.15 * vs);
    ctx.beginPath();
    for (let r = 0; r < courses; r++) {
      const o0 = -75 + r * rowStep;
      const o1 = o0 + rowStep;
      const stagger = (r % 2) * (brickLen * 0.5);
      for (let col = -56; col <= 38; col++) {
        const bx = col * brickLen + stagger;
        const [ax, ay] = swPt(bx, o0);
        const [ex, ey] = swPt(bx + rowStep, o1);
        ctx.moveTo(ax, ay);
        ctx.lineTo(ex, ey);
      }
    }
    ctx.stroke();
    ctx.restore();

    // 4. Crisp concrete/stone top curb lip (offset -140 to -133) with expansion joints
    const curbTop = [
      swPt(X_MIN, -82),
      swPt(X_MAX, -82),
      swPt(X_MAX, -75),
      swPt(X_MIN, -75),
    ];
    isoPoly(ctx, curbTop, '#dcd4ce', '#9c938d', Math.max(0.9, 1.25 * vs));

    ctx.save();
    // Bright outer bevel along curb crest
    const [b1x, b1y] = swPt(X_MIN, -81.2);
    const [b2x, b2y] = swPt(X_MAX, -81.2);
    ctx.strokeStyle = 'rgba(255, 250, 246, 0.65)';
    ctx.lineWidth = Math.max(0.8, 1.3 * vs);
    ctx.beginPath();
    ctx.moveTo(b1x, b1y);
    ctx.lineTo(b2x, b2y);
    ctx.stroke();

    // Curb stone block joints every 64 world units
    ctx.strokeStyle = 'rgba(115, 106, 100, 0.45)';
    ctx.lineWidth = Math.max(0.8, 1.15 * vs);
    ctx.beginPath();
    for (let i = -38; i <= 26; i++) {
      const cx = i * 64;
      const [ax, ay] = swPt(cx, -82);
      const [bx, by] = swPt(cx + 7, -75);
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
    ctx.restore();

    // 5. Inner sidewalk-to-grass crisp stone border + soft lawn contact shadow
    ctx.save();
    const [s1x, s1y] = swPt(X_MIN, -0.5);
    const [s2x, s2y] = swPt(X_MAX, -0.5);
    ctx.strokeStyle = 'rgba(84, 142, 34, 0.42)';
    ctx.lineWidth = Math.max(1.2, 2.4 * vs);
    ctx.beginPath();
    ctx.moveTo(s1x, s1y);
    ctx.lineTo(s2x, s2y);
    ctx.stroke();

    const [e1x, e1y] = swPt(X_MIN, -2);
    const [e2x, e2y] = swPt(X_MAX, -2);
    ctx.strokeStyle = '#b68084';
    ctx.lineWidth = Math.max(1.0, 1.7 * vs);
    ctx.beginPath();
    ctx.moveTo(e1x, e1y);
    ctx.lineTo(e2x, e2y);
    ctx.stroke();
    ctx.restore();
  }

  function drawOutdoorTrashBin(ctx, toScreen, vs) {
    const t = WORLD_ANCHORS.trashBin;
    const [tx, ty] = toScreen(t.x, t.y);
    const sc = t.scale * vs;

    if (sprites.trashBin) {
      const spr = sprites.trashBin;
      const dw = spr.w * sc * 0.9;
      const dh = spr.h * sc * 0.9;
      ctx.drawImage(spr.cv, tx - dw * 0.5, ty - dh * 0.88, dw, dh);
      return;
    }

    // Crisp isometric brushed-metal street trash bin anchored at (tx, ty)
    ctx.save();
    // Ground contact shadow
    ctx.fillStyle = 'rgba(72, 48, 50, 0.30)';
    ctx.beginPath();
    ctx.ellipse(tx + 2 * sc, ty + 2 * sc, 21 * sc, 9.5 * sc, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Dark steel pedestal base
    ctx.fillStyle = '#4e555e';
    ctx.strokeStyle = '#2d3238';
    ctx.lineWidth = Math.max(1, 1.6 * sc);
    ctx.beginPath();
    ctx.ellipse(tx, ty - 1 * sc, 15 * sc, 6.8 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Brushed metallic cylindrical body
    const bodyGrad = ctx.createLinearGradient(tx - 16 * sc, ty, tx + 16 * sc, ty);
    bodyGrad.addColorStop(0, '#7c8590');
    bodyGrad.addColorStop(0.28, '#cfd6de');
    bodyGrad.addColorStop(0.55, '#a8b1bc');
    bodyGrad.addColorStop(1, '#5d6570');

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(tx - 15 * sc, ty - 2 * sc);
    ctx.lineTo(tx - 17 * sc, ty - 35 * sc);
    ctx.ellipse(tx, ty - 35 * sc, 17 * sc, 7.5 * sc, 0, Math.PI, 0, false);
    ctx.lineTo(tx + 15 * sc, ty - 2 * sc);
    ctx.ellipse(tx, ty - 2 * sc, 15 * sc, 6.5 * sc, 0, 0, Math.PI, false);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle vertical metal ribs
    ctx.strokeStyle = 'rgba(54, 62, 72, 0.38)';
    ctx.lineWidth = Math.max(0.8, 1.2 * sc);
    for (const rx of [-9, -3, 3, 9]) {
      ctx.beginPath();
      ctx.moveTo(tx + rx * sc, ty - 30 * sc);
      ctx.lineTo(tx + (rx * 0.9) * sc, ty - 5 * sc);
      ctx.stroke();
    }

    // Domed metal hood lid
    const hoodGrad = ctx.createLinearGradient(tx - 17 * sc, ty - 52 * sc, tx + 17 * sc, ty - 34 * sc);
    hoodGrad.addColorStop(0, '#dbe2ea');
    hoodGrad.addColorStop(0.5, '#9ea8b3');
    hoodGrad.addColorStop(1, '#58606b');
    ctx.fillStyle = hoodGrad;
    ctx.strokeStyle = '#2d3238';
    ctx.lineWidth = Math.max(1, 1.6 * sc);
    ctx.beginPath();
    ctx.ellipse(tx, ty - 35 * sc, 18 * sc, 8 * sc, 0, 0, Math.PI, false);
    ctx.lineTo(tx - 18 * sc, ty - 38 * sc);
    ctx.quadraticCurveTo(tx - 17 * sc, ty - 56 * sc, tx, ty - 56 * sc);
    ctx.quadraticCurveTo(tx + 17 * sc, ty - 56 * sc, tx + 18 * sc, ty - 38 * sc);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dark recessed trash chute opening
    ctx.fillStyle = '#22272d';
    ctx.beginPath();
    ctx.roundRect(tx - 8.5 * sc, ty - 48 * sc, 17 * sc, 8.5 * sc, 2.5 * sc);
    ctx.fill();
    ctx.strokeStyle = '#cfd6de';
    ctx.lineWidth = Math.max(0.7, 1.0 * sc);
    ctx.stroke();
    ctx.restore();
  }

  function drawFlowerBed(ctx, toScreen, vs, bed) {
    // Pure isometric flower bed aligned with sidewalk u=(1, -0.5), v=(1, 0.5)
    const hl = bed.len * 0.5;
    const hw = bed.wid * 0.5;
    const pt = (a, b, lift = 0) => toScreen(
      bed.x + a - b,
      bed.y - 0.5 * a - 0.5 * b - lift
    );

    // Subtle ground contact shadow
    const shadow = [
      pt(-hl - 2, -hw - 2, -2),
      pt(hl + 2, -hw - 2, -2),
      pt(hl + 2, hw + 2, -2),
      pt(-hl - 2, hw + 2, -2),
    ];
    isoPoly(ctx, shadow, 'rgba(54, 102, 24, 0.30)');

    // Shaded stone/brick border drop faces (front-left & front-right edges)
    const rimH = 5.5;
    const faceA = [
      pt(-hl, hw, rimH),
      pt(hl, hw, rimH),
      pt(hl, hw, 0),
      pt(-hl, hw, 0),
    ];
    const faceB = [
      pt(-hl, -hw, rimH),
      pt(-hl, hw, rimH),
      pt(-hl, hw, 0),
      pt(-hl, -hw, 0),
    ];
    isoPoly(ctx, faceA, '#a4796c', '#745147', Math.max(0.8, 1.2 * vs));
    isoPoly(ctx, faceB, '#8f675b', '#745147', Math.max(0.8, 1.2 * vs));

    // Top stone border rim
    const outerTop = [
      pt(-hl, -hw, rimH),
      pt(hl, -hw, rimH),
      pt(hl, hw, rimH),
      pt(-hl, hw, rimH),
    ];
    isoPoly(ctx, outerTop, '#d6ada0', '#8f675b', Math.max(0.9, 1.3 * vs));

    // Inner dark mulch soil bed
    const inset = 5;
    const soil = [
      pt(-hl + inset, -hw + inset, rimH + 0.5),
      pt(hl - inset, -hw + inset, rimH + 0.5),
      pt(hl - inset, hw - inset, rimH + 0.5),
      pt(-hl + inset, hw - inset, rimH + 0.5),
    ];
    isoPoly(ctx, soil, '#6d4c30', '#4f351f', Math.max(0.7, 1.0 * vs));

    // Deterministic leafy green mounds & colorful flowers strictly in world coords
    const colors = ['#f26b8a', '#ffd54f', '#ffffff', '#c59bff', '#ff8a65'];
    const count = 6;
    ctx.save();
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const a = -hl + inset + 6 + t * (bed.len - 2 * inset - 12);
      const b = ((i % 2 === 0 ? -1 : 1) * (hw * 0.24));
      const [fx, fy] = pt(a, b, rimH + 2.5);

      // Foliage cluster
      ctx.fillStyle = i % 2 === 0 ? '#4d9926' : '#5eb030';
      ctx.strokeStyle = '#346d16';
      ctx.lineWidth = Math.max(0.8, 1.1 * vs);
      ctx.beginPath();
      ctx.ellipse(fx, fy, 9.5 * vs, 5.5 * vs, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Blossom pair on each mound
      const c1 = colors[(bed.seed + i) % colors.length];
      const c2 = colors[(bed.seed + i + 2) % colors.length];
      for (const [dx, dy, col] of [[-3.2, -3.4, c1], [3.4, -2.0, c2]]) {
        const bx = fx + dx * vs;
        const by = fy + dy * vs;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(bx, by, 3.1 * vs, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffca28';
        ctx.beginPath();
        ctx.arc(bx, by, 1.2 * vs, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawStormDrain(ctx, toScreen, vs, wx, wy) {
    // Isometric storm drain grate aligned along the -0.5 road curb
    const u = [18, -9];
    const v = [10, 5];
    const p = (a, b) => toScreen(wx + a * u[0] + b * v[0], wy + a * u[1] + b * v[1]);
    const outer = [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)];
    isoPoly(ctx, outer, '#5a5d62', '#3d4045', 1.4 * vs);
    const inner = [p(-0.82, -0.78), p(0.82, -0.78), p(0.82, 0.78), p(-0.82, 0.78)];
    isoPoly(ctx, inner, '#3f4247');

    ctx.save();
    ctx.strokeStyle = '#7c8087';
    ctx.lineWidth = Math.max(1, 1.8 * vs);
    for (let i = -2; i <= 2; i++) {
      const t = i * 0.34;
      const [ax, ay] = p(t, -0.72);
      const [bx, by] = p(t, 0.72);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- Authentic Playfish Home Garden (9 plots, SWF crops, SeedPopup & HarvestPopup) ----
  const GARDEN_STORAGE_KEY = 'rc.homeGarden.v1';
  const GARDEN_CROPS = [
    { id: 'Basil', name: 'Basil', ing: 'Basil', grown: 'BasilGrown', icon: 'Basil', growSec: 45, cost: 25 },
    { id: 'Bayleaf', name: 'Bay Leaf', ing: 'Bayleaf', grown: 'BayGrown', icon: 'BayLeaf', growSec: 60, cost: 35 },
    { id: 'Garlic', name: 'Garlic', ing: 'Garlic', grown: 'GarlicGrown', icon: 'Garlic', growSec: 75, cost: 40 },
    { id: 'Oregano', name: 'Oregano', ing: 'Oregano', grown: 'OreganoGrown', icon: 'Oregano', growSec: 90, cost: 45 },
    { id: 'Coriander', name: 'Coriander', ing: 'Coriander', grown: 'CorianderGrown', icon: 'Coriander', growSec: 105, cost: 50 },
    { id: 'Ginger', name: 'Ginger', ing: 'Ginger', grown: 'GingerGrown', icon: 'Ginger', growSec: 120, cost: 60 },
    { id: 'Sugar', name: 'Sugar Cane', ing: 'Sugar', grown: 'SugarCaneGrown', icon: 'Sugar', growSec: 150, cost: 75 },
    { id: 'Tea Leaves', name: 'Tea Leaves', ing: 'Tea Leaves', grown: 'TeaGrown', icon: 'Tealeaves', growSec: 180, cost: 85 },
    { id: 'Coffee Beans', name: 'Coffee', ing: 'Coffee Beans', grown: 'CoffeeGrown', icon: 'CoffeeBeans', growSec: 210, cost: 100 },
    { id: 'Vanilla', name: 'Vanilla', ing: 'Vanilla', grown: 'VanillaGrown', icon: 'Vanilla', growSec: 240, cost: 120 },
    { id: 'Wasabi', name: 'Wasabi', ing: 'Wasabi', grown: 'WasabiGrown', icon: 'Wasabi', growSec: 300, cost: 150 },
    { id: 'Saffron', name: 'Saffron', ing: 'Saffron', grown: 'SaffronGrown', icon: 'Saffron', growSec: 360, cost: 200 },
  ];
  const GARDEN_CROP_MAP = Object.fromEntries(GARDEN_CROPS.map((c) => [c.id, c]));
  const PLOT_UNLOCK_LEVELS = [1, 1, 1, 2, 3, 4, 5, 6, 7];
  const CLEAR_WEEDS_COST = 100;

  const gardenSpriteCache = new Map();
  function getGardenSprite(cls, frame = 0) {
    const key = `${cls}@${frame}`;
    if (gardenSpriteCache.has(key)) return gardenSpriteCache.get(key);
    const S = window.RC_SWF;
    if (!S || typeof S.sprite !== 'function') return null;
    const spr = safeSprite(S, cls, frame, 1.0);
    if (spr) gardenSpriteCache.set(key, spr);
    return spr;
  }

  function defaultGardenState() {
    const now = Date.now();
    // Plot 0: authentic starter Basil sprout (~35% grown, renders Seed:1 matching original RC)
    // Plots 1-2: unlocked tilled soil ready to plant right away
    // Plots 3-8: rocky weeds mounds (GardenPlot:1) unlockable by level or clearing weeds
    return {
      plots: Array.from({ length: 9 }, (_, i) => {
        if (i === 0) {
          return { unlocked: true, crop: 'Basil', plantedAt: now - 16000, growMs: 45000, watered: false };
        }
        if (i === 1 || i === 2) {
          return { unlocked: true, crop: null, plantedAt: 0, growMs: 0, watered: false };
        }
        return { unlocked: false, crop: null, plantedAt: 0, growMs: 0, watered: false };
      }),
      harvested: 0,
    };
  }

  function loadGardenState() {
    try {
      const raw = JSON.parse(localStorage.getItem(GARDEN_STORAGE_KEY) || 'null');
      if (raw && Array.isArray(raw.plots) && raw.plots.length === 9) {
        return raw;
      }
    } catch (_) {}
    return defaultGardenState();
  }

  let gardenState = loadGardenState();
  const gardenFx = []; // { plotIdx, type: 'water'|'harvest', startMs, durMs }
  let hoveredPlotIdx = -1;
  let gardenToast = null; // { text, untilMs, plotIdx }

  function saveGardenState() {
    try { localStorage.setItem(GARDEN_STORAGE_KEY, JSON.stringify(gardenState)); } catch (_) {}
  }

  function isPlotUnlocked(idx) {
    const p = gardenState.plots[idx];
    if (!p) return false;
    if (p.unlocked) return true;
    const lvl = Number(window.RC_SIM?.sim?.state?.level) || 1;
    if (lvl >= (PLOT_UNLOCK_LEVELS[idx] || 1)) {
      p.unlocked = true;
      saveGardenState();
      return true;
    }
    return false;
  }

  function getPlotProgress(p, nowMs) {
    if (!p || !p.crop || !p.plantedAt || !p.growMs) return { pct: 0, remainMs: 0, ready: false };
    const elapsed = Math.max(0, nowMs - p.plantedAt);
    const pct = Math.min(1, elapsed / Math.max(1000, p.growMs));
    const remainMs = Math.max(0, p.growMs - elapsed);
    return { pct, remainMs, ready: pct >= 1 };
  }

  function formatRemain(ms) {
    const sec = Math.ceil(ms / 1000);
    if (sec <= 0) return 'Ready!';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
  }

  function plantOnPlot(plotIdx, cropId) {
    const p = gardenState.plots[plotIdx];
    const crop = GARDEN_CROP_MAP[cropId];
    if (!p || !crop || !isPlotUnlocked(plotIdx) || p.crop) return { ok: false, reason: 'invalid' };
    const sim = window.RC_SIM?.sim;
    const coins = Number(sim?.state?.coins) || 0;
    if (coins < crop.cost) return { ok: false, reason: 'no_coins' };
    if (sim && sim.state) {
      sim.state.coins -= crop.cost;
      window.RC_SIM?.save?.();
    }
    p.crop = crop.id;
    p.plantedAt = Date.now();
    p.growMs = crop.growSec * 1000;
    p.watered = false;
    saveGardenState();
    gardenFx.push({ plotIdx, type: 'water', startMs: performance.now(), durMs: 900 });
    gardenToast = { text: `Planted ${crop.name}!`, untilMs: performance.now() + 2200, plotIdx };
    return { ok: true };
  }

  function waterPlot(plotIdx) {
    const p = gardenState.plots[plotIdx];
    if (!p || !p.crop) return false;
    const now = Date.now();
    const prog = getPlotProgress(p, now);
    if (prog.ready) return false;
    if (p.watered) {
      gardenToast = { text: `Watered! ${formatRemain(prog.remainMs)} left`, untilMs: performance.now() + 1800, plotIdx };
      return false;
    }
    // Halve remaining grow time & grant +2 harvest bonus
    const elapsed = Math.max(0, now - p.plantedAt);
    const newRemain = Math.max(2000, Math.round(prog.remainMs * 0.5));
    p.growMs = elapsed + newRemain;
    p.watered = true;
    saveGardenState();
    gardenFx.push({ plotIdx, type: 'water', startMs: performance.now(), durMs: 1100 });
    gardenToast = { text: `Watered! (${formatRemain(newRemain)})`, untilMs: performance.now() + 2200, plotIdx };
    return true;
  }

  function harvestPlot(plotIdx) {
    const p = gardenState.plots[plotIdx];
    if (!p || !p.crop) return { ok: false };
    const crop = GARDEN_CROP_MAP[p.crop];
    const prog = getPlotProgress(p, Date.now());
    if (!crop || !prog.ready) return { ok: false };
    const qty = p.watered ? 2 : 1;
    const sim = window.RC_SIM?.sim;
    if (sim && sim.state) {
      if (!sim.state.ingredients || typeof sim.state.ingredients !== 'object') sim.state.ingredients = {};
      sim.state.ingredients[crop.ing] = (Number(sim.state.ingredients[crop.ing]) || 0) + qty;
      sim.state.points = (Number(sim.state.points) || 0) + 5;
      window.RC_SIM?.save?.();
    }
    p.crop = null;
    p.plantedAt = 0;
    p.growMs = 0;
    p.watered = false;
    gardenState.harvested = (gardenState.harvested || 0) + 1;
    saveGardenState();
    gardenFx.push({ plotIdx, type: 'harvest', startMs: performance.now(), durMs: 1350 });
    gardenToast = { text: `+${qty} ${crop.name} (+5 GP)!`, untilMs: performance.now() + 2600, plotIdx };
    return { ok: true, ing: crop.ing, qty };
  }

  function unlockGardenPlot(plotIdx) {
    const p = gardenState.plots[plotIdx];
    if (!p || isPlotUnlocked(plotIdx)) return { ok: false, reason: 'already_unlocked' };
    const sim = window.RC_SIM?.sim;
    const coins = Number(sim?.state?.coins) || 0;
    if (coins < CLEAR_WEEDS_COST) return { ok: false, reason: 'no_coins' };
    if (sim && sim.state) {
      sim.state.coins -= CLEAR_WEEDS_COST;
      window.RC_SIM?.save?.();
    }
    p.unlocked = true;
    saveGardenState();
    gardenFx.push({ plotIdx, type: 'harvest', startMs: performance.now(), durMs: 900 });
    gardenToast = { text: 'Plot cleared! Click to plant', untilMs: performance.now() + 2200, plotIdx };
    return { ok: true };
  }

  // Exact mc_plot0..mc_plot8 offsets from Playfish HerbGarden (indoor_asset:1622)
  // relative to indoor_asset:1621 SWF origin (0,0), bounds [-277, -32, 289.5, 250.4]
  const HERB_GARDEN_BOUNDS = { minX: -277.0, minY: -32.0, w: 566.5, h: 282.4 };
  const HERB_GARDEN_SCALE = 0.86;
  // GardenPlot (indoor_asset:1341) has SWF bounds [-57, 0 .. +57, +54.15],
  // so its geometric center is +27.1px below its SWF origin (0,0).
  const PLOT_CENTER_DY = 27.1;
  const HERB_GARDEN_PLOTS = [
    { idx: 0, x: -157.9, y: 76.6 + PLOT_CENTER_DY },  // leftmost (starter sprout)
    { idx: 1, x: -76.9,  y: 37.6 + PLOT_CENTER_DY },
    { idx: 2, x: 0.1,    y: 0.6 + PLOT_CENTER_DY },   // topmost
    { idx: 3, x: -81.75, y: 115.6 + PLOT_CENTER_DY },
    { idx: 4, x: -2.9,   y: 75.6 + PLOT_CENTER_DY },  // center
    { idx: 5, x: 75.1,   y: 36.6 + PLOT_CENTER_DY },
    { idx: 6, x: -1.9,   y: 156.6 + PLOT_CENTER_DY }, // bottommost
    { idx: 7, x: 77.1,   y: 115.6 + PLOT_CENTER_DY },
    { idx: 8, x: 154.1,  y: 76.6 + PLOT_CENTER_DY },  // rightmost
  ];

  function getHerbGardenOrigin() {
    const cfg = getGardenAnchor();
    const cx = cfg.ox + 1.1 * (cfg.u[0] + cfg.v[0]);
    const cy = cfg.oy + 1.1 * (cfg.u[1] + cfg.v[1]);
    return {
      ox: cx - 6.25 * HERB_GARDEN_SCALE,
      oy: cy - 109.2 * HERB_GARDEN_SCALE,
      sc: HERB_GARDEN_SCALE,
    };
  }

  function getGardenPlotCoords(toScreen) {
    const { ox, oy, sc } = getHerbGardenOrigin();
    const hw = 48 * sc;
    const hh = 24 * sc;
    const plots = HERB_GARDEN_PLOTS.map((mp) => {
      const wx = ox + mp.x * sc;
      const wy = oy + mp.y * sc;
      const center = toScreen(wx, wy);
      const poly = [
        toScreen(wx, wy - hh),
        toScreen(wx + hw, wy),
        toScreen(wx, wy + hh),
        toScreen(wx - hw, wy),
      ];
      return { idx: mp.idx, wx, wy, cx: center[0], cy: center[1], poly };
    });
    return { ox, oy, sc, plots };
  }

  function hitTestGardenPlot(clientX, clientY) {
    if (window.RC_STREET_VIEW?.isOpen?.() || window.RC_MODE === 'outdoor') return -1;
    const { toScreen } = getViewTransform();
    const { plots } = getGardenPlotCoords(toScreen);
    for (let i = plots.length - 1; i >= 0; i--) {
      if (pointInPoly(clientX, clientY, plots[i].poly)) return plots[i].idx;
    }
    return -1;
  }

  function drawGardenBed(ctx, toScreen, vs) {
    // Authentic Playfish HerbGarden bed + white wooden fence + grass rim (indoor_asset:1621)
    const spr = sprites.herbGardenBase;
    if (spr && spr.cv) {
      const { ox, oy, sc } = getHerbGardenOrigin();
      const [sx, sy] = toScreen(ox + HERB_GARDEN_BOUNDS.minX * sc, oy + HERB_GARDEN_BOUNDS.minY * sc);
      ctx.drawImage(spr.cv, sx, sy, HERB_GARDEN_BOUNDS.w * sc * vs, HERB_GARDEN_BOUNDS.h * sc * vs);
    } else {
      const cfg = getGardenAnchor();
      const { ox, oy, u, v, size } = cfg;
      const pt = (a, b) => toScreen(ox + a * u[0] + b * v[0], oy + a * u[1] + b * v[1]);
      isoPoly(ctx, [pt(0, 0), pt(size, 0), pt(size, size), pt(0, size)], '#a87d51', '#7d5733', 2.2 * vs);
    }
  }

  function drawGardenDynamic(ctx, toScreen, vs, nowPerf) {
    const S = window.RC_SWF;
    const { sc, plots } = getGardenPlotCoords(toScreen);
    const nowWall = Date.now();

    // Draw 9 plots in authentic back-to-front Y order
    const ordered = [...plots].sort((a, b) => a.wy - b.wy);
    for (const pl of ordered) {
      const p = gardenState.plots[pl.idx];
      const unlocked = isPlotUnlocked(pl.idx);
      const prog = getPlotProgress(p, nowWall);
      const isHover = hoveredPlotIdx === pl.idx;

      // 1) Authentic GardenPlot soil mound sprite (native SWF 1:1 scale relative to HerbGarden)
      let soilSpr = sprites.gardenWeeds;
      if (unlocked) {
        if (!p.crop) soilSpr = sprites.gardenDirt || sprites.gardenMoist;
        else if (p.watered) soilSpr = sprites.gardenWet || sprites.gardenMoist;
        else soilSpr = sprites.gardenMoist || sprites.gardenDirt;
      }
      if (soilSpr && soilSpr.cv) {
        const sw = soilSpr.w * sc * vs;
        const sh = soilSpr.h * sc * vs;
        ctx.drawImage(soilSpr.cv, pl.cx - sw / 2, pl.cy - sh / 2, sw, sh);
      }

      // 2) Authentic GardenPlot:0 blue hover highlight diamond
      if (isHover && sprites.gardenHover && sprites.gardenHover.cv) {
        const hw = sprites.gardenHover.w * sc * vs;
        const hh = sprites.gardenHover.h * sc * vs;
        ctx.save();
        ctx.globalAlpha = 0.42;
        ctx.drawImage(sprites.gardenHover.cv, pl.cx - hw / 2, pl.cy - hh / 2, hw, hh);
        ctx.restore();
      }

      // 3) Authentic SWF Seed / *Grown crop sprite — bottom-anchored cleanly into soil mound center
      if (unlocked && p.crop) {
        const crop = GARDEN_CROP_MAP[p.crop];
        let plantSpr = null;
        let maxW = 36 * sc * vs, maxH = 42 * sc * vs, footY = pl.cy + 10 * sc * vs;
        if (prog.ready && crop) {
          plantSpr = getGardenSprite(crop.grown, 2) || getGardenSprite(crop.grown, 0);
          maxW = 86 * sc * vs; maxH = 98 * sc * vs; footY = pl.cy + 12 * sc * vs;
        } else if (prog.pct >= 0.7 && crop) {
          plantSpr = getGardenSprite(crop.grown, 0) || sprites.seed2;
          maxW = 50 * sc * vs; maxH = 52 * sc * vs; footY = pl.cy + 11 * sc * vs;
        } else if (prog.pct >= 0.38) {
          plantSpr = sprites.seed2 || sprites.seed1;
          maxW = 36 * sc * vs; maxH = 42 * sc * vs; footY = pl.cy + 11 * sc * vs;
        } else {
          plantSpr = sprites.seed1 || sprites.seed0;
          maxW = 34 * sc * vs; maxH = 38 * sc * vs; footY = pl.cy + 11 * sc * vs;
        }
        if (plantSpr && plantSpr.cv && plantSpr.w > 0 && plantSpr.h > 0) {
          const k = Math.min(maxW / plantSpr.w, maxH / plantSpr.h);
          const dw = plantSpr.w * k;
          const dh = plantSpr.h * k;
          const sway = prog.ready ? Math.sin(nowPerf * 0.004 + pl.idx) * 1.2 * vs : 0;
          ctx.drawImage(plantSpr.cv, pl.cx + sway - dw / 2, footY - dh, dw, dh);
        }
      }
    }

    // Active WateringAnim / HarvestAnim SWF overlays
    for (let i = gardenFx.length - 1; i >= 0; i--) {
      const fx = gardenFx[i];
      const t = (nowPerf - fx.startMs) / fx.durMs;
      if (t >= 1) {
        gardenFx.splice(i, 1);
        continue;
      }
      const pl = plots[fx.plotIdx];
      if (!pl || !S) continue;
      const cls = fx.type === 'water' ? 'WateringAnim' : 'HarvestAnim';
      const totalFrames = fx.type === 'water' ? 25 : 45;
      const fr = Math.min(totalFrames - 1, Math.floor(t * totalFrames));
      const spr = getGardenSprite(cls, fr);
      if (spr) {
        S.drawFit(ctx, spr, pl.cx, pl.cy - 28 * sc * vs, 96 * sc * vs, 120 * sc * vs);
      }
    }

    // Authentic GardenToolTipAsset (game_asset:1884) speech bubble on hover or toast
    const tipPlotIdx = (gardenToast && nowPerf < gardenToast.untilMs) ? gardenToast.plotIdx : hoveredPlotIdx;
    if (tipPlotIdx >= 0 && plots[tipPlotIdx] && S && !isGardenModalOpen()) {
      const pl = plots[tipPlotIdx];
      const p = gardenState.plots[tipPlotIdx];
      const unlocked = isPlotUnlocked(tipPlotIdx);
      const prog = getPlotProgress(p, nowWall);
      let line1 = '';
      let line2 = '';
      if (gardenToast && nowPerf < gardenToast.untilMs) {
        line1 = gardenToast.text;
        line2 = 'Home Garden';
      } else if (!unlocked) {
        line1 = `Locked (Lv ${PLOT_UNLOCK_LEVELS[tipPlotIdx]})`;
        line2 = `Click: Clear (${CLEAR_WEEDS_COST} coins)`;
      } else if (!p.crop) {
        line1 = 'Empty Plot';
        line2 = 'Click to plant a seed';
      } else if (prog.ready) {
        const crop = GARDEN_CROP_MAP[p.crop];
        line1 = `${crop ? crop.name : p.crop} Ready!`;
        line2 = 'Click to harvest';
      } else {
        const crop = GARDEN_CROP_MAP[p.crop];
        line1 = crop ? crop.name : p.crop;
        line2 = p.watered ? `${formatRemain(prog.remainMs)} (Watered)` : `${formatRemain(prog.remainMs)} · Click water`;
      }

      const tw = 204, th = 82;
      const tx = Math.max(tw / 2 + 8, Math.min(W - tw / 2 - 8, pl.cx));
      const ty = Math.max(th + 12, pl.cy - 44 * vs);
      if (sprites.gardenTooltip) {
        S.drawFit(ctx, sprites.gardenTooltip, tx, ty - th * 0.42, tw, th);
      } else {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#666';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(tx - tw / 2, ty - th, tw, th - 12, 8);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      S.text(ctx, line1, tx + 20, ty - th * 0.58, {
        size: 11, color: '#2b5e18', stroke: '#ffffff', strokeWidth: 2,
      });
      S.text(ctx, line2, tx + 20, ty - th * 0.30, {
        size: 9.5, color: '#4c3a24', stroke: null, strokeWidth: 0,
      });
    }
  }

  // ---- SWF Canvas Modals for Garden Planting (SeedPopup) & Harvesting (HarvestPopup) ----
  let gardenModal = null;
  let gardenModalMode = null; // 'seed' | 'harvest' | 'unlock'
  let gardenModalPlotIdx = -1;
  let gardenSelectedCrop = 'Basil';
  let gardenModalMsg = '';
  let gardenModalHits = [];

  function isGardenModalOpen() {
    return !!(gardenModal && gardenModal.style.display !== 'none');
  }

  function closeGardenModal() {
    if (!gardenModal) return;
    gardenModal.style.display = 'none';
    gardenModalMode = null;
    gardenModalPlotIdx = -1;
    gardenModalMsg = '';
    gardenModalHits = [];
    window.RC_SWF?.syncTutVisibility?.();
  }

  function ensureGardenModalCanvas() {
    if (gardenModal) return gardenModal;
    gardenModal = document.createElement('canvas');
    gardenModal.id = 'rc-garden-modal';
    gardenModal.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:69;display:none;cursor:pointer;';
    gardenModal.addEventListener('click', (e) => {
      const r = gardenModal.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      for (let i = gardenModalHits.length - 1; i >= 0; i--) {
        const h = gardenModalHits[i];
        if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) {
          e.stopPropagation();
          h.fn();
          return;
        }
      }
    });
    document.body.appendChild(gardenModal);
    return gardenModal;
  }

  function renderGardenModal() {
    if (!gardenModal || gardenModal.style.display === 'none') return;
    const S = window.RC_SWF;
    if (!S) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const vw = window.innerWidth, vh = window.innerHeight;
    gardenModal.width = Math.round(vw * dpr);
    gardenModal.height = Math.round(vh * dpr);
    const ctx = gardenModal.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    gardenModalHits = [];

    // Dim backdrop (click outside to close)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fillRect(0, 0, vw, vh);
    gardenModalHits.push({ x: 0, y: 0, w: vw, h: vh, fn: closeGardenModal });

    const sim = window.RC_SIM?.sim;
    const coins = Number(sim?.state?.coins) || 0;
    const ings = sim?.state?.ingredients || {};

    if (gardenModalMode === 'seed') {
      const pw = Math.min(600, vw - 24);
      const ph = Math.min(448, vh - 28);
      const px = Math.round((vw - pw) / 2);
      const py = Math.round((vh - ph) / 2);
      // Block backdrop close inside card
      gardenModalHits.push({ x: px, y: py, w: pw, h: ph, fn: () => {} });

      // Playfish green-bordered garden card matching SeedPopup (game_asset:2543)
      ctx.save();
      ctx.fillStyle = '#fdfaf0';
      ctx.strokeStyle = '#3c7a1f';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 18);
      ctx.fill();
      ctx.stroke();

      const hg = ctx.createLinearGradient(px, py, px, py + 54);
      hg.addColorStop(0, '#6bc93b');
      hg.addColorStop(1, '#3e8e1c');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.roundRect(px + 3, py + 3, pw - 6, 52, [13, 13, 0, 0]);
      ctx.fill();
      ctx.restore();

      // Authentic SWF sprout emblem on top-left
      if (sprites.seed2 || sprites.seed1) {
        S.drawFit(ctx, sprites.seed2 || sprites.seed1, px + 34, py + 28, 34, 38);
      }
      S.text(ctx, 'Plant a Seed', px + pw / 2, py + 28, {
        size: 22, color: '#ffffff', stroke: '#1e4a0a', strokeWidth: 3.5,
      });

      // Player coins indicator
      if (sprites.cashIcon) S.drawFit(ctx, sprites.cashIcon, px + pw - 118, py + 29, 26, 22);
      S.text(ctx, coins.toLocaleString(), px + pw - 74, py + 29, {
        size: 14, color: '#fff7b2', stroke: '#2a4a0c', strokeWidth: 2.5,
      });

      // Close (X) button
      const cx = px + pw - 24, cy = py + 28;
      ctx.save();
      ctx.fillStyle = '#d9322c';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      S.text(ctx, 'X', cx, cy + 1, { size: 14, color: '#ffffff', stroke: '#5c0c08', strokeWidth: 2 });
      gardenModalHits.push({ x: cx - 18, y: cy - 18, w: 36, h: 36, fn: closeGardenModal });

      // 4x3 grid of 12 authentic Playfish garden seeds
      const cols = 4, rows = 3;
      const padX = 16, padTop = 66, gap = 10;
      const gridW = pw - padX * 2;
      const cellW = Math.floor((gridW - gap * (cols - 1)) / cols);
      const cellH = 88;

      GARDEN_CROPS.forEach((crop, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const bx = px + padX + col * (cellW + gap);
        const by = py + padTop + row * (cellH + gap);
        const selected = gardenSelectedCrop === crop.id;
        const canAfford = coins >= crop.cost;

        ctx.save();
        ctx.fillStyle = selected ? '#e5f9d4' : '#ffffff';
        ctx.strokeStyle = selected ? '#3c9618' : '#d5ccb8';
        ctx.lineWidth = selected ? 3 : 1.8;
        ctx.beginPath();
        ctx.roundRect(bx, by, cellW, cellH, 10);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Authentic ingredient_asset icon
        const iconSpr = getGardenSprite(crop.icon, 0);
        if (iconSpr) {
          S.drawFit(ctx, iconSpr, bx + 28, by + 34, 42, 42);
        }
        // Owned count pill
        const owned = Number(ings[crop.ing]) || 0;
        if (owned > 0) {
          ctx.save();
          ctx.fillStyle = '#4a8a28';
          ctx.beginPath();
          ctx.roundRect(bx + 4, by + 4, 24, 16, 6);
          ctx.fill();
          ctx.restore();
          S.text(ctx, `x${owned}`, bx + 16, by + 12, { size: 9.5, color: '#ffffff', stroke: null, strokeWidth: 0 });
        }

        S.text(ctx, crop.name, bx + cellW * 0.64, by + 23, {
          size: 12, color: '#3b2814', stroke: null, strokeWidth: 0,
        });
        S.text(ctx, `${crop.growSec}s`, bx + cellW * 0.64, by + 40, {
          size: 10.5, color: '#6b6457', stroke: null, strokeWidth: 0,
        });
        S.text(ctx, `${crop.cost} Coins`, bx + cellW / 2, by + cellH - 15, {
          size: 11.5, color: canAfford ? '#2a7d18' : '#c92a2a', stroke: '#ffffff', strokeWidth: 2,
        });

        gardenModalHits.push({
          x: bx, y: by, w: cellW, h: cellH,
          fn: () => {
            if (gardenSelectedCrop === crop.id) {
              const res = plantOnPlot(gardenModalPlotIdx, crop.id);
              if (res.ok) closeGardenModal();
              else {
                gardenModalMsg = `Need ${crop.cost} Coins to plant ${crop.name}!`;
                renderGardenModal();
              }
            } else {
              gardenSelectedCrop = crop.id;
              gardenModalMsg = '';
              renderGardenModal();
            }
          },
        });
      });

      // Bottom bar: grown plant preview + Plant button
      const sel = GARDEN_CROP_MAP[gardenSelectedCrop] || GARDEN_CROPS[0];
      const footY = py + ph - 66;
      const grownSpr = getGardenSprite(sel.grown, 2);
      if (grownSpr) S.drawFit(ctx, grownSpr, px + 46, footY + 26, 48, 52);

      S.text(ctx, `${sel.name} · Grows in ${sel.growSec}s (Water = 2x speed & 2x yield!)`, px + 80, footY + 18, {
        size: 11.5, color: '#3b2814', align: 'left', stroke: null, strokeWidth: 0,
      });
      if (gardenModalMsg) {
        S.text(ctx, gardenModalMsg, px + 80, footY + 38, {
          size: 11.5, color: '#c92a2a', align: 'left', stroke: '#ffffff', strokeWidth: 2,
        });
      }

      const bw = 170, bh = 42;
      const btnX = px + pw - bw - 18, btnY = footY + 6;
      const okCoins = coins >= sel.cost;
      ctx.save();
      ctx.fillStyle = okCoins ? '#52b82a' : '#a8a8a8';
      ctx.strokeStyle = okCoins ? '#286411' : '#666666';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(btnX, btnY, bw, bh, 10);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      S.text(ctx, `Plant (${sel.cost})`, btnX + bw / 2, btnY + bh / 2 + 1, {
        size: 15, color: '#ffffff', stroke: okCoins ? '#1d4c0b' : '#444', strokeWidth: 2.5,
      });
      gardenModalHits.push({
        x: btnX, y: btnY, w: bw, h: bh,
        fn: () => {
          const res = plantOnPlot(gardenModalPlotIdx, sel.id);
          if (res.ok) closeGardenModal();
          else {
            gardenModalMsg = `Need ${sel.cost} Coins!`;
            renderGardenModal();
          }
        },
      });
      return;
    }

    if (gardenModalMode === 'harvest') {
      const p = gardenState.plots[gardenModalPlotIdx];
      const crop = p && GARDEN_CROP_MAP[p.crop];
      if (!crop) { closeGardenModal(); return; }
      const qty = p.watered ? 2 : 1;
      const pw = 360, ph = 310;
      const px = Math.round((vw - pw) / 2);
      const py = Math.round((vh - ph) / 2);
      gardenModalHits.push({ x: px, y: py, w: pw, h: ph, fn: () => {} });

      // Playfish HarvestPopup card frame
      ctx.save();
      ctx.fillStyle = '#fdfaf0';
      ctx.strokeStyle = '#3c7a1f';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 18);
      ctx.fill();
      ctx.stroke();
      const hg = ctx.createLinearGradient(px, py, px, py + 48);
      hg.addColorStop(0, '#6bc93b');
      hg.addColorStop(1, '#3e8e1c');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.roundRect(px + 3, py + 3, pw - 6, 46, [13, 13, 0, 0]);
      ctx.fill();
      ctx.restore();

      S.text(ctx, 'Harvest Plant!', px + pw / 2, py + 26, {
        size: 20, color: '#ffffff', stroke: '#1e4a0a', strokeWidth: 3.5,
      });
      S.text(ctx, 'Harvest the plant to receive:', px + pw / 2, py + 76, {
        size: 13.5, color: '#4a3520', stroke: null, strokeWidth: 0,
      });

      const grownSpr = getGardenSprite(crop.grown, 2);
      const iconSpr = getGardenSprite(crop.icon, 0);
      if (grownSpr) S.drawFit(ctx, grownSpr, px + pw / 2 - 52, py + 148, 86, 92);
      if (iconSpr) S.drawFit(ctx, iconSpr, px + pw / 2 + 50, py + 146, 68, 68);

      S.text(ctx, `+${qty} ${crop.name}  &  +5 GP`, px + pw / 2, py + 214, {
        size: 17, color: '#2b7a16', stroke: '#ffffff', strokeWidth: 2.5,
      });
      if (p.watered) {
        S.text(ctx, 'Watered Bonus (2x Harvest)!', px + pw / 2, py + 236, {
          size: 11.5, color: '#1b6fa8', stroke: null, strokeWidth: 0,
        });
      }

      // Green Harvest button & Red Cancel button
      const bw = 132, bh = 42, by = py + ph - 58;
      const hx = px + 34, cx = px + pw - 34 - bw;
      ctx.save();
      ctx.fillStyle = '#52b82a';
      ctx.strokeStyle = '#286411';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(hx, by, bw, bh, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#d9322c';
      ctx.strokeStyle = '#7a120e';
      ctx.beginPath();
      ctx.roundRect(cx, by, bw, bh, 10);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      S.text(ctx, 'Harvest', hx + bw / 2, by + bh / 2 + 1, {
        size: 15, color: '#ffffff', stroke: '#1d4c0b', strokeWidth: 2.5,
      });
      S.text(ctx, 'Cancel', cx + bw / 2, by + bh / 2 + 1, {
        size: 15, color: '#ffffff', stroke: '#5c0c08', strokeWidth: 2.5,
      });

      gardenModalHits.push({
        x: hx, y: by, w: bw, h: bh,
        fn: () => { harvestPlot(gardenModalPlotIdx); closeGardenModal(); },
      });
      gardenModalHits.push({ x: cx, y: by, w: bw, h: bh, fn: closeGardenModal });
      return;
    }

    if (gardenModalMode === 'unlock') {
      const needLv = PLOT_UNLOCK_LEVELS[gardenModalPlotIdx] || 2;
      const pw = 360, ph = 250;
      const px = Math.round((vw - pw) / 2);
      const py = Math.round((vh - ph) / 2);
      gardenModalHits.push({ x: px, y: py, w: pw, h: ph, fn: () => {} });

      ctx.save();
      ctx.fillStyle = '#fdfaf0';
      ctx.strokeStyle = '#3c7a1f';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 18);
      ctx.fill();
      ctx.stroke();
      const hg = ctx.createLinearGradient(px, py, px, py + 48);
      hg.addColorStop(0, '#6bc93b');
      hg.addColorStop(1, '#3e8e1c');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.roundRect(px + 3, py + 3, pw - 6, 46, [13, 13, 0, 0]);
      ctx.fill();
      ctx.restore();

      S.text(ctx, 'Unlock Garden Plot', px + pw / 2, py + 26, {
        size: 19, color: '#ffffff', stroke: '#1e4a0a', strokeWidth: 3.5,
      });
      if (sprites.gardenWeeds) S.drawFit(ctx, sprites.gardenWeeds, px + pw / 2, py + 94, 96, 54);
      S.text(ctx, `Auto-unlocks at Level ${needLv}, or clear weeds now!`, px + pw / 2, py + 142, {
        size: 12.5, color: '#4a3520', stroke: null, strokeWidth: 0,
      });
      if (gardenModalMsg) {
        S.text(ctx, gardenModalMsg, px + pw / 2, py + 166, {
          size: 12, color: '#c92a2a', stroke: '#ffffff', strokeWidth: 2,
        });
      }

      const bw = 148, bh = 42, by = py + ph - 58;
      const ux = px + 26, cx = px + pw - 26 - 120;
      const canAfford = coins >= CLEAR_WEEDS_COST;
      ctx.save();
      ctx.fillStyle = canAfford ? '#52b82a' : '#a8a8a8';
      ctx.strokeStyle = canAfford ? '#286411' : '#666';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(ux, by, bw, bh, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#d9322c';
      ctx.strokeStyle = '#7a120e';
      ctx.beginPath();
      ctx.roundRect(cx, by, 120, bh, 10);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      S.text(ctx, `Clear (${CLEAR_WEEDS_COST})`, ux + bw / 2, by + bh / 2 + 1, {
        size: 14, color: '#ffffff', stroke: canAfford ? '#1d4c0b' : '#444', strokeWidth: 2.5,
      });
      S.text(ctx, 'Cancel', cx + 60, by + bh / 2 + 1, {
        size: 14, color: '#ffffff', stroke: '#5c0c08', strokeWidth: 2.5,
      });
      gardenModalHits.push({
        x: ux, y: by, w: bw, h: bh,
        fn: () => {
          const res = unlockGardenPlot(gardenModalPlotIdx);
          if (res.ok) {
            const idx = gardenModalPlotIdx;
            closeGardenModal();
            openGardenSeedModal(idx);
          } else {
            gardenModalMsg = `Need ${CLEAR_WEEDS_COST} Coins!`;
            renderGardenModal();
          }
        },
      });
      gardenModalHits.push({ x: cx, y: by, w: 120, h: bh, fn: closeGardenModal });
    }
  }

  function openGardenSeedModal(plotIdx) {
    window.RC_SWF?.closeOtherModals?.('RC_HOME_GARDEN');
    ensureGardenModalCanvas();
    gardenModalMode = 'seed';
    gardenModalPlotIdx = plotIdx;
    gardenModalMsg = '';
    gardenModal.style.display = 'block';
    window.RC_SWF?.syncTutVisibility?.(true);
    renderGardenModal();
  }

  function openGardenHarvestModal(plotIdx) {
    window.RC_SWF?.closeOtherModals?.('RC_HOME_GARDEN');
    ensureGardenModalCanvas();
    gardenModalMode = 'harvest';
    gardenModalPlotIdx = plotIdx;
    gardenModalMsg = '';
    gardenModal.style.display = 'block';
    window.RC_SWF?.syncTutVisibility?.(true);
    renderGardenModal();
  }

  function openGardenUnlockModal(plotIdx) {
    window.RC_SWF?.closeOtherModals?.('RC_HOME_GARDEN');
    ensureGardenModalCanvas();
    gardenModalMode = 'unlock';
    gardenModalPlotIdx = plotIdx;
    gardenModalMsg = '';
    gardenModal.style.display = 'block';
    window.RC_SWF?.syncTutVisibility?.(true);
    renderGardenModal();
  }

  function handleGardenPlotClick(plotIdx) {
    if (plotIdx < 0 || plotIdx >= gardenState.plots.length) return;
    if (!isPlotUnlocked(plotIdx)) {
      openGardenUnlockModal(plotIdx);
      return;
    }
    const p = gardenState.plots[plotIdx];
    if (!p.crop) {
      openGardenSeedModal(plotIdx);
      return;
    }
    const prog = getPlotProgress(p, Date.now());
    if (prog.ready) {
      openGardenHarvestModal(plotIdx);
      return;
    }
    waterPlot(plotIdx);
  }

  window.RC_HOME_GARDEN = {
    CROPS: GARDEN_CROPS,
    getState: () => gardenState,
    plant: plantOnPlot,
    water: waterPlot,
    harvest: harvestPlot,
    unlockPlot: unlockGardenPlot,
    openSeedModal: openGardenSeedModal,
    openHarvestModal: openGardenHarvestModal,
    close: closeGardenModal,
    isOpen: isGardenModalOpen,
  };

  function drawVendorStall(ctx, toScreen, vs) {
    const v = WORLD_ANCHORS.vendor;
    const [vx, vy] = toScreen(v.x, v.y);
    const sc = v.scale * vs;
    if (sprites.ingredientsStand) {
      const spr = sprites.ingredientsStand;
      const dw = spr.w * sc;
      const dh = spr.h * sc;
      // Anchor bottom-center of stall on sidewalk
      ctx.drawImage(spr.cv, vx - dw * 0.56, vy - dh * 0.86, dw, dh);
    } else if (sprites.ingredientSeller) {
      drawSwfProp(ctx, sprites.ingredientSeller, vx, vy, sc * 1.1);
    }
  }

  function drawTvBillboard(ctx, toScreen, vs) {
    const b = WORLD_ANCHORS.billboard;
    const [bx, by] = toScreen(b.x, b.y);
    const sc = b.scale * vs;
    const S = window.RC_SWF;

    // Clean 3D isometric TV Billboard matching original Playfish Restaurant City
    const bw = 200 * sc;
    const bh = 128 * sc;
    const rise = bw * 0.5;
    const left = bx - bw * 0.5;
    const baseY = by - 8 * sc;

    // Soft ground shadow under legs
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.ellipse(bx - 4 * sc, baseY + 2 * sc, bw * 0.44, 15 * sc, -0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Two clean vertical steel support legs anchored on sidewalk
    const legW = 10 * sc;
    const leg1X = left + bw * 0.24, leg1Bot = baseY + 12 * sc;
    const leg2X = left + bw * 0.74, leg2Bot = baseY - 38 * sc;
    ctx.save();
    ctx.fillStyle = '#484c52';
    ctx.strokeStyle = '#23262a';
    ctx.lineWidth = Math.max(1.2, 1.8 * sc);
    for (const [lx, lbot] of [[leg1X, leg1Bot], [leg2X, leg2Bot]]) {
      ctx.beginPath();
      ctx.roundRect(lx - legW * 0.5, lbot - 42 * sc, legW, 42 * sc, 2 * sc);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Front bezel corners (isometric slope -0.5)
    const frBL = [left, baseY - 22 * sc];
    const frBR = [left + bw, baseY - 22 * sc - rise];
    const frTR = [left + bw, baseY - 22 * sc - rise - bh];
    const frTL = [left, baseY - 22 * sc - bh];

    // 3D depth back-left extrusion (thickness dx=-16, dy=-8)
    const depX = -16 * sc, depY = -8 * sc;
    const bkTL = [frTL[0] + depX, frTL[1] + depY];
    const bkTR = [frTR[0] + depX, frTR[1] + depY];
    const bkBL = [frBL[0] + depX, frBL[1] + depY];

    // Left depth side face
    isoPoly(ctx, [bkTL, frTL, frBL, bkBL], '#4a4e54', '#222529', Math.max(1.2, 2.0 * sc));
    // Top beveled roof face
    isoPoly(ctx, [bkTL, bkTR, frTR, frTL], '#5a5f66', '#222529', Math.max(1.2, 2.0 * sc));
    // Front dark charcoal bezel
    isoPoly(ctx, [frTL, frTR, frBR, frBL], '#32363b', '#1b1d20', Math.max(1.4, 2.2 * sc));

    // Inner sky-blue screen inset cleanly inside bezel
    const mX = 11 * sc, mY = 10 * sc;
    const scrTL = [frTL[0] + mX, frTL[1] + mY - mX * 0.5];
    const scrTR = [frTR[0] - mX, frTR[1] + mY + mX * 0.5];
    const scrBR = [frBR[0] - mX, frBR[1] - mY + mX * 0.5];
    const scrBL = [frBL[0] + mX, frBL[1] - mY - mX * 0.5];

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(scrTL[0], scrTL[1]);
    ctx.lineTo(scrTR[0], scrTR[1]);
    ctx.lineTo(scrBR[0], scrBR[1]);
    ctx.lineTo(scrBL[0], scrBL[1]);
    ctx.closePath();
    const scrGrad = ctx.createLinearGradient(scrTL[0], scrTR[1], scrBR[0], scrBL[1]);
    scrGrad.addColorStop(0, '#96dcff');
    scrGrad.addColorStop(1, '#55a6e6');
    ctx.fillStyle = scrGrad;
    ctx.fill();
    ctx.strokeStyle = '#205278';
    ctx.lineWidth = Math.max(1.1, 1.6 * sc);
    ctx.stroke();
    ctx.clip();

    // Authentic SWF wooden vegetable crate (game_asset:301) centered-left
    const cx = (scrTL[0] + scrBR[0]) * 0.5;
    const cy = (scrTL[1] + scrBR[1]) * 0.5;
    if (sprites.ingredientCrate) {
      const cr = sprites.ingredientCrate;
      const ch = 56 * sc;
      const cw = ch * (cr.w / Math.max(1, cr.h));
      ctx.drawImage(cr.cv, cx - 26 * sc - cw * 0.5, cy + 4 * sc - ch * 0.5, cw, ch);
    }

    // Skewed Playfish Huggable text & green CLICK HERE badge cleanly padded inside screen
    ctx.save();
    ctx.translate(cx, cy);
    ctx.transform(1, -0.5, 0, 1, 0, 0);
    if (S && S.text) {
      S.text(ctx, 'Ingredient sale!', 0, -34 * sc, {
        size: Math.max(8, 15.5 * sc),
        color: '#ffffff',
        stroke: '#1d4d73',
        strokeWidth: Math.max(1.4, 3.0 * sc),
      });
      ctx.fillStyle = '#5bb82f';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, 1.6 * sc);
      ctx.beginPath();
      ctx.roundRect(14 * sc, -12 * sc, 66 * sc, 18 * sc, 4 * sc);
      ctx.fill();
      ctx.stroke();
      S.text(ctx, 'CLICK HERE!', 47 * sc, -3 * sc, {
        size: Math.max(6, 9.5 * sc),
        color: '#ffffff',
        stroke: '#255211',
        strokeWidth: Math.max(1.1, 2.0 * sc),
      });
      S.text(ctx, 'up to 50% off on cash', 0, 23 * sc, {
        size: Math.max(7, 11.8 * sc),
        color: '#ffffff',
        stroke: '#1d4d73',
        strokeWidth: Math.max(1.3, 2.5 * sc),
      });
      S.text(ctx, 'ingredients!', 0, 38 * sc, {
        size: Math.max(7, 11.8 * sc),
        color: '#ffffff',
        stroke: '#1d4d73',
        strokeWidth: Math.max(1.3, 2.5 * sc),
      });
    }
    ctx.restore();
    ctx.restore();
  }

  function drawSaleYardSign(ctx, toScreen, vs) {
    const unlocked = !!window.RC_SIM?.sim?.state?.outsideAreaUnlocked;
    const s = getSaleSignAnchor();
    if (unlocked) {
      // Unlocked Outside Area: warm stone patio terrace on the front-left lawn
      const { h } = getRoomDims();
      const ox = -h * 40 - 115;
      const oy = h * 20 + 25;
      const pt = (a, b) => toScreen(ox + a * 36 - b * 36, oy + a * 18 + b * 18);
      const patio = [pt(0, 0), pt(3.2, 0), pt(3.2, 2.4), pt(0, 2.4)];
      isoPoly(ctx, patio, '#e8d5b8', '#9e8462', Math.max(1.2, 2 * vs));
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 102, 70, 0.32)';
      ctx.lineWidth = Math.max(0.8, 1.1 * vs);
      for (let i = 1; i < 4; i++) {
        const [a1, b1] = pt(i * 0.8, 0), [a2, b2] = pt(i * 0.8, 2.4);
        ctx.beginPath(); ctx.moveTo(a1, b1); ctx.lineTo(a2, b2); ctx.stroke();
      }
      for (let j = 1; j < 3; j++) {
        const [a1, b1] = pt(0, j * 0.8), [a2, b2] = pt(3.2, j * 0.8);
        ctx.beginPath(); ctx.moveTo(a1, b1); ctx.lineTo(a2, b2); ctx.stroke();
      }
      ctx.restore();
      return;
    }
    const [sx, sy] = toScreen(s.x, s.y);
    const sc = s.scale * vs;
    const S = window.RC_SWF;

    if (sprites.outsideAreaSign && sprites.outsideAreaSign.cv) {
      const spr = sprites.outsideAreaSign;
      const dw = spr.w * sc;
      const dh = spr.h * sc;
      ctx.drawImage(spr.cv, sx - dw * 0.5, sy - dh * 0.9, dw, dh);
      return;
    }

    ctx.save();
    // Ground shadow
    ctx.fillStyle = 'rgba(40, 85, 20, 0.35)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2 * sc, 30 * sc, 11 * sc, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Two wooden stakes
    ctx.fillStyle = '#8b5a2b';
    ctx.strokeStyle = '#4f3114';
    ctx.lineWidth = Math.max(1, 1.8 * sc);
    ctx.fillRect(sx - 16 * sc, sy - 20 * sc, 6 * sc, 22 * sc);
    ctx.strokeRect(sx - 16 * sc, sy - 20 * sc, 6 * sc, 22 * sc);
    ctx.fillRect(sx + 10 * sc, sy - 24 * sc, 6 * sc, 22 * sc);
    ctx.strokeRect(sx + 10 * sc, sy - 24 * sc, 6 * sc, 22 * sc);

    // Isometric-tilted red sign board
    ctx.translate(sx, sy - 34 * sc);
    ctx.transform(1, -0.24, 0, 1, 0, 0);
    ctx.fillStyle = '#d92128';
    ctx.strokeStyle = '#7a0e13';
    ctx.lineWidth = Math.max(1.5, 2.8 * sc);
    ctx.beginPath();
    ctx.roundRect(-36 * sc, -18 * sc, 72 * sc, 36 * sc, 6 * sc);
    ctx.fill();
    ctx.stroke();

    // Inner cream accent border
    ctx.strokeStyle = '#ffd966';
    ctx.lineWidth = Math.max(1, 1.8 * sc);
    ctx.beginPath();
    ctx.roundRect(-31 * sc, -13 * sc, 62 * sc, 26 * sc, 4 * sc);
    ctx.stroke();

    if (S && S.text) {
      S.text(ctx, 'ON SALE', 0, 1 * sc, {
        size: Math.max(8, 15 * sc),
        color: '#ffffff',
        stroke: '#6e0d12',
        strokeWidth: Math.max(1.8, 3.2 * sc),
      });
    }
    ctx.restore();
  }

  // Compute interactive screen hit regions & landmark screen points using exact RCView math
  function computeRegions() {
    const { toScreen, vs } = getViewTransform();

    // Vendor stall hit box
    const v = WORLD_ANCHORS.vendor;
    const [vx, vy] = toScreen(v.x, v.y);
    const vsc = v.scale * vs;
    const vw = (sprites.ingredientsStand ? sprites.ingredientsStand.w : 273) * vsc;
    const vh = (sprites.ingredientsStand ? sprites.ingredientsStand.h : 208) * vsc;
    const vendorRect = {
      x: vx - vw * 0.56,
      y: vy - vh * 0.86,
      w: vw,
      h: vh,
    };

    // Billboard hit box
    const b = WORLD_ANCHORS.billboard;
    const [bx, by] = toScreen(b.x, b.y);
    const bsc = b.scale * vs;
    const bw = (sprites.restaurantBillboard ? sprites.restaurantBillboard.w : 251) * bsc;
    const bh = (sprites.restaurantBillboard ? sprites.restaurantBillboard.h : 366) * bsc;
    const billboardRect = {
      x: bx - bw * 0.5,
      y: by - bh * 0.88,
      w: bw,
      h: bh,
    };

    // Original OutsideAreaSign (ON SALE) yard sign hit box (disabled once unlocked)
    const s = getSaleSignAnchor();
    const [sx, sy] = toScreen(s.x, s.y);
    const ssc = s.scale * vs;
    const sw = (sprites.outsideAreaSign ? sprites.outsideAreaSign.w : 52) * ssc;
    const sh = (sprites.outsideAreaSign ? sprites.outsideAreaSign.h : 84) * ssc;
    const saleSignRect = window.RC_SIM?.sim?.state?.outsideAreaUnlocked
      ? { x: -9999, y: -9999, w: 0, h: 0 }
      : { x: sx - sw * 0.5, y: sy - sh * 0.9, w: sw, h: sh };

    // Garden bed polygon
    const gcfg = getGardenAnchor();
    const gpt = (a, b2) => toScreen(
      gcfg.ox + a * gcfg.u[0] + b2 * gcfg.v[0],
      gcfg.oy + a * gcfg.u[1] + b2 * gcfg.v[1]
    );
    const gardenPoly = [
      gpt(0, 0),
      gpt(gcfg.size, 0),
      gpt(gcfg.size, gcfg.size),
      gpt(0, gcfg.size),
    ];
    const [gx, gy] = gpt(gcfg.size * 0.5, gcfg.size * 0.5);

    const tb = WORLD_ANCHORS.trashBin;
    const [tbx, tby] = toScreen(tb.x, tb.y);

    const flowerBeds = {};
    for (const fb of WORLD_ANCHORS.flowerBeds) {
      const [fx, fy] = toScreen(fb.x, fb.y);
      flowerBeds[fb.id] = { x: fx, y: fy, wx: fb.x, wy: fb.y };
    }

    const trees = {};
    for (const tr of WORLD_ANCHORS.trees) {
      const [tx, ty] = toScreen(tr.x, tr.y);
      trees[tr.id] = { x: tx, y: ty, wx: tr.x, wy: tr.y };
    }

    return {
      vendorRect,
      billboardRect,
      saleSignRect,
      gardenPoly,
      points: {
        vendor: { x: vx, y: vy, wx: v.x, wy: v.y },
        billboard: { x: bx, y: by, wx: b.x, wy: b.y },
        saleSign: { x: sx, y: sy, wx: s.x, wy: s.y },
        trashBin: { x: tbx, y: tby, wx: tb.x, wy: tb.y },
        garden: {
          x: gx,
          y: gy,
          wx: gcfg.ox + 1.1 * gcfg.u[0] + 1.1 * gcfg.v[0],
          wy: gcfg.oy + 1.1 * gcfg.u[1] + 1.1 * gcfg.v[1],
        },
        flowerBeds,
        trees,
      },
    };
  }

  function inRect(x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  function hitTest(clientX, clientY) {
    if (window.RC_STREET_VIEW?.isOpen?.() || window.RC_MODE === 'outdoor') return null;
    const { vendorRect, billboardRect, saleSignRect, gardenPoly } = computeRegions();
    if (inRect(clientX, clientY, saleSignRect)) return 'sale_sign';
    if (inRect(clientX, clientY, billboardRect)) return 'billboard';
    if (inRect(clientX, clientY, vendorRect)) return 'vendor';
    if (pointInPoly(clientX, clientY, gardenPoly)) return 'garden';
    return null;
  }

  function getScreenPoints() {
    return computeRegions().points;
  }

  // Non-blocking click listener on #c (click vs drag: dist < 6px on pointerup)
  let downPt = null;
  function attachCanvasClicks() {
    const mainCanvas = document.getElementById('c');
    if (!mainCanvas) {
      setTimeout(attachCanvasClicks, 200);
      return;
    }
    mainCanvas.addEventListener('pointermove', (e) => {
      const pIdx = hitTestGardenPlot(e.clientX, e.clientY);
      hoveredPlotIdx = pIdx;
    });
    mainCanvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      downPt = { x: e.clientX, y: e.clientY };
    });
    mainCanvas.addEventListener('pointerup', (e) => {
      if (!downPt || e.button !== 0) return;
      const dist = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
      downPt = null;
      if (dist >= 6) return;
      const plotIdx = hitTestGardenPlot(e.clientX, e.clientY);
      if (plotIdx >= 0) {
        handleGardenPlotClick(plotIdx);
        return;
      }
      const hit = hitTest(e.clientX, e.clientY);
      if (!hit) return;
      if (hit === 'vendor') {
        window.RC_ING_SHOP?.open?.();
      } else if (hit === 'sale_sign') {
        openOutsideAreaModal();
      } else if (hit === 'billboard') {
        if (window.RC_FURN?.open) window.RC_FURN.open('cash');
        else window.RC_ING_SHOP?.open?.();
      } else if (hit === 'garden') {
        // Clicked garden border/soil between plots: open seed UI for first empty plot
        const emptyIdx = gardenState.plots.findIndex((_, i) => isPlotUnlocked(i) && !gardenState.plots[i].crop);
        handleGardenPlotClick(emptyIdx >= 0 ? emptyIdx : 0);
      }
    });
  }

  // ---- SWF Canvas Modal for Outside Area ("ON SALE") ----
  let oaModal = null;
  let oaMsg = '';
  let oaHits = [];

  function closeOutsideAreaModal() {
    if (!oaModal) return;
    oaModal.style.display = 'none';
    oaHits = [];
    window.RC_SWF?.syncTutVisibility?.();
  }

  function renderOutsideAreaModal() {
    if (!oaModal || oaModal.style.display === 'none') return;
    const S = window.RC_SWF;
    if (!S) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const vw = window.innerWidth, vh = window.innerHeight;
    oaModal.width = Math.round(vw * dpr);
    oaModal.height = Math.round(vh * dpr);
    const ctx = oaModal.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    oaHits = [];

    // Dim backdrop
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fillRect(0, 0, vw, vh);

    const pw = Math.min(440, vw - 28);
    const ph = 300;
    const px = Math.round((vw - pw) / 2);
    const py = Math.round((vh - ph) / 2);

    // Playfish rounded card frame + golden header
    ctx.save();
    ctx.fillStyle = '#fff9eb';
    ctx.strokeStyle = '#6c4923';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 16);
    ctx.fill();
    ctx.stroke();

    const hg = ctx.createLinearGradient(px, py, px, py + 48);
    hg.addColorStop(0, '#ffd454');
    hg.addColorStop(1, '#e69b1e');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.roundRect(px + 2, py + 2, pw - 4, 46, [13, 13, 0, 0]);
    ctx.fill();
    ctx.restore();

    S.text(ctx, 'Outside Area - ON SALE!', px + pw / 2, py + 25, {
      size: 20, color: '#ffffff', stroke: '#5a3208', strokeWidth: 3.5,
    });

    // Close button (X)
    const cx = px + pw - 24, cy = py + 24;
    ctx.save();
    ctx.fillStyle = '#d9322c';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    S.text(ctx, 'X', cx, cy + 1, { size: 14, color: '#ffffff', stroke: '#5c0c08', strokeWidth: 2 });
    oaHits.push({ x: cx - 18, y: cy - 18, w: 36, h: 36, fn: closeOutsideAreaModal });

    // OutsideAreaSign sprite preview
    if (sprites.outsideAreaSign && sprites.outsideAreaSign.cv) {
      S.drawFit(ctx, sprites.outsideAreaSign, px + 74, py + 132, 76, 108);
    }

    const sim = window.RC_SIM?.sim;
    const info = sim?.outsideAreaInfo ? sim.outsideAreaInfo() : { unlocked: false, needLevel: 5, cost: 2000, level: 1, coins: 0 };
    const lvlOk = info.level >= info.needLevel;
    const coinOk = info.coins >= info.cost;

    S.text(ctx, 'Unlock Outdoor Patio Area!', px + 260, py + 90, {
      size: 16, color: '#4a2b0f', stroke: '#ffffff', strokeWidth: 2,
    });
    S.text(ctx, 'Expands your front lawn & +2 Popularity', px + 260, py + 114, {
      size: 12, color: '#6b4c2e', stroke: null, strokeWidth: 0,
    });

    S.text(ctx, `Required Level: ${info.needLevel} (You: Lv ${info.level})`, px + 260, py + 148, {
      size: 14, color: lvlOk ? '#2a8c2a' : '#c92a2a', stroke: '#ffffff', strokeWidth: 2,
    });
    S.text(ctx, `Price: ${info.cost.toLocaleString()} Coins`, px + 260, py + 174, {
      size: 15, color: coinOk ? '#2a8c2a' : '#c92a2a', stroke: '#ffffff', strokeWidth: 2,
    });

    if (oaMsg) {
      S.text(ctx, oaMsg, px + pw / 2, py + 206, {
        size: 13, color: '#c92a2a', stroke: '#ffffff', strokeWidth: 2,
      });
    }

    // Buy button
    const bw = 180, bh = 42;
    const bx = px + pw / 2 - bw / 2, by = py + ph - 62;
    const canBuy = !info.unlocked && lvlOk && coinOk;
    ctx.save();
    ctx.fillStyle = canBuy ? '#52b82a' : '#a8a8a8';
    ctx.strokeStyle = canBuy ? '#286411' : '#666666';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 10);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const btnLabel = info.unlocked ? 'Unlocked!' : (!lvlOk ? `Unlocks at Lv ${info.needLevel}` : `Buy (${info.cost})`);
    S.text(ctx, btnLabel, bx + bw / 2, by + bh / 2 + 1, {
      size: 15, color: '#ffffff', stroke: canBuy ? '#1d4c0b' : '#444444', strokeWidth: 2.5,
    });
    oaHits.push({
      x: bx, y: by, w: bw, h: bh,
      fn: () => {
        if (!sim || typeof sim.buyOutsideArea !== 'function') return;
        const res = sim.buyOutsideArea();
        if (res.ok) {
          oaMsg = '';
          lastWorldKey = '';
          closeOutsideAreaModal();
          window.RC_SIM?.save?.();
        } else if (res.reason === 'level_too_low') {
          oaMsg = `Reach Level ${res.needLevel} to unlock Outside Area!`;
          renderOutsideAreaModal();
        } else {
          oaMsg = `Need ${info.cost.toLocaleString()} Coins!`;
          renderOutsideAreaModal();
        }
      },
    });
  }

  function openOutsideAreaModal() {
    window.RC_SWF?.closeOtherModals?.('RC_OUTSIDE_MODAL');
    oaMsg = '';
    if (!oaModal) {
      oaModal = document.createElement('canvas');
      oaModal.id = 'rc-outside-modal';
      oaModal.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:68;display:none;cursor:pointer;';
      oaModal.addEventListener('click', (e) => {
        const r = oaModal.getBoundingClientRect();
        const mx = e.clientX - r.left, my = e.clientY - r.top;
        for (let i = oaHits.length - 1; i >= 0; i--) {
          const h = oaHits[i];
          if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) {
            e.stopPropagation();
            h.fn();
            return;
          }
        }
      });
      document.body.appendChild(oaModal);
    }
    oaModal.style.display = 'block';
    window.RC_SWF?.syncTutVisibility?.(true);
    renderOutsideAreaModal();
  }

  window.RC_OUTSIDE_MODAL = {
    open: openOutsideAreaModal,
    close: closeOutsideAreaModal,
    isOpen: () => !!(oaModal && oaModal.style.display !== 'none'),
  };

  // ---- Animated Street Pedestrians walking along the sidewalk ----
  const PEDESTRIANS = [
    { x: -560, dir: 1, speed: 34, lane: -34, seed: 101, role: 'customer', phase: 0.4, pauseUntil: 0 },
    { x: -240, dir: -1, speed: 30, lane: -46, seed: 205, role: 'customer', phase: 1.7, pauseUntil: 0 },
    { x: 60,   dir: 1, speed: 28, lane: -32, seed: 309, role: 'customer', phase: 3.1, pauseUntil: 0 },
    { x: 290,  dir: -1, speed: 36, lane: -48, seed: 412, role: 'customer', phase: 4.5, pauseUntil: 0 },
    { x: 520,  dir: -1, speed: 31, lane: -36, seed: 518, role: 'customer', phase: 2.2, pauseUntil: 0 },
    { x: -410, dir: 1, speed: 26, lane: -222, seed: 624, role: 'customer', phase: 0.9, pauseUntil: 0 },
  ];
  let lastPedT = performance.now();

  function drawPedestrian(ctx, toScreen, vs, av, p, now) {
    const wy = -0.5 * p.x + p.lane;
    const [sx, sy] = toScreen(p.x, wy);
    if (sx < -60 || sx > W + 60 || sy < -80 || sy > H + 80) return;

    const walking = now >= p.pauseUntil;
    const bob = walking ? Math.abs(Math.sin(Math.PI * p.phase)) * 2.0 * vs : 0;

    // Ground shadow
    ctx.save();
    ctx.fillStyle = 'rgba(40, 32, 24, 0.28)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2 * vs, 13 * vs, 5.5 * vs, 0, 0, Math.PI * 2);
    ctx.fill();

    // Isometric avatar sprite (dir 5 = NE up-right along sidewalk, dir 1 = SW down-left)
    // Size 98 * vs matches actors.js (w = 98 * k, h = 98 * k) so pedestrians match indoor characters 1:1
    const faceDir = p.dir > 0 ? 5 : 1;
    let spr = null;
    if (av) {
      const posed = typeof av.posed === 'function'
        ? av.posed(p.role, p.seed, walking ? 'walk' : 'idle', p.phase, faceDir)
        : null;
      if (posed) {
        spr = posed;
        p._lastSpr = posed;
        p._lastFaceDir = faceDir;
      } else if (p._lastSpr && p._lastFaceDir === faceDir) {
        spr = p._lastSpr;
      } else if (typeof av.sprite === 'function') {
        spr = av.sprite(p.role, p.seed, undefined, null, '', false, { dir: faceDir });
        if (spr) {
          p._lastSpr = spr;
          p._lastFaceDir = faceDir;
        }
      }
    }
    if (spr) {
      const size = 98 * vs;
      ctx.translate(sx, sy - bob);
      ctx.drawImage(spr, -size / 2, -size * 0.86, size, size);
    } else {
      // Fallback capsule while avatar atlas warms up
      ctx.fillStyle = '#4f86c6';
      ctx.beginPath();
      ctx.roundRect(sx - 7 * vs, sy - 26 * vs - bob, 14 * vs, 24 * vs, 6 * vs);
      ctx.fill();
      ctx.fillStyle = '#f5cfa0';
      ctx.beginPath();
      ctx.arc(sx, sy - 32 * vs - bob, 7.5 * vs, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function updateAndDrawPedestrians(ctx, toScreen, vs, now) {
    const dt = Math.min(0.1, Math.max(0, (now - lastPedT) / 1000));
    lastPedT = now;
    const av = window.RC_AVATAR;

    // Update positions
    for (const p of PEDESTRIANS) {
      if (now < p.pauseUntil) continue;
      p.x += p.dir * p.speed * dt;
      p.phase += (p.speed / 28) * dt * 1.15;
      // Occasionally pause briefly near the ingredient vendor stall (x ~ 115..145)
      if (p.lane > -100 && Math.abs(p.x - 128) < 2.2 && Math.random() < 0.03) {
        p.pauseUntil = now + 2200 + Math.random() * 1800;
      }
      if (p.x > 740) { p.x = 740; p.dir = -1; }
      if (p.x < -760) { p.x = -760; p.dir = 1; }
    }

    // Depth-sort pedestrians and sidewalk props back-to-front by world y
    const drawList = [
      { wy: WORLD_ANCHORS.trashBin.y, draw: () => drawOutdoorTrashBin(ctx, toScreen, vs) },
      { wy: WORLD_ANCHORS.vendor.y, draw: () => drawVendorStall(ctx, toScreen, vs) },
      { wy: WORLD_ANCHORS.billboard.y + 28, draw: () => drawTvBillboard(ctx, toScreen, vs) },
    ];
    for (const fh of WORLD_ANCHORS.fireHydrants) {
      drawList.push({
        wy: fh.y,
        draw: () => {
          if (!sprites.fireHydrant) return;
          const [fx, fy] = toScreen(fh.x, fh.y);
          const sc = fh.scale * vs;
          const dw = sprites.fireHydrant.w * sc;
          const dh = sprites.fireHydrant.h * sc;
          ctx.drawImage(sprites.fireHydrant.cv, fx - dw * 0.5, fy - dh * 0.88, dw, dh);
        },
      });
    }
    for (const p of PEDESTRIANS) {
      drawList.push({
        wy: -0.5 * p.x + p.lane,
        draw: () => drawPedestrian(ctx, toScreen, vs, av, p, now),
      });
    }
    drawList.sort((a, b) => a.wy - b.wy);
    for (const item of drawList) item.draw();
  }

  // ---- White 3D Isometric Wall Thickness Cap & Doorway Upper Lintel ----
  const wallSpriteCache = new Map();
  function getActiveWallSprite() {
    const st = window.RC_SIM?.sim?.state;
    const cls = (st && (st.skin?.wall || st.wall)) || 'Wall2';
    if (wallSpriteCache.has(cls)) return wallSpriteCache.get(cls);
    const S = window.RC_SWF;
    if (!S || typeof S.sprite !== 'function') return null;
    const spr = S.sprite(cls, 0, 1.0);
    if (spr && spr.cv && spr.w > 0 && spr.h > 0) {
      wallSpriteCache.set(cls, spr);
      return spr;
    }
    return null;
  }

  function drawWallThicknessAndDoorLintels(ctx, toScreen, vs) {
    const { w: TW, h: TH } = getRoomDims();
    const WALL_TOP_Y = -117;
    const THK_X = 9.5;
    const THK_Y = 4.75;

    // 1) Gambar lintel dinding atas tepat di atas kusen pintu (karena tile Wall di belakang pintu dilubangi
    //    agar saat pintu terbuka tembus melihat jalan/trotoar & pejalan kaki di luar).
    const st = window.RC_SIM?.sim?.state;
    const items = Array.isArray(st?.items) ? st.items : [];
    const wallCls = (st && (st.skin?.wall || st.wall)) || 'Wall2';
    const isWall2 = (wallCls === 'Wall2');
    const wallSpr = getActiveWallSprite();
    for (const it of items) {
      if (!it || !it.name || /outdoor/i.test(it.name) || !/door/i.test(it.name)) continue;
      const rightWall = (it.y === 0 && it.x !== 0);
      const tx = (it.x - it.y) * 40;
      const ty = (it.x + it.y) * 20;
      const lintelH = 26; // strip dinding di atas bingkai pintu (Wall tinggi 117, bingkai pintu ~94)
      ctx.save();
      ctx.beginPath();
      if (!rightWall) {
        // Dinding kiri: dari (tx+40, ty-117) ke (tx, ty-97)
        const p0 = toScreen(tx + 40, ty + WALL_TOP_Y);
        const p1 = toScreen(tx, ty + WALL_TOP_Y + 20);
        const p2 = toScreen(tx, ty + WALL_TOP_Y + 20 + lintelH);
        const p3 = toScreen(tx + 40, ty + WALL_TOP_Y + lintelH);
        ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]);
        ctx.closePath();
        ctx.clip();
        if (isWall2) {
          ctx.fillStyle = '#f7f7f5';
          ctx.fill();
        } else if (wallSpr) {
          const [sx, sy] = toScreen(tx, ty + WALL_TOP_Y);
          ctx.drawImage(wallSpr.cv, sx, sy, wallSpr.w * vs, wallSpr.h * vs);
        } else {
          ctx.fillStyle = '#8b5e34';
          ctx.fill();
        }
      } else {
        // Dinding kanan: dari (tx+40, ty-117) ke (tx+80, ty-97)
        const p0 = toScreen(tx + 40, ty + WALL_TOP_Y);
        const p1 = toScreen(tx + 80, ty + WALL_TOP_Y + 20);
        const p2 = toScreen(tx + 80, ty + WALL_TOP_Y + 20 + lintelH);
        const p3 = toScreen(tx + 40, ty + WALL_TOP_Y + lintelH);
        ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]);
        ctx.closePath();
        ctx.clip();
        if (isWall2) {
          ctx.fillStyle = '#f7f7f5';
          ctx.fill();
        } else if (wallSpr) {
          const [sx, sy] = toScreen(tx + 80, ty + WALL_TOP_Y);
          ctx.translate(sx, sy);
          ctx.scale(-1, 1);
          ctx.drawImage(wallSpr.cv, 0, 0, wallSpr.w * vs, wallSpr.h * vs);
        } else {
          ctx.fillStyle = '#8b5e34';
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 2) Outline / ketebalan tembok 3D putih isometrik (top cap + front end-caps seperti RC original)
    const backInTop = toScreen(40, WALL_TOP_Y);
    const backOutTop = toScreen(40, WALL_TOP_Y - THK_Y * 2);

    const flX = 40 - TH * 40;
    const flY = TH * 20;
    const flInTop = toScreen(flX, flY + WALL_TOP_Y);
    const flOutTop = toScreen(flX - THK_X, flY + WALL_TOP_Y - THK_Y);
    const flInBot = toScreen(flX, flY);
    const flOutBot = toScreen(flX - THK_X, flY - THK_Y);

    const frX = 40 + TW * 40;
    const frY = TW * 20;
    const frInTop = toScreen(frX, frY + WALL_TOP_Y);
    const frOutTop = toScreen(frX + THK_X, frY + WALL_TOP_Y - THK_Y);
    const frInBot = toScreen(frX, frY);
    const frOutBot = toScreen(frX + THK_X, frY - THK_Y);

    const lw = Math.max(1, 1.45 * vs);
    const edgeCol = '#8a857d';

    // End-cap vertikal kiri depan (sisi terpotong tembok kiri)
    isoPoly(ctx, [flInTop, flOutTop, flOutBot, flInBot], '#e8e6e1', edgeCol, lw);
    // End-cap vertikal kanan depan (sisi terpotong tembok kanan)
    isoPoly(ctx, [frInTop, frOutTop, frOutBot, frInBot], '#dbd8d1', edgeCol, lw);
    // Top cap putih tembok kiri
    isoPoly(ctx, [backInTop, flInTop, flOutTop, backOutTop], '#f8f8f5', edgeCol, lw);
    // Top cap putih tembok kanan
    isoPoly(ctx, [backInTop, backOutTop, frOutTop, frInTop], '#f8f8f5', edgeCol, lw);

    // Highlight tipis di tepi atas dalam supaya menyatu tajam dengan wallpaper
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = Math.max(1, 1.2 * vs);
    ctx.beginPath();
    ctx.moveTo(flInTop[0], flInTop[1]);
    ctx.lineTo(backInTop[0], backInTop[1]);
    ctx.lineTo(frInTop[0], frInTop[1]);
    ctx.stroke();
    ctx.restore();
  }

  // ---- Ambient Floating Leaves & Pollen Motes near lawn/trees ----
  const AMBIENT_MOTES = [
    // Bottom-left lawn & tree cluster
    { bx: -560, by: 280, x: -560, y: 280, dx: 9,  dy: 5,  r: 2.2, kind: 'pollen', phase: 0.2, freq: 1.1 },
    { bx: -510, by: 345, x: -510, y: 345, dx: 11, dy: 4,  r: 3.8, kind: 'leaf',   phase: 1.4, freq: 0.9, color: 'rgba(130, 194, 72, 0.56)' },
    { bx: -465, by: 385, x: -465, y: 385, dx: 7,  dy: 6,  r: 1.8, kind: 'pollen', phase: 2.6, freq: 1.3 },
    { bx: -410, by: 325, x: -410, y: 325, dx: 12, dy: 5,  r: 3.4, kind: 'leaf',   phase: 3.9, freq: 0.85, color: 'rgba(168, 212, 92, 0.52)' },
    { bx: -345, by: 270, x: -345, y: 270, dx: 8,  dy: 4,  r: 2.0, kind: 'pollen', phase: 5.1, freq: 1.2 },
    { bx: -290, by: 165, x: -290, y: 165, dx: 10, dy: 4,  r: 1.9, kind: 'pollen', phase: 0.8, freq: 1.0 },
    { bx: -495, by: 235, x: -495, y: 235, dx: 10, dy: 5,  r: 3.2, kind: 'leaf',   phase: 2.1, freq: 0.78, color: 'rgba(232, 206, 98, 0.50)' },
    // Bottom-right lawn & tree cluster
    { bx: 455,  by: 345, x: 455,  y: 345, dx: 10, dy: 5,  r: 3.6, kind: 'leaf',   phase: 1.1, freq: 0.88, color: 'rgba(130, 194, 72, 0.55)' },
    { bx: 515,  by: 275, x: 515,  y: 275, dx: 8,  dy: 4,  r: 2.1, kind: 'pollen', phase: 2.9, freq: 1.25 },
    { bx: 555,  by: 225, x: 555,  y: 225, dx: 9,  dy: 5,  r: 1.7, kind: 'pollen', phase: 4.3, freq: 1.15 },
    { bx: 480,  by: 410, x: 480,  y: 410, dx: 11, dy: 6,  r: 3.5, kind: 'leaf',   phase: 5.6, freq: 0.82, color: 'rgba(168, 212, 92, 0.50)' },
    { bx: 430,  by: 290, x: 430,  y: 290, dx: 7,  dy: 4,  r: 2.0, kind: 'pollen', phase: 0.5, freq: 1.05 },
    // Upper garden edge
    { bx: 340,  by: 20,  x: 340,  y: 20,  dx: 9,  dy: 4,  r: 1.8, kind: 'pollen', phase: 3.3, freq: 1.2 },
    { bx: 415,  by: 130, x: 415,  y: 130, dx: 11, dy: 4,  r: 3.1, kind: 'leaf',   phase: 4.8, freq: 0.92, color: 'rgba(232, 206, 98, 0.48)' },
  ];
  let lastMoteT = performance.now();

  function updateAndDrawMotes(ctx, toScreen, vs, now) {
    const dt = Math.min(0.1, Math.max(0, (now - lastMoteT) / 1000));
    lastMoteT = now;

    ctx.save();
    for (const m of AMBIENT_MOTES) {
      m.phase += dt * m.freq;
      m.x += m.dx * dt + Math.sin(m.phase * 1.1) * 4 * dt;
      m.y += m.dy * dt + Math.cos(m.phase) * 3.5 * dt;
      // Wrap gently back to home cluster bounds
      if (m.x - m.bx > 95 || m.y - m.by > 70) {
        m.x = m.bx - 35;
        m.y = m.by - 20;
      }

      const [sx, sy] = toScreen(m.x, m.y);
      if (sx < -16 || sx > W + 16 || sy < -16 || sy > H + 16) continue;
      const lift = (14 + Math.sin(m.phase * 0.9) * 8) * vs;

      if (m.kind === 'pollen') {
        const alpha = 0.26 + 0.16 * (0.5 + 0.5 * Math.sin(m.phase * 1.5));
        ctx.fillStyle = `rgba(255, 249, 196, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy - lift, Math.max(1.1, m.r * vs), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.ellipse(
          sx,
          sy - lift,
          Math.max(1.8, m.r * vs),
          Math.max(0.9, m.r * 0.48 * vs),
          Math.sin(m.phase) * 0.9 + 0.4,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Offscreen cache for static world background so animating pedestrians costs near-zero CPU
  const staticCv = document.createElement('canvas');
  const sg = staticCv.getContext('2d');
  let lastWorldKey = '';
  let lastPedDraw = 0;

  function renderStaticWorld(toScreen, vs) {
    staticCv.width = cv.width;
    staticCv.height = cv.height;
    sg.setTransform(DPR, 0, 0, DPR, 0, 0);

    // Bright original RC grass lawn
    sg.fillStyle = '#8ad146';
    sg.fillRect(0, 0, W, H);
    if (window.RC_MODE === 'outdoor') return;

    // Far sidewalk on opposite side of road with authentic running-bond brick pavers & curb
    const farSw = [
      toScreen(-2400, 956),
      toScreen(1600, -1044),
      toScreen(1600, -992),
      toScreen(-2400, 1008),
    ];
    isoPoly(sg, farSw, '#dfadaf');
    sg.save();
    sg.beginPath();
    sg.moveTo(farSw[0][0], farSw[0][1]);
    for (let i = 1; i < farSw.length; i++) sg.lineTo(farSw[i][0], farSw[i][1]);
    sg.closePath();
    sg.clip();
    const fPt = (wx, off) => toScreen(wx, -0.5 * wx + off);
    sg.strokeStyle = 'rgba(162, 108, 108, 0.32)';
    sg.lineWidth = Math.max(0.8, 1.1 * vs);
    for (let r = 1; r < 3; r++) {
      const off = -244 + r * 17;
      const [a1, a2] = fPt(-2400, off);
      const [b1, b2] = fPt(1600, off);
      sg.beginPath(); sg.moveTo(a1, a2); sg.lineTo(b1, b2); sg.stroke();
    }
    sg.beginPath();
    for (let r = 0; r < 3; r++) {
      const o0 = -244 + r * 17, o1 = o0 + 17;
      const stag = (r % 2) * 22;
      for (let col = -56; col <= 38; col++) {
        const bx = col * 44 + stag;
        const [ax, ay] = fPt(bx, o0);
        const [ex, ey] = fPt(bx + 17, o1);
        sg.moveTo(ax, ay); sg.lineTo(ex, ey);
      }
    }
    sg.stroke();
    sg.restore();
    // Crisp concrete curb lip on far sidewalk edge
    const farCurb = [
      toScreen(-2400, 1002),
      toScreen(1600, -998),
      toScreen(1600, -992),
      toScreen(-2400, 1008),
    ];
    isoPoly(sg, farCurb, '#dcd4ce', '#9c938d', Math.max(0.8, 1.15 * vs));

    // Isometric road along top-left (slope -0.5, snug to sidewalk & restaurant)
    const roadPts = [
      toScreen(-2400, 1008),
      toScreen(1600, -992),
      toScreen(1600, -882),
      toScreen(-2400, 1118),
    ];
    isoPoly(sg, roadPts, '#95989e');

    // Road center lane dashes (midpoint y = -0.5*x - 137)
    const [r1x, r1y] = toScreen(-2400, 1063);
    const [r2x, r2y] = toScreen(1600, -937);
    sg.save();
    sg.strokeStyle = 'rgba(255,255,255,0.55)';
    sg.lineWidth = Math.max(2, 4 * vs);
    sg.setLineDash([22 * vs, 20 * vs]);
    sg.beginPath();
    sg.moveTo(r1x, r1y);
    sg.lineTo(r2x, r2y);
    sg.stroke();
    sg.restore();

    // Warm pink-tan isometric brick sidewalk strip & crisp curb edging
    drawSidewalkAndCurb(sg, toScreen, vs);

    // Road storm drains along far and near curbs
    for (const d of WORLD_ANCHORS.drains) {
      drawStormDrain(sg, toScreen, vs, d.x, d.y);
    }

    // Authentic SWF Grass tufts scattered on the green lawn
    if (sprites.grass) {
      for (const gt of WORLD_ANCHORS.grassTufts) {
        const [gx, gy] = toScreen(gt.x, gt.y);
        const sc = gt.scale * vs;
        const dw = sprites.grass.w * sc;
        const dh = sprites.grass.h * sc;
        sg.drawImage(sprites.grass.cv, gx - dw * 0.5, gy - dh * 0.65, dw, dh);
      }
    }

    // Top-right white-fenced garden bed with authentic GardenPlot sprites
    drawGardenBed(sg, toScreen, vs);

    // Front-left lawn ON SALE yard sign (or unlocked patio)
    drawSaleYardSign(sg, toScreen, vs);

    // Real SWF trees & bushes framing bottom-left & bottom-right lawn
    for (const tr of WORLD_ANCHORS.trees) {
      const [tx, ty] = toScreen(tr.x, tr.y);
      const spr = sprites[tr.key] || null;
      const fallback = tr.key === 'greenBush' ? null : 'tree';
      drawSwfProp(sg, spr, tx, ty, tr.scale * vs, fallback);
    }
  }

  function drawWorld(now) {
    requestAnimationFrame(drawWorld);
    if (document.hidden || window.RC_INTRO?.isOpen?.()) return;
    if (window.RC_STREET_VIEW?.isOpen?.()) {
      if (cv.style.display !== 'none') cv.style.display = 'none';
      return;
    }
    if (cv.style.display !== 'block') cv.style.display = 'block';

    const curDpr = Math.min(2, window.devicePixelRatio || 1);
    if (W !== window.innerWidth || H !== window.innerHeight || DPR !== curDpr) {
      resize();
      lastWorldKey = '';
    }
    const v = window.RCView?.view;
    const gs = window.RC_GARDEN?.state;
    const gSig = gs && Array.isArray(gs.plots) ? gs.plots.map(p => (p?.state || p?.stage || 0)).join(',') : '';
    const st = window.RC_SIM?.sim?.state;
    const extSign = st?.exterior?.sign || '';
    const dimsSig = `${st?.width || 8}x${st?.height || 8}|${st?.outsideAreaUnlocked ? 1 : 0}`;
    const wKey = `${W}|${H}|${DPR}|${spritesReady?1:0}|${window.RC_MODE||''}|${v?v.x.toFixed(2):0}|${v?v.y.toFixed(2):0}|${v?v.s.toFixed(4):1}|${gSig}|${extSign}|${dimsSig}`;
    const { toScreen, vs } = getViewTransform();

    const staticDirty = wKey !== lastWorldKey;
    if (staticDirty) {
      lastWorldKey = wKey;
      renderStaticWorld(toScreen, vs);
    }

    // Throttle pedestrian composite to ~24fps when camera is stationary
    const ts = now || performance.now();
    if (!staticDirty && (ts - lastPedDraw) < 42) return;
    lastPedDraw = ts;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(staticCv, 0, 0);
    if (window.RC_MODE !== 'outdoor') {
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
      updateAndDrawPedestrians(g, toScreen, vs, ts);
      drawGardenDynamic(g, toScreen, vs, ts);
      drawWallThicknessAndDoorLintels(g, toScreen, vs);
      updateAndDrawMotes(g, toScreen, vs, ts);
    }
  }

  window.RC_WORLD_BG = {
    hitTest,
    getScreenPoints,
    openOutsideAreaModal,
    closeOutsideAreaModal,
  };

  attachCanvasClicks();
  setTimeout(loadSprites, 250);
  requestAnimationFrame(drawWorld);
})();
