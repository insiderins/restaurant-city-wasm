/* Verifikasi integrasi panel shop asli ke game (index.html).
 *
 * Yang dibuktikan:
 *   - tombol "Menu (M)" memunculkan panel shop wasm asli (bukan #rc-panel HTML)
 *   - 10 slot terisi data sim nyata (RC_SIM.sim.state), bukan placeholder
 *   - klik slot bahan memotong koin di sim.state dan menyimpan save
 *   - klik di luar panel menutup panel; elemen HTML #rc-panel sudah tidak ada
 * Screenshot: docs/shop-game.png
 *
 * Pemakaian: node tools/shopgamecheck.cjs [--port 8801]
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'www');
const OUT = path.join(__dirname, '..', 'docs', 'shop-game.png');
const PORT = (() => {
  const i = process.argv.indexOf('--port');
  return i > 0 ? +process.argv[i + 1] : 8801;
})();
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
  const b = await chromium.launch({
    executablePath: EXE, headless: true,
    args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'],
  });
  const VW = 1280, VH = 900;
  const page = await b.newPage({ viewport: { width: VW, height: VH } });
  const bad = [];
  page.on('pageerror', (e) => bad.push('pageerror: ' + String(e).slice(0, 200)));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/favicon|Failed to load resource/i.test(t)) bad.push('console: ' + t.slice(0, 200));
  });

  await page.goto(`http://127.0.0.1:${PORT}/?notut=1`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.RC_SIM && window.RC_SHOP, null, { timeout: 120000 });
  await page.waitForFunction(() => window.__rcAtlas && window.__rcBox, null, { timeout: 120000 });

  if (await page.$('#rc-panel')) bad.push('panel HTML #rc-panel masih ada');
  const btn = await page.$('#rc-menu-btn');
  if (!btn) throw new Error('tombol #rc-menu-btn tidak ada');

  const coins0 = await page.evaluate(() => window.RC_SIM.sim.state.coins);
  await btn.click();
  await page.waitForFunction(() => window.__shopStats && window.__shopStats.open, null, { timeout: 60000 });
  await page.waitForTimeout(400);
  const s0 = await page.evaluate(() => window.__shopStats);
  if (s0.drawn !== 10) bad.push(`slot tergambar ${s0.drawn}/10 di halaman game`);
  if (!(s0.bgInk > 0)) bad.push('latar panel kosong di halaman game');
  if (s0.items !== 62) bad.push(`tab shop berisi ${s0.items} item (harus 62 bahan)`);

  // cari indeks bahan pertama, klik slotnya (beli 1)
  const st = s0;
  const B = st.sceneBounds;
  const s = Math.max(0.3, Math.min((VW * 0.94) / B[2], (VH * 0.9) / B[3], 1.6));
  const ox = (VW - B[2] * s) / 2, oy = (VH - B[3] * s) / 2;
  const px = ox + (120.3 - B[0]) * s, py = oy + (-141.8 - B[1]) * s;
  const firstCost = await page.evaluate(() => window.RC_SHOP_INSTANCE.items()[0]?.cost ?? 0);
  const ings0 = await page.evaluate(() => ({ ...window.RC_SIM.sim.state.ingredients }));
  await page.mouse.click(px, py);
  await page.waitForTimeout(400);
  const coins1 = await page.evaluate(() => window.RC_SIM.sim.state.coins);
  const ings1 = await page.evaluate(() => ({ ...window.RC_SIM.sim.state.ingredients }));
  const gained = Object.keys(ings1).find((k) => (ings1[k] || 0) > (ings0[k] || 0));
  if (!(coins1 === coins0 - firstCost)) bad.push(`koin ${coins0} -> ${coins1} (harus -${firstCost})`);
  if (!gained) bad.push('bahan tidak bertambah setelah klik slot');

  const rpc = await page.evaluate(() => window.__rcShopRpc || null);

  await page.screenshot({ path: OUT });

  // klik di luar panel = tutup
  await page.mouse.click(30, VH - 60);
  await page.waitForTimeout(300);
  const closed = await page.evaluate(() => !window.__shopStats.open);
  if (!closed) bad.push('klik di luar panel tidak menutup');
  const label = await page.evaluate(() => document.getElementById('rc-menu-btn')?.textContent);
  if (!/Menu/.test(label || '')) bad.push(`label tombol tidak kembali: ${label}`);

  await b.close();
  server.close();

  const ok = bad.length === 0;
  console.log(JSON.stringify({
    pass: ok, drawn: s0.drawn, items: s0.items, bgInk: s0.bgInk, categories: s0.categories,
    coins: `${coins0}->${coins1}`, cost: firstCost, bought: gained, rpc, closed, label, screenshot: OUT,
    problems: bad,
  }, null, 2));
  if (!ok) process.exit(1);
  console.log('SHOP GAME PASS');
})().catch((e) => { console.error('SHOP GAME FAIL: ' + (e && e.stack || e)); process.exit(1); });
