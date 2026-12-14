/* toolbar.js — menyambungkan tombol toolbar & side button asli (index.html)
 * ke sistem yang benar-benar ada di remake.
 *
 * Terpasang (2026-12-13):
 *   menu   -> RC_MENU.toggle()            panel Menu/piring (www/menu.js)
 *   staff  -> RC_STAFF_PANEL.toggle()     hire/fire/ganti peran (sim)
 *   edit   -> RC_SHOP tab "own"           pindah/simpan furniture milik
 *   camera -> RC_PHOTO.toggle()           WorldPhotoPreviewPopUp (www/photo-panel.js)
 *   sale   -> RC_SELL_PANEL.toggle()      WorldSellItemPopUp (www/sell-panel.js)
 *   mail   -> RC_INBOX.open('mail')       surat + kantong koin (inbox-panel.js)
 *   folder -> RC_INBOX.open('album')      album pencapaian
 *   ribbon -> RC_INBOX.open('ribbon')     ribbon/pencapaian (progres)
 *   info   -> RC_INFO.toggle()            WorldInfoPopUp (www/info-panel.js)
 *   trade  -> RC_TRADE.toggle()           WorldTradePanel: bahan -> GP (www/trade-panel.js)
 *   foodking -> RC_FOODKING.toggle()      papan 20 slot ChallengeLayout (www/foodking-panel.js)
 *   gift   -> RC_GIFT.toggle()            SendGift: kirim 1 bahan ke tetangga (www/gift-panel.js)
 *
 * Semua tombol toolbar/side kini aktif — tidak ada lagi yang aria-disabled.
 */
