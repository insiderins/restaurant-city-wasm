/* intro-splash.js?v=20261225a — Authentic 1:1 Restaurant City Splash / Intro Street Screen.
 *
 * Renders the classic Restaurant City entry street scene on a dedicated
 * full-viewport <canvas id="rc-intro-cv"> (z-index: 75) using built-in SWF
 * sprites via window.RC_SWF (game_asset, outdoor_asset) and Huggable font.
 * Zero custom HTML/CSS/SVG UI.
 *
 * Exposes:
 *   window.RC_INTRO = { open, dismiss, isOpen }
 */
(function () {
  'use strict';

  // Clean mask-free roof character IDs from outdoor_asset
  const ROOF_SPRITE_MAP = {
    GoodRoof: 'outdoor_asset:283',
    CrapRoof: 'outdoor_asset:28',
    CupcakeRoof: 'outdoor_asset:32',
    NestRoof: 'outdoor_asset:574',
    SpookyRoof: 'outdoor_asset:698',
    SaloonRoof: 'outdoor_asset:644',
    EgyptianRoof: 'outdoor_asset:274',
  };

  const PAN_DOWN_MS = 1650;
  const TRANSITION_MS = 680;
  const AUTO_DISMISS_MS = 4200;

  // Dedicated full-viewport canvas (#rc-intro-cv, z-index: 75)
  const cv = document.createElement('canvas');
  cv.id = 'rc-intro-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:75;display:none;cursor:pointer;pointer-events:auto;';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let openFlag = false;
  let dismissing = false;
  let dismissStart = 0;
  let openedAt = 0;
  let rafId = 0;
  let autoTimer = 0;
  let preloaderPoll = 0;

  let assetsReady = false;
  let assetsLoading = null;
  let sp = {};
  const extSpriteCache = new Map();

  // Soft drifting clouds specification (normalized coordinates)
  const CLOUDS = [
    { x: 0.12, y: 0.14, s: 1.05, speed: 0.0085 },
    { x: 0.36, y: 0.09, s: 0.82, speed: 0.0062 },
    { x: 0.64, y: 0.16, s: 1.15, speed: 0.0074 },
    { x: 0.88, y: 0.11, s: 0.90, speed: 0.0092 },
    { x: 0.24, y: 0.26, s: 0.72, speed: 0.0055 },
    { x: 0.78, y: 0.27, s: 0.78, speed: 0.0068 },
  ];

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

  function isNonBlankSprite(spr) {
    return !!(spr && spr.cv && spr.w > 2 && spr.h > 2);
  }

  function getSimState() {
    return (window.RC_SIM && window.RC_SIM.sim && window.RC_SIM.sim.state) || {};
  }

  function getExteriorSprite(key, scale = 1.0, maxAtlas = 512) {
    if (!key || !window.RC_SWF) return null;
    const ck = `${key}|${scale}`;
    if (extSpriteCache.has(ck)) return extSpriteCache.get(ck);
    const spr = window.RC_SWF.sprite(key, 0, scale, maxAtlas);
    const valid = isNonBlankSprite(spr) ? spr : null;
    extSpriteCache.set(ck, valid);
    return valid;
  }

  function resolveRoofSprite(roofName) {
    const cleanId = ROOF_SPRITE_MAP[roofName] || ROOF_SPRITE_MAP.GoodRoof;
    return getExteriorSprite(cleanId, 1.0, 512) || getExteriorSprite(ROOF_SPRITE_MAP.GoodRoof, 1.0, 512);
  }

  async function ensureAssets() {
    if (assetsReady) return true;
    if (assetsLoading) return assetsLoading;
    assetsLoading = (async () => {
      if (!window.RC_SWF) return false;
      try {
        await window.RC_SWF.ensureLibs(['game_asset', 'outdoor_asset']);
        extSpriteCache.clear();
        const S = window.RC_SWF;
        const pick = (name, frame, scale, maxAtlas) => {
          const s = S.sprite(name, frame, scale, maxAtlas);
          return isNonBlankSprite(s) ? s : null;
        };
        sp = {
          logoBoard: pick('game_asset:2058', 0, 1.4, 1024),
          logoBeta: pick('game_asset:2059', 0, 1.4, 256),
          logoSign: pick('game_asset:2060', 0, 1.4, 1024),
          cloudBread: pick('game_asset:2165', 0, 1.0, 512),
          cloudDrumstick: pick('game_asset:2167', 0, 1.0, 512),
          cloudPuff1: pick('game_asset:2169', 0, 1.0, 512),
          cloudPizza: pick('game_asset:2173', 0, 1.0, 512),
          cloudBurger: pick('game_asset:2175', 0, 1.0, 512),
          cloudBeer: pick('game_asset:2177', 0, 1.0, 512),
          cloudPuff2: pick('game_asset:2179', 0, 1.0, 512),
          clouds: pick('Clouds', 0, 0.75, 1024),
          road: pick('SidewalkRoad', 0, 0.75, 1024),
          tree1: pick('Tree1', 0, 0.95, 512),
          tree2: pick('Tree2', 0, 0.95, 512),
          defaultWin: pick('Window01', 0, 1.1, 256) || pick('Window02', 0, 1.1, 256),
          defaultDoor: pick('Door02', 0, 1.1, 256) || pick('Door01', 0, 1.1, 256),
          defaultRoof: pick(ROOF_SPRITE_MAP.GoodRoof, 0, 1.0, 512),
        };
        assetsReady = true;
        return true;
      } catch (e) {
        return false;
      } finally {
        assetsLoading = null;
      }
    })();
    return assetsLoading;
  }

  function drawText(ctx, str, x, y, opts = {}) {
    if (window.RC_SWF && typeof window.RC_SWF.text === 'function') {
      window.RC_SWF.text(ctx, str, x, y, opts);
      return;
    }
    const {
      size = 16,
      font = '"Huggable","Fontdinerdotcom Huggable","Trebuchet MS",sans-serif',
      color = '#ffffff',
      stroke = '#2b1e10',
      strokeWidth = Math.max(2.5, Math.round(size * 0.22)),
      align = 'center',
      baseline = 'middle',
      bold = false,
      maxWidth = null,
    } = opts;
    ctx.save();
    ctx.font = `${bold ? 'bold ' : ''}${Math.round(size)}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    if (stroke && strokeWidth > 0) {
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.lineWidth = strokeWidth;
      ctx.strokeStyle = stroke;
      if (maxWidth != null) ctx.strokeText(str, x, y, maxWidth);
      else ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = color;
    if (maxWidth != null) ctx.fillText(str, x, y, maxWidth);
    else ctx.fillText(str, x, y);
    ctx.restore();
  }

  function drawFit(ctx, spr, cx, cy, maxW, maxH) {
    if (!isNonBlankSprite(spr)) return;
    if (window.RC_SWF && typeof window.RC_SWF.drawFit === 'function') {
      window.RC_SWF.drawFit(ctx, spr, cx, cy, maxW, maxH);
      return;
    }
    const s = Math.min(maxW / spr.w, maxH / spr.h);
    const dw = spr.w * s;
    const dh = spr.h * s;
    ctx.drawImage(spr.cv, cx - dw / 2, cy - dh / 2, dw, dh);
  }

  // ---- Scene Layer 1: Original Playfish Sky Gradient & Authentic SWF Food Clouds ----
  function drawSkyAndClouds(ctx, elapsedSec, horizonY, sc) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, Math.max(H, horizonY));
    skyGrad.addColorStop(0, '#5dbaf2');
    skyGrad.addColorStop(0.52, '#a7defb');
    skyGrad.addColorStop(1, '#e8f7ff');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, Math.max(H, horizonY + 8));

    // Authentic SWF Food Clouds (beer mug, burger, baguette, drumstick, pizza, fluffy puffs)
    const foodSpecs = [
      { key: 'cloudBeer',      x: 0.28, y: 0.14, maxW: 195, alpha: 0.95, speed: 0.0045, rot: -0.06 },
      { key: 'cloudPizza',     x: 0.42, y: 0.02, maxW: 170, alpha: 0.55, speed: 0.0032, rot: 0.04 },
      { key: 'cloudBread',     x: 0.61, y: 0.05, maxW: 205, alpha: 0.62, speed: 0.0038, rot: -0.14 },
      { key: 'cloudBurger',    x: 0.80, y: 0.38, maxW: 210, alpha: 0.96, speed: 0.0040, rot: 0.04 },
      { key: 'cloudDrumstick', x: 0.46, y: 0.54, maxW: 155, alpha: 0.30, speed: 0.0028, rot: -0.18 },
      { key: 'cloudBread',     x: 0.35, y: 0.62, maxW: 195, alpha: 0.36, speed: 0.0030, rot: 0.03 },
      { key: 'cloudPizza',     x: 0.56, y: 0.71, maxW: 165, alpha: 0.32, speed: 0.0025, rot: 0.0 },
      { key: 'cloudPuff2',     x: 0.63, y: 0.69, maxW: 185, alpha: 0.96, speed: 0.0052, rot: 0.0 },
    ];
    for (const fc of foodSpecs) {
      const spr = sp[fc.key];
      if (!isNonBlankSprite(spr)) continue;
      const fx = (((fc.x + elapsedSec * fc.speed) % 1.24) - 0.12) * W;
      const fy = fc.y * Math.min(H, horizonY);
      const dw = fc.maxW * sc;
      const dh = dw * (spr.h / Math.max(1, spr.w));
      ctx.save();
      ctx.globalAlpha = fc.alpha;
      ctx.translate(fx, fy);
      if (fc.rot) ctx.rotate(fc.rot);
      ctx.drawImage(spr.cv, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    }

    // Crisp white billowing horizon cloud bank behind the city skyline
    ctx.save();
    ctx.fillStyle = '#ffffff';
    const bankY = horizonY - 122 * sc;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    const puffStep = 64 * sc;
    for (let px = -puffStep; px <= W + puffStep; px += puffStep) {
      const wave = Math.sin(px * 0.015) * 14 * sc;
      const r = (36 + (Math.abs(Math.cos(px * 0.023)) * 16)) * sc;
      ctx.arc(px, bankY + wave, r, Math.PI, 0);
    }
    ctx.lineTo(W, horizonY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ---- Scene Layer 2: Clean Blue-Teal Skyline Silhouette + Dual Ferris Wheels ----
  function drawFerrisWheel(ctx, fwX, fwY, fwR, rot, sc) {
    ctx.save();
    ctx.strokeStyle = '#6c95a6';
    ctx.fillStyle = '#6c95a6';
    ctx.lineWidth = 2.6 * sc;
    ctx.beginPath();
    ctx.moveTo(fwX - fwR * 0.42, fwY + fwR * 1.18);
    ctx.lineTo(fwX, fwY);
    ctx.lineTo(fwX + fwR * 0.42, fwY + fwR * 1.18);
    ctx.stroke();

    ctx.lineWidth = 2.4 * sc;
    ctx.beginPath();
    ctx.arc(fwX, fwY, fwR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.4 * sc;
    ctx.beginPath();
    ctx.arc(fwX, fwY, fwR * 0.65, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const a = rot + (i * Math.PI) / 6;
      const gx = fwX + Math.cos(a) * fwR;
      const gy = fwY + Math.sin(a) * fwR;
      ctx.lineWidth = 1.2 * sc;
      ctx.beginPath();
      ctx.moveTo(fwX, fwY);
      ctx.lineTo(gx, gy);
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(gx - 3.6 * sc, gy + 1 * sc, 7.2 * sc, 5.5 * sc, 1.5 * sc);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(fwX, fwY, 4 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSkylineAndFerrisWheel(ctx, elapsedSec, horizonY, sc) {
    const rot = elapsedSec * 0.12;
    // Dual Ferris wheels (far-left & right-center, matching original Playfish intro)
    drawFerrisWheel(ctx, W * 0.062, horizonY - 118 * sc, 42 * sc, rot, sc);
    drawFerrisWheel(ctx, W * 0.742, horizonY - 122 * sc, 44 * sc, -rot * 0.85, sc);

    // Clean solid blue-teal distant city silhouette (far + mid layers, zero rectangular seams)
    const farBldgs = [
      { x: -0.01, w: 0.05, h: 102, roof: 'flat' },
      { x: 0.11,  w: 0.06, h: 138, roof: 'step' },
      { x: 0.17,  w: 0.04, h: 98,  roof: 'flat' },
      { x: 0.21,  w: 0.045, h: 112, roof: 'gable' },
      { x: 0.28,  w: 0.075, h: 108, roof: 'gable' },
      { x: 0.36,  w: 0.05, h: 92,  roof: 'flat' },
      { x: 0.56,  w: 0.045, h: 175, roof: 'spire' },
      { x: 0.61,  w: 0.06, h: 106, roof: 'flat' },
      { x: 0.68,  w: 0.04, h: 96,  roof: 'gable' },
      { x: 0.80,  w: 0.055, h: 148, roof: 'step' },
      { x: 0.86,  w: 0.07, h: 118, roof: 'flat' },
      { x: 0.94,  w: 0.07, h: 105, roof: 'gable' },
    ];
    ctx.save();
    ctx.fillStyle = '#6c95a6';
    for (const b of farBldgs) {
      const bx = b.x * W, bw = b.w * W + 2, bh = b.h * sc, by = horizonY - bh;
      ctx.fillRect(bx, by, bw, bh + 4);
      if (b.roof === 'spire') {
        ctx.beginPath();
        ctx.moveTo(bx + bw * 0.25, by);
        ctx.lineTo(bx + bw * 0.5, by - 28 * sc);
        ctx.lineTo(bx + bw * 0.75, by);
        ctx.closePath();
        ctx.fill();
      } else if (b.roof === 'step') {
        ctx.fillRect(bx + bw * 0.18, by - 14 * sc, bw * 0.64, 16 * sc);
      } else if (b.roof === 'gable') {
        ctx.beginPath();
        ctx.moveTo(bx - 4 * sc, by);
        ctx.lineTo(bx + bw * 0.5, by - 16 * sc);
        ctx.lineTo(bx + bw + 4 * sc, by);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Foreground darker slate-blue town houses silhouette
    const nearHouses = [
      { x: 0.02, w: 0.07, h: 72 },
      { x: 0.14, w: 0.08, h: 66 },
      { x: 0.27, w: 0.095, h: 78 },
      { x: 0.62, w: 0.09, h: 74 },
      { x: 0.82, w: 0.085, h: 68 },
    ];
    ctx.fillStyle = '#547e91';
    for (const h of nearHouses) {
      const hx = h.x * W, hw = h.w * W, hh = h.h * sc, hy = horizonY - hh;
      ctx.fillRect(hx, hy, hw, hh + 4);
      ctx.beginPath();
      ctx.moveTo(hx - 6 * sc, hy);
      ctx.lineTo(hx + hw * 0.5, hy - 14 * sc);
      ctx.lineTo(hx + hw + 6 * sc, hy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- Scene Layer 3: Subtle Distant Green Tree Tops along Skyline Base ----
  function drawStreetTrees(ctx, horizonY, sc) {
    const tips = [
      { x: 0.11, h: 42 }, { x: 0.25, h: 52 }, { x: 0.79, h: 48 }, { x: 0.92, h: 40 },
    ];
    ctx.save();
    ctx.fillStyle = '#477f54';
    for (const t of tips) {
      const tx = t.x * W, th = t.h * sc;
      ctx.beginPath();
      ctx.moveTo(tx - th * 0.45, horizonY + 2);
      ctx.lineTo(tx, horizonY - th);
      ctx.lineTo(tx + th * 0.45, horizonY + 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- Scene Layer 4: Pink-Tan Brick Sidewalk + Grey Road with Storm Drain Grates ----
  function drawSidewalkAndRoad(ctx, horizonY, sc) {
    const sidewalkH = Math.max(46, Math.round(58 * sc));
    const curbH = Math.max(7, Math.round(9 * sc));
    const roadY = horizonY + sidewalkH;

    // Pink-tan brick sidewalk base
    const swGrad = ctx.createLinearGradient(0, horizonY, 0, roadY);
    swGrad.addColorStop(0, '#dfa9a2');
    swGrad.addColorStop(1, '#cf948e');
    ctx.fillStyle = swGrad;
    ctx.fillRect(0, horizonY, W, sidewalkH);

    // Brick pattern courses on sidewalk
    ctx.save();
    ctx.strokeStyle = 'rgba(130, 74, 68, 0.34)';
    ctx.lineWidth = Math.max(1, 1.3 * sc);
    const brickW = Math.max(24, 34 * sc);
    const rowH = Math.max(10, 14 * sc);
    for (let r = 0, yy = horizonY; yy < roadY - curbH; r++, yy += rowH) {
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.lineTo(W, yy);
      ctx.stroke();
      const offset = (r % 2) * (brickW * 0.5);
      for (let xx = -offset; xx < W + brickW; xx += brickW) {
        ctx.beginPath();
        ctx.moveTo(xx, yy);
        ctx.lineTo(xx, Math.min(roadY - curbH, yy + rowH));
        ctx.stroke();
      }
    }
    ctx.restore();

    // Curb edge bevel
    ctx.fillStyle = '#e7c1ba';
    ctx.fillRect(0, roadY - curbH, W, curbH * 0.5);
    ctx.fillStyle = '#9e7874';
    ctx.fillRect(0, roadY - curbH * 0.5, W, curbH * 0.5);

    // Grey asphalt road
    const roadGrad = ctx.createLinearGradient(0, roadY, 0, H);
    roadGrad.addColorStop(0, '#7d828a');
    roadGrad.addColorStop(1, '#5e636b');
    ctx.fillStyle = roadGrad;
    ctx.fillRect(0, roadY, W, H - roadY);

    // Subtle SWF SidewalkRoad texture overlay if available
    if (isNonBlankSprite(sp.road)) {
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.drawImage(sp.road.cv, 0, horizonY, W, Math.min(180 * sc, H - horizonY));
      ctx.restore();
    }

    // Road curb shadow + subtle dashed lane markings
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fillRect(0, roadY, W, 5 * sc);

    const laneY = roadY + Math.min((H - roadY) * 0.54, 62 * sc);
    ctx.save();
    ctx.fillStyle = 'rgba(235, 232, 215, 0.34)';
    const dashW = 46 * sc;
    const dashGap = 38 * sc;
    for (let x = 18 * sc; x < W; x += dashW + dashGap) {
      ctx.beginPath();
      ctx.roundRect(x, laneY, dashW, 5 * sc, 2 * sc);
      ctx.fill();
    }
    ctx.restore();

    // Storm drain grates along the gutter near the curb
    const grateXs = [W * 0.18, W * 0.50, W * 0.82];
    const gw = 54 * sc;
    const gh = 16 * sc;
    const gy = roadY + 6 * sc;
    for (const gx of grateXs) {
      ctx.save();
      ctx.fillStyle = '#3c4046';
      ctx.strokeStyle = '#25282c';
      ctx.lineWidth = 1.6 * sc;
      ctx.beginPath();
      ctx.roundRect(gx - gw / 2, gy, gw, gh, 3 * sc);
      ctx.fill();
      ctx.stroke();

      // Metal grate bars
      ctx.strokeStyle = '#6f757e';
      ctx.lineWidth = 2.0 * sc;
      const bars = 7;
      for (let i = 1; i < bars; i++) {
        const bx = gx - gw / 2 + (gw * i) / bars;
        ctx.beginPath();
        ctx.moveTo(bx, gy + 2 * sc);
        ctx.lineTo(bx, gy + gh - 2 * sc);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ---- Scene Layer 5: Original SWF RESTAURANT CITY Signboard (2058) + BETA Badge Bottom-Right (2059) ----
  function drawRestaurantCityLogo(ctx, sc) {
    const cx = W / 2;
    const topY = Math.max(118 * sc, H * 0.29);

    if (isNonBlankSprite(sp.logoBoard)) {
      const maxW = Math.min(W - 36 * sc, 420 * sc);
      const maxH = 192 * sc;
      const s = Math.min(maxW / sp.logoBoard.w, maxH / sp.logoBoard.h);
      const dw = sp.logoBoard.w * s;
      const dh = sp.logoBoard.h * s;
      const cy = Math.max(dh / 2 + 12 * sc, topY);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(0.025);
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 12 * sc;
      ctx.shadowOffsetY = 4 * sc;
      ctx.drawImage(sp.logoBoard.cv, -dw / 2, -dh / 2, dw, dh);
      if (isNonBlankSprite(sp.logoBeta)) {
        const bw = dw * 0.24;
        const bh = bw * (sp.logoBeta.h / Math.max(1, sp.logoBeta.w));
        ctx.shadowColor = 'transparent';
        ctx.translate(dw * 0.38, dh * 0.38);
        ctx.rotate(-0.08);
        ctx.drawImage(sp.logoBeta.cv, -bw / 2, -bh / 2, bw, bh);
      }
      ctx.restore();
      return;
    }

    // Minimal fallback shown only while SWF assets are still loading
    drawText(ctx, 'RESTAURANT CITY', cx, topY, {
      size: Math.round(36 * sc),
      color: '#ff961c',
      stroke: '#3d1c04',
      strokeWidth: Math.max(4.0, 6.0 * sc),
    });
  }

  // ---- Scene Layer 6: Centered Player Restaurant Facade ----
  function drawTulipFlowerBox(ctx, cx, cy, sc, elapsedSec) {
    const bw = 54 * sc;
    const bh = 16 * sc;
    const sway = Math.sin(elapsedSec * 2.2 + cx * 0.02) * 1.4 * sc;

    ctx.save();
    // Stems & leaves
    const tulipSpecs = [
      { dx: -18, h: 16, col: '#f23c55' },
      { dx: -9, h: 20, col: '#ffd22e' },
      { dx: 0, h: 18, col: '#ff6ba8' },
      { dx: 9, h: 21, col: '#f23c55' },
      { dx: 18, h: 16, col: '#ffae24' },
    ];
    for (const t of tulipSpecs) {
      const tx = cx + t.dx * sc;
      const topX = tx + sway;
      const topY = cy - t.h * sc;
      ctx.strokeStyle = '#2f8f34';
      ctx.lineWidth = 2.2 * sc;
      ctx.beginPath();
      ctx.moveTo(tx, cy);
      ctx.quadraticCurveTo(tx + sway * 0.5, cy - t.h * 0.5 * sc, topX, topY);
      ctx.stroke();

      // Tulip cup blossom
      ctx.fillStyle = t.col;
      ctx.strokeStyle = '#5c1c24';
      ctx.lineWidth = 1.0 * sc;
      ctx.beginPath();
      ctx.arc(topX, topY, 4.4 * sc, 0, Math.PI);
      ctx.lineTo(topX - 4.4 * sc, topY - 4.2 * sc);
      ctx.lineTo(topX - 1.5 * sc, topY - 1.8 * sc);
      ctx.lineTo(topX, topY - 5.2 * sc);
      ctx.lineTo(topX + 1.5 * sc, topY - 1.8 * sc);
      ctx.lineTo(topX + 4.4 * sc, topY - 4.2 * sc);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Wooden planter box
    ctx.fillStyle = '#9e5d28';
    ctx.strokeStyle = '#4e2b0d';
    ctx.lineWidth = 1.8 * sc;
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, cy - 2 * sc, bw, bh, 3 * sc);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b97236';
    ctx.fillRect(cx - bw / 2 - 2 * sc, cy - 4 * sc, bw + 4 * sc, 4.5 * sc);
    ctx.strokeRect(cx - bw / 2 - 2 * sc, cy - 4 * sc, bw + 4 * sc, 4.5 * sc);
    ctx.restore();
  }

  function drawAFrameMenuBoard(ctx, cx, baseY, sc) {
    ctx.save();
    // Back leg
    ctx.strokeStyle = '#5c3718';
    ctx.lineWidth = 4 * sc;
    ctx.beginPath();
    ctx.moveTo(cx + 8 * sc, baseY - 46 * sc);
    ctx.lineTo(cx + 22 * sc, baseY);
    ctx.stroke();

    // Front wooden A-frame easel
    ctx.fillStyle = '#9e622b';
    ctx.strokeStyle = '#4c2c0e';
    ctx.lineWidth = 2 * sc;
    ctx.beginPath();
    ctx.roundRect(cx - 18 * sc, baseY - 50 * sc, 36 * sc, 46 * sc, 4 * sc);
    ctx.fill();
    ctx.stroke();

    // Legs extending to sidewalk
    ctx.fillStyle = '#7c4a1d';
    ctx.fillRect(cx - 16 * sc, baseY - 6 * sc, 5 * sc, 8 * sc);
    ctx.fillRect(cx + 11 * sc, baseY - 6 * sc, 5 * sc, 8 * sc);

    // Dark chalkboard face
    ctx.fillStyle = '#2b3630';
    ctx.fillRect(cx - 13 * sc, baseY - 45 * sc, 26 * sc, 35 * sc);

    // Tiny chalk "MENU" lines
    ctx.fillStyle = '#ffe588';
    ctx.fillRect(cx - 8 * sc, baseY - 41 * sc, 16 * sc, 3 * sc);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(cx - 9 * sc, baseY - 34 * sc + i * 5.5 * sc, (i % 2 === 0 ? 18 : 13) * sc, 2 * sc);
    }
    ctx.restore();
  }

  function drawTrashCan(ctx, cx, baseY, sc) {
    if (isNonBlankSprite(sp.trashBin)) {
      drawFit(ctx, sp.trashBin, cx, baseY - 22 * sc, 38 * sc, 48 * sc);
      return;
    }
    ctx.save();
    // Metallic ribbed cylinder
    const grad = ctx.createLinearGradient(cx - 15 * sc, 0, cx + 15 * sc, 0);
    grad.addColorStop(0, '#808892');
    grad.addColorStop(0.45, '#c4ccd4');
    grad.addColorStop(1, '#68707a');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#383d44';
    ctx.lineWidth = 1.8 * sc;
    ctx.beginPath();
    ctx.moveTo(cx - 14 * sc, baseY - 36 * sc);
    ctx.lineTo(cx + 14 * sc, baseY - 36 * sc);
    ctx.lineTo(cx + 11 * sc, baseY);
    ctx.lineTo(cx - 11 * sc, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Vertical ribs
    ctx.strokeStyle = 'rgba(55, 62, 70, 0.45)';
    ctx.lineWidth = 1.3 * sc;
    for (const dx of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * sc, baseY - 33 * sc);
      ctx.lineTo(cx + dx * 0.8 * sc, baseY - 3 * sc);
      ctx.stroke();
    }

    // Domed lid + handle
    ctx.fillStyle = '#aeb6bf';
    ctx.strokeStyle = '#383d44';
    ctx.lineWidth = 1.8 * sc;
    ctx.beginPath();
    ctx.roundRect(cx - 16 * sc, baseY - 41 * sc, 32 * sc, 6.5 * sc, 3 * sc);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, baseY - 41 * sc, 4.5 * sc, Math.PI, 0);
    ctx.stroke();
    ctx.restore();
  }

  function drawPlayerRestaurant(ctx, horizonY, sc, elapsedSec) {
    const st = getSimState();
    const ext = (st.exterior && typeof st.exterior === 'object') ? st.exterior : {};
    const restName = (st.name && String(st.name).trim()) || 'Aroma';

    const cx = W / 2;
    const baseY = horizonY + 12 * sc;
    const bw = 310 * sc;
    const bh = 152 * sc;
    const bx = cx - bw / 2;
    const by = baseY - bh;

    // Ground contact shadow on sidewalk
    ctx.save();
    ctx.fillStyle = 'rgba(65, 36, 30, 0.24)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 4 * sc, bw * 0.56, 11 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Wood siding facade
    ctx.save();
    const wallGrad = ctx.createLinearGradient(bx, by, bx, baseY);
    wallGrad.addColorStop(0, '#e0b77c');
    wallGrad.addColorStop(1, '#c69352');
    ctx.fillStyle = wallGrad;
    ctx.strokeStyle = '#5c3c1b';
    ctx.lineWidth = 2.6 * sc;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx, by, bw, bh);

    // Horizontal wood siding planks
    ctx.strokeStyle = 'rgba(110, 68, 25, 0.34)';
    ctx.lineWidth = 1.4 * sc;
    for (let yy = by + 16 * sc; yy < baseY - 12 * sc; yy += 16 * sc) {
      ctx.beginPath();
      ctx.moveTo(bx + 2 * sc, yy);
      ctx.lineTo(bx + bw - 2 * sc, yy);
      ctx.stroke();
    }

    // Corner wood trim pilasters
    ctx.fillStyle = '#9c6832';
    ctx.fillRect(bx, by, 10 * sc, bh);
    ctx.fillRect(bx + bw - 10 * sc, by, 10 * sc, bh);

    // Stone base plinth
    ctx.fillStyle = '#9a9085';
    ctx.fillRect(bx, baseY - 12 * sc, bw, 12 * sc);
    ctx.strokeStyle = '#5c3c1b';
    ctx.lineWidth = 2 * sc;
    ctx.strokeRect(bx, baseY - 12 * sc, bw, 12 * sc);
    ctx.restore();

    // Windows (left & right) using sim.state.exterior.window
    const winSpr = getExteriorSprite(ext.window, 1.1, 256) || sp.defaultWin;
    const winLX = cx - 98 * sc;
    const winRX = cx + 98 * sc;
    const winY = baseY - 68 * sc;
    for (const wx of [winLX, winRX]) {
      // Warm glowing interior backing
      ctx.save();
      ctx.fillStyle = '#fff1b8';
      ctx.beginPath();
      ctx.roundRect(wx - 24 * sc, winY - 26 * sc, 48 * sc, 52 * sc, 4 * sc);
      ctx.fill();
      ctx.restore();
      if (isNonBlankSprite(winSpr)) {
        drawFit(ctx, winSpr, wx, winY, 56 * sc, 64 * sc);
      } else {
        ctx.save();
        ctx.strokeStyle = '#5c3818';
        ctx.lineWidth = 3 * sc;
        ctx.strokeRect(wx - 24 * sc, winY - 26 * sc, 48 * sc, 52 * sc);
        ctx.beginPath();
        ctx.moveTo(wx, winY - 26 * sc);
        ctx.lineTo(wx, winY + 26 * sc);
        ctx.moveTo(wx - 24 * sc, winY);
        ctx.lineTo(wx + 24 * sc, winY);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Two Tulip Flower Boxes beneath the left and right windows
    drawTulipFlowerBox(ctx, winLX, winY + 34 * sc, sc, elapsedSec);
    drawTulipFlowerBox(ctx, winRX, winY + 34 * sc, sc, elapsedSec);

    // Centered Double Door using sim.state.exterior.door
    const doorSpr = getExteriorSprite(ext.door, 1.1, 256) || sp.defaultDoor;
    const doorY = baseY - 46 * sc;
    if (isNonBlankSprite(doorSpr)) {
      drawFit(ctx, doorSpr, cx, doorY, 82 * sc, 94 * sc);
    } else {
      ctx.save();
      ctx.fillStyle = '#7c4820';
      ctx.strokeStyle = '#3f220b';
      ctx.lineWidth = 2.6 * sc;
      ctx.beginPath();
      ctx.roundRect(cx - 34 * sc, baseY - 88 * sc, 68 * sc, 88 * sc, [8 * sc, 8 * sc, 0, 0]);
      ctx.fill();
      ctx.stroke();
      // Center seam + glass panes + brass handles
      ctx.beginPath();
      ctx.moveTo(cx, baseY - 88 * sc);
      ctx.lineTo(cx, baseY);
      ctx.stroke();
      ctx.fillStyle = '#ffe9a6';
      ctx.fillRect(cx - 26 * sc, baseY - 76 * sc, 20 * sc, 34 * sc);
      ctx.fillRect(cx + 6 * sc, baseY - 76 * sc, 20 * sc, 34 * sc);
      ctx.fillStyle = '#f2c84b';
      ctx.beginPath();
      ctx.arc(cx - 6 * sc, baseY - 34 * sc, 3 * sc, 0, Math.PI * 2);
      ctx.arc(cx + 6 * sc, baseY - 34 * sc, 3 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Mask-free Roof from outdoor_asset
    const roofSpr = resolveRoofSprite(ext.roof) || sp.defaultRoof;
    if (isNonBlankSprite(roofSpr)) {
      drawFit(ctx, roofSpr, cx, by - 26 * sc, bw * 1.18, 114 * sc);
    } else {
      ctx.save();
      ctx.fillStyle = '#c84b31';
      ctx.strokeStyle = '#5e1f12';
      ctx.lineWidth = 3 * sc;
      ctx.beginPath();
      ctx.moveTo(bx - 18 * sc, by + 6 * sc);
      ctx.lineTo(bx + 20 * sc, by - 56 * sc);
      ctx.lineTo(bx + bw - 20 * sc, by - 56 * sc);
      ctx.lineTo(bx + bw + 18 * sc, by + 6 * sc);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Restaurant Name Sign displaying sim.state.name || 'Aroma'
    const signSpr = ext.sign ? getExteriorSprite(ext.sign, 1.0, 512) : null;
    const signY = by + 22 * sc;
    if (isNonBlankSprite(signSpr)) {
      drawFit(ctx, signSpr, cx, signY, 178 * sc, 48 * sc);
      drawText(ctx, restName, cx, signY + 1 * sc, {
        size: Math.round(18 * sc),
        color: '#4a280a',
        stroke: '#fff7de',
        strokeWidth: Math.max(2.2, 3.0 * sc),
        maxWidth: 146 * sc,
      });
    } else {
      ctx.save();
      ctx.fillStyle = '#f7dc84';
      ctx.strokeStyle = '#6f4616';
      ctx.lineWidth = 2.6 * sc;
      ctx.beginPath();
      ctx.roundRect(cx - 86 * sc, signY - 17 * sc, 172 * sc, 34 * sc, 7 * sc);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      drawText(ctx, restName, cx, signY + 1 * sc, {
        size: Math.round(18 * sc),
        color: '#4a280a',
        stroke: '#fff9e6',
        strokeWidth: Math.max(1.8, 2.4 * sc),
        maxWidth: 156 * sc,
      });
    }

    // Keep intro sidewalk clean matching original Playfish Restaurant City intro
  }

  // ---- Main Render Loop ----
  function renderFrame(now) {
    if (!openFlag) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(renderFrame);

    const curDpr = Math.min(2, window.devicePixelRatio || 1);
    if (W !== window.innerWidth || H !== window.innerHeight || DPR !== curDpr) resize();
    if (!assetsReady && !assetsLoading && window.RC_SWF) ensureAssets();

    const elapsedMs = Math.max(0, now - openedAt);
    const elapsedSec = elapsedMs / 1000;
    const sc = Math.min(1.18, Math.max(0.56, Math.min(W / 920, H / 600)));
    const baseHorizonY = Math.round(H * 0.76);

    // Phase 1: Hold iconic sky + food clouds + logo + roofline peeking at bottom, then smoothly pan down to street
    const holdMs = 1150;
    const panT = Math.max(0, Math.min(1, (elapsedMs - holdMs) / PAN_DOWN_MS));
    const panEase = panT < 0.5 ? 4 * panT * panT * panT : 1 - Math.pow(-2 * panT + 2, 3) / 2;
    const skyDropOffset = (1 - panEase) * Math.round(H * 0.25);
    const horizonY = baseHorizonY + skyDropOffset;

    let alpha = 1;
    let zoom = 1;
    if (dismissing) {
      // Phase 2: Zoom-in through the restaurant front door into the interior
      const t = Math.min(1, (now - dismissStart) / TRANSITION_MS);
      const easeIn = t * t * (2.2 - 1.2 * t);
      zoom = 1 + 1.65 * easeIn;
      alpha = Math.max(0, 1 - Math.pow(t, 1.8));
      if (t >= 1) {
        finishDismiss();
        return;
      }
    }

    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, W, H);

    g.save();
    g.globalAlpha = alpha;
    if (zoom !== 1) {
      const pivotX = W / 2;
      const pivotY = horizonY - 38 * sc;
      g.translate(pivotX, pivotY);
      g.scale(zoom, zoom);
      g.translate(-pivotX, -pivotY);
    }

    drawSkyAndClouds(g, elapsedSec, horizonY, sc);
    drawSkylineAndFerrisWheel(g, elapsedSec, horizonY, sc);
    drawStreetTrees(g, horizonY, sc);
    drawSidewalkAndRoad(g, horizonY, sc);
    // Logo glides gently upward as camera pans down to street
    g.save();
    g.translate(0, (1 - panEase) * Math.round(H * 0.14));
    drawRestaurantCityLogo(g, sc);
    g.restore();
    drawPlayerRestaurant(g, horizonY, sc, elapsedSec);



    g.restore();
  }

  function clearTimers() {
    if (autoTimer) {
      clearTimeout(autoTimer);
      autoTimer = 0;
    }
    if (preloaderPoll) {
      clearInterval(preloaderPoll);
      preloaderPoll = 0;
    }
  }

  function finishDismiss() {
    clearTimers();
    openFlag = false;
    dismissing = false;
    cv.style.display = 'none';
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    document.dispatchEvent(new CustomEvent('rc-intro-dismissed'));
  }

  function dismiss(immediate) {
    if (!openFlag) return;
    clearTimers();
    if (immediate) {
      finishDismiss();
      return;
    }
    if (dismissing) return;
    dismissing = true;
    dismissStart = performance.now();
    try {
      window.RC_AUDIO && typeof window.RC_AUDIO.play === 'function' && window.RC_AUDIO.play('SfxDoor');
    } catch (e) {}
  }

  function scheduleAutoDismiss(ms) {
    clearTimers();
    const startCountdown = () => {
      if (!openFlag || dismissing) return;
      autoTimer = setTimeout(() => {
        autoTimer = 0;
        dismiss(false);
      }, ms);
    };

    const pre = document.getElementById('rc-preloader');
    const preVisible = pre && pre.offsetParent !== null && getComputedStyle(pre).display !== 'none' && parseFloat(getComputedStyle(pre).opacity || '1') > 0.05;
    if (!preVisible) {
      startCountdown();
      return;
    }
    // Wait until preloader clears so user gets the full display window
    const startedWait = Date.now();
    preloaderPoll = setInterval(() => {
      const p = document.getElementById('rc-preloader');
      const stillUp = p && p.offsetParent !== null && getComputedStyle(p).display !== 'none' && parseFloat(getComputedStyle(p).opacity || '1') > 0.05;
      if (!stillUp || Date.now() - startedWait > 12000) {
        clearInterval(preloaderPoll);
        preloaderPoll = 0;
        startCountdown();
      }
    }, 150);
  }

  function open(opts) {
    clearTimers();
    openFlag = true;
    dismissing = false;
    openedAt = performance.now();
    resize();
    cv.style.display = 'block';
    ensureAssets();
    if (!rafId) rafId = requestAnimationFrame(renderFrame);
    if (opts && Number.isFinite(opts.autoDismissMs) && opts.autoDismissMs > 0) {
      scheduleAutoDismiss(opts.autoDismissMs);
    }
    document.dispatchEvent(new CustomEvent('rc-intro-opened'));
  }

  function isOpen() {
    return openFlag;
  }

  // Click anywhere on canvas or press Escape / Enter / Space to enter
  cv.addEventListener('click', (e) => {
    if (!openFlag) return;
    e.stopPropagation();
    dismiss(false);
  });

  document.addEventListener('keydown', (e) => {
    if (!openFlag) return;
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      dismiss(false);
    }
  });

  // Auto-show ONLY on fresh user visit when !location.search.includes('nointro') AND !navigator.webdriver
  const shouldAutoShow = !location.search.includes('nointro') && !navigator.webdriver;
  if (shouldAutoShow) {
    const startAutoIntro = () => open({ autoDismissMs: AUTO_DISMISS_MS });
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startAutoIntro, { once: true });
    } else {
      startAutoIntro();
    }
  }

  window.RC_INTRO = {
    open,
    dismiss,
    isOpen,
  };
})();
