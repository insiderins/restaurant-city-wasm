/* gift-panel.js — Authentic SWF Canvas Send Gift modal (GiftItemMenu / SendGift).
 *
 * Renders the Restaurant City Send Gift modal on <canvas id="rc-gift-cv"> (z-index: 64)
 * using built-in SWF sprites from game_asset & ingredient_asset via window.RC_SWF,
 * avatar portraits from RC_AVATAR.sprite, and Huggable font.
 *
 * Keeps a minimal visually-hidden DOM hook (#rc-gift-panel) ONLY for
 * tools/gapcheck4.cjs automated verification compatibility, plus full RC_GIFT API.
 */
(function () {
  'use strict';

  const COST = 5; // SEND_GIFT constant (5 GP)
  const PER_PAGE = 10; // 2 rows x 5 cols, paginated across ALL stocked ingredients
  const MODAL_W = 588;
  const MODAL_H = 472;

  const FRIEND_META = [
    { name: 'Chef Marta', role: 'cook', seed: 11 },
    { name: 'Budi Santoso', role: 'waiter', seed: 12 },
    { name: 'Sari Kitchen', role: 'cleaner', seed: 13 },
    { name: 'Chef Pierre', role: 'cook', seed: 17 },
    { name: 'Koki Rina', role: 'waiter', seed: 19 },
  ];
  const NEIGHBORS = FRIEND_META.map((f) => f.name);

  // Pre-seeded ingredient_asset class map (matches ingredient-shop.js)
  const ingClassMap = new Map([
    ['sweetcorn', 'SweetCorn'],
    ['water', 'WaterIngredient'],
    ['tealeaves', 'Tealeaves'],
    ['bayleaf', 'BayLeaf'],
    ['coffeebeans', 'CoffeeBeans'],
    ['datefruit', 'DateFruit'],
    ['dragonfruit', 'DragonFruit'],
    ['icecream', 'IceCream'],
  ]);

  // ---- Canvas Modal ----
  const cv = document.createElement('canvas');
  cv.id = 'rc-gift-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:64;display:none;pointer-events:auto;';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let open = false;
  let to = NEIGHBORS[0];
  let item = null;
  let friendOffset = 0;
  let ingPage = 0;
  let sent = 0;
  let lastErr = '';
  let toastText = '';
  let toastUntil = 0;
  let sendFlashUntil = 0;
  let rafId = 0;
  let hits = [];
  let hoverId = null;

  let sp = {};
  let assetsReady = false;
  let assetsLoading = null;
  let domHook = null;

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function state() { return sim() ? sim().state : null; }
  function gp() { return sim() ? sim().getGourmetPoints() : 0; }

  function stock() {
    const s = state();
    if (!s || !s.ingredients) return [];
    return Object.keys(s.ingredients)
      .filter((n) => Number(s.ingredients[n]) > 0)
      .sort((a, b) => (s.ingredients[b] - s.ingredients[a]) || a.localeCompare(b));
  }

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

  function showToast(msg) {
    toastText = String(msg || '');
    toastUntil = performance.now() + 2400;
    if (window.RC_PANEL_KIT && typeof window.RC_PANEL_KIT.toast === 'function') {
      try { window.RC_PANEL_KIT.toast(toastText); } catch (e) {}
    }
  }

  function playSfx(name) {
    try {
      if (window.RC_AUDIO && typeof window.RC_AUDIO.play === 'function') {
        window.RC_AUDIO.play(name);
      }
    } catch (e) {}
  }

  // ---- Minimal hidden DOM hook for tools/gapcheck4.cjs ----
  function ensureDomHook() {
    if (domHook) return domHook;
    const host = document.createElement('div');
    host.id = 'rc-gift-panel';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';
    document.body.appendChild(host);
    domHook = { host };
    return domHook;
  }

  function syncState() {
    const hook = ensureDomHook();
    if (open) hook.host.classList.add('on');
    else hook.host.classList.remove('on');
    const s = state();
    const gCount = (s && Array.isArray(s.gifts)) ? s.gifts.length : 0;
    document.dispatchEvent(new CustomEvent('rc-gift-panel-state', {
      detail: { open, to, item, sent, gp: gp(), gifts: gCount },
    }));
    window.__giftStats = { open, to, item, sent, gp: gp(), gifts: gCount, lastErr };
  }

  // ---- SWF Asset Loading ----
  async function ensureAssets() {
    if (assetsReady) return true;
    if (assetsLoading) return assetsLoading;
    assetsLoading = (async () => {
      if (!window.RC_SWF) return false;
      try {
        await window.RC_SWF.ensureLibs(['game_asset', 'ingredient_asset']);
        const S = window.RC_SWF;
        sp = {
          btnCancel: S.sprite('ButtonCancel', 0, 1.4, 256),
          btnGift: S.sprite('ButtonIngredientGift', 0, 1.3, 256) || S.sprite('SendGift', 0, 1.3, 256),
          btnAccept: S.sprite('ButtonAccept', 0, 1.2, 256) || S.sprite('ButtonOk', 0, 1.2, 256),
          slot: S.sprite('IndredientContainer', 0, 1.3, 256) || S.sprite('BaseButton', 0, 1.2, 256),
          arrowL: S.sprite('Arrow', 0, 1.3, 256),
          arrowR: S.sprite('ArrowRight', 0, 1.3, 256),
          gpIcon: S.sprite('game_asset:1092', 0, 1.1, 256),
        };
        try {
          const lib = await S.getLib('ingredient_asset');
          for (const k of Object.keys(lib.classes || {})) ingClassMap.set(k.toLowerCase(), k);
          for (const k of Object.keys(lib.exports || {})) {
            if (!ingClassMap.has(k.toLowerCase())) ingClassMap.set(k.toLowerCase(), k);
          }
          ingClassMap.set('water', 'WaterIngredient');
        } catch (e) { /* keep pre-seeded map */ }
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

  function ingSprite(name) {
    const S = window.RC_SWF;
    if (!S || !name) return null;
    const raw = String(name);
    const clean = raw.replace(/[^a-zA-Z0-9]/g, '');
    const lower = clean.toLowerCase();
    const mapped = ingClassMap.get(lower) || ingClassMap.get(lower.replace(/s$/, '')) || null;
    if (mapped) {
      const s = S.sprite(mapped, 0, 1.2, 256);
      if (s) return s;
    }
    return S.sprite(clean, 0, 1.2, 256)
      || S.sprite(clean.replace(/s$/, ''), 0, 1.2, 256)
      || S.sprite(raw, 0, 1.2, 256);
  }

  function send() {
    const S = sim();
    if (!S) return false;
    const res = S.sendGift(to, item);
    if (!res || !res.ok) {
      lastErr = (res && res.reason) || 'gagal';
      showToast('Ditolak: ' + lastErr);
      syncState();
      return false;
    }
    lastErr = '';
    sent++;
    sendFlashUntil = performance.now() + 650;
    playSfx('SfxCash');
    showToast(`Gift sent to ${to}! (-${COST} GP)`);
    try {
      if (window.RC_SIM && typeof window.RC_SIM.save === 'function') window.RC_SIM.save();
    } catch (e) {}
    const have = stock();
    if (item && !(state()?.ingredients?.[item] > 0)) {
      item = have.length ? have[0] : null;
    }
    syncState();
    return true;
  }

  function drawAvatarHead(meta, cx, cy, size) {
    const av = window.RC_AVATAR;
    if (!av || typeof av.sprite !== 'function') return;
    const fr = av.sprite(meta.role || 'waiter', meta.seed || 11);
    if (!fr) return;
    g.drawImage(fr, 22, 6, 84, 68, cx - size / 2, cy - size / 2, size, size);
  }

  function drawFallbackText(txt, x, y, size, color, stroke) {
    g.save();
    g.font = `bold ${size}px "Huggable","Fontdinerdotcom Huggable","Trebuchet MS",sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (stroke) {
      g.lineJoin = 'round';
      g.lineWidth = Math.max(2, Math.round(size * 0.22));
      g.strokeStyle = stroke;
      g.strokeText(txt, x, y);
    }
    g.fillStyle = color || '#ffffff';
    g.fillText(txt, x, y);
    g.restore();
  }

  function label(txt, x, y, opts) {
    const S = window.RC_SWF;
    if (S && typeof S.text === 'function') S.text(g, txt, x, y, opts);
    else drawFallbackText(String(txt), x, y, (opts && opts.size) || 14, (opts && opts.color) || '#fff', (opts && opts.stroke) || '#2b1e10');
  }

  function render() {
    rafId = 0;
    if (!open) return;
    rafId = requestAnimationFrame(render);

    const curDpr = Math.min(2, window.devicePixelRatio || 1);
    if (W !== window.innerWidth || H !== window.innerHeight || DPR !== curDpr) resize();
    g.setTransform(DPR, 0, 0, DPR, 0, 0);

    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const st = state();
    const curGp = gp();
    const have = stock();
    if (!item && have.length) item = have[0];
    if (item && st && st.ingredients && !(st.ingredients[item] > 0) && have.length) {
      item = have[0];
    }

    // Dim backdrop
    g.fillStyle = 'rgba(18, 12, 6, 0.50)';
    g.fillRect(0, 0, W, H);

    const sc = Math.min(1.06, (W * 0.94) / MODAL_W, (H * 0.90) / MODAL_H);
    const mw = MODAL_W * sc;
    const mh = MODAL_H * sc;
    const ox = (W - mw) / 2;
    const oy = (H - mh) / 2;
    const px = (x) => ox + x * sc;
    const py = (y) => oy + y * sc;
    const addHit = (id, x, y, w, h, fn) => hits.push({ id, x: px(x), y: py(y), w: w * sc, h: h * sc, fn });

    // Outer wooden/cream Playfish modal frame
    g.save();
    g.fillStyle = 'rgba(20, 12, 4, 0.36)';
    g.beginPath();
    g.roundRect(ox + 5 * sc, oy + 7 * sc, mw, mh, 18 * sc);
    g.fill();

    // Warm outer caramel border
    const bgGrad = g.createLinearGradient(ox, oy, ox, oy + mh);
    bgGrad.addColorStop(0, '#fff7df');
    bgGrad.addColorStop(1, '#f3dfb0');
    g.fillStyle = bgGrad;
    g.strokeStyle = '#8b5723';
    g.lineWidth = Math.max(3, 4 * sc);
    g.beginPath();
    g.roundRect(ox, oy, mw, mh, 16 * sc);
    g.fill();
    g.stroke();

    // Inner cream rim
    g.strokeStyle = '#fff9eb';
    g.lineWidth = Math.max(1.5, 2 * sc);
    g.beginPath();
    g.roundRect(ox + 4 * sc, oy + 4 * sc, mw - 8 * sc, mh - 8 * sc, 13 * sc);
    g.stroke();

    // Header ribbon banner
    const hdrGrad = g.createLinearGradient(ox, oy, ox, oy + 52 * sc);
    hdrGrad.addColorStop(0, '#e84c66');
    hdrGrad.addColorStop(1, '#c42b47');
    g.fillStyle = hdrGrad;
    g.beginPath();
    g.roundRect(ox + 8 * sc, oy + 8 * sc, mw - 16 * sc, 46 * sc, [12 * sc, 12 * sc, 6 * sc, 6 * sc]);
    g.fill();
    g.restore();

    if (sp.btnGift && S) S.drawFit(g, sp.btnGift, px(38), py(31), 36 * sc, 36 * sc);
    label('Send a Gift', px(68), py(32), {
      size: Math.round(22 * sc), align: 'left', color: '#ffffff', stroke: '#5a1322', strokeWidth: Math.max(3, 3.6 * sc),
    });

    // GP Balance Pill in header
    g.save();
    g.fillStyle = '#4f2014';
    g.strokeStyle = '#ffd666';
    g.lineWidth = Math.max(1.5, 2 * sc);
    g.beginPath();
    g.roundRect(px(372), py(16), 146 * sc, 30 * sc, 15 * sc);
    g.fill();
    g.stroke();
    g.restore();
    if (sp.gpIcon && S) S.drawFit(g, sp.gpIcon, px(390), py(31), 22 * sc, 22 * sc);
    label(`${curGp} GP  (Cost: ${COST})`, px(452), py(32), {
      size: Math.round(12 * sc), color: curGp >= COST ? '#ffe77a' : '#ff9a9a', stroke: '#2b1308',
    });

    // Top-right Red X (ButtonCancel)
    const cxX = MODAL_W - 22;
    const cxY = 24;
    const cScale = hoverId === 'close' ? 1.06 : 0.96;
    if (sp.btnCancel && S) {
      S.drawFit(g, sp.btnCancel, px(cxX), py(cxY), 38 * sc * cScale, 38 * sc * cScale);
    } else {
      g.save();
      g.fillStyle = '#e03535';
      g.strokeStyle = '#631212';
      g.lineWidth = 2 * sc;
      g.beginPath();
      g.arc(px(cxX), py(cxY), 16 * sc * cScale, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
      label('X', px(cxX), py(cxY + 1), { size: Math.round(16 * sc), color: '#fff', stroke: '#520c0c' });
    }
    addHit('close', cxX - 22, cxY - 22, 44, 44, closePanel);

    // ---- Section 1: Friend Selector Carousel ----
    label('Choose a Neighbor', px(24), py(72), {
      size: Math.round(14 * sc), align: 'left', color: '#6b3e14', stroke: '#fff7e0', strokeWidth: 2 * sc,
    });

    const visibleFriends = 3;
    const maxOffset = Math.max(0, FRIEND_META.length - visibleFriends);
    friendOffset = Math.max(0, Math.min(friendOffset, maxOffset));

    // Left / Right carousel arrows
    g.save();
    g.globalAlpha = friendOffset > 0 ? 1 : 0.35;
    if (sp.arrowL && S) S.drawFit(g, sp.arrowL, px(34), py(126), 28 * sc, 34 * sc);
    g.restore();
    if (friendOffset > 0) {
      addHit('f_prev', 14, 102, 40, 48, () => { friendOffset = Math.max(0, friendOffset - 1); });
    }

    g.save();
    g.globalAlpha = friendOffset < maxOffset ? 1 : 0.35;
    if (sp.arrowR && S) S.drawFit(g, sp.arrowR, px(MODAL_W - 34), py(126), 28 * sc, 34 * sc);
    g.restore();
    if (friendOffset < maxOffset) {
      addHit('f_next', MODAL_W - 54, 102, 40, 48, () => { friendOffset = Math.min(maxOffset, friendOffset + 1); });
    }

    const cardW = 150, cardH = 82, cardGap = 16;
    const startFX = (MODAL_W - (visibleFriends * cardW + (visibleFriends - 1) * cardGap)) / 2;
    for (let i = 0; i < visibleFriends; i++) {
      const f = FRIEND_META[friendOffset + i];
      if (!f) break;
      const fx = startFX + i * (cardW + cardGap);
      const fy = 86;
      const selected = to === f.name;
      const hovered = hoverId === `friend_${f.name}`;

      g.save();
      g.fillStyle = selected ? '#fff1b5' : (hovered ? '#fffaf0' : '#f8ecd0');
      g.strokeStyle = selected ? '#d98a00' : '#b79156';
      g.lineWidth = (selected ? 3 : 1.8) * sc;
      g.beginPath();
      g.roundRect(px(fx), py(fy), cardW * sc, cardH * sc, 10 * sc);
      g.fill();
      g.stroke();

      // Portrait frame
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#7e6644';
      g.lineWidth = 1.5 * sc;
      g.fillRect(px(fx + 10), py(fy + 13), 52 * sc, 52 * sc);
      g.strokeRect(px(fx + 10), py(fy + 13), 52 * sc, 52 * sc);
      g.fillStyle = '#e4ecef';
      g.fillRect(px(fx + 13), py(fy + 16), 46 * sc, 46 * sc);
      g.restore();

      drawAvatarHead(f, px(fx + 36), py(fy + 39), 42 * sc);

      label(f.name, px(fx + 106), py(fy + 34), {
        size: Math.round(12 * sc), color: '#4d2b0c', stroke: '#fff8e6', strokeWidth: 2 * sc, maxWidth: 78 * sc,
      });
      label(selected ? 'Selected' : 'Neighbor', px(fx + 106), py(fy + 54), {
        size: Math.round(10.5 * sc), color: selected ? '#c46a00' : '#85653d', stroke: null,
      });

      addHit(`friend_${f.name}`, fx, fy, cardW, cardH, () => {
        to = f.name;
        syncState();
      });
    }

    // ---- Section 2: Stocked Ingredient Grid (Paginated across ALL stocked ingredients) ----
    const totalPages = Math.max(1, Math.ceil(have.length / PER_PAGE));
    ingPage = Math.max(0, Math.min(ingPage, totalPages - 1));

    label(`Choose an Ingredient (${have.length} in stock)`, px(24), py(188), {
      size: Math.round(14 * sc), align: 'left', color: '#6b3e14', stroke: '#fff7e0', strokeWidth: 2 * sc,
    });
    if (totalPages > 1) {
      label(`Page ${ingPage + 1} / ${totalPages}`, px(MODAL_W - 24), py(188), {
        size: Math.round(12.5 * sc), align: 'right', color: '#7a4b1e', stroke: '#fff7e0', strokeWidth: 2 * sc,
      });
    }

    // Inner grid backdrop
    g.save();
    g.fillStyle = '#ebd49e';
    g.strokeStyle = '#c49f5e';
    g.lineWidth = 1.6 * sc;
    g.beginPath();
    g.roundRect(px(20), py(202), (MODAL_W - 40) * sc, 188 * sc, 10 * sc);
    g.fill();
    g.stroke();
    g.restore();

    if (!have.length) {
      label('No ingredients in stock!', px(MODAL_W / 2), py(284), {
        size: Math.round(16 * sc), color: '#8a391e', stroke: '#fff7e0', strokeWidth: 2.5 * sc,
      });
      label('Visit the Ingredient Market to buy ingredients first.', px(MODAL_W / 2), py(312), {
        size: Math.round(12.5 * sc), color: '#6f4c24', stroke: null,
      });
    } else {
      // Pagination arrows for ingredient grid
      if (totalPages > 1) {
        g.save();
        g.globalAlpha = ingPage > 0 ? 1 : 0.35;
        if (sp.arrowL && S) S.drawFit(g, sp.arrowL, px(38), py(296), 28 * sc, 36 * sc);
        g.restore();
        if (ingPage > 0) {
          addHit('ing_prev', 18, 270, 40, 52, () => { ingPage = Math.max(0, ingPage - 1); });
        }

        g.save();
        g.globalAlpha = ingPage < totalPages - 1 ? 1 : 0.35;
        if (sp.arrowR && S) S.drawFit(g, sp.arrowR, px(MODAL_W - 38), py(296), 28 * sc, 36 * sc);
        g.restore();
        if (ingPage < totalPages - 1) {
          addHit('ing_next', MODAL_W - 58, 270, 40, 52, () => { ingPage = Math.min(totalPages - 1, ingPage + 1); });
        }
      }

      const slice = have.slice(ingPage * PER_PAGE, (ingPage + 1) * PER_PAGE);
      const cols = 5;
      const cellW = 88, cellH = 80, gapX = 10, gapY = 10;
      const gridW = cols * cellW + (cols - 1) * gapX;
      const gx0 = (MODAL_W - gridW) / 2;
      const gy0 = 212;

      for (let i = 0; i < slice.length; i++) {
        const name = slice[i];
        const qty = Number(st?.ingredients?.[name]) || 0;
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = gx0 + col * (cellW + gapX);
        const cy = gy0 + row * (cellH + gapY);
        const selected = item === name;
        const hovered = hoverId === `ing_${name}`;

        g.save();
        g.fillStyle = selected ? '#ffe680' : (hovered ? '#fffdf4' : '#f9f0d8');
        g.strokeStyle = selected ? '#d47f00' : '#b79156';
        g.lineWidth = (selected ? 3 : 1.5) * sc;
        g.beginPath();
        g.roundRect(px(cx), py(cy), cellW * sc, cellH * sc, 9 * sc);
        g.fill();
        g.stroke();
        g.restore();

        if (sp.slot && S) {
          g.save();
          g.globalAlpha = 0.25;
          S.drawFit(g, sp.slot, px(cx + cellW / 2), py(cy + cellH / 2), (cellW - 8) * sc, (cellH - 8) * sc);
          g.restore();
        }

        const iSpr = ingSprite(name);
        if (iSpr && S) {
          S.drawFit(g, iSpr, px(cx + cellW / 2), py(cy + 31), 46 * sc, 42 * sc);
        } else {
          label(name.slice(0, 2).toUpperCase(), px(cx + cellW / 2), py(cy + 30), {
            size: Math.round(16 * sc), color: '#7a4b1e', stroke: '#fff',
          });
        }

        // Stock badge (top-right)
        g.save();
        g.fillStyle = '#4d2b0c';
        g.beginPath();
        g.roundRect(px(cx + cellW - 28), py(cy + 4), 24 * sc, 16 * sc, 6 * sc);
        g.fill();
        g.restore();
        label(`x${qty}`, px(cx + cellW - 16), py(cy + 12.5), {
          size: Math.round(10 * sc), color: '#ffe57f', stroke: null,
        });

        // Ingredient name
        label(name, px(cx + cellW / 2), py(cy + 65), {
          size: Math.round(11 * sc), color: '#42250a', stroke: '#fff7e2', strokeWidth: 2 * sc, maxWidth: (cellW - 8) * sc,
        });

        addHit(`ing_${name}`, cx, cy, cellW, cellH, () => {
          item = name;
          syncState();
        });
      }
    }

    // ---- Footer: Status + Send Gift Button ----
    const canSend = !!(item && to && st && st.ingredients && st.ingredients[item] > 0 && curGp >= COST);
    const now = performance.now();
    const statusMsg = now < toastUntil && toastText
      ? toastText
      : (lastErr ? `Error: ${lastErr}` : `To: ${to}  ·  Gift: ${item || 'None'}  ·  Sent: ${sent}`);

    label(statusMsg, px(24), py(428), {
      size: Math.round(12.5 * sc),
      align: 'left',
      color: lastErr ? '#b82525' : (now < sendFlashUntil ? '#1e7a28' : '#5e3814'),
      stroke: '#fff7e0',
      strokeWidth: 2 * sc,
      maxWidth: 340 * sc,
    });

    // Send Gift Button
    const btnW = 176, btnH = 44;
    const btnX = MODAL_W - btnW - 22;
    const btnY = 406;
    const btnHov = hoverId === 'send' && canSend;
    g.save();
    const bGrad = g.createLinearGradient(px(btnX), py(btnY), px(btnX), py(btnY + btnH));
    if (canSend) {
      bGrad.addColorStop(0, btnHov ? '#7ce242' : '#66d12f');
      bGrad.addColorStop(1, btnHov ? '#44aa18' : '#3a9514');
    } else {
      bGrad.addColorStop(0, '#b9b1a3');
      bGrad.addColorStop(1, '#928a7c');
    }
    g.fillStyle = bGrad;
    g.strokeStyle = canSend ? '#235e0a' : '#5f584d';
    g.lineWidth = Math.max(2, 2.5 * sc);
    g.beginPath();
    g.roundRect(px(btnX), py(btnY), btnW * sc, btnH * sc, 12 * sc);
    g.fill();
    g.stroke();
    g.restore();

    label(`Send Gift (${COST} GP)`, px(btnX + btnW / 2), py(btnY + btnH / 2 + 1), {
      size: Math.round(15 * sc),
      color: '#ffffff',
      stroke: canSend ? '#1f4f09' : '#4a443c',
      strokeWidth: Math.max(2.5, 3 * sc),
    });
    addHit('send', btnX, btnY, btnW, btnH, () => { send(); });

    // Modal bounds hit (absorbs clicks inside modal)
    hits.unshift({ id: 'modal_bg', x: ox, y: oy, w: mw, h: mh, fn: () => {} });
  }

  function findHit(mx, my) {
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) return h;
    }
    return null;
  }

  cv.addEventListener('pointermove', (e) => {
    if (!open) return;
    const r = cv.getBoundingClientRect();
    const h = findHit(e.clientX - r.left, e.clientY - r.top);
    hoverId = h && h.id !== 'modal_bg' ? h.id : null;
    cv.style.cursor = hoverId ? 'pointer' : 'default';
  });

  cv.addEventListener('click', (e) => {
    if (!open) return;
    e.stopPropagation();
    const r = cv.getBoundingClientRect();
    const h = findHit(e.clientX - r.left, e.clientY - r.top);
    if (!h) {
      closePanel();
      return;
    }
    if (h.fn) h.fn();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      closePanel();
    }
  });

  function openPanel() {
    ensureDomHook();
    open = true;
    const have = stock();
    if (!item && have.length) item = have[0];
    cv.style.display = 'block';
    ensureAssets();
    syncState();
    if (!rafId) rafId = requestAnimationFrame(render);
    return true;
  }

  function closePanel() {
    open = false;
    hoverId = null;
    cv.style.display = 'none';
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    syncState();
  }

  function toggle() { return open ? (closePanel(), false) : openPanel(); }
  function isOpen() { return open; }

  window.RC_GIFT = {
    COST,
    NEIGHBORS: NEIGHBORS.slice(),
    open: openPanel,
    close: closePanel,
    toggle,
    isOpen,
    pick: function (n, i) {
      if (n != null) to = n;
      if (i != null) item = i;
      if (open) syncState();
    },
    send: function (n, i) {
      if (n != null) to = n;
      if (i != null) item = i;
      return send();
    },
    stats: function () {
      return { sent, to, item, gp: gp(), lastErr };
    },
  };
})();
