/* exterior-shop.js?v=20261225a — Pure SWF Canvas modals for Restaurant City:
 * 1. Customize Exterior (front.raw / outdoor_asset: Roof, Door, Window, Sign)
 * 2. Delivery Drink Menu (appointment.raw / game_asset: DrinkItem01–DrinkItem07)
 * 3. Jukebox Music Player (MusicPopup / CdRotation / RC_AUDIO)
 *
 * Rendered on #rc-exterior-cv (z-index: 65) using window.RC_SWF + Huggable font.
 * Zero custom HTML/CSS modal chrome.
 */
(function () {
  'use strict';

  const EXTERIOR_DEFAULT = {
    roof: 'GoodRoof',
    door: 'Door01',
    window: 'Window01',
    sign: 'Sign01',
  };

  // Authentic items extracted from remake/data/gamedata/front.raw
  const EXTERIOR_CATALOG = {
    roof: [
      { cls: 'GoodRoof', name: 'Red Tile Roof', cost: 300, id: 2020001 },
      { cls: 'CrapRoof', name: 'Fancy Roof', cost: 700, id: 2020000 },
      { cls: 'CupcakeRoof', name: 'Cupcake Roof', cost: 5500, id: 2020017 },
      { cls: 'NestRoof', name: 'Giant Nest Roof', cost: 8000, id: 2020018 },
      { cls: 'SpookyRoof', name: 'Spooky Roof', cost: 8000, id: 2020019 },
      { cls: 'SaloonRoof', name: 'Saloon Roof', cost: 8000, id: 2020028 },
      { cls: 'EgyptianRoof', name: 'Egyptian Roof', cost: 10000, id: 2020027 },
    ],
    door: [
      { cls: 'Door01', name: 'Simple Door', cost: 250, id: 2010001 },
      { cls: 'Door09', name: 'Green Door', cost: 600, id: 2010008 },
      { cls: 'Door07', name: 'Elegant Door', cost: 700, id: 2010002 },
      { cls: 'Door02', name: 'Elegant Double Door', cost: 1000, id: 2010003 },
      { cls: 'Door03', name: 'Dungeon Door', cost: 1200, id: 2010004 },
      { cls: 'Door08', name: 'Chinese Double Door', cost: 1200, id: 2010009 },
      { cls: 'Door06', name: 'Glass Door', cost: 2000, id: 2010005 },
      { cls: 'Door04', name: 'Glass Double Door', cost: 4000, id: 2010006 },
      { cls: 'Door05', name: 'Posh Double Door', cost: 4000, id: 2010007 },
    ],
    window: [
      { cls: 'Window01', name: 'Simple Window', cost: 150, id: 2000000 },
      { cls: 'Window02', name: 'Arched Window', cost: 400, id: 2000001 },
      { cls: 'Window03', name: 'Elegant Window', cost: 500, id: 2000002 },
      { cls: 'Window04', name: 'Glass Window', cost: 500, id: 2000003 },
      { cls: 'Window05', name: 'Dungeon Window', cost: 700, id: 2000004 },
      { cls: 'Window06', name: 'Green Window', cost: 700, id: 2000005 },
      { cls: 'Window09', name: 'Bamboo Arced Window', cost: 900, id: 2000008 },
      { cls: 'Window07', name: 'Large Green Window', cost: 1000, id: 2000006 },
      { cls: 'Window08', name: 'Chinese Window', cost: 1000, id: 2000007 },
    ],
    sign: [
      { cls: 'Sign01', name: 'Wooden Banner', cost: 150, id: 2070000 },
      { cls: 'Sign04', name: 'Blue Plastic Banner', cost: 450, id: 2070003 },
      { cls: 'Sign05', name: 'Blue Banner', cost: 450, id: 2070004 },
      { cls: 'Sign03', name: 'Orange Banner', cost: 500, id: 2070002 },
      { cls: 'Sign06', name: 'Pink Banner', cost: 650, id: 2070005 },
      { cls: 'Sign02', name: 'Elegant Banner', cost: 1000, id: 2070001 },
      { cls: 'Sign07', name: 'Green Banner', cost: 1000, id: 2070006 },
      { cls: 'Sign08', name: 'Grey Brick Banner', cost: 1200, id: 2070007 },
      { cls: 'Sign09', name: 'Metal Banner', cost: 1200, id: 2070008 },
    ],
  };

  const CATS = [
    { key: 'roof', label: 'Roof', tabCid: 'game_asset:385' },
    { key: 'door', label: 'Door', tabCid: 'game_asset:376' },
    { key: 'window', label: 'Window', tabCid: 'game_asset:391' },
    { key: 'sign', label: 'Sign', tabCid: 'game_asset:394' },
  ];

  // Authentic 7 delivery drinks from remake/data/gamedata/appointment.raw
  // Scaled to playable seconds (15s–90s) while keeping authentic names, costs & original minute labels
  const DRINKS = [
    { cls: 'DrinkItem01', name: 'Glass of Water', cost: 100, origMin: 5, sec: 15, id: 7000000 },
    { cls: 'DrinkItem02', name: 'Espresso', cost: 200, origMin: 10, sec: 25, id: 7000002 },
    { cls: 'DrinkItem03', name: 'Coffee', cost: 300, origMin: 20, sec: 35, id: 7000003 },
    { cls: 'DrinkItem04', name: 'Tea', cost: 400, origMin: 40, sec: 45, id: 7000004 },
    { cls: 'DrinkItem05', name: 'Chocolate Milkshake', cost: 500, origMin: 80, sec: 60, id: 7000005 },
    { cls: 'DrinkItem06', name: 'Strawberry Milkshake', cost: 600, origMin: 160, sec: 75, id: 7000006 },
    { cls: 'DrinkItem07', name: 'Lemonade', cost: 700, origMin: 320, sec: 90, id: 7000007 },
  ];

  // Authentic music tracks from www/audio.js (sound_asset.swf)
  const TRACKS = [
    { key: 'MusicRestaurant', name: 'Restaurant Classic', vibe: 'Bistro' },
    { key: 'MusicStreet', name: 'City Street', vibe: 'Upbeat' },
    { key: 'MusicClassical', name: 'Classical Strings', vibe: 'Fine Dining' },
    { key: 'MusicIrish', name: 'Irish Pub', vibe: 'Tavern' },
    { key: 'MusicMexican', name: 'Fiesta Mexicana', vibe: 'Cantina' },
    { key: 'MusicOriental', name: 'Oriental Garden', vibe: 'Zen' },
    { key: 'MusicEditor', name: 'Decorator Groove', vibe: 'Studio' },
  ];

  const ITEMS_PER_PAGE = 10;
  const TRACKS_PER_PAGE = 3;

  const cv = document.createElement('canvas');
  cv.id = 'rc-exterior-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:65;display:none;cursor:pointer';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let isOpenFlag = false;
  let rafId = 0;
  let mode = 'exterior'; // 'exterior' | 'delivery' | 'music'
  let cat = 'roof';
  let page = 0;
  let musicPage = 0;
  let lastTrackKey = 'MusicRestaurant';
  let feedbackText = '';
  let feedbackUntil = 0;
  let sp = null;
  let hits = [];
  let hoverIdx = -1;
  const itemSpriteCache = new Map();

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

  function setFeedback(msg, ms = 2400) {
    feedbackText = String(msg || '');
    feedbackUntil = performance.now() + ms;
  }

  function getSim() {
    return window.RC_SIM?.sim || null;
  }

  function getState() {
    const sim = getSim();
    const st = sim?.state;
    if (!st) {
      return {
        name: 'My Restaurant',
        coins: 1000,
        exterior: { ...EXTERIOR_DEFAULT },
        exteriorOwned: Object.values(EXTERIOR_DEFAULT),
        delivery: null,
      };
    }
    if (!st.exterior || typeof st.exterior !== 'object') {
      st.exterior = { ...EXTERIOR_DEFAULT };
    } else {
      for (const k of Object.keys(EXTERIOR_DEFAULT)) {
        if (!st.exterior[k]) st.exterior[k] = EXTERIOR_DEFAULT[k];
      }
    }
    if (!Array.isArray(st.exteriorOwned)) {
      st.exteriorOwned = Object.values(EXTERIOR_DEFAULT);
    }
    return st;
  }

  function isOwned(st, category, cls) {
    const owned = Array.isArray(st.exteriorOwned) ? st.exteriorOwned : [];
    return owned.includes(cls) || owned.includes(`${category}:${cls}`);
  }

  function markOwned(st, cls) {
    if (!Array.isArray(st.exteriorOwned)) st.exteriorOwned = [];
    if (!st.exteriorOwned.includes(cls)) st.exteriorOwned.push(cls);
  }

  const CLEAN_SPRITE_KEY = {"GoodRoof":"outdoor_asset:283","CrapRoof":"outdoor_asset:28","CupcakeRoof":"outdoor_asset:32","NestRoof":"outdoor_asset:574","SpookyRoof":"outdoor_asset:698","SaloonRoof":"outdoor_asset:644","EgyptianRoof":"outdoor_asset:274","DrinkItem01":"game_asset:962","DrinkItem02":"game_asset:976","DrinkItem03":"game_asset:982","DrinkItem04":"game_asset:988","DrinkItem05":"game_asset:992","DrinkItem06":"game_asset:997","DrinkItem07":"game_asset:1001"};
  function getSpriteCached(cls, scale = 1.0) {
    if (CLEAN_SPRITE_KEY[cls]) cls = CLEAN_SPRITE_KEY[cls];
    if (!cls || !window.RC_SWF) return null;
    const key = `${cls}@${scale}`;
    if (itemSpriteCache.has(key)) return itemSpriteCache.get(key);
    const spr = window.RC_SWF.sprite(cls, 0, scale);
    if (spr && spr.cv && spr.w > 0 && spr.h > 0) {
      itemSpriteCache.set(key, spr);
      return spr;
    }
    return null;
  }

  async function ensureSprites() {
    if (sp) return sp;
    await window.RC_SWF.ensureLibs(['game_asset', 'outdoor_asset', 'indoor_asset']);
    itemSpriteCache.clear();
    const S = window.RC_SWF;
    sp = {
      accept: S.sprite('ButtonOk', 0, 1.0),
      cancel: S.sprite('ButtonCancel', 0, 1.0),
      ok: S.sprite('ButtonOk', 0, 1.0),
      itemBtn: S.sprite('BaseButton', 0, 1.0),
      arrowL: S.sprite('Arrow', 0, 1.0),
      arrowR: S.sprite('ArrowRight', 0, 1.0),
      cashIcon: S.sprite('CashIcon', 0, 1.0),
      coinIcon: S.sprite('CoinRewardIcon', 0, 0.85) || S.sprite('CashIcon', 0, 0.85),
      clockIcon: S.sprite('PieClockIcon', 0, 0.85) || S.sprite('Clock', 0, 0.85),
      clouds: S.sprite('Clouds', 0, 0.7),
      roofFallback: S.sprite('outdoor_asset:592', 0, 1.0),
      doorFallback: S.sprite('Door01', 0, 1.0),
      winFallback: S.sprite('Window01', 0, 1.0),
      exteriorPanel: S.sprite('game_asset:1888', 0, 1.0),
      deliveryPanel: S.sprite('game_asset:906', 0, 1.0),
      deliverySlot: null,
      cancelDelivery: S.sprite('CancelDelivery', 0, 1.0),
      musicPanel: S.sprite('game_asset:2249', 0, 1.0),
      cdDisc: S.sprite('CdRotation', 0, 1.0) || S.sprite('CdButton', 0, 1.0),
      musicIcon: S.sprite('game_asset:479', 0, 1.0) || S.sprite('ButtonMusicPlayer', 0, 1.0),
      jukebox: S.sprite('JukeBox', 0, 0.85) || S.sprite('MusicStereo', 0, 0.85),
      tabs: {},
    };
    for (const c of CATS) {
      sp.tabs[c.key] = [0, 1, 2, 3].map((f) => S.sprite(c.tabCid, f, 1.0));
    }
    return sp;
  }

  // ---- Actions ----

  function selectExteriorItem(category, item) {
    const sim = getSim();
    const st = getState();
    const alreadyOwned = isOwned(st, category, item.cls);
    if (!alreadyOwned) {
      const cost = Number(item.cost) || 0;
      if ((Number(st.coins) || 0) < cost) {
        setFeedback(`Need ${cost} coins for ${item.name}!`);
        return false;
      }
      if (sim && typeof sim.spendCoins === 'function') {
        const res = sim.spendCoins(cost);
        if (!res || res.ok === false) {
          setFeedback(`Not enough coins for ${item.name}!`);
          return false;
        }
      } else {
        st.coins = Math.max(0, (Number(st.coins) || 0) - cost);
      }
      markOwned(st, item.cls);
      window.RC_AUDIO?.play?.('SfxCash');
      setFeedback(`Bought & applied ${item.name}!`);
    } else {
      window.RC_AUDIO?.play?.('SfxPlaceItem');
      setFeedback(`Equipped ${item.name}`);
    }
    st.exterior[category] = item.cls;
    window.RC_SIM?.save?.();
    return true;
  }

  function getActiveDelivery(st) {
    const d = st?.delivery;
    if (!d || typeof d !== 'object') return null;
    const total = Math.max(1, Number(d.duration || d.sec || d.total || 30));
    let remaining = 0;
    if (Number.isFinite(d.endsAt)) {
      remaining = Math.max(0, (d.endsAt - Date.now()) / 1000);
    } else if (Number.isFinite(d.remaining)) {
      remaining = Math.max(0, Number(d.remaining));
    } else if (Number.isFinite(d.timeLeft)) {
      remaining = Math.max(0, Number(d.timeLeft));
    }
    const progress = Math.max(0, Math.min(1, 1 - remaining / total));
    return { raw: d, total, remaining, progress };
  }

  function checkDeliveryCompletion() {
    const sim = getSim();
    const st = getState();
    const d = st.delivery;
    if (!d || !Number.isFinite(d.endsAt)) return;
    if (Date.now() >= d.endsAt) {
      const reward = Math.round((Number(d.cost) || 100) * 1.5);
      st.coins = (Number(st.coins) || 0) + reward;
      if (sim && typeof sim.addGourmetPoints === 'function') {
        sim.addGourmetPoints(Math.max(1, Math.round((Number(d.cost) || 100) / 100)));
      }
      const drinkName = d.name || 'Drink';
      st.delivery = null;
      window.RC_SIM?.save?.();
      window.RC_AUDIO?.play?.('SfxCoinPickUp');
      setFeedback(`${drinkName} delivered! +${reward} coins`, 3200);
    }
  }

  function orderDrink(drink) {
    const sim = getSim();
    const st = getState();
    if (getActiveDelivery(st)) {
      setFeedback('A delivery is already in progress!');
      return false;
    }
    if ((Number(st.coins) || 0) < drink.cost) {
      setFeedback(`Need ${drink.cost} coins to order ${drink.name}!`);
      return false;
    }
    const rewardCoins = Math.round(drink.cost * 1.5);
    if (sim && typeof sim.startDelivery === 'function') {
      const res = sim.startDelivery(drink.name, drink.cost, drink.sec, rewardCoins);
      if (res === false || (res && res.ok === false)) {
        setFeedback(res?.reason || `Could not order ${drink.name}`);
        return false;
      }
      if (st.delivery && !st.delivery.cls) st.delivery.cls = drink.cls;
    } else {
      if (sim && typeof sim.spendCoins === 'function') {
        const r = sim.spendCoins(drink.cost);
        if (!r || r.ok === false) {
          setFeedback(`Not enough coins for ${drink.name}!`);
          return false;
        }
      } else {
        st.coins = Math.max(0, (Number(st.coins) || 0) - drink.cost);
      }
      st.delivery = {
        id: drink.id,
        cls: drink.cls,
        name: drink.name,
        cost: drink.cost,
        duration: drink.sec,
        origMin: drink.origMin,
        startedAt: Date.now(),
        endsAt: Date.now() + drink.sec * 1000,
      };
    }
    window.RC_SIM?.save?.();
    window.RC_AUDIO?.play?.('SfxCash');
    setFeedback(`Ordered ${drink.name} (${drink.sec}s)!`);
    return true;
  }

  function cancelActiveDelivery() {
    const sim = getSim();
    const st = getState();
    if (!getActiveDelivery(st)) return false;
    if (sim && typeof sim.cancelDelivery === 'function') {
      sim.cancelDelivery();
    } else {
      st.delivery = null;
    }
    window.RC_SIM?.save?.();
    window.RC_AUDIO?.play?.('SfxPlaceItem');
    setFeedback('Delivery cancelled');
    return true;
  }

  async function selectMusicTrack(track) {
    lastTrackKey = track.key;
    const audio = window.RC_AUDIO;
    if (!audio) {
      setFeedback('Audio engine unavailable');
      return;
    }
    if (!audio.enabled && typeof audio.setEnabled === 'function') {
      audio.setEnabled(true);
    }
    if (typeof audio.unlock === 'function') await audio.unlock();
    if (typeof audio.music === 'function') {
      const ok = await audio.music(track.key);
      setFeedback(ok ? `Now playing: ${track.name}` : `Selected: ${track.name}`);
    }
  }

  async function toggleMusicMute() {
    const audio = window.RC_AUDIO;
    if (!audio) return;
    if (typeof audio.toggleMute === 'function') {
      const nowEnabled = audio.toggleMute();
      if (nowEnabled) {
        if (typeof audio.unlock === 'function') await audio.unlock();
        if (lastTrackKey && typeof audio.music === 'function') {
          await audio.music(lastTrackKey);
        }
        setFeedback('Music unmuted');
      } else {
        setFeedback('Music muted');
      }
    }
  }

  function stopMusicTrack() {
    window.RC_AUDIO?.stopMusic?.();
    setFeedback('Music stopped');
  }

  // ---- Drawing Helpers ----

  function addHit(x, y, w, h, fn) {
    hits.push({ x, y, w, h, fn });
  }

  function drawModalFrame(mx, my, mw, mh, radius, fillTop, fillBot, borderCol) {
    g.save();
    const grad = g.createLinearGradient(mx, my, mx, my + mh);
    grad.addColorStop(0, fillTop);
    grad.addColorStop(1, fillBot);
    g.fillStyle = grad;
    g.strokeStyle = borderCol;
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(mx, my, mw, mh, radius);
    g.fill();
    g.stroke();
    // Inner cream trim
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(mx + 4, my + 4, mw - 8, mh - 8, Math.max(4, radius - 3));
    g.stroke();
    g.restore();
  }

  function drawGoldHighlight(x, y, w, h, r) {
    g.save();
    g.strokeStyle = '#ffdf2b';
    g.lineWidth = 3.5;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.stroke();
    g.restore();
  }

  function drawTopBar(S, st, mx, my, mw, s, titleText, opts = {}) {
    const padX = opts.padX ?? (34 * s);
    const padY = opts.padY ?? (30 * s);
    const titleStroke = opts.titleStroke || '#2b1908';
    const showWallet = opts.showWallet !== false;

    // High-contrast wallet pill on top-left
    if (showWallet) {
      const coinStr = String(Math.floor(st.coins ?? 0));
      const pillW = Math.max(84 * s, (42 + coinStr.length * 10) * s);
      const pillH = 28 * s;
      const pillX = mx + padX - 8 * s;
      const pillY = my + padY - pillH / 2;
      g.save();
      g.fillStyle = 'rgba(32, 20, 10, 0.78)';
      g.strokeStyle = 'rgba(255, 224, 118, 0.65)';
      g.lineWidth = 1.5 * s;
      g.beginPath();
      g.roundRect(pillX, pillY, pillW, pillH, 14 * s);
      g.fill();
      g.stroke();
      g.restore();

      if (sp.cashIcon) S.drawCenter(g, sp.cashIcon, pillX + 16 * s, my + padY, 0.72 * s, 0.72 * s);
      S.text(g, coinStr, pillX + 34 * s, my + padY, {
        size: Math.round(15 * s),
        align: 'left',
        color: '#ffe875',
        stroke: '#241406',
        strokeWidth: 2.5,
      });
    }

    // Centered title with crisp high-contrast stroke
    S.text(g, titleText, mx + mw / 2, my + padY, {
      size: Math.round((opts.titleSize || 19.5) * s),
      color: '#ffffff',
      stroke: titleStroke,
      strokeWidth: 4,
    });

    // Green checkmark ButtonOk on top-right
    const closeCx = mx + mw - padX;
    const closeCy = my + padY;
    if (sp.accept) {
      S.drawFit(g, sp.accept, closeCx, closeCy, 38 * s, 38 * s);
    } else {
      g.save();
      g.fillStyle = '#4cb944';
      g.strokeStyle = '#1e5b1a';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(closeCx, closeCy, 16 * s, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
      S.text(g, 'OK', closeCx, closeCy, { size: Math.round(12 * s) });
    }
    addHit(closeCx - 22 * s, closeCy - 22 * s, 44 * s, 44 * s, close);
  }

  function drawFeedback(S, cx, cy, s) {
    if (!feedbackText || performance.now() > feedbackUntil) return;
    g.save();
    const bw = Math.min(340 * s, Math.max(180 * s, feedbackText.length * 8.5 * s));
    const bh = 28 * s;
    g.fillStyle = 'rgba(42, 26, 10, 0.9)';
    g.strokeStyle = '#ffdf2b';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, 12 * s);
    g.fill();
    g.stroke();
    g.restore();
    S.text(g, feedbackText, cx, cy, { size: Math.round(13 * s), color: '#fff4c2', strokeWidth: 2 });
  }

  // ---- Mode 1: Customize Exterior ----

  function renderExterior(S, st) {
    const s = Math.min(1.06, Math.max(0.58, Math.min((W - 24) / 760, (H - 24) / 540)));
    const mw = 760 * s, mh = 540 * s;
    const mx = (W - mw) / 2, my = (H - mh) / 2;

    // Click outside modal closes
    addHit(0, 0, W, H, () => close());
    // Absorb clicks inside modal
    addHit(mx, my, mw, mh, () => {});

    if (sp.exteriorPanel) {
      g.drawImage(sp.exteriorPanel.cv, mx, my, mw, mh);
    } else {
      drawModalFrame(mx, my, mw, mh, 18 * s, '#f2f2f2', '#dcdcdc', '#6d6d6d');
    }
    drawTopBar(S, st, mx, my, mw, s, 'Customize Exterior', { padX: 38 * s, padY: 32 * s });

    // Live Preview stage on top
    const pvX = mx + 32 * s;
    const pvY = my + 56 * s;
    const pvW = mw - 64 * s;
    const pvH = 174 * s;

    g.save();
    g.beginPath();
    g.roundRect(pvX, pvY, pvW, pvH, 12 * s);
    g.clip();

    const horizonY = pvY + pvH - 28 * s;
    const sky = g.createLinearGradient(pvX, pvY, pvX, horizonY);
    sky.addColorStop(0, '#4ea8e0');
    sky.addColorStop(1, '#b8e7fc');
    g.fillStyle = sky;
    g.fillRect(pvX, pvY, pvW, horizonY - pvY);

    if (sp.clouds) {
      const cs = pvW / sp.clouds.w;
      g.drawImage(sp.clouds.cv, pvX, horizonY - sp.clouds.h * cs * 0.95, pvW, sp.clouds.h * cs);
    }

    // Sidewalk & road
    g.fillStyle = '#d8a6a8';
    g.fillRect(pvX, horizonY, pvW, 14 * s);
    g.fillStyle = '#8b8e94';
    g.fillRect(pvX, horizonY + 14 * s, pvW, 18 * s);

    // Restaurant preview centered in preview box
    const rx = pvX + pvW / 2;
    const bw = 212 * s, bh = 94 * s;
    const bx0 = rx - bw / 2, by0 = horizonY - bh + 2 * s;
    g.fillStyle = '#d8b47c';
    g.strokeStyle = '#6f5a40';
    g.lineWidth = 2 * s;
    g.fillRect(bx0, by0, bw, bh);
    g.strokeRect(bx0, by0, bw, bh);

    g.strokeStyle = 'rgba(120,80,35,0.28)';
    g.lineWidth = 1;
    for (let yy = by0 + 16 * s; yy < by0 + bh; yy += 16 * s) {
      g.beginPath();
      g.moveTo(bx0, yy);
      g.lineTo(bx0 + bw, yy);
      g.stroke();
    }

    const ext = st.exterior || EXTERIOR_DEFAULT;
    const winSpr = getSpriteCached(ext.window) || sp.winFallback;
    const doorSpr = getSpriteCached(ext.door) || sp.doorFallback;
    const roofSpr = getSpriteCached(ext.roof) || sp.roofFallback;
    const signSpr = getSpriteCached(ext.sign);

    if (winSpr) {
      S.drawFit(g, winSpr, rx - 68 * s, horizonY - 38 * s, 34 * s, 44 * s);
      S.drawFit(g, winSpr, rx + 68 * s, horizonY - 38 * s, 34 * s, 44 * s);
    }
    if (doorSpr) {
      const dScale = Math.min((60 * s) / Math.max(1, doorSpr.w), (64 * s) / Math.max(1, doorSpr.h));
      const dw = doorSpr.w * dScale, dh = doorSpr.h * dScale;
      g.drawImage(doorSpr.cv, rx - dw / 2, horizonY + 2 * s - dh, dw, dh);
    }
    if (roofSpr) {
      const rScale = Math.min((238 * s) / Math.max(1, roofSpr.w), (68 * s) / Math.max(1, roofSpr.h));
      const rw = roofSpr.w * rScale, rh = roofSpr.h * rScale;
      g.drawImage(roofSpr.cv, rx - rw / 2, by0 + 8 * s - rh, rw, rh);
    }

    // Restaurant sign banner
    if (signSpr) {
      S.drawFit(g, signSpr, rx, horizonY - 76 * s, 132 * s, 30 * s);
    } else {
      g.fillStyle = '#f5d97e';
      g.strokeStyle = '#7c5321';
      g.lineWidth = 2 * s;
      g.beginPath();
      g.roundRect(rx - 64 * s, horizonY - 96 * s, 128 * s, 24 * s, 5 * s);
      g.fill();
      g.stroke();
    }
    S.text(g, st.name || 'My Restaurant', rx, horizonY - 76 * s, {
      size: Math.round(12 * s),
      color: '#4a2e10',
      stroke: '#fff7de',
      strokeWidth: 2,
      maxWidth: 118 * s,
    });

    g.restore();

    // Preview border
    g.save();
    g.strokeStyle = '#8b5d2b';
    g.lineWidth = 2.5 * s;
    g.beginPath();
    g.roundRect(pvX, pvY, pvW, pvH, 12 * s);
    g.stroke();
    g.restore();

    // Category Tabs (Roof, Door, Window, Sign)
    const tabY = pvY + pvH + 10 * s;
    const tabW = 148 * s, tabH = 38 * s, tabGap = 12 * s;
    const tabsTotalW = CATS.length * tabW + (CATS.length - 1) * tabGap;
    const tabStartX = mx + (mw - tabsTotalW) / 2;

    CATS.forEach((c, idx) => {
      const tx = tabStartX + idx * (tabW + tabGap);
      const active = c.key === cat;
      g.save();
      g.fillStyle = active ? '#ffdf5c' : '#6c5a49';
      g.strokeStyle = active ? '#7a4d1e' : '#3d3126';
      g.lineWidth = active ? 3 * s : 2 * s;
      g.beginPath();
      g.roundRect(tx, tabY, tabW, tabH, 10 * s);
      g.fill();
      g.stroke();
      g.restore();

      const tabFrames = sp.tabs[c.key] || [];
      const iconSpr = tabFrames[active ? 2 : 0] || tabFrames[0];
      if (iconSpr) {
        S.drawFit(g, iconSpr, tx + 24 * s, tabY + tabH / 2, 30 * s, 30 * s);
      }
      S.text(g, c.label, tx + (iconSpr ? 86 * s : tabW / 2), tabY + tabH / 2, {
        size: Math.round(14 * s),
        color: active ? '#3b2208' : '#ffffff',
        stroke: active ? '#fff8e0' : '#26180a',
        strokeWidth: active ? 2 : 3,
      });

      addHit(tx, tabY, tabW, tabH, () => {
        cat = c.key;
        page = 0;
        window.RC_AUDIO?.play?.('SfxPlaceItem');
      });
    });

    // Item Grid (2 rows x 5 cols = 10 items per page)
    const gridX = mx + 30 * s;
    const gridY = tabY + tabH + 8 * s;
    const gridW = mw - 60 * s;
    const gridH = mh - (gridY - my) - 24 * s;

    const list = EXTERIOR_CATALOG[cat] || [];
    const totalPages = Math.max(1, Math.ceil(list.length / ITEMS_PER_PAGE));
    if (page >= totalPages) page = totalPages - 1;
    const slice = list.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);

    const cols = 5, rows = 2;
    const padX = 10 * s, padY = 8 * s;
    const cellW = (gridW - padX * (cols + 1)) / cols;
    const cellH = (gridH - padY * (rows + 1)) / rows;

    slice.forEach((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = gridX + padX + col * (cellW + padX);
      const cy = gridY + padY + row * (cellH + padY);
      const equipped = ext[cat] === item.cls;
      const owned = isOwned(st, cat, item.cls);
      const canAfford = (Number(st.coins) || 0) >= item.cost;

      // Card backdrop using SWF BaseButton if available + clean frame
      if (sp.itemBtn) {
        g.drawImage(sp.itemBtn.cv, cx, cy, cellW, cellH);
      } else {
        g.save();
        g.fillStyle = equipped ? '#fff3c4' : '#f7ead0';
        g.strokeStyle = '#8b683c';
        g.lineWidth = 2;
        g.beginPath();
        g.roundRect(cx, cy, cellW, cellH, 10 * s);
        g.fill();
        g.stroke();
        g.restore();
      }
      if (equipped) {
        drawGoldHighlight(cx + 1, cy + 1, cellW - 2, cellH - 2, 10 * s);
      }

      // Item SWF sprite
      const spr = getSpriteCached(item.cls);
      if (spr) {
        S.drawFit(g, spr, cx + cellW / 2, cy + cellH * 0.42, cellW * 0.76, cellH * 0.5);
      } else {
        S.text(g, item.cls, cx + cellW / 2, cy + cellH * 0.4, {
          size: Math.round(11 * s),
          color: '#6b4d2b',
          strokeWidth: 0,
        });
      }

      // Item name
      S.text(g, item.name, cx + cellW / 2, cy + cellH * 0.72, {
        size: Math.round(10.5 * s),
        color: '#3f260c',
        stroke: '#fff9ea',
        strokeWidth: 2,
        maxWidth: cellW - 10 * s,
      });

      // Badge / Price pill
      const pillY = cy + cellH * 0.87;
      if (equipped) {
        g.save();
        g.fillStyle = '#389e34';
        g.beginPath();
        g.roundRect(cx + cellW * 0.16, pillY - 9 * s, cellW * 0.68, 18 * s, 8 * s);
        g.fill();
        g.restore();
        S.text(g, 'Active', cx + cellW / 2, pillY, { size: Math.round(10.5 * s), color: '#ffffff', strokeWidth: 2 });
      } else if (owned) {
        g.save();
        g.fillStyle = '#4e8a3c';
        g.beginPath();
        g.roundRect(cx + cellW * 0.18, pillY - 9 * s, cellW * 0.64, 18 * s, 8 * s);
        g.fill();
        g.restore();
        S.text(g, 'Owned', cx + cellW / 2, pillY, { size: Math.round(10.5 * s), color: '#ffffff', strokeWidth: 2 });
      } else {
        g.save();
        g.fillStyle = 'rgba(34, 21, 10, 0.78)';
        g.beginPath();
        g.roundRect(cx + cellW * 0.14, pillY - 9 * s, cellW * 0.72, 18 * s, 8 * s);
        g.fill();
        g.restore();
        if (sp.cashIcon) {
          S.drawCenter(g, sp.cashIcon, cx + cellW / 2 - 22 * s, pillY, 0.45 * s, 0.45 * s);
        }
        S.text(g, String(item.cost), cx + cellW / 2 + 8 * s, pillY, {
          size: Math.round(11.5 * s),
          color: canAfford ? '#ffe875' : '#ff9b93',
          stroke: '#261406',
          strokeWidth: 2,
        });
      }

      addHit(cx, cy, cellW, cellH, () => selectExteriorItem(cat, item));
    });

    // Pagination arrows if > 1 page
    if (totalPages > 1) {
      if (sp.arrowL && page > 0) {
        S.drawCenter(g, sp.arrowL, mx + 18 * s, gridY + gridH / 2, 0.82 * s, 0.82 * s);
        addHit(mx, gridY + gridH / 2 - 24 * s, 38 * s, 48 * s, () => { page--; });
      }
      if (sp.arrowR && page < totalPages - 1) {
        S.drawCenter(g, sp.arrowR, mx + mw - 18 * s, gridY + gridH / 2, 0.82 * s, 0.82 * s);
        addHit(mx + mw - 38 * s, gridY + gridH / 2 - 24 * s, 38 * s, 48 * s, () => { page++; });
      }
    }

    drawFeedback(S, mx + mw / 2, pvY + pvH - 14 * s, s);
  }

  // ---- Mode 2: Delivery Drink Menu ----

  function renderDelivery(S, st) {
    checkDeliveryCompletion();
    const s = Math.min(1.06, Math.max(0.58, Math.min((W - 24) / 720, (H - 24) / 500)));
    const mw = 720 * s, mh = 500 * s;
    const mx = (W - mw) / 2, my = (H - mh) / 2;

    addHit(0, 0, W, H, () => close());
    addHit(mx, my, mw, mh, () => {});

    if (sp.deliveryPanel) {
      g.drawImage(sp.deliveryPanel.cv, mx, my, mw, mh);
    } else {
      drawModalFrame(mx, my, mw, mh, 18 * s, '#fff1cf', '#e6c58b', '#7a4d1e');
    }

    drawTopBar(S, st, mx, my, mw, s, 'Drink Delivery Menu', { padX: 38 * s, padY: 30 * s });

    const active = getActiveDelivery(st);
    const barX = mx + 34 * s;
    const barY = my + 56 * s;
    const barW = mw - 68 * s;
    const barH = 64 * s;

    // Active Delivery status / countdown bar
    g.save();
    g.fillStyle = active ? 'rgba(255, 249, 232, 0.96)' : 'rgba(248, 236, 206, 0.94)';
    g.strokeStyle = active ? '#c97d12' : '#8f6532';
    g.lineWidth = 2.5 * s;
    g.beginPath();
    g.roundRect(barX, barY, barW, barH, 12 * s);
    g.fill();
    g.stroke();
    g.restore();

    if (active) {
      const matchedDrink = DRINKS.find((d) => d.cls === active.raw.cls || d.name === active.raw.name);
      const dSpr = getSpriteCached(active.raw.cls || matchedDrink?.cls);
      if (dSpr) S.drawFit(g, dSpr, barX + 34 * s, barY + barH / 2, 46 * s, 46 * s);

      S.text(g, `Delivering: ${active.raw.name || active.raw.cls}`, barX + 68 * s, barY + 20 * s, {
        size: Math.round(14 * s),
        align: 'left',
        color: '#4a2b0d',
        strokeWidth: 0,
      });

      // Progress bar
      const pbX = barX + 68 * s;
      const pbY = barY + 34 * s;
      const pbW = barW - 210 * s;
      const pbH = 18 * s;
      g.save();
      g.fillStyle = '#5c4123';
      g.beginPath();
      g.roundRect(pbX, pbY, pbW, pbH, 9 * s);
      g.fill();
      const fillW = Math.max(8 * s, pbW * active.progress);
      const pGrad = g.createLinearGradient(pbX, pbY, pbX + pbW, pbY);
      pGrad.addColorStop(0, '#6bd14b');
      pGrad.addColorStop(1, '#ffcf33');
      g.fillStyle = pGrad;
      g.beginPath();
      g.roundRect(pbX + 2, pbY + 2, Math.max(4, fillW - 4), pbH - 4, 7 * s);
      g.fill();
      g.restore();

      const mm = Math.floor(active.remaining / 60);
      const ss = Math.ceil(active.remaining % 60);
      const timeLabel = `${mm}:${String(ss % 60).padStart(2, '0')}`;
      S.text(g, timeLabel, pbX + pbW / 2, pbY + pbH / 2, {
        size: Math.round(11 * s),
        color: '#ffffff',
        stroke: '#2b1806',
      });

      // Cancel button
      const cBtnX = barX + barW - 122 * s;
      const cBtnY = barY + 14 * s;
      const cBtnW = 108 * s;
      const cBtnH = 40 * s;
      g.save();
      g.fillStyle = '#d9483b';
      g.strokeStyle = '#751c14';
      g.lineWidth = 2.5 * s;
      g.beginPath();
      g.roundRect(cBtnX, cBtnY, cBtnW, cBtnH, 10 * s);
      g.fill();
      g.stroke();
      g.restore();
      if (sp.cancel) {
        S.drawFit(g, sp.cancel, cBtnX + 20 * s, cBtnY + cBtnH / 2, 24 * s, 24 * s);
      }
      S.text(g, 'Cancel', cBtnX + (sp.cancel ? 66 * s : cBtnW / 2), cBtnY + cBtnH / 2, {
        size: Math.round(13 * s),
        color: '#ffffff',
        stroke: '#54120c',
      });
      addHit(cBtnX, cBtnY, cBtnW, cBtnH, cancelActiveDelivery);
    } else {
      if (sp.clockIcon) S.drawFit(g, sp.clockIcon, barX + 34 * s, barY + barH / 2, 34 * s, 34 * s);
      S.text(g, 'Order a drink delivery for bonus coins & Gourmet Points!', barX + 64 * s, barY + barH / 2, {
        size: Math.round(13.5 * s),
        align: 'left',
        color: '#5c3b18',
        strokeWidth: 0,
      });
    }

    // 7 Authentic Drinks Grid: Row 1 (4 cards), Row 2 (3 cards centered)
    const gridY = barY + barH + 12 * s;
    const cardW = 150 * s;
    const cardH = 156 * s;
    const gapX = 14 * s;
    const gapY = 12 * s;

    DRINKS.forEach((drink, idx) => {
      const isRow1 = idx < 4;
      const row = isRow1 ? 0 : 1;
      const col = isRow1 ? idx : idx - 4;
      const colsInRow = isRow1 ? 4 : 3;
      const rowTotalW = colsInRow * cardW + (colsInRow - 1) * gapX;
      const rx = mx + (mw - rowTotalW) / 2 + col * (cardW + gapX);
      const ry = gridY + row * (cardH + gapY);

      const canAfford = (Number(st.coins) || 0) >= drink.cost;
      const canOrder = !active && canAfford;

      if (sp.itemBtn) {
        g.drawImage(sp.itemBtn.cv, rx, ry, cardW, cardH);
      } else {
        g.save();
        g.fillStyle = '#fff9ea';
        g.strokeStyle = '#9c6e37';
        g.lineWidth = 2;
        g.beginPath();
        g.roundRect(rx, ry, cardW, cardH, 12 * s);
        g.fill();
        g.stroke();
        g.restore();
      }

      // Drink SWF Sprite
      const spr = getSpriteCached(drink.cls);
      if (spr) {
        S.drawFit(g, spr, rx + cardW / 2, ry + 42 * s, 64 * s, 58 * s);
      }

      // Drink Name
      S.text(g, drink.name, rx + cardW / 2, ry + 82 * s, {
        size: Math.round(11.5 * s),
        color: '#2b1806',
        stroke: '#ffffff',
        strokeWidth: 2.5,
        maxWidth: cardW - 16 * s,
      });

      // Duration & Cost
      S.text(g, `${drink.sec}s (${drink.origMin}m)`, rx + cardW / 2, ry + 100 * s, {
        size: Math.round(10.5 * s),
        color: '#4e3214',
        stroke: '#fffaf0',
        strokeWidth: 1.5,
      });

      // Order Button
      const obX = rx + 14 * s;
      const obY = ry + 114 * s;
      const obW = cardW - 28 * s;
      const obH = 30 * s;
      g.save();
      g.fillStyle = canOrder ? '#4cb944' : '#9c9588';
      g.strokeStyle = canOrder ? '#1f611b' : '#5e5950';
      g.lineWidth = 2 * s;
      g.beginPath();
      g.roundRect(obX, obY, obW, obH, 9 * s);
      g.fill();
      g.stroke();
      g.restore();

      if (sp.cashIcon) {
        S.drawCenter(g, sp.cashIcon, obX + 20 * s, obY + obH / 2, 0.42 * s, 0.42 * s);
      }
      S.text(g, `Order ${drink.cost}`, obX + obW / 2 + 8 * s, obY + obH / 2, {
        size: Math.round(11.5 * s),
        color: '#ffffff',
        stroke: canOrder ? '#1b4f17' : '#3d3933',
      });

      if (canOrder) {
        addHit(rx, ry, cardW, cardH, () => orderDrink(drink));
      } else {
        addHit(rx, ry, cardW, cardH, () => {
          if (active) setFeedback('Wait for current delivery or cancel it');
          else setFeedback(`Need ${drink.cost} coins!`);
        });
      }
    });

    drawFeedback(S, mx + mw / 2, my + mh - 16 * s, s);
  }

  // ---- Mode 3: Jukebox Music Player ----

  function renderMusic(S, st) {
    const s = Math.min(1.08, Math.max(0.58, Math.min((W - 24) / 560, (H - 24) / 428)));
    const mw = 560 * s, mh = 428 * s;
    const mx = (W - mw) / 2, my = (H - mh) / 2;

    addHit(0, 0, W, H, () => close());
    addHit(mx, my, mw, mh, () => {});

    if (sp.musicPanel) {
      g.drawImage(sp.musicPanel.cv, mx, my, mw, mh);
    } else {
      drawModalFrame(mx, my, mw, mh, 20 * s, '#26183b', '#140c24', '#ff5cc8');
    }

    drawTopBar(S, st, mx, my, mw, s, 'Jukebox Music Player', {
      padX: 48 * s,
      padY: 38 * s,
      titleSize: 18.5,
      titleStroke: '#1a0c2e',
      showWallet: false,
    });

    const audio = window.RC_AUDIO;
    const aStatus = audio?.status?.() || { enabled: true, music: null };
    const isEnabled = aStatus.enabled !== false;
    const playingKey = aStatus.music || null;
    const playingTrack = TRACKS.find((t) => t.key === playingKey);

    // High-contrast Status Banner inside retro neon arch
    const statusY = my + 80 * s;
    const sbW = mw - 120 * s;
    const sbH = 34 * s;
    const sbX = mx + (mw - sbW) / 2;
    g.save();
    g.fillStyle = 'rgba(20, 12, 36, 0.82)';
    g.strokeStyle = isEnabled ? 'rgba(126, 232, 255, 0.72)' : 'rgba(255, 138, 128, 0.8)';
    g.lineWidth = 1.8 * s;
    g.beginPath();
    g.roundRect(sbX, statusY - sbH / 2, sbW, sbH, 12 * s);
    g.fill();
    g.stroke();
    g.restore();

    if (sp.jukebox) {
      S.drawFit(g, sp.jukebox, sbX + 24 * s, statusY, 30 * s, 32 * s);
    }
    const statusLabel = !isEnabled
      ? 'Audio Muted — Click Unmute to play'
      : playingTrack
        ? `Now Playing: ${playingTrack.name}`
        : 'Select a CD to play restaurant music';
    S.text(g, statusLabel, mx + mw / 2 + 12 * s, statusY, {
      size: Math.round(13.5 * s),
      color: !isEnabled ? '#ff9b93' : '#fff4c2',
      stroke: '#160a26',
      strokeWidth: 2.5,
      maxWidth: sbW - 56 * s,
    });

    // 3 CD Track Slots (matching SWF MusicPopup mc_track0..mc_track2)
    const totalPages = Math.max(1, Math.ceil(TRACKS.length / TRACKS_PER_PAGE));
    if (musicPage >= totalPages) musicPage = totalPages - 1;
    const slice = TRACKS.slice(musicPage * TRACKS_PER_PAGE, (musicPage + 1) * TRACKS_PER_PAGE);

    const slotW = 128 * s, slotH = 160 * s, gap = 16 * s;
    const rowW = slice.length * slotW + (slice.length - 1) * gap;
    const startX = mx + (mw - rowW) / 2;
    const slotY = my + 112 * s;
    const now = performance.now();

    slice.forEach((track, idx) => {
      const sx = startX + idx * (slotW + gap);
      const isPlaying = isEnabled && playingKey === track.key;

      if (sp.itemBtn) {
        g.drawImage(sp.itemBtn.cv, sx, slotY, slotW, slotH);
      } else {
        g.save();
        g.fillStyle = isPlaying ? '#fff3bf' : '#f7e7c4';
        g.strokeStyle = '#8b5d2b';
        g.lineWidth = 2;
        g.beginPath();
        g.roundRect(sx, slotY, slotW, slotH, 12 * s);
        g.fill();
        g.stroke();
        g.restore();
      }
      if (isPlaying) {
        drawGoldHighlight(sx + 1, slotY + 1, slotW - 2, slotH - 2, 12 * s);
      }

      // Track title
      S.text(g, track.name, sx + slotW / 2, slotY + 24 * s, {
        size: Math.round(11.5 * s),
        color: '#3f240a',
        stroke: '#fff9ea',
        strokeWidth: 2,
        maxWidth: slotW - 14 * s,
      });

      // Spinning CD Disc
      const cdCx = sx + slotW / 2;
      const cdCy = slotY + 82 * s;
      g.save();
      g.translate(cdCx, cdCy);
      if (isPlaying) g.rotate((now * 0.0022) % (Math.PI * 2));
      if (sp.cdDisc) {
        S.drawFit(g, sp.cdDisc, 0, 0, 70 * s, 70 * s);
      } else {
        g.fillStyle = isPlaying ? '#ffcf33' : '#c8d6e5';
        g.strokeStyle = '#576574';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(0, 0, 30 * s, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(0, 0, 9 * s, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();

      // Vibe / Playing badge
      const pillY = slotY + 136 * s;
      g.save();
      g.fillStyle = isPlaying ? '#389e34' : '#7a5228';
      g.beginPath();
      g.roundRect(sx + 18 * s, pillY - 10 * s, slotW - 36 * s, 20 * s, 9 * s);
      g.fill();
      g.restore();
      S.text(g, isPlaying ? 'Playing' : track.vibe, sx + slotW / 2, pillY, {
        size: Math.round(11 * s),
        color: '#ffffff',
        strokeWidth: 2,
      });

      addHit(sx, slotY, slotW, slotH, () => { selectMusicTrack(track); });
    });

    // Left / Right page arrows
    if (sp.arrowL) {
      S.drawCenter(g, sp.arrowL, mx + 40 * s, slotY + slotH / 2, 0.85 * s, 0.85 * s);
      addHit(mx + 16 * s, slotY + slotH / 2 - 28 * s, 48 * s, 56 * s, () => {
        musicPage = (musicPage - 1 + totalPages) % totalPages;
      });
    }
    if (sp.arrowR) {
      S.drawCenter(g, sp.arrowR, mx + mw - 40 * s, slotY + slotH / 2, 0.85 * s, 0.85 * s);
      addHit(mx + mw - 64 * s, slotY + slotH / 2 - 28 * s, 48 * s, 56 * s, () => {
        musicPage = (musicPage + 1) % totalPages;
      });
    }

    S.text(g, `Page ${musicPage + 1} / ${totalPages}`, mx + mw / 2, slotY + slotH + 20 * s, {
      size: Math.round(12.5 * s),
      color: '#ffffff',
      stroke: '#1a0c2e',
      strokeWidth: 3,
    });

    // Bottom Action Bar: Mute/Unmute + Stop + Done
    const botY = my + mh - 56 * s;

    // Mute/Unmute button
    const mBtnX = mx + 72 * s;
    const mBtnW = 148 * s, mBtnH = 38 * s;
    g.save();
    g.fillStyle = isEnabled ? '#e09124' : '#c94134';
    g.strokeStyle = isEnabled ? '#734508' : '#691810';
    g.lineWidth = 2.5 * s;
    g.beginPath();
    g.roundRect(mBtnX, botY - mBtnH / 2, mBtnW, mBtnH, 10 * s);
    g.fill();
    g.stroke();
    g.restore();
    if (sp.musicIcon) {
      S.drawFit(g, sp.musicIcon, mBtnX + 24 * s, botY, 24 * s, 24 * s);
      if (!isEnabled) {
        g.save();
        g.strokeStyle = '#ffeb3b';
        g.lineWidth = 3 * s;
        g.beginPath();
        g.moveTo(mBtnX + 14 * s, botY - 10 * s);
        g.lineTo(mBtnX + 34 * s, botY + 10 * s);
        g.stroke();
        g.restore();
      }
    }
    S.text(g, isEnabled ? 'Mute' : 'Unmute', mBtnX + 90 * s, botY, {
      size: Math.round(13.5 * s),
      color: '#ffffff',
      stroke: '#3a1f07',
    });
    addHit(mBtnX, botY - mBtnH / 2, mBtnW, mBtnH, () => { toggleMusicMute(); });

    // Stop button
    const sBtnX = mx + 236 * s;
    const sBtnW = 110 * s;
    g.save();
    g.fillStyle = '#8d7b68';
    g.strokeStyle = '#473c30';
    g.lineWidth = 2.5 * s;
    g.beginPath();
    g.roundRect(sBtnX, botY - mBtnH / 2, sBtnW, mBtnH, 10 * s);
    g.fill();
    g.stroke();
    g.restore();
    S.text(g, 'Stop', sBtnX + sBtnW / 2, botY, {
      size: Math.round(13.5 * s),
      color: '#ffffff',
      stroke: '#2b2218',
    });
    addHit(sBtnX, botY - mBtnH / 2, sBtnW, mBtnH, stopMusicTrack);

    // Accept / Done button
    const okCx = mx + mw - 96 * s;
    if (sp.accept) {
      S.drawFit(g, sp.accept, okCx, botY, 44 * s, 44 * s);
    } else if (sp.ok) {
      S.drawFit(g, sp.ok, okCx, botY, 44 * s, 44 * s);
    }
    addHit(okCx - 24 * s, botY - 24 * s, 48 * s, 48 * s, close);

    drawFeedback(S, mx + mw / 2, my + mh - 14 * s, s);
  }

  // ---- Main Render Loop ----

  function render() {
    rafId = 0;
    if (!isOpenFlag) return;
    rafId = requestAnimationFrame(render);
    if (!sp) return;

    g.clearRect(0, 0, W, H);
    hits = [];

    // Dimmed modal scrim
    g.fillStyle = 'rgba(15, 18, 28, 0.65)';
    g.fillRect(0, 0, W, H);

    const S = window.RC_SWF;
    const st = getState();

    if (mode === 'delivery') renderDelivery(S, st);
    else if (mode === 'music') renderMusic(S, st);
    else renderExterior(S, st);
  }

  // ---- Input Handling ----

  cv.addEventListener('click', (e) => {
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) {
        h.fn();
        return;
      }
    }
  });

  cv.addEventListener('mousemove', (e) => {
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    let found = -1;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) {
        found = i;
        break;
      }
    }
    hoverIdx = found;
    cv.style.cursor = found > 0 ? 'pointer' : 'default';
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpenFlag) {
      e.preventDefault();
      close();
    }
  });

  // ---- Public API ----

  async function openMode(targetMode) {
    mode = targetMode || 'exterior';
    isOpenFlag = true;
    cv.style.display = 'block';
    await ensureSprites();
    if (isOpenFlag && !rafId) rafId = requestAnimationFrame(render);
  }

  function open() {
    return openMode('exterior');
  }

  function openDelivery() {
    return openMode('delivery');
  }

  function openMusic() {
    return openMode('music');
  }

  function close() {
    isOpenFlag = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    cv.style.display = 'none';
  }

  function isOpen() {
    return isOpenFlag;
  }

  function state() {
    const st = getState();
    const audio = window.RC_AUDIO?.status?.() || null;
    return {
      open: isOpenFlag,
      mode,
      cat,
      page,
      musicPage,
      exterior: { ...(st.exterior || EXTERIOR_DEFAULT) },
      exteriorOwned: Array.isArray(st.exteriorOwned) ? st.exteriorOwned.slice() : [],
      delivery: st.delivery ? { ...st.delivery } : null,
      music: audio ? { enabled: audio.enabled, track: audio.music } : null,
      catalogCounts: {
        roof: EXTERIOR_CATALOG.roof.length,
        door: EXTERIOR_CATALOG.door.length,
        window: EXTERIOR_CATALOG.window.length,
        sign: EXTERIOR_CATALOG.sign.length,
        drinks: DRINKS.length,
        tracks: TRACKS.length,
      },
    };
  }

  window.RC_EXTERIOR = {
    open,
    openDelivery,
    openMusic,
    close,
    isOpen,
    state,
  };
})();
