/* intro-splash.js — Authentic 1:1 Restaurant City Splash / Intro Street Screen.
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

  const TRANSITION_MS = 450;
  const AUTO_DISMISS_MS = 3500;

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
          clouds: pick('Clouds', 0, 0.75, 1024),
          city: pick('CityScape', 0, 0.55, 1024),
          cityClose: pick('CityScapeClose', 0, 0.55, 1024),
          road: pick('SidewalkRoad', 0, 0.75, 1024),
          tree1: pick('Tree1', 0, 0.95, 512),
          tree2: pick('Tree2', 0, 0.95, 512),
          trashBin: pick('TrashBin', 0, 1.1, 256),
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

  // ---- Scene Layer 1: Sky & Drifting Fluffy White Clouds ----
  function drawSkyAndClouds(ctx, elapsedSec, horizonY, sc) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, '#369be6');
    skyGrad.addColorStop(0.55, '#6ec2f5');
    skyGrad.addColorStop(1, '#bce8ff');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, horizonY + 4);

    // Optional SWF cloud band blended softly behind drifting foreground puffs
    if (isNonBlankSprite(sp.clouds)) {
      ctx.save();
      ctx.globalAlpha = 0.52;
      const cw = W;
      const ch = sp.clouds.h * (cw / sp.clouds.w);
      const driftX = (elapsedSec * 9) % cw;
      ctx.drawImage(sp.clouds.cv, driftX - cw, horizonY - ch * 1.18, cw, ch);
      ctx.drawImage(sp.clouds.cv, driftX, horizonY - ch * 1.18, cw, ch);
      ctx.restore();
    }

    // Crisp multi-puff fluffy white clouds gently drifting
    for (const c of CLOUDS) {
      const cx = (((c.x + elapsedSec * c.speed) % 1.24) - 0.12) * W;
      const cy = c.y * horizonY;
      const r = 24 * c.s * sc;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.arc(cx - r * 1.15, cy + r * 0.18, r * 0.72, 0, Math.PI * 2);
      ctx.arc(cx - r * 0.45, cy - r * 0.18, r * 0.96, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.42, cy - r * 0.08, r * 0.88, 0, Math.PI * 2);
      ctx.arc(cx + r * 1.12, cy + r * 0.22, r * 0.66, 0, Math.PI * 2);
      ctx.fill();

      // Soft flat cloud base
      ctx.fillRect(cx - r * 1.15, cy + r * 0.18, r * 2.27, r * 0.72);
      ctx.restore();
    }
  }

  // ---- Scene Layer 2: Distant Blue-Teal Skyline Silhouette + Ferris Wheel ----
  function drawSkylineAndFerrisWheel(ctx, elapsedSec, horizonY, sc) {
    // Distant Ferris wheel (right-center behind skyline)
    const fwX = W * 0.77;
    const fwY = horizonY - 122 * sc;
    const fwR = 54 * sc;
    const rot = elapsedSec * 0.12;

    ctx.save();
    ctx.strokeStyle = '#6da9c8';
    ctx.fillStyle = '#6da9c8';
    // A-frame support legs
    ctx.lineWidth = 3.2 * sc;
    ctx.beginPath();
    ctx.moveTo(fwX - 24 * sc, horizonY - 12 * sc);
    ctx.lineTo(fwX, fwY);
    ctx.lineTo(fwX + 24 * sc, horizonY - 12 * sc);
    ctx.stroke();

    // Outer and inner wheel rings
    ctx.lineWidth = 2.6 * sc;
    ctx.beginPath();
    ctx.arc(fwX, fwY, fwR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.6 * sc;
    ctx.beginPath();
    ctx.arc(fwX, fwY, fwR * 0.64, 0, Math.PI * 2);
    ctx.stroke();

    // 12 spokes + hanging gondolas
    for (let i = 0; i < 12; i++) {
      const a = rot + (i * Math.PI) / 6;
      const gx = fwX + Math.cos(a) * fwR;
      const gy = fwY + Math.sin(a) * fwR;
      ctx.lineWidth = 1.4 * sc;
      ctx.beginPath();
      ctx.moveTo(fwX, fwY);
      ctx.lineTo(gx, gy);
      ctx.stroke();

      ctx.beginPath();
      ctx.roundRect(gx - 4.5 * sc, gy + 1.5 * sc, 9 * sc, 7 * sc, 2 * sc);
      ctx.fill();
    }
    // Hub
    ctx.beginPath();
    ctx.arc(fwX, fwY, 5 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp blue-teal distant city skyline silhouette
    const buildings = [
      { x: 0.00, w: 0.065, h: 118, spire: false },
      { x: 0.06, w: 0.052, h: 162, spire: true },
      { x: 0.11, w: 0.068, h: 98, spire: false },
      { x: 0.175, w: 0.058, h: 145, spire: false },
      { x: 0.23, w: 0.048, h: 184, spire: true },
      { x: 0.275, w: 0.072, h: 112, spire: false },
      { x: 0.345, w: 0.056, h: 132, spire: false },
      { x: 0.40, w: 0.062, h: 92, spire: false },
      { x: 0.55, w: 0.058, h: 116, spire: false },
      { x: 0.605, w: 0.052, h: 158, spire: true },
      { x: 0.655, w: 0.064, h: 104, spire: false },
      { x: 0.72, w: 0.050, h: 86, spire: false },
      { x: 0.82, w: 0.058, h: 140, spire: false },
      { x: 0.875, w: 0.060, h: 174, spire: true },
      { x: 0.93, w: 0.075, h: 115, spire: false },
    ];

    ctx.save();
    const skySilGrad = ctx.createLinearGradient(0, horizonY - 190 * sc, 0, horizonY);
    skySilGrad.addColorStop(0, '#74b4d2');
    skySilGrad.addColorStop(1, '#4f8eb0');
    ctx.fillStyle = skySilGrad;
    for (const b of buildings) {
      const bx = b.x * W;
      const bw = b.w * W + 2;
      const bh = b.h * sc;
      const by = horizonY - bh;
      ctx.fillRect(bx, by, bw, bh + 4);
      if (b.spire) {
        ctx.beginPath();
        ctx.moveTo(bx + bw * 0.25, by);
        ctx.lineTo(bx + bw * 0.5, by - 22 * sc);
        ctx.lineTo(bx + bw * 0.75, by);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();

    // Layer authentic SWF CityScape & CityScapeClose if non-blank
    if (isNonBlankSprite(sp.city)) {
      ctx.save();
      ctx.globalAlpha = 0.72;
      const s = W / sp.city.w;
      const ch = sp.city.h * s;
      ctx.drawImage(sp.city.cv, 0, horizonY - ch * 0.64, W, ch);
      ctx.restore();
    }
    if (isNonBlankSprite(sp.cityClose)) {
      ctx.save();
      ctx.globalAlpha = 0.78;
      const s = W / sp.cityClose.w;
      const ch = sp.cityClose.h * s;
      ctx.drawImage(sp.cityClose.cv, 0, horizonY - ch * 0.96, W, ch);
      ctx.restore();
    }
  }

  // ---- Scene Layer 3: Pine Trees flanking the Street ----
  function drawPineTree(ctx, x, baseY, h, shade) {
    ctx.save();
    // Trunk
    ctx.fillStyle = '#5c3d24';
    ctx.fillRect(x - h * 0.06, baseY - h * 0.22, h * 0.12, h * 0.24);

    // 3 tiered pine triangles
    const tiers = [
      { y: 0.18, w: 0.42, th: 0.40 },
      { y: 0.44, w: 0.34, th: 0.36 },
      { y: 0.68, w: 0.24, th: 0.34 },
    ];
    for (const t of tiers) {
      const ty = baseY - h * t.y;
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(x - h * t.w, ty);
      ctx.lineTo(x, ty - h * t.th);
      ctx.lineTo(x + h * t.w, ty);
      ctx.closePath();
      ctx.fill();

      // Lighter sunlit left face
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath();
      ctx.moveTo(x - h * t.w, ty);
      ctx.lineTo(x, ty - h * t.th);
      ctx.lineTo(x, ty);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStreetTrees(ctx, horizonY, sc) {
    const leftPositions = [
      { x: W * 0.05, h: 122 * sc, c: '#2e6b3e' },
      { x: W * 0.13, h: 146 * sc, c: '#397f48' },
      { x: W * 0.22, h: 112 * sc, c: '#2a5f38' },
      { x: W * 0.29, h: 96 * sc, c: '#3f8a50' },
    ];
    const rightPositions = [
      { x: W * 0.71, h: 98 * sc, c: '#3f8a50' },
      { x: W * 0.78, h: 116 * sc, c: '#2a5f38' },
      { x: W * 0.87, h: 148 * sc, c: '#397f48' },
      { x: W * 0.95, h: 126 * sc, c: '#2e6b3e' },
    ];

    for (const p of leftPositions.concat(rightPositions)) {
      drawPineTree(ctx, p.x, horizonY + 4 * sc, p.h, p.c);
    }

    // Accentuate with SWF Tree1 / Tree2 at far edges if available
    if (isNonBlankSprite(sp.tree1)) {
      drawFit(ctx, sp.tree1, W * 0.16, horizonY - 46 * sc, 94 * sc, 118 * sc);
    }
    if (isNonBlankSprite(sp.tree2)) {
      drawFit(ctx, sp.tree2, W * 0.84, horizonY - 46 * sc, 94 * sc, 118 * sc);
    }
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

  // ---- Scene Layer 5: Centered Wooden RESTAURANT CITY Sign at Top ----
  function drawRestaurantCityLogo(ctx, sc) {
    const cx = W / 2;
    const topY = Math.max(76 * sc, H * 0.185);
    const signW = 446 * sc;
    const signH = 114 * sc;
    const sx = cx - signW / 2;
    const sy = topY - signH / 2;

    // Hanging wooden posts / chains from top edge
    ctx.save();
    ctx.fillStyle = '#6e431c';
    ctx.strokeStyle = '#3d220a';
    ctx.lineWidth = 2 * sc;
    ctx.fillRect(sx + 56 * sc, 0, 12 * sc, sy + 12 * sc);
    ctx.strokeRect(sx + 56 * sc, 0, 12 * sc, sy + 12 * sc);
    ctx.fillRect(sx + signW - 68 * sc, 0, 12 * sc, sy + 12 * sc);
    ctx.strokeRect(sx + signW - 68 * sc, 0, 12 * sc, sy + 12 * sc);

    // Outer wooden signboard with drop shadow
    ctx.shadowColor = 'rgba(0,0,0,0.34)';
    ctx.shadowBlur = 18 * sc;
    ctx.shadowOffsetY = 6 * sc;
    const woodGrad = ctx.createLinearGradient(sx, sy, sx, sy + signH);
    woodGrad.addColorStop(0, '#c9853b');
    woodGrad.addColorStop(0.5, '#a86524');
    woodGrad.addColorStop(1, '#7e4714');
    ctx.fillStyle = woodGrad;
    ctx.beginPath();
    ctx.roundRect(sx, sy, signW, signH, 18 * sc);
    ctx.fill();
    ctx.restore();

    // Wood plank grain & beveled inner panel
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(sx, sy, signW, signH, 18 * sc);
    ctx.clip();
    ctx.strokeStyle = 'rgba(65, 32, 8, 0.25)';
    ctx.lineWidth = 1.6 * sc;
    for (let yy = sy + 22 * sc; yy < sy + signH; yy += 22 * sc) {
      ctx.beginPath();
      ctx.moveTo(sx, yy);
      ctx.lineTo(sx + signW, yy);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp outer dark-brown border & inner gold trim
    ctx.save();
    ctx.strokeStyle = '#4c2708';
    ctx.lineWidth = 4 * sc;
    ctx.beginPath();
    ctx.roundRect(sx, sy, signW, signH, 18 * sc);
    ctx.stroke();

    ctx.strokeStyle = '#f3c669';
    ctx.lineWidth = 2.2 * sc;
    ctx.beginPath();
    ctx.roundRect(sx + 7 * sc, sy + 7 * sc, signW - 14 * sc, signH - 14 * sc, 12 * sc);
    ctx.stroke();

    // Corner rivets
    const rivets = [
      [sx + 18 * sc, sy + 18 * sc],
      [sx + signW - 18 * sc, sy + 18 * sc],
      [sx + 18 * sc, sy + signH - 18 * sc],
      [sx + signW - 18 * sc, sy + signH - 18 * sc],
    ];
    ctx.fillStyle = '#f5d27a';
    ctx.strokeStyle = '#5c330d';
    ctx.lineWidth = 1.4 * sc;
    for (const [rx, ry] of rivets) {
      ctx.beginPath();
      ctx.arc(rx, ry, 4.2 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Plate, Fork & Knife Emblem on left-center of sign
    const embX = sx + 64 * sc;
    const embY = topY;
    ctx.save();
    // White dinner plate
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#5d4a3a';
    ctx.lineWidth = 2.4 * sc;
    ctx.beginPath();
    ctx.arc(embX, embY, 27 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#d7d1c8';
    ctx.lineWidth = 1.8 * sc;
    ctx.beginPath();
    ctx.arc(embX, embY, 18.5 * sc, 0, Math.PI * 2);
    ctx.stroke();

    // Silver Fork (left of plate)
    const fx = embX - 33 * sc;
    ctx.strokeStyle = '#e6ecf2';
    ctx.fillStyle = '#e6ecf2';
    ctx.lineWidth = 3.2 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fx, embY - 4 * sc);
    ctx.lineTo(fx, embY + 23 * sc);
    ctx.stroke();
    ctx.lineWidth = 2.1 * sc;
    for (const dx of [-4.5, 0, 4.5]) {
      ctx.beginPath();
      ctx.moveTo(fx + dx * sc, embY - 22 * sc);
      ctx.lineTo(fx + dx * sc, embY - 6 * sc);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(fx - 4.5 * sc, embY - 6 * sc);
    ctx.lineTo(fx + 4.5 * sc, embY - 6 * sc);
    ctx.stroke();

    // Silver Knife (right of plate)
    const kx = embX + 33 * sc;
    ctx.fillStyle = '#e6ecf2';
    ctx.strokeStyle = '#4f5a66';
    ctx.lineWidth = 1.3 * sc;
    ctx.beginPath();
    ctx.moveTo(kx - 2 * sc, embY - 23 * sc);
    ctx.quadraticCurveTo(kx + 6 * sc, embY - 12 * sc, kx + 2 * sc, embY + 1 * sc);
    ctx.lineTo(kx - 2 * sc, embY + 1 * sc);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#e6ecf2';
    ctx.lineWidth = 3.4 * sc;
    ctx.beginPath();
    ctx.moveTo(kx, embY + 1 * sc);
    ctx.lineTo(kx, embY + 23 * sc);
    ctx.stroke();
    ctx.restore();

    // Orange "RESTAURANT" + White "CITY" in Huggable font
    const titleX = cx + 38 * sc;
    drawText(ctx, 'RESTAURANT', titleX, topY - 19 * sc, {
      size: Math.round(35 * sc),
      color: '#ff961c',
      stroke: '#3d1c04',
      strokeWidth: Math.max(4.0, 6.2 * sc),
    });
    drawText(ctx, 'CITY', titleX, topY + 23 * sc, {
      size: Math.round(37 * sc),
      color: '#ffffff',
      stroke: '#3d1c04',
      strokeWidth: Math.max(4.0, 6.2 * sc),
    });

    // Red tilted BETA badge on top-right corner
    ctx.save();
    ctx.translate(sx + signW - 14 * sc, sy + 14 * sc);
    ctx.rotate(0.22);
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = 6 * sc;
    ctx.shadowOffsetY = 2 * sc;
    ctx.fillStyle = '#e32929';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6 * sc;
    ctx.beginPath();
    ctx.roundRect(-34 * sc, -14 * sc, 68 * sc, 28 * sc, 8 * sc);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(sx + signW - 14 * sc, sy + 14 * sc);
    ctx.rotate(0.22);
    drawText(ctx, 'BETA', 0, 1 * sc, {
      size: Math.round(14.5 * sc),
      color: '#ffffff',
      stroke: '#700d0d',
      strokeWidth: Math.max(2.0, 2.8 * sc),
    });
    ctx.restore();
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

    // Street props on the pink-tan brick sidewalk: A-frame Menu Board (left) & Metal Trash Can (right)
    drawAFrameMenuBoard(ctx, bx - 38 * sc, baseY + 12 * sc, sc);
    drawTrashCan(ctx, bx + bw + 38 * sc, baseY + 10 * sc, sc);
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

    const elapsedSec = Math.max(0, (now - openedAt) / 1000);
    const sc = Math.min(1.18, Math.max(0.56, Math.min(W / 920, H / 600)));
    const horizonY = Math.round(H * 0.74);

    let alpha = 1;
    let zoom = 1;
    if (dismissing) {
      const t = Math.min(1, (now - dismissStart) / TRANSITION_MS);
      const ease = 1 - Math.pow(1 - t, 3);
      zoom = 1 + 0.18 * ease;
      alpha = 1 - ease;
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
      const pivotY = horizonY - 34 * sc;
      g.translate(pivotX, pivotY);
      g.scale(zoom, zoom);
      g.translate(-pivotX, -pivotY);
    }

    drawSkyAndClouds(g, elapsedSec, horizonY, sc);
    drawSkylineAndFerrisWheel(g, elapsedSec, horizonY, sc);
    drawStreetTrees(g, horizonY, sc);
    drawSidewalkAndRoad(g, horizonY, sc);
    drawRestaurantCityLogo(g, sc);
    drawPlayerRestaurant(g, horizonY, sc, elapsedSec);

    // Subtle "Click anywhere to enter..." prompt at bottom
    const pulse = 0.68 + 0.32 * Math.sin(elapsedSec * 3.0);
    g.save();
    g.globalAlpha = alpha * pulse;
    drawText(g, 'Click anywhere to enter...', W / 2, H - Math.max(22, 28 * sc), {
      size: Math.round(16 * sc),
      color: '#ffffff',
      stroke: '#2b241c',
      strokeWidth: Math.max(2.6, 3.6 * sc),
    });
    g.restore();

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
