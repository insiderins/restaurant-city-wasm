/* cash-shop.js — port 1:1 modul cash shop asli (`_js_rc_cash_shop.js`).
 *
 * Sumber: original/bundle-capture/_js_rc_cash_shop.js_v_d910edd0a2 +
 *         original/bundle-capture/_css_rc_cash.css_v_378eae6427 +
 *         config `#rc-cash-cfg` (original/bundle-capture/_play).
 *
 * Kontrak server yang dipertahankan persis (bukan karangan):
 *   GET  /api/cash/tienda                      -> { user, packs[], min, max,
 *                                                 cash_per_usd, coins_per_usd,
 *                                                 custom_gifts[] }
 *   POST /api/cash/checkout        {amount}    -> { approve_url }
 *   POST /api/cash/orden/:id/captura           -> receipt {delivered,...}
 *   GET  /api/cash/orden/:id/estado?ref=       -> { delivered }
 *
 * Di repo remake tidak ada backend cash (dan memang tidak boleh ada pembayaran
 * uang nyata), jadi default `tienda:false` seperti capture asli: tombol tab
 * Cash memanggil fallback jujur. Logikanya tetap lengkap dan bisa diuji dengan
 * menyuntik config lewat RC_CASH.setShop({...}) atau route mock di checker.
 */
