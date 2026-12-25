/* scenario-sell.js — DATA SKENARIO harga jual furnitur (SEMENTARA, bukan data asli).
 *
 * Kenapa skenario: bundle asli menghitung harga jual lewat
 *   getSellPrice(t) = t.cash > 0 ? t.cash * 330 : Math.floor(t.cost / 3)
 * dan setiap item yang dijual memberi +2 GP. Tapi `cost` furnitur TIDAK ikut
 * terbawa artefak server: www/assets/catalog.json hanya {name,kind,x,y,w,h,frames,tag}
 * dan www/data.js?v=20261225a hanya ING/REC/LV. Jadi angka biaya di bawah ini SKENARIO
 * (deterministik dari kelas + ukuran + nomor seri nama), bukan dibaca dari SWF.
 *
 * Yang tetap ASLI:
 *   - rumus harga jual  floor(cost / 3)
 *   - hadiah 2 GP per item
 *   - tombol SellItem (cid 130, 3 state up/over/down) di ItemChooserScene
 *
 * CARA BALIKIN (saat cost asli sudah tersedia):
 *   1. hapus <script src="scenario-sell.js"> dari www/index.html
 *   2. ganti isi cost()/sellPrice() di modul ini dengan tabel asli, atau
 *   3. cukup matikan tanpa ubah kode: buka game dengan ?scenario=off
 *      (atau `localStorage['rc.scenario.sell']='off'`) -> tombol jual mati,
 *      tidak ada harga skenario yang beredar.
 */
(() => {
  const KEY = 'rc.scenario.sell';
  const qs = new URLSearchParams(location.search);
  let stored = null;
  try { stored = localStorage.getItem(KEY); } catch { /* private mode */ }
  const enabled = qs.get('scenario') === 'off' ? false
    : qs.get('scenario') === 'on' ? true
      : stored !== 'off';

  // biaya dasar per jenis furnitur (satuan sel)
  const BASE = { chair: 55, table: 110, stove: 260, door: 90, decor: 55 };
  const GP_PER_ITEM = 2;                    // asli: jual item = +2 GP

  function kindOf(name) {
    const n = String(name || '');
    if (/^chair|stool|bench|sofa/i.test(n)) return 'chair';
    if (/table|desk|countertop/i.test(n)) return 'table';
    if (/stove|oven|grill|fryer/i.test(n)) return 'stove';
    if (/door|gate/i.test(n)) return 'door';
    return 'decor';
  }

  // sel = w x h dari nama (pola sama dengan sim.footprint), 1 sel bila tak ada
  function cells(name) {
    const m = String(name || '').match(/(\d+)x(\d+)/i);
    if (m) return Math.max(1, Math.min(16, Number(m[1]))) * Math.max(1, Math.min(16, Number(m[2])));
    return /^Stove01$/i.test(String(name)) ? 2 : 1;
  }

  // nomor seri di akhir nama (Chair07 -> 7) sebagai "tier" katalog
  function tier(name) {
    const m = String(name || '').match(/(\d+)$/);
    return m ? Math.max(1, Math.min(12, Number(m[1]))) : 1;
  }

  function cost(name) {
    const base = BASE[kindOf(name)] || BASE.decor;
    const t = tier(name);
    const vary = String(name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0) % 5;
    return Math.max(1, base * cells(name) + 15 * (t - 1) + 3 * vary);
  }

  // rumus asli: floor(cost / 3); cash > 0 belum dipakai karena remake belum
  // punya item Playfish Cash (tab cash masih kosong secara jujur)
  const sellPrice = (name) => Math.max(1, Math.floor(cost(name) / 3));

  window.RC_SCENARIO_SELL = {
    enabled, source: 'scenario', gpPerItem: GP_PER_ITEM,
    cost, sellPrice, kindOf, cells, tier,
    restore: 'hapus script scenario-sell.js atau buka ?scenario=off',
  };
})();
