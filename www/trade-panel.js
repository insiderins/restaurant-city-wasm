/* trade-panel.js — WorldTradePanel: tukar bahan lebih jadi Gourmet Points.
 *
 * Padanan asli: TradePopup (cid 2611) / TradeIcon (cid 2514) + TradeIcons (2604)
 * di library game_asset. Di bundle asli panel ini tukar-menukar dengan teman;
 * karena rpc.js masih offline, versi ini memakai bagian yang tidak butuh server:
 * menukar stok bahan milik sendiri menjadi Gourmet Points.
 *
 * Kurs diturunkan dari tabel bahan yang sudah ada (www/data.js RRC.ING), tidak dikarang:
 *   harga bahan = 10 x tier koin, dan 1 GP = tier GP untuk 1 unit bahan.
 * Jadi Tomat (tier 1) = 1 GP, Saffron (tier 5) = 5 GP.
 * Kurs ini sengaja kelipatan GP utuh karena getGourmetPoints() di sim integer
 * (gpRaw/GP_SCALE di-floor): kurs pecahan seperti 0.5 GP akan terpotong di HUD.
 *
 * Mutasi state lewat sim.tradeIngredient(name, qty, gpPerUnit) yang murni.
 */
(function () {
  'use strict';
  var K = window.RC_PANEL_KIT;
  var ui = null, open = false;
  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function ing() { return (window.RRC && window.RRC.ING) || []; }

  function tierOf(name) {
    for (var i = 0; i < ing().length; i++) if (ing()[i][0] === name) return Number(ing()[i][1]) || 1;
    return 1;
  }
  /* GP per unit = tier bahan. Selalu bilangan bulat, jadi tidak ada sisa yang
   * hilang saat ditampilkan (getGourmetPoints() integer). */
  function gpPer(name) { return tierOf(name); }

  function have(name) { var s = sim(); return s ? (Number(s.state.ingredients[name]) || 0) : 0; }

  function stock() {
    var s = sim();
    if (!s) return [];
    var src = s.state.ingredients || {};
    return Object.keys(src).map(function (n) {
      return { name: n, qty: Number(src[n]) || 0, tier: tierOf(n), gp: gpPer(n) };
    }).filter(function (r) { return r.qty > 0; })
      .sort(function (a, b) { return b.qty * b.gp - a.qty * a.gp; });
  }

  function totalGp() {
    return stock().reduce(function (a, r) { return a + r.qty * r.gp; }, 0);
  }

  function fmtGp(n) {
    var v = Math.round(Number(n) * 10) / 10;
    return (Number.isInteger(v) ? v : v.toFixed(1)) + ' GP';
  }

  function body() {
    var s = sim();
    if (!s) return '<div class="empty">Simulasi belum siap</div>';
    var list = stock();
    var h = '<div class="note">Kurs: 1 unit = tier GP (Tomat tier 1 = 1 GP, Saffron tier 5 = 5 GP). ' +
      'Total yang bisa ditukar sekarang: <b>' + fmtGp(totalGp()) + '</b>.</div>';
    if (!list.length) {
      return h + '<div class="empty">Dapur kosong. Beli bahan dulu di panel Menu &rarr; Bahan.</div>';
    }
    h += '<div class="sec">Bahan kamu — ' + list.length + ' jenis</div>';
    list.forEach(function (r) {
      var maxGp = r.qty * r.gp;
      h += '<div class="row" data-ing="' + K.esc(r.name) + '">' +
        '<span class="nm"><b>' + K.esc(r.name) + '</b><small>tier ' + r.tier + ' · ' +
        fmtGp(r.gp) + '/unit</small></span>' +
        '<span class="price">x' + r.qty + '<br><small style="color:#9c8a6d">' + fmtGp(maxGp) + '</small></span>' +
        '<button type="button" class="act ghost" data-qty="1">1</button>' +
        (r.qty >= 5 ? '<button type="button" class="act ghost" data-qty="5">5</button>' : '') +
        '<button type="button" class="act" data-qty="' + r.qty + '">Semua</button>' +
        '</div>';
    });
    return h;
  }

  function render() {
    if (!ui) return;
    ui.body.innerHTML = body();
    var s = sim();
    if (s) {
      ui.meta.textContent = fmtGp(s.getGourmetPoints()) + ' sekarang';
      ui.foot.textContent = 'Tukar bahan -> Gourmet Points. GP dipakai untuk naik level (ambang di tabel LV).';
    }
  }

  function trade(name, qty) {
    var s = sim();
    if (!s) return;
    var rate = gpPer(name);
    var before = s.getGourmetPoints();
    var got = s.tradeIngredient(name, Math.floor(Number(qty) || 0), rate);
    if (!got) {
      K.toast('Tidak bisa menukar ' + name + ' x' + qty);
      return;
    }
    render();
    K.toast('+' + fmtGp(got) + ' dari ' + name + ' x' + qty + ' (' + before + ' -> ' + s.getGourmetPoints() + ' GP)');
    document.dispatchEvent(new CustomEvent('rc-trade-done', {
      detail: { name: name, qty: Number(qty), gp: got, points: s.getGourmetPoints() }
    }));
  }

  function panel() {
    if (ui) return ui;
    ui = K.shell({ id: 'rc-trade-panel', title: 'Trade' });
    ui.host.querySelector('.close').addEventListener('click', function () { hide(); });
    ui.body.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-qty]');
      if (!b) return;
      var rowEl = b.closest('[data-ing]');
      if (!rowEl) return;
      trade(rowEl.getAttribute('data-ing'), Number(b.getAttribute('data-qty')));
    });
    return ui;
  }

  function show() {
    panel();
    render();
    ui.host.classList.add('on');
    open = true;
    document.dispatchEvent(new CustomEvent('rc-trade-panel-state', { detail: { open: true } }));
  }
  function hide() {
    if (ui) ui.host.classList.remove('on');
    open = false;
    document.dispatchEvent(new CustomEvent('rc-trade-panel-state', { detail: { open: false } }));
  }
  function toggle() { open ? hide() : show(); }

  window.RC_TRADE = {
    open: show, close: hide, toggle: toggle, isOpen: function () { return open; },
    gpPer: gpPer, totalGp: totalGp, stock: stock
  };
})();
