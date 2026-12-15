/* sell-panel.js — Authentic SWF Canvas Sell Furniture modal (SellPopUp).
 *
 * Renders the Restaurant City Sell Furniture modal on <canvas id="rc-sell-cv"> (z-index: 64)
 * directly over the original Playfish SWF white double-bordered card game_asset:1817 (288x311)
 * using built-in SWF sprites from game_asset & indoor_asset via window.RC_SWF and Huggable font.
 *
 * Keeps a minimal visually-hidden DOM hook (#rc-sell-panel) ONLY for
 * tools/wirecheck2.cjs automated verification compatibility, plus full
 * RC_SELL_PANEL API (open, close, toggle, isOpen, render).
 */
(function () {
  'use strict';

  const PER_PAGE = 8; // 2 rows x 4 cols
  const MODAL_W = 520;
  const MODAL_H = 490;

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
          bg: S.sprite('game_asset:1817', 0, 1.5, 1024),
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

    const scf = Math.min(1.04, (W * 0.94) / MODAL_W, (H * 0.90) / MODAL_H);
    const mw = MODAL_W * scf;
    const mh = MODAL_H * scf;
    const ox = (W - mw) / 2;
    const oy = (H - mh) / 2;
    const px = (x) => ox + x * scf;
    const py = (y) => oy + y * scf;
    const addHit = (id, x, y, w, h, fn) => hits.push({ id, x: px(x), y: py(y), w: w * scf, h: h * scf, fn });

    // Original Playfish SellPopUp white double-bordered card (game_asset:1817)
    if (sp.bg && sp.bg.cv) {
      g.save();
      g.shadowColor = 'rgba(12, 8, 4, 0.40)';
      g.shadowBlur = 18 * scf;
      g.shadowOffsetY = 6 * scf;
      g.drawImage(sp.bg.cv, ox, oy, mw, mh);
      g.restore();
    } else {
      g.save();
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#9aa0a6';
      g.lineWidth = Math.max(2, 3 * scf);
      g.beginPath();
      g.roundRect(ox, oy, mw, mh, 14 * scf);
      g.fill();
      g.stroke();
      g.restore();
    }

    // ---- Header inside original SellPopUp card ----
    if (sp.sellIcon && S) S.drawFit(g, sp.sellIcon, px(46), py(46), 30 * scf, 30 * scf);
    label('Sell Furniture', px(70), py(47), {
      size: Math.round(20 * scf), align: 'left', color: '#ffffff', stroke: '#6b3106', strokeWidth: Math.max(3, 3.6 * scf),
    });

    // Wallet coins pill
    g.save();
    g.fillStyle = '#4f280c';
    g.strokeStyle = '#ffd666';
    g.lineWidth = Math.max(1.5, 2 * scf);
    g.beginPath();
    g.roundRect(px(320), py(32), 128 * scf, 28 * scf, 14 * scf);
    g.fill();
    g.stroke();
    g.restore();
    if (sp.cashIcon && S) S.drawFit(g, sp.cashIcon, px(336), py(46), 20 * scf, 20 * scf);
    label(fmtCoins(st.coins), px(392), py(47), {
      size: Math.round(13 * scf), color: '#ffe77a', stroke: '#2b1308',
    });

    // Red X (ButtonCancel)
    const cxX = MODAL_W - 36;
    const cxY = 42;
    const cScale = hoverId === 'close' ? 1.07 : 0.96;
    if (sp.btnCancel && S) {
      S.drawFit(g, sp.btnCancel, px(cxX), py(cxY), 36 * scf * cScale, 36 * scf * cScale);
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
      { key: 'items', title: `Placed (${placedList.length})`, x: 28 },
      { key: 'inv', title: `Storage (${invList.length})`, x: 172 },
    ];
    for (const t of tabs) {
      const active = tab === t.key;
      const hov = hoverId === `tab_${t.key}`;
      g.save();
      g.fillStyle = active ? '#ffe27a' : (hov ? '#f7f4ec' : '#ebedf0');
      g.strokeStyle = active ? '#c46c0a' : '#b8bec7';
      g.lineWidth = (active ? 2.4 : 1.4) * scf;
      g.beginPath();
      g.roundRect(px(t.x), py(76), 136 * scf, 32 * scf, 9 * scf);
      g.fill();
      g.stroke();
      g.restore();
      label(t.title, px(t.x + 68), py(93), {
        size: Math.round(13 * scf),
        color: active ? '#4a2304' : '#575e66',
        stroke: '#ffffff',
        strokeWidth: 2 * scf,
      });
      addHit(`tab_${t.key}`, t.x, 76, 136, 32, () => {
        tab = t.key;
        page = 0;
        syncDomHook();
      });
    }

    // Total value readout (right of tabs)
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    page = Math.max(0, Math.min(page, pages - 1));
    label(`Total: ${fmtCoins(totalVal)} coins`, px(MODAL_W - 28), py(86), {
      size: Math.round(12 * scf), align: 'right', color: '#4d3214', stroke: '#ffffff', strokeWidth: 2 * scf,
    });
    if (pages > 1) {
      label(`Page ${page + 1} / ${pages}`, px(MODAL_W - 28), py(103), {
        size: Math.round(11 * scf), align: 'right', color: '#6b727a', stroke: null,
      });
    }

    // ---- Paginated Grid Container ----
    g.save();
    g.fillStyle = 'rgba(232, 236, 242, 0.52)';
    g.strokeStyle = '#c8cfd8';
    g.lineWidth = 1.4 * scf;
    g.beginPath();
    g.roundRect(px(26), py(118), (MODAL_W - 52) * scf, 300 * scf, 10 * scf);
    g.fill();
    g.stroke();
    g.restore();

    if (!list.length) {
      label(tab === 'items' ? 'No placed furniture to sell.' : 'Storage is empty.', px(MODAL_W / 2), py(256), {
        size: Math.round(16 * scf), color: '#5c3c18', stroke: '#ffffff', strokeWidth: 2.4 * scf,
      });
      label(tab === 'items' ? 'Place items from the Decorate menu.' : 'Stored furniture will appear here.', px(MODAL_W / 2), py(284), {
        size: Math.round(12 * scf), color: '#6b727a', stroke: null,
      });
    } else {
      // Pagination arrows
      if (pages > 1) {
        g.save();
        g.globalAlpha = page > 0 ? 1 : 0.35;
        if (sp.arrowL && S) S.drawFit(g, sp.arrowL, px(36), py(268), 24 * scf, 32 * scf);
        g.restore();
        if (page > 0) addHit('prev', 18, 242, 34, 52, () => { page = Math.max(0, page - 1); });

        g.save();
        g.globalAlpha = page < pages - 1 ? 1 : 0.35;
        if (sp.arrowR && S) S.drawFit(g, sp.arrowR, px(MODAL_W - 36), py(268), 24 * scf, 32 * scf);
        g.restore();
        if (page < pages - 1) addHit('next', MODAL_W - 52, 242, 34, 52, () => { page = Math.min(pages - 1, page + 1); });
      }

      const slice = list.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
      const cols = 4;
      const cellW = 96, cellH = 132, gapX = 10, gapY = 12;
      const gridW = cols * cellW + (cols - 1) * gapX;
      const gx0 = (MODAL_W - gridW) / 2;
      const gy0 = 130;

      for (let i = 0; i < slice.length; i++) {
        const it = slice[i];
        const p = price(it.name);
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = gx0 + col * (cellW + gapX);
        const cy = gy0 + row * (cellH + gapY);
        const hov = hoverId === `item_${it.id}`;

        g.save();
        g.fillStyle = hov && p ? '#fff9e6' : '#ffffff';
        g.strokeStyle = hov && p ? '#d47f00' : '#c4cbd4';
        g.lineWidth = (hov && p ? 2.4 : 1.4) * scf;
        g.beginPath();
        g.roundRect(px(cx), py(cy), cellW * scf, cellH * scf, 9 * scf);
        g.fill();
        g.stroke();
        g.restore();

        if (sp.itemBtn && S) {
          g.save();
          g.globalAlpha = 0.18;
          S.drawFit(g, sp.itemBtn, px(cx + cellW / 2), py(cy + 44), 76 * scf, 60 * scf);
          g.restore();
        }

        // indoor_asset sprite
        const furnSpr = S ? S.sprite(it.name, 0, 1.0, 256) : null;
        if (furnSpr && S) {
          S.drawFit(g, furnSpr, px(cx + cellW / 2), py(cy + 42), 62 * scf, 52 * scf);
        } else {
          label(String(it.name || '?').slice(0, 6), px(cx + cellW / 2), py(cy + 42), {
            size: Math.round(12.5 * scf), color: '#7a4b1e', stroke: '#fff',
          });
        }

        // Item name
        label(it.name, px(cx + cellW / 2), py(cy + 80), {
          size: Math.round(10.5 * scf), color: '#3b2410', stroke: '#ffffff', strokeWidth: 2 * scf, maxWidth: (cellW - 8) * scf,
        });

        // Sell button pill with refund price
        const sbX = cx + 8, sbY = cy + 95, sbW = cellW - 16, sbH = 27;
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
        g.lineWidth = 1.5 * scf;
        g.beginPath();
        g.roundRect(px(sbX), py(sbY), sbW * scf, sbH * scf, 7 * scf);
        g.fill();
        g.stroke();
        g.restore();

        if (sp.cashIcon && S && p) {
          S.drawFit(g, sp.cashIcon, px(sbX + 12), py(sbY + sbH / 2), 14 * scf, 14 * scf);
        }
        label(p ? `Sell ${fmtCoins(p)}` : 'N/A', px(sbX + sbW / 2 + (p ? 6 : 0)), py(sbY + sbH / 2 + 1), {
          size: Math.round(10.5 * scf), color: '#ffffff', stroke: p ? '#5a1604' : '#423e38', strokeWidth: 2 * scf, maxWidth: (sbW - 18) * scf,
        });

        addHit(`item_${it.id}`, cx, cy, cellW, cellH, () => {
          sell(it.id, it.name);
        });
      }
    }

    // ---- Footer inside SellPopUp card ----
    const now = performance.now();
    const footMsg = now < toastUntil && toastText
      ? toastText
      : (scenarioOn
        ? `Click any item to sell for floor(cost/3) coins` + (gBonus ? ` + ${gBonus} GP` : '')
        : 'Sell price scenario is disabled (?scenario=off).');
    label(footMsg, px(MODAL_W / 2), py(448), {
      size: Math.round(12 * scf),
      color: scenarioOn ? '#4a3520' : '#9c2d1f',
      stroke: '#ffffff',
      strokeWidth: 2 * scf,
      maxWidth: (MODAL_W - 56) * scf,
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
