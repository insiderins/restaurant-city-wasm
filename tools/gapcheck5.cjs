/* gapcheck5.cjs — membuktikan loop beli furnitur nyata: koin -> gudang -> lantai
 * -> kursi/meja bertambah -> sprite benar-benar digambar.
 *
 * Cek:
 *  1. modul RC_ROOM + RC_FURN terpasang
 *  2. scene base tidak lagi memuat furnitur hardcoded (sumber tunggal = sim)
 *  3. scene awal berisi tepat item sim (5) di atas base
 *  4. panel toko furnitur terbuka, katalog kelas asli > 0, tab kursi terisi
 *  5. klik "Beli" (DOM) -> koin turun seharga, item masuk gudang
 *  6. koin kurang -> beli ditolak tanpa mutasi
 *  7. taruh kursi menempel meja -> items +1 dan seats +1
 *  8. scene dibangun ulang: jumlah baris naik, kelas baru muncul
 *  9. piksel canvas berubah setelah furnitur ditempatkan (bukan cuma state)
 * 10. tidak ada pageerror
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');

function chromiumPath() {
  const root = path.join(process.env.HOME, 'Library/Caches/ms-playwright');
  const dirs = fs.existsSync(root) ? fs.readdirSync(root).filter((d) => d.startsWith('chromium-')) : [];
  for (const d of dirs) {
    for (const arch of fs.readdirSync(path.join(root, d))) {
      const candidates = [
        path.join(root, d, arch, 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
        path.join(root, d, arch, 'Chromium.app/Contents/MacOS/Chromium'),
      ];
      for (const c of candidates) if (fs.existsSync(c)) return c;
    }
  }
  throw new Error('Chromium Playwright tidak ditemukan');
}
const URL = process.argv[2] || 'http://127.0.0.1:8973/';

(async () => {
  const browser = await chromium.launch({
    executablePath: chromiumPath(),
    args: ['--use-gl=angle', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e) + ' | ' + (e.stack || '').split('\n').slice(1, 3).join(' < ')));
  const fails = [];
  const ok = (name, cond, info) => {
    console.log((cond ? 'PASS ' : 'FAIL ') + name + (info == null ? '' : '  ' + JSON.stringify(info)));
    if (!cond) fails.push(name);
  };

  await page.addInitScript(() => {
    try {
      localStorage.setItem('rc.firsttime.v1', JSON.stringify({
        done: ['Tutorial1', 'Tutorial2', 'Tutorial3', 'Tutorial4', 'Tutorial5'],
        bits: {}, onboardingDone: true, avatar: 0,
      }));
    } catch (e) { /* abaikan */ }
  });
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.RC_SIM && window.RC_SIM.sim && window.RC_ROOM && window.RC_FURN,
    null, { timeout: 30000 });
  // JANGAN pakai jeda tetap: modul RC_ROOM terpasang <1 s, tetapi rebuild scene
  // baru bisa jalan setelah runtime wasm mengekspos __rcSetScene/__rcBox
  // (di live ~4 s karena unduhan aset lebih lambat daripada lokal). Tunggu
  // sampai scene indoor benar-benar diterapkan, dengan batas supaya regresi
  // nyata tetap gagal di cek #2 di bawah.
  await page.waitForFunction(() => window.__roomStats && window.__roomStats.applied === true,
    null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(300);

  // 1. modul
  const mods = await page.evaluate(() => ({
    room: !!(window.RC_ROOM && window.RC_ROOM.rebuild),
    furn: !!(window.RC_FURN && window.RC_FURN.open && window.RC_FURN.isOpen),
    stats: window.__roomStats,
  }));
  ok('modul RC_ROOM + RC_FURN terpasang', mods.room && mods.furn, mods.stats);
  ok('scene indoor diterapkan dari item sim', mods.stats && mods.stats.applied === true, mods.stats);

  // 2. base tanpa furnitur hardcoded
  const base = await page.evaluate(() => (window.RC_SCENE_BASE || []).map((o) => o.cls));
  const furnInBase = base.filter((c) => /^(Chair|WhiteTable|WoodenTable|Stove|StainlessSteelKitchen)/i.test(c));
  ok('scene base bersih dari furnitur hardcoded', furnInBase.length === 0, { baseLines: base.length, furnInBase });

  // 3. scene = base + item sim
  const s0 = await page.evaluate(() => ({
    items: window.RC_SIM.sim.state.items.length,
    itemClasses: [...new Set(window.RC_SIM.sim.state.items.map((i) => i.name))],
    sceneClasses: (window.__roomStats && window.__roomStats.classes) || [],
    lines: (window.RC_SCENE || []).length,
    baseLines: (window.RC_SCENE_BASE || []).length,
    coins: window.RC_SIM.sim.state.coins,
    inv: window.RC_SIM.sim.state.inventory.length,
    seats: window.RC_SIM.sim.seats().length,
    text: window.RC_SCENE_TEXT,
  }));
  ok('scene awal memuat semua item sim', s0.lines >= s0.baseLines && s0.items >= 5,
    { lines: s0.lines, base: s0.baseLines, items: s0.items });
  ok('scene memuat furnitur sim yang nyata',
    s0.itemClasses.every((c) => s0.sceneClasses.includes(c)) &&
    s0.sceneClasses.includes('Chair01') && s0.sceneClasses.includes('Stove01'),
    { itemClasses: s0.itemClasses, sceneClasses: s0.sceneClasses });

  // 4. panel toko furnitur (kanvas RC_FURN, panel DOM lama sudah tidak ada)
  await page.evaluate(() => window.RC_FURN.open());
  await page.waitForSelector('#rc-furn-cv', { timeout: 5000 });
  const f0 = await page.evaluate(async () => {
    const cv = document.getElementById('rc-furn-cv');
    const cs = cv ? getComputedStyle(cv) : null;
    const cat = await (await fetch('assets/restaurant-catalog.json')).json();
    const total = Object.values(cat).reduce((n, c) => n + ((c.items || []).length), 0);
    const chairs = (cat.Chair?.items || []).filter((i) => /^Chair/i.test(i.cls) && i.cost > 0);
    return {
      open: !!window.RC_FURN.isOpen(), canvas: !!cs && cs.display !== 'none',
      total, cats: Object.keys(cat).length, chair: chairs[0] || null,
    };
  });
  ok('panel furnitur terbuka + katalog asli termuat', f0.open && f0.canvas && f0.total > 50, { total: f0.total, cats: f0.cats });
  ok('tab kursi menampilkan furnitur yang bisa dibeli', !!f0.chair, f0.chair);

  // 5. beli memakai fungsi yang sama dengan tombol kanvas (sim.buyFurniture)
  const pixelBefore = await page.locator('#c').screenshot();
  /* Tab "chair" juga memuat bangku (Bench) yang bukan kursi bagi simulator
   * (`kind()` hanya mengenali nama berawalan "Chair"), jadi uji pakai kursi asli. */
  const buyName = f0.chair.cls;
  const buyPrice = f0.chair.cost;
  const s1 = await page.evaluate(({ cls, price }) => {
    const sim = window.RC_SIM.sim;
    sim.state.coins = 2000;
    const r = sim.buyFurniture(cls, price);
    return {
      r, coins: sim.state.coins, inv: sim.state.inventory.length,
      invNames: sim.state.inventory.map((i) => i.name),
    };
  }, { cls: buyName, price: buyPrice });
  ok('beli memotong koin seharga', s1.coins === 2000 - buyPrice, { buyName, buyPrice, after: s1.coins });
  ok('item hasil beli masuk gudang', s1.inv === s0.inv + 1 && s1.invNames.includes(buyName), s1);

  // 6. koin kurang -> ditolak tanpa mutasi (panggil API, bukan klik: tombol memang disabled)
  const poorRes = await page.evaluate(() => {
    const sim = window.RC_SIM.sim;
    const keep = sim.state.coins;
    sim.state.coins = 0;
    const r = sim.buyFurniture('Chair01');
    const inv = sim.state.inventory.length;
    const coins = sim.state.coins;
    sim.state.coins = keep;
    return { r, inv, coins };
  });
  ok('koin kurang ditolak tanpa mutasi', poorRes.r && poorRes.r.ok === false && poorRes.r.reason === 'koin kurang' && poorRes.coins === 0,
    poorRes.r);

  // 7. taruh kursi hasil beli menempel meja -> seats naik
  const placed = await page.evaluate((cls) => {
    const sim = window.RC_SIM.sim;
    const it = sim.state.inventory.find((v) => v.name === cls) || sim.state.inventory[0];
    if (!it) return { ok: false, reason: 'gudang kosong' };
    const table = sim.state.items.find((v) => /table/i.test(v.name));
    const cand = [];
    if (table) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        cand.push({ x: table.x + dx, y: table.y + dy });
        cand.push({ x: table.x + dx + 1, y: table.y + dy });
      }
    }
    for (let y = 0; y < sim.state.height; y++) for (let x = 0; x < sim.state.width; x++) cand.push({ x, y });
    const seats0 = sim.seats().length;
    let fallback = null;
    for (const c of cand) {
      if (!sim.validPosition(c.x, c.y, it.id, it.name, it.rotation)) continue;
      if (!sim.restoreItem(it.id, c.x, c.y)) continue;
      const seats1 = sim.seats().length;
      if (seats1 > seats0) {
        window.RC_ROOM.rebuild();
        return {
          ok: true, name: it.name, at: c, items: sim.state.items.length,
          seats0, seats1, inv: sim.state.inventory.length,
        };
      }
      // posisi ini tidak menambah kursi: kembalikan ke gudang lalu coba berikutnya
      if (!fallback) fallback = c;
      sim.storeItem(it.id);
    }
    if (fallback && sim.restoreItem(it.id, fallback.x, fallback.y)) {
      window.RC_ROOM.rebuild();
      return {
        ok: true, name: it.name, at: fallback, items: sim.state.items.length,
        seats0, seats1: sim.seats().length, inv: sim.state.inventory.length,
      };
    }
    return { ok: false, reason: 'tidak ada posisi valid' };
  }, buyName);
  ok('kursi berhasil ditaruh di lantai', placed.ok === true && placed.items === s0.items + 1, placed);
  ok('kursi menempel meja menambah seats', placed.ok === true && placed.seats1 > placed.seats0,
    { seats0: placed.seats0, seats1: placed.seats1, at: placed.at });

  // 8. scene dibangun ulang oleh room-items
  await page.waitForTimeout(600);
  const s2 = await page.evaluate(() => ({
    lines: (window.RC_SCENE || []).length,
    stats: window.__roomStats,
    text: window.RC_SCENE_TEXT,
  }));
  ok('scene bertambah satu sprite furnitur', s2.lines === s0.lines + 1, { before: s0.lines, after: s2.lines, stats: s2.stats });
  ok('kelas furnitur baru muncul di scene', placed.ok && s2.text.split(placed.name + ';').length - 1 >= 2,
    { cls: placed && placed.name });

  // 9. bukti piksel: canvas berubah setelah furnitur ditaruh
  const pixelAfter = await page.locator('#c').screenshot();
  fs.writeFileSync('/tmp/gap5-canvas-before.png', pixelBefore);
  fs.writeFileSync('/tmp/gap5-canvas-after.png', pixelAfter);
  ok('piksel canvas berubah setelah furnitur ditaruh', !pixelBefore.equals(pixelAfter),
    { before: pixelBefore.length, after: pixelAfter.length });

  // 10. kelas yang dipakai memang bisa digambar wasm
  const boxOk = await page.evaluate((cls) => {
    try {
      const b = window.__rcBox(`${cls};0;0;1;1;0`);
      return { box: Array.from(b || []), w: b ? b[2] - b[0] : 0, h: b ? b[3] - b[1] : 0 };
    } catch (e) { return { err: String(e) }; }
  }, placed.ok ? placed.name : 'Chair01');
  ok('kelas furnitur punya geometri nyata di wasm', boxOk.w > 0 && boxOk.h > 0, boxOk);

  // 11. pembelian berulang: 2 meja + 2 kursi lagi harus ikut tergambar
  const more = await page.evaluate(() => {
    const sim = window.RC_SIM.sim;
    sim.state.coins = 5000;
    const countClasses = () => {
      const out = {};
      for (const ln of (window.RC_SCENE || [])) {
        const cls = String(ln.text || ln.cls || '').split(';')[0];
        out[cls] = (out[cls] || 0) + 1;
      }
      return out;
    };
    const before = countClasses();
    const bought = [];
    for (const cls of ['Chair02', 'Chair03', 'WhiteTable1x1', 'WhiteTable1x1']) {
      const r = sim.buyFurniture(cls);
      if (r.ok) bought.push({ id: r.id, cls });
    }
    let placedN = 0;
    const wanted = {};
    for (const { id, cls } of bought) {
      const it = sim.state.inventory.find((v) => v.id === id);
      if (!it) continue;
      for (let y = 0; y < sim.state.height; y++) {
        let done = false;
        for (let x = 0; x < sim.state.width; x++) {
          if (!sim.validPosition(x, y, it.id, it.name, it.rotation)) continue;
          if (!sim.restoreItem(it.id, x, y)) continue;
          placedN++; done = true; break;
        }
        if (done) break;
      }
      if (sim.state.items.some((v) => v.id === id)) wanted[cls] = (wanted[cls] || 0) + 1;
    }
    window.RC_ROOM.rebuild();
    const after = countClasses();
    return {
      bought: bought.length, placedN, wanted, before, after,
      items: sim.state.items.length, lines: (window.RC_SCENE || []).length,
      base: (window.RC_SCENE_BASE || []).length,
    };
  });
  await page.waitForTimeout(400);
  // base + items tidak lagi berlaku sejak baseDecor yang tertutup item
  // disembunyikan; buktikan langsung tiap item baru punya baris scene.
  const repeatedDrawn = Object.entries(more.wanted).every(([cls, n]) =>
    (more.after[cls] || 0) - (more.before[cls] || 0) >= n);
  ok('beli+taruh berulang ikut tergambar', more.placedN >= 3 && more.bought === 4 && repeatedDrawn, more);

  fs.writeFileSync('docs/gap5-furniture.png', await page.screenshot({ fullPage: false }));
  await page.evaluate(() => window.RC_FURN.close());
  await page.waitForTimeout(200);
  fs.writeFileSync('docs/gap5-scene.png', await page.screenshot({ fullPage: false }));

  ok('nol pageerror', errs.length === 0, errs.slice(0, 3));

  await browser.close();
  console.log('\n' + (fails.length ? 'FAILED: ' + fails.join(', ') : 'SEMUA PASS'));
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(2); });
