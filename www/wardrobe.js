/* wardrobe.js — Employee Outfit & Create Your Chef screen rendered 100% from SWF
 * CustomiseAvatarScene (862), CustomiseAvatarUI (863), AvatarItemChooserScene2 (160),
 * and avatar-catalog.json (avatar.raw).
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
        panel: S.sprite('ItemChoosePanel3', 0, 1.0),
        itemBtn: S.sprite('BaseButton', 0, 1.0),
        portrait: S.sprite('game_asset:854', 0, 1.0),
        rotate: S.sprite('RotateModel', 0, 0.8),
        photo: S.sprite('game_asset:588', 0, 1.0),
        defCloth: S.sprite('ButtonDefaultCloth', 0, 1.0),
        done: S.sprite('ButtonDone', 0, 1.0),
        skinPanel: S.sprite('SkinColorPanel', 0, 1.0),
        hairPanel: S.sprite('HairColorPanel', 0, 1.0),
        sell: S.sprite('SellItem', 0, 1.0),
        gift: S.sprite('SendGift', 0, 1.0),
        arrowL: S.sprite('Arrow', 0, 1.0),
        arrowR: S.sprite('ArrowRight', 0, 1.0),
        money: await S.loadImg('assets/ui/CoinRewardIcon.png'),
        cash: S.sprite('CashAndAddCash', 0, 1.0),
        cashIcon: S.sprite('CashIcon', 0, 0.7),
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
    const st = window.RC_SIM?.sim?.state || { coins: 7124, cash: 0, staff: [] };
    const emp = st.staff?.[staffIdx] || { name: 'Chef', role: 'waiter' };

    // Background CustomiseAvatarBg stretched cleanly
    g.fillStyle = '#c8c8c8';
    g.fillRect(0, 0, W, H);
    if (sp.bg) {
      const s = Math.max(W / sp.bg.w, H / sp.bg.h);
      g.drawImage(sp.bg.cv, (W - sp.bg.w * s) / 2, (H - sp.bg.h * s) / 2, sp.bg.w * s, sp.bg.h * s);
    }

    // Top-left Wallet
    if (sp.money) S.draw(g, sp.money, 14, 12, 1, 1);
    S.text(g, String(st.coins ?? 0), 96, 26, { size: 15, align: 'left' });
    if (sp.cash) S.draw(g, sp.cash, 148, -8, 1, 1);
    S.text(g, String(st.cash ?? 0), 210, 26, { size: 15, align: 'left' });

    const cx = W / 2;
    S.text(g, onboardingMode ? 'Create Your Chef' : 'Employee Outfit', cx, 34, { size: 22 });

    // Top-right Employee Portrait
    if (sp.portrait) S.draw(g, sp.portrait, W - 180, 12, 0.9, 0.9);
    const av = window.RC_AVATAR;
    if (av?.sprite) {
      const fr = av.sprite(emp.role || 'waiter', staffIdx + 1);
      if (fr) {
        g.drawImage(fr, 20, 4, 88, 70, W - 170, 18, 44, 42);
        // Center Avatar
        const avY = Math.min(200, H * 0.34);
        g.drawImage(fr, 0, 0, fr.width, fr.height, cx - 76, avY - 76, 152, 152);
      }
    }
    S.text(g, emp.name || 'Chef', W - 148, 86, { size: 13 });

    // Rotate arrows & Camera
    const avY = Math.min(200, H * 0.34);
    if (sp.rotate) {
      S.draw(g, sp.rotate, cx - 72, avY + 46, -0.8, 0.8);
      hits.push({ x: cx - 102, y: avY + 20, w: 50, h: 50, fn: () => { rotAngle = (rotAngle + 3) % 4; } });
      S.draw(g, sp.rotate, cx + 72, avY + 46, 0.8, 0.8);
      hits.push({ x: cx + 52, y: avY + 20, w: 50, h: 50, fn: () => { rotAngle = (rotAngle + 1) % 4; } });
    }
    if (sp.photo) {
      S.draw(g, sp.photo, cx + 110, avY + 10, 0.95, 0.95);
      hits.push({ x: cx + 88, y: avY - 12, w: 46, h: 46, fn: () => window.RC_PHOTO?.open?.() });
    }

    // Skin & Hair panels in onboarding mode
    if (onboardingMode) {
      if (sp.skinPanel) S.draw(g, sp.skinPanel, 90, avY, 0.95, 0.95);
      if (sp.hairPanel) S.draw(g, sp.hairPanel, W - 90, avY, 0.95, 0.95);
    }

    // Bottom Dock (AvatarItemChooserScene2 760x248)
    const scale = Math.min(1.05, Math.max(0.62, (W - 24) / 760));
    const pw = 760 * scale, ph = 248 * scale;
    const bx = (W - pw) / 2;
    const by = H - ph - 6;
    const px = (x) => bx + x * scale;
    const py = (y) => by + y * scale;
    const hit = (x, y, w, h, fn) => hits.push({ x: px(x), y: py(y), w: w * scale, h: h * scale, fn });

    g.save();
    g.fillStyle = '#f4f4f4';
    g.strokeStyle = '#7a7a7a';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(px(0), py(28), 760 * scale, 220 * scale, 14 * scale);
    g.fill();
    g.stroke();
    g.restore();
    if (sp.panel) g.drawImage(sp.panel.cv, px(0), py(28), 760 * scale, 220 * scale);

    // 4 Top tabs
    const tabXs = [52, 116, 180, 244];
    TABS.forEach((t, idx) => {
      const spr = sp.tabs[t.key][tab === t.key ? 2 : 0] || sp.tabs[t.key][0];
      if (spr) S.draw(g, spr, px(tabXs[idx]), py(14), scale, scale);
      hit(tabXs[idx] - 28, -4, 56, 40, () => { tab = t.key; page = 0; });
    });

    // Uniform (ButtonDefaultCloth) + DONE (ButtonDone) above right side of dock
    if (sp.defCloth) S.draw(g, sp.defCloth, px(550), py(-26), scale, scale);
    hit(520, -48, 62, 56, () => { /* Reset default uniform */ });

    if (sp.done) S.draw(g, sp.done, px(644), py(-24), scale, scale);
    S.text(g, 'DONE', px(674), py(8), { size: Math.round(18 * scale) });
    hit(606, -46, 128, 66, () => finish());

    // Category tabs
    const visibleCats = onboardingMode ? CATS : CATS.slice(6); // Hat, Shirt, Skirt, Pants in Outfit mode
    const catStart = onboardingMode ? 104 : 388;
    const catStep = 48;
    visibleCats.forEach((c, idx) => {
      const cxTab = catStart + idx * catStep;
      const active = cat === c.key;
      const arr = sp.cats[c.key] || [];
      const spr = arr[active ? 2 : 0] || arr[0];
      if (spr) S.draw(g, spr, px(cxTab), py(32), scale * (active ? 1.12 : 0.95), scale * (active ? 1.12 : 0.95));
      hit(cxTab - 22, 12, 44, 42, () => { cat = c.key; page = 0; });
    });

    if (sp.sell) S.draw(g, sp.sell, px(37), py(66), scale, scale);
    if (sp.gift) S.draw(g, sp.gift, px(721), py(66), scale, scale);

    const items = currentItems();
    const pages = Math.max(1, Math.ceil(items.length / PAGE));
    page = Math.min(page, pages - 1);

    if (sp.arrowL) S.draw(g, sp.arrowL, px(32), py(152), scale, scale);
    hit(12, 128, 40, 50, () => { page = (page - 1 + pages) % pages; });
    if (sp.arrowR) S.draw(g, sp.arrowR, px(728), py(152), scale, scale);
    hit(708, 128, 40, 50, () => { page = (page + 1) % pages; });

    const slice = items.slice(page * PAGE, (page + 1) * PAGE);
    const colXs = [130, 230, 330, 430, 530, 630];
    const rowYs = [116, 202];

    for (let i = 0; i < slice.length; i++) {
      const it = slice[i];
      const col = i % 6, row = Math.floor(i / 6);
      const ix = colXs[col], iy = rowYs[row];

      if (sp.itemBtn) S.drawCenter(g, sp.itemBtn, px(ix), py(iy), scale * 0.92, scale * 0.92);
      const pfxMap = { Hat: 'Hat', Shirt: 'Shirt', Skirt: 'Skirt', Pants: 'Pants', Hair: 'Hair', Eyes: 'Eyes', Mouth: 'Mouth', Eyebrows: 'EyeBrow', FacialFeature: 'Extra', Beard: 'Beard' };
      const pfx = pfxMap[cat] || 'Shirt';
      const num = String((page * PAGE + i) + 1).padStart(2, '0');
      const itemSpr = S.sprite(it.cls, 0, 1.0) || S.sprite(`${pfx}${num}`, 0, 1.0) || S.sprite(`${pfx}${(page * PAGE + i) + 1}`, 0, 1.0);
      if (itemSpr) S.drawFit(g, itemSpr, px(ix), py(iy - 6), 56 * scale, 48 * scale);

      if (it.cashCost > 0) {
        if (sp.cashIcon) S.draw(g, sp.cashIcon, px(ix - 22), py(iy + 14), scale * 0.65, scale * 0.65);
        S.text(g, String(it.cashCost), px(ix + 6), py(iy + 26), { size: Math.round(12 * scale) });
      } else {
        S.text(g, it.cost === 0 ? 'Free' : String(it.cost), px(ix), py(iy + 26), { size: Math.round(12 * scale) });
      }

      hit(ix - 46, iy - 42, 92, 82, () => {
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

  window.RC_WARDROBE = {
    open,
    close,
    toggle: () => isOpenFlag ? close() : open(0),
    isOpen: () => isOpenFlag,
  };
})();
