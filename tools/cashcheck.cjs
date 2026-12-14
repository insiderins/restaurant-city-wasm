/* cashcheck.cjs — buktikan katalog & harga cash dari data asli.
 *
 * Yang diuji:
 *   1. `assets/cash-catalog.json` hasil `tools/gen-cash-catalog.py`: 637 item,
 *      23 berharga Playfish cash, tiap item punya id/className/name/currency.
 *   2. Panel cash (`RC_CASH`) saat server /api/cash tidak ada: TIDAK menutup
 *      dialog, memuat katalog lokal, dan menampilkan 23 baris harga cash.
 *   3. Harga yang tampil sama dengan angka di katalog (bukan hasil karangan).
 *   4. Jalur server tetap dipakai lebih dulu (loadShop menembak /api/cash/tienda)
 *      — dibuktikan dengan menyuntik `RC_CASH.setShop()` dan memastikan panel
 *      merender paket server, bukan katalog lokal.
 *
 * Jalankan: node tools/cashcheck.cjs [url]
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('/usr/local/lib/node_modules/playwright');

const ROOT = path.resolve(__dirname, '..');
const URL = process.argv[2] || 'http://127.0.0.1:8973/';
const EXE = '/Users/promac/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';

let fails = 0;
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) fails++;
}

(async () => {
  const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/cash-catalog.json'), 'utf8'));
  const items = cat.groups.flatMap((g) => g.items || []);
  const cash = items.filter((i) => i.currency === 'cash');
  const priced = items.filter((i) => i.cost || i.cash);
  console.log(`cashcheck · ${URL}`);
  check('katalog lokal ada', cat.total === items.length && items.length === 637, `${items.length} item, byCurrency=${JSON.stringify(cat.byCurrency)}`);
  check('item berharga cash', cash.length === 23, `${cash.length} item`);
  // 61 item "other": musik, award, ukuran area, sepeda hadiah — memang tanpa harga.
  check('mayoritas item berharga', priced.length >= 570, `${priced.length}/${items.length}`);
  // 16 item (musik "No Music", tas cash) memang tanpa className di data asli.
  const named = items.filter((i) => i.id && i.className && i.name);
  check('nama & kelas terisi', named.length >= 620, `${named.length}/${items.length}`);

  const browser = await chromium.launch({ executablePath: EXE, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.RC_CASH && window.RC_CASH.catalog, null, { timeout: 40000 });

  const offline = await page.evaluate(async () => {
    const cash = window.RC_CASH;
    cash.cfg.tienda = true;
    window.RC_CASH_FORCE_OPEN = true;
    const ok = await cash.open();
    await new Promise((r) => setTimeout(r, 400));
    const rows = Array.from(document.querySelectorAll('.rcc-local-item')).map((row) => ({
      name: row.querySelector('.rcc-local-name')?.textContent || '',
      price: row.querySelector('.rcc-local-price')?.textContent || '',
    }));
    return {
      returned: ok,
      lastError: cash.stats.lastError,
      localItems: cash.stats.localItems || 0,
      catalogCash: (cash.catalog() || {}).cash || 0,
      rows,
      dialogOpen: !!(cash.dialog && cash.dialog.open),
      status: (document.querySelector('.rcc-status') || {}).textContent || '',
    };
  });

  check('panel tidak ditutup saat server absen', offline.dialogOpen, `status="${offline.status.slice(0, 60)}…"`);
  check('katalog lokal dimuat', offline.catalogCash === 23 && offline.localItems === 23, `cash=${offline.catalogCash} local=${offline.localItems}`);
  check('baris harga cash tampil', offline.rows.length === 23, `${offline.rows.length} baris`);

  const sample = cash.find((i) => i.cost) || cash[0];
  const shown = offline.rows.find((r) => r.name === sample.name);
  check('harga tampil = data katalog', !!shown && shown.price.includes(String(sample.cash)) && shown.price.includes(String(sample.cost)),
    `${sample.name}: "${shown ? shown.price : '—'}" vs ${sample.cash} cash / ${sample.cost} koin`);

  // Jalur server dipakai lebih dulu: suntik shop server lalu render ulang.
  const server = await page.evaluate(async () => {
    const cash = window.RC_CASH;
    cash.cfg.tienda = true;
    cash.setShop({
      user: 'tester', min: 3, max: 100, cash_per_usd: 100,
      packs: [{ id: 'p1', name: 'Paket Server', usd: 5, cash: 500, coins: 1000 }],
    });
    await cash.open();
    await new Promise((r) => setTimeout(r, 200));
    return {
      packs: document.querySelectorAll('.rcc-pack').length,
      local: document.querySelectorAll('.rcc-local-item').length,
      text: (document.querySelector('.rcc-body') || document.body).textContent.includes('Paket Server'),
    };
  });
  check('server tetap jalur utama', server.packs === 1 && server.local === 0 && server.text, `packs=${server.packs} local=${server.local}`);

  await browser.close();
  console.log(fails ? `\n${fails} cek gagal` : '\nsemua cek lolos');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
