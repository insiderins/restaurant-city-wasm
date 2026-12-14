/* inbox-panel.js — Surat (WorldMailCoinBagPopUp) + Folder/album + Ribbon/pencapaian.
 *
 * Kenapa satu modul: tiga tombol toolbar asli (mail, folder, ribbon) semuanya
 * membuka layar koleksi yang bentuknya sama — satu panel bertab, tab dipilih
 * lewat open('mail'|'album'|'ribbon').
 *
 * Data:
 *   surat   -> localStorage 'rc.mail.v1' (mail server asli tidak ada di remake).
 *              Mail berisi kantong koin; klaim = sim.state.coins += n, sekali saja.
 *   album   -> pencapaian yang DIHITUNG dari state sim (level, served, koin,
 *              resep, staf). Tidak ada datanya di artefak, jadi tidak dikarang.
 *   ribbon  -> ringkasan progres ke pencapaian berikutnya.
 *
 * Badge #rc-mail-n di toolbar ikut menyusut saat surat dibaca/diklaim.
 */
(function () {
  'use strict';
  var K = window.RC_PANEL_KIT;
  var KEY = 'rc.mail.v1';
  var ui = null, open = false, tab = 'mail';

  var SEED = [
    { id: 1, from: 'Playfish', subject: 'Selamat datang di restoranmu!', body: 'Terima kasih sudah membuka restoran. Ini modal awal untukmu.', coins: 250 },
    { id: 2, from: 'Chef Pierre', subject: 'Tips dapur #1', body: 'Naikkan level resep di panel Menu supaya pelanggan membayar lebih banyak per piring.', coins: 100 },
    { id: 3, from: 'Koki Tetangga', subject: 'Furnitur lama = koin', body: 'Furnitur yang tidak terpakai bisa dijual lewat tombol Sale!.', coins: 50 }
  ];

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }

  function loadMails() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { /* private mode */ }
    if (!raw) {
      var seeded = SEED.map(function (m) { return Object.assign({ read: false, claimed: false }, m); });
      saveMails(seeded);
      return seeded;
    }
    try {
      var arr = JSON.parse(raw);
      return Array.isArray(arr) && arr.length ? arr : SEED.slice();
    } catch (e) { return SEED.slice(); }
  }
  function saveMails(arr) {
    try { localStorage.setItem(KEY, JSON.stringify(arr)); } catch (e) { /* private mode */ }
  }
  function unread(arr) {
    return arr.filter(function (m) { return !m.claimed; }).length;
  }
  function syncBadge() {
    var n = unread(loadMails());
    var b = document.getElementById('rc-mail-n');
    if (!b) return;
    b.textContent = String(n);
    b.style.display = n ? '' : 'none';
  }

  /* ---- pencapaian: dihitung dari state, bukan data karangan ---- */
  function awards() {
    var s = sim();
    if (!s) return [];
    var st = s.state;
    var menu = typeof s.menuList === 'function' ? s.menuList().length : 0;
    var recipes = Object.keys(st.recipes || {}).filter(function (k) { return st.recipes[k] > 0; }).length;
    var gp = typeof s.getGourmetPoints === 'function' ? s.getGourmetPoints() : 0;
    return [
      { id: 'served10', title: 'Sajian Pertama', desc: 'Sajikan 10 pelanggan', now: st.served || 0, need: 10 },
      { id: 'served50', title: 'Dapur Ramai', desc: 'Sajikan 50 pelanggan', now: st.served || 0, need: 50 },
      { id: 'lvl5', title: 'Bintang Lima', desc: 'Capai level 5', now: st.level || 1, need: 5 },
      { id: 'lvl10', title: 'Restoran Terkenal', desc: 'Capai level 10', now: st.level || 1, need: 10 },
      { id: 'coins5k', title: 'Kas Tebal', desc: 'Simpan 5.000 koin', now: st.coins || 0, need: 5000 },
      { id: 'menu3', title: 'Menu Bervariasi', desc: 'Isi 3 slot menu', now: menu, need: 3 },
      { id: 'recipe3', title: 'Kolektor Resep', desc: 'Buka 3 resep', now: recipes, need: 3 },
      { id: 'staff4', title: 'Tim Solid', desc: 'Punya 4 staf', now: (st.staff || []).length, need: 4 },
      { id: 'gp100', title: 'Gourmet 100', desc: 'Kumpulkan 100 GP', now: gp, need: 100 }
    ].map(function (a) {
      a.ok = a.now >= a.need;
      a.pct = Math.max(0, Math.min(100, Math.round(a.now / a.need * 100)));
      return a;
    });
  }

  function panel() {
    if (ui) return ui;
    ui = K.shell({
      id: 'rc-inbox-panel',
      title: 'Koleksi',
      tabs: [{ key: 'mail', label: 'Surat' }, { key: 'album', label: 'Album' }, { key: 'ribbon', label: 'Pencapaian' }]
    });
    ui.host.querySelector('.close').addEventListener('click', close);
    ui.tabs.addEventListener('click', function (e) {
      var b = e.target.closest('[data-tab]');
      if (!b) return;
      tab = b.getAttribute('data-tab');
      ui.host.querySelectorAll('.tabs button').forEach(function (x) {
        x.setAttribute('aria-selected', x === b ? 'true' : 'false');
      });
      render();
    });
    return ui;
  }

  function claim(m) {
    var s = sim();
    var arr = loadMails();
    var cur = arr.find(function (x) { return x.id === m.id; });
    if (!cur || cur.claimed) return;
    if (s) {
      s.state.coins += Number(m.coins) || 0;
      s.emit && s.emit('coins', { coins: s.state.coins, reason: 'mail' });
    }
    cur.claimed = true;
    cur.read = true;
    saveMails(arr);
    K.toast('Klaim ' + K.coins(m.coins) + ' koin dari ' + m.from);
    syncBadge();
    render();
    document.dispatchEvent(new CustomEvent('rc-mail-claim', {
      detail: { id: m.id, coins: m.coins, coinsLeft: s ? s.state.coins : null }
    }));
  }

  function mailRow(m) {
    var r = K.el('div', 'row');
    r.innerHTML = '<div class="nm"><b>' + K.esc(m.subject) + '</b><small>' + K.esc(m.from) +
      ' · ' + K.esc(m.body) + '</small></div><span class="badge">' +
      (m.claimed ? 'diklaim' : '+' + K.coins(m.coins)) + '</span>';
    if (!m.claimed) {
      var b = K.el('button', 'act');
      b.type = 'button';
      b.textContent = 'Klaim';
      b.addEventListener('click', function () { claim(m); });
      r.appendChild(b);
    }
    return r;
  }

  function awardRow(a, withBar) {
    var r = K.el('div', 'row');
    r.innerHTML = '<div class="nm"><b>' + (a.ok ? '🏅 ' : '') + K.esc(a.title) + '</b><small>' +
      K.esc(a.desc) + ' · ' + K.coins(a.now) + '/' + K.coins(a.need) + '</small>' +
      (withBar ? '<div style="height:4px;border-radius:3px;background:#ffffff14;margin-top:4px">' +
        '<div style="height:100%;width:' + a.pct + '%;border-radius:3px;background:' + (a.ok ? '#8fcf6a' : '#c8a464') + '"></div></div>' : '') +
      '</div><span class="badge">' + (a.ok ? 'selesai' : a.pct + '%') + '</span>';
    return r;
  }

  function render() {
    var s = sim();
    if (!ui) return;
    ui.body.textContent = '';
    var mails = loadMails();
    ui.meta.textContent = s ? K.coins(s.state.coins) + ' koin' : '';

    if (tab === 'mail') {
      ui.host.querySelector('h2').textContent = 'Surat (' + unread(mails) + ')';
      if (!mails.length) ui.body.appendChild(K.el('div', 'empty', 'Kotak surat kosong.'));
      mails.forEach(function (m) { ui.body.appendChild(mailRow(m)); });
      ui.foot.textContent = 'Kantong koin diklaim sekali · badge toolbar ikut menyusut';
    } else {
      var list = awards();
      var done = list.filter(function (a) { return a.ok; }).length;
      ui.host.querySelector('h2').textContent = (tab === 'album' ? 'Album' : 'Pencapaian') +
        ' (' + done + '/' + list.length + ')';
      if (!list.length) ui.body.appendChild(K.el('div', 'empty', 'Butuh sim aktif.'));
      list.sort(function (a, b) { return (b.ok - a.ok) || (b.pct - a.pct); });
      if (tab === 'album') {
        list.forEach(function (a) { ui.body.appendChild(awardRow(a, false)); });
        ui.foot.textContent = 'Pencapaian dihitung dari state sim (level, pelayanan, koin, resep, staf)';
      } else {
        var next = list.filter(function (a) { return !a.ok; }).sort(function (a, b) { return b.pct - a.pct; })[0];
        if (next) {
          var sec = K.el('div', 'sec');
          sec.textContent = 'target terdekat: ' + next.title;
          ui.body.appendChild(sec);
          ui.body.appendChild(awardRow(next, true));
        } else {
          ui.body.appendChild(K.el('div', 'empty', 'Semua pencapaian selesai 🎉'));
        }
        var rest = list.filter(function (a) { return a.ok; });
        if (rest.length) {
          var s2 = K.el('div', 'sec');
          s2.textContent = 'sudah diraih (' + rest.length + ')';
          ui.body.appendChild(s2);
          rest.forEach(function (a) { ui.body.appendChild(awardRow(a, false)); });
        }
        ui.foot.textContent = 'Ribbon mengikuti pencapaian yang sama, ditampilkan sebagai progres';
      }
    }
  }

  function openPanel(which) {
    panel();
    if (which && ['mail', 'album', 'ribbon'].indexOf(which) !== -1) tab = which;
    open = true;
    ui.host.classList.add('on');
    ui.host.querySelectorAll('.tabs button').forEach(function (x) {
      x.setAttribute('aria-selected', x.getAttribute('data-tab') === tab ? 'true' : 'false');
    });
    render();
    document.dispatchEvent(new CustomEvent('rc-inbox-panel-state', { detail: { open: true, tab: tab } }));
  }
  function close() {
    if (!ui) return;
    open = false;
    ui.host.classList.remove('on');
    document.dispatchEvent(new CustomEvent('rc-inbox-panel-state', { detail: { open: false } }));
  }
  function toggle() { return open ? close() : openPanel(); }
  /* Tombol Award/trofi di HUD asli membuka daftar pencapaian. */
  function openAwards() { return openPanel('ribbon'); }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && open) close();
  });
  setInterval(function () { if (open) render(); }, 1500);
  document.addEventListener('rc-sim-ready', function () { syncBadge(); if (open) render(); });

  window.RC_INBOX = {
    open: openPanel, close: close, toggle: toggle, awards: awards, openAwards: openAwards,
    isOpen: function () { return open; }, render: render, syncBadge: syncBadge
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncBadge, { once: true });
  else setTimeout(syncBadge, 0);
})();
