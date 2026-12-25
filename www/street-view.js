/* street-view.js?v=20261225a — Clean Street View from SWF StreetViewScene, FriendsBar2,
 * FoodkingBillBoard, customized player exterior (sim.state.exterior), and
 * Classic / Gourmet / Halloween street theme backdrops.
 */
(function () {
  'use strict';

  const NEIGHBORS = [
    { rank: 7, rest: "Taylor's Version", name: 'anahel', level: 31, score: 445796, bld: 'outdoor_asset:11', roof: 'outdoor_asset:590' },
    { rank: 6, rest: 'Xanandra', name: 'Xanandra', level: 31, score: 468573, bld: 'outdoor_asset:13', roof: 'outdoor_asset:592' },
    { rank: 5, rest: 'agustinap', name: 'agustinap', level: 33, score: 596104, bld: 'outdoor_asset:11', roof: 'outdoor_asset:590' },
    { rank: 4, rest: 'Galadia', name: 'Infinite', level: 33, score: 631448, bld: 'outdoor_asset:13', roof: 'outdoor_asset:592' },
    { rank: 3, rest: 'Sarbosa', name: 'Sarbosa', level: 33, score: 640702, bld: 'outdoor_asset:11', roof: 'outdoor_asset:590' },
    { rank: 2, rest: 'LA CARLITA', name: 'RUBENSB', level: 40, score: 1221097, bld: 'outdoor_asset:13', roof: 'outdoor_asset:592' },
    { rank: 1, rest: 'OSAKER', name: 'Sataa_Andagii', level: 42, score: 1369976, bld: 'outdoor_asset:11', roof: 'outdoor_asset:590' },
  ];

  const STREET_THEMES = [
    {
      key: 'classic',
      label: 'Classic',
      skyTop: '#4ea8e0',
      skyBot: '#a9def7',
      sidewalk: '#d8a6a8',
      roadFill: '#8b8e94',
      cityKey: 'city',
      cityCloseKey: 'cityClose',
      roadKey: 'road',
    },
    {
      key: 'gourmet',
      label: 'Gourmet',
      skyTop: '#f09c5a',
      skyBot: '#ffe2ad',
      sidewalk: '#e3c39b',
      roadFill: '#7d7a84',
      cityKey: 'cityGourmet',
      cityCloseKey: 'cityCloseGourmet',
      roadKey: 'roadGourmet',
    },
    {
      key: 'halloween',
      label: 'Halloween',
      skyTop: '#1d1438',
      skyBot: '#5e3473',
      sidewalk: '#8e7896',
      roadFill: '#474352',
      cityKey: 'cityHalloween',
      cityCloseKey: 'cityCloseHalloween',
      roadKey: 'road',
    },
  ];

  const cv = document.createElement('canvas');
  cv.id = 'rc-street-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:61;display:none;cursor:pointer;background:#5bb3e8';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let isOpenFlag = false;
  let rafId = 0;
  let scrollIdx = 0;
  let visitToast = '';
  let visitToastUntil = 0;
  let themeIdx = 0;
  let sp = null;
  let hits = [];
  const extSpriteCache = new Map();

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  const CLEAN_SPRITE_KEY = {
    GoodRoof: 'outdoor_asset:283',
    CrapRoof: 'outdoor_asset:28',
    CupcakeRoof: 'outdoor_asset:32',
    NestRoof: 'outdoor_asset:574',
    SpookyRoof: 'outdoor_asset:698',
    SaloonRoof: 'outdoor_asset:644',
    EgyptianRoof: 'outdoor_asset:274',
  };
  const DEFAULT_EXTERIOR = {
    roof: 'GoodRoof',
    door: 'Door01',
    window: 'Window01',
    sign: 'Sign01',
  };

  function getExteriorSprite(cls) {
    if (!cls || !window.RC_SWF) return null;
    const key = CLEAN_SPRITE_KEY[cls] || cls;
    if (extSpriteCache.has(key)) return extSpriteCache.get(key);
    const spr = window.RC_SWF.sprite(key, 0, 1.0);
    const valid = (spr && spr.cv && spr.w > 0 && spr.h > 0) ? spr : null;
    extSpriteCache.set(key, valid);
    return valid;
  }

  async function ensureSprites() {
    if (sp) return sp;
    await window.RC_SWF.ensureLibs(['game_asset', 'outdoor_asset']);
    extSpriteCache.clear();
    const S = window.RC_SWF;
    sp = {
      clouds: S.sprite('Clouds', 0, 0.75),
      city: S.sprite('CityScape', 0, 0.5),
      cityClose: S.sprite('CityScapeClose', 0, 0.5),
      cityGourmet: S.sprite('CityScapeGourmet', 0, 0.5),
      cityCloseGourmet: S.sprite('CityScapeCloseGourmet', 0, 0.5),
      roadGourmet: S.sprite('SidewalkRoadGourmet', 0, 0.75),
      cityHalloween: S.sprite('HalloWeenCityScape', 0, 0.5),
      cityCloseHalloween: S.sprite('HalloweenCityScapeClose', 0, 0.5),
      stars: S.sprite('StarRating', 4, 1.0),
      road: S.sprite('SidewalkRoad', 0, 0.75),
      win1: S.sprite('Window01', 0, 1.0),
      win2: S.sprite('Window02', 0, 1.0),
      billboard: S.sprite('FoodkingBillBoard', 0, 1.0),
      cardBg: S.sprite('game_asset:1161', 0, 1.0),
      banner: S.sprite('Sign02', 0, 1.0),
      levelIcon: S.sprite('game_asset:1092', 0, 0.8),
      cashIcon: S.sprite('CashIcon', 0, 1.0),
      myRest: S.sprite('game_asset:1216', 0, 0.55),
      randStreet: S.sprite('game_asset:597', 0, 0.95),
      gourmetStreet: S.sprite('game_asset:501', 0, 0.95),
      // Gunakan sub-sprite bersih (game_asset:582 & game_asset:501) tanpa kotak hitam/latar kotor
      customiseBtn: S.sprite('game_asset:582', 0, 0.95)
        || S.sprite('game_asset:605', 0, 0.95)
        || S.sprite('CustomiseBuildingScene', 0, 0.45),
      themeBtn: S.sprite('game_asset:501', 0, 0.95),
      photo: S.sprite('game_asset:588', 0, 0.95),
      arrowL: S.sprite('Arrow', 0, 1.0),
      arrowR: S.sprite('ArrowRight', 0, 1.0),
      door: S.sprite('Door01', 0, 1.0),
      blds: {
        'outdoor_asset:11': S.sprite('outdoor_asset:11', 0, 1.0),
        'outdoor_asset:13': S.sprite('outdoor_asset:13', 0, 1.0),
      },
      roofs: {
        'outdoor_asset:590': S.sprite('outdoor_asset:590', 0, 1.0),
        'outdoor_asset:592': S.sprite('outdoor_asset:592', 0, 1.0),
      },
    };
    return sp;
  }

  function render() {
    rafId = 0;
    if (!isOpenFlag) return;
    rafId = requestAnimationFrame(render);
    if (!sp) return;
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const st = window.RC_SIM?.sim?.state || { name: 'My Restaurant', coins: 1000, level: 1, points: 0 };
    const theme = STREET_THEMES[themeIdx] || STREET_THEMES[0];

    // 1. Sky gradient + SWF Clouds + Theme CityScape + Sidewalk + Road
    const horizonY = Math.round(H * 0.58);
    const skyGrad = g.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, theme.skyTop);
    skyGrad.addColorStop(1, theme.skyBot);
    g.fillStyle = skyGrad;
    g.fillRect(0, 0, W, horizonY);

    if (sp.clouds) {
      g.save();
      if (theme.key === 'halloween') g.globalAlpha = 0.5;
      const s = W / sp.clouds.w;
      g.drawImage(sp.clouds.cv, 0, horizonY - sp.clouds.h * s * 1.05, W, sp.clouds.h * s);
      g.restore();
    }
    // 100% authentic SWF CityScape + CityScapeClose for active theme (Classic / Gourmet / Halloween)
    const citySpr = sp[theme.cityKey] || sp.city;
    const cityCloseSpr = sp[theme.cityCloseKey] || sp.cityClose;
    const roadSpr = sp[theme.roadKey] || sp.road;

    if (citySpr) {
      const s = W / citySpr.w;
      const ch = citySpr.h * s;
      g.drawImage(citySpr.cv, 0, horizonY - ch * 0.62, W, ch);
    }
    if (cityCloseSpr) {
      const s = W / cityCloseSpr.w;
      const ch = cityCloseSpr.h * s;
      g.drawImage(cityCloseSpr.cv, 0, horizonY - ch * 0.96, W, ch);
    }

    // Sidewalk + road
    g.fillStyle = theme.sidewalk;
    g.fillRect(0, horizonY, W, 28);
    g.fillStyle = theme.roadFill;
    g.fillRect(0, horizonY + 28, W, H - horizonY - 28);
    if (roadSpr) {
      g.drawImage(roadSpr.cv, 0, horizonY, W, Math.min(180, H - horizonY));
    }

    // 2. Top-left Wallet (clean CashIcon)
    if (sp.cashIcon) S.drawCenter(g, sp.cashIcon, 34, 24, 0.9, 0.9);
    S.text(g, String(Math.floor(st.coins ?? 0)), 62, 24, { size: 16, align: 'left' });

    // 3. Visible Neighbor Restaurants + Player Restaurant + FoodkingBillBoard
    const activeIdx = ((scrollIdx % NEIGHBORS.length) + NEIGHBORS.length) % NEIGHBORS.length;
    const n1 = NEIGHBORS[activeIdx];
    const n2 = {
      rest: st.name || 'My Restaurant',
      name: 'You',
      level: st.level ?? 1,
      score: Math.floor(st.points ?? 0),
      bld: 'outdoor_asset:13',
      roof: 'outdoor_asset:592',
    };
    const vis = [
      { data: n1, x: W * 0.24, seed: activeIdx + 2, isOwn: false },
      { data: n2, x: W * 0.54, seed: st.staff?.[0]?.id ?? 1, isOwn: true },
    ];
    const av = window.RC_AVATAR;
    const ext = (st.exterior && typeof st.exterior === 'object') ? st.exterior : {};

    vis.forEach(({ data, x, seed, isOwn }, idx) => {
      // Clean warm stone/wood facade (avoiding SWF black mask shape)
      const bw = 204, bh = 104, bx0 = x - bw / 2, by0 = horizonY - bh + 2;
      g.save();
      g.fillStyle = idx === 0 ? '#dcd4c4' : '#d8b47c';
      g.strokeStyle = '#6f5a40';
      g.lineWidth = 2;
      g.fillRect(bx0, by0, bw, bh);
      g.strokeRect(bx0, by0, bw, bh);
      // Subtle horizontal plank / stone lines
      g.strokeStyle = idx === 0 ? 'rgba(130,120,105,0.28)' : 'rgba(120,80,35,0.28)';
      g.lineWidth = 1;
      for (let yy = by0 + 16; yy < by0 + bh; yy += 16) {
        g.beginPath(); g.moveTo(bx0, yy); g.lineTo(bx0 + bw, yy); g.stroke();
      }
      g.restore();

      // Apply player's customized exterior (roof, door, windows, sign) matching Customize Exterior defaults
      const ownExt = { ...DEFAULT_EXTERIOR, ...ext };
      const winSpr = isOwn
        ? (getExteriorSprite(ownExt.window) || sp.win1)
        : sp.win1;
      const doorSpr = isOwn
        ? (getExteriorSprite(ownExt.door) || sp.door)
        : sp.door;
      const rSpr = isOwn
        ? (getExteriorSprite(ownExt.roof) || sp.roofs[data.roof])
        : sp.roofs[data.roof];
      const signSpr = isOwn ? getExteriorSprite(ownExt.sign) : null;

      if (winSpr) {
        S.drawFit(g, winSpr, x - 64, horizonY - 38, 34, 44);
        S.drawFit(g, winSpr, x + 64, horizonY - 38, 34, 44);
      }
      if (doorSpr) {
        // Anchor dasar pintu pas di atas trotoar (horizonY + 2)
        const dScale = Math.min(58 / Math.max(1, doorSpr.w), 64 / Math.max(1, doorSpr.h));
        const dw = doorSpr.w * dScale, dh = doorSpr.h * dScale;
        g.drawImage(doorSpr.cv, x - dw / 2, horizonY + 2 - dh, dw, dh);
      }
      if (rSpr) {
        // Anchor dasar atap pas di tepi atas fasad (by0 + 6) agar atap tinggi tidak mengambang/menutupi sign
        const rScale = Math.min(236 / Math.max(1, rSpr.w), 88 / Math.max(1, rSpr.h));
        const rw = rSpr.w * rScale, rh = rSpr.h * rScale;
        g.drawImage(rSpr.cv, x - rw / 2, by0 + 8 - rh, rw, rh);
      }

      // Restaurant sign on building facade (rapi di bawah cucuran atap, di atas pintu)
      if (signSpr) {
        S.drawFit(g, signSpr, x, horizonY - 82, 134, 32);
        S.text(g, data.rest, x, horizonY - 82, {
          size: 12,
          color: '#4a2e10',
          stroke: '#fff7de',
          strokeWidth: 2,
          maxWidth: 112,
        });
      } else {
        g.save();
        g.fillStyle = '#f5d97e';
        g.strokeStyle = '#7c5321';
        g.lineWidth = 2;
        g.beginPath();
        g.roundRect(x - 62, horizonY - 96, 124, 24, 5);
        g.fill();
        g.stroke();
        g.restore();
        S.text(g, data.rest, x, horizonY - 84, { size: 12, color: '#4a2e10', strokeWidth: 0 });
      }

      // Building click hitbox: own restaurant returns home; neighbor opens gift panel
      hits.push({
        x: bx0, y: by0 - 40, w: bw, h: bh + 40,
        fn: () => {
          if (isOwn) { close(); return; }
          const sim = window.RC_SIM?.sim;
          const res = sim?.visitFriend?.(data.name || idx, data.name || 'Friend');
          if (res?.ok) {
            visitToast = `Visited ${res.name}: +${res.coins} coins & +1 ${res.ingredient}!`;
            visitToastUntil = performance.now() + 3400;
            try { window.RC_SIM?.save?.(); } catch {}
          } else {
            visitToast = `Already visited ${data.name || 'Friend'} today — send a gift!`;
            visitToastUntil = performance.now() + 2600;
            if (window.RC_GIFT?.open) window.RC_GIFT.open();
          }
        },
      });

      // Top player info card
      g.save();
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#707070';
      g.lineWidth = 2;
      g.fillRect(x - 28, 22, 56, 56);
      g.strokeRect(x - 28, 22, 56, 56);
      g.restore();
      if (av?.sprite) {
        const fr = av.sprite('waiter', seed);
        if (fr) g.drawImage(fr, 26, 24, 76, 62, x - 24, 26, 48, 48);
      }
      if (sp.levelIcon) S.drawCenter(g, sp.levelIcon, x + 36, 68, 0.72, 0.72);
      S.text(g, String(data.level), x + 56, 68, { size: 14 });
      if (idx === 0 && sp.stars) {
        S.drawFit(g, sp.stars, x + 104, 34, 112, 24);
      }
      S.text(g, data.name, x, 94, { size: 13 });
      S.text(g, String(data.score), x, 110, { size: 12 });
    });

    if (sp.billboard) {
      S.drawFit(g, sp.billboard, W * 0.84, horizonY - 48, 220, 155);
      hits.push({
        x: W * 0.84 - 110, y: horizonY - 125, w: 220, h: 155,
        fn: () => { window.RC_FOODKING?.open?.(); },
      });
    }

    // Strolling sidewalk NPCs
    if (av?.sprite) {
      const now = performance.now();
      const tWalk = (now * 0.00004) % 1;
      const walkPhase = (now * 0.002) % 1;
      const walkers = [
        { role: 'waiter', seed: 3, base: 0.19, dir: 1 },
        { role: 'cook', seed: 5, base: 0.27, dir: -1 },
        { role: 'waiter', seed: 7, base: 0.71, dir: 1 },
        { role: 'cook', seed: 9, base: 0.83, dir: -1 },
      ];
      for (const wk of walkers) {
        const wx = ((wk.base + wk.dir * tWalk * 0.12 + 1) % 1) * W;
        const fr = (typeof av.posed === 'function'
          ? av.posed(wk.role, wk.seed, 'walk', walkPhase, wk.dir > 0 ? 4 : 0)
          : null) || av.sprite(wk.role, wk.seed);
        if (fr) {
          g.save();
          g.translate(wx, horizonY + 12);
          if (typeof av.posed !== 'function' && wk.dir < 0) g.scale(-1, 1);
          g.drawImage(fr, 0, 0, fr.width, fr.height, -28, -56, 56, 56);
          g.restore();
        }
      }
    }

    // Left / Right street scroll arrows
    if (sp.arrowL) S.drawCenter(g, sp.arrowL, 30, H * 0.45, 1.1, 1.1);
    hits.push({ x: 8, y: H * 0.45 - 28, w: 44, h: 56, fn: () => { scrollIdx = (scrollIdx - 1 + NEIGHBORS.length) % NEIGHBORS.length; } });
    if (sp.arrowR) S.drawCenter(g, sp.arrowR, W - 30, H * 0.45, 1.1, 1.1);
    hits.push({ x: W - 52, y: H * 0.45 - 28, w: 44, h: 56, fn: () => { scrollIdx = (scrollIdx + 1) % NEIGHBORS.length; } });

    if (visitToast && performance.now() < visitToastUntil) {
      g.save();
      const tw = Math.min(W - 40, 440);
      g.fillStyle = 'rgba(28, 36, 48, 0.90)';
      g.strokeStyle = '#f8c300';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect((W - tw) / 2, 126, tw, 36, 10);
      g.fill();
      g.stroke();
      g.restore();
      S.text(g, visitToast, W / 2, 144, { size: 13, color: '#fff8d6', stroke: '#1b1b1b', strokeWidth: 3 });
    }

    // 4. Bottom FriendsBar2 (760x180)
    const scale = Math.min(1.02, Math.max(0.62, (W - 24) / 760));
    const pw = 760 * scale, ph = 180 * scale;
    const bx = (W - pw) / 2;
    const by = H - ph - 8;
    const px = (x) => bx + x * scale;
    const py = (y) => by + y * scale;

    g.save();
    g.fillStyle = '#f6f6f4';
    g.strokeStyle = '#6c6c6c';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(bx, by, pw, ph, 14 * scale);
    g.fill();
    g.stroke();
    g.restore();

    // Top-dock buttons sitting cleanly above the rim
    if (sp.myRest) S.drawCenter(g, sp.myRest, px(36), py(-14), scale * 0.62, scale * 0.62);
    hits.push({ x: px(10), y: py(-38), w: 52 * scale, h: 48 * scale, fn: () => close() });

    if (sp.randStreet) S.drawCenter(g, sp.randStreet, px(96), py(-14), scale * 0.85, scale * 0.85);
    hits.push({ x: px(70), y: py(-38), w: 52 * scale, h: 48 * scale, fn: () => { scrollIdx = (scrollIdx + 1) % NEIGHBORS.length; } });

    if (sp.gourmetStreet) S.drawCenter(g, sp.gourmetStreet, px(158), py(-14), scale * 0.85, scale * 0.85);
    hits.push({ x: px(132), y: py(-38), w: 52 * scale, h: 48 * scale, fn: () => { scrollIdx = NEIGHBORS.length - 1; } });

    // Customize Exterior SWF button (house-wrench / ButtonOutside)
    if (sp.customiseBtn) {
      S.drawFit(g, sp.customiseBtn, px(236), py(-16), 52 * scale, 48 * scale);
    } else {
      g.save();
      g.fillStyle = '#ffdf5c';
      g.strokeStyle = '#6c4814';
      g.lineWidth = 2 * scale;
      g.beginPath();
      g.roundRect(px(210), py(-36), 52 * scale, 40 * scale, 10 * scale);
      g.fill();
      g.stroke();
      g.restore();
    }
    S.text(g, 'Exterior', px(236), py(4), { size: Math.round(10 * scale), color: '#fff7d6', stroke: '#3b2208' });
    hits.push({
      x: px(208), y: py(-40), w: 56 * scale, h: 52 * scale,
      fn: () => { window.RC_EXTERIOR?.open?.(); },
    });

    // Street Theme Toggle SWF button (cycles Classic -> Gourmet -> Halloween)
    if (sp.themeBtn) {
      S.drawFit(g, sp.themeBtn, px(316), py(-16), 52 * scale, 48 * scale);
    } else {
      g.save();
      g.fillStyle = theme.key === 'halloween' ? '#5c387a' : theme.key === 'gourmet' ? '#e89d4a' : '#58a8df';
      g.strokeStyle = '#3b2208';
      g.lineWidth = 2 * scale;
      g.beginPath();
      g.roundRect(px(290), py(-36), 52 * scale, 40 * scale, 10 * scale);
      g.fill();
      g.stroke();
      g.restore();
    }
    S.text(g, theme.label, px(316), py(4), { size: Math.round(10 * scale), color: '#fff7d6', stroke: '#3b2208' });
    hits.push({
      x: px(288), y: py(-40), w: 56 * scale, h: 52 * scale,
      fn: () => {
        themeIdx = (themeIdx + 1) % STREET_THEMES.length;
        window.RC_AUDIO?.play?.('SfxPlaceItem');
      },
    });

    if (sp.photo) S.drawCenter(g, sp.photo, px(540), py(-14), scale * 0.85, scale * 0.85);
    hits.push({ x: px(514), y: py(-38), w: 52 * scale, h: 48 * scale, fn: () => { window.RC_PHOTO?.open?.(); } });

    // 7 Clean Friend Cards (ranks 7..1) — zero black boxes, crisp vertical layout!
    const cardXs = [95, 190, 285, 380, 475, 570, 665];
    const cardW = 86 * scale, cardH = 144 * scale;
    const cardTop = by + 24 * scale;

    NEIGHBORS.forEach((n, i) => {
      const fx = bx + cardXs[i] * scale;
      const isActive = i === activeIdx;

      // Clean card box
      g.save();
      g.fillStyle = isActive ? '#fff7d6' : '#e8eaed';
      g.strokeStyle = isActive ? '#e0a000' : '#6c6c6c';
      g.lineWidth = isActive ? 2.5 : 1.5;
      g.beginPath();
      g.roundRect(fx - cardW / 2, cardTop, cardW, cardH, 6 * scale);
      g.fill();
      g.stroke();

      // Top restaurant name pill
      g.fillStyle = '#fffdf5';
      g.beginPath();
      g.roundRect(fx - cardW / 2 + 2, cardTop - 8 * scale, cardW - 4, 20 * scale, 5 * scale);
      g.fill();
      g.stroke();

      // Portrait frame inside card
      const pf = 48 * scale;
      g.fillStyle = '#ffffff';
      g.fillRect(fx - pf / 2, cardTop + 34 * scale, pf, pf);
      g.strokeRect(fx - pf / 2, cardTop + 34 * scale, pf, pf);
      g.restore();

      S.text(g, n.rest.slice(0, 12), fx, cardTop + 2 * scale, { size: Math.round(9.5 * scale), color: '#4a351e', strokeWidth: 0 });
      S.text(g, String(n.rank), fx, cardTop + 22 * scale, { size: Math.round(14 * scale) });

      if (av?.sprite) {
        const fr = av.sprite('waiter', i + 2);
        if (fr) g.drawImage(fr, 26, 24, 76, 62, fx - 21 * scale, cardTop + 37 * scale, 42 * scale, 42 * scale);
      }

      if (sp.levelIcon) S.drawCenter(g, sp.levelIcon, fx + 20 * scale, cardTop + 76 * scale, scale * 0.55, scale * 0.55);
      S.text(g, String(n.level), fx + 34 * scale, cardTop + 78 * scale, { size: Math.round(11 * scale) });

      S.text(g, n.name, fx, cardTop + 104 * scale, { size: Math.round(10 * scale) });
      S.text(g, String(n.score), fx, cardTop + 122 * scale, { size: Math.round(10 * scale) });

      hits.push({
        x: fx - cardW / 2, y: cardTop, w: cardW, h: cardH,
        fn: () => { scrollIdx = i; },
      });
    });

    if (sp.arrowL) S.drawCenter(g, sp.arrowL, px(26), py(94), scale * 0.9, scale * 0.9);
    hits.push({ x: px(8), y: py(68), w: 36 * scale, h: 52 * scale, fn: () => { scrollIdx = (scrollIdx - 1 + NEIGHBORS.length) % NEIGHBORS.length; } });
    if (sp.arrowR) S.drawCenter(g, sp.arrowR, px(734), py(94), scale * 0.9, scale * 0.9);
    hits.push({ x: px(716), y: py(68), w: 36 * scale, h: 52 * scale, fn: () => { scrollIdx = (scrollIdx + 1) % NEIGHBORS.length; } });
  }

  cv.addEventListener('click', (e) => {
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) {
        h.fn();
        return;
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpenFlag && !window.RC_EXTERIOR?.isOpen?.()) close();
  });

  async function open() {
    isOpenFlag = true;
    cv.style.display = 'block';
    await ensureSprites();
    if (isOpenFlag && !rafId) rafId = requestAnimationFrame(render);
  }

  function close() {
    isOpenFlag = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    cv.style.display = 'none';
  }

  window.RC_STREET_VIEW = {
    open,
    close,
    toggle: () => isOpenFlag ? close() : open(),
    isOpen: () => isOpenFlag,
    theme: () => STREET_THEMES[themeIdx].key,
    cycleTheme: () => {
      themeIdx = (themeIdx + 1) % STREET_THEMES.length;
      return STREET_THEMES[themeIdx].key;
    },
  };
})();
