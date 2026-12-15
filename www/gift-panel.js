/* gift-panel.js — SendGift (WorldMailCoinBagPopUp): kirim hadiah ke tetangga.
 *
 * Kenapa ada: toolbar asli punya tombol hadiah (ButtonIngredientGift.png) yang
 * di remake masih aria-disabled. Aslinya hadiah dikirim ke teman lewat server;
 * di remake tidak ada server teman, jadi daftar tetangga di sini lokal dan
 * jujur disebut begitu di panel.
 *
 * Biaya kirim = konstanta asli SEND_GIFT (5 GP) dari bundle @2067166; hadiahnya
 * 1 unit bahan dari stok sendiri. Semua mutasi lewat sim.sendGift supaya
 * teruji headless (state.gifts).
 */
(function () {
  'use strict';
  var K = window.RC_PANEL_KIT;
  var COST = 5;                       // SEND_GIFT
  var NEIGHBORS = ['Chef Marta', 'Budi Santoso', 'Sari Kitchen'];
  var ui = null, open = false, to = NEIGHBORS[0], item = null, sent = 0, lastErr = '';

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function state() { return sim() ? sim().state : null; }
  function gp() { return sim() ? sim().getGourmetPoints() : 0; }
  function stock() {
    var s = state();
    if (!s || !s.ingredients) return [];
    return Object.keys(s.ingredients).filter(function (n) { return s.ingredients[n] > 0; })
      .sort(function (a, b) { return s.ingredients[b] - s.ingredients[a] || a.localeCompare(b); });
  }

  function rows() {
    var have = stock(), s = state();
    var html = '<div class="sec">Tetangga</div>';
    html += NEIGHBORS.map(function (n) {
      return '<div class="row" data-to="' + K.esc(n) + '" aria-selected="' + (n === to) + '">' +
        '<span class="nm"><b>' + K.esc(n) + '</b><small>tetangga lokal</small></span>' +
        '<span class="badge">' + (n === to ? 'dipilih' : 'pilih') + '</span></div>';
    }).join('');
    html += '<div class="sec">Hadiah (1 unit bahan)</div>';
    if (!have.length) {
      html += '<div class="empty">Stok bahan kosong — masak atau beli bahan dulu.</div>';
    } else {
      html += have.slice(0, 12).map(function (n) {
        return '<div class="row" data-item="' + K.esc(n) + '" aria-selected="' + (n === item) + '">' +
          '<span class="nm"><b>' + K.esc(n) + '</b><small>stok ' + s.ingredients[n] + '</small></span>' +
          '<span class="badge">' + (n === item ? 'dipilih' : 'kirim') + '</span></div>';
      }).join('');
    }
    return html;
  }

  function refresh() {
    if (!ui) return;
    var s = state();
    ui.body.innerHTML = rows();
    var ok = !!(item && to && s && s.ingredients[item] > 0 && gp() >= COST);
    ui.body.innerHTML += '<div class="row"><button type="button" class="act" data-a="send"' +
      (ok ? '' : ' disabled') + '>Kirim · ' + COST + ' GP</button></div>';
    ui.meta.textContent = gp() + ' GP';
    var g = (s && Array.isArray(s.gifts)) ? s.gifts.length : 0;
    ui.foot.textContent = 'Terkirim ' + sent + ' · tercatat ' + g + ' hadiah · ' +
      (lastErr ? 'terakhir ditolak: ' + lastErr : 'biaya ' + COST + ' GP per hadiah (SEND_GIFT)');
    document.dispatchEvent(new CustomEvent('rc-gift-panel-state', {
      detail: { open: open, to: to, item: item, sent: sent, gp: gp(), gifts: g }
    }));
    window.__giftStats = { open: open, to: to, item: item, sent: sent, gp: gp(), gifts: g, lastErr: lastErr };
  }

  function build() {
    var s = K.shell({
      id: 'rc-gift-panel', title: 'Kirim Hadiah',
      footer: 'Daftar tetangga lokal: remake offline tidak punya server teman.'
    });
    s.host.querySelector('.close').addEventListener('click', closePanel);
    s.body.addEventListener('click', function (e) {
      var r = e.target.closest('[data-to]');
      if (r) { to = r.getAttribute('data-to'); refresh(); return; }
      var it = e.target.closest('[data-item]');
      if (it) { item = it.getAttribute('data-item'); refresh(); return; }
      if (e.target.closest('[data-a="send"]')) send();
    });
    return s;
  }

  function send() {
    var S = sim();
    if (!S) return false;
    var res = S.sendGift(to, item);
    if (!res || !res.ok) {
      lastErr = (res && res.reason) || 'gagal';
      K.toast('Ditolak: ' + lastErr);
      refresh();
      return false;
    }
    lastErr = '';
    sent++;
    window.RC_AUDIO && window.RC_AUDIO.play && window.RC_AUDIO.play('SfxCash');
    K.toast('Hadiah terkirim ke ' + to + ' (-' + COST + ' GP)');
    window.RC_SIM && window.RC_SIM.save && window.RC_SIM.save();
    refresh();
    return true;
  }

  function openPanel() {
    if (!ui) ui = build();
    open = true;
    ui.host.classList.add('on');
    refresh();
    return true;
  }
  function closePanel() {
    open = false;
    if (ui) ui.host.classList.remove('on');
    if (ui) ui.foot.textContent = ui.foot.textContent;
    document.dispatchEvent(new CustomEvent('rc-gift-panel-state', { detail: { open: false } }));
    window.__giftStats = window.__giftStats || {};
    window.__giftStats.open = false;
  }
  function toggle() { return open ? (closePanel(), false) : openPanel(); }
  function isOpen() { return open; }

  window.RC_GIFT = {
    COST: COST, NEIGHBORS: NEIGHBORS.slice(),
    open: openPanel, close: closePanel, toggle: toggle, isOpen: isOpen,
    pick: function (n, i) { if (n != null) to = n; if (i != null) item = i; if (open) refresh(); },
    send: function (n, i) { if (n != null) to = n; if (i != null) item = i; return send(); },
    stats: function () { return { sent: sent, to: to, item: item, gp: gp(), lastErr: lastErr }; }
  };
})();
