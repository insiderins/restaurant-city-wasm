/* room-skin.js?v=20261225a — ganti tekstur ruangan (dinding / lantai / jendela) 1:1.
 *
 * Latar: bundle asli menyimpan pilihan ruangan di profil pemain, dan library
 * `indoor_asset` memang berisi puluhan varian `WallNN` dan `FloorTileNN` yang
 * di ItemChooserScene dipakai sebagai "wallpaper"/"floor tile" — bukan prop
 * yang ditaruh di lantai. Remake sebelumnya cuma punya field mati
 * `state.wall`/`state.floor` yang tidak dipakai di mana pun.
 *
 * Cara kerja: base scene satu ruangan ada di `window.RC_SCENE_BASE`
 * (www/scene.js?v=20261225a). Modul ini menukar kelas dasar sesuai peran:
 *   wall   /^Wall\d+/
 *   floor  /^FloorTile\d+/
 *   window /^WindowInside/
 * Geometri (x/y/flip/frame) dibiarkan apa adanya supaya jahitan tile tidak
 * berubah; varian yang bounds-nya beda jauh ditolak lewat `compatible()` yang
 * mengukur `__rcBox` nyata, jadi panel tidak pernah menawarkan skin yang bikin
 * tepi dinding bergerigi.
 *
 * Simpan: pilihan disimpan di `sim.state.skin` (ikut serialize()), harga di
 * `Simulation#buySkin()` sehingga ekonomi tetap di sim, bukan di panel.
 */
