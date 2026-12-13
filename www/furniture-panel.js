/* furniture-panel.js — beli furnitur + ganti skin ruangan, mengikuti 11
 * kategori asli `ItemChooserScene` (lihat www/shop.js CATS/CAT_RULES).
 *
 * Sumber data nyata:
 *   www/assets/indoor_asset.library.json  daftar kelas furnitur asli SWF
 *   sim.buyFurniture(nama)               koin -harga, item masuk state.inventory
 *   www/place.js                         taruh gudang -> lantai
 *   sim.buySkin(role,cls) + www/room-skin.js
 *                                        dinding/lantai/jendela = tekstur ruangan,
 *                                        bukan prop di lantai (perilaku asli)
 *
 * Harga: tabel harga asli TIDAK ada di klien ("cost"/"buyCost"/"coinCost" nol
 * kemunculan di bundle), jadi dipakai model turunan yang sama dengan sim:
 * basis per jenis (kursi 60 / meja 90 / kompor 150 / dekor 40) x jumlah petak.
 * Harga skin (dinding 120 / lantai 80 / jendela 150) ada di sim.mjs SKIN_PRICE
 * dan dibaca lewat window.RC_SIM.prices supaya tidak ada dua tabel harga.
 * Dinyatakan di footer supaya tidak diklaim sebagai harga resmi.
 *
 * Kategori: 11 tab asli (Kursi, Meja, Pintu, Hiasan Dinding, Dekorasi, Lantai,
 * Wallpaper, Fungsional, Outdoor, Dapur, Penghargaan) + Animasi (prop
 * beranimasi, allowlist ANIM) + Jendela (varian structural). Kelas dekor yang
 * tidak cocok aturan mana pun jatuh ke Dekorasi, jadi tidak ada kelas library
 * yang tidak bisa dijangkau pemain.
 */
