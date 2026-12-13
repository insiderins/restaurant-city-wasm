/* staff-panel.js — panel "Staf" ala Restaurant City.
 *
 * Memakai API sim yang sudah ada (Simulation#hire, #fire, #setRole,
 * #staffLimit, #staff). Tidak ada state sendiri selain buka/tutup.
 * Batas jumlah staf = tabel level (LV[row][3]); biaya hire default 100 koin.
 */
(function () {
  'use strict';
  var host = null, listEl = null, limitEl = null, open = false;
  var HIRE_PRICE = 100;

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function css() {
    if (document.getElementById('rc-staff-style')) return;
    var st = document.createElement('style');
    st.id = 'rc-staff-style';
    st.textContent = [
      '#rc-staff-panel{position:fixed;z-index:9;left:14px;top:64px;width:min(340px,calc(100vw - 28px));max-height:min(70vh,600px);',
      'display:none;flex-direction:column;font:400 13px/1.35 system-ui,-apple-system,Segoe UI,sans-serif;color:#efe6d6;',
      'background:linear-gradient(180deg,#1e2a24,#151b17);border:1px solid #47614f;border-radius:14px;box-shadow:0 18px 46px #000a;overflow:hidden}',
      '#rc-staff-panel.on{display:flex}',
      '#rc-staff-panel header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #ffffff14;background:#00000033}',
      '#rc-staff-panel h2{margin:0;font:600 13px/1 inherit;letter-spacing:.14em;text-transform:uppercase;color:#bfe3c8}',
      '#rc-staff-panel .lim{margin-left:auto;font-size:11px;color:#93b39d}',
      '#rc-staff-panel button.close{all:unset;cursor:pointer;padding:2px 7px;border-radius:8px}',
      '#rc-staff-panel .list{overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:6px}',
      '#rc-staff-panel .c{display:flex;align-items:center;gap:8px;padding:8px;border-radius:10px;background:#ffffff08}',
      '#rc-staff-panel .c .nm{flex:1;min-width:0}',
      '#rc-staff-panel .c .nm b{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '#rc-staff-panel .c .nm small{font-size:10.5px;color:#9fb8a6}',
      '#rc-staff-panel .bar{height:4px;border-radius:99px;background:#ffffff1a;overflow:hidden;margin-top:4px}',
      '#rc-staff-panel .bar i{display:block;height:100%;background:#7fd39b}',
      '#rc-staff-panel button.act{all:unset;cursor:pointer;padding:5px 8px;border-radius:8px;font:600 11px/1 inherit;background:#ffffff14}',
      '#rc-staff-panel button.act.on{background:#7fd39b;color:#13221a}',
      '#rc-staff-panel button.act.danger{background:#e0796b33;color:#f0b1a7}',
      '#rc-staff-panel footer{padding:9px 10px;border-top:1px solid #ffffff14;background:#00000033;display:flex;gap:6px;flex-wrap:wrap}',
      '#rc-staff-panel input,#rc-staff-panel select{background:#00000045;border:1px solid #ffffff1f;border-radius:8px;padding:6px 8px;',
      'color:#efe6d6;font:inherit;outline:none}',
      '#rc-staff-panel input{flex:1;min-width:90px}'
    ].join('');
    document.head.appendChild(st);
  }

  function panel() {
    if (host) return host;
    css();
    host = document.createElement('div');
    host.id = 'rc-staff-panel';
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-label', 'Staf');
    host.innerHTML =
      '<header><h2>Staf</h2><span class="lim"></span><button type="button" class="close" aria-label="Tutup">&#10005;</button></header>' +
      '<div class="list"></div>' +
      '<footer><input type="text" maxlength="30" placeholder="Nama staf" aria-label="Nama staf">' +
      '<select aria-label="Peran"><option value="waiter">Pelayan</option><option value="cook">Koki</option></select>' +
      '<button type="button" class="act hire">Hire</button></footer>';
    document.body.appendChild(host);
    listEl = host.querySelector('.list');
    limitEl = host.querySelector('.lim');
    host.querySelector('.close').onclick = close;
    host.querySelector('.hire').onclick = function () {
      var s = sim(); if (!s) return;
      var input = host.querySelector('input'), role = host.querySelector('select').value;
      var name = (input.value || '').trim() || (role === 'cook' ? 'Koki' : 'Pelayan');
      var res = s.hire(name, role, HIRE_PRICE);
      if (!res) {
        if (s.state.staff.length >= s.staffLimit()) notify('Batas staf level ini: ' + s.staffLimit());
        else notify('Koin kurang (butuh ' + HIRE_PRICE + ')');
        return;
      }
      input.value = '';
      render();
    };
    return host;
  }

  function notify(msg) {
    var t = document.getElementById('rc-staff-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'rc-staff-toast';
      t.style.cssText = 'position:fixed;z-index:10;left:50%;bottom:96px;transform:translateX(-50%);background:#1e2a24;color:#bfe3c8;' +
        'border:1px solid #47614f;border-radius:10px;padding:8px 14px;font:600 12px system-ui;pointer-events:none';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    clearTimeout(notify.t);
    notify.t = setTimeout(function () { t.remove(); }, 2200);
  }

  var ROLES = [['cook', 'Koki'], ['waiter', 'Pelayan'], ['rest', 'Istirahat']];

  function render() {
    var s = sim(); if (!s || !listEl) return;
    limitEl.textContent = s.state.staff.length + '/' + s.staffLimit();
    listEl.textContent = '';
    s.state.staff.forEach(function (a) {
      var el = document.createElement('div');
      el.className = 'c';
      var energy = Math.max(0, Math.min(100, Number(a.energy) || 0));
      el.innerHTML =
        '<div class="nm"><b>' + esc(a.name) + '</b><small>' + esc(a.role) + ' · energi ' + Math.round(energy) + '%' +
        '<div class="bar"><i style="width:' + energy + '%"></i></div></small></div>';
      ROLES.forEach(function (r) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'act' + (a.role === r[0] ? ' on' : '');
        b.textContent = r[1];
        b.onclick = function () { sim().setRole(a.id, r[0]); render(); };
        el.appendChild(b);
      });
      var fire = document.createElement('button');
      fire.type = 'button';
      fire.className = 'act danger';
      fire.textContent = 'Pecat';
      fire.onclick = function () {
        if (!sim().fire(a.id)) notify('Minimal satu staf harus tersisa');
        render();
      };
      el.appendChild(fire);
      listEl.appendChild(el);
    });
    if (!s.state.staff.length) {
      var e = document.createElement('div');
      e.style.cssText = 'padding:10px;color:#9fb8a6';
      e.textContent = 'belum ada staf';
      listEl.appendChild(e);
    }
  }

  function openPanel() {
    panel();
    open = true;
    host.classList.add('on');
    render();
    document.dispatchEvent(new CustomEvent('rc-staff-state', { detail: { open: true } }));
  }
  function close() {
    if (!host) return;
    open = false;
    host.classList.remove('on');
    document.dispatchEvent(new CustomEvent('rc-staff-state', { detail: { open: false } }));
  }

  setInterval(function () { if (open) render(); }, 1200);
  window.RC_STAFF_PANEL = { open: openPanel, close: close, toggle: function () { return open ? close() : openPanel(); }, isOpen: function () { return open; } };
})();
