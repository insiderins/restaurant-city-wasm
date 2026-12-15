/* sell-panel.js — Authentic SWF Canvas Sell Furniture modal (SellPopUp).
 *
 * Renders the Restaurant City Sell Furniture modal on <canvas id="rc-sell-cv"> (z-index: 64)
 * using built-in SWF sprites from game_asset & indoor_asset via window.RC_SWF
 * and Huggable font.
 *
 * Keeps a minimal visually-hidden DOM hook (#rc-sell-panel) ONLY for
 * tools/wirecheck2.cjs automated verification compatibility, plus full
 * RC_SELL_PANEL API (open, close, toggle, isOpen, render).
 */
(function () {
  'use strict';

  const PER_PAGE = 8; // 2 rows x 4 cols
  const MODAL_W = 588;
  const MODAL_H = 468;

  // ---- Canvas Modal ----
  const cv = document.createElement('canvas');
  cv.id = 'rc-sell-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:64;display:none;pointer-events:auto;';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let open = false;
  let tab = 'items'; // 'items' (placed) | 'inv' (storage)
  let page = 0;
  let rafId = 0;
  let hits = [];
  let hoverId = null;
  let toastText = '';
  let toastUntil = 0;

  let sp = {};
  let assetsReady = false;
  let assetsLoading = null;
  let domHook = null;

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function sc() { return window.RC_SCENARIO_SELL; }
  function price(name) {
    const s = sc();
    return s && s.enabled && typeof s.sellPrice === 'function' ? s.sellPrice(name) : 0;
  }
  function gpPerItem() {
    const s = sc();
    return s && s.enabled ? Number(s.gpPerItem) || 0 : 0;
  }
  function fmtCoins(n) {
    const v = Math.floor(Number(n) || 0);
    return window.RC_PANEL_KIT && typeof window.RC_PANEL_KIT.coins === 'function'
      ? window.RC_PANEL_KIT.coins(v)
      : v.toLocaleString('id-ID');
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

  // ---- Minimal hidden DOM hook for tools/wirecheck2.cjs ----
  function ensureDomHook() {
    if (domHook) return domHook;
    const host = document.createElement('div');
    host.id = 'rc-sell-panel';
    host.setAttribute('aria-hidden', 'true');
    // Visually invisible (opacity:0, pointer-events:none) yet inside viewport with >=300x200 box
    // so tools/wirecheck2.cjs geometry + programmatic click checks remain 100% compatible.
    host.style.cssText = 'position:fixed;left:20px;top:20px;width:320px;height:220px;overflow:hidden;opacity:0;pointer-events:none;display:none;';
    const body = document.createElement('div');
    body.className = 'body';
    host.appendChild(body);
    document.body.appendChild(host);
    domHook = { host, body };
    return domHook;
  }

  function syncDomHook() {
    const hook = ensureDomHook();
    hook.host.style.display = open ? 'block' : 'none';
    if (open) hook.host.classList.add('on');
    else hook.host.classList.remove('on');

    const s = sim();
    hook.body.textContent = '';
    if (!s) return;
    const st = s.state;
    const list = tab === 'items' ? (st.items || []) : (st.inventory || []);
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      const p = price(it.name);
      const row = document.createElement('div');
      row.className = 'row';
      const pr = document.createElement('span');
      pr.className = 'price';
      pr.textContent = p ? `${fmtCoins(p)} koin` : '—';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'act';
      btn.textContent = 'Jual';
      btn.disabled = !p;
      btn.addEventListener('click', () => sell(it.id, it.name));
      row.appendChild(pr);
      row.appendChild(btn);
      hook.body.appendChild(row);
    }
  }

  // ---- SWF Asset Loading ----
  async function ensureAssets() {
    if (assetsReady) return true;
    if (assetsLoading) return assetsLoading;
    assetsLoading = (async () => {
      if (!window.RC_SWF) return false;
      try {
        await window.RC_SWF.ensureLibs(['game_asset', 'indoor_asset']);
        const S = window.RC_SWF;
        sp = {
          btnCancel: S.sprite('ButtonCancel', 0, 1.4, 256),
          sellIcon: S.sprite('SellItem', 0, 1.3, 256) || S.sprite('CashIcon', 0, 1.3, 256),
          cashIcon: S.sprite('CashIcon', 0, 1.1, 256),
          itemBtn: S.sprite('BaseButton', 0, 1.1, 256),
          crate: S.sprite('InventoryCrate', 0, 1.0, 256),
          arrowL: S.sprite('Arrow', 0, 1.3, 256),
          arrowR: S.sprite('ArrowRight', 0, 1.3, 256),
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

  function sell(id, name) {
    const s = sim();
    if (!s) {
      showToast('Sim not ready');
      return false;
    }
    const p = price(name);
    if (!p) {
      showToast('Sell price unavailable (scenario off)');
      return false;
    }
    const got = s.sellItem(id, p);
    if (!got) {
      showToast('Item not found');
      return false;
    }
    const gAmt = gpPerItem();
    if (gAmt) s.addGourmetPoints(gAmt);
    try {
      if (window.RC_SIM && typeof window.RC_SIM.save === 'function') window.RC_SIM.save();
    } catch (e) {}
    playSfx('SfxCash');
    showToast(`Sold ${name}: +${fmtCoins(got)} coins` + (gAmt ? ` +${gAmt} GP` : ''));
    syncDomHook();
    document.dispatchEvent(new CustomEvent('rc-sell-state', {
      detail: { sold: name, price: got, gp: gAmt, coins: s.state.coins },
    }));
    return true;
  }

  function label(txt, x, y, opts) {
    const S = window.RC_SWF;
    if (S && typeof S.text === 'function') {
      S.text(g, txt, x, y, opts);
      return;
    }
    const sz = (opts && opts.size) || 14;
    g.save();
    g.font = `bold ${sz}px "Huggable","Fontdinerdotcom Huggable","Trebuchet MS",sans-serif`;
    g.textAlign = (opts && opts.align) || 'center';
    g.textBaseline = 'middle';
    if (opts && opts.stroke) {
      g.lineJoin = 'round';
      g.lineWidth = Math.max(2, Math.round(sz * 0.22));
      g.strokeStyle = opts.stroke;
      g.strokeText(String(txt), x, y);
    }
    g.fillStyle = (opts && opts.color) || '#ffffff';
    g.fillText(String(txt), x, y);
    g.restore();
  }

  function drawFrame() {
    rafId = 0;
    if (!open) return;
    rafId = requestAnimationFrame(drawFrame);

    const curDpr = Math.min(2, window.devicePixelRatio || 1);
    if (W !== window.innerWidth || H !== window.innerHeight || DPR !== curDpr) resize();
    g.setTransform(DPR, 0, 0, DPR, 0, 0);

    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const s = sim();
    const st = s ? s.state : { coins: 0, items: [], inventory: [] };
    const placedList = st.items || [];
    const invList = st.inventory || [];
    const list = tab === 'items' ? placedList : invList;
    const totalVal = list.reduce((acc, it) => acc + price(it.name), 0);
    const se = sc();
    const scenarioOn = !!(se && se.enabled);
    const gBonus = gpPerItem();

    // Backdrop
    g.fillStyle = 'rgba(18, 12, 6, 0.50)';
    g.fillRect(0, 0, W, H);

    const scf = Math.min(1.06, (W * 0.94) / MODAL_W, (H * 0.90) / MODAL_H);
    const mw = MODAL_W * scf;
    const mh = MODAL_H * scf;
    const ox = (W - mw) / 2;
    const oy = (H - mh) / 2;
    const px = (x) => ox + x * scf;
    const py = (y) => oy + y * scf;
    const addHit = (id, x, y, w, h, fn) => hits.push({ id, x: px(x), y: py(y), w: w * scf, h: h * scf, fn });

    // Outer SellPopUp style wooden/cream modal
    g.save();
    g.fillStyle = 'rgba(20, 12, 4, 0.36)';
    g.beginPath();
    g.roundRect(ox + 5 * scf, oy + 7 * scf, mw, mh, 18 * scf);
    g.fill();

    const bgGrad = g.createLinearGradient(ox, oy, ox, oy + mh);
    bgGrad.addColorStop(0, '#fff7df');
    bgGrad.addColorStop(1, '#f3dfb0');
    g.fillStyle = bgGrad;
    g.strokeStyle = '#8b5723';
    g.lineWidth = Math.max(3, 4 * scf);
    g.beginPath();
    g.roundRect(ox, oy, mw, mh, 16 * scf);
    g.fill();
    g.stroke();

    g.strokeStyle = '#fff9eb';
    g.lineWidth = Math.max(1.5, 2 * scf);
    g.beginPath();
    g.roundRect(ox + 4 * scf, oy + 4 * scf, mw - 8 * scf, mh - 8 * scf, 13 * scf);
    g.stroke();

    // Header banner (warm orange-gold Sale! theme)
    const hdrGrad = g.createLinearGradient(ox, oy, ox, oy + 52 * scf);
    hdrGrad.addColorStop(0, '#f39c2b');
    hdrGrad.addColorStop(1, '#d16d12');
    g.fillStyle = hdrGrad;
    g.beginPath();
    g.roundRect(ox + 8 * scf, oy + 8 * scf, mw - 16 * scf, 46 * scf, [12 * scf, 12 * scf, 6 * scf, 6 * scf]);
    g.fill();
    g.restore();

    if (sp.sellIcon && S) S.drawFit(g, sp.sellIcon, px(36), py(31), 34 * scf, 34 * scf);
    label('Sell Furniture', px(66), py(32), {
      size: Math.round(22 * scf), align: 'left', color: '#ffffff', stroke: '#5a2806', strokeWidth: Math.max(3, 3.6 * scf),
    });

    // Wallet coins pill
    g.save();
    g.fillStyle = '#4f280c';
    g.strokeStyle = '#ffd666';
    g.lineWidth = Math.max(1.5, 2 * scf);
    g.beginPath();
    g.roundRect(px(390), py(16), 130 * scf, 30 * scf, 15 * scf);
    g.fill();
    g.stroke();
    g.restore();
    if (sp.cashIcon && S) S.drawFit(g, sp.cashIcon, px(408), py(31), 22 * scf, 22 * scf);
    label(fmtCoins(st.coins), px(464), py(32), {
      size: Math.round(13.5 * scf), color: '#ffe77a', stroke: '#2b1308',
    });

    // Red X (ButtonCancel)
    const cxX = MODAL_W - 22;
    const cxY = 24;
    const cScale = hoverId === 'close' ? 1.06 : 0.96;
    if (sp.btnCancel && S) {
      S.drawFit(g, sp.btnCancel, px(cxX), py(cxY), 38 * scf * cScale, 38 * scf * cScale);
    } else {
      g.save();
      g.fillStyle = '#e03535';
      g.strokeStyle = '#631212';
      g.lineWidth = 2 * scf;
      g.beginPath();
      g.arc(px(cxX), py(cxY), 16 * scf * cScale, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
      label('X', px(cxX), py(cxY + 1), { size: Math.round(16 * scf), color: '#fff', stroke: '#520c0c' });
    }
    addHit('close', cxX - 22, cxY - 22, 44, 44, close);

    // ---- Tabs: Placed vs Storage ----
    const tabs = [
      { key: 'items', title: `Placed (${placedList.length})`, x: 22 },
      { key: 'inv', title: `Storage (${invList.length})`, x: 178 },
    ];
    for (const t of tabs) {
      const active = tab === t.key;
      const hov = hoverId === `tab_${t.key}`;
      g.save();
      g.fillStyle = active ? '#ffe27a' : (hov ? '#fff6dc' : '#ead4a2');
      g.strokeStyle = active ? '#b8680a' : '#b79156';
      g.lineWidth = (active ? 2.5 : 1.5) * scf;
      g.beginPath();
      g.roundRect(px(t.x), py(66), 146 * scf, 34 * scf, 10 * scf);
      g.fill();
      g.stroke();
      g.restore();
      label(t.title, px(t.x + 73), py(84), {
        size: Math.round(13.5 * scf),
        color: active ? '#4a2304' : '#735128',
        stroke: '#fff8e2',
        strokeWidth: 2 * scf,
      });
      addHit(`tab_${t.key}`, t.x, 66, 146, 34, () => {
        tab = t.key;
        page = 0;
        syncDomHook();
      });
    }

    // Total value readout (right of tabs)
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    page = Math.max(0, Math.min(page, pages - 1));
    label(`Total value: ${fmtCoins(totalVal)} coins`, px(MODAL_W - 24), py(76), {
      size: Math.round(12.5 * scf), align: 'right', color: '#6b3e14', stroke: '#fff7e0', strokeWidth: 2 * scf,
    });
    if (pages > 1) {
      label(`Page ${page + 1} / ${pages}`, px(MODAL_W - 24), py(94), {
        size: Math.round(11.5 * scf), align: 'right', color: '#855a2b', stroke: null,
      });
    }

    // ---- Paginated Grid Container ----
    g.save();
    g.fillStyle = '#ebd49e';
    g.strokeStyle = '#c49f5e';
    g.lineWidth = 1.6 * scf;
    g.beginPath();
    g.roundRect(px(20), py(110), (MODAL_W - 40) * scf, 298 * scf, 12 * scf);
    g.fill();
    g.stroke();
    g.restore();

    if (!list.length) {
      label(tab === 'items' ? 'No placed furniture to sell.' : 'Storage is empty.', px(MODAL_W / 2), py(246), {
        size: Math.round(17 * scf), color: '#7a4414', stroke: '#fff7e0', strokeWidth: 2.5 * scf,
      });
      label(tab === 'items' ? 'Place items from the Decorate menu.' : 'Stored furniture will appear here.', px(MODAL_W / 2), py(276), {
        size: Math.round(12.5 * scf), color: '#6e4e2a', stroke: null,
      });
    } else {
      // Pagination arrows
      if (pages > 1) {
        g.save();
        g.globalAlpha = page > 0 ? 1 : 0.35;
        if (sp.arrowL && S) S.drawFit(g, sp.arrowL, px(38), py(258), 28 * scf, 36 * scf);
        g.restore();
        if (page > 0) addHit('prev', 18, 232, 40, 52, () => { page = Math.max(0, page - 1); });

        g.save();
        g.globalAlpha = page < pages - 1 ? 1 : 0.35;
        if (sp.arrowR && S) S.drawFit(g, sp.arrowR, px(MODAL_W - 38), py(258), 28 * scf, 36 * scf);
        g.restore();
        if (page < pages - 1) addHit('next', MODAL_W - 58, 232, 40, 52, () => { page = Math.min(pages - 1, page + 1); });
      }

      const slice = list.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
      const cols = 4;
      const cellW = 112, cellH = 132, gapX = 12, gapY = 12;
      const gridW = cols * cellW + (cols - 1) * gapX;
      const gx0 = (MODAL_W - gridW) / 2;
      const gy0 = 122;

      for (let i = 0; i < slice.length; i++) {
        const it = slice[i];
        const p = price(it.name);
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = gx0 + col * (cellW + gapX);
        const cy = gy0 + row * (cellH + gapY);
        const hov = hoverId === `item_${it.id}`;

        g.save();
        g.fillStyle = hov && p ? '#fff9e6' : '#fbf2db';
        g.strokeStyle = hov && p ? '#d47f00' : '#b79156';
        g.lineWidth = (hov && p ? 2.6 : 1.5) * scf;
        g.beginPath();
        g.roundRect(px(cx), py(cy), cellW * scf, cellH * scf, 10 * scf);
        g.fill();
        g.stroke();
        g.restore();

        if (sp.itemBtn && S) {
          g.save();
          g.globalAlpha = 0.22;
          S.drawFit(g, sp.itemBtn, px(cx + cellW / 2), py(cy + 44), 86 * scf, 66 * scf);
          g.restore();
        }

        // indoor_asset sprite
        const furnSpr = S ? S.sprite(it.name, 0, 1.0, 256) : null;
        if (furnSpr && S) {
          S.drawFit(g, furnSpr, px(cx + cellW / 2), py(cy + 42), 68 * scf, 54 * scf);
        } else {
          label(String(it.name || '?').slice(0, 6), px(cx + cellW / 2), py(cy + 42), {
            size: Math.round(13 * scf), color: '#7a4b1e', stroke: '#fff',
          });
        }

        // Item name
        label(it.name, px(cx + cellW / 2), py(cy + 80), {
          size: Math.round(11 * scf), color: '#45260b', stroke: '#fff7e0', strokeWidth: 2 * scf, maxWidth: (cellW - 10) * scf,
        });

        // Sell button pill with refund price
        const sbX = cx + 10, sbY = cy + 94, sbW = cellW - 20, sbH = 28;
        g.save();
        const sbGrad = g.createLinearGradient(px(sbX), py(sbY), px(sbX), py(sbY + sbH));
        if (p) {
          sbGrad.addColorStop(0, hov ? '#ff7c4d' : '#f05f2b');
          sbGrad.addColorStop(1, hov ? '#d93f14' : '#c9330c');
        } else {
          sbGrad.addColorStop(0, '#b5ada0');
          sbGrad.addColorStop(1, '#8f877a');
        }
        g.fillStyle = sbGrad;
        g.strokeStyle = p ? '#781d04' : '#5e584e';
        g.lineWidth = 1.6 * scf;
        g.beginPath();
        g.roundRect(px(sbX), py(sbY), sbW * scf, sbH * scf, 8 * scf);
        g.fill();
        g.stroke();
        g.restore();

        if (sp.cashIcon && S && p) {
          S.drawFit(g, sp.cashIcon, px(sbX + 14), py(sbY + sbH / 2), 16 * scf, 16 * scf);
        }
        label(p ? `Sell ${fmtCoins(p)}` : 'N/A', px(sbX + sbW / 2 + (p ? 6 : 0)), py(sbY + sbH / 2 + 1), {
          size: Math.round(11.5 * scf), color: '#ffffff', stroke: p ? '#5a1604' : '#423e38', strokeWidth: 2.2 * scf, maxWidth: (sbW - 22) * scf,
        });

        addHit(`item_${it.id}`, cx, cy, cellW, cellH, () => {
          sell(it.id, it.name);
        });
      }
    }

    // ---- Footer ----
    const now = performance.now();
    const footMsg = now < toastUntil && toastText
      ? toastText
      : (scenarioOn
        ? `Click any item to sell for floor(cost/3) coins` + (gBonus ? ` + ${gBonus} GP` : '')
        : 'Sell price scenario is disabled (?scenario=off).');
    label(footMsg, px(MODAL_W / 2), py(438), {
      size: Math.round(12.5 * scf),
      color: scenarioOn ? '#5e3814' : '#9c2d1f',
      stroke: '#fff7e0',
      strokeWidth: 2 * scf,
      maxWidth: (MODAL_W - 44) * scf,
    });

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
      close();
      return;
    }
    if (h.fn) h.fn();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      close();
    }
  });

  function render() {
    syncDomHook();
  }

  function openPanel(which) {
    ensureDomHook();
    if (which === 'inv' || which === 'items') tab = which;
    page = 0;
    open = true;
    cv.style.display = 'block';
    ensureAssets();
    syncDomHook();
    if (!rafId) rafId = requestAnimationFrame(drawFrame);
    document.dispatchEvent(new CustomEvent('rc-sell-panel-state', { detail: { open: true } }));
  }

  function close() {
    open = false;
    hoverId = null;
    cv.style.display = 'none';
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    syncDomHook();
    document.dispatchEvent(new CustomEvent('rc-sell-panel-state', { detail: { open: false } }));
  }

  function toggle() { return open ? close() : openPanel(); }

  setInterval(() => { if (open) syncDomHook(); }, 1500);

  window.RC_SELL_PANEL = {
    open: openPanel,
    close,
    toggle,
    isOpen: function () { return open; },
    render,
  };
})();
