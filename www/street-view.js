/* street-view.js — Street View rendered 100% from SWF StreetViewScene (2592),
 * StreetViewButtonLayer (2590), FriendsBar2 (1779), and outdoor_asset buildings.
 */
(function () {
  'use strict';

  const NEIGHBORS = [
    { rank: 7, rest: "Taylor's Version", name: 'anahel', level: 31, score: 445796, bld: 'Building01', roof: 'Roof03' },
    { rank: 6, rest: 'Xanandra', name: 'Xanandra', level: 31, score: 468573, bld: 'Building02', roof: 'Roof04' },
    { rank: 5, rest: 'agustinap', name: 'agustinap', level: 33, score: 596104, bld: 'Building03', roof: 'Roof05' },
    { rank: 4, rest: 'Galadia', name: 'Infinite', level: 33, score: 631448, bld: 'Building04', roof: 'Roof06' },
    { rank: 3, rest: 'Sarbosa', name: 'Sarbosa', level: 33, score: 640702, bld: 'Building05', roof: 'Roof07' },
    { rank: 2, rest: 'LA CARLITA', name: 'RUBENSB', level: 40, score: 1221097, bld: 'Building06', roof: 'Roof08' },
    { rank: 1, rest: 'OSAKER', name: 'Sataa_Andagii', level: 42, score: 1369976, bld: 'Building07', roof: 'CupcakeRoof' },
  ];

  const cv = document.createElement('canvas');
  cv.id = 'rc-street-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:61;display:none;cursor:pointer;background:#5bb3e8';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let isOpenFlag = false;
  let scrollIdx = 0;
  let sp = null;
  let hits = [];

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  async function ensureSprites() {
    if (sp) return sp;
    await window.RC_SWF.ensureLibs(['game_asset', 'outdoor_asset']);
    const S = window.RC_SWF;
    sp = {
      sky: S.sprite('StreetSky', 0, 1.0),
      clouds: S.sprite('Clouds', 0, 1.0),
      city: S.sprite('CityScape', 0, 1.0),
      cityClose: S.sprite('CityScapeClose', 0, 1.0),
      road: S.sprite('SidewalkRoad', 0, 1.0),
      billboard: S.sprite('FoodkingBillBoard', 0, 1.0),
      panel4: S.sprite('ItemChoosePanel4', 0, 1.0),
      friendCard: S.sprite('FriendListPanelAsset2', 0, 1.0),
      portrait: S.sprite('game_asset:854', 0, 0.9),
      levelIcon: S.sprite('game_asset:1092', 0, 0.8),
      money: await S.loadImg('assets/ui/CoinRewardIcon.png'),
      myRest: S.sprite('game_asset:1216', 0, 0.55),
      randStreet: S.sprite('game_asset:597', 0, 0.95),
      gourmetStreet: S.sprite('game_asset:501', 0, 0.95),
      photo: S.sprite('game_asset:588', 0, 1.0),
      arrowL: S.sprite('Arrow', 0, 1.0),
      arrowR: S.sprite('ArrowRight', 0, 1.0),
      blds: {},
      roofs: {},
    };
    for (const n of NEIGHBORS) {
      sp.blds[n.bld] = S.sprite('Door01', 0, 1.0);
      sp.roofs[n.roof] = S.sprite(n.roof, 0, 1.0);
    }
    return sp;
  }

  function render() {
    if (!isOpenFlag) return;
    requestAnimationFrame(render);
    if (!sp) return;
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const st = window.RC_SIM?.sim?.state || { coins: 7122, level: 7, points: 3270 };

    // 1. StreetViewScene layers (sky, clouds, city, close city, road)
    if (sp.sky) g.drawImage(sp.sky.cv, 0, 0, W, H);
    else { g.fillStyle = '#5bb3e8'; g.fillRect(0, 0, W, H); }

    const horizonY = H * 0.56;
    if (sp.clouds) {
      const s = W / sp.clouds.w;
      g.drawImage(sp.clouds.cv, 0, horizonY - sp.clouds.h * s * 1.1, W, sp.clouds.h * s);
    }
    if (sp.city) {
      const s = W / sp.city.w;
      g.drawImage(sp.city.cv, 0, horizonY - sp.city.h * s * 0.85, W, sp.city.h * s);
    }
    if (sp.cityClose) {
      const s = W / sp.cityClose.w;
      g.drawImage(sp.cityClose.cv, 0, horizonY - sp.cityClose.h * s * 0.65, W, sp.cityClose.h * s);
    }
    if (sp.road) {
      const s = Math.max(W / sp.road.w, (H - horizonY) / sp.road.h);
      g.drawImage(sp.road.cv, 0, horizonY - 20, sp.road.w * s, sp.road.h * s);
    }

    // 2. Wallet top-left
    if (sp.money) S.draw(g, sp.money, 14, 12, 1, 1);
    S.text(g, String(st.coins ?? 0), 96, 26, { size: 15, align: 'left' });

    // 3. Visible Neighbor Restaurants + FoodkingBillBoard
    const n1 = NEIGHBORS[scrollIdx % NEIGHBORS.length];
    const n2 = { rest: 'insider', name: 'insider', level: st.level || 7, score: st.points || 3270, bld: 'Building02', roof: 'Roof04' };
    const vis = [
      { data: n1, x: W * 0.24 },
      { data: n2, x: W * 0.54 },
    ];
    vis.forEach(({ data, x }, idx) => {
      const bSpr = sp.blds[data.bld];
      const rSpr = sp.roofs[data.roof];
      if (bSpr) S.drawFit(g, bSpr, x, horizonY - 28, 220, 140);
      if (rSpr) S.drawFit(g, rSpr, x, horizonY - 82, 230, 80);
      S.text(g, data.rest, x, horizonY - 68, { size: 13 });

      // Top player card
      if (sp.portrait) S.draw(g, sp.portrait, x - 34, 38, 0.85, 0.85);
      if (sp.levelIcon) S.draw(g, sp.levelIcon, x + 28, 72, 0.75, 0.75);
      S.text(g, String(data.level), x + 52, 74, { size: 14 });
      S.text(g, data.name, x, 108, { size: 13 });
      S.text(g, String(data.score), x, 124, { size: 12 });
    });

    if (sp.billboard) {
      S.drawFit(g, sp.billboard, W * 0.84, horizonY - 38, 200, 150);
    }

    // Left / Right street scroll arrows
    if (sp.arrowL) S.draw(g, sp.arrowL, 28, H * 0.45, 1.1, 1.1);
    hits.push({ x: 8, y: H * 0.45 - 28, w: 44, h: 56, fn: () => { scrollIdx = (scrollIdx - 1 + NEIGHBORS.length) % NEIGHBORS.length; } });
    if (sp.arrowR) S.draw(g, sp.arrowR, W - 28, H * 0.45, 1.1, 1.1);
    hits.push({ x: W - 52, y: H * 0.45 - 28, w: 44, h: 56, fn: () => { scrollIdx = (scrollIdx + 1) % NEIGHBORS.length; } });

    // 4. Bottom FriendsBar2 (760x190)
    const scale = Math.min(1.05, Math.max(0.62, (W - 24) / 760));
    const pw = 760 * scale, ph = 190 * scale;
    const bx = (W - pw) / 2;
    const by = H - ph - 6;
    const px = (x) => bx + x * scale;
    const py = (y) => by + y * scale;

    g.save();
    g.fillStyle = '#f4f4f4';
    g.strokeStyle = '#7a7a7a';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(px(0), py(0), pw, ph, 14 * scale);
    g.fill();
    g.stroke();
    g.restore();
    if (sp.panel4) g.drawImage(sp.panel4.cv, px(0), py(0), pw, ph);

    // Top-dock buttons
    if (sp.myRest) S.draw(g, sp.myRest, px(30), py(-14), scale, scale);
    hits.push({ x: px(6), y: py(-38), w: 50 * scale, h: 50 * scale, fn: () => close() });

    if (sp.randStreet) S.draw(g, sp.randStreet, px(90), py(-14), scale, scale);
    hits.push({ x: px(64), y: py(-38), w: 50 * scale, h: 50 * scale, fn: () => { scrollIdx = (scrollIdx + 1) % NEIGHBORS.length; } });

    if (sp.gourmetStreet) S.draw(g, sp.gourmetStreet, px(155), py(-14), scale, scale);
    if (sp.photo) S.draw(g, sp.photo, px(530), py(-14), scale, scale);

    // 7 Friend cards (ranks 7..1)
    const cardXs = [89, 184, 280, 375, 470, 565, 660];
    const av = window.RC_AVATAR;
    NEIGHBORS.forEach((n, i) => {
      const fx = cardXs[i];
      if (sp.friendCard) S.drawCenter(g, sp.friendCard, px(fx), py(96), scale * 0.86, scale * 0.82);
      if (sp.portrait) S.draw(g, sp.portrait, px(fx - 28), py(66), scale * 0.72, scale * 0.72);
      if (av?.sprite) {
        const fr = av.sprite('waiter', i + 2);
        if (fr) g.drawImage(fr, 20, 4, 88, 70, px(fx - 18), py(58), 36 * scale, 34 * scale);
      }
      S.text(g, n.rest, px(fx), py(32), { size: Math.round(10 * scale) });
      S.text(g, String(n.rank), px(fx), py(50), { size: Math.round(14 * scale) });
      S.text(g, String(n.level), px(fx + 26), py(88), { size: Math.round(11 * scale) });
      S.text(g, n.name, px(fx), py(118), { size: Math.round(10 * scale) });
      S.text(g, String(n.score), px(fx), py(134), { size: Math.round(10 * scale) });

      hits.push({
        x: px(fx - 42), y: py(24), w: 84 * scale, h: 124 * scale,
        fn: () => { scrollIdx = i; }
      });
    });

    if (sp.arrowL) S.draw(g, sp.arrowL, px(26), py(96), scale * 0.9, scale * 0.9);
    if (sp.arrowR) S.draw(g, sp.arrowR, px(734), py(96), scale * 0.9, scale * 0.9);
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

  async function open() {
    isOpenFlag = true;
    cv.style.display = 'block';
    await ensureSprites();
    requestAnimationFrame(render);
  }

  function close() {
    isOpenFlag = false;
    cv.style.display = 'none';
  }

  window.RC_STREET_VIEW = { open, close, toggle: () => isOpenFlag ? close() : open(), isOpen: () => isOpenFlag };
})();
