/* sell-panel.js — WorldSellItemPopUp: tombol "Sale!" toolbar (data-act="sale").
 *
 * Sumber data nyata:
 *   sim.state.items[]      furnitur terpasang
 *   sim.state.inventory[]  furnitur di gudang
 *   RC_SCENARIO_SELL       harga = floor(cost/3), +2 GP per item (angka asli)
 *
 * Alurnya mengikuti bundle asli: pilih item -> tombol SellItem (cid 130) ->
 * sim.sellItem(id, harga) + sim.addGourmetPoints(2).
 *
 * Kalau skenario dimatikan (?scenario=off) panel tetap terbuka tapi tombol
 * jual mati dan footer menjelaskan alasannya — tidak ada harga karangan.
 */
(function () {
  'use strict';
  var K = window.RC_PANEL_KIT;
  var ui = null, open = false, tab = 'items';

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function sc() { return window.RC_SCENARIO_SELL; }
  function price(name) {
    var s = sc();
    return s && s.enabled && typeof s.sellPrice === 'function' ? s.sellPrice(name) : 0;
  }
  function gp() {
    var s = sc();
    return s && s.enabled ? Number(s.gpPerItem) || 0 : 0;
  }

  function panel() {
    if (ui) return ui;
    ui = K.shell({
      id: 'rc-sell-panel',
      title: 'Sale!',
      tabs: [{ key: 'items', label: 'Terpasang' }, { key: 'inv', label: 'Gudang' }]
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

  function sell(id, name) {
    var s = sim();
    if (!s) { K.toast('Sim belum siap'); return; }
    var p = price(name);
    if (!p) { K.toast('Harga jual tidak tersedia (skenario mati)'); return; }
    var got = s.sellItem(id, p);
    if (!got) { K.toast('Item tidak ditemukan'); return; }
    var g = gp();
    if (g) s.addGourmetPoints(g);
    K.toast(name + ' terjual: +' + K.coins(got) + ' koin' + (g ? ' +' + g + ' GP' : ''));
    render();
    document.dispatchEvent(new CustomEvent('rc-sell-state', {
      detail: { sold: name, price: got, gp: g, coins: s.state.coins }
    }));
  }

  function row(item) {
    var p = price(item.name), g = gp();
    var r = K.el('div', 'row');
    r.innerHTML = '<div class="nm"><b>' + K.esc(item.name) + '</b><small>#' + item.id +
      ' · ' + (item.rotation ? 'rot' + item.rotation : 'rot0') + '</small></div>' +
      '<span class="price">' + (p ? K.coins(p) + ' koin' : '—') + '</span>';
    var b = K.el('button', 'act');
    b.type = 'button';
    b.textContent = 'Jual';
    b.disabled = !p;
    b.title = p ? 'Jual + ' + K.coins(p) + ' koin' + (g ? ' +' + g + ' GP' : '') : 'Harga tidak tersedia';
    b.addEventListener('click', function () { sell(item.id, item.name); });
    r.appendChild(b);
    return r;
  }

  function render() {
    var s = sim();
    if (!ui || !s) return;
    var st = s.state;
    var list = tab === 'items' ? (st.items || []) : (st.inventory || []);
    var total = list.reduce(function (a, i) { return a + price(i.name); }, 0);
    ui.meta.textContent = K.coins(st.coins) + ' koin';
    ui.body.textContent = '';
    if (!list.length) {
      ui.body.appendChild(K.el('div', 'empty', tab === 'items'
        ? 'Tidak ada furnitur terpasang.'
        : 'Gudang kosong. Furnitur yang disimpan muncul di sini.'));
    } else {
      list.forEach(function (i) { ui.body.appendChild(row(i)); });
      var sum = K.el('div', 'sec');
      sum.textContent = 'total nilai jual: ' + K.coins(total) + ' koin';
      ui.body.appendChild(sum);
    }
    var se = sc();
    ui.foot.innerHTML = se && se.enabled
      ? 'Harga skenario: floor(cost/3) · jual item = +' + Number(se.gpPerItem || 0) + ' GP'
      : 'Skenario harga jual mati (?scenario=off) — tombol jual nonaktif.';
  }

  function openPanel(which) {
    panel();
    if (which === 'inv' || which === 'items') tab = which;
    open = true;
    ui.host.classList.add('on');
    ui.host.querySelectorAll('.tabs button').forEach(function (x) {
      x.setAttribute('aria-selected', x.getAttribute('data-tab') === tab ? 'true' : 'false');
    });
    render();
    document.dispatchEvent(new CustomEvent('rc-sell-panel-state', { detail: { open: true } }));
  }
  function close() {
    if (!ui) return;
    open = false;
    ui.host.classList.remove('on');
    document.dispatchEvent(new CustomEvent('rc-sell-panel-state', { detail: { open: false } }));
  }
  function toggle() { return open ? close() : openPanel(); }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && open) close();
  });
  setInterval(function () { if (open) render(); }, 1200);

  window.RC_SELL_PANEL = {
    open: openPanel, close: close, toggle: toggle,
    isOpen: function () { return open; }, render: render
  };
})();
