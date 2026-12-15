/* ingredient-shop.js — Authentic SWF Canvas Ingredient Shop modal (IngredientMenu).
 *
 * Renders the original Restaurant City fresh ingredients market stall on
 * <canvas id="rc-ing-shop-cv"> (z-index: 62) using built-in SWF sprites from
 * game_asset & ingredient_asset via window.RC_SWF and Huggable font.
 *
 * Keeps a minimal visually-hidden DOM hook (#rc-ing-shop) ONLY for
 * tools/wirecheck2.cjs automated verification compatibility, plus full
 * RC_ING_SHOP API (open, close, toggle, isOpen, buy, unitPriceOf, render).
 */
(function () {
  'use strict';

  const PER_TIER = 10;
  const PER_PAGE = 3;
  const MODAL_W = 536;
  const MODAL_H = 353;
  const FEATURED_NAMES = ['Pasta', 'Sweetcorn', 'Mango'];

  // Pre-seeded case-sensitive mappings so sprites resolve even before library.json finishes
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
  cv.id = 'rc-ing-shop-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:62;display:none;pointer-events:auto;';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let open = false;
  let page = 0;
  let cashMode = false;
  let rafId = 0;
  let hits = [];
  let hoverId = null;
  let toastText = '';
  let toastUntil = 0;
  let buyFlash = null; // { name, until }

  let sp = {};
  let assetsReady = false;
  let assetsLoading = null;
  let domHook = null;

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function rawIngredients() { return (window.RC_ING || (window.RRC && window.RRC.ING)) || []; }
  function unitPriceOf(tier) { return Math.max(1, Math.round(Number(tier) || 1)) * PER_TIER; }

  function orderedIngredients() {
    const list = rawIngredients().slice();
    const byLower = new Map();
    for (const entry of list) byLower.set(String(entry[0]).toLowerCase(), entry);
    const featured = [];
    const seen = new Set();
    for (const fn of FEATURED_NAMES) {
      const hit = byLower.get(fn.toLowerCase());
      if (hit) {
        featured.push(hit);
        seen.add(String(hit[0]).toLowerCase());
      }
    }
    const rest = list
      .filter((e) => !seen.has(String(e[0]).toLowerCase()))
      .sort((a, b) => (Number(a[1]) - Number(b[1])) || String(a[0]).localeCompare(String(b[0])));
    return featured.concat(rest);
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
    toastUntil = performance.now() + 2200;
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

  function buy(name, tier, qty) {
    const s = sim();
    const q = Math.max(1, Math.round(Number(qty) || 1));
    let t = tier;
    if (t == null) {
      const found = rawIngredients().find((e) => String(e[0]).toLowerCase() === String(name).toLowerCase());
      t = found ? Number(found[1]) : 1;
    }
    if (!s) {
      showToast('Sim not ready');
      return false;
    }
    const price = unitPriceOf(t);
    const cost = s.buyIngredient(name, q, price);
    if (!cost) {
      showToast(`Not enough coins for ${q}x ${name} (${price * q})`);
      return false;
    }
    try {
      if (window.RC_SIM && typeof window.RC_SIM.save === 'function') window.RC_SIM.save();
    } catch (e) {}
    playSfx('SfxCash');
    const have = Number(s.state.ingredients && s.state.ingredients[name]) || 0;
    buyFlash = { name, until: performance.now() + 450 };
    showToast(`+${q} ${name} (-${cost} coins)`);
    syncDomHook();
    document.dispatchEvent(new CustomEvent('rc-ing-shop-state', {
      detail: { name, qty: q, cost, have },
    }));
    return cost;
  }

  // ---- Minimal hidden DOM hook for tools/wirecheck2.cjs ----
  function ensureDomHook() {
    if (domHook) return domHook;
    const host = document.createElement('div');
    host.id = 'rc-ing-shop';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';
    const body = document.createElement('div');
    body.className = 'body';
    host.appendChild(body);
    document.body.appendChild(host);
    domHook = { host, body };
    return domHook;
  }

  function syncDomHook() {
    const hook = ensureDomHook();
    const s = sim();
    const all = rawIngredients();
    hook.body.textContent = '';
    for (let i = 0; i < all.length; i++) {
      const entry = all[i];
      const name = String(entry[0]);
      const tier = Number(entry[1]) || 1;
      const price = unitPriceOf(tier);
      const row = document.createElement('div');
      row.className = 'row';
      const b = document.createElement('b');
      b.textContent = name;
      const pr = document.createElement('span');
      pr.className = 'price';
      pr.textContent = String(price);
      row.appendChild(b);
      row.appendChild(pr);
      [1, 5].forEach((q) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'act';
        btn.textContent = '+' + q;
        if (s && s.state && s.state.coins < price * q) btn.disabled = true;
        btn.addEventListener('click', () => buy(name, tier, q));
        row.appendChild(btn);
      });
      hook.body.appendChild(row);
    }
  }

  // ---- SWF Sprite Loading ----
  async function ensureAssets() {
    if (assetsReady) return true;
    if (assetsLoading) return assetsLoading;
    assetsLoading = (async () => {
      if (!window.RC_SWF) return false;
      try {
        await window.RC_SWF.ensureLibs(['game_asset', 'ingredient_asset']);
        const S = window.RC_SWF;
        sp = {
          board: S.sprite('game_asset:2024', 0, 1.5, 1024),
          seller: S.sprite('game_asset:2029', 0, 1.5, 512) || S.sprite('IngredientSeller', 0, 1.5, 512),
          slot: S.sprite('IndredientContainer', 0, 1.5, 256) || S.sprite('game_asset:2015', 0, 1.5, 256),
          cashBtnBase: S.sprite('game_asset:426', 0, 1.5, 512),
          cashCrate: S.sprite('game_asset:428', 0, 1.5, 256),
          btnCancel: S.sprite('ButtonCancel', 0, 1.5, 256),
          arrowL: S.sprite('Arrow', 0, 1.5, 256),
          arrowR: S.sprite('ArrowRight', 0, 1.5, 256),
        };
        try {
          const lib = await S.getLib('ingredient_asset');
          for (const k of Object.keys(lib.classes || {})) ingClassMap.set(k.toLowerCase(), k);
          for (const k of Object.keys(lib.exports || {})) {
            if (!ingClassMap.has(k.toLowerCase())) ingClassMap.set(k.toLowerCase(), k);
          }
          ingClassMap.set('water', 'WaterIngredient');
        } catch (e) { /* keep pre-seeded map */ }
        assetsReady = !!(sp.board && sp.slot && sp.btnCancel);
        return assetsReady;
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
    if (!S) return null;
    const raw = String(name || '');
    const clean = raw.replace(/[^a-zA-Z0-9]/g, '');
    const lower = clean.toLowerCase();
    const mapped = ingClassMap.get(lower) || ingClassMap.get(lower.replace(/s$/, '')) || null;
    if (mapped) {
      const s = S.sprite(mapped, 0, 1.4, 256);
      if (s) return s;
    }
    return S.sprite(clean, 0, 1.4, 256)
      || S.sprite(clean.replace(/s$/, ''), 0, 1.4, 256)
      || S.sprite(raw, 0, 1.4, 256);
  }

  // ---- Warm parchment wooden board + striped market awning + stall poles ----
  // Renders the full upper parchment board & blue-and-white scalloped awning so
  // it seamlessly frames game_asset:2024's green tablecloth & lower wooden board.
  function drawMarketBackdrop(cx, cy, sc) {
    const bw = MODAL_W * sc;
    const bh = MODAL_H * sc;
    const x0 = cx - bw / 2;
    const y0 = cy - bh / 2;

    g.save();
    // Outer shadow
    g.fillStyle = 'rgba(35, 22, 8, 0.28)';
    g.beginPath();
    g.roundRect(x0 + 4 * sc, y0 + 6 * sc, bw, bh, 6 * sc);
    g.fill();

    // Main warm parchment/tan wooden board (#e6c37a)
    g.fillStyle = '#e6c37a';
    g.strokeStyle = '#9c7538';
    g.lineWidth = Math.max(2, 3 * sc);
    g.beginPath();
    g.roundRect(x0, y0, bw, bh, 4 * sc);
    g.fill();
    g.stroke();

    // Subtle darker tan bottom & right inner bevel matching original board
    g.fillStyle = '#c89f54';
    g.fillRect(x0 + 2 * sc, y0 + bh - 8 * sc, bw - 4 * sc, 6 * sc);
    g.fillRect(x0 + bw - 7 * sc, y0 + 2 * sc, 5 * sc, bh - 4 * sc);

    // 4 corner nail pins
    const pins = [
      [x0 + 18 * sc, y0 + 14 * sc],
      [x0 + bw - 18 * sc, y0 + 14 * sc],
      [x0 + 18 * sc, y0 + bh - 16 * sc],
      [x0 + bw - 18 * sc, y0 + bh - 16 * sc],
    ];
    for (const [px, py] of pins) {
      g.fillStyle = '#b48a43';
      g.beginPath();
      g.ellipse(px + 1 * sc, py + 1.5 * sc, 5 * sc, 3.5 * sc, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#f5dea6';
      g.beginPath();
      g.ellipse(px, py, 4 * sc, 2.8 * sc, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#8e662b';
      g.lineWidth = Math.max(1, 1.3 * sc);
      g.stroke();
    }

    // Stall support poles behind cards
    const awCx = cx + 10 * sc;
    const poleH = 128 * sc;
    const poleY = cy - 94 * sc;
    for (const side of [-1, 1]) {
      const px = awCx + side * 124 * sc - 7 * sc;
      g.fillStyle = '#adb3ba';
      g.fillRect(px, poleY, 14 * sc, poleH);
      g.fillStyle = '#cfd4da';
      g.fillRect(px + 2 * sc, poleY, 4 * sc, poleH);
    }

    // Blue-and-white striped market awning (slanted top + scalloped valance)
    const topW = 290 * sc;
    const botW = 322 * sc;
    const awTopY = cy - 154 * sc;
    const awMidY = cy - 122 * sc;
    const valH = 26 * sc;
    const stripes = 7;

    // Slanted roof stripes
    for (let i = 0; i < stripes; i++) {
      const t0 = i / stripes;
      const t1 = (i + 1) / stripes;
      const tx0 = awCx - topW / 2 + t0 * topW;
      const tx1 = awCx - topW / 2 + t1 * topW;
      const bx0 = awCx - botW / 2 + t0 * botW;
      const bx1 = awCx - botW / 2 + t1 * botW;
      g.fillStyle = i % 2 === 0 ? '#1b91ee' : '#f4f8fc';
      g.beginPath();
      g.moveTo(tx0, awTopY);
      g.lineTo(tx1 + 0.6, awTopY);
      g.lineTo(bx1 + 0.6, awMidY);
      g.lineTo(bx0, awMidY);
      g.closePath();
      g.fill();
    }

    // Dark-blue front valance with scalloped bottom edge
    const lobeW = botW / stripes;
    const lobeR = lobeW / 2;
    g.fillStyle = '#1174c9';
    g.beginPath();
    g.moveTo(awCx - botW / 2, awMidY);
    g.lineTo(awCx + botW / 2, awMidY);
    g.lineTo(awCx + botW / 2, awMidY + valH - lobeR * 0.45);
    for (let i = stripes - 1; i >= 0; i--) {
      const lx = awCx - botW / 2 + (i + 0.5) * lobeW;
      g.arc(lx, awMidY + valH - lobeR * 0.45, lobeR, 0, Math.PI, false);
    }
    g.closePath();
    g.fill();

    // Subtle lighter blue top lip on valance
    g.fillStyle = '#2599f4';
    g.fillRect(awCx - botW / 2, awMidY, botW, 3.5 * sc);

    g.restore();
  }

  function addHit(x, y, w, h, id, onClick) {
    hits.push({ x, y, w, h, id, onClick });
  }

  function renderFrame() {
    if (!open) {
      rafId = 0;
      return;
    }
    draw();
    rafId = requestAnimationFrame(renderFrame);
  }

  function draw() {
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const s = sim();
    const st = (s && s.state) || { coins: 0, ingredients: {} };

    // Subtle backdrop scrim — click outside board to close
    g.fillStyle = 'rgba(0, 0, 0, 0.28)';
    g.fillRect(0, 0, W, H);
    addHit(0, 0, W, H, 'backdrop', close);

    const sc = Math.min((W * 0.86) / MODAL_W, (H * 0.80) / MODAL_H, 1.42);
    const cx = W / 2;
    const cy = H / 2 - 10 * sc;
    const mw = MODAL_W * sc;
    const mh = MODAL_H * sc;
    const mx = cx - mw / 2;
    const my = cy - mh / 2;

    // Swallow clicks inside the modal board
    addHit(mx, my, mw, mh, 'modal_body', () => {});

    // 1. Warm parchment wooden board + blue-and-white striped awning + poles,
    //    layered with authentic game_asset:2024 green tablecloth stall & lower board
    drawMarketBackdrop(cx, cy, sc);
    if (sp.board && S) {
      S.drawCenter(g, sp.board, cx, cy, sc, sc);
    }

    // 2. Title centered on the blue market awning valance
    if (S) {
      const titleText = cashMode
        ? 'Cash Ingredients — Special Sale!'
        : "These are today's fresh ingredients:";
      S.text(g, titleText, cx + 10 * sc, cy - 109 * sc, {
        size: Math.max(11, Math.round(14.5 * sc)),
        color: '#ffffff',
        stroke: '#103258',
        strokeWidth: Math.max(2.6, 3.6 * sc),
        maxWidth: 306 * sc,
      });
    }

    // 3. Authentic IngredientSeller girl sprite on the left holding a carrot
    if (sp.seller && S) {
      const sellerX = cx - 224 * sc;
      const sellerY = cy + 20 * sc;
      S.drawCenter(g, sp.seller, sellerX, sellerY, sc, sc);
    }

    // 4. 3 Ingredient Cards in the center (exact IngredientMenu positions: -98, 10, 118, y=-3)
    const all = orderedIngredients();
    const maxPage = Math.max(0, Math.ceil(all.length / PER_PAGE) - 1);
    if (page > maxPage) page = maxPage;
    if (page < 0) page = 0;

    const slice = all.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
    const slotXs = [-98, 10, 118];
    const slotY = cy - 3 * sc;
    const slotScale = 1.06 * sc;
    const now = performance.now();

    for (let i = 0; i < slice.length; i++) {
      const entry = slice[i];
      const name = String(entry[0]);
      const tier = Number(entry[1]) || 1;
      const price = unitPriceOf(tier);
      const have = Number(st.ingredients && st.ingredients[name]) || 0;
      const canAfford = (st.coins || 0) >= price;
      const cardX = cx + slotXs[i] * sc;
      const hitId = `ing_card_${i}`;
      const isHover = hoverId === hitId;
      const isFlash = buyFlash && buyFlash.name === name && now < buyFlash.until;

      const cardW = 86 * sc;
      const cardH = 88 * sc;

      // Ingredient name above card
      if (S) {
        S.text(g, name, cardX, slotY - 58 * sc, {
          size: Math.max(10, Math.round(13.5 * sc)),
          color: '#ffffff',
          stroke: '#2b1e10',
          strokeWidth: Math.max(2.4, 3.4 * sc),
          maxWidth: 102 * sc,
        });
      }

      // Slot frame (IndredientContainer)
      g.save();
      if (isHover || isFlash) {
        g.shadowColor = isFlash ? '#6dff57' : '#fff3a1';
        g.shadowBlur = 12 * sc;
      }
      const bump = isHover ? 1.04 : 1.0;
      if (sp.slot && S) {
        S.drawCenter(g, sp.slot, cardX, slotY, slotScale * bump, slotScale * bump);
      } else {
        g.fillStyle = '#e7e7e7';
        g.strokeStyle = '#505050';
        g.lineWidth = Math.max(2, 3 * sc);
        g.beginPath();
        g.roundRect(cardX - cardW / 2, slotY - cardH / 2, cardW, cardH, 14 * sc);
        g.fill();
        g.stroke();
      }
      g.restore();

      // Real ingredient_asset sprite inside slot
      const ispr = ingSprite(name);
      if (ispr && S) {
        g.save();
        if (!canAfford) g.globalAlpha = 0.65;
        S.drawFit(g, ispr, cardX, slotY - 4 * sc, 66 * sc * bump, 62 * sc * bump);
        g.restore();
      }

      // Owned count badge (top-right of slot when owned > 0)
      if (have > 0 && S) {
        S.text(g, `x${have}`, cardX + 29 * sc, slotY - 29 * sc, {
          size: Math.max(9, Math.round(10.5 * sc)),
          color: '#ffe86b',
          stroke: '#2b1e10',
          strokeWidth: Math.max(2, 2.8 * sc),
        });
      }

      // Price label at bottom of slot (matching Screenshot 14.32.01.jpg)
      if (S) {
        S.text(g, String(price), cardX, slotY + 34 * sc, {
          size: Math.max(12, Math.round(17 * sc)),
          color: canAfford ? '#ffffff' : '#ff9999',
          stroke: '#2b1e10',
          strokeWidth: Math.max(3, 4.2 * sc),
        });
      }

      addHit(cardX - 48 * sc, slotY - 52 * sc, 96 * sc, 102 * sc, hitId, () => {
        buy(name, tier, 1);
      });
    }

    // 5. Left / Right browse arrows for all 75+ ingredients
    if (maxPage > 0) {
      const arrowY = slotY;
      const leftX = cx - 156 * sc;
      const rightX = cx + 188 * sc;

      g.save();
      if (page === 0) g.globalAlpha = 0.45;
      if (sp.arrowL && S) {
        S.drawFit(g, sp.arrowL, leftX, arrowY, 30 * sc, 36 * sc);
      }
      g.restore();
      addHit(leftX - 20 * sc, arrowY - 24 * sc, 40 * sc, 48 * sc, 'page_prev', () => {
        if (page > 0) page--;
      });

      g.save();
      if (page >= maxPage) g.globalAlpha = 0.45;
      if (sp.arrowR && S) {
        S.drawFit(g, sp.arrowR, rightX, arrowY, 30 * sc, 36 * sc);
      }
      g.restore();
      addHit(rightX - 20 * sc, arrowY - 24 * sc, 40 * sc, 48 * sc, 'page_next', () => {
        if (page < maxPage) page++;
      });

      if (S) {
        S.text(g, `${page + 1} / ${maxPage + 1}`, cx + 10 * sc, slotY + 57 * sc, {
          size: Math.max(9, Math.round(10.5 * sc)),
          color: '#e8ffe4',
          stroke: '#164d24',
          strokeWidth: Math.max(2, 2.6 * sc),
        });
      }
    }

    // 6. Bottom "Cash Ingredients" wide button + wooden crate + red "Sale!" badge
    //    (exact IngredientMenu position: x=7, y=109)
    const cashX = cx + 7 * sc;
    const cashY = cy + 109 * sc;
    const cashHover = hoverId === 'btn_cash_ing';
    const cBump = cashHover ? 1.03 : 1.0;

    g.save();
    if (cashHover) {
      g.shadowColor = '#fff2a6';
      g.shadowBlur = 10 * sc;
    }
    if (sp.cashBtnBase && S) {
      S.drawCenter(g, sp.cashBtnBase, cashX, cashY, sc * cBump, sc * cBump);
    } else {
      g.fillStyle = '#cfcfcf';
      g.strokeStyle = '#4a4a4a';
      g.lineWidth = Math.max(2, 3 * sc);
      g.beginPath();
      g.roundRect(cashX - 140 * sc, cashY - 30 * sc, 280 * sc, 64 * sc, 12 * sc);
      g.fill();
      g.stroke();
    }
    g.restore();

    if (S) {
      S.text(g, 'Cash Ingredients', cashX - 44 * sc, cashY - 2 * sc, {
        size: Math.max(12, Math.round(16 * sc)),
        color: '#ffffff',
        stroke: '#3a3a3a',
        strokeWidth: Math.max(2.6, 3.6 * sc),
        maxWidth: 168 * sc,
      });
    }

    // Wooden veggie crate with Playfish Cash fish badge (game_asset:428)
    if (sp.cashCrate && S) {
      S.drawCenter(g, sp.cashCrate, cashX + 86 * sc, cashY - 8 * sc, sc * cBump, sc * cBump);
    }

    // Red "Sale!" badge overlapping bottom-right of crate
    if (S) {
      S.text(g, 'Sale!', cashX + 86 * sc, cashY + 34 * sc, {
        size: Math.max(15, Math.round(23 * sc)),
        color: '#ff2e2e',
        stroke: '#700c0c',
        strokeWidth: Math.max(3, 4.4 * sc),
      });
    }

    addHit(cashX - 142 * sc, cashY - 34 * sc, 284 * sc, 74 * sc, 'btn_cash_ing', () => {
      if (window.RC_FURN && typeof window.RC_FURN.open === 'function') {
        close();
        window.RC_FURN.open('cash');
      } else {
        cashMode = !cashMode;
      }
    });

    // 7. Red X (ButtonCancel) close button top-right (exact IngredientMenu: x=227, y=-138)
    const cancelX = cx + 227 * sc;
    const cancelY = cy - 138 * sc;
    const cancelHover = hoverId === 'btn_close';
    if (sp.btnCancel && S) {
      const cb = cancelHover ? 0.84 : 0.78;
      S.drawCenter(g, sp.btnCancel, cancelX, cancelY, cb * sc, cb * sc);
    } else {
      g.save();
      g.fillStyle = '#cc2222';
      g.fillRect(cancelX - 20 * sc, cancelY - 20 * sc, 40 * sc, 40 * sc);
      g.restore();
      if (S) S.text(g, 'X', cancelX, cancelY, { size: Math.round(20 * sc) });
    }
    addHit(cancelX - 24 * sc, cancelY - 24 * sc, 48 * sc, 48 * sc, 'btn_close', close);

    // 8. In-canvas toast feedback
    if (toastText && now < toastUntil && S) {
      S.text(g, toastText, cx, my + mh + 20 * sc, {
        size: Math.max(11, Math.round(14 * sc)),
        color: '#ffe56b',
        stroke: '#2b1e10',
        strokeWidth: Math.max(2.4, 3.2 * sc),
      });
    }
  }

  function findHit(x, y) {
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
    }
    return null;
  }

  cv.addEventListener('pointermove', (e) => {
    if (!open) return;
    const r = cv.getBoundingClientRect();
    const h = findHit(e.clientX - r.left, e.clientY - r.top);
    hoverId = h ? h.id : null;
    cv.style.cursor = h && h.id !== 'modal_body' ? 'pointer' : 'default';
  });

  cv.addEventListener('click', (e) => {
    if (!open) return;
    e.stopPropagation();
    const r = cv.getBoundingClientRect();
    const h = findHit(e.clientX - r.left, e.clientY - r.top);
    if (h) h.onClick();
  });

  function render() {
    syncDomHook();
  }

  function openPanel() {
    open = true;
    page = 0;
    cashMode = false;
    cv.style.display = 'block';
    syncDomHook();
    ensureAssets();
    if (!rafId) rafId = requestAnimationFrame(renderFrame);
    document.dispatchEvent(new CustomEvent('rc-ing-shop-panel-state', { detail: { open: true } }));
  }

  function close() {
    if (!open) return;
    open = false;
    hoverId = null;
    cv.style.display = 'none';
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    document.dispatchEvent(new CustomEvent('rc-ing-shop-panel-state', { detail: { open: false } }));
  }

  function toggle() { return open ? close() : openPanel(); }

  document.addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.key === 'Escape') {
      close();
    } else if (e.key === 'ArrowLeft') {
      if (page > 0) page--;
    } else if (e.key === 'ArrowRight') {
      const maxPage = Math.max(0, Math.ceil(rawIngredients().length / PER_PAGE) - 1);
      if (page < maxPage) page++;
    }
  });

  document.addEventListener('rc-sim-ready', () => {
    if (open) syncDomHook();
  });

  window.RC_ING_SHOP = {
    open: openPanel,
    close,
    toggle,
    buy,
    unitPriceOf,
    isOpen: () => open,
    render,
    hits: () => hits.slice(),
  };
})();
