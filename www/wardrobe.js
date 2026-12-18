/* wardrobe.js — Clean Employee Outfit & Create Your Chef screen from SWF
 * CustomiseAvatarScene (862), AvatarItemChooserScene2 (160), and avatar-catalog.json.
 */
(function () {
  'use strict';

  const PAGE = 12;
  const TABS = [
    { key: 'new', cls: 'game_asset:73' },
    { key: 'shop', cls: 'game_asset:76' },
    { key: 'cash', cls: 'game_asset:153' },
    { key: 'own', cls: 'InventoryCrate' },
  ];
  const CATS = [
    { key: 'Eyes', cid: 'game_asset:92', avatarKey: 'Eyes' },
    { key: 'Mouth', cid: 'game_asset:96', avatarKey: 'Mouth' },
    { key: 'Eyebrows', cid: 'ButtonBrows', avatarKey: 'Eyebrows' },
    { key: 'FacialFeature', cid: 'ButtonExtra', avatarKey: 'Miscellaneous' },
    { key: 'Beard', cid: 'ButtonBeards', avatarKey: 'Facial Hair' },
    { key: 'Hair', cid: 'ButtonHair', avatarKey: 'Hair' },
    { key: 'Hat', cid: 'game_asset:78', avatarKey: 'Hat' },
    { key: 'Shirt', cid: 'game_asset:85', avatarKey: 'Shirt' },
    { key: 'Skirt', cid: 'Skirt', avatarKey: 'Skirt' },
    { key: 'Pants', cid: 'Pants', avatarKey: 'Pants' },
  ];

  const cv = document.createElement('canvas');
  cv.id = 'rc-wardrobe-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:64;display:none;cursor:pointer';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let isOpenFlag = false;
  let rafId = 0;
  let onboardingMode = false;
  let onDoneCb = null;
  let staffIdx = 0;
  let tab = 'shop';
  let cat = 'Shirt';
  let page = 0;
  let rotAngle = 2;
  let catalog = null;
  let sp = null;
  let hits = [];
  let chefNameVal = '';
  let restNameVal = '';
  let activeField = null; // 'chef' | 'rest' | null

  const nameInput = document.createElement('input');
  nameInput.id = 'rc-wardrobe-name-input';
  nameInput.type = 'text';
  nameInput.autocomplete = 'off';
  nameInput.spellcheck = false;
  nameInput.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
  document.body.appendChild(nameInput);

  function focusField(field) {
    activeField = field;
    nameInput.maxLength = field === 'chef' ? 16 : 24;
    nameInput.value = field === 'chef' ? chefNameVal : restNameVal;
    nameInput.focus({ preventScroll: true });
    try { nameInput.setSelectionRange(nameInput.value.length, nameInput.value.length); } catch {}
  }

  nameInput.addEventListener('input', () => {
    if (activeField === 'chef') chefNameVal = nameInput.value.slice(0, 16);
    else if (activeField === 'rest') restNameVal = nameInput.value.slice(0, 24);
  });
  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (activeField === 'chef') focusField('rest');
      else { activeField = null; nameInput.blur(); }
    } else if (e.key === 'Escape') {
      activeField = null;
      nameInput.blur();
    }
  });
  nameInput.addEventListener('blur', () => {
    if (document.activeElement !== nameInput) activeField = null;
  });

  function drawGoldRing(ctx, x, y, r) {
    ctx.save();
    ctx.strokeStyle = '#6c4d00';
    ctx.lineWidth = r * 0.34;
    for (let i = 0; i < 4; i++) {
      const a0 = i * Math.PI / 2 + 0.16;
      const a1 = (i + 1) * Math.PI / 2 - 0.16;
      ctx.beginPath(); ctx.arc(x, y, r, a0, a1); ctx.stroke();
    }
    ctx.strokeStyle = '#ffdf2b';
    ctx.lineWidth = r * 0.24;
    for (let i = 0; i < 4; i++) {
      const a0 = i * Math.PI / 2 + 0.18;
      const a1 = (i + 1) * Math.PI / 2 - 0.18;
      ctx.beginPath(); ctx.arc(x, y, r, a0, a1); ctx.stroke();
    }
    ctx.restore();
  }

  function drawCurvedArrow(ctx, x, y, dir) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.fillStyle = '#d4d6d8';
    ctx.strokeStyle = '#4a4a4a';
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-22, -4);
    ctx.quadraticCurveTo(-4, -14, 10, -4);
    ctx.lineTo(14, -13);
    ctx.lineTo(28, 3);
    ctx.lineTo(10, 16);
    ctx.lineTo(12, 7);
    ctx.quadraticCurveTo(-2, 0, -18, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  async function ensureAssets() {
    if (!catalog) {
      const r = await fetch('assets/avatar-catalog.json');
      catalog = await r.json();
    }
    if (!sp) {
      await window.RC_SWF.ensureLibs(['game_asset', 'avatar_asset']);
      const S = window.RC_SWF;
      sp = {
        bg: S.sprite('CustomiseAvatarBg', 0, 1.0),
        itemPanel: S.sprite('game_asset:159', 0, 1.0),
        itemBtn: S.sprite('BaseButton', 0, 1.0),
        photo: S.sprite('game_asset:588', 0, 1.0),
        defCloth: S.sprite('ButtonDefaultCloth', 0, 1.0),
        done: S.sprite('ButtonDone', 0, 1.0),
        skinPanel: S.sprite('game_asset:847', 0, 1.0),
        hairPanel: S.sprite('game_asset:847', 0, 1.0),
        sell: S.sprite('SellItem', 0, 1.0),
        gift: S.sprite('SendGift', 0, 1.0),
        arrowL: S.sprite('Arrow', 0, 1.0),
        arrowR: S.sprite('ArrowRight', 0, 1.0),
        cashIcon: S.sprite('CashIcon', 0, 1.0),
        pfCash: S.sprite('game_asset:141', 0, 1.0),
        tabs: {},
        cats: {},
      };
      for (const t of TABS) sp.tabs[t.key] = [0, 1, 2].map((f) => S.sprite(t.cls, f, 1.0));
      for (const c of CATS) sp.cats[c.key] = [0, 1, 2, 3].map((f) => S.sprite(c.cid, f, 1.0));
    }
  }

  function itemKey(it) {
    return String(it?.id || it?.cls || '');
  }

  function isOwned(st, it) {
    if (!it) return false;
    if (!(it.cost > 0) && !(it.cashCost > 0)) return true;
    const owned = st?.wardrobeOwned;
    return Array.isArray(owned) && owned.includes(itemKey(it));
  }

  function syncLook(emp, seed, look) {
    const av = window.RC_AVATAR;
    if (emp) {
      if (look) emp.look = look;
      else delete emp.look;
    }
    if (av?.setLook) {
      av.setLook(seed, look);
      if (emp?.role === 'cook' && Number.isFinite(window.RC_COOK_SEED)) {
        av.setLook(window.RC_COOK_SEED, look);
      }
    }
    window.RC_SIM?.save?.();
  }

  function applyLookItem(emp, seed, category, it, itemIdx) {
    const av = window.RC_AVATAR;
    const cur = Object.assign({}, emp?.look || av?.lookOf?.(seed) || {});
    const cls = it.cls && it.cls !== 'null' ? it.cls : null;
    if (category === 'Hair') {
      const hairs = av?.hairs || [];
      const low = cls ? cls.toLowerCase() : '';
      if (low && hairs.includes(low)) cur.hair = low;
      else if (hairs.length) cur.hair = hairs[itemIdx % hairs.length];
      cur.hairCls = cls;
    } else if (category === 'Hat') {
      if (!cls) {
        cur.hat = null;
      } else {
        const hats = av?.hats || [];
        if (/chef/i.test(cls)) cur.hat = 'hat06';
        else if (hats.length) cur.hat = hats[itemIdx % hats.length];
      }
      cur.hatCls = cls;
    } else if (category === 'Skirt') {
      const outfits = av?.outfits || [];
      const dressIdxs = outfits.map((o, i) => (o.dress ? i : -1)).filter((i) => i >= 0);
      if (dressIdxs.length) cur.outfit = dressIdxs[itemIdx % dressIdxs.length];
      cur.skirtCls = cls;
      delete cur.pantsCls;
    } else if (category === 'Shirt' || category === 'Pants') {
      const outfits = av?.outfits || [];
      const stdIdxs = outfits.map((o, i) => (!o.dress ? i : -1)).filter((i) => i >= 0);
      if (stdIdxs.length) cur.outfit = stdIdxs[itemIdx % stdIdxs.length];
      if (category === 'Shirt') {
        cur.shirtCls = cls;
      } else {
        cur.pantsCls = cls;
        delete cur.skirtCls;
      }
    } else {
      cur[category] = cls;
    }
    syncLook(emp, seed, cur);
  }

  function parseCatalogHex(name, fallback) {
    const s = String(name || '').trim();
    if (/^0x[0-9a-f]{6}$/i.test(s)) return '#' + s.slice(2);
    if (/^#[0-9a-f]{6}$/i.test(s)) return s;
    return fallback;
  }

  function currentItems(st) {
    if (!catalog) return [];
    const cDef = CATS.find((c) => c.key === cat) || CATS[7];
    const items = catalog[cDef.avatarKey] || [];
    if (tab === 'cash') return items.filter((i) => i.cashCost > 0);
    if (tab === 'new') return items.filter((i) => i.cost >= 1000 || i.cashCost > 0);
    if (tab === 'own') return items.filter((i) => isOwned(st, i));
    return items;
  }

  function drawColorSwatches(panelX, panelY, title, list, curColor, onPick) {
    if (!list || !list.length) return;
    const S = window.RC_SWF;
    if (S) S.text(g, title, panelX, panelY - 56, { size: 13, color: '#ffffff', stroke: '#233138', strokeWidth: 3 });
    const cols = 4;
    const sw = 22, gap = 6;
    const rows = Math.ceil(Math.min(16, list.length) / cols);
    const gridW = cols * sw + (cols - 1) * gap;
    const gridH = rows * sw + (rows - 1) * gap;
    const x0 = panelX - gridW / 2;
    const y0 = panelY - gridH / 2 + 10;
    for (let i = 0; i < Math.min(16, list.length); i++) {
      const hex = parseCatalogHex(list[i].name, '#f6d0a6');
      const cx = x0 + (i % cols) * (sw + gap);
      const cy = y0 + Math.floor(i / cols) * (sw + gap);
      const active = curColor && curColor.toLowerCase() === hex.toLowerCase();
      g.save();
      g.fillStyle = hex;
      g.strokeStyle = active ? '#ffdf2b' : '#26343c';
      g.lineWidth = active ? 3 : 1.5;
      g.beginPath();
      g.roundRect(cx, cy, sw, sw, 4);
      g.fill();
      g.stroke();
      g.restore();
      hits.push({ x: cx, y: cy, w: sw, h: sw, fn: () => onPick(hex) });
    }
  }

  function render() {
    rafId = 0;
    if (!isOpenFlag) return;
    rafId = requestAnimationFrame(render);
    if (!sp || !catalog) return;
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const sim = window.RC_SIM?.sim;
    const st = sim?.state || { coins: 1015, cash: 0, staff: [] };
    const staff = st.staff || [];
    if (staffIdx < 0 || staffIdx >= staff.length) staffIdx = 0;
    const emp = staff[staffIdx] || { id: 0, name: 'Chef', role: 'cook' };
    const seed = emp.id ?? (staffIdx + 1);

    // Authentic light-grey-to-white studio gradient (matching 998fcdd2.jpeg)
    const bgGrad = g.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#b6b8bb');
    bgGrad.addColorStop(0.54, '#bcbec0');
    bgGrad.addColorStop(0.68, '#eceef0');
    bgGrad.addColorStop(1, '#f7f8f9');
    g.fillStyle = bgGrad;
    g.fillRect(0, 0, W, H);

    // Top-left Wallet (clean CashIcon + Fish Cash)
    const coinStr = String(Math.floor(st.coins ?? 0));
    const pfX = Math.max(154, 62 + coinStr.length * 10 + 26);
    if (sp.cashIcon) S.drawFit(g, sp.cashIcon, 34, 24, 28, 28);
    S.text(g, coinStr, 60, 24, { size: 16, align: 'left' });
    if (sp.pfCash) S.drawFit(g, sp.pfCash, pfX, 24, 24, 24);
    S.text(g, String(st.cash ?? 0), pfX + 20, 24, { size: 16, align: 'left' });

    const cx = W / 2;
    S.text(g, onboardingMode ? 'Create Your Chef' : 'Employee Outfit', cx, 32, { size: 22 });

    // Top-right Employee Portrait cleanly framed
    const prX = W - 140, prY = 16;
    g.save();
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#707070';
    g.lineWidth = 2;
    g.fillRect(prX, prY, 54, 54);
    g.strokeRect(prX, prY, 54, 54);
    g.restore();

    // Bottom Dock metrics (760x220) computed up front so preview avatar centers cleanly above it
    const scale = Math.min(1.02, Math.max(0.62, (W - 24) / 760));
    const pw = 760 * scale, ph = 220 * scale;
    const bx = (W - pw) / 2;
    const by = H - ph - 8;
    const px = (x) => bx + x * scale;
    const py = (y) => by + y * scale;
    const hit = (x, y, w, h, fn) => hits.push({ x: px(x), y: py(y), w: w * scale, h: h * scale, fn });

    const av = window.RC_AVATAR;
    const stageTop = 48;
    const stageBottom = onboardingMode ? (by - 108) : (by - 58 * scale);
    const stageH = Math.max(210, stageBottom - stageTop);
    const avSize = Math.round(Math.min(380, Math.max(220, stageH * (onboardingMode ? 0.96 : 1.04))));
    const avHalf = avSize / 2;
    const avY = Math.round(stageTop + stageH * 0.50);
    if (av?.sprite) {
      const portraitFr = av.sprite(emp.role || 'waiter', seed);
      if (portraitFr) {
        g.drawImage(portraitFr, 26, 24, 76, 62, prX + 4, prY + 4, 46, 46);
      }
      const rotFr = av.sprite(emp.role || 'waiter', seed, undefined, null, '', false, { dir: rotAngle, size: 320 }) || portraitFr;
      if (rotFr) {
        // Soft studio floor shadow under feet
        g.save();
        g.fillStyle = 'rgba(40, 42, 48, 0.18)';
        g.beginPath();
        g.ellipse(cx, avY + avHalf * 0.90, avSize * 0.22, avSize * 0.055, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();

        g.save();
        g.translate(cx, avY);
        g.drawImage(rotFr, 0, 0, rotFr.width, rotFr.height, -avHalf, -avHalf, avSize, avSize);
        g.restore();
      }
    }
    S.text(g, (onboardingMode ? chefNameVal : emp.name) || 'Chef', prX + 27, prY + 68, { size: 13 });

    // Clean Curved Grey Rotate Left/Right Arrows (8-dir 3D rotation)
    const arrowDx = Math.round(avSize * 0.38);
    const arrowY = Math.round(avY + avHalf * 0.54);
    drawCurvedArrow(g, cx - arrowDx, arrowY, -1);
    hits.push({ x: cx - arrowDx - 30, y: arrowY - 24, w: 60, h: 48, fn: () => { rotAngle = (rotAngle + 7) % 8; } });
    drawCurvedArrow(g, cx + arrowDx, arrowY, 1);
    hits.push({ x: cx + arrowDx - 30, y: arrowY - 24, w: 60, h: 48, fn: () => { rotAngle = (rotAngle + 1) % 8; } });
    if (sp.photo) {
      const photoX = cx + Math.round(avSize * 0.46);
      const photoY = avY - Math.round(avHalf * 0.06);
      S.drawCenter(g, sp.photo, photoX, photoY, 1.0, 1.0);
      hits.push({ x: photoX - 24, y: photoY - 24, w: 48, h: 48, fn: () => window.RC_PHOTO?.open?.() });
    }

    if (onboardingMode) {
      const curLook = emp.look || av?.lookOf?.(seed) || {};
      if (sp.skinPanel) S.drawCenter(g, sp.skinPanel, 95, avY, 0.88, 0.88);
      drawColorSwatches(95, avY, 'Skin Color', catalog.SkinColour, curLook.skin, (hex) => {
        const next = Object.assign({}, emp.look || av?.lookOf?.(seed) || {}, { skin: hex });
        syncLook(emp, seed, next);
      });
      if (sp.hairPanel) S.drawCenter(g, sp.hairPanel, W - 95, avY, 0.88, 0.88);
      drawColorSwatches(W - 95, avY, 'Hair Color', catalog.HairColour, curLook.hairColor, (hex) => {
        const next = Object.assign({}, emp.look || av?.lookOf?.(seed) || {}, { hairColor: hex });
        syncLook(emp, seed, next);
      });
    }

    if (onboardingMode) {
      const boxW = Math.min(210, Math.max(130, (W - 280) / 2));
      const boxH = 32;
      const gap = 18;
      const totalW = boxW * 2 + gap;
      const nx0 = cx - totalW / 2;
      const ny = Math.min(by - 98, avY + 126);
      const drawNameBox = (field, label, val, bx0) => {
        const isAct = activeField === field;
        S.text(g, label, bx0 + boxW / 2, ny - 12, { size: 13, color: '#ffffff', stroke: '#3a2b16', strokeWidth: 3 });
        g.save();
        g.fillStyle = '#ffffff';
        g.strokeStyle = isAct ? '#3b78e7' : '#6c6c6c';
        g.lineWidth = isAct ? 2.6 : 2;
        g.beginPath();
        g.roundRect(bx0, ny, boxW, boxH, 8);
        g.fill();
        g.stroke();
        g.clip();
        const showCaret = isAct && Math.floor(Date.now() / 480) % 2 === 0;
        const txt = val + (showCaret ? '|' : '');
        g.font = 'bold 14px "Huggable","Fontdinerdotcom Huggable","Trebuchet MS",sans-serif';
        g.fillStyle = '#2b1e10';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(txt || (isAct ? '' : (field === 'chef' ? 'Chef' : 'My Restaurant')), bx0 + boxW / 2, ny + boxH / 2 + 1, boxW - 14);
        g.restore();
        hits.push({ x: bx0, y: ny - 20, w: boxW, h: boxH + 22, fn: () => focusField(field) });
      };
      drawNameBox('chef', 'Chef Name', chefNameVal, nx0);
      drawNameBox('rest', 'Restaurant Name', restNameVal, nx0 + boxW + gap);
    }

    g.save();
    g.fillStyle = '#f6f6f4';
    g.strokeStyle = '#6c6c6c';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(bx, by, pw, ph, 14 * scale);
    g.fill();
    g.stroke();
    g.restore();

    // 4 Top Tabs cleanly aligned above dock rim (matching AvatarItemChooserScene2)
    const tabXs = [54, 118, 182, 246];
    TABS.forEach((t, idx) => {
      const active = tab === t.key;
      const spr = sp.tabs[t.key][active ? 2 : 0] || sp.tabs[t.key][0];
      if (spr) S.drawCenter(g, spr, px(tabXs[idx]), py(active ? -30 : -26), scale * 0.85, scale * 0.85);
      hit(tabXs[idx] - 28, -52, 56, 44, () => { tab = t.key; page = 0; });
    });

    // Uniform (red ButtonDefaultCloth) + DONE (green ButtonDone) cleanly aligned above right rim
    if (sp.defCloth) S.drawCenter(g, sp.defCloth, px(554), py(-34), scale * 0.90, scale * 0.90);
    hit(524, -64, 60, 58, () => { syncLook(emp, seed, null); });

    if (sp.done) S.drawCenter(g, sp.done, px(664), py(-34), scale * 0.92, scale * 0.92);
    S.text(g, 'DONE', px(664), py(-32), { size: Math.round(19 * scale) });
    hit(606, -64, 116, 60, () => finish());

    // Category tabs cleanly centered inside top bar (zero overlap with Sell/Gift or top tabs)
    const visibleCats = onboardingMode ? CATS : CATS.slice(6);
    const catXs = onboardingMode
      ? [108, 156, 204, 252, 300, 348, 396, 444, 492, 540]
      : [400, 448, 496, 544];
    visibleCats.forEach((c, idx) => {
      const cxTab = catXs[idx] ?? (108 + idx * 48);
      const active = cat === c.key;
      const arr = sp.cats[c.key] || [];
      const spr = arr[active ? 2 : 0] || arr[0];
      if (active) drawGoldRing(g, px(cxTab), py(22), 18 * scale);
      const catBox = (active ? 34 : 30) * scale;
      if (spr) S.drawFit(g, spr, px(cxTab), py(22), catBox, catBox);
      hit(cxTab - 22, 0, 44, 44, () => { cat = c.key; page = 0; });
    });

    if (sp.sell) S.drawCenter(g, sp.sell, px(38), py(28), scale * 0.82, scale * 0.82);
    hit(16, 6, 44, 44, () => { (window.RC_SELL_PANEL || window.RC_SELL)?.toggle?.(); });
    if (sp.gift) S.drawCenter(g, sp.gift, px(722), py(28), scale * 0.82, scale * 0.82);
    hit(700, 6, 44, 44, () => { window.RC_GIFT?.open?.(); });

    const items = currentItems(st);
    const pages = Math.max(1, Math.ceil(items.length / PAGE));
    page = Math.min(page, pages - 1);

    if (sp.arrowL) S.drawCenter(g, sp.arrowL, px(32), py(126), scale * 0.95, scale * 0.95);
    hit(12, 100, 40, 52, () => { page = (page - 1 + pages) % pages; });
    if (sp.arrowR) S.drawCenter(g, sp.arrowR, px(728), py(126), scale * 0.95, scale * 0.95);
    hit(708, 100, 40, 52, () => { page = (page + 1) % pages; });

    // 2x6 Grid with EXACT avatar_asset iconName sprites!
    const slice = items.slice(page * PAGE, (page + 1) * PAGE);
    const colXs = [130, 230, 330, 430, 530, 630];
    const rowYs = [90, 174];

    for (let i = 0; i < slice.length; i++) {
      const it = slice[i];
      const itemIdx = page * PAGE + i;
      const col = i % 6, row = Math.floor(i / 6);
      const ix = colXs[col], iy = rowYs[row];
      const owned = isOwned(st, it);

      if (sp.itemBtn) S.drawCenter(g, sp.itemBtn, px(ix), py(iy), scale * 0.92, scale * 0.92);
      const itemSpr = (it.icon && it.icon !== 'null' ? S.sprite(it.icon, 0, 1.0) : null) ||
                      (it.cls && it.cls !== 'null' ? S.sprite(it.cls, 0, 1.0) : null);
      if (itemSpr) S.drawFit(g, itemSpr, px(ix), py(iy - 6), 54 * scale, 46 * scale);

      if (owned && (it.cost > 0 || it.cashCost > 0)) {
        S.text(g, 'Owned', px(ix), py(iy + 24), { size: Math.round(12 * scale), color: '#8ef576' });
      } else if (it.cashCost > 0) {
        if (sp.pfCash) S.drawFit(g, sp.pfCash, px(ix - 18), py(iy + 24), 16 * scale, 16 * scale);
        S.text(g, String(it.cashCost), px(ix + 6), py(iy + 24), { size: Math.round(12 * scale) });
      } else {
        S.text(g, it.cost === 0 ? 'Free' : String(it.cost), px(ix), py(iy + 24), { size: Math.round(12 * scale) });
      }

      hit(ix - 44, iy - 40, 88, 80, () => {
        if (!owned) {
          if (it.cashCost > 0) {
            if ((st.cash || 0) < it.cashCost) return;
            st.cash = (st.cash || 0) - it.cashCost;
          } else if (it.cost > 0) {
            if (sim?.spendCoins) {
              const res = sim.spendCoins(it.cost);
              if (!res || !res.ok) return;
            } else {
              if ((st.coins || 0) < it.cost) return;
              st.coins -= it.cost;
            }
          }
          if (!Array.isArray(st.wardrobeOwned)) st.wardrobeOwned = [];
          const k = itemKey(it);
          if (k && !st.wardrobeOwned.includes(k)) st.wardrobeOwned.push(k);
        }
        applyLookItem(emp, seed, cat, it, itemIdx);
      });
    }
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
    if (activeField) { activeField = null; nameInput.blur(); }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpenFlag && !onboardingMode) close();
  });

  async function open(idx = 0, opts = {}) {
    staffIdx = idx | 0;
    onboardingMode = !!opts.onboarding;
    onDoneCb = opts.onDone || null;
    cat = onboardingMode ? 'Hair' : 'Shirt';
    tab = 'shop';
    page = 0;
    rotAngle = 2;
    activeField = null;
    const sim0 = window.RC_SIM?.sim;
    const st0 = sim0?.state;
    const emp0 = st0?.staff?.[staffIdx] || st0?.staff?.[0];
    chefNameVal = (emp0 && emp0.name) ? String(emp0.name) : 'Chef';
    restNameVal = (st0 && st0.name) ? String(st0.name) : 'My Restaurant';
    isOpenFlag = true;
    cv.style.display = 'block';
    await ensureAssets();
    if (isOpenFlag && !rafId) rafId = requestAnimationFrame(render);
  }

  function finish() {
    if (onboardingMode) {
      const sim = window.RC_SIM?.sim;
      const st = sim?.state;
      if (st) {
        const cleanRest = restNameVal.trim().slice(0, 24);
        if (cleanRest) st.name = cleanRest;
        const emp = st.staff?.[staffIdx] || st.staff?.[0];
        const cleanChef = chefNameVal.trim().slice(0, 16);
        if (emp && cleanChef) emp.name = cleanChef;
        window.RC_SIM?.save?.();
        window.RC_UI?.refresh?.();
      }
    }
    const cb = onDoneCb;
    onDoneCb = null;
    close();
    if (typeof cb === 'function') cb();
  }

  function close() {
    activeField = null;
    try { nameInput.blur(); } catch {}
    isOpenFlag = false;
    onDoneCb = null;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    cv.style.display = 'none';
  }

  // hits + finish diekspos untuk checker headless: tombol digambar di kanvas,
  // jadi tak ada elemen DOM yang bisa diklik Playwright.
  window.RC_WARDROBE = {
    open, close, toggle: () => isOpenFlag ? close() : open(0), isOpen: () => isOpenFlag,
    hits: () => hits.slice(), finish,
    setNames: ({ chef, restaurant } = {}) => {
      if (typeof chef === 'string') chefNameVal = chef.slice(0, 16);
      if (typeof restaurant === 'string') restNameVal = restaurant.slice(0, 24);
    },
    getNames: () => ({ chef: chefNameVal, restaurant: restNameVal }),
  };
})();