(function () {
  'use strict';
  if (window.RC_CASH) return;

  var node = document.getElementById('rc-cash-cfg');
  // default `tienda:false` = kondisi capture asli (tanpa backend pembayaran):
  // modul tidak pernah mengarang katalognya sendiri.
  var cfg = { tienda: false };
  try {
    if (node) cfg = Object.assign(cfg, JSON.parse(node.textContent || '{}') || {});
  } catch (e) { /* config rusak -> tetap offline */ }

  var DEFAULT_TEXTS = {
    title: 'Toko Cash', loading: 'Memuat…', close: 'Tutup',
    account: 'Akun: @{user}', account_hint: 'Saldo cash dipakai untuk item premium.',
    packs_title: 'Paket cash', price: 'USD {usd}', plus_cash: '+{cash} cash',
    plus_coins: '+{coins} koin', items_one: '1 item bonus', items: '{n} item bonus',
    custom: 'Nominal lain (USD)', custom_hint: 'Min {min} · maks {max} · 1 USD = {rate} cash',
    summary: 'Bayar USD {usd} → {what}', what_pack: 'paket {pack}: +{cash} cash, +{coins} koin, {items} item',
    what_cash: '+{cash} cash, +{coins} koin', what_cash_gift: '+{cash} cash, +{coins} koin, bonus {unit}',
    choose: 'Pilih paket atau isi nominal dulu.', pay_btn: 'Bayar', ticket_btn: 'Punya kode?',
    ticket_note: 'Pembayaran diproses server; remake offline tidak mengirim uang.',
    redirecting: 'Mengalihkan ke penyedia pembayaran…', cancelled: 'Pembayaran dibatalkan.',
    done_title: 'Pembayaran diterima', done_text: 'Masuk: {what}',
    pending_text: 'Pembayaran sedang dikonfirmasi…', reference: 'Referensi: {ref}',
    again: 'Beli lagi', confirming: 'Mengonfirmasi pembayaran…',
    err_server: 'Server pembayaran tidak tersedia.', err_rate: 'Terlalu sering, coba lagi nanti.',
    err_blocked: 'Akun diblokir dari pembelian.', err_declined: 'Kartu ditolak.',
    err_not_approved: 'Pembayaran belum disetujui.', err_expired: 'Order kedaluwarsa.',
    err_capture: 'Gagal mengonfirmasi pembayaran.', err_amount: 'Nominal harus {min}–{max} USD.',
    offline: 'Toko cash butuh server /api/cash (katalog & harga dihitung server). Offline: tidak ada transaksi.',
    offline_local: 'Server cash tidak tersedia. Menampilkan katalog lokal {total} item ({cash} berharga cash) dari data asli; pembelian butuh server.',
    cash_item_price: '{cash} cash · {cost} koin',
  };
  var texts = Object.assign({}, DEFAULT_TEXTS, cfg.textos || {});

  var API = '/api/cash';
  var ERR = {
    amount_min: 'err_amount', amount_max: 'err_amount', amount_invalid: 'err_amount',
    rate_limited: 'err_rate', user_blocked: 'err_blocked', user_unknown: 'err_blocked',
    declined: 'err_declined', not_approved: 'err_not_approved',
    order_expired: 'err_expired', order_unknown: 'err_expired',
  };

  var ui = { dialog: null, body: null, title: null, shop: null, packId: '', amount: '',
    busy: false, fallback: null, local: null, cards: [], pay: null, status: null, summary: null, custom: null };
  var stats = { opens: 0, loads: 0, checkouts: 0, errors: 0, lastError: '', lastSummary: '' };

  function t(key, vars) {
    var text = texts[key];
    if (text === undefined) return key;
    return String(text).replace(/\{(\w+)\}/g, function (all, name) {
      return vars && vars[name] !== undefined ? String(vars[name]) : all;
    });
  }
  function el(tag, className, text) {
    var item = document.createElement(tag);
    if (className) item.className = className;
    if (text !== undefined) item.textContent = text;
    return item;
  }
  function usd(value) {
    var n = Number(value);
    return Number.isFinite(n) ? (Number.isInteger(n) ? String(n) : n.toFixed(2)) : String(value);
  }
  function api(method, path, body) {
    var headers = { Accept: 'application/json' };
    if (cfg.csrf) headers['X-CSRF-Token'] = cfg.csrf;
    var init = { method: method, headers: headers, credentials: 'same-origin', cache: 'no-store' };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    return fetch(API + path, init).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok || data.success === false) {
          var err = new Error(data.code || 'http_' + response.status);
          err.code = data.code || 'http_' + response.status;
          throw err;
        }
        return data;
      });
    }, function () {
      var err = new Error('offline');
      err.code = 'offline';
      throw err;
    });
  }
  function errorText(code) {
    var key = ERR[code];
    if (code === 'offline') return t('offline');
    if (key === 'err_amount') return t(key, { min: ui.shop ? usd(ui.shop.min) : '3', max: ui.shop ? usd(ui.shop.max) : '10000' });
    return t(key || 'err_server');
  }
  function setStatus(text, kind) {
    if (!ui.status) return;
    ui.status.textContent = text || '';
    ui.status.className = 'rcc-status' + (kind ? ' ' + kind : '');
  }
  function giftFor(amount) {
    var value = Number(amount), chosen = null;
    ((ui.shop && ui.shop.custom_gifts) || []).forEach(function (gift) {
      if (Number.isFinite(value) && value + 1e-9 >= Number(gift.min_usd)) chosen = gift;
    });
    return chosen;
  }
  function selectedPack() {
    return ui.shop && ui.packId
      ? ui.shop.packs.filter(function (p) { return p.id === ui.packId; })[0] || null : null;
  }
  function validAmount() {
    if (!ui.shop) return '';
    var value = Number(ui.amount);
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(String(ui.amount)) || !Number.isFinite(value)) return '';
    if (value < Number(ui.shop.min) || value > Number(ui.shop.max)) return '';
    return value.toFixed(2);
  }
  function whatText(amount, pack, cash, coins) {
    if (pack) {
      var count = (pack.items || []).reduce(function (sum, item) { return sum + (item.n || 1); }, 0);
      return t('what_pack', { pack: pack.name, cash: pack.cash, coins: pack.coins, items: count });
    }
    var gift = giftFor(amount);
    if (!gift) return t('what_cash', { cash: cash, coins: coins });
    return t('what_cash_gift', { cash: cash, coins: coins,
      unit: (gift.n > 1 ? gift.n + ' x ' : '') + gift.name });
  }
  function summaryText() {
    var amount = validAmount();
    if (!amount) return t('choose');
    var pack = selectedPack();
    var cash = Math.floor(Number(amount) * (ui.shop.cash_per_usd || 0) + 1e-9);
    var coins = Math.floor(Number(amount) * (ui.shop.coins_per_usd || 0) + 1e-9);
    stats.lastSummary = amount;
    return t('summary', { usd: usd(amount), what: whatText(amount, pack, cash, coins) });
  }

  /* ---------- CSS asli (diport dari _css_rc_cash.css) ---------- */
  function installCss() {
    if (document.getElementById('rcc-css')) return;
    var css = [
      '.rcc-dialog{width:min(640px,94vw);max-height:90vh;padding:0;border:0;border-radius:10px;',
      'background:#f3f6f9;color:#223;font:15px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;overflow:auto}',
      '.rcc-dialog::backdrop{background:rgba(10,25,38,.62)}',
      '.rcc-in{padding:16px 18px 18px}',
      '.rcc-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}',
      '.rcc-bar h2{margin:0;font-size:1.15rem}',
      '.rcc-x{border:0;border-radius:6px;background:#5c7388;color:#fff;padding:5px 11px;font:600 13px/1 inherit;cursor:pointer}',
      '.rcc-x:hover,.rcc-x:focus{background:#6f8aa3;outline:2px solid #143f5c}',
      '.rcc-user{margin:6px 0 10px;padding:8px 10px;background:#e3effa;border-radius:8px}',
      '.rcc-user small{display:block;color:#456}',
      '.rcc-packs{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:8px 0}',
      '.rcc-pack{display:flex;flex-direction:column;gap:2px;padding:10px;border:2px solid #c3d0dc;border-radius:10px;',
      'background:#fff;color:#223;text-align:left;cursor:pointer;font:inherit}',
      '.rcc-pack[aria-pressed=true]{border-color:#f08a24;background:#fff6e6}',
      '.rcc-pack:hover,.rcc-pack:focus{border-color:#f08a24;outline:none}',
      '.rcc-pack .name{font-weight:700}.rcc-pack .price{font-size:1.1rem;color:#0b5a99}',
      '.rcc-pack .more{font-size:.85rem;color:#456}',
      '.rcc-custom{margin:10px 0}.rcc-custom label{display:block;font-size:.9rem;margin-bottom:3px}',
      '.rcc-custom input{width:100%;box-sizing:border-box;padding:8px;border:1px solid #99a;border-radius:6px;font:inherit}',
      '.rcc-custom small{display:block;margin-top:3px;color:#456}',
      '.rcc-summary{margin:10px 0;font-weight:600}',
      '.rcc-status{min-height:1.2em;margin:6px 0;color:#456}.rcc-status.error{color:#9a1a12}',
      '.rcc-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}',
      '.rcc-btn{border:0;border-radius:8px;padding:9px 16px;background:#f08a24;color:#fff;font:600 15px/1 inherit;cursor:pointer}',
      '.rcc-btn.alt{background:#5c7388}.rcc-btn:disabled{opacity:.55;cursor:default}',
      '.rcc-done h3{margin:4px 0 6px}.rcc-ref{font-size:.85rem;color:#456}',
      '.rcc-note{margin:4px 0 10px;padding:8px 10px;background:#fdf0dc;border-radius:8px;color:#6b4a12}',
      '.rcc-local-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px}',
      '.rcc-local-item{display:flex;justify-content:space-between;gap:10px;padding:8px 10px;background:#fff;',
      'border:1px solid #c3d0dc;border-radius:8px;font-size:.92rem}',
      '.rcc-local-name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rcc-local-price{color:#0b5a99;font-variant-numeric:tabular-nums;white-space:nowrap}',
    ].join('');
    var style = document.createElement('style');
    style.id = 'rcc-css';
    style.textContent = css;
    document.head.appendChild(style);
  }

  function build() {
    if (ui.dialog) return;
    installCss();
    var dialog = el('dialog', 'rcc-dialog');
    dialog.setAttribute('aria-labelledby', 'rcc-title');
    var inner = el('div', 'rcc-in');
    var bar = el('div', 'rcc-bar');
    ui.title = el('h2', '', t('title'));
    ui.title.id = 'rcc-title';
    var close = el('button', 'rcc-x', t('close'));
    close.type = 'button';
    close.addEventListener('click', function () { if (dialog.open) dialog.close(); });
    bar.appendChild(ui.title);
    bar.appendChild(close);
    ui.body = el('div', 'rcc-body');
    inner.appendChild(bar);
    inner.appendChild(ui.body);
    dialog.appendChild(inner);
    dialog.addEventListener('mousedown', function (event) { if (event.target === dialog) dialog.close(); });
    ['keydown', 'keyup', 'keypress'].forEach(function (type) {
      dialog.addEventListener(type, function (event) { event.stopPropagation(); });
    });
    document.body.appendChild(dialog);
    ui.dialog = dialog;
  }

  function show() { build(); if (!ui.dialog.open) ui.dialog.showModal(); }

  function refresh() {
    ui.cards.forEach(function (card) {
      card.setAttribute('aria-pressed', card.getAttribute('data-pack') === ui.packId ? 'true' : 'false');
    });
    if (ui.summary) ui.summary.textContent = summaryText();
    if (ui.pay) ui.pay.disabled = !validAmount() || ui.busy;
  }

  function pick(pack) {
    ui.packId = pack.id;
    ui.amount = String(pack.usd);
    if (ui.custom) ui.custom.value = ui.amount;
    setStatus('');
    refresh();
  }

  function render() {
    var shop = ui.shop;
    ui.cards = [];
    var user = el('div', 'rcc-user');
    user.appendChild(el('strong', '', t('account', { user: shop.user })));
    user.appendChild(el('small', '', t('account_hint')));
    var grid = el('div', 'rcc-packs');
    (shop.packs || []).forEach(function (pack) {
      var card = el('button', 'rcc-pack');
      card.type = 'button';
      card.setAttribute('data-pack', pack.id);
      card.setAttribute('aria-pressed', 'false');
      card.appendChild(el('span', 'name', pack.name));
      card.appendChild(el('span', 'price', t('price', { usd: usd(pack.usd) })));
      card.appendChild(el('span', 'more', t('plus_cash', { cash: pack.cash })));
      if (pack.coins) card.appendChild(el('span', 'more', t('plus_coins', { coins: pack.coins })));
      var count = (pack.items || []).reduce(function (sum, item) { return sum + (item.n || 1); }, 0);
      if (count) card.appendChild(el('span', 'more', count === 1 ? t('items_one') : t('items', { n: count })));
      card.addEventListener('click', function () { pick(pack); });
      ui.cards.push(card);
      grid.appendChild(card);
    });
    var custom = el('div', 'rcc-custom');
    var label = el('label', '', t('custom'));
    label.setAttribute('for', 'rcc-custom');
    ui.custom = el('input');
    ui.custom.id = 'rcc-custom';
    ui.custom.type = 'number';
    ui.custom.setAttribute('inputmode', 'decimal');
    ui.custom.min = shop.min;
    ui.custom.max = shop.max;
    ui.custom.step = '0.01';
    ui.custom.addEventListener('input', function () {
      ui.packId = '';
      ui.amount = ui.custom.value.trim();
      var match = (ui.shop.packs || []).filter(function (p) { return Number(p.usd) === Number(ui.amount); })[0];
      if (match) ui.packId = match.id;
      setStatus('');
      refresh();
    });
    custom.appendChild(label);
    custom.appendChild(ui.custom);
    custom.appendChild(el('small', '', t('custom_hint', {
      min: usd(shop.min), max: usd(shop.max), rate: shop.cash_per_usd })));
    ui.summary = el('p', 'rcc-summary');
    ui.summary.setAttribute('aria-live', 'polite');
    ui.status = el('p', 'rcc-status');
    ui.status.setAttribute('role', 'status');
    ui.pay = el('button', 'rcc-btn', t('pay_btn'));
    ui.pay.type = 'button';
    ui.pay.addEventListener('click', startCheckout);
    var actions = el('div', 'rcc-actions');
    actions.appendChild(ui.pay);
    ui.body.replaceChildren(el('h3', '', t('packs_title')), user, grid, custom,
      ui.summary, ui.status, actions, el('p', 'rcc-ref', t('ticket_note')));
    var first = (shop.packs || []).filter(function (p) { return p.id === ui.packId; })[0]
      || (shop.packs || [])[1] || (shop.packs || [])[0];
    if (first) pick(first); else refresh();
  }

  function startCheckout() {
    var amount = validAmount();
    if (!amount) { setStatus(t('choose'), 'error'); return; }
    ui.busy = true;
    if (ui.pay) ui.pay.disabled = true;
    setStatus(t('redirecting'));
    api('POST', '/checkout', { amount: amount }).then(function (data) {
      stats.checkouts++;
      if (data && data.approve_url) window.location.assign(data.approve_url);
      else { ui.busy = false; refresh(); setStatus(t('err_server'), 'error'); }
    }, function (error) {
      ui.busy = false;
      stats.errors++;
      stats.lastError = error.code || 'error';
      if (ui.pay) ui.pay.disabled = !validAmount();
      setStatus(errorText(error.code), 'error');
    });
  }

  function done(receipt) {
    var shop = ui.shop;
    var pack = shop ? (shop.packs || []).filter(function (p) { return p.id === receipt.pack_id; })[0] : null;
    var cash = Number(receipt.cash || 0);
    var coins = receipt.amount && shop ? Math.floor(Number(receipt.amount) * (shop.coins_per_usd || 0) + 1e-9) : 0;
    var what = whatText(receipt.amount, pack, cash, coins);
    var again = el('button', 'rcc-btn', t('again'));
    again.type = 'button';
    again.addEventListener('click', function () { if (ui.shop) render(); });
    var close = el('button', 'rcc-btn alt', t('close'));
    close.type = 'button';
    close.addEventListener('click', function () { if (ui.dialog.open) ui.dialog.close(); });
    var box = el('div', 'rcc-done');
    box.appendChild(el('h3', '', t('done_title')));
    var text = el('p', '', receipt.delivered ? t('done_text', { what: what }) : t('pending_text'));
    box.appendChild(text);
    if (receipt.reference) box.appendChild(el('p', 'rcc-ref', t('reference', { ref: receipt.reference })));
    var actions = el('div', 'rcc-actions');
    actions.appendChild(again);
    actions.appendChild(close);
    ui.body.replaceChildren(box, actions);
    if (!receipt.delivered && receipt.reference) poll(receipt, text, what, 0);
  }

  function poll(receipt, text, what, attempt) {
    if (attempt >= 20 || !ui.dialog || !ui.dialog.open) return;
    window.setTimeout(function () {
      api('GET', '/orden/' + encodeURIComponent(receipt.order) + '/estado?ref=' + encodeURIComponent(receipt.reference))
        .then(function (data) {
          if (data.delivered) text.textContent = t('done_text', { what: what });
          else poll(receipt, text, what, attempt + 1);
        }, function () {});
    }, 2000);
  }

  function capture(orderId) {
    setStatus(t('confirming'));
    return api('POST', '/orden/' + encodeURIComponent(orderId) + '/captura').then(function (data) {
      data.order = orderId;
      done(data);
    }, function (error) {
      var known = ['declined', 'not_approved', 'order_expired', 'order_unknown'].indexOf(error.code) !== -1;
      setStatus(known ? errorText(error.code) : t('err_capture'), 'error');
    });
  }

  function loadShop() {
    if (ui.shop) return Promise.resolve(ui.shop);
    return api('GET', '/tienda').then(function (data) {
      if (!data.packs || !data.packs.length) throw new Error('empty');
      stats.loads++;
      ui.shop = data;
      return data;
    });
  }

  /* ---- katalog lokal (fallback offline) -------------------------------
   * Harga & isi toko tetap milik server (/api/cash/tienda). Kalau server tidak
   * ada, remake memakai `assets/cash-catalog.json` hasil ekstraksi
   * `original/bundle-capture/_restaurant.bin` (637 item, 23 di antaranya
   * berharga Playfish cash) supaya daftar & harga tidak dikarang di kode.
   * Tidak ada transaksi offline: tombol bayar tetap butuh server. */
  function loadLocalCatalog() {
    if (ui.local) return Promise.resolve(ui.local);
    return fetch('assets/cash-catalog.json', { cache: 'no-store' }).then(function (response) {
      if (!response.ok) throw new Error('catalog_' + response.status);
      return response.json();
    }).then(function (data) {
      var items = [];
      (data.groups || []).forEach(function (group) {
        (group.items || []).forEach(function (item) {
          if (item.currency !== 'cash') return;
          items.push({ id: item.id, name: item.name, className: item.className,
            cost: item.cost, cash: item.cash, group: group.name || group.buttonName });
        });
      });
      ui.local = { total: data.total || 0, cash: items.length, items: items };
      return ui.local;
    });
  }

  function renderLocal(catalog) {
    ui.body.replaceChildren();
    var intro = el('p', 'rcc-note', t('offline_local', { total: catalog.total, cash: catalog.cash }));
    ui.body.appendChild(intro);
    var list = el('div', 'rcc-local-list');
    catalog.items.forEach(function (item) {
      var row = el('div', 'rcc-local-item');
      row.appendChild(el('span', 'rcc-local-name', item.name || item.className || String(item.id)));
      row.appendChild(el('span', 'rcc-local-price', t('cash_item_price', { cash: item.cash, cost: item.cost || 0 })));
      list.appendChild(row);
    });
    ui.body.appendChild(list);
    // renderLocal mengganti seluruh isi body, jadi node status lama sudah lepas;
    // bikin ulang supaya pesan offline benar-benar terlihat di dialog.
    ui.status = el('p', 'rcc-status error', t('offline_local', { total: catalog.total, cash: catalog.cash }));
    ui.body.insertBefore(ui.status, list);
  }

  /* fallback = yang dijalankan saat config `tienda:false` (persis modul asli) */
  function open(fallback) {
    stats.opens++;
    if (typeof fallback === 'function') ui.fallback = fallback;
    if (!cfg.tienda && !window.RC_CASH_FORCE_OPEN) {
      if (ui.fallback) ui.fallback();
      return Promise.resolve(false);
    }
    show();
    ui.title.textContent = t('title');
    var status = el('p', 'rcc-status', t('loading'));
    ui.body.replaceChildren(status);
    ui.status = status;
    return loadShop().then(function () { render(); return true; }, function (error) {
      stats.errors++;
      stats.lastError = error.code || 'offline';
      // Semua kegagalan server (offline / 404 / 5xx): jangan tutup panel,
      // tampilkan katalog + harga hasil ekstraksi data asli. Transaksi tetap
      // ditolak karena tidak ada server pembayaran.
      return loadLocalCatalog().then(function (catalog) {
        stats.localItems = catalog.items.length;
        renderLocal(catalog);
        if (ui.fallback) ui.fallback(error);
        return false;
      }, function () {
        if (ui.dialog.open) ui.dialog.close();
        if (ui.fallback) ui.fallback(error);
        return false;
      });
    });
  }

  function setShop(shop) { ui.shop = shop || null; return ui.shop; }

  window.RC_CASH = {
    open: open,
    close: function () { if (ui.dialog && ui.dialog.open) ui.dialog.close(); },
    select: function (id) {
      var pack = (ui.shop && (ui.shop.packs || []).filter(function (p) { return p.id === id; })[0]) || null;
      if (pack) pick(pack);
      return !!pack;
    },
    setShop: setShop,
    shop: function () { return ui.shop; },
    catalog: function () { return ui.local; },
    loadCatalog: function () { return loadLocalCatalog(); },
    packs: function () { return (ui.shop && ui.shop.packs) || []; },
    summary: summaryText,
    validAmount: validAmount,
    submit: function () { if (!ui.busy) startCheckout(); },
    capture: capture,
    cfg: cfg,
    texts: texts,
    stats: stats,
    get dialog() { return ui.dialog; },
  };
})();
