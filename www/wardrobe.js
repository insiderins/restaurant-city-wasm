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
  let onboardingMode = false;
  let onDoneCb = null;
  let staffIdx = 0;
  let tab = 'shop';
  let cat = 'Shirt';
  let page = 0;
  let rotAngle = 0;
  let catalog = null;
  let sp = null;
  let hits = [];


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
        itemBtn: S.sprite('BaseButton', 0, 1.0),
        photo: S.sprite('game_asset:588', 0, 1.0),
        defCloth: S.sprite('ButtonDefaultCloth', 0, 1.0),
        done: S.sprite('ButtonDone', 0, 1.0),
        skinPanel: S.sprite('SkinColorPanel', 0, 1.0),
        hairPanel: S.sprite('HairColorPanel', 0, 1.0),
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

  function currentItems() {
    if (!catalog) return [];
    const cDef = CATS.find((c) => c.key === cat) || CATS[7];
    const items = catalog[cDef.avatarKey] || [];
    if (tab === 'cash') return items.filter((i) => i.cashCost > 0);
    if (tab === 'new') return items.filter((i) => i.cost >= 1000 || i.cashCost > 0);
    if (tab === 'own') return items.filter((i) => i.cost === 0);
    return items;
  }

  function render() {
    if (!isOpenFlag) return;
    requestAnimationFrame(render);
    if (!sp || !catalog) return;
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const st = window.RC_SIM?.sim?.state || { coins: 1015, cash: 0, staff: [] };
    const emp = st.staff?.[staffIdx] || { name: 'Chef', role: 'waiter' };

    // Authentic light-grey-to-white studio gradient (matching 998fcdd2.jpeg)
    const bgGrad = g.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#b6b8bb');
    bgGrad.addColorStop(0.54, '#bcbec0');
    bgGrad.addColorStop(0.68, '#eceef0');
    bgGrad.addColorStop(1, '#f7f8f9');
    g.fillStyle = bgGrad;
    g.fillRect(0, 0, W, H);

    // Top-left Wallet (clean CashIcon + Fish Cash)
    if (sp.cashIcon) S.drawCenter(g, sp.cashIcon, 34, 24, 0.9, 0.9);
    S.text(g, String(Math.floor(st.coins ?? 0)), 62, 24, { size: 16, align: 'left' });
    if (sp.pfCash) S.drawCenter(g, sp.pfCash, 154, 24, 0.95, 0.95);
    S.text(g, String(st.cash ?? 0), 174, 24, { size: 16, align: 'left' });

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

    const av = window.RC_AVATAR;
    const avY = Math.min(205, H * 0.34);
    if (av?.sprite) {
      const fr = av.sprite(emp.role || 'waiter', staffIdx + 1);
      if (fr) {
        g.drawImage(fr, 22, 6, 84, 68, prX + 4, prY + 4, 46, 46);
        g.save();
        g.translate(cx, avY);
        if (rotAngle % 2 === 1) g.scale(-1, 1);
        g.drawImage(fr, 0, 0, fr.width, fr.height, -76, -76, 152, 152);
        g.restore();
      }
    }
    S.text(g, emp.name || 'Chef', prX + 27, prY + 68, { size: 13 });

    // Clean Curved Grey Rotate Left/Right Arrows (matching original RotateModel)
    drawCurvedArrow(g, cx - 86, avY + 46, -1);
    hits.push({ x: cx - 116, y: avY + 22, w: 58, h: 46, fn: () => { rotAngle = (rotAngle + 3) % 4; } });
    drawCurvedArrow(g, cx + 86, avY + 46, 1);
    hits.push({ x: cx + 58, y: avY + 22, w: 58, h: 46, fn: () => { rotAngle = (rotAngle + 1) % 4; } });
    if (sp.photo) {
      S.drawCenter(g, sp.photo, cx + 114, avY - 6, 0.9, 0.9);
      hits.push({ x: cx + 92, y: avY - 28, w: 44, h: 44, fn: () => window.RC_PHOTO?.open?.() });
    }

    if (onboardingMode) {
      if (sp.skinPanel) S.drawCenter(g, sp.skinPanel, 95, avY, 0.9, 0.9);
      if (sp.hairPanel) S.drawCenter(g, sp.hairPanel, W - 95, avY, 0.9, 0.9);
    }

    // Bottom Dock (760x220)
    const scale = Math.min(1.02, Math.max(0.62, (W - 24) / 760));
    const pw = 760 * scale, ph = 220 * scale;
    const bx = (W - pw) / 2;
    const by = H - ph - 8;
    const px = (x) => bx + x * scale;
    const py = (y) => by + y * scale;
    const hit = (x, y, w, h, fn) => hits.push({ x: px(x), y: py(y), w: w * scale, h: h * scale, fn });

    g.save();
    g.fillStyle = '#f6f6f4';
    g.strokeStyle = '#6c6c6c';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(bx, by, pw, ph, 14 * scale);
    g.fill();
    g.stroke();
    g.restore();

    // 4 Top Tabs sitting above dock rim
    const tabXs = [58, 122, 184, 246];
    TABS.forEach((t, idx) => {
      const active = tab === t.key;
      const spr = sp.tabs[t.key][active ? 2 : 0] || sp.tabs[t.key][0];
      if (spr) S.drawCenter(g, spr, px(tabXs[idx]), py(active ? -18 : -14), scale * 0.92, scale * 0.92);
      hit(tabXs[idx] - 28, -42, 56, 44, () => { tab = t.key; page = 0; });
    });

    // Uniform (red ButtonDefaultCloth) + DONE (green ButtonDone) cleanly aligned above right rim
    if (sp.defCloth) S.drawCenter(g, sp.defCloth, px(554), py(-32), scale * 0.95, scale * 0.95);
    hit(524, -62, 60, 58, () => {});

    if (sp.done) S.drawCenter(g, sp.done, px(664), py(-32), scale * 0.95, scale * 0.95);
    S.text(g, 'DONE', px(664), py(-30), { size: Math.round(19 * scale) });
    hit(606, -62, 116, 60, () => finish());

    // Category tabs
    const visibleCats = onboardingMode ? CATS : CATS.slice(6);
    const catStart = onboardingMode ? 120 : 400;
    const catStep = 48;
    visibleCats.forEach((c, idx) => {
      const cxTab = catStart + idx * catStep;
      const active = cat === c.key;
      const arr = sp.cats[c.key] || [];
      const spr = arr[active ? 2 : 0] || arr[0];
      if (spr) S.drawCenter(g, spr, px(cxTab), py(16), scale * (active ? 1.08 : 0.92), scale * (active ? 1.08 : 0.92));
      hit(cxTab - 22, -6, 44, 44, () => { cat = c.key; page = 0; });
    });

    if (sp.sell) S.drawCenter(g, sp.sell, px(36), py(36), scale * 0.9, scale * 0.9);
    if (sp.gift) S.drawCenter(g, sp.gift, px(722), py(36), scale * 0.9, scale * 0.9);

    const items = currentItems();
    const pages = Math.max(1, Math.ceil(items.length / PAGE));
    page = Math.min(page, pages - 1);

    if (sp.arrowL) S.drawCenter(g, sp.arrowL, px(32), py(126), scale * 0.95, scale * 0.95);
    hit(12, 100, 40, 52, () => { page = (page - 1 + pages) % pages; });
    if (sp.arrowR) S.drawCenter(g, sp.arrowR, px(728), py(126), scale * 0.95, scale * 0.95);
    hit(708, 100, 40, 52, () => { page = (page + 1) % pages; });

    // 2x6 Grid with EXACT avatar_asset iconName sprites!
    const slice = items.slice(page * PAGE, (page + 1) * PAGE);
    const colXs = [130, 230, 330, 430, 530, 630];
    const rowYs = [86, 172];

    for (let i = 0; i < slice.length; i++) {
      const it = slice[i];
      const col = i % 6, row = Math.floor(i / 6);
      const ix = colXs[col], iy = rowYs[row];

      if (sp.itemBtn) S.drawCenter(g, sp.itemBtn, px(ix), py(iy), scale * 0.92, scale * 0.92);
      const itemSpr = (it.icon && it.icon !== 'null' ? S.sprite(it.icon, 0, 1.0) : null) ||
                      (it.cls && it.cls !== 'null' ? S.sprite(it.cls, 0, 1.0) : null);
      if (itemSpr) S.drawFit(g, itemSpr, px(ix), py(iy - 6), 54 * scale, 46 * scale);

      if (it.cashCost > 0) {
        if (sp.pfCash) S.drawCenter(g, sp.pfCash, px(ix - 18), py(iy + 24), scale * 0.55, scale * 0.55);
        S.text(g, String(it.cashCost), px(ix + 6), py(iy + 24), { size: Math.round(12 * scale) });
      } else {
        S.text(g, it.cost === 0 ? 'Free' : String(it.cost), px(ix), py(iy + 24), { size: Math.round(12 * scale) });
      }

      hit(ix - 44, iy - 40, 88, 80, () => {
        if (window.RC_SIM?.sim?.buySkin && it.cost > 0) {
          window.RC_SIM.sim.buySkin(it.cls, it.cost);
        }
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
  });

  async function open(idx = 0, opts = {}) {
    staffIdx = idx | 0;
    onboardingMode = !!opts.onboarding;
    onDoneCb = opts.onDone || null;
    cat = onboardingMode ? 'Hair' : 'Shirt';
    isOpenFlag = true;
    cv.style.display = 'block';
    await ensureAssets();
    requestAnimationFrame(render);
  }

  function finish() {
    const cb = onDoneCb;
    close();
    if (typeof cb === 'function') cb();
  }

  function close() {
    isOpenFlag = false;
    cv.style.display = 'none';
  }

  // hits + finish diekspos untuk checker headless: tombol digambar di kanvas,
  // jadi tak ada elemen DOM yang bisa diklik Playwright.
  window.RC_WARDROBE = {
    open, close, toggle: () => isOpenFlag ? close() : open(0), isOpen: () => isOpenFlag,
    hits: () => hits.slice(), finish,
  };
})();
