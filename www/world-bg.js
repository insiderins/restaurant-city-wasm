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

  // World-space anchor coordinates (synced 1:1 with RCView / WebGL #c)
  const WORLD_ANCHORS = {
    vendor: { x: 132, y: -72, scale: 0.54 },
    billboard: { x: -440, y: 128, scale: 0.62 },
    saleSign: { x: -425, y: 268, scale: 1.0 },
    garden: { ox: 260, oy: -65, u: [105, 52.5], v: [100, -50], size: 2.2 },
    drains: [
      { x: -530, y: 118 },
      { x: -30, y: -132 },
      { x: 450, y: -372 },
    ],
    trees: [
      { id: 'tree_bl_pine', key: 'tree1', x: -575, y: 315, scale: 0.68 },
      { id: 'tree_bl_round', key: 'tree2', x: -485, y: 405, scale: 0.78 },
      { id: 'bush_bl', key: 'greenBush', x: -395, y: 390, scale: 0.52 },
      { id: 'bush_br', key: 'greenBush', x: 560, y: 215, scale: 0.52 },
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
      await window.RC_SWF.ensureLibs(['indoor_asset', 'outdoor_asset', 'game_asset']);
      const S = window.RC_SWF;
      sprites = {
        tree1: safeSprite(S, 'Tree1', 0, 1.0) || safeSprite(S, 'PineTree', 0, 1.0),
        tree2: safeSprite(S, 'Tree2', 0, 1.0),
        greenBush: safeSprite(S, 'Bushes', 0, 1.0) || safeSprite(S, 'GreenBush', 0, 1.0),
        ingredientsStand: safeSprite(S, 'IngredientsStand', 0, 1.0),
        ingredientSeller: safeSprite(S, 'IngredientSeller', 0, 1.0),
        restaurantBillboard: safeSprite(S, 'RestaurantBillBoard', 0, 1.0),
        billboardGeneric: safeSprite(S, 'BillBoardGeneric01', 0, 1.0),
        becomeFanBillboard: safeSprite(S, 'BecomeFanBillboard', 0, 1.0),
        gardenWeeds: safeSprite(S, 'GardenPlot', 1, 1.0) || safeSprite(S, 'GardenPlot', 3, 1.0),
        gardenDirt: safeSprite(S, 'GardenPlot', 3, 1.0) || safeSprite(S, 'GardenPlot', 4, 1.0),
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

  function drawStormDrain(ctx, toScreen, vs, wx, wy) {
    // Isometric storm drain grate aligned along the -0.5 road curb
    const u = [22, -11];
    const v = [14, 7];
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

  function drawGardenBed(ctx, toScreen, vs) {
    const cfg = WORLD_ANCHORS.garden;
    const { ox, oy, u, v, size } = cfg;
    const pt = (a, b) => toScreen(ox + a * u[0] + b * v[0], oy + a * u[1] + b * v[1]);

    // Soil bed polygon
    const soil = [pt(0, 0), pt(size, 0), pt(size, size), pt(0, size)];
    isoPoly(ctx, soil, '#a87d51', '#7d5733', 2.2 * vs);

    // 3x3 grid of authentic GardenPlot SWF sprites
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const [px, py] = pt(0.36 + r * 0.74, 0.36 + c * 0.74);
        const isSproutPlot = (r === 0 && c === 0);
        const spr = isSproutPlot ? (sprites.gardenDirt || sprites.gardenWeeds) : (sprites.gardenWeeds || sprites.gardenDirt);
        if (spr && window.RC_SWF) {
          window.RC_SWF.drawFit(ctx, spr, px, py, 80 * vs, 42 * vs);
        }
        if (isSproutPlot) {
          // Tiny green sprout matching screenshot 14.32.01
          ctx.save();
          ctx.strokeStyle = '#3a7a1c';
          ctx.lineWidth = Math.max(1.2, 2.2 * vs);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px, py - 9 * vs);
          ctx.stroke();
          ctx.fillStyle = '#7be038';
          ctx.beginPath();
          ctx.ellipse(px - 5 * vs, py - 10 * vs, 5.5 * vs, 3.2 * vs, -0.45, 0, Math.PI * 2);
          ctx.ellipse(px + 5 * vs, py - 10 * vs, 5.5 * vs, 3.2 * vs, 0.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // White wooden picket fence around perimeter
    const steps = 4;
    const perim = [];
    for (let i = 0; i < steps; i++) perim.push(pt((i / steps) * size, 0));
    for (let i = 0; i < steps; i++) perim.push(pt(size, (i / steps) * size));
    for (let i = 0; i < steps; i++) perim.push(pt(size - (i / steps) * size, size));
    for (let i = 0; i < steps; i++) perim.push(pt(0, size - (i / steps) * size));

    ctx.save();
    for (const railY of [7, 14]) {
      ctx.strokeStyle = '#e8e4dc';
      ctx.lineWidth = Math.max(2, 4.2 * vs);
      ctx.beginPath();
      perim.forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(x, y - railY * vs);
        else ctx.lineTo(x, y - railY * vs);
      });
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, 2.6 * vs);
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#b5afa2';
    ctx.lineWidth = Math.max(0.8, 1.2 * vs);
    for (const [x, y] of perim) {
      ctx.beginPath();
      ctx.roundRect(x - 3.8 * vs, y - 19 * vs, 7.6 * vs, 19 * vs, 1.8 * vs);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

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

    if (sprites.restaurantBillboard) {
      const frame = sprites.restaurantBillboard;
      const fw = frame.w * sc;
      const fh = frame.h * sc;
      const left = bx - fw * 0.5;
      const top = by - fh * 0.88;

      // Draw authentic RestaurantBillBoard clipped strictly to the dark TV bezel & legs
      // (clipping out the upper ProFlowers placeholder card)
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(left, top + fh * 0.42);
      ctx.lineTo(left + fw, top + fh * 0.08);
      ctx.lineTo(left + fw, top + fh);
      ctx.lineTo(left, top + fh);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(frame.cv, left, top, fw, fh);
      ctx.restore();

      // Clean dark bezel casing framing the isometric screen
      const scrL = left + fw * 0.14;
      const scrR = left + fw * 0.93;
      const scrTL = [scrL, top + fh * 0.41];
      const scrTR = [scrR, top + fh * 0.145];
      const scrBR = [scrR, top + fh * 0.545];
      const scrBL = [scrL, top + fh * 0.81];
      const pad = 7 * sc;
      isoPoly(ctx, [
        [scrTL[0] - pad, scrTL[1] - pad * 0.6],
        [scrTR[0] + pad, scrTR[1] - pad * 1.2],
        [scrBR[0] + pad, scrBR[1] + pad * 0.7],
        [scrBL[0] - pad, scrBL[1] + pad * 1.1],
      ], '#34373c', '#1e2024', Math.max(1.5, 2.5 * sc));

      // Authentic sky-blue isometric ingredient-sale screen (BillBoardGeneric01) fitted inside bezel
      if (sprites.billboardGeneric) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(scrTL[0], scrTL[1]);
        ctx.lineTo(scrTR[0], scrTR[1]);
        ctx.lineTo(scrBR[0], scrBR[1]);
        ctx.lineTo(scrBL[0], scrBL[1]);
        ctx.closePath();
        ctx.clip();
        const gen = sprites.billboardGeneric;
        const gw = (scrR - scrL) * 1.06;
        const gh = gw * (gen.h / gen.w);
        ctx.drawImage(gen.cv, scrL - gw * 0.03, scrTR[1] - gh * 0.14, gw, gh);
        ctx.restore();
      } else {
        isoPoly(ctx, [scrTL, scrTR, scrBR, scrBL], '#7bc4f2', '#2b5f87', 1.5 * sc);
      }

      // Isometric-skewed Huggable text matching screenshot 14.32.01
      if (S && S.text) {
        const cx = (scrL + scrR) * 0.5;
        const cy = (scrTL[1] + scrBR[1]) * 0.5;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.transform(1, -0.5, 0, 1, 0, 0);
        S.text(ctx, 'Ingredient sale!', 0, -40 * sc, {
          size: Math.max(8, 17 * sc),
          color: '#ffffff',
          stroke: '#1d4d73',
          strokeWidth: Math.max(1.5, 3.2 * sc),
        });
        // Crisp green CLICK HERE badge on right side of screen
        ctx.fillStyle = '#5bb82f';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, 1.8 * sc);
        ctx.beginPath();
        ctx.roundRect(14 * sc, -14 * sc, 72 * sc, 20 * sc, 4 * sc);
        ctx.fill();
        ctx.stroke();
        S.text(ctx, 'CLICK HERE!', 50 * sc, -4 * sc, {
          size: Math.max(6, 10.5 * sc),
          color: '#ffffff',
          stroke: '#255211',
          strokeWidth: Math.max(1.2, 2.2 * sc),
        });
        S.text(ctx, 'up to 50% off on cash', 0, 26 * sc, {
          size: Math.max(7, 13.5 * sc),
          color: '#fff9d6',
          stroke: '#1d4d73',
          strokeWidth: Math.max(1.5, 2.8 * sc),
        });
        S.text(ctx, 'ingredients!', 0, 43 * sc, {
          size: Math.max(7, 13.5 * sc),
          color: '#fff9d6',
          stroke: '#1d4d73',
          strokeWidth: Math.max(1.5, 2.8 * sc),
        });
        ctx.restore();
      }

      // Red chef-hat ribbon badge at bottom-left corner of billboard
      const rx = scrBL[0] + 18 * sc;
      const ry = scrBL[1] - 10 * sc;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(-0.42);
      ctx.fillStyle = '#c81d25';
      ctx.strokeStyle = '#6e0d12';
      ctx.lineWidth = Math.max(1.2, 2.2 * sc);
      ctx.beginPath();
      ctx.moveTo(-13 * sc, -13 * sc);
      ctx.lineTo(13 * sc, -13 * sc);
      ctx.lineTo(13 * sc, 23 * sc);
      ctx.lineTo(0, 13 * sc);
      ctx.lineTo(-13 * sc, 23 * sc);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-4 * sc, -3 * sc, 3.8 * sc, 0, Math.PI * 2);
      ctx.arc(0, -6 * sc, 4.2 * sc, 0, Math.PI * 2);
      ctx.arc(4 * sc, -3 * sc, 3.8 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-5.2 * sc, -1 * sc, 10.4 * sc, 4.8 * sc);
      ctx.restore();
    } else if (sprites.becomeFanBillboard && S) {
      ctx.save();
      ctx.translate(bx, by);
      ctx.transform(1, -0.5, 0, 1, 0, 0);
      S.draw(ctx, sprites.becomeFanBillboard, -80 * sc, -140 * sc, sc * 0.8, sc * 0.85);
      ctx.restore();
    }
  }

  function drawSaleYardSign(ctx, toScreen, vs) {
    const s = WORLD_ANCHORS.saleSign;
    const [sx, sy] = toScreen(s.x, s.y);
    const sc = s.scale * vs;
    const S = window.RC_SWF;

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

    // Red ON SALE yard sign hit box
    const s = WORLD_ANCHORS.saleSign;
    const [sx, sy] = toScreen(s.x, s.y);
    const ssc = s.scale * vs;
    const saleSignRect = {
      x: sx - 38 * ssc,
      y: sy - 58 * ssc,
      w: 76 * ssc,
      h: 64 * ssc,
    };

    // Garden bed polygon
    const gcfg = WORLD_ANCHORS.garden;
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
        garden: {
          x: gx,
          y: gy,
          wx: gcfg.ox + 1.1 * gcfg.u[0] + 1.1 * gcfg.v[0],
          wy: gcfg.oy + 1.1 * gcfg.u[1] + 1.1 * gcfg.v[1],
        },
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
    mainCanvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      downPt = { x: e.clientX, y: e.clientY };
    });
    mainCanvas.addEventListener('pointerup', (e) => {
      if (!downPt || e.button !== 0) return;
      const dist = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
      downPt = null;
      if (dist >= 6) return;
      const hit = hitTest(e.clientX, e.clientY);
      if (!hit) return;
      if (hit === 'vendor') {
        window.RC_ING_SHOP?.open?.();
      } else if (hit === 'billboard' || hit === 'sale_sign') {
        if (window.RC_FURN?.open) window.RC_FURN.open('cash');
        else window.RC_ING_SHOP?.open?.();
      } else if (hit === 'garden') {
        window.RC_GARDEN?.enter?.();
      }
    });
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

    const { toScreen, vs } = getViewTransform();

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

    // Road storm drains along curb
    for (const d of WORLD_ANCHORS.drains) {
      drawStormDrain(g, toScreen, vs, d.x, d.y);
    }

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

    // Top-right white-fenced garden bed with authentic GardenPlot sprites
    drawGardenBed(g, toScreen, vs);

    // Upper-middle sidewalk Ingredient Vendor Stall (IngredientsStand + IngredientSeller)
    drawVendorStall(g, toScreen, vs);

    // Left sidewalk TV Billboard (RestaurantBillBoard + BillBoardGeneric01 + Huggable text)
    drawTvBillboard(g, toScreen, vs);

    // Front-left grass red ON SALE yard sign
    drawSaleYardSign(g, toScreen, vs);

    // Real SWF trees & bushes framing bottom-left & bottom-right lawn
    for (const tr of WORLD_ANCHORS.trees) {
      const [tx, ty] = toScreen(tr.x, tr.y);
      const spr = sprites[tr.key] || null;
      const fallback = tr.key === 'greenBush' ? null : 'tree';
      drawSwfProp(g, spr, tx, ty, tr.scale * vs, fallback);
    }
  }

  window.RC_WORLD_BG = {
    hitTest,
    getScreenPoints,
  };

  attachCanvasClicks();
  setTimeout(loadSprites, 250);
  requestAnimationFrame(drawWorld);
})();