(function () {
  'use strict';

  var ROLES = {
    wall: /^Wall\d+$/,
    floor: /^FloorTile\d*$/,
    window: /^WindowInside/,
  };
  var DEFAULTS = { wall: 'Wall2', floor: 'FloorTile21', window: 'WindowInside11' };
  var LABEL = { wall: 'Dinding', floor: 'Lantai', window: 'Jendela' };

  function w() { return window; }
  function root() { return window; }
  function sceneBase() { return (root().RC_SCENE_BASE || []); }
  function sim() { return root().RC_SIM && root().RC_SIM.sim; }
  function state() { var s = sim(); return s ? s.state : null; }

  function roleOf(cls) {
    var k = String(cls || '');
    for (var r in ROLES) if (ROLES[r] && ROLES[r].test(k)) return r;
    return '';
  }

  function current() {
    var s = state();
    var out = {};
    for (var r in ROLES) out[r] = (s && s.skin && s.skin[r]) || DEFAULTS[r];
    return out;
  }

  /* Ganti semua baris base scene yang cocok dengan peran. Kembalikan jumlah
   * baris yang benar-benar ditukar (0 = kelas tidak ada di scene ini). */
  function applyRole(role, cls) {
    var re = ROLES[role];
    if (!re || !re.test(cls)) return 0;
    var base = sceneBase();
    var n = 0;
    for (var i = 0; i < base.length; i++) {
      if (base[i] && re.test(base[i].cls)) { base[i].cls = cls; n++; }
    }
    return n;
  }

  function rebuild() {
    var R = root();
    if (R.RC_ROOM && typeof R.RC_ROOM.rebuild === 'function') {
      try { return R.RC_ROOM.rebuild(); } catch (e) { return false; }
    }
    return false;
  }

  /* Terapkan seluruh skin dari state ke base scene lalu render ulang. */
  function restore() {
    var sk = current();
    var swapped = 0;
    var base = sceneBase();
    for (var r in ROLES) {
      var re = ROLES[r];
      var hasDiff = false;
      for (var i = 0; i < base.length; i++) {
        if (base[i] && re.test(base[i].cls) && base[i].cls !== sk[r]) { hasDiff = true; break; }
      }
      // Jangan timpa variasi border/dapur default saat floor belum diubah dari default
      if (r === 'floor' && sk[r] === DEFAULTS.floor && !hasDiff) continue;
      if (sk[r] !== DEFAULTS[r] || (r !== 'floor' && hasDiff)) {
        swapped += applyRole(r, sk[r]);
      }
    }
    if (swapped) rebuild();
    return { skin: sk, swapped: swapped };
  }

  /* Simpan pilihan ke sim (harga/koin ditangani Simulation#buySkin) lalu
   * terapkan ke scene. */
  function set(role, cls) {
    var s = sim();
    if (!s || !ROLES[role]) return { ok: false, reason: 'peran tidak dikenal' };
    var res = typeof s.buySkin === 'function' ? s.buySkin(role, cls)
      : { ok: true, price: 0, coins: s.state.coins };
    if (!res || !res.ok) return res || { ok: false, reason: 'gagal' };
    var n = applyRole(role, cls);
    rebuild();
    document.dispatchEvent(new CustomEvent('rc-skin', { detail: { role: role, cls: cls } }));
    return { ok: true, role: role, cls: cls, swapped: n, price: res.price || 0, coins: res.coins };
  }

  function bounds(cls) {
    var R = root();
    if (!R.__rcBox) return null;
    try {
      var b = R.__rcBox(String(cls) + ';0;0;1;1;0');
      if (!b) return null;
      var wd, ht;
      if (Array.isArray(b)) {
        if (b.length >= 5 && !(b[4] > 0)) return null;
        wd = b[2] - b[0];
        ht = b[3] - b[1];
      } else {
        wd = b.w ?? b.width;
        ht = b.h ?? b.height;
      }
      return (wd > 0 && ht > 0) ? { w: wd, h: ht } : null;
    } catch (e) { return null; }
  }

  /* Varian yang boleh ditawarkan: bounds harus dekat dengan baseline peran.
   * Wall/floor adalah potongan tile, jadi selisih >2 px sudah bikin jahitan. */
  function compatible(role, cls, tol) {
    if (!ROLES[role] || !ROLES[role].test(cls)) return false;
    var a = bounds(DEFAULTS[role]);
    var b = bounds(cls);
    if (!a || !b) return true;            // tanpa pengukur, jangan blokir
    var t = tol == null ? 2 : tol;
    return Math.abs(a.w - b.w) <= t && Math.abs(a.h - b.h) <= t;
  }

  function list(role, names) {
    var src = names || [];
    var out = [];
    var seen = {};
    for (var i = 0; i < src.length; i++) {
      var n = src[i];
      if (seen[n] || !ROLES[role] || !ROLES[role].test(n)) continue;
      seen[n] = 1;
      if (compatible(role, n)) out.push(n);
    }
    return out.sort();
  }

  function stats() {
    var sk = current();
    var counts = { wall: 0, floor: 0, window: 0 };
    sceneBase().forEach(function (o) { var r = roleOf(o.cls); if (r) counts[r]++; });
    return { skin: sk, roles: Object.keys(ROLES), baseLines: sceneBase().length, counts: counts };
  }

  var API = {
    ROLES: ROLES, DEFAULTS: DEFAULTS, LABEL: LABEL,
    roleOf: roleOf, current: current, set: set, restore: restore,
    apply: restore, compatible: compatible, list: list, bounds: bounds, stats: stats,
    names: function (all) {
      var out = {};
      for (var r in ROLES) out[r] = list(r, all || []);
      return out;
    },
  };
  root().RC_SKIN = API;
  Object.defineProperty(root(), '__skinStats', {
    get: function () { return API.stats(); }, configurable: true,
  });

  /* Simpan pilihan dari frame sebelumnya begitu sim tersedia (boot). Sim bisa
   * datang belakangan karena modul wasm, jadi tunggu event bridge. */
  var tried = 0;
  function bootRestore() {
    tried++;
    var s = sim();
    if (s) { restore(); return; }
    if (tried < 200) setTimeout(bootRestore, 50);
  }
  document.addEventListener('rc-sim-ready', function () { setTimeout(restore, 0); });
  if (document.readyState !== 'loading') bootRestore();
  else document.addEventListener('DOMContentLoaded', bootRestore);
})();
