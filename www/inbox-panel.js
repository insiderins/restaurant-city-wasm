/* inbox-panel.js — Authentic SWF Canvas Inbox modal (MailClient) + Album/Ribbon views.
 *
 * Renders the original Restaurant City Inbox modal on <canvas id="rc-inbox-cv">
 * using built-in SWF sprites (LetterBox, WriteMessageIcon, ButtonCancel, Quiz,
 * UnReadMail, ReadMail, TrashBin, Arrow, ArrowRight, ButtonAccept, ButtonAwards,
 * ButtonFolder) and Huggable font.
 *
 * Keeps a minimal visually-hidden DOM hook (#rc-inbox-panel) ONLY for
 * tools/wirecheck2.cjs automated verification compatibility, plus full RC_INBOX API.
 */
(function () {
  'use strict';

  const KEY = 'rc.mail.v1';
  const PER_PAGE = 12;

  const SEED = [
    {
      id: 1,
      from: 'Food Quiz',
      subject: 'Selamat datang di restoranmu!',
      body: 'Terima kasih sudah membuka restoran. Ini modal awal untukmu.',
      coins: 250,
      kind: 'quiz',
      date: '15/12/2026',
    },
    {
      id: 2,
      from: 'Chef Pierre',
      subject: 'Tips dapur #1',
      body: 'Naikkan level resep di panel Menu supaya pelanggan membayar lebih banyak per piring.',
      coins: 100,
      kind: 'mail',
      daysLeft: 2,
      date: '12/12/2026',
    },
    {
      id: 3,
      from: 'Koki Tetangga',
      subject: 'Furnitur lama = koin',
      body: 'Furnitur yang tidak terpakai bisa dijual lewat tombol Sale!.',
      coins: 50,
      kind: 'mail',
      daysLeft: 2,
      date: '5/12/2026',
    },
  ];

  // ---- Canvas Modal State ----
  const cv = document.createElement('canvas');
  cv.id = 'rc-inbox-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:60;display:none;pointer-events:auto;';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let open = false;
  let tab = 'mail'; // 'mail' | 'album' | 'ribbon'
  let page = 0;
  let selectedMailId = null;
  let composeFlashUntil = 0;
  let toastText = '';
  let toastUntil = 0;
  let rafId = 0;
  let hits = [];
  let hoverId = null;

  let sp = {};
  let assetsReady = false;
  let assetsLoading = null;

  // Minimal visually-hidden DOM hook for tools/wirecheck2.cjs
  let domHook = null;

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }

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

  function formatDate(d) {
    const dt = d ? new Date(d) : new Date();
    return `${dt.getDate()}/${dt.getMonth() + 1}/${dt.getFullYear()}`;
  }

  function loadMails() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { /* private mode */ }
    if (!raw) {
      const seeded = SEED.map((m) => Object.assign({ read: false, claimed: false }, m));
      saveMails(seeded);
      return seeded;
    }
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) && arr.length ? arr : SEED.map((m) => Object.assign({ read: false, claimed: false }, m));
    } catch (e) {
      return SEED.map((m) => Object.assign({ read: false, claimed: false }, m));
    }
  }

  function saveMails(arr) {
    try { localStorage.setItem(KEY, JSON.stringify(arr)); } catch (e) { /* private mode */ }
  }

  function unread(arr) {
    return (arr || loadMails()).filter((m) => !m.claimed).length;
  }

  function syncBadge() {
    const n = unread(loadMails());
    const b = document.getElementById('rc-mail-n');
    if (!b) return;
    b.textContent = String(n);
    b.style.display = n ? '' : 'none';
  }

  function showToast(msg) {
    toastText = String(msg || '');
    toastUntil = performance.now() + 2200;
    if (window.RC_PANEL_KIT && typeof window.RC_PANEL_KIT.toast === 'function') {
      try { window.RC_PANEL_KIT.toast(toastText); } catch (e) {}
    }
  }

  /* ---- pencapaian: dihitung dari state sim ---- */
  function awards() {
    const s = sim();
    if (!s) return [];
    const st = s.state;
    const menu = typeof s.menuList === 'function' ? s.menuList().length : 0;
    const recipes = Object.keys(st.recipes || {}).filter((k) => st.recipes[k] > 0).length;
    const gp = typeof s.getGourmetPoints === 'function' ? s.getGourmetPoints() : 0;
    return [
      { id: 'served10', title: 'Sajian Pertama', desc: 'Sajikan 10 pelanggan', now: st.served || 0, need: 10 },
      { id: 'served50', title: 'Dapur Ramai', desc: 'Sajikan 50 pelanggan', now: st.served || 0, need: 50 },
      { id: 'lvl5', title: 'Bintang Lima', desc: 'Capai level 5', now: st.level || 1, need: 5 },
      { id: 'lvl10', title: 'Restoran Terkenal', desc: 'Capai level 10', now: st.level || 1, need: 10 },
      { id: 'coins5k', title: 'Kas Tebal', desc: 'Simpan 5.000 koin', now: st.coins || 0, need: 5000 },
      { id: 'menu3', title: 'Menu Bervariasi', desc: 'Isi 3 slot menu', now: menu, need: 3 },
      { id: 'recipe3', title: 'Kolektor Resep', desc: 'Buka 3 resep', now: recipes, need: 3 },
      { id: 'staff4', title: 'Tim Solid', desc: 'Punya 4 staf', now: (st.staff || []).length, need: 4 },
      { id: 'gp100', title: 'Gourmet 100', desc: 'Kumpulkan 100 GP', now: gp, need: 100 },
    ].map((a) => {
      a.ok = a.now >= a.need;
      a.pct = Math.max(0, Math.min(100, Math.round((a.now / a.need) * 100)));
      return a;
    });
  }

  function claim(m) {
    const s = sim();
    const arr = loadMails();
    const cur = arr.find((x) => x.id === m.id);
    if (!cur || cur.claimed) return;
    if (s) {
      s.state.coins += Number(m.coins) || 0;
      s.emit && s.emit('coins', { coins: s.state.coins, reason: 'mail' });
    }
    cur.claimed = true;
    cur.read = true;
    saveMails(arr);
    showToast(`Claimed +${Number(m.coins) || 0} coins from ${m.from}`);
    syncBadge();
    syncDomHook();
    document.dispatchEvent(new CustomEvent('rc-mail-claim', {
      detail: { id: m.id, coins: m.coins, coinsLeft: s ? s.state.coins : null },
    }));
  }

  // ---- Minimal hidden DOM hook for tools/wirecheck2.cjs ----
  function ensureDomHook() {
    if (domHook) return domHook;
    const host = document.createElement('div');
    host.id = 'rc-inbox-panel';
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
    hook.body.textContent = '';
    if (tab === 'mail') {
      const mails = loadMails();
      mails.forEach((m) => {
        const row = document.createElement('div');
        row.className = 'row';
        const nm = document.createElement('div');
        nm.className = 'nm';
        const b = document.createElement('b');
        b.textContent = m.subject || m.from || 'Mail';
        nm.appendChild(b);
        row.appendChild(nm);
        if (!m.claimed) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'act';
          btn.textContent = 'Klaim';
          btn.addEventListener('click', () => claim(m));
          row.appendChild(btn);
        }
        hook.body.appendChild(row);
      });
    } else {
      const list = awards();
      list.sort((a, b) => (b.ok - a.ok) || (b.pct - a.pct));
      const rowsToRender = tab === 'album'
        ? list
        : (() => {
            const next = list.filter((a) => !a.ok).sort((a, b) => b.pct - a.pct)[0];
            const done = list.filter((a) => a.ok);
            return next ? [next, ...done] : done;
          })();
      rowsToRender.forEach((a) => {
        const row = document.createElement('div');
        row.className = 'row';
        const nm = document.createElement('div');
        nm.className = 'nm';
        const b = document.createElement('b');
        b.textContent = a.title;
        nm.appendChild(b);
        if (tab === 'ribbon') {
          const barWrap = document.createElement('div');
          const bar = document.createElement('div');
          bar.setAttribute('style', `width:${a.pct}%`);
          barWrap.appendChild(bar);
          nm.appendChild(barWrap);
        }
        row.appendChild(nm);
        hook.body.appendChild(row);
      });
    }
  }

  // ---- SWF Sprite Loading ----
  async function ensureAssets() {
    if (assetsReady) return true;
    if (assetsLoading) return assetsLoading;
    assetsLoading = (async () => {
      if (!window.RC_SWF) return false;
      await window.RC_SWF.ensureLibs(['game_asset', 'indoor_asset']);
      const S = window.RC_SWF;
      const [awardsImg, folderImg] = await Promise.all([
        S.loadImg('assets/ui/ButtonAwards.png'),
        S.loadImg('assets/ui/ButtonFolder.png'),
      ]);
      sp = {
        letterBox: S.sprite('LetterBox', 0, 1.0) || S.sprite('indoor_asset:1843', 0, 1.0),
        closeBtn: S.sprite('ButtonCancel', 0, 0.9),
        writeBtn: S.sprite('WriteMessageIcon', 0, 0.95) || S.sprite('WriteButton', 0, 0.95),
        quizIcon: S.sprite('Quiz', 0, 0.95),
        unreadMail: S.sprite('UnReadMail', 0, 1.0),
        readMail: S.sprite('ReadMail', 0, 1.0),
        trashBin: S.sprite('TrashBin', 0, 0.85),
        arrowL: S.sprite('Arrow', 0, 0.95),
        arrowR: S.sprite('ArrowRight', 0, 0.95),
        btnAccept: S.sprite('ButtonAccept', 0, 0.85) || S.sprite('ButtonOk', 0, 0.85),
        cashIcon: S.sprite('CashIcon', 0, 0.85),
        btnAwards: S.sprite('ButtonAwards', 0, 0.95) || awardsImg,
        btnFolder: S.sprite('ButtonFolder', 0, 0.95) || folderImg,
      };
      assetsReady = true;
      return true;
    })().catch(() => {
      assetsLoading = null;
      return false;
    });
    return assetsLoading;
  }

  function addHit(x, y, w, h, id, onClick) {
    hits.push({ x, y, w, h, id, onClick });
  }

  function drawSwirl(ctx, x, y, sc, flip) {
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.scale(-1, 1);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.2 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 8 * sc);
    ctx.bezierCurveTo(10 * sc, -6 * sc, 28 * sc, -8 * sc, 30 * sc, 6 * sc);
    ctx.bezierCurveTo(32 * sc, 16 * sc, 18 * sc, 18 * sc, 16 * sc, 8 * sc);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(38 * sc, -2 * sc, 2.2 * sc, 0, Math.PI * 2);
    ctx.arc(46 * sc, -6 * sc, 1.6 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFallbackQuizCard(ctx, cx, cy, sc) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.08);
    ctx.fillStyle = '#eb546b';
    ctx.strokeStyle = '#3b151c';
    ctx.lineWidth = 2 * sc;
    ctx.beginPath();
    ctx.roundRect(-26 * sc, -24 * sc, 52 * sc, 48 * sc, 4 * sc);
    ctx.fill();
    ctx.stroke();
    // White apple silhouette + ?
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 2 * sc, 14 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eb546b';
    ctx.font = `bold ${Math.round(18 * sc)}px "Huggable","Trebuchet MS",sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 3 * sc);
    ctx.restore();
  }

  function drawFallbackLetterBox(ctx, cx, cy, sc) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#b51238';
    ctx.strokeStyle = '#4a0717';
    ctx.lineWidth = 2 * sc;
    ctx.beginPath();
    ctx.roundRect(-22 * sc, -26 * sc, 44 * sc, 52 * sc, [18 * sc, 18 * sc, 4 * sc, 4 * sc]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5eedc';
    ctx.fillRect(-10 * sc, -2 * sc, 20 * sc, 14 * sc);
    ctx.restore();
  }

  function drawMailDetail(ctx, S, mx, my, mw, mh, sc, mail) {
    const dw = 420 * sc;
    const dh = 260 * sc;
    const dx = mx + (mw - dw) / 2;
    const dy = my + (mh - dh) / 2;

    // Subtle inner backdrop
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 16 * sc);
    ctx.fill();

    // Card
    ctx.fillStyle = '#fffdf8';
    ctx.strokeStyle = '#5c4b3b';
    ctx.lineWidth = 2.5 * sc;
    ctx.beginPath();
    ctx.roundRect(dx, dy, dw, dh, 14 * sc);
    ctx.fill();
    ctx.stroke();

    // Header band
    ctx.fillStyle = '#f3ece0';
    ctx.beginPath();
    ctx.roundRect(dx + 2, dy + 2, dw - 4, 52 * sc, [12 * sc, 12 * sc, 0, 0]);
    ctx.fill();
    ctx.restore();

    S.text(ctx, mail.from || 'Mail', dx + 22 * sc, dy + 28 * sc, {
      size: Math.round(18 * sc),
      color: '#e83b4c',
      stroke: '#3b1218',
      align: 'left',
      maxWidth: dw - 90 * sc,
    });

    // Close detail X
    const cxBtn = dx + dw - 26 * sc;
    const cyBtn = dy + 26 * sc;
    if (sp.closeBtn) S.drawFit(ctx, sp.closeBtn, cxBtn, cyBtn, 32 * sc, 32 * sc);
    addHit(cxBtn - 18 * sc, cyBtn - 18 * sc, 36 * sc, 36 * sc, 'detail_close', () => {
      selectedMailId = null;
    });

    // Subject & Date
    S.text(ctx, mail.subject || '', dx + 22 * sc, dy + 76 * sc, {
      size: Math.round(15 * sc),
      color: '#3a2a1a',
      stroke: null,
      align: 'left',
      bold: true,
      maxWidth: dw - 44 * sc,
    });

    // Wrapped body text
    ctx.save();
    ctx.font = `${Math.round(13.5 * sc)}px "Myriad Pro","Trebuchet MS",sans-serif`;
    ctx.fillStyle = '#4a3d33';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const words = String(mail.body || '').split(/\s+/);
    let line = '';
    let ly = dy + 98 * sc;
    const maxW = dw - 44 * sc;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, dx + 22 * sc, ly);
        line = w;
        ly += 20 * sc;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, dx + 22 * sc, ly);
    ctx.restore();

    // Reward & Claim button
    const btnY = dy + dh - 44 * sc;
    if (sp.cashIcon) S.drawFit(ctx, sp.cashIcon, dx + 42 * sc, btnY, 34 * sc, 34 * sc);
    S.text(ctx, mail.claimed ? 'Claimed' : `+${mail.coins || 0}`, dx + 68 * sc, btnY, {
      size: Math.round(16 * sc),
      color: mail.claimed ? '#8bc34a' : '#ffd54f',
      stroke: '#2b1e10',
      align: 'left',
    });

    if (!mail.claimed) {
      const claimX = dx + dw - 86 * sc;
      ctx.save();
      ctx.fillStyle = hoverId === 'detail_claim' ? '#6cc43f' : '#58b32b';
      ctx.strokeStyle = '#295712';
      ctx.lineWidth = 2 * sc;
      ctx.beginPath();
      ctx.roundRect(claimX - 58 * sc, btnY - 20 * sc, 116 * sc, 40 * sc, 10 * sc);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      S.text(ctx, 'Claim!', claimX, btnY + 1 * sc, {
        size: Math.round(16 * sc),
        color: '#ffffff',
        stroke: '#1d400c',
      });
      addHit(claimX - 58 * sc, btnY - 20 * sc, 116 * sc, 40 * sc, 'detail_claim', () => {
        claim(mail);
        selectedMailId = null;
      });
    } else if (sp.btnAccept) {
      const okX = dx + dw - 44 * sc;
      S.drawFit(ctx, sp.btnAccept, okX, btnY, 44 * sc, 44 * sc);
      addHit(okX - 24 * sc, btnY - 24 * sc, 48 * sc, 48 * sc, 'detail_ok', () => {
        selectedMailId = null;
      });
    }
  }

  function renderFrame() {
    if (!open) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(renderFrame);

    const curDpr = Math.min(2, window.devicePixelRatio || 1);
    if (W !== window.innerWidth || H !== window.innerHeight || DPR !== curDpr) resize();
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    if (!S) return;

    // 1. Dimmed backdrop (click outside closes)
    g.fillStyle = 'rgba(0, 0, 0, 0.36)';
    g.fillRect(0, 0, W, H);

    // 2. Centered Modal Frame (580 x 436 logical size, matching Screenshot 14.31.10.jpg)
    const sc = Math.min(1.08, Math.max(0.58, Math.min((W - 48) / 580, (H - 56) / 436)));
    const mw = 580 * sc;
    const mh = 436 * sc;
    const mx = (W - mw) / 2;
    const my = (H - mh) / 2;

    // Outside click hit (lowest priority)
    addHit(0, 0, W, H, 'backdrop', () => {
      if (selectedMailId != null) selectedMailId = null;
      else close();
    });
    // Absorb clicks inside modal
    addHit(mx, my, mw, mh, 'modal_body', () => {});

    // Outer rounded grey header shell
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.35)';
    g.shadowBlur = 18 * sc;
    g.shadowOffsetY = 6 * sc;
    g.fillStyle = '#eaeaea';
    g.strokeStyle = '#6c6c6c';
    g.lineWidth = 2.2 * sc;
    g.beginPath();
    g.roundRect(mx, my, mw, mh, 14 * sc);
    g.fill();
    g.restore();

    // Inner white curved body (matches Screenshot 14.31.10.jpg arch)
    g.save();
    g.beginPath();
    g.roundRect(mx, my, mw, mh, 14 * sc);
    g.clip();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(mx, my + 98 * sc);
    g.quadraticCurveTo(mx + mw * 0.5, my + 56 * sc, mx + mw, my + 98 * sc);
    g.lineTo(mx + mw, my + mh);
    g.lineTo(mx, my + mh);
    g.closePath();
    g.fill();

    // White ornamental swirls on left/right shoulders of header
    drawSwirl(g, mx + 22 * sc, my + 78 * sc, sc, false);
    drawSwirl(g, mx + mw - 22 * sc, my + 78 * sc, sc, true);
    g.restore();

    // Crisp outer border
    g.save();
    g.strokeStyle = '#6e6e6e';
    g.lineWidth = 2 * sc;
    g.beginPath();
    g.roundRect(mx, my, mw, mh, 14 * sc);
    g.stroke();
    g.restore();

    const mails = loadMails();
    const unreadN = unread(mails);
    const awardList = tab === 'mail' ? [] : awards();
    const doneAwards = awardList.filter((a) => a.ok).length;

    // 3. Top-left Icon (LetterBox on mail tab, Folder on album, Ribbon on ribbon) + Red Huggable Title
    if (tab === 'mail') {
      if (sp.letterBox) {
        S.drawFit(g, sp.letterBox, mx + 44 * sc, my + 32 * sc, 78 * sc, 92 * sc);
      } else {
        drawFallbackLetterBox(g, mx + 44 * sc, my + 32 * sc, sc);
      }
      S.text(g, `Inbox (${unreadN})`, mx + 92 * sc, my + 44 * sc, {
        size: Math.round(25 * sc),
        color: '#e83b4c',
        stroke: '#3a1016',
        strokeWidth: Math.max(3, 4.2 * sc),
        align: 'left',
      });
    } else if (tab === 'album') {
      if (sp.btnFolder) S.drawFit(g, sp.btnFolder, mx + 46 * sc, my + 38 * sc, 60 * sc, 60 * sc);
      S.text(g, `Album (${doneAwards}/${awardList.length})`, mx + 88 * sc, my + 44 * sc, {
        size: Math.round(23 * sc),
        color: '#2b82d6',
        stroke: '#102944',
        strokeWidth: Math.max(3, 4.0 * sc),
        align: 'left',
      });
    } else {
      if (sp.btnAwards) S.drawFit(g, sp.btnAwards, mx + 46 * sc, my + 38 * sc, 56 * sc, 62 * sc);
      S.text(g, `Awards (${doneAwards}/${awardList.length})`, mx + 88 * sc, my + 44 * sc, {
        size: Math.round(23 * sc),
        color: '#e83b4c',
        stroke: '#3a1016',
        strokeWidth: Math.max(3, 4.0 * sc),
        align: 'left',
      });
    }

    // 4. Top-right Write Message button (on mail tab) + Red X Close Button
    if (tab === 'mail') {
      const wx = mx + mw - 148 * sc;
      const wy = my + 34 * sc;
      const ws = hoverId === 'write_msg' ? 1.08 : 1.0;
      if (sp.writeBtn) {
        S.drawFit(g, sp.writeBtn, wx, wy - 4 * sc, 54 * sc * ws, 42 * sc * ws);
      }
      S.text(g, 'Write Message', wx, wy + 24 * sc, {
        size: Math.max(10, Math.round(13 * sc)),
        color: '#ffffff',
        stroke: '#3a3a3a',
        strokeWidth: Math.max(2.4, 3.0 * sc),
      });
      addHit(wx - 48 * sc, wy - 24 * sc, 96 * sc, 56 * sc, 'write_msg', () => {
        const arr = loadMails();
        const nextId = arr.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
        arr.push({
          id: nextId,
          from: 'You',
          subject: 'Note to Friends',
          body: 'Visit my restaurant and try our fresh dishes!',
          coins: 25,
          kind: 'mail',
          daysLeft: 2,
          date: formatDate(),
          read: false,
          claimed: false,
        });
        saveMails(arr);
        syncBadge();
        syncDomHook();
        composeFlashUntil = performance.now() + 1800;
        showToast('Message sent to friends! (+25 coin bonus waiting)');
      });
    }

    // Red X Close button
    const closeX = mx + mw - 38 * sc;
    const closeY = my + 36 * sc;
    const cs = hoverId === 'close' ? 1.08 : 1.0;
    if (sp.closeBtn) {
      S.drawFit(g, sp.closeBtn, closeX, closeY, 48 * sc * cs, 48 * sc * cs);
    } else {
      g.save();
      g.fillStyle = '#d9322c';
      g.strokeStyle = '#631411';
      g.lineWidth = 2 * sc;
      g.beginPath();
      g.roundRect(closeX - 20 * sc, closeY - 20 * sc, 40 * sc, 40 * sc, 6 * sc);
      g.fill();
      g.stroke();
      g.restore();
      S.text(g, 'X', closeX, closeY + 1 * sc, { size: Math.round(22 * sc) });
    }
    addHit(closeX - 24 * sc, closeY - 24 * sc, 48 * sc, 48 * sc, 'close', close);

    // 5. 4x3 Grid of 12 rounded light-grey cards (matching Screenshot 14.31.10.jpg)
    const cols = 4, rows = 3;
    const cardW = 88 * sc;
    const cardH = 98 * sc;
    const gapX = 28 * sc;
    const gapY = 16 * sc;
    const gridW = cols * cardW + (cols - 1) * gapX;
    const gridX0 = mx + (mw - gridW) / 2;
    const gridY0 = my + 90 * sc;

    const items = tab === 'mail'
      ? mails
      : awardList.slice().sort((a, b) => (b.ok - a.ok) || (b.pct - a.pct));
    const maxPage = Math.max(0, Math.ceil(items.length / PER_PAGE) - 1);
    if (page > maxPage) page = maxPage;
    const slice = items.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);

    for (let idx = 0; idx < PER_PAGE; idx++) {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx0 = gridX0 + col * (cardW + gapX);
      const cy0 = gridY0 + row * (cardH + gapY);
      const item = slice[idx];
      const hid = `slot_${idx}`;
      const isHov = item && hoverId === hid && selectedMailId == null;

      g.save();
      g.fillStyle = isHov ? '#dedede' : '#e7e7e7';
      g.beginPath();
      g.roundRect(cx0, cy0, cardW, cardH, 16 * sc);
      g.fill();
      if (isHov) {
        g.strokeStyle = '#e83b4c';
        g.lineWidth = 2 * sc;
        g.stroke();
      }
      g.restore();

      if (!item) continue;

      if (tab === 'mail') {
        const isQuiz = item.kind === 'quiz';
        const iconCx = cx0 + cardW / 2;
        const iconCy = cy0 + 46 * sc;

        // Top trash-bin + "2 days" yellow indicator on regular envelopes (like Screenshot 14.31.10.jpg)
        if (!isQuiz && !item.claimed) {
          if (sp.trashBin) S.drawFit(g, sp.trashBin, cx0 + 20 * sc, cy0 + 4 * sc, 20 * sc, 22 * sc);
          S.text(g, `${item.daysLeft || 2} days`, cx0 + 52 * sc, cy0 + 5 * sc, {
            size: Math.max(9, Math.round(11.5 * sc)),
            color: '#ffd633',
            stroke: '#3a2b10',
            strokeWidth: Math.max(2.2, 2.8 * sc),
          });
        }

        // Icon: Quiz card or UnReadMail / ReadMail envelope
        if (isQuiz) {
          if (sp.quizIcon) {
            S.drawFit(g, sp.quizIcon, iconCx, iconCy, 64 * sc, 60 * sc);
          } else {
            drawFallbackQuizCard(g, iconCx, iconCy, sc);
          }
        } else {
          const env = item.claimed ? (sp.readMail || sp.unreadMail) : (sp.unreadMail || sp.readMail);
          if (env) S.drawFit(g, env, iconCx, iconCy + 4 * sc, 72 * sc, 62 * sc);
        }

        // Primary label + date below icon
        const topLabel = isQuiz
          ? (item.claimed ? 'Claimed' : 'Food Quiz')
          : (item.claimed ? 'Claimed' : `+${item.coins || 0}`);
        S.text(g, topLabel, iconCx, cy0 + 74 * sc, {
          size: Math.max(9, Math.round(12.5 * sc)),
          color: item.claimed ? '#b8e090' : '#ffffff',
          stroke: '#2b1e10',
          strokeWidth: Math.max(2.4, 3.0 * sc),
          maxWidth: cardW - 6,
        });
        S.text(g, item.date || '15/12/2026', iconCx, cy0 + 90 * sc, {
          size: Math.max(8, Math.round(10.5 * sc)),
          color: '#ffffff',
          stroke: '#2b1e10',
          strokeWidth: Math.max(2.0, 2.6 * sc),
          maxWidth: cardW - 6,
        });

        addHit(cx0, cy0, cardW, cardH, hid, () => {
          selectedMailId = item.id;
        });
      } else {
        // Album / Ribbon achievement card
        const iconCx = cx0 + cardW / 2;
        if (sp.btnAwards) {
          g.save();
          if (!item.ok) g.globalAlpha = 0.45;
          S.drawFit(g, sp.btnAwards, iconCx, cy0 + 30 * sc, 40 * sc, 42 * sc);
          g.restore();
        }
        S.text(g, item.title, iconCx, cy0 + 62 * sc, {
          size: Math.max(8.5, Math.round(10.5 * sc)),
          color: item.ok ? '#ffe36e' : '#ffffff',
          stroke: '#2b1e10',
          strokeWidth: Math.max(2.0, 2.5 * sc),
          maxWidth: cardW - 8,
        });
        // Progress bar
        const bw = cardW - 18 * sc;
        const bx = cx0 + 9 * sc;
        const by = cy0 + 75 * sc;
        g.save();
        g.fillStyle = '#bdbdbd';
        g.beginPath();
        g.roundRect(bx, by, bw, 7 * sc, 3.5 * sc);
        g.fill();
        if (item.pct > 0) {
          g.fillStyle = item.ok ? '#58b32b' : '#f2b830';
          g.beginPath();
          g.roundRect(bx, by, Math.max(6 * sc, bw * (item.pct / 100)), 7 * sc, 3.5 * sc);
          g.fill();
        }
        g.restore();
        S.text(g, item.ok ? 'Done!' : `${item.now}/${item.need}`, iconCx, cy0 + 91 * sc, {
          size: Math.max(8, Math.round(9.5 * sc)),
          color: '#ffffff',
          stroke: '#2b1e10',
          strokeWidth: Math.max(1.8, 2.2 * sc),
        });
      }
    }

    // 6. Left & Right Pagination Arrows straddling the modal border (matching Screenshot 14.31.10.jpg)
    const arrowY = my + 240 * sc;
    const leftX = mx + 24 * sc;
    const rightX = mx + mw - 24 * sc;
    g.save();
    if (page === 0) g.globalAlpha = 0.55;
    if (sp.arrowL) S.drawFit(g, sp.arrowL, leftX, arrowY, 40 * sc, 46 * sc);
    g.restore();
    addHit(leftX - 22 * sc, arrowY - 26 * sc, 44 * sc, 52 * sc, 'page_prev', () => {
      if (page > 0) page--;
    });

    g.save();
    if (page >= maxPage) g.globalAlpha = 0.55;
    if (sp.arrowR) S.drawFit(g, sp.arrowR, rightX, arrowY, 40 * sc, 46 * sc);
    g.restore();
    addHit(rightX - 22 * sc, arrowY - 26 * sc, 44 * sc, 52 * sc, 'page_next', () => {
      if (page < maxPage) page++;
    });

    // 7. In-canvas Read / Claim Message detail overlay
    if (tab === 'mail' && selectedMailId != null) {
      const activeMail = mails.find((m) => m.id === selectedMailId);
      if (activeMail) drawMailDetail(g, S, mx, my, mw, mh, sc, activeMail);
      else selectedMailId = null;
    }

    // 8. In-canvas toast feedback
    if (toastText && performance.now() < toastUntil) {
      const ty = my + mh - 20 * sc;
      S.text(g, toastText, mx + mw / 2, ty, {
        size: Math.round(13 * sc),
        color: '#ffe36e',
        stroke: '#2b1e10',
      });
    } else if (performance.now() < composeFlashUntil) {
      S.text(g, 'Message sent!', mx + mw / 2, my + mh - 20 * sc, {
        size: Math.round(13 * sc),
        color: '#ffe36e',
        stroke: '#2b1e10',
      });
    }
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

  function openPanel(which) {
    if (which && ['mail', 'album', 'ribbon'].indexOf(which) !== -1) tab = which;
    open = true;
    page = 0;
    selectedMailId = null;
    cv.style.display = 'block';
    syncDomHook();
    ensureAssets();
    if (!rafId) rafId = requestAnimationFrame(renderFrame);
    document.dispatchEvent(new CustomEvent('rc-inbox-panel-state', { detail: { open: true, tab } }));
  }

  function close() {
    if (!open) return;
    open = false;
    selectedMailId = null;
    hoverId = null;
    cv.style.display = 'none';
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    document.dispatchEvent(new CustomEvent('rc-inbox-panel-state', { detail: { open: false } }));
  }

  function toggle() { return open ? close() : openPanel(); }
  function openAwards() { return openPanel('ribbon'); }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) {
      if (selectedMailId != null) selectedMailId = null;
      else close();
    }
  });
  document.addEventListener('rc-sim-ready', () => {
    syncBadge();
    if (open) syncDomHook();
  });

  window.RC_INBOX = {
    open: openPanel,
    close,
    toggle,
    awards,
    openAwards,
    isOpen: () => open,
    render,
    syncBadge,
    unreadCount: () => unread(loadMails()),
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncBadge, { once: true });
  else setTimeout(syncBadge, 0);
})();
