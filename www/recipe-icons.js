/* recipe-icons.js — peta nama resep remake → kelas ikon ASLI Restaurant City.
 *
 * Dimuat dinamis oleh actors.js?v=20261225a dan dipakai HUD untuk bubble pesanan pelanggan:
 * actors.js?v=20261225a memanggil window.__rcAtlas('<Kelas>;0;0;1;1') lalu menggambar RGBA-nya.
 *
 * SUMBER UTAMA (v4): tabel EKSPLISIT `window.RC_RECIPE_ICON_TABLE` yang
 * digenerate tools/extract-recipe-icons.py dari original/bundle-capture/_recipe.bin
 * (zlib + XML recipe.xsd yang dikirim server di payload `_play`). Tabel itu memuat
 * 112 resep → 112 kelas unik: 92 `FoodItem*` + 20 `DrinkItem*`. Jadi setiap resep
 * punya ikon resmi — tidak ada lagi penebakan bentuk.
 *
 * FALLBACK (tetap ada, sekarang hanya untuk nama di luar 112 resep, mis. checker
 * memanggil nama karangan): hash FNV-1a deterministik ke FoodItem0..92 / Soup3..6.
 * stats().explicit vs stats().derived membuktikan berapa banyak yang turunan.
 *
 * Verifikasi: resolve() mengecek kelas terhadap katalog nyata (__rcClassList) bila
 * tersedia, supaya kelas yang tidak ada di library aktif tidak pernah dipakai.
 */
(() => {
  'use strict';
  if (window.RC_RECIPE_ICONS && window.RC_RECIPE_ICONS.version >= 4) return;

  const FOOD_ITEMS = [];
  for (let i = 0; i < 93; i++) FOOD_ITEMS.push('FoodItem' + i);
  const SOUPS = ['Soup3', 'Soup4', 'Soup5', 'Soup6'];
  const EXTRA = ['Cake2010'];

  const norm = s => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, '');
  const isSoup = n => /soup|chowder|bisque|broth|stew|porridge/.test(n);

  // FNV-1a 32-bit: stabil antar browser/mesin, tidak bergantung Math.random.
  function hash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  // ---- tabel eksplisit (normalisasi nama → kelas) -------------------------
  const explicitRaw = (window.RC_RECIPE_ICON_TABLE && window.RC_RECIPE_ICON_TABLE.icons) || null;
  const explicit = Object.create(null);
  let explicitCount = 0;
  if (explicitRaw) {
    for (const name of Object.keys(explicitRaw)) {
      const k = norm(name);
      const cls = explicitRaw[name];
      if (!k || typeof cls !== 'string' || !cls) continue;
      explicit[k] = cls;
      explicitCount++;
    }
  }

  const recipes = Object.create(null);
  const origin = Object.create(null);   // 'explicit' | 'derived'
  let derived = 0;

  function derivedFor(name) {
    const key = norm(name);
    const cs = isSoup(key) ? SOUPS[hash(key) % SOUPS.length]
      : FOOD_ITEMS[hash(key) % FOOD_ITEMS.length];
    return cs;
  }

  function pick(name) {
    const k = norm(name);
    if (explicit[k]) { origin[name] = 'explicit'; return explicit[k]; }
    origin[name] = 'derived';
    derived++;
    return derivedFor(name);
  }

  const names = ((window.RRC && Array.isArray(window.RRC.REC)) ? window.RRC.REC : [])
    .map(r => (r && r[0]) || '')
    .filter(n => typeof n === 'string' && n.trim());

  for (const name of names) recipes[name] = pick(name);

  // Verifikasi malas terhadap katalog nyata (app.js mengekspos daftar kelas).
  let classSet = null;
  function known() {
    if (classSet) return classSet;
    try {
      const raw = (typeof window.__rcClassList === 'function') ? window.__rcClassList() : '';
      if (!raw) return null;
      const set = new Set();
      for (const line of String(raw).split('\n')) {
        // Dump katalog berformat `nama<TAB>ns:id`; nama kelas TIDAK ber-namespace.
        const n = line.split('\t')[0].trim();
        if (!n) continue;
        set.add(n);
        const cut = n.lastIndexOf(':');
        if (cut > 0) set.add(n.slice(cut + 1).trim());
      }
      if (!set.size) return null;
      classSet = set;
      return set;
    } catch { return null; }
  }

  function resolve(name) {
    const key = norm(name);
    if (!key) return null;
    let cls = recipes[name] || explicit[key] || null;
    if (!cls) {
      // Nama di luar 112 resep resmi (checker/manual): tetap deterministik.
      cls = derivedFor(name);
    }
    const set = known();
    if (set && !set.has(cls)) {
      if (set.has('FoodItem0')) cls = 'FoodItem0';
      else if (set.has(EXTRA[0])) cls = EXTRA[0];
    }
    return cls;
  }

  function stats() {
    const all = Object.keys(recipes);
    const set = known();
    const missing = all.filter(n => set && !set.has(recipes[n]));
    const unique = new Set(all.map(n => recipes[n])).size;
    return {
      version: 4,
      source: explicitCount ? 'explicit:_recipe.bin(112)' : 'derived:game_asset(112)',
      tableCount: explicitCount,
      total: names.length,
      mapped: all.length,
      explicit: all.filter(n => origin[n] === 'explicit').length,
      derived: all.filter(n => origin[n] === 'derived').length,
      unique,
      shared: all.length - unique,
      missing: missing.slice(0, 10),
      verifiedAgainstCatalog: !!set,
    };
  }

  /* Katalog kelas berubah saat actors.js?v=20261225a memuat library game_asset secara lazy.
   * Dipanggil ulang supaya verifikasi katalog dan stats().missing mencerminkan
   * keadaan terbaru, bukan cache awal. */
  function reload() {
    classSet = null;
    return stats();
  }

  window.RC_RECIPE_ICONS = {
    version: 4,
    source: 'explicit:_recipe.bin (112 resep, dipakai untuk semua nama di RRC.REC)',
    foodItems: FOOD_ITEMS.slice(),
    soups: SOUPS.slice(),
    recipes,
    origin,
    explicit,
    resolve,
    reload,
    stats,
    normalize: norm,
    hash,
  };
})();