(function () {
  'use strict';
  var K = window.RC_PANEL_KIT;
  var ui = null, open = false, filter = '', cat = 'chair';
  var LIB = null;

  var CATS = [
    { key: 'chair', label: 'Kursi', base: 60 },
    { key: 'table', label: 'Meja', base: 90 },
    { key: 'door', label: 'Pintu', base: 80 },
    { key: 'walldecoration', label: 'Hiasan Dinding', base: 50 },
    { key: 'decor', label: 'Dekorasi', base: 40 },
    { key: 'floortile', label: 'Lantai', base: 0, skin: 'floor' },
    { key: 'wallpaper', label: 'Wallpaper', base: 0, skin: 'wall' },
    { key: 'functional', label: 'Fungsional', base: 120 },
    { key: 'outdoor', label: 'Outdoor', base: 70 },
    { key: 'kitchen', label: 'Dapur', base: 150 },
    { key: 'award', label: 'Penghargaan', base: 200 },
    { key: 'anim', label: 'Animasi', base: 70 },
    { key: 'window', label: 'Jendela', base: 0, skin: 'window' },
  ];
  var CAT_BY_KEY = {};
  CATS.forEach(function (c) { CAT_BY_KEY[c.key] = c; });

  /* Prop beranimasi asli (catalog.json: frames >= 9). Renderer memilih frame
   * dari jam saat frame tidak dikunci, jadi menaruhnya di lantai langsung
   * bergerak. */
  var ANIM = {
    FryingPanAnim: 93, FishTankHugeAnim: 78, ClawMachine01: 54, ClawMachine02: 54,
    SlotmachineAsset_1237: 63, SlotmachineAsset2_1240: 63,
    WishingWellAsset_60: 52, GiantCrystalAsset: 60, RedPowerCore: 60, GreenPowerCore: 60,
    NuclearGlowAnim: 32, VentPropeller: 13, DoubleSaloonDoorAnim: 36, HarvestAnim: 45,
    ArcadeSnakeAsset01_457: 37, ArcadeAssetBlue01: 37,
    WhiteButterfly: 40, BlueButterfly: 40, OrangeButterfly: 40
  };
  var ANIM_BY_KEY = {};
  Object.keys(ANIM).forEach(function (n) {
    ANIM_BY_KEY[n] = ANIM[n];
    ANIM_BY_KEY['indoor_asset_fla.' + n] = ANIM[n];
  });
  function animFrames(name) { return ANIM_BY_KEY[name] || 0; }

  /* Aturan kategori = salinan CAT_RULES di www/shop.js (sumber: 11 tab asli).
   * Urutan penting: aturan lebih spesifik lebih dulu. */
  var RULES = [
    ['award', /award|trophy|medal/i],
    ['chair', /chair|stool|bench|sofa|seat/i],
    ['table', /table|desk|countertop/i],
    ['door', /door|saloon|gate/i],
    ['kitchen', /stove|oven|counter|sink|fridge|freezer|kitchen|grill|fryer|hood|rack/i],
    ['wallpaper', /^Wall\d+$/],
    ['floortile', /^FloorTile\d+$/],
    ['window', /^WindowInside/],
    ['outdoor', /outdoor|garden|tree|bush|fence|patio|umbrella/i],
    ['functional', /functional|sign|bin|trash|register|cash|machine|menu/i],
    ['walldecoration', /painting|picture|clock|mirror|poster|wall ?art/i],
    ['decor', /lamp|plant|flower|vase|decor|light|rug|curtain|shelf|book|box|crate|basket|statue|board|balloon|candle|jar|shell|gem|fish|seaweed|snowman|wagon|violin|picnic|dart|post|pillar|toilet|tube/i],
  ];
  /* Kelas internal/efek yang memang bukan barang: overlay mask, outline, efek
   * partikel, ikon, bitmap judul. Bukan penyaring kategori. */
  var EXCL = /Overlay|Outline|Effect|Shadow|Icon|Bitmap|#/i;

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function priceTable() {
    return (window.RC_SIM && window.RC_SIM.prices && window.RC_SIM.prices.furniture) || {
      chair: 60, table: 90, stove: 150, decor: 40, anim: 70
    };
  }

  /* kind() = jenis harga sim (chair/table/stove/decor/anim), bukan tab. */
  function kindOf(name) {
    if (animFrames(name)) return 'anim';
    if (/^chair/i.test(name)) return 'chair';
    if (/table/i.test(name)) return 'table';
    if (/^stove/i.test(name)) return 'stove';
    return 'decor';
  }
  /* catOf() = tab kategori 1:1 dengan 11 tombol ItemChooserScene. */
  function catOf(name) {
    if (animFrames(name)) return 'anim';
    for (var i = 0; i < RULES.length; i++) if (RULES[i][1].test(name)) return RULES[i][0];
    return 'decor';
  }
  function skinRole(name) {
    if (/^Wall\d+$/.test(name)) return 'wall';
    if (/^FloorTile\d+$/.test(name)) return 'floor';
    if (/^WindowInside/.test(name)) return 'window';
    return '';
  }
  function tilesOf(name) {
    if (animFrames(name)) return 1;
    var m = String(name).match(/(\d+)x(\d+)/i);
    if (m) return Math.max(1, Math.min(16, Number(m[1]) || 1)) * Math.max(1, Math.min(16, Number(m[2]) || 1));
    return name === 'Stove01' ? 2 : 1;
  }
  function priceOf(name) {
    var role = skinRole(name);
    if (role) {
      var sp = (window.RC_SIM && window.RC_SIM.prices && window.RC_SIM.prices.skin) || { wall: 120, floor: 80, window: 150 };
      return sp[role] || 0;
    }
    var base = priceTable()[kindOf(name)] || 40;
    return Math.round(base * tilesOf(name));
  }

  function usable(name) { return !EXCL.test(name); }

  function load() {
    if (LIB) return Promise.resolve(LIB);
    return fetch('assets/indoor_asset.library.json')
      .then(function (r) { if (!r.ok) throw new Error('library ' + r.status); return r.json(); })
      .then(function (j) {
        var keys = Object.keys(j.classes || {});
        LIB = keys.filter(usable);
        return LIB;
      });
  }

  /* Daftar baris per tab. Lantai/Wallpaper/Jendela hanya menawarkan varian
   * yang bounds-nya cocok dengan baseline (room-skin.compatible), supaya tidak
   * ada jahitan visual antar potongan tile. */
  function rowsFor(key) {
    var c = CAT_BY_KEY[key];
    if (!LIB) return [];
    var s = window.RC_SKIN;
    if (c && c.skin && s && s.list) {
      return s.list(c.skin, LIB);
    }
    return LIB.filter(function (n) { return !skinRole(n) && catOf(n) === key; });
  }

  function panel() {
    if (ui) return ui;
    ui = K.shell({ id: 'rc-furn', title: 'Toko Furnitur' });
    ui.host.querySelector('.close').addEventListener('click', close);

    var tabs = K.el('div', 'tabs');
    tabs.style.flexWrap = 'wrap';
    CATS.forEach(function (k) {
      var b = K.el('button', 'tab');
      b.type = 'button';
      b.textContent = k.label;
      b.dataset.k = k.key;
      b.addEventListener('click', function () { cat = k.key; render(); });
      tabs.appendChild(b);
    });
    ui.host.insertBefore(tabs, ui.body);

    var box = K.el('div', 'search');
    box.innerHTML = '<input type="search" placeholder="Cari furnitur…" aria-label="Cari furnitur">';
    ui.host.insertBefore(box, ui.body);
    var inp = box.querySelector('input');
    inp.addEventListener('input', function () { filter = inp.value.toLowerCase(); render(); });
    return ui;
  }

  function buy(name) {
    var s = sim();
    if (!s) { K.toast('Sim belum siap'); return; }
    var r = s.buyFurniture(name);
    if (!r || !r.ok) {
      var why = { 'koin kurang': 'Koin tidak cukup', 'tidak ada ruang kosong': 'Lantai penuh — simpan/jual dulu' }[r && r.reason] || (r && r.reason) || 'gagal';
      K.toast(why + ' untuk ' + name);
      return;
    }
    K.toast('+' + name + ' ke gudang (-' + K.coins(r.price) + ' koin)');
    render();
    document.dispatchEvent(new CustomEvent('rc-room-refresh'));
  }

  /* Ganti skin ruangan lewat www/room-skin.js (sim.buySkin memotong koin). */
  function applySkin(role, cls) {
    var S = window.RC_SKIN;
    if (!S || !S.set) { K.toast('Modul skin belum siap'); return; }
    var r = S.set(role, cls);
    if (!r || !r.ok) { K.toast((r && r.reason) || 'skin gagal dipasang'); return; }
    K.toast((r.price ? 'Skin ' + cls + ' (-' + K.coins(r.price) + ' koin)' : 'Skin ' + cls + ' dipakai'));
    render();
  }

  function row(s, name) {
    var price = priceOf(name);
    var role = skinRole(name);
    var sk = (s.state.skin || {})[role];
    var r = K.el('div', 'row');
    var owned = (s.state.inventory || []).filter(function (i) { return i.name === name; }).length;
    var placed = (s.state.items || []).filter(function (i) { return i.name === name; }).length;
    var frames = animFrames(name);
    var meta = role
      ? (sk === name ? 'sedang dipakai' : 'tekstur ruangan')
      : 'petak ' + tilesOf(name) + ' · gudang ' + owned + ' · terpasang ' + placed +
        (frames ? ' · animasi ' + frames + ' frame' : '');
    r.innerHTML = '<div class="nm"><b>' + K.esc(name) + '</b><small>' + meta + '</small></div>' +
      '<span class="price">' + K.coins(price) + '</span>';
    var b = K.el('button', 'act');
    b.type = 'button';
    if (role) {
      var isOwned = (s.state.skinOwned || []).indexOf(role + ':' + name) >= 0;
      b.textContent = sk === name ? 'Dipakai' : (isOwned ? 'Pakai' : 'Beli & Pakai');
      b.disabled = sk === name || (!isOwned && s.state.coins < price);
      b.addEventListener('click', function () { applySkin(role, name); });
    } else {
      b.textContent = 'Beli';
      b.disabled = s.state.coins < price;
      b.title = name + ' = ' + K.coins(price) + ' koin';
      b.addEventListener('click', function () { buy(name); });
    }
    r.appendChild(b);
    return r;
  }

  function render() {
    var s = sim();
    if (!ui) return;
    var tabs = ui.host.querySelectorAll('.tabs .tab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].dataset.k === cat;
      tabs[i].classList.toggle('on', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (!s) { ui.meta.textContent = 'memuat…'; return; }
    ui.meta.textContent = K.coins(s.state.coins) + ' koin · ' + (s.state.inventory || []).length + ' di gudang';
    if (!LIB) {
      ui.body.textContent = '';
      ui.body.appendChild(K.el('div', 'empty', 'memuat katalog…'));
      load().then(render, function (e) {
        ui.body.textContent = '';
        ui.body.appendChild(K.el('div', 'empty', 'katalog gagal: ' + e.message));
      });
      return;
    }
    var all = rowsFor(cat).filter(function (n) {
      if (filter && n.toLowerCase().indexOf(filter) === -1) return false;
      return true;
    }).sort(function (a, b) { return a.localeCompare(b); });
    ui.body.textContent = '';
    if (!all.length) ui.body.appendChild(K.el('div', 'empty', 'furnitur tidak ditemukan'));
    else all.forEach(function (n) { ui.body.appendChild(row(s, n)); });
    var c = CAT_BY_KEY[cat];
    var isSkin = !!(c && c.skin);
    if (ui.foot) ui.foot.textContent = isSkin
      ? 'Skin ruangan: dibeli sekali per kelas lalu bebas dipakai ulang. Geometri tile dipertahankan; hanya varian yang bounds-nya sama yang ditawarkan.'
      : 'Harga = model turunan (basis jenis x petak); tabel harga asli server-side. '
        + 'Setelah beli: Toko → tab Milik → klik item → klik lantai.';
  }

  function toggle() { open ? close() : show(); }
  function show() {
    panel();
    load().then(render, function () { render(); });
    open = true;
    ui.host.classList.add('on');
    render();
    document.dispatchEvent(new CustomEvent('rc-furn-panel-state', { detail: { open: true } }));
  }
  function close() {
    if (!open) return;
    open = false;
    if (ui) ui.host.classList.remove('on');
    document.dispatchEvent(new CustomEvent('rc-furn-panel-state', { detail: { open: false } }));
  }

  window.RC_FURN = {
    open: show, close: close, toggle: toggle,
    isOpen: function () { return open; },
    buy: buy, price: priceOf, kind: kindOf, cat: catOf, skinRole: skinRole,
    applySkin: applySkin,
    KINDS: CATS, CATS: CATS,
    rows: rowsFor, load: load,
    stats: function () {
      var s = sim();
      return {
        open: open, cat: cat,
        catalog: LIB ? LIB.length : 0,
        cats: CATS.length,
        coins: s ? s.state.coins : null,
        inventory: s ? (s.state.inventory || []).length : null,
        skin: s ? (s.state.skin || null) : null,
      };
    },
  };
  Object.defineProperty(window, '__furnStats', {
    get: function () { return window.RC_FURN.stats(); }, configurable: true,
  });
})();
