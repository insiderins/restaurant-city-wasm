/* Ukur cakupan aset rc-lite-wasm: berapa bagian dari 2.494 kelas library.json
 * yang benar-benar bisa di-instansiasi renderer produksi.
 *
 * Angka yang dilaporkan:
 *   katalog   — kelas di www/assets/catalog.json (hasil tools/gen-asset-catalog.py)
 *   terdaftar — resolve ke kelas di wasm setelah semua library dimuat
 *   bergeometri — tessellasi menghasilkan tri > 0
 *   tampil    — thumbnail punya piksel non-transparan (bukti visual)
 *   dipakai   — kelas yang muncul di scene game (index.html) + dekor taman
 *
 * Pakai:
 *   node tools/asset-coverage.cjs            -> ringkasan + docs/asset-coverage.json
 *   node tools/asset-coverage.cjs --min 50   -> exit 1 bila cakupan < 50%
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('/usr/local/lib/node_modules/playwright');

const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'www');
const OUT = path.join(__dirname, '..', 'docs', 'asset-coverage.json');
const PORT = +(process.env.PORT || 8799);
const MIN = (() => {
  const i = process.argv.indexOf('--min');
  return i > 0 ? +process.argv[i + 1] : 50;
})();
const LIBS = ['avatar_asset', 'game_asset', 'indoor_asset', 'ingredient_asset', 'outdoor_asset', 'perk_asset'];
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf',
};

function serve() {
  return new Promise((res) => {
    const s = http.createServer((req, rq) => {
      const url = decodeURIComponent(req.url.split('?')[0]);
      const f = path.join(ROOT, url === '/' ? 'index.html' : url);
      if (!f.startsWith(ROOT)) { rq.writeHead(403).end(); return; }
      fs.readFile(f, (err, buf) => {
        if (err) { rq.writeHead(404).end('no'); return; }
        rq.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
        rq.end(buf);
      });
    });
    s.listen(PORT, '127.0.0.1', () => res(s));
  });
}

(async () => {
  const server = await serve();
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const bad = [];
  page.on('pageerror', (e) => bad.push('pageerror: ' + String(e).slice(0, 200)));
  // "Failed to load resource" tanpa URL diabaikan di sini; handler `response`
  // menangkap URL aslinya (console 404 = favicon, bukan aset).
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() !== 'error' || /favicon|Failed to load resource/i.test(t)) return;
    bad.push('console: ' + t.slice(0, 200));
  });
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) bad.push(r.status() + ' ' + r.url()); });

  const qs = `packs=${LIBS.join(',')}&libs=${LIBS.join(',')}`;
  await page.goto(`http://127.0.0.1:${PORT}/catalog.html?${qs}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__catDone === true, null, { timeout: 300000 });
  const err = await page.evaluate(() => window.__catError || null);
  const stats = await page.evaluate(() => window.__catStats || null);
  await page.screenshot({ path: path.join(__dirname, '..', 'shots', 'catalog.png'), fullPage: false });
  // Bukti visual terarah: filter dropdown library dulu (grid dipaginasi 240 tile,
  // jadi area awal katalog hanya berisi avatar_asset yang memang tanpa geometri).
  const shotLib = (() => {
    const i = process.argv.indexOf('--shot-lib');
    return i > 0 ? process.argv[i + 1] : 'indoor_asset';
  })();
  const filtered = await page.evaluate((lib) => {
    const sel = document.getElementById('lib');
    if (!sel) return false;
    sel.value = lib;
    if (sel.value !== lib) return false;
    sel.dispatchEvent(new Event('change'));
    return true;
  }, shotLib);
  if (filtered) {
    await page.waitForTimeout(400);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(__dirname, '..', 'shots', `catalog-${shotLib}.png`), fullPage: false });
  }

  // Sisi pemakaian: kelas yang benar-benar dipakai scene game (index.html).
  const game = await b.newPage({ viewport: { width: 1440, height: 900 } });
  game.on('pageerror', () => {});
  await game.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'domcontentloaded' });
  await game.waitForFunction(() => window.__rcStats && window.RC_SCENE_TEXT, null, { timeout: 120000 });
  const used = await game.evaluate(() => {
    const txt = window.RC_SCENE_TEXT || '';
    const names = new Set();
    for (const line of txt.split('\n')) {
      const k = (line.split(';')[0] || '').trim();
      if (k) names.add(k);
    }
    const reg = new Set((window.__rcClassList() || '').split('\n').filter(Boolean).map((l) => l.split('\t')[0]));
    const resolved = [...names].filter((n) => reg.has(n) || reg.has('indoor_asset:' + n));
    return { sceneNames: names.size, resolved: resolved.length, sample: [...names].slice(0, 10) };
  });

  await b.close();
  server.close();

  const res = {
    at: new Date().toISOString(),
    catalog: stats,
    game: used,
    errors: bad,
    // Gate dinilai dari cakupan kelas BERGEOMETRI: kelas TextField dinamis
    // (tanpa shape/bitmap di pohonnya) memang tak bisa menghasilkan piksel
    // tanpa font engine, jadi tidak dihitung sebagai kegagalan cakupan.
    pass: !!stats && !err && bad.length === 0 && stats.percentGeometry >= MIN
      && stats.percentContent >= MIN,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(JSON.stringify(res, null, 2));
  if (err) console.error('ERROR katalog:', err);
  if (stats) {
    console.log(`\ncakupan semua kelas   : ${stats.visible}/${stats.total} = ${stats.percentVisible}%`);
    console.log(`cakupan bergeometri   : ${stats.geometryVisible}/${stats.geometryTotal} = ${stats.percentGeometry}%`);
    console.log(`cakupan berkonten     : ${stats.contentVisible}/${stats.contentTotal} = ${stats.percentContent}%`);
    console.log(`TextField (text layer): ${stats.textLayer}/${stats.textNeed} kelas teks berstring tampil` +
      ` (${stats.percentTextLayer}%) — ${stats.textNoString} TextField tanpa string awal (diisi runtime)`);
    console.log(`kerangka kosong SWF   : ${stats.total - stats.contentTotal} dari ${stats.total}`);
  }
  console.log(res.pass ? '\nASSET COVERAGE PASS' : `\nASSET COVERAGE FAIL (min ${MIN}%)`);
  process.exit(res.pass ? 0 : 1);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
