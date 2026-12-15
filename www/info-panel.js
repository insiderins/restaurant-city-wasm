/* info-panel.js — WorldInfoPopUp, panel info restoran (klik pil Level / Populer).
 *
 * Padanan asli: ItemInfoPopup (cid 2118) + ItemInfoButton (cid 151) di library
 * game_asset. Di bundle asli popup ini menampilkan status restoran; semua angka
 * di sini diambil dari state simulasi yang benar-benar berjalan, bukan karangan:
 *
 *   sim.state.coins / popularity / served / missed / stats.earned / stats.cooked
 *   sim.levelInfo()  -> level, GP sekarang, ambang berikutnya, progress
 *   sim.menuList() + sim.menuSlots() -> slot menu terpakai / batas level
 *   sim.staffLimit() -> batas staf dari tabel level
 *
 * Tidak ada tab: ini satu pandangan status, jadi rincian disusun per bagian.
 */
(function () {
  'use strict';
  var K = window.RC_PANEL_KIT;
  var ui = null, open = false, timer = 0;

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function num(n) { return Number(n || 0).toLocaleString('id-ID'); }

  function stat(key, label, value) {
    return '<div class="stat"><small>' + K.esc(label) + '</small><b data-k="' + key + '">' +
      K.esc(value) + '</b></div>';
  }

  function row(name, sub, right) {
    return '<div class="row"><span class="nm"><b>' + K.esc(name) + '</b><small>' +
      K.esc(sub) + '</small></span><span class="price">' + K.esc(right) + '</span></div>';
  }

  function body() {
    var s = sim();
    if (!s) return '<div class="empty">Simulasi belum siap</div>';
    var st = s.state, li = s.levelInfo();
    var menu = s.menuList(), slots = s.menuSlots();
    var staff = st.staff || [];
    var h = '';

    // --- level & Gourmet Points (skala x10, lihat sim.GP_SCALE) ---
    h += '<div class="row" style="flex-direction:column;align-items:stretch;gap:6px">' +
      '<div style="display:flex;align-items:baseline;gap:8px"><b style="font-size:14px">' +
      K.esc(st.name || 'My Restaurant') + '</b><span style="margin-left:auto;color:#f4d9a4">' +
      'Level <b data-k="level">' + li.level + '</b><span style="color:#9c8a6d">/' + li.maxLevel + '</span></span></div>' +
      '<div class="bar"><i data-k="bar" style="width:' + Math.round(li.progress * 100) + '%"></i></div>' +
      '<div style="display:flex;font-size:10.5px;color:#a99a7d"><span><b data-k="gp">' + li.points +
      '</b> GP</span><span style="margin-left:auto" data-k="need">' +
      (li.next === null ? 'level maksimal' : li.remaining + ' GP lagi ke level ' + (li.level + 1)) +
      '</span></div></div>';

    // --- metrik utama ---
    h += '<div class="grid2">' +
      stat('coins', 'Koin', num(st.coins)) +
      stat('pop', 'Popularitas', (Number(st.popularity) || 0).toFixed(1)) +
      stat('served', 'Pelanggan dilayani', num(st.served)) +
      stat('missed', 'Kabur', num(st.missed)) +
      stat('earned', 'Omset', num(st.stats && st.stats.earned)) +
      stat('cooked', 'Masakan jadi', num(st.stats && st.stats.cooked)) +
      '</div>';

    // --- menu aktif vs slot level ---
    h += '<div class="sec">Menu aktif — ' + menu.length + ' / ' + slots + ' slot</div>';
    if (!menu.length) h += '<div class="empty">Belum ada menu aktif</div>';
    menu.forEach(function (n) {
      h += row(n, 'level resep ' + s.recipeLevel(n), '+' + (10 + 5 * s.recipeLevel(n)) + ' koin');
    });
    if (menu.length >= slots) {
      h += '<div class="note">Slot penuh. Naik level untuk menambah slot (Lv1 = 1, Lv30 = 3).</div>';
    }

    // --- staf ---
    h += '<div class="sec">Staf — ' + staff.length + ' / ' + s.staffLimit() + '</div>';
    if (!staff.length) h += '<div class="empty">Belum ada staf</div>';
    staff.forEach(function (a) {
      var role = a.role === 'cook' ? 'Koki' : a.role === 'waiter' ? 'Pelayan' : a.role === 'cleaner' ? 'Kebersihan' : 'Istirahat';
      h += row(a.name, role + ' · energi ' + Math.round(a.energy) + '%', '#' + a.id);
    });

    // --- ruang & inventaris ---
    var items = st.items || [], inv = st.inventory || [];
    h += '<div class="sec">Restoran</div>' +
      row('Ukuran ruang', 'grid ' + st.width + ' x ' + st.height, st.width * st.height + ' petak') +
      row('Furnitur terpasang', 'meja/kursi/kompor/dekor', num(items.length)) +
      row('Gudang', 'item yang disimpan', num(inv.length)) +
      row('Bahan di dapur', Object.keys(st.ingredients || {}).length + ' jenis', num(Object.keys(st.ingredients || {}).reduce(function (a, k) {
        return a + (Number(st.ingredients[k]) || 0);
      }, 0)) + ' unit');

    return h;
  }

  /* update angka tanpa render ulang DOM (supaya scroll tidak melompat) */
  function sync() {
    if (!ui || !open) return;
    var s = sim();
    if (!s) return;
    var st = s.state, li = s.levelInfo();
    var set = function (k, v) {
      var e = ui.body.querySelector('[data-k="' + k + '"]');
      if (e) e.textContent = v;
    };
    if (ui.meta) ui.meta.textContent = num(li.points) + ' GP';
    set('level', li.level);
    set('gp', li.points);
    set('need', li.next === null ? 'level maksimal' : li.remaining + ' GP lagi ke level ' + (li.level + 1));
    set('coins', num(st.coins));
    set('pop', (Number(st.popularity) || 0).toFixed(1));
    set('served', num(st.served));
    set('missed', num(st.missed));
    set('earned', num(st.stats && st.stats.earned));
    set('cooked', num(st.stats && st.stats.cooked));
    var bar = ui.body.querySelector('[data-k="bar"]');
    if (bar) bar.style.width = Math.round(li.progress * 100) + '%';
    // daftar menu/staf bisa berubah (hire, upgrade resep) -> render ulang saja
    if (ui.host.dataset.sig !== signature()) render();
  }

  function signature() {
    var s = sim();
    if (!s) return '';
    var st = s.state;
    return [s.menuList().length, (st.staff || []).length, s.menuSlots(), s.staffLimit(),
      (st.items || []).length, (st.inventory || []).length, Object.keys(st.ingredients || {}).length, (st.staff || []).map(function (a) { return a.role + ':' + Math.round(a.energy || 0); }).join(',')].join('|');
  }

  function render() {
    if (!ui) return;
    ui.host.dataset.sig = signature();
    ui.body.innerHTML = body();
    var s = sim();
    if (s) ui.meta.textContent = 'Level ' + s.state.level + ' · ' + s.getGourmetPoints() + ' GP';
  }

  function panel() {
    if (ui) return ui;
    ui = K.shell({ id: 'rc-info-panel', title: 'Info Restoran' });
    ui.host.querySelector('.close').addEventListener('click', close);
    ui.foot.textContent = 'Sumber: state simulasi (level, GP, koin, popularitas, menu, staf)';
    return ui;
  }

  function show() {
    panel();
    render();
    ui.host.classList.add('on');
    open = true;
    clearInterval(timer);
    timer = setInterval(sync, 700);
    document.dispatchEvent(new CustomEvent('rc-info-panel-state', { detail: { open: true } }));
  }
  function hide() {
    if (ui) ui.host.classList.remove('on');
    open = false;
    clearInterval(timer);
    document.dispatchEvent(new CustomEvent('rc-info-panel-state', { detail: { open: false } }));
  }
  function close() { hide(); }
  function toggle() { open ? hide() : show(); }

  window.RC_INFO = { open: show, close: hide, toggle: toggle, isOpen: function () { return open; } };
})();
