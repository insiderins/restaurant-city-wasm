/* panel-kit.js — utilitas bersama untuk panel popup (Sale!, toko bahan, surat, album).
 *
 * Kenapa ada: menu.js & staff-panel.js masing-masing menulis CSS sendiri. Panel
 * baru butuh gaya yang sama persis, jadi satu tempat saja supaya tidak drift.
 *
 * Isi: css() sekali suntik, shell() untuk kerangka panel bertab, el/esc/coins/toast.
 */
(function () {
  'use strict';
  var CSS_ID = 'rc-panel-kit-style';
  var RULES = [
    '.rc-pk{position:fixed;z-index:70;right:14px;top:64px;width:min(400px,calc(100vw - 28px));max-height:min(76vh,660px);display:none;flex-direction:column;',
    'font:400 13px/1.35 system-ui,-apple-system,Segoe UI,sans-serif;color:#efe6d6;',
    'background:linear-gradient(180deg,#2a231b,#1b1712);border:1px solid #6f5a38;border-radius:14px;',
    'box-shadow:0 18px 46px #000a,inset 0 1px 0 #ffffff14;overflow:hidden}',
    '.rc-pk.on{display:flex}',
    '.rc-pk header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #ffffff14;background:#00000033}',
    '.rc-pk h2{margin:0;font:600 13px/1 inherit;letter-spacing:.14em;text-transform:uppercase;color:#f4d9a4}',
    '.rc-pk .meta{margin-left:auto;font-size:11px;color:#c9b48c;white-space:nowrap}',
    '.rc-pk button.close{all:unset;cursor:pointer;padding:2px 7px;border-radius:8px;color:#d9cec1}',
    '.rc-pk button.close:hover{background:#ffffff14}',
    '.rc-pk .tabs{display:flex;gap:6px;padding:8px 12px;border-bottom:1px solid #ffffff10}',
    '.rc-pk .tabs button{all:unset;cursor:pointer;padding:5px 10px;border-radius:8px;font:600 11px/1 inherit;background:#ffffff10;color:#d9cec1}',
    '.rc-pk .tabs button[aria-selected="true"]{background:#c8a464;color:#2a231b}',
    '.rc-pk .body{overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:6px}',
    '.rc-pk .row{display:flex;align-items:center;gap:9px;padding:7px 9px;border-radius:10px;background:#ffffff08}',
    '.rc-pk .row .nm{flex:1;min-width:0}',
    '.rc-pk .row .nm b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.rc-pk .row .nm small{display:block;font-size:10.5px;color:#a99a7d}',
    '.rc-pk .price{font-size:11.5px;color:#f4d9a4;white-space:nowrap}',
    '.rc-pk button.act{all:unset;cursor:pointer;padding:5px 9px;border-radius:8px;font:600 11px/1 inherit;background:#c8a464;color:#2a231b;white-space:nowrap}',
    '.rc-pk button.act.ghost{background:#ffffff14;color:#efe6d6}',
    '.rc-pk button.act[disabled]{opacity:.42;cursor:not-allowed}',
    '.rc-pk .sec{font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:#9c8a6d;padding:6px 4px 2px}',
    '.rc-pk footer{padding:8px 12px;border-top:1px solid #ffffff14;font-size:11px;color:#a99a7d;background:#00000033}',
    '.rc-pk .empty{padding:18px 8px;text-align:center;color:#9c8a6d;font-size:12px}',
    '.rc-pk .badge{font:600 10px/1 inherit;padding:3px 6px;border-radius:6px;background:#ffffff14;color:#c9b48c;white-space:nowrap}',
    '.rc-pk .grid2{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
    '.rc-pk .stat{padding:7px 9px;border-radius:10px;background:#ffffff08}',
    '.rc-pk .stat small{display:block;font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:#9c8a6d}',
    '.rc-pk .stat b{font:600 15px/1.25 inherit;color:#f4d9a4}',
    '.rc-pk .bar{height:7px;border-radius:99px;background:#00000055;overflow:hidden}',
    '.rc-pk .bar i{display:block;height:100%;background:linear-gradient(90deg,#c8a464,#f4d9a4);transition:width .25s ease}',
    '.rc-pk .note{padding:7px 10px;border-radius:10px;background:#00000033;border-left:2px solid #6f5a38;color:#b9a888;font-size:11px}',
    '.rc-pk .row[aria-selected="true"]{outline:1px solid #c8a464}',
    '.rc-pk .search{padding:8px 12px;border-bottom:1px solid #ffffff10}',
    '.rc-pk input{width:100%;box-sizing:border-box;background:#00000045;border:1px solid #ffffff1f;border-radius:9px;',
    'padding:7px 10px;color:#efe6d6;font:inherit;outline:none}',
    '.rc-pk input:focus{border-color:#c8a464}',
    '#rc-pk-toast{position:fixed;z-index:75;left:50%;bottom:96px;transform:translateX(-50%);background:#241d16;color:#f4d9a4;',
    'border:1px solid #6f5a38;border-radius:10px;padding:8px 14px;font:600 12px system-ui;pointer-events:none}'
  ].join('');

  function css() {
    if (document.getElementById(CSS_ID)) return;
    var st = document.createElement('style');
    st.id = CSS_ID;
    st.textContent = RULES;
    document.head.appendChild(st);
  }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function coins(n) { return Number(n || 0).toLocaleString('id-ID'); }

  function toast(msg) {
    css();
    var t = document.getElementById('rc-pk-toast');
    if (!t) { t = document.createElement('div'); t.id = 'rc-pk-toast'; document.body.appendChild(t); }
    t.textContent = msg;
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { t.remove(); }, 2200);
  }

  /* shell({id,title,tabs:[{key,label}],footer}) -> {host,meta,body,foot,tabs} */
  function shell(opts) {
    css();
    var host = el('div', 'rc-pk');
    host.id = opts.id;
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-label', opts.title);
    var h = '<header><h2>' + esc(opts.title) + '</h2><span class="meta"></span>' +
      '<button type="button" class="close" aria-label="Tutup">&#10005;</button></header>';
    if (opts.tabs && opts.tabs.length) {
      h += '<div class="tabs" role="tablist">' + opts.tabs.map(function (t, i) {
        return '<button type="button" role="tab" data-tab="' + esc(t.key) + '" aria-selected="' +
          (i === 0 ? 'true' : 'false') + '">' + esc(t.label) + '</button>';
      }).join('') + '</div>';
    }
    h += '<div class="body" role="tabpanel"></div><footer></footer>';
    host.innerHTML = h;
    document.body.appendChild(host);
    return {
      host: host,
      meta: host.querySelector('.meta'),
      body: host.querySelector('.body'),
      foot: host.querySelector('footer'),
      tabs: host.querySelector('.tabs')
    };
  }

  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var open = document.querySelectorAll('.rc-pk.on');
    for (var i = open.length - 1; i >= 0; i--) {
      var btn = open[i].querySelector('button.close');
      if (btn) btn.click();
    }
  });
  window.RC_PANEL_KIT = { css: css, el: el, esc: esc, coins: coins, toast: toast, shell: shell };
})();
