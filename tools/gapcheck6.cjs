/* gapcheck6.cjs — bukti dua gap terakhir rc-lite-wasm:
 *
 *  A. TAB CASH (shop.js + cash-shop.js, port modul asli `_js_rc_cash_shop.js`)
 *     1. RC_CASH terpasang, config default `tienda:false` (sama seperti capture)
 *     2. offline: tab cash tidak berisi item karangan, status menyebut server
 *     3. server asli dimock (GET /api/cash/tienda) -> dialog terbuka + 3 paket
 *     4. pilih paket -> ringkasan = usd x cash_per_usd (rumus asli)
 *     5. nominal custom 5 USD -> +500 cash / +5000 koin
 *     6. nominal di bawah min ditolak (validAmount kosong)
 *     7. checkout gagal (rate_limited) -> status error, tidak crash
 *     8. tab cash di panel ItemChoosePanel memakai daftar paket yang sama
 *
 *  B. PROP ANIMASI SEBAGAI INSTANS SCENE (furniture-panel.js + wasm)
 *     9. kategori "Animasi" berisi kelas nyata frames>=9 (bukan karangan)
 *    10. beli prop animasi -> masuk gudang dengan harga turunan
 *    11. dua prop ditaruh di lantai -> scene memuat kelasnya
 *    12. geometri wasm berubah antar waktu untuk prop animasi (frame bergerak)
 *    13. kontrol statis (WhiteTable1x1) tidak berubah antar waktu
 *    14. piksel canvas berubah vs sebelum penempatan
 *    15. tidak ada pageerror
 *
 * Pemakaian: node tools/gapcheck6.cjs [url]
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

const SHOP = {
  user: 'insider', min: 3, max: 10000, cash_per_usd: 100, coins_per_usd: 1000,
  custom_gifts: [{ min_usd: 25, name: 'Koin Emas', n: 1 }],
  packs: [
    { id: 'p-small', name: 'Paket Kecil', usd: 3, cash: 300, coins: 3000, items: [] },
    { id: 'p-mid', name: 'Paket Sedang', usd: 10, cash: 1000, coins: 10000, items: [{ n: 2 }] },
    { id: 'p-big', name: 'Paket Besar', usd: 25, cash: 2500, coins: 25000, items: [{ n: 4 }] },
  ],
};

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
  await page.waitForFunction(() => window.RC_SIM && window.RC_SIM.sim && window.RC_CASH && window.RC_FURN,
    null, { timeout: 30000 });
  await page.waitForTimeout(1200);

  /* ---------------- A. TAB CASH ---------------- */
  const cash0 = await page.evaluate(() => ({
    mod: !!window.RC_CASH,
    tienda: window.RC_CASH.cfg.tienda,
    packs: window.RC_CASH.packs().length,
    hasApi: typeof window.RC_CASH.open === 'function',
  }));
  ok('modul RC_CASH terpasang dengan config capture (tienda:false)',
    cash0.mod && cash0.hasApi && cash0.tienda === false, cash0);

  // offline: bukaan tab cash memakai fallback jujur, tanpa item palsu
  const offline = await page.evaluate(async () => {
    let fallbackRan = false;
    const res = await window.RC_CASH.open(() => { fallbackRan = true; });
    return { res, fallbackRan, packs: window.RC_CASH.packs().length, stats: window.RC_CASH.stats };
  });
  ok('offline: tab cash jatuh ke fallback & tidak mengarang paket',
    offline.res === false && offline.fallbackRan === true && offline.packs === 0, offline);

  // server asli dimock: kontrak GET /api/cash/tienda
  const seen = [];
  await page.route('**/api/cash/**', async (route) => {
    const url = route.request().url();
    seen.push(url.replace(/^https?:\/\/[^/]+/, ''));
    if (/\/tienda/.test(url)) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SHOP) });
    }
    if (/\/checkout/.test(url)) {
      return route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ code: 'rate_limited' }) });
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"offline"}' });
  });

  const online = await page.evaluate(async () => {
    window.RC_CASH.cfg.tienda = true;
    const res = await window.RC_CASH.open();
    return {
      res, packs: window.RC_CASH.packs().length,
      dialogOpen: !!(window.RC_CASH.dialog && window.RC_CASH.dialog.open),
      cards: document.querySelectorAll('.rcc-pack').length,
      summary: (document.querySelector('.rcc-summary') || {}).textContent || '',
      selected: (document.querySelector('.rcc-pack[aria-pressed="true"]') || {}).getAttribute
        ? document.querySelector('.rcc-pack[aria-pressed="true"]').getAttribute('data-pack') : null,
    };
  });
  ok('GET /api/cash/tienda dipakai & dialog toko cash terbuka',
    online.res === true && online.dialogOpen === true && seen.some((u) => /\/tienda/.test(u)), { seen, online });

  // data harus benar-benar digambar, bukan hanya di state
  ok('katalog dari server -> kartu paket dirender', online.packs === 3 && online.cards === 3,
    { packs: online.packs, cards: online.cards });

  const math = await page.evaluate(() => {
    const pack = window.RC_CASH.packs().find((p) => p.id === 'p-mid');
    const el = document.querySelector('.rcc-pack[data-pack="p-mid"]');
    if (el) el.click();
    const custom = document.getElementById('rcc-custom');
    custom.value = '5';
    custom.dispatchEvent(new Event('input', { bubbles: true }));
    const out = {
      packSum: ((document.querySelector('.rcc-summary') || {}).textContent || ''),
      valid5: window.RC_CASH.validAmount(),
      packUsd: pack && pack.usd,
      packCash: pack && pack.cash,
    };
    custom.value = '1';
    custom.dispatchEvent(new Event('input', { bubbles: true }));
    out.validBelowMin = window.RC_CASH.validAmount();
    custom.value = '5';
    custom.dispatchEvent(new Event('input', { bubbles: true }));
    return out;
  });
  // 5 USD x 100 = 500 cash, 5 x 1000 = 5000 koin, bonus hadiah >= 25 tidak aktif
  ok('nominal custom dihitung dengan kurs asli (500 cash / 5000 koin)',
    /500/.test(math.packSum) && /5\.?0?00/.test(math.packSum) && math.valid5 === '5.00', math);
  ok('nominal di bawah min ditolak validAmount', math.validBelowMin === '', math);

  const pay = await page.evaluate(async () => {
    document.querySelector('.rcc-btn').click();
    await new Promise((r) => setTimeout(r, 600));
    return {
      status: ((document.querySelector('.rcc-status') || {}).textContent || ''),
      cls: ((document.querySelector('.rcc-status') || {}).className || ''),
      stats: window.RC_CASH.stats,
      seen: location.pathname,
    };
  });
  ok('checkout gagal server -> status error ramah, tanpa navigasi',
    /Terlalu sering|tidak tersedia/i.test(pay.status) && /error/.test(pay.cls)
      && pay.stats.errors > 0 && pay.seen === '/',
    { status: pay.status, errors: pay.stats.errors });

  // integrasi panel: tab cash memakai daftar paket yang sama
  const integ = await page.evaluate(async () => {
    window.RC_CASH.close();
    if (!window.RC_SHOP.instance) await window.RC_SHOP.toggle();   // mount + buka
    window.RC_SHOP.instance.open('cash');
    await new Promise((r) => setTimeout(r, 300));
    const s = window.__shopStats || {};
    return { tab: s.tab, cashPacks: s.cashPacks, items: window.RC_SHOP.instance.items().length,
      names: window.RC_SHOP.instance.items().map((i) => i.name) };
  });
  ok('tab Cash panel memuat 3 paket dari server', integ.tab === 'cash' && integ.cashPacks === 3
    && integ.items === 3 && integ.names.includes('Paket Sedang'), integ);

  await page.evaluate(() => { try { window.RC_SHOP.instance.close(); } catch (e) {} });

  /* ---------------- B. PROP ANIMASI ---------------- */
  const kinds = await page.evaluate(() => ({
    fish: window.RC_FURN.kind('FishTankHugeAnim'),
    vent: window.RC_FURN.kind('VentPropeller'),
    priceFish: window.RC_FURN.price('FishTankHugeAnim'),
    priceVent: window.RC_FURN.price('VentPropeller'),
    table: window.RC_FURN.kind('WhiteTable1x1'),
  }));
  ok('kategori Animasi nyata untuk kelas frames>=9',
    kinds.fish === 'anim' && kinds.vent === 'anim' && kinds.priceFish > 0 && kinds.priceVent > 0, kinds);

  const pixelBefore = await page.locator('#c').screenshot();

  // daftar baris kategori animasi di panel (DOM), bukti bukan konstanta mati
  const rows = await page.evaluate(async () => {
    if (!window.RC_FURN.isOpen()) window.RC_FURN.toggle();
    await new Promise((r) => setTimeout(r, 400));
    const tab = [...document.querySelectorAll('#rc-furn .tabs .tab')].find((b) => b.dataset.k === 'anim');
    if (tab) tab.click();
    await new Promise((r) => setTimeout(r, 300));
    return [...document.querySelectorAll('#rc-furn .row .nm b')].map((b) => b.textContent);
  });
  ok('panel menampilkan baris prop animasi asli', rows.includes('FishTankHugeAnim') && rows.length >= 10,
    { count: rows.length, sample: rows.slice(0, 5) });

  const bought = await page.evaluate(async () => {
    const sim = window.RC_SIM.sim;
    sim.state.coins = Math.max(sim.state.coins, 5000);
    const out = {};
    for (const name of ['FishTankHugeAnim', 'VentPropeller']) {
      const r = sim.buyFurniture(name);
      out[name] = { ok: !!(r && r.ok), price: r && r.price, panel: window.RC_FURN.price(name),
        reason: r && r.reason };
    }
    out.inv = sim.state.inventory.map((i) => i.name);
    out.coins = sim.state.coins;
    window.RC_FURN.close();
    return out;
  });
  ok('dua prop animasi bisa dibeli dan masuk gudang',
    bought.FishTankHugeAnim.ok && bought.VentPropeller.ok
      && bought.inv.includes('FishTankHugeAnim') && bought.inv.includes('VentPropeller'), bought);
  ok('harga panel = harga yang ditagih sim (kategori animasi konsisten)',
    bought.FishTankHugeAnim.price === bought.FishTankHugeAnim.panel
      && bought.VentPropeller.price === bought.VentPropeller.panel,
    { fish: bought.FishTankHugeAnim, vent: bought.VentPropeller });

  const placed = await page.evaluate(async () => {
    const sim = window.RC_SIM.sim;
    const out = [];
    const spots = [[0, 6], [1, 6], [0, 7], [1, 7], [6, 6], [7, 6], [6, 7], [7, 7], [4, 0], [5, 0]];
    for (const name of ['FishTankHugeAnim', 'VentPropeller']) {
      const it = sim.state.inventory.find((v) => v.name === name);
      if (!it) { out.push({ name, ok: false, reason: 'tidak di gudang' }); continue; }
      let done = null;
      for (const [x, y] of spots) {
        if (!sim.validPosition(x, y, it.id, name, it.rotation || 0)) continue;
        if (sim.restoreItem(it.id, x, y)) { done = { x, y }; break; }
      }
      out.push({ name, ok: !!done, at: done });
    }
    window.RC_ROOM.rebuild();
    await new Promise((r) => setTimeout(r, 500));
    return { out, items: sim.state.items.length, text: window.RC_SCENE_TEXT || '',
      room: window.__roomStats };
  });
  ok('prop animasi terpasang sebagai instans scene',
    placed.out.every((p) => p.ok) && /FishTankHugeAnim;/.test(placed.text) && /VentPropeller;/.test(placed.text),
    { placed: placed.out, items: placed.items, room: placed.room });

  // renderer: geometri berubah antar waktu HANYA untuk kelas animasi
  const anim = await page.evaluate(() => {
    const hash = (ms, line) => window.__rcAt(ms, line);
    const a0 = hash(0, 'FishTankHugeAnim;0;0;1;1');
    const a1 = hash(700, 'FishTankHugeAnim;0;0;1;1');
    const v0 = hash(0, 'VentPropeller;0;0;1;1');
    const v1 = hash(700, 'VentPropeller;0;0;1;1');
    const c0 = hash(0, 'WhiteTable1x1;0;0;1;1');
    const c1 = hash(700, 'WhiteTable1x1;0;0;1;1');
    // pulihkan scene permainan setelah probe
    window.__rcSetScene(window.RC_SCENE.join('\n'));
    return { a0, a1, v0, v1, c0, c1 };
  });
  ok('geometri FishTankHugeAnim berubah antar frame (animasi nyata)',
    anim.a0.hash !== anim.a1.hash && anim.a0.verts > 0, { t0: anim.a0, t700: anim.a1 });
  ok('geometri VentPropeller berubah antar frame',
    anim.v0.hash !== anim.v1.hash && anim.v0.verts > 0, { t0: anim.v0, t700: anim.v1 });
  ok('kontrol statis WhiteTable1x1 tetap sama antar frame',
    anim.c0.hash === anim.c1.hash, { t0: anim.c0, t700: anim.c1 });

  await page.evaluate(() => window.__rcRenderNow());
  await page.waitForTimeout(350);
  const pixelAfter = await page.locator('#c').screenshot();
  fs.writeFileSync('/tmp/gap6-canvas-before.png', pixelBefore);
  fs.writeFileSync('/tmp/gap6-canvas-after.png', pixelAfter);
  ok('piksel canvas berubah setelah prop animasi ditaruh', !pixelBefore.equals(pixelAfter),
    { before: pixelBefore.length, after: pixelAfter.length });

  ok('tidak ada pageerror', errs.length === 0, errs.slice(0, 3));

  await browser.close();
  console.log('\n' + (fails.length ? `GAGAL ${fails.length}: ${fails.join(' | ')}` : 'SEMUA CEK LULUS'));
  process.exit(fails.length ? 1 : 0);
})();
