/* furniture-panel.js?v=20261225a — Decorate / Furniture Shop bottom dock rendered 100% from
 * SWF ItemChooserScene2 (cid 2099) + restaurant-catalog.json (_restaurant.bin).
 */
(function () {
  'use strict';

  const PAGE = 12;
  const CATS = [
    { key: 'Chair', cid: 'ChairIcon', label: 'Chair' },
    { key: 'Table', cid: 'game_asset:1154', label: 'Table' },
    { key: 'Door', cid: 'game_asset:2083', label: 'Door' },
    { key: 'WallDecoration', cid: 'game_asset:2096', label: 'Wall Decor' },
    { key: 'Decor', cid: 'DecorIcon', label: 'Decor' },
    { key: 'FloorTile', cid: 'game_asset:2093', label: 'Floor Tile' },
    { key: 'Wallpaper', cid: 'WallpaperIcon', label: 'Wallpaper' },
    { key: 'Functional', cid: 'FunctionalIcon', label: 'Functional' },
    { key: 'Outdoor', cid: 'game_asset:582', label: 'Outdoor' },
    { key: 'Kitchen', cid: 'game_asset:2087', label: 'Kitchen' },
    { key: 'Award', cid: 'game_asset:183', label: 'Awards' },
  ];

  const TABS = [
    { key: 'new', cls: 'game_asset:73' },
    { key: 'shop', cls: 'game_asset:76' },
    { key: 'cash', cls: 'game_asset:153' },
    { key: 'own', cls: 'InventoryCrate' },
  ];

  const cv = document.createElement('canvas');
  cv.id = 'rc-furn-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:55;display:none;pointer-events:auto';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let isOpenFlag = false;
    setTimeout(() => window.RC_SWF?.syncTutVisibility?.(), 0);
  let rafId = 0;
  let tab = 'shop';
  let cat = 'Table';
  let page = 0;
  let catalog = null;
  let sp = null;
  let hits = [];
  let itemRects = [];
  let hoverIdx = -1;
  let selectedIdx = -1;
  let lastPointerType = 'mouse';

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
      const r = await fetch('assets/restaurant-catalog.json');
      catalog = await r.json();
      try {
        const cr = await fetch('assets/cash-catalog.json');
        if (cr.ok) {
          const cc = await cr.json();
          const cashById = new Map();
          const cashByCls = new Map();
          for (const grp of (cc.groups || [])) {
            for (const it of (grp.items || [])) {
              const cashVal = Number(it.cash || it.cashCost || 0);
              if (cashVal > 0) {
                if (it.id != null) cashById.set(String(it.id), cashVal);
                if (it.className) cashByCls.set(it.className, cashVal);
              }
            }
          }
          for (const grp of Object.values(catalog)) {
            if (!grp || !Array.isArray(grp.items)) continue;
            for (const it of grp.items) {
              if (!(it.cashCost > 0)) {
                const v = cashById.get(String(it.id)) || cashByCls.get(it.cls) || 0;
                if (v > 0) it.cashCost = v;
              }
            }
          }
        }
      } catch (_) { /* cash-catalog.json optional */ }
    }
    if (!sp) {
      await window.RC_SWF.ensureLibs(['game_asset', 'indoor_asset', 'outdoor_asset']);
      const S = window.RC_SWF;
      sp = {
        panel: S.sprite('ItemChoosePanel3', 0, 1.0),
        itemBtn: S.sprite('BaseButton', 0, 1.0),
        arrowL: S.sprite('Arrow', 0, 1.0),
        arrowR: S.sprite('ArrowRight', 0, 1.0),
        sell: S.sprite('SellItem', 0, 1.0),
        gift: S.sprite('SendGift', 0, 1.0),
        clear: S.sprite('ButtonClearRoom', 0, 1.0),
        ok: S.sprite('ButtonOk', 0, 1.0),
        fishCash: S.sprite('game_asset:141', 0, 0.7),
        tabs: {},
        cats: {},
      };
      for (const t of TABS) {
        sp.tabs[t.key] = [0, 1, 2].map((f) => S.sprite(t.cls, f, 1.0));
      }
      for (const c of CATS) {
        sp.cats[c.key] = [0, 1, 2, 3].map((f) => S.sprite(c.cid, f, 1.0));
      }
    }
  }

  function skinRoleFor(cls) {
    const sk = window.RC_SKIN;
    if (sk && typeof sk.roleOf === 'function') return sk.roleOf(cls);
    const k = String(cls || '');
    if (/^Wall\d+$/.test(k)) return 'wall';
    if (/^FloorTile\d*$/.test(k)) return 'floor';
    if (/^WindowInside/.test(k)) return 'window';
    return '';
  }

  function itemTagFor(it, catKey) {
    const t = String(it?.type || '').toLowerCase();
    if (t.includes('drink')) return '+Drink';
    if (t.includes('kitchen')) return '+Stove';
    if (t.includes('toilet') || t.includes('chairitem')) return '+Seat';
    if (t.includes('interactive') || t.includes('musicplayer')) return '+Fun';
    if (t.includes('bed')) return '+Rest';
    if (t.includes('sink')) return 'Sink';
    if (t.includes('walldecorationitem')) return 'Wall Item';
    if (t.includes('walldivider')) return 'Divider';
    switch (catKey) {
      case 'Chair': return '+Seat';
      case 'Table': return '+Table';
      case 'Door': return 'Door';
      case 'WallDecoration': return 'Wall Item';
      case 'FloorTile': return 'Floor';
      case 'Wallpaper': return 'Wallpaper';
      case 'Kitchen': return '+Stove';
      case 'Functional': return '+Fun';
      case 'Outdoor': return 'Outdoor';
      case 'Award': return 'Award';
      default: return 'Decor';
    }
  }

  function currentItems() {
    if (!catalog) return [];
    const st = window.RC_SIM?.sim?.state;
    const grp = catalog[cat]?.items || [];
    if (tab === 'own') {
      const inv = st?.inventory || [];
      const counts = new Map();
      for (const it of inv) {
        const n = it.name || it.cls;
        if (n) counts.set(n, (counts.get(n) || 0) + 1);
      }
      const ownedSkins = new Set(st?.skinOwned || []);
      return grp.filter((i) => {
        if (counts.has(i.cls) || counts.has(i.name)) return true;
        const sr = skinRoleFor(i.cls);
        return sr && ownedSkins.has(sr + ':' + i.cls);
      }).map((i) => ({
        ...i,
        count: counts.get(i.cls) || counts.get(i.name) || 1,
      }));
    }
    if (tab === 'cash') {
      const catCash = grp.filter((i) => i.cashCost > 0);
      if (catCash.length) return catCash;
      const seen = new Set();
      const allCash = [];
      for (const c of CATS) {
        for (const it of (catalog[c.key]?.items || [])) {
          if (it.cashCost > 0 && !seen.has(it.cls)) {
            seen.add(it.cls);
            allCash.push({ ...it, _cat: c.key });
          }
        }
      }
      return allCash;
    }
    if (tab === 'new') {
      const fresh = grp.filter((i) => i.new || i.cashCost > 0);
      return (fresh.length ? fresh : grp.slice(-12)).slice(0, 24);
    }
    const priced = grp.filter((i) => i.cost > 0 || i.cashCost > 0);
    return priced.length ? priced : grp;
  }

  function handleItemClick(it) {
    const sim = window.RC_SIM?.sim;
    const st = sim?.state;
    if (!sim || !st) return;

    // Wall / floor / window skins apply via RC_SKIN (backed by sim.buySkin)
    const sr = skinRoleFor(it.cls);
    if (sr) {
      let res = null;
      if (window.RC_SKIN && typeof window.RC_SKIN.set === 'function') {
        res = window.RC_SKIN.set(sr, it.cls);
      } else if (typeof sim.buySkin === 'function') {
        res = sim.buySkin(sr, it.cls);
      }
      if (res && res.ok) window.RC_SIM?.save?.();
      return;
    }

    // Inventory tab: place an owned item without buying again
    if (tab === 'own') {
      const invItem = (st.inventory || []).find((x) => x.name === it.cls || x.name === it.name || x.cls === it.cls);
      if (invItem && window.RC_PLACE?.start) {
        window.RC_PLACE.start({ id: invItem.id, name: invItem.name });
      }
      return;
    }

    // Shop / New / Cash tab: purchase into inventory, then start placement mode
    if (it.cashCost > 0 && (tab === 'cash' || !(it.cost > 0))) {
      if ((st.cash || 0) < it.cashCost) return;
      const res = sim.buyFurniture?.(it.cls, 0);
      if (res && res.ok) {
        st.cash = (st.cash || 0) - it.cashCost;
        window.RC_SIM?.save?.();
        if (window.RC_PLACE?.start) window.RC_PLACE.start({ id: res.id, name: res.name });
      }
      return;
    }

    if (typeof sim.buyFurniture === 'function') {
      const res = sim.buyFurniture(it.cls, it.cost);
      if (res && res.ok) {
        window.RC_SIM?.save?.();
        if (window.RC_PLACE?.start) window.RC_PLACE.start({ id: res.id, name: res.name });
      }
    }
  }

  function drawItemTooltip(ctx, S, it, anchorX, anchorTopY, scale, bx, pw, ownedSkins) {
    const nameText = String(it.name || it.cls || 'Item');
    const tagText = itemTagFor(it, it._cat || cat);
    const sr = skinRoleFor(it.cls);
    const isSkinOwned = sr && ownedSkins.has(sr + ':' + it.cls);

    let costText = '';
    let costColor = '#ffdf2b';
    if (tab === 'own' && !sr) {
      costText = `Owned x${it.count || 1}`;
      costColor = '#8ef576';
    } else if (isSkinOwned) {
      costText = 'Owned';
      costColor = '#8ef576';
    } else if (it.cashCost > 0) {
      costText = `${it.cashCost} PF Cash`;
      costColor = '#7ce4ff';
    } else if (it.cost === 0) {
      costText = 'Free';
      costColor = '#8ef576';
    } else {
      costText = `${it.cost} Coins`;
      costColor = '#ffdf2b';
    }

    const metaText = `${tagText}  •  ${costText}`;
    const nameSz = Math.round(13 * scale);
    const metaSz = Math.round(11 * scale);

    ctx.save();
    ctx.font = `bold ${nameSz}px Arial, sans-serif`;
    const w1 = ctx.measureText(nameText).width;
    ctx.font = `${metaSz}px Arial, sans-serif`;
    const w2 = ctx.measureText(metaText).width;

    const padX = 14 * scale;
    const tipW = Math.max(120 * scale, Math.min(280 * scale, Math.max(w1, w2) + padX * 2));
    const tipH = 44 * scale;
    const arrowH = 7 * scale;
    const minX = Math.max(8, bx + 6 * scale);
    const maxX = Math.min(W - tipW - 8, bx + pw - tipW - 6 * scale);
    const tipX = Math.max(minX, Math.min(maxX, anchorX - tipW / 2));
    const tipY = Math.max(8, anchorTopY - tipH - arrowH - 2 * scale);
    const ptrX = Math.max(tipX + 12 * scale, Math.min(tipX + tipW - 12 * scale, anchorX));

    ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
    ctx.shadowBlur = 8 * scale;
    ctx.shadowOffsetY = 2 * scale;

    ctx.fillStyle = 'rgba(43, 30, 16, 0.94)';
    ctx.strokeStyle = '#ffdf2b';
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.roundRect(tipX, tipY, tipW, tipH, 9 * scale);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();

    // Pointer triangle
    ctx.fillStyle = 'rgba(43, 30, 16, 0.94)';
    ctx.beginPath();
    ctx.moveTo(ptrX - 6 * scale, tipY + tipH - 1 * scale);
    ctx.lineTo(ptrX + 6 * scale, tipY + tipH - 1 * scale);
    ctx.lineTo(ptrX, tipY + tipH + arrowH);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ffdf2b';
    ctx.lineWidth = 1.8 * scale;
    ctx.beginPath();
    ctx.moveTo(ptrX - 6 * scale, tipY + tipH);
    ctx.lineTo(ptrX, tipY + tipH + arrowH);
    ctx.lineTo(ptrX + 6 * scale, tipY + tipH);
    ctx.stroke();
    ctx.restore();

    const cx = tipX + tipW / 2;
    S.text(ctx, nameText, cx, tipY + 15 * scale, {
      size: nameSz,
      bold: true,
      color: '#ffffff',
      maxWidth: tipW - 14 * scale,
    });
    S.text(ctx, metaText, cx, tipY + 32 * scale, {
      size: metaSz,
      color: costColor,
      maxWidth: tipW - 14 * scale,
    });
  }

  function render() {
    rafId = 0;
    if (!isOpenFlag) return;
    rafId = requestAnimationFrame(render);
    if (!sp || !catalog) return;
    g.clearRect(0, 0, W, H);
    hits = [];
    itemRects = [];

    const S = window.RC_SWF;
    const st = window.RC_SIM?.sim?.state;
    const ownedSkins = new Set(st?.skinOwned || []);
    const scale = Math.min(1.05, Math.max(0.62, (W - 24) / 760));
    const pw = 760 * scale, ph = 258 * scale;
    const bx = (W - pw) / 2;
    const by = H - ph - 6;

    const px = (x) => bx + x * scale;
    const py = (y) => by + y * scale;
    const hit = (x, y, w, h, fn) => hits.push({ x: px(x), y: py(y), w: w * scale, h: h * scale, fn });

    // 4 top tabs drawn behind the panel top rim: NEW!, SHOP, Cash, Crate
    const tabXs = [60, 126, 190, 254];
    TABS.forEach((t, idx) => {
      const active = tab === t.key;
      const spr = sp.tabs[t.key][active ? 2 : 0] || sp.tabs[t.key][0];
      if (spr) S.drawFit(g, spr, px(tabXs[idx]), py(active ? 10 : 14), 56 * scale, 52 * scale);
      hit(tabXs[idx] - 28, -16, 56, 52, () => { tab = t.key; page = 0; hoverIdx = -1; selectedIdx = -1; });
    });

    // Green OK Checkmark sitting cleanly above top-right of dock
    if (sp.ok) S.drawFit(g, sp.ok, px(716), py(-4), 60 * scale, 64 * scale);
    hit(684, -36, 64, 68, () => close());

    // Panel background (clean light-grey rounded dock)
    g.save();
    g.fillStyle = '#f2f2f2';
    g.strokeStyle = '#6f6f6f';
    g.lineWidth = 2.5 * scale;
    g.beginPath();
    g.roundRect(px(0), py(32), 760 * scale, 226 * scale, 14 * scale);
    g.fill();
    g.stroke();
    g.restore();

    // 11 Category tabs cleanly aligned along the top rim
    const catXs = [92, 144, 198, 252, 306, 360, 414, 468, 522, 578, 634];
    CATS.forEach((c, idx) => {
      const active = cat === c.key;
      const arr = sp.cats[c.key] || [];
      const spr = arr[active ? 2 : 0] || arr[0];
      if (active) drawGoldRing(g, px(catXs[idx]), py(46), 22 * scale);
      if (spr) S.drawFit(g, spr, px(catXs[idx]), py(46), (active ? 46 : 42) * scale, (active ? 42 : 38) * scale);
      hit(catXs[idx] - 24, 22, 48, 46, () => { cat = c.key; page = 0; hoverIdx = -1; selectedIdx = -1; });
    });

    // Sell (left), Gift (top-right), Clear Room (bottom-right)
    if (sp.sell) S.drawFit(g, sp.sell, px(36), py(66), 48 * scale, 48 * scale);
    hit(12, 42, 48, 48, () => { (window.RC_SELL_PANEL || window.RC_SELL)?.toggle?.(); });
    if (sp.gift) S.drawFit(g, sp.gift, px(724), py(66), 48 * scale, 48 * scale);
    hit(700, 42, 48, 48, () => { window.RC_GIFT?.open?.(); });
    if (sp.clear) S.drawFit(g, sp.clear, px(724), py(218), 44 * scale, 44 * scale);
    hit(702, 196, 44, 44, () => {
      const sim = window.RC_SIM?.sim;
      if (!sim || !sim.state?.items?.length) return;
      window.RC_PLACE?.cancel?.('clear');
      const ids = sim.state.items.map((x) => x.id);
      for (const id of ids) sim.storeItem?.(id);
      window.RC_SIM?.save?.();
      document.dispatchEvent(new CustomEvent('rc-room-refresh'));
    });

    const items = currentItems();
    const pages = Math.max(1, Math.ceil(items.length / PAGE));
    page = Math.max(0, Math.min(page, pages - 1));

    g.save();
    g.globalAlpha = pages > 1 ? 1 : 0.35;
    if (sp.arrowL) S.drawFit(g, sp.arrowL, px(32), py(154), 38 * scale, 46 * scale);
    if (sp.arrowR) S.drawFit(g, sp.arrowR, px(728), py(154), 38 * scale, 46 * scale);
    g.restore();
    if (pages > 1) {
      hit(12, 130, 40, 50, () => { page = (page - 1 + pages) % pages; hoverIdx = -1; selectedIdx = -1; });
      hit(708, 130, 40, 50, () => { page = (page + 1) % pages; hoverIdx = -1; selectedIdx = -1; });
    }

    // 2x6 grid of ItemButtons
    const slice = items.slice(page * PAGE, (page + 1) * PAGE);
    const colXs = [130, 230, 330, 430, 530, 630];
    const rowYs = [122, 208];
    const activeIdx = (hoverIdx >= 0 && hoverIdx < slice.length)
      ? hoverIdx
      : ((selectedIdx >= 0 && selectedIdx < slice.length) ? selectedIdx : -1);

    for (let i = 0; i < slice.length; i++) {
      const it = slice[i];
      const col = i % 6;
      const row = Math.floor(i / 6);
      const cx = colXs[col];
      const cy = rowYs[row];
      const sr = skinRoleFor(it.cls);
      const isSkinOwned = sr && ownedSkins.has(sr + ':' + it.cls);

      if (sp.itemBtn) S.drawCenter(g, sp.itemBtn, px(cx), py(cy), scale * 0.90, scale * 0.90);
      if (i === activeIdx) {
        g.save();
        g.strokeStyle = '#ffdf2b';
        g.lineWidth = 2.5 * scale;
        g.beginPath();
        g.roundRect(px(cx - 44), py(cy - 39), 88 * scale, 78 * scale, 9 * scale);
        g.stroke();
        g.restore();
      }

      const itemSpr = S.sprite(it.cls, 0, 1.0);
      if (itemSpr) S.drawFit(g, itemSpr, px(cx), py(cy - 8), 60 * scale, 48 * scale);

      if (tab === 'own' && !sr) {
        S.text(g, `x${it.count || 1}`, px(cx), py(cy + 27), { size: Math.round(12 * scale), color: '#8ef576' });
      } else if (isSkinOwned) {
        S.text(g, 'Owned', px(cx), py(cy + 27), { size: Math.round(12 * scale), color: '#8ef576' });
      } else if (it.cashCost > 0) {
        if (sp.fishCash) S.drawFit(g, sp.fishCash, px(cx - 18), py(cy + 22), 18 * scale, 18 * scale);
        S.text(g, String(it.cashCost), px(cx + 8), py(cy + 27), { size: Math.round(12 * scale) });
      } else {
        S.text(g, it.cost === 0 ? 'Free' : String(it.cost), px(cx), py(cy + 27), { size: Math.round(12 * scale) });
      }

      const rx = px(cx - 46), ry = py(cy - 42), rw = 92 * scale, rh = 82 * scale;
      itemRects.push({ idx: i, x: rx, y: ry, w: rw, h: rh });
      hit(cx - 46, cy - 42, 92, 82, () => {
        if (lastPointerType === 'touch' && selectedIdx !== i) {
          selectedIdx = i;
          return;
        }
        selectedIdx = i;
        handleItemClick(it);
      });
    }

    if (activeIdx >= 0) {
      const col = activeIdx % 6;
      const row = Math.floor(activeIdx / 6);
      drawItemTooltip(g, S, slice[activeIdx], px(colXs[col]), py(rowYs[row] - 40), scale, bx, pw, ownedSkins);
    }
  }

  function isPointOnDock(clientX, clientY) {
    if (!isOpenFlag) return false;
    const r = cv.getBoundingClientRect();
    const mx = clientX - r.left, my = clientY - r.top;
    if (hits.some((h) => mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h)) return true;
    const scale = Math.min(1.05, Math.max(0.62, (W - 24) / 760));
    const pw = 760 * scale;
    const bx = (W - pw) / 2;
    return my >= H - 264 * scale && mx >= bx && mx <= bx + pw;
  }

  function syncPointerEvents(clientX, clientY) {
    if (!isOpenFlag) { cv.style.pointerEvents = 'none'; return; }
    cv.style.pointerEvents = isPointOnDock(clientX, clientY) ? 'auto' : 'none';
  }

  function updateHoverFromPoint(clientX, clientY) {
    const r = cv.getBoundingClientRect();
    const mx = clientX - r.left, my = clientY - r.top;
    let found = -1;
    for (let i = 0; i < itemRects.length; i++) {
      const ir = itemRects[i];
      if (mx >= ir.x && mx <= ir.x + ir.w && my >= ir.y && my <= ir.y + ir.h) {
        found = ir.idx;
        break;
      }
    }
    hoverIdx = found;
  }

  // Pass through pointer events outside dock (supports both mouse and touchscreen/tablet)
  window.addEventListener('pointermove', (e) => {
    if (!isOpenFlag) return;
    lastPointerType = e.pointerType || 'mouse';
    syncPointerEvents(e.clientX, e.clientY);
    if (lastPointerType !== 'touch') {
      updateHoverFromPoint(e.clientX, e.clientY);
    }
  }, true);

  window.addEventListener('pointerdown', (e) => {
    if (!isOpenFlag) return;
    lastPointerType = e.pointerType || 'mouse';
    syncPointerEvents(e.clientX, e.clientY);
    if (lastPointerType === 'touch' && !isPointOnDock(e.clientX, e.clientY)) {
      selectedIdx = -1;
    }
  }, true);

  cv.addEventListener('click', (e) => {
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) {
        e.stopPropagation();
        h.fn();
        return;
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpenFlag && !window.RC_PLACE?.state?.active) close();
  });

  const TAB_KEYS = new Set(TABS.map((t) => t.key));

  async function open(initialTab) {
    if (typeof initialTab === 'string' && initialTab) {
      const lower = initialTab.toLowerCase();
      if (TAB_KEYS.has(lower)) {
        tab = lower;
        page = 0;
      } else {
        const matchedCat = CATS.find((c) => c.key === initialTab || c.key.toLowerCase() === lower);
        if (matchedCat) {
          cat = matchedCat.key;
          page = 0;
        }
      }
    }
    hoverIdx = -1;
    selectedIdx = -1;
    window.RC_SWF?.closeOtherModals?.('RC_FURN');
    isOpenFlag = true;
    cv.style.display = 'block';
    cv.style.pointerEvents = 'none';
    await ensureAssets();
    if (isOpenFlag && !rafId) rafId = requestAnimationFrame(render);
  }

  function close() {
    isOpenFlag = false;
    hoverIdx = -1;
    selectedIdx = -1;
    window.RC_PLACE?.cancel?.('close');
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    cv.style.display = 'none';
    cv.style.pointerEvents = 'none';
  }

  window.RC_FURN = {
    open, close,
    toggle: () => isOpenFlag ? close() : open(),
    isOpen: () => isOpenFlag,
    isPointOnDock,
    state: () => ({ open: isOpenFlag, tab, cat, page }),
  };
})();
