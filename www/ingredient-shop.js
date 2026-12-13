/* ingredient-shop.js — WorldIngredientShopPopUp: beli bahan untuk upgrade resep.
 *
 * Sumber data nyata:
 *   RRC.ING               62 bahan asli [nama, tier]
 *   sim.state.coins       koin pemain
 *   sim.state.ingredients {bahan: qty} yang dipakai sim.unlockRecipe()
 *
 * Harga per unit = 10 * tier (Tomato tier 1 = 10 koin, Saffron tier 5 = 50).
 * Ini skenario harga — tabel harga pasar asli tidak ikut di artefak server
 * (sama seperti cost furnitur di scenario-sell.js). Ditandai di footer.
 *
 * Beli -> sim.buyIngredient(nama, qty, unitPrice): koin dipotong, stok naik.
 */
(function () {
  'use strict';
  var K = window.RC_PANEL_KIT;
  var ui = null, open = false, filter = '';
  var PER_TIER = 10;

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function ing() { return (window.RRC && window.RRC.ING) || []; }
  function unitPriceOf(tier) { return Math.max(1, Math.round(Number(tier) || 1)) * PER_TIER; }

  function panel() {
    if (ui) return ui;
    ui = K.shell({ id: 'rc-ing-shop', title: 'Toko Bahan' });
    ui.host.querySelector('.close').addEventListener('click', close);
    var box = K.el('div', 'search');
    box.innerHTML = '<input type="search" placeholder="Cari bahan…" aria-label="Cari bahan">';
    ui.host.insertBefore(box, ui.body);
    var inp = box.querySelector('input');
    inp.addEventListener('input', function () { filter = inp.value.toLowerCase(); render(); });
    return ui;
  }

  function buy(name, tier, qty) {
    var s = sim();
    if (!s) { K.toast('Sim belum siap'); return; }
    var price = unitPriceOf(tier);
    var cost = s.buyIngredient(name, qty, price);
    if (!cost) { K.toast('Koin tidak cukup untuk ' + qty + ' ' + name); return; }
    K.toast('+' + qty + ' ' + name + ' (-' + K.coins(cost) + ' koin)');
    render();
    document.dispatchEvent(new CustomEvent('rc-ing-shop-state', {
      detail: { name: name, qty: qty, cost: cost, have: s.state.ingredients[name] || 0 }
    }));
  }

  function row(s, entry) {
    var name = entry[0], tier = Number(entry[1]) || 1;
    var have = Number(s.state.ingredients && s.state.ingredients[name]) || 0;
    var price = unitPriceOf(tier);
    var r = K.el('div', 'row');
    r.innerHTML = '<div class="nm"><b>' + K.esc(name) + '</b><small>tier ' + tier +
      ' · punya ' + have + '</small></div><span class="price">' + K.coins(price) + '/unit</span>';
    [1, 5].forEach(function (q) {
      var b = K.el('button', 'act' + (q === 1 ? ' ghost' : ''));
      b.type = 'button';
      b.textContent = '+' + q;
      b.disabled = s.state.coins < price * q;
      b.title = q + ' ' + name + ' = ' + K.coins(price * q) + ' koin';
      b.addEventListener('click', function () { buy(name, tier, q); });
      r.appendChild(b);
    });
    return r;
  }

  function render() {
    var s = sim();
    if (!ui || !s) return;
    ui.meta.textContent = K.coins(s.state.coins) + ' koin';
    ui.body.textContent = '';
    var all = ing().filter(function (e) {
      return !filter || String(e[0]).toLowerCase().indexOf(filter) !== -1;
    }).sort(function (a, b) { return (a[1] - b[1]) || String(a[0]).localeCompare(String(b[0])); });
    if (!all.length) {
      ui.body.appendChild(K.el('div', 'empty', 'bahan tidak ditemukan'));
    } else {
      all.forEach(function (e) { ui.body.appendChild(row(s, e)); });
    }
    ui.foot.textContent = 'Harga skenario ' + PER_TIER + ' koin × tier · bahan dipakai untuk menaikkan resep';
  }

  function openPanel() {
    panel();
    open = true;
    ui.host.classList.add('on');
    render();
    document.dispatchEvent(new CustomEvent('rc-ing-shop-panel-state', { detail: { open: true } }));
  }
  function close() {
    if (!ui) return;
    open = false;
    ui.host.classList.remove('on');
    document.dispatchEvent(new CustomEvent('rc-ing-shop-panel-state', { detail: { open: false } }));
  }
  function toggle() { return open ? close() : openPanel(); }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && open) close();
  });
  setInterval(function () { if (open) render(); }, 1200);

  window.RC_ING_SHOP = {
    open: openPanel, close: close, toggle: toggle, unitPriceOf: unitPriceOf,
    isOpen: function () { return open; }, render: render
  };
})();