(function () {
  'use strict';

  var MISSING = {};

  function toast(msg) {
    var t = document.getElementById('rc-tb-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'rc-tb-toast';
      t.style.cssText = 'position:fixed;z-index:11;left:50%;bottom:96px;transform:translateX(-50%);background:#241d16;color:#f4d9a4;' +
        'border:1px solid #6f5a38;border-radius:10px;padding:8px 14px;font:600 12px system-ui;pointer-events:none';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { t.remove(); }, 2000);
  }

  function shopOpen(tab) {
    if (!window.RC_SHOP) { toast('Panel item belum siap'); return; }
    Promise.resolve(window.RC_SHOP.mount()).then(function (inst) {
      if (!inst) { toast('Panel item gagal dimuat'); return; }
      window.RC_SHOP_INSTANCE = inst;
      inst.open(tab || 'own');
    }).catch(function (err) { toast('Panel item error: ' + (err && err.message || err)); });
  }

  function snapshot() {
    var cv = document.getElementById('c');
    if (!cv) { toast('Kanvas belum siap'); return; }
    try {
      var url = cv.toDataURL('image/png');
      var a = document.createElement('a');
      var d = new Date();
      var pad = function (n) { return String(n).padStart(2, '0'); };
      a.download = 'restaurant-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' +
        pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + '.png';
      a.href = url;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast('Foto restoran diunduh');
    } catch (e) {
      toast('Kanvas tidak bisa dibaca (WebGL?)');
    }
  }

  var ACT = {
    menu: function () { window.RC_MENU ? window.RC_MENU.toggle() : toast('Panel menu belum dimuat'); },
    staff: function () { window.RC_STAFF_PANEL ? window.RC_STAFF_PANEL.toggle() : toast('Panel staf belum dimuat'); },
    edit: function () { shopOpen('own'); },
    camera: function () {
      if (window.RC_PHOTO) window.RC_PHOTO.toggle();
      else snapshot();
    },
    sale: function () { window.RC_SELL_PANEL ? window.RC_SELL_PANEL.toggle() : toast('Panel jual belum dimuat'); },
    mail: function () { window.RC_INBOX ? window.RC_INBOX.open('mail') : toast('Kotak surat belum dimuat'); },
    folder: function () { window.RC_INBOX ? window.RC_INBOX.open('album') : toast('Album belum dimuat'); },
    ribbon: function () { window.RC_INBOX ? window.RC_INBOX.open('ribbon') : toast('Pencapaian belum dimuat'); },
    info: function () { window.RC_INFO ? window.RC_INFO.toggle() : toast('Panel info belum dimuat'); },
    trade: function () { window.RC_TRADE ? window.RC_TRADE.toggle() : toast('Panel trade belum dimuat'); },
    foodking: function () { window.RC_FOODKING ? window.RC_FOODKING.toggle() : toast('Panel Food King belum dimuat'); },
    gift: function () { window.RC_GIFT ? window.RC_GIFT.toggle() : toast('Panel hadiah belum dimuat'); },
    perk: function () { window.RC_PERK_SHOP ? window.RC_PERK_SHOP.toggle() : toast('Toko perk belum dimuat'); },
    look: function () { window.RC_WARDROBE ? window.RC_WARDROBE.toggle() : toast('Panel penampilan belum dimuat'); },
    fx: function () { window.RC_ROOM_FX ? window.RC_ROOM_FX.toggle() : toast('Panel efek belum dimuat'); },
    uikit: function () { window.RC_UI_KIT ? window.RC_UI_KIT.toggle() : toast('UI Kit belum dimuat'); },
    gallery: function () {
      window.RC_ASSET_GALLERY ? window.RC_ASSET_GALLERY.toggle()
        : toast('Galeri aset belum dimuat');
    }
  };

  function onClick(e) {
    var btn = e.target.closest && e.target.closest('[data-act]');
    if (!btn) return;
    var act = btn.getAttribute('data-act');
    if (ACT[act]) { e.preventDefault(); ACT[act](); return; }
    if (MISSING[act]) { e.preventDefault(); toast(MISSING[act]); }
  }

  function mark() {
    document.querySelectorAll('[data-act]').forEach(function (btn) {
      var act = btn.getAttribute('data-act');
      if (MISSING[act]) {
        btn.setAttribute('aria-disabled', 'true');
        btn.style.opacity = '0.55';
        btn.title = MISSING[act];
      }
    });
  }

  function boot() {
    document.addEventListener('click', onClick);
    mark();
    document.addEventListener('rc-menu-state', function (e) {
      var b = document.querySelector('[data-act="menu"]');
      if (b) b.setAttribute('aria-pressed', e.detail.open ? 'true' : 'false');
    });
    document.addEventListener('rc-staff-state', function (e) {
      var b = document.querySelector('[data-act="staff"]');
      if (b) b.setAttribute('aria-pressed', e.detail.open ? 'true' : 'false');
    });
    document.addEventListener('rc-sell-panel-state', function (e) {
      var b = document.querySelector('[data-act="sale"]');
      if (b) b.setAttribute('aria-pressed', e.detail.open ? 'true' : 'false');
    });
    document.addEventListener('rc-inbox-panel-state', function (e) {
      ['mail', 'folder', 'ribbon'].forEach(function (k) {
        var b = document.querySelector('[data-act="' + k + '"]');
        if (b) b.setAttribute('aria-pressed', e.detail.open && e.detail.tab === ({ mail: 'mail', folder: 'album', ribbon: 'ribbon' })[k] ? 'true' : 'false');
      });
    });
    [['rc-info-panel-state', 'info'], ['rc-trade-panel-state', 'trade'], ['rc-foodking-panel-state', 'foodking'],
      ['rc-photo-panel-state', 'camera'], ['rc-gift-panel-state', 'gift']].forEach(function (pair) {
      document.addEventListener(pair[0], function (e) {
        document.querySelectorAll('[data-act="' + pair[1] + '"]').forEach(function (b) {
          b.setAttribute('aria-pressed', e.detail && e.detail.open ? 'true' : 'false');
        });
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();

  window.RC_TOOLBAR = { act: ACT, missing: MISSING, snapshot: snapshot };
})();
