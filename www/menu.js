/* menu.js — panel "Menu" ala Restaurant City: daftar piring yang dijual.
 *
 * Sumber data nyata:
 *   RRC.REC           107 resep asli  [nama, [[bahan, qty]], tier]
 *   RRC.LV            tabel level     row[4] = jumlah slot menu (numDishes)
 *   RC_SIM.sim.state  recipes{nama:level}, menu[nama], ingredients{nama:qty}
 *
 * Aturan (mengikuti sim):
 *   - hanya resep dengan level>0 yang bisa masuk menu
 *   - jumlah piring aktif dibatasi menuSlots() (kolom numDishes tabel level)
 *   - pelanggan memesan acak dari menu aktif (Simulation#pickRecipe)
 *   - "Naikkan" = sim.unlockRecipe(nama, bahan): level resep +1, bahan dipotong
 *     dan hadiah per piring ikut naik (10 + 5*level di Simulation#pay)
 */
(function () {
  'use strict';

  var host = null, listEl = null, headEl = null, footEl = null, searchEl = null;
  var open = false, filter = '';

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function recs() { return (window.RRC && window.RRC.REC) || []; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function css() {
    if (document.getElementById('rc-menu-style')) return;
    var st = document.createElement('style');
    st.id = 'rc-menu-style';
    st.textContent = [
      '#rc-menu-panel{position:fixed;z-index:9;right:14px;top:64px;width:min(388px,calc(100vw - 28px));',
      'max-height:min(74vh,640px);display:none;flex-direction:column;font:400 13px/1.35 system-ui,-apple-system,Segoe UI,sans-serif;',
      'color:#efe6d6;background:linear-gradient(180deg,#2a231b,#1b1712);border:1px solid #6f5a38;border-radius:14px;',
      'box-shadow:0 18px 46px #000a,inset 0 1px 0 #ffffff14;overflow:hidden}',
      '#rc-menu-panel.on{display:flex}',
      '#rc-menu-panel header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #ffffff14;background:#00000033}',
      '#rc-menu-panel h2{margin:0;font:600 13px/1 inherit;letter-spacing:.14em;text-transform:uppercase;color:#f4d9a4}',
      '#rc-menu-panel .slots{margin-left:auto;font-size:11px;color:#c9b48c}',
      '#rc-menu-panel button.close{all:unset;cursor:pointer;padding:2px 7px;border-radius:8px;color:#d9cec1}',
      '#rc-menu-panel button.close:hover{background:#ffffff14}',
      '#rc-menu-panel .search{padding:8px 12px;border-bottom:1px solid #ffffff10}',
      '#rc-menu-panel input{width:100%;box-sizing:border-box;background:#00000045;border:1px solid #ffffff1f;border-radius:9px;',
      'padding:7px 10px;color:#efe6d6;font:inherit;outline:none}',
      '#rc-menu-panel input:focus{border-color:#c8a464}',
      '#rc-menu-list{overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:6px}',
      '#rc-menu-panel .sec{font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:#9c8a6d;padding:6px 4px 2px}',
      '#rc-menu-panel .row{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:10px;background:#ffffff08;border:1px solid transparent}',
      '#rc-menu-panel .row.on{background:#c8a46416;border-color:#c8a46466}',
      '#rc-menu-panel .row .nm{flex:1;min-width:0}',
      '#rc-menu-panel .row .nm b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#rc-menu-panel .row .nm small{display:block;font-size:10.5px;color:#a99a7d}',
      '#rc-menu-panel .row .lv{font-size:11px;color:#f4d9a4;min-width:26px;text-align:right}',
      '#rc-menu-panel button.act{all:unset;cursor:pointer;padding:5px 9px;border-radius:8px;font:600 11px/1 inherit;',
      'background:#c8a464;color:#2a231b;white-space:nowrap}',
      '#rc-menu-panel button.act.ghost{background:#ffffff14;color:#efe6d6}',
      '#rc-menu-panel button.act[disabled]{opacity:.42;cursor:not-allowed}',
      '#rc-menu-panel footer{padding:8px 12px;border-top:1px solid #ffffff14;font-size:11px;color:#a99a7d;background:#00000033}',
      '#rc-menu-panel .miss{color:#e0796b}',
      '#rc-menu-panel button.bahan{all:unset;cursor:pointer;padding:4px 9px;border-radius:8px;font:600 11px/1 inherit;',
      'background:#ffffff14;color:#efe6d6}',
      '#rc-menu-panel button.bahan:hover{background:#c8a464;color:#2a231b}'
    ].join('');
    document.head.appendChild(st);
  }

  function panel() {
    if (host) return host;
    css();
    host = document.createElement('div');
    host.id = 'rc-menu-panel';
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-label', 'Menu restoran');
    host.innerHTML =
      '<header><h2>Menu</h2><span class="slots"></span>' +
      '<button type="button" class="bahan" title="Toko bahan">Bahan</button>' +
      '<button type="button" class="perabot" title="Toko furnitur">Perabot</button>' +
      '<button type="button" class="close" aria-label="Tutup">&#10005;</button></header>' +
      '<div class="search"><input type="search" placeholder="Cari piring…" aria-label="Cari piring"></div>' +
      '<div id="rc-menu-list"></div>' +
      '<footer></footer>';
    document.body.appendChild(host);
    host.querySelector('.bahan').addEventListener('click', function () {
      if (window.RC_ING_SHOP) window.RC_ING_SHOP.toggle();
      else toast('Toko bahan belum dimuat');
    });
    host.querySelector('.perabot').addEventListener('click', function () {
      if (window.RC_FURN) window.RC_FURN.toggle();
      else toast('Toko furnitur belum dimuat');
    });
    headEl = host.querySelector('.slots');
    listEl = host.querySelector('#rc-menu-list');
    footEl = host.querySelector('footer');
    searchEl = host.querySelector('input');
    host.querySelector('.close').onclick = close;
    searchEl.oninput = function () { filter = searchEl.value.trim().toLowerCase(); render(); };
    return host;
  }

  function ingText(s, ings) {
    return ings.map(function (p) {
      var have = Number(s.ingredients && s.ingredients[p[0]]) || 0;
      var need = Number(p[1]) || 1;
      return '<span class="' + (have < need ? 'miss' : '') + '">' + esc(p[0]) + ' ' + have + '/' + need + '</span>';
    }).join(' · ');
  }

  function row(s, r, inMenu, level) {
    var name = r[0], ings = r[1] || [], tier = Number(r[2]) || 1;
    var el = document.createElement('div');
    el.className = 'row' + (inMenu ? ' on' : '');
    var sub = inMenu ? ingText(s, ings) : ('bahan: ' + ingText(s, ings));
    el.innerHTML =
      '<div class="nm"><b>' + esc(name) + '</b><small>' + sub + '</small></div>' +
      '<div class="lv">Lv ' + level + '</div>' +
      '<button type="button" class="act' + (inMenu ? ' ghost' : '') + '">' + (inMenu ? 'Lepas' : 'Pakai') + '</button>' +
      '<button type="button" class="act ghost" title="Naikkan level resep (butuh bahan)">+1</button>';
    var btns = el.querySelectorAll('button');
    btns[0].onclick = function () {
      var ok = sim().setMenu(name, !inMenu);
      if (!ok && !inMenu) toast('Slot menu penuh — naikkan level restoran');
      render();
    };
    btns[1].onclick = function () {
      var ok = sim().unlockRecipe(name, ings);
      if (!ok) toast('Bahan kurang untuk menaikkan ' + name);
      render();
    };
    return el;
  }

  function lockedRow(s, r, level) {
    var name = r[0], ings = r[1] || [], tier = Number(r[2]) || 1;
    var el = document.createElement('div');
    el.className = 'row';
    el.innerHTML =
      '<div class="nm"><b>' + esc(name) + '</b><small>' + ingText(s, ings) + '</small></div>' +
      '<div class="lv">Lv ' + tier + '</div>' +
      '<button type="button" class="act"></button>';
    var btn = el.querySelector('button');
    var ready = level >= tier;
    btn.textContent = ready ? 'Buka' : 'Lv ' + tier;
    btn.disabled = !ready;
    btn.title = ready ? 'Buka resep dengan bahan di atas' : 'Butuh restoran level ' + tier;
    btn.onclick = function () {
      if (!sim().unlockRecipe(name, ings)) { toast('Bahan kurang untuk membuka ' + name); return; }
      sim().setMenu(name, true);
      render();
    };
    return el;
  }

  function toast(msg) {
    var t = document.getElementById('rc-menu-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'rc-menu-toast';
      t.style.cssText = 'position:fixed;z-index:10;left:50%;bottom:96px;transform:translateX(-50%);background:#2a231b;' +
        'color:#f4d9a4;border:1px solid #6f5a38;border-radius:10px;padding:8px 14px;font:600 12px system-ui;pointer-events:none';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { t.remove(); }, 2200);
  }

  function render() {
    var s = sim();
    if (!s || !listEl) return;
    var level = Number(s.state.level) || 1;
    var slots = typeof s.menuSlots === 'function' ? s.menuSlots() : 1;
    var menu = typeof s.menuList === 'function' ? s.menuList() : [];
    headEl.textContent = 'slot ' + menu.length + '/' + slots;

    listEl.textContent = '';
    var all = recs().filter(function (r) {
      return !filter || String(r[0]).toLowerCase().indexOf(filter) !== -1;
    });
    var active = [], unlocked = [], locked = [];
    all.forEach(function (r) {
      var lv = Number(s.state.recipes && s.state.recipes[r[0]]) || 0;
      if (menu.indexOf(r[0]) !== -1) active.push([r, lv]);
      else if (lv > 0) unlocked.push([r, lv]);
      else locked.push(r);
    });
    function sec(title) {
      var d = document.createElement('div');
      d.className = 'sec';
      d.textContent = title;
      listEl.appendChild(d);
    }
    if (active.length) { sec('Di menu (' + active.length + ')'); active.forEach(function (p) { listEl.appendChild(row(s, p[0], true, p[1])); }); }
    if (unlocked.length) { sec('Resep dimiliki'); unlocked.forEach(function (p) { listEl.appendChild(row(s, p[0], false, p[1])); }); }
    if (locked.length) { sec('Belum dibuka'); locked.forEach(function (r) { listEl.appendChild(lockedRow(s, r, level)); }); }
    if (!listEl.children.length) {
      var e = document.createElement('div');
      e.className = 'sec';
      e.textContent = 'tidak ada piring yang cocok';
      listEl.appendChild(e);
    }
    footEl.textContent = 'Pelanggan memesan acak dari menu aktif · slot naik tiap level';
  }

  function openPanel() {
    panel();
    open = true;
    host.classList.add('on');
    render();
    document.dispatchEvent(new CustomEvent('rc-menu-state', { detail: { open: true } }));
  }
  function close() {
    if (!host) return;
    open = false;
    host.classList.remove('on');
    document.dispatchEvent(new CustomEvent('rc-menu-state', { detail: { open: false } }));
  }
  function toggle() { return open ? close() : openPanel(); }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'm' || e.key === 'M') { if (!e.target || !/input|textarea/i.test(e.target.tagName || '')) toggle(); }
    else if (e.key === 'Escape' && open) close();
  });
  // perubahan state (order/level/koin) → segarkan bila panel terbuka
  document.addEventListener('rc-sim-ready', function () { if (open) render(); });
  setInterval(function () { if (open) render(); }, 1000);

  window.RC_MENU = { open: openPanel, close: close, toggle: toggle, isOpen: function () { return open; }, render: render, el: null };
})();
