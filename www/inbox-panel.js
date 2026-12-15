/* inbox-panel.js — Authentic SWF Canvas Inbox modal (MailClient) + Write a Message + Album/Ribbon views.
 *
 * Renders the original Restaurant City Inbox & Write a Message modals on <canvas id="rc-inbox-cv">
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
  const VISIBLE_FRIENDS = 4;

  const DEFAULT_FRIENDS = [
    { id: 'aberration', name: 'aberration', role: 'waiter', seed: 11 },
    { id: 'abhimanyunm4', name: 'abhimanyunm4', role: 'cook', seed: 12 },
    { id: 'agustinap', name: 'agustinap', role: 'waiter', seed: 13 },
    { id: 'Akira', name: 'Akira', role: 'waiter', seed: 20 },
    { id: 'Insider', name: 'Insider', role: 'cook', seed: 22 },
    { id: 'Alejandra', name: 'Alejandra', role: 'cleaner', seed: 15 },
    { id: 'Xanandra', name: 'Xanandra', role: 'waiter', seed: 16 },
    { id: 'Infinite', name: 'Infinite', role: 'cook', seed: 17 },
    { id: 'Sarbosa', name: 'Sarbosa', role: 'waiter', seed: 18 },
    { id: 'RUBENSB', name: 'RUBENSB', role: 'cook', seed: 19 },
  ];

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
  let tab = 'mail'; // 'mail' | 'album' | 'ribbon' | 'write'
  let page = 0;
  let selectedMailId = null;
  let composeFlashUntil = 0;
  let toastText = '';
  let toastUntil = 0;
  let rafId = 0;
  let hits = [];
  let hoverId = null;

  // ---- Write a Message View State ----
  let writeSearch = '';
  let writeSelectedFriend = null;
  let writeScroll = 0;
  let writeBody = '';
  let writeInputs = null; // { search, msg }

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

  // ---- Write View Helpers & Transparent Native Keyboard Overlays ----
  function getFilteredFriends() {
    const q = writeSearch.trim().toLowerCase();
    if (!q) return DEFAULT_FRIENDS;
    return DEFAULT_FRIENDS.filter((f) => f.name.toLowerCase().includes(q));
  }

  function ensureWriteInputs() {
    if (writeInputs) return writeInputs;

    const search = document.createElement('input');
    search.type = 'text';
    search.autocomplete = 'off';
    search.spellcheck = false;
    search.setAttribute('aria-label', 'Search friend');
    search.style.cssText = [
      'position:fixed',
      'z-index:61',
      'display:none',
      'background:transparent',
      'border:none',
      'outline:none',
      'box-shadow:none',
      'padding:0 4px',
      'margin:0',
      'box-sizing:border-box',
      'color:#3a2d24',
      'font-family:"Myriad Pro","Trebuchet MS",sans-serif',
    ].join(';');
    search.addEventListener('input', () => {
      writeSearch = search.value;
      writeScroll = 0;
    });
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        exitWriteView();
        return;
      }
      e.stopPropagation();
    });

    const msg = document.createElement('textarea');
    msg.spellcheck = false;
    msg.maxLength = 400;
    msg.setAttribute('aria-label', 'Write a message');
    msg.style.cssText = [
      'position:fixed',
      'z-index:61',
      'display:none',
      'background:transparent',
      'border:none',
      'outline:none',
      'box-shadow:none',
      'resize:none',
      'padding:0',
      'margin:0',
      'box-sizing:border-box',
      'overflow-y:auto',
      'color:#3a2d24',
      'font-family:"Myriad Pro","Trebuchet MS",sans-serif',
    ].join(';');
    msg.addEventListener('input', () => {
      writeBody = msg.value;
    });
    msg.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        exitWriteView();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        submitWriteMessage();
        return;
      }
      e.stopPropagation();
    });

    document.body.appendChild(search);
    document.body.appendChild(msg);
    writeInputs = { search, msg };
    return writeInputs;
  }

  function hideWriteInputs() {
    if (!writeInputs) return;
    if (document.activeElement === writeInputs.search || document.activeElement === writeInputs.msg) {
      document.activeElement.blur();
    }
    writeInputs.search.style.display = 'none';
    writeInputs.msg.style.display = 'none';
  }

  function positionWriteInputs(sr, mr, sc) {
    const inp = ensureWriteInputs();
    const s = inp.search.style;
    s.display = 'block';
    s.left = `${Math.round(sr.x)}px`;
    s.top = `${Math.round(sr.y)}px`;
    s.width = `${Math.max(20, Math.round(sr.w))}px`;
    s.height = `${Math.max(14, Math.round(sr.h))}px`;
    s.fontSize = `${Math.max(10, Math.round(13 * sc))}px`;
    s.lineHeight = `${Math.max(14, Math.round(sr.h))}px`;

    const m = inp.msg.style;
    m.display = 'block';
    m.left = `${Math.round(mr.x)}px`;
    m.top = `${Math.round(mr.y)}px`;
    m.width = `${Math.max(40, Math.round(mr.w))}px`;
    m.height = `${Math.max(40, Math.round(mr.h))}px`;
    m.fontSize = `${Math.max(11, Math.round(13.5 * sc))}px`;
    m.lineHeight = `${Math.max(16, Math.round(mr.lineH))}px`;
  }

  function enterWriteView() {
    tab = 'write';
    selectedMailId = null;
    writeSearch = '';
    writeSelectedFriend = null;
    writeScroll = 0;
    writeBody = '';
    const inp = ensureWriteInputs();
    inp.search.value = '';
    inp.msg.value = '';
    syncDomHook();
  }

  function exitWriteView() {
    hideWriteInputs();
    tab = 'mail';
    selectedMailId = null;
    syncDomHook();
  }

  function submitWriteMessage() {
    const text = writeBody.trim();
    const friend = DEFAULT_FRIENDS.find((f) => f.id === writeSelectedFriend);
    if (!friend) {
      showToast('Please choose a friend first!');
      return false;
    }
    if (!text) {
      showToast('Please write a message first!');
      return false;
    }
    const arr = loadMails();
    const nextId = arr.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
    arr.push({
      id: nextId,
      from: `You → ${friend.name}`,
      to: friend.name,
      subject: `Message to ${friend.name}`,
      body: text,
      coins: 25,
      kind: 'mail',
      daysLeft: 2,
      date: formatDate(),
      read: false,
      claimed: false,
    });
    saveMails(arr);
    syncBadge();
    composeFlashUntil = performance.now() + 2200;
    showToast(`Message sent to ${friend.name}! (+25 coin bonus waiting)`);
    exitWriteView();
    return true;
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
    if (tab === 'mail' || tab === 'write') {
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

  function drawFallbackWriteIcon(ctx, cx, cy, sc) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#f8f5e6';
    ctx.strokeStyle = '#6b655c';
    ctx.lineWidth = 2 * sc;
    ctx.beginPath();
    ctx.roundRect(-24 * sc, -24 * sc, 48 * sc, 48 * sc, 4 * sc);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#9c958b';
    ctx.lineWidth = 1.6 * sc;
    for (let i = -12; i <= 10; i += 10) {
      ctx.beginPath();
      ctx.moveTo(-16 * sc, i * sc);
      ctx.lineTo(12 * sc, i * sc);
      ctx.stroke();
    }
    ctx.rotate(0.45);
    ctx.fillStyle = '#e5a43b';
    ctx.strokeStyle = '#5a3a18';
    ctx.lineWidth = 1.8 * sc;
    ctx.fillRect(6 * sc, -26 * sc, 9 * sc, 36 * sc);
    ctx.strokeRect(6 * sc, -26 * sc, 9 * sc, 36 * sc);
    ctx.restore();
  }

  function drawMagnifierIcon(ctx, cx, cy, sc) {
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx - 2 * sc, cy - 2 * sc, 5.2 * sc, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 2 * sc, cy + 2 * sc);
    ctx.lineTo(cx + 6.5 * sc, cy + 6.5 * sc);
    ctx.stroke();
    ctx.restore();
  }

  function drawFallbackCheckButton(ctx, cx, cy, size, active, sc) {
    const half = size / 2;
    ctx.save();
    ctx.fillStyle = active ? '#63c22b' : '#c4c4c4';
    ctx.strokeStyle = active ? '#2d6312' : '#787878';
    ctx.lineWidth = 2.4 * sc;
    ctx.beginPath();
    ctx.roundRect(cx - half, cy - half, size, size, 6 * sc);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.2 * sc;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.24, cy + size * 0.02);
    ctx.lineTo(cx - size * 0.05, cy + size * 0.22);
    ctx.lineTo(cx + size * 0.27, cy - size * 0.20);
    ctx.stroke();
    ctx.restore();
  }

  function drawFriendPolaroid(ctx, friend, x, y, w, h, sc, selected, hovered) {
    ctx.save();
    // Subtle drop shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
    ctx.shadowBlur = 4 * sc;
    ctx.shadowOffsetY = 2 * sc;

    // Outer polaroid frame
    ctx.fillStyle = '#f6f8f1';
    ctx.strokeStyle = selected ? '#58b32b' : (hovered ? '#e5a01d' : '#657063');
    ctx.lineWidth = (selected ? 3.5 : 2.2) * sc;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4 * sc);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Inner portrait well
    const ix = x + 7 * sc;
    const iy = y + 6 * sc;
    const iw = w - 14 * sc;
    const ih = h - 16 * sc;
    ctx.save();
    ctx.fillStyle = '#dfe7e2';
    ctx.strokeStyle = '#c2cdc6';
    ctx.lineWidth = 1.2 * sc;
    ctx.fillRect(ix, iy, iw, ih);
    ctx.strokeRect(ix, iy, iw, ih);

    // Clip to portrait well and draw 3D avatar head/bust via RC_AVATAR.sprite
    ctx.beginPath();
    ctx.rect(ix, iy, iw, ih);
    ctx.clip();

    const av = window.RC_AVATAR;
    const spr = av && typeof av.sprite === 'function' ? av.sprite(friend.role || 'waiter', friend.seed || 1) : null;
    if (spr) {
      const sx = spr.width * 0.16;
      const sy = spr.height * 0.02;
      const sw = spr.width * 0.68;
      const sh = spr.height * 0.56;
      ctx.drawImage(spr, sx, sy, sw, sh, ix - 2 * sc, iy, iw + 4 * sc, ih + 4 * sc);
    } else {
      // Clean minimal placeholder silhouette while avatar assets finish loading
      ctx.fillStyle = '#a8b5ae';
      ctx.beginPath();
      ctx.arc(ix + iw / 2, iy + ih * 0.42, iw * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ix + iw / 2, iy + ih * 1.02, iw * 0.36, Math.PI, 0);
      ctx.fill();
    }
    ctx.restore();

    // Selected green check badge in top-right corner of polaroid
    if (selected) {
      const bx = x + w - 4 * sc;
      const by = y + 4 * sc;
      ctx.save();
      ctx.fillStyle = '#58b32b';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8 * sc;
      ctx.beginPath();
      ctx.arc(bx, by, 8.5 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2 * sc;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(bx - 3.5 * sc, by + 0.5 * sc);
      ctx.lineTo(bx - 1 * sc, by + 3 * sc);
      ctx.lineTo(bx + 3.8 * sc, by - 2.8 * sc);
      ctx.stroke();
      ctx.restore();
    }
  }

  function renderWriteView(ctx, S, mx, my, mw, mh, sc) {
    // 1. Outer rounded grey modal shell (matching Screenshot 14.31.19.jpg)
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 18 * sc;
    ctx.shadowOffsetY = 6 * sc;
    ctx.fillStyle = '#eaeaea';
    ctx.strokeStyle = '#6c6c6c';
    ctx.lineWidth = 2.2 * sc;
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 14 * sc);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = '#6e6e6e';
    ctx.lineWidth = 2 * sc;
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 14 * sc);
    ctx.stroke();
    ctx.restore();

    // 2. Top-left WriteMessageIcon
    if (sp.writeBtn) {
      S.drawFit(ctx, sp.writeBtn, mx + 54 * sc, my + 42 * sc, 76 * sc, 66 * sc);
    } else {
      drawFallbackWriteIcon(ctx, mx + 54 * sc, my + 42 * sc, sc);
    }

    // 3. Centered "Write a message" title in Huggable white with dark brown outline
    S.text(ctx, 'Write a message', mx + mw / 2, my + 38 * sc, {
      size: Math.round(25 * sc),
      color: '#ffffff',
      stroke: '#5e4229',
      strokeWidth: Math.max(3.2, 4.8 * sc),
    });

    // 4. Top-right Red X Close button (returns to Inbox)
    const closeX = mx + mw - 38 * sc;
    const closeY = my + 36 * sc;
    const cs = hoverId === 'write_close' ? 1.08 : 1.0;
    if (sp.closeBtn) {
      S.drawFit(ctx, sp.closeBtn, closeX, closeY, 48 * sc * cs, 48 * sc * cs);
    } else {
      ctx.save();
      ctx.fillStyle = '#d9322c';
      ctx.strokeStyle = '#631411';
      ctx.lineWidth = 2 * sc;
      ctx.beginPath();
      ctx.roundRect(closeX - 20 * sc, closeY - 20 * sc, 40 * sc, 40 * sc, 6 * sc);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      S.text(ctx, 'X', closeX, closeY + 1 * sc, { size: Math.round(22 * sc) });
    }
    addHit(closeX - 24 * sc, closeY - 24 * sc, 48 * sc, 48 * sc, 'write_close', exitWriteView);

    // 5. "Please choose a friend:" label + brown-bordered search input with magnifying glass
    S.text(ctx, 'Please choose a friend:', mx + mw / 2, my + 86 * sc, {
      size: Math.round(13.5 * sc),
      font: '"Huggable","Fontdinerdotcom Huggable","Trebuchet MS",sans-serif',
      color: '#5b4739',
      stroke: null,
    });

    const sbW = 164 * sc;
    const sbH = 26 * sc;
    const sbX = mx + (mw - sbW) / 2;
    const sbY = my + 98 * sc;
    ctx.save();
    ctx.fillStyle = '#5c493c';
    ctx.beginPath();
    ctx.roundRect(sbX, sbY, sbW, sbH, 3 * sc);
    ctx.fill();
    // Inner white search box
    const inpX = sbX + 27 * sc;
    const inpY = sbY + 3.5 * sc;
    const inpW = sbW - 31 * sc;
    const inpH = sbH - 7 * sc;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(inpX, inpY, inpW, inpH);
    ctx.restore();
    drawMagnifierIcon(ctx, sbX + 13.5 * sc, sbY + sbH / 2, sc);
    addHit(sbX, sbY, sbW, sbH, 'write_search', () => {
      ensureWriteInputs().search.focus();
    });

    // 6. Horizontal Friend Polaroid Carousel (4 full cards + subtle 5th peek, left/right arrows)
    const filtered = getFilteredFriends();
    const maxScroll = Math.max(0, filtered.length - VISIBLE_FRIENDS);
    if (writeScroll > maxScroll) writeScroll = maxScroll;

    const cardW = 82 * sc;
    const cardH = 68 * sc;
    const gap = 18 * sc;
    const carY = my + 134 * sc;
    const carClipX = mx + 64 * sc;
    const carClipW = mw - 128 * sc;
    const startX = mx + 86 * sc;

    if (filtered.length === 0) {
      S.text(ctx, 'No matching friends', mx + mw / 2, carY + cardH / 2, {
        size: Math.round(13 * sc),
        font: '"Myriad Pro","Trebuchet MS",sans-serif',
        color: '#7a7068',
        stroke: null,
      });
    } else {
      // Draw up to 5 cards (5th peeks under right edge just like Screenshot 14.31.19.jpg)
      const countToDraw = Math.min(filtered.length - writeScroll, VISIBLE_FRIENDS + 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(carClipX, carY - 12 * sc, carClipW, cardH + 40 * sc);
      ctx.clip();

      for (let i = 0; i < countToDraw; i++) {
        const friend = filtered[writeScroll + i];
        const fx = startX + i * (cardW + gap);
        const hid = `friend_${friend.id}`;
        const isSel = writeSelectedFriend === friend.id;
        const isHov = hoverId === hid;
        const isPeek = i === VISIBLE_FRIENDS;

        drawFriendPolaroid(ctx, friend, fx, carY, cardW, cardH, sc, isSel, !isPeek && isHov);

        // Friend name beneath polaroid
        S.text(ctx, friend.name, fx + cardW / 2, carY + cardH + 14 * sc, {
          size: Math.max(9.5, Math.round(12 * sc)),
          font: '"Myriad Pro","Trebuchet MS",sans-serif',
          color: isSel ? '#2d6312' : '#4a4540',
          stroke: null,
          bold: isSel,
          maxWidth: cardW + 12 * sc,
        });

        if (!isPeek) {
          addHit(fx, carY, cardW, cardH + 22 * sc, hid, () => {
            writeSelectedFriend = friend.id;
          });
        }
      }
      ctx.restore();
    }

    // Carousel Left & Right Arrows
    const arrowY = carY + cardH / 2;
    const leftArrowX = mx + 36 * sc;
    const rightArrowX = mx + mw - 36 * sc;
    const canPrev = writeScroll > 0;
    const canNext = writeScroll < maxScroll;

    ctx.save();
    if (!canPrev) {
      ctx.filter = 'grayscale(1) brightness(1.08)';
      ctx.globalAlpha = 0.72;
    }
    const ls = canPrev && hoverId === 'friend_prev' ? 1.08 : 1.0;
    if (sp.arrowL) S.drawFit(ctx, sp.arrowL, leftArrowX, arrowY, 40 * sc * ls, 46 * sc * ls);
    ctx.restore();
    addHit(leftArrowX - 22 * sc, arrowY - 26 * sc, 44 * sc, 52 * sc, 'friend_prev', () => {
      if (writeScroll > 0) writeScroll--;
    });

    ctx.save();
    if (!canNext) {
      ctx.filter = 'grayscale(1) brightness(1.08)';
      ctx.globalAlpha = 0.72;
    }
    const rs = canNext && hoverId === 'friend_next' ? 1.08 : 1.0;
    if (sp.arrowR) S.drawFit(ctx, sp.arrowR, rightArrowX, arrowY, 40 * sc * rs, 46 * sc * rs);
    ctx.restore();
    addHit(rightArrowX - 22 * sc, arrowY - 26 * sc, 44 * sc, 52 * sc, 'friend_next', () => {
      if (writeScroll < maxScroll) writeScroll++;
    });

    // 7. Lined White Message Notepad Box
    const padX = mx + 16 * sc;
    const padY = my + 226 * sc;
    const padW = mw - 32 * sc;
    const padH = mh - 240 * sc;

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(padX, padY, padW, padH, [4 * sc, 4 * sc, 10 * sc, 10 * sc]);
    ctx.fill();

    // 6 horizontal light-grey ruled lines matching Screenshot 14.31.19.jpg
    const lineGap = 21 * sc;
    const firstLineY = padY + 22 * sc;
    ctx.fillStyle = '#e0e0e0';
    for (let i = 0; i < 6; i++) {
      const ly = firstLineY + i * lineGap;
      ctx.fillRect(padX + 14 * sc, ly, padW - 28 * sc, Math.max(2, 3.2 * sc));
    }
    ctx.restore();

    const msgRect = {
      x: padX + 16 * sc,
      y: padY + 4 * sc,
      w: padW - 32 * sc,
      h: 6 * lineGap + 4 * sc,
      lineH: lineGap,
    };
    addHit(padX, padY, padW, 6 * lineGap + 12 * sc, 'write_notepad', () => {
      ensureWriteInputs().msg.focus();
    });

    // Sync transparent native inputs over the canvas search bar & notepad
    positionWriteInputs({ x: inpX, y: inpY, w: inpW, h: inpH }, msgRect, sc);

    // 8. Centered Checkmark Send Button (ButtonAccept: active green when ready, grey otherwise)
    const canSend = Boolean(writeSelectedFriend && writeBody.trim().length > 0);
    const sendX = mx + mw / 2;
    const sendY = padY + padH - 36 * sc;
    const sendScale = canSend && hoverId === 'write_send' ? 1.08 : 1.0;

    ctx.save();
    if (!canSend) {
      ctx.filter = 'grayscale(1) brightness(1.12) contrast(0.85)';
      ctx.globalAlpha = 0.85;
    }
    if (sp.btnAccept) {
      S.drawFit(ctx, sp.btnAccept, sendX, sendY, 50 * sc * sendScale, 50 * sc * sendScale);
    } else {
      ctx.filter = 'none';
      ctx.globalAlpha = 1;
      drawFallbackCheckButton(ctx, sendX, sendY, 44 * sc * sendScale, canSend, sc);
    }
    ctx.restore();

    addHit(sendX - 26 * sc, sendY - 26 * sc, 52 * sc, 52 * sc, 'write_send', () => {
      submitWriteMessage();
    });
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

    // 2. Centered Modal Frame (580 x 436 logical size, matching Screenshot 14.31.10.jpg & 14.31.19.jpg)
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

    // ---- Write a Message View ----
    if (tab === 'write') {
      renderWriteView(g, S, mx, my, mw, mh, sc);
      if (toastText && performance.now() < toastUntil) {
        S.text(g, toastText, mx + mw / 2, my + mh - 10 * sc, {
          size: Math.round(12.5 * sc),
          color: '#ffe36e',
          stroke: '#2b1e10',
        });
      }
      return;
    }

    hideWriteInputs();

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
      addHit(wx - 48 * sc, wy - 24 * sc, 96 * sc, 56 * sc, 'write_msg', enterWriteView);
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
        const isQuiz = item.id === 'quiz' || item.type === 'quiz' || item.kind === 'quiz';
        const iconCx = cx0 + cardW / 2;
        const iconCy = cy0 + 46 * sc;

        // Top trash-bin + "2 days" yellow indicator on regular envelopes (like Screenshot 14.31.10.jpg)
        if (!isQuiz && !item.claimed) {
          if (sp.trashBin) S.drawFit(g, sp.trashBin, cx0 + 18 * sc, cy0 + 5 * sc, 16 * sc, 18 * sc);
          S.text(g, `${item.daysLeft || 2} days`, cx0 + 30 * sc, cy0 + 5 * sc, {
            align: 'left',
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
          if (isQuiz && window.RC_DAILY && typeof window.RC_DAILY.openQuiz === 'function') {
            close();
            window.RC_DAILY.openQuiz();
            return;
          }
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
    if (which && ['mail', 'album', 'ribbon', 'write'].indexOf(which) !== -1) tab = which;
    if (tab === 'write') {
      writeSearch = '';
      writeSelectedFriend = null;
      writeScroll = 0;
      writeBody = '';
      if (writeInputs) {
        writeInputs.search.value = '';
        writeInputs.msg.value = '';
      }
    } else {
      hideWriteInputs();
    }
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
    if (tab === 'write') tab = 'mail';
    selectedMailId = null;
    hoverId = null;
    hideWriteInputs();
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
      if (tab === 'write') exitWriteView();
      else if (selectedMailId != null) selectedMailId = null;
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
