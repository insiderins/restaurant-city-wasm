/* Verifikasi panel shop asli (ItemChooserScene, cid 2098) di rc-lite-wasm.
 *
 * Yang dibuktikan:
 *   - latar ItemChoosePanel + 10 slot ItemButton + 4 tab atas + 2 panah tergambar
 *     dari geometri wasm asli (tris > 0 dan piksel > 0), bukan kotak HTML
 *   - pindah tab mengganti isi slot (shop/own/new/cash)
 *   - panah mengganti halaman saat item > 10
 *   - klik slot di tab shop memotong koin dan menambah bahan di sim.state
 * Screenshot: docs/shop.png
 *
 * Pemakaian: node tools/shopcheck.cjs [--port 8799]
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'www');
const OUT = path.join(__dirname, '..', 'docs', 'shop.png');
const PORT = (() => {
  const i = process.argv.indexOf('--port');
  return i > 0 ? +process.argv[i + 1] : 8799;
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

/* koordinat layar sebuah titik scene (sama dengan fit() di shop.js) */
const sceneToScreen = (stats, x, y, vw, vh) => {
  const B = stats.sceneBounds;
  const s = Math.max(0.3, Math.min((vw * 0.94) / B[2], (vh * 0.9) / B[3], 1.6));
  return { x: (vw - B[2] * s) / 2 + (x - B[0]) * s, y: (vh - B[3] * s) / 2 + (y - B[1]) * s };
};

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

  await page.goto(`http://127.0.0.1:${PORT}/shop.html?packs=game_asset&libs=game_asset&notut=1`,
    { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__shopReady || window.__shopError, null, { timeout: 120000 });
  const err = await page.evaluate(() => window.__shopError || null);
  if (err) throw new Error('shop.js: ' + err);

  // sim tiruan: cukup state + save, supaya uji beli tidak butuh server/rpc
  await page.evaluate(() => {
    window.__saved = 0;
    window.RC_SIM = {
      sim: {
        state: {
          coins: 500, ingredients: { Tomato: 3 }, recipes: { 'Tomato and Basil Soup': 1 },
          items: [{ id: 1, name: 'WhiteTable1x1' }, { id: 2, name: 'Chair01' },
            { id: 3, name: 'Stove01' }, { id: 4, name: 'WhiteTable1x1' }],
          inventory: [{ id: 5, name: 'Chair01' }],
        },
        save() { window.__saved++; },
      },
    };
    window.RC_SHOP_INSTANCE.open('shop');
  });
  await page.waitForTimeout(400);

  const stats = () => page.evaluate(() => window.__shopStats);
  const s0 = await stats();
  if (!s0) throw new Error('__shopStats tidak ada');
  if (s0.drawn !== 10) bad.push(`slot tergambar ${s0.drawn}/10`);
  if (!(s0.bgTris > 0) || !(s0.bgInk > 0)) bad.push(`latar kosong tris=${s0.bgTris} ink=${s0.bgInk}`);
  if (!(s0.itemTris > 0) || !(s0.itemInk > 0)) bad.push(`slot kosong tris=${s0.itemTris} ink=${s0.itemInk}`);
  if (!s0.tabInk.every((n) => n > 0)) bad.push('tab atas ada yang kosong: ' + JSON.stringify(s0.tabInk));
  if (s0.categories !== 4) bad.push(`kategori terpasang ${s0.categories}/4`);
  if (s0.items !== 62) bad.push(`tab shop berisi ${s0.items} item (harus 62 bahan)`);

  // tab own -> furnitur milik pemain
  await page.evaluate(() => window.RC_SHOP_INSTANCE.open('own'));
  await page.waitForTimeout(250);
  const sOwn = await stats();
  if (sOwn.tab !== 'own') bad.push('tab own tidak aktif');
  if (sOwn.items !== 3) bad.push(`tab own berisi ${sOwn.items} item (harus 3 nama furnitur)`);

  // tab new -> resep katalog asli
  await page.evaluate(() => window.RC_SHOP_INSTANCE.open('new'));
  await page.waitForTimeout(250);
  const sNew = await stats();
  if (sNew.items !== 107) bad.push(`tab new berisi ${sNew.items} item (harus 107 resep)`);
  if (sNew.pages < 10) bad.push(`pagination resep cuma ${sNew.pages} halaman`);

  // panah halaman via klik nyata (klik kiri dari titik layar panah kanan)
  await page.evaluate(() => window.RC_SHOP_INSTANCE.open('shop'));
  await page.waitForTimeout(200);
  const st = await stats();
  const right = sceneToScreen(st, 606.6, -94.8, VW, VH);
  const before = (await stats()).page;
  await page.mouse.click(right.x, right.y);
  await page.waitForTimeout(250);
  const after = (await stats()).page;
  if (after !== before + 1) bad.push(`panah kanan tidak pindah halaman (${before} -> ${after})`);
  if ((await stats()).pages < 2) bad.push('shop harus >1 halaman (62 bahan / 10)');

  // kembali ke halaman 0 lalu beli 1 bahan lewat klik slot
  await page.evaluate(() => window.RC_SHOP_INSTANCE.open('shop'));
  await page.waitForTimeout(200);
  const s1 = await stats();
  const coins0 = s1.coins;
  const ing0 = await page.evaluate(() => ({ ...window.RC_SIM.sim.state.ingredients }));
  const slot0 = sceneToScreen(s1, 120.3, -141.8, VW, VH);   // mc_item0
  await page.mouse.click(slot0.x, slot0.y);
  await page.waitForTimeout(300);
  const coins1 = (await stats()).coins;
  const ing1 = await page.evaluate(() => ({ ...window.RC_SIM.sim.state.ingredients }));
  const bought = await page.evaluate(() => window.__saved);
  const added = Object.keys(ing1).find((k) => (ing1[k] || 0) > (ing0[k] || 0));
  if (!(coins1 < coins0)) bad.push(`koin tidak terpotong (${coins0} -> ${coins1})`);
  if (!added) bad.push('tidak ada bahan bertambah setelah klik slot');
  if (!bought) bad.push('sim.save() tidak dipanggil setelah beli');

  // klik tab atas ("New") lewat koordinat asli
  const tabNew = sceneToScreen(s1, 52.35, -267.95, VW, VH);
  await page.mouse.click(tabNew.x, tabNew.y);
  await page.waitForTimeout(250);
  const tabNow = (await stats()).tab;
  if (tabNow !== 'new') bad.push(`klik tab New tidak mengubah tab (${tabNow})`);

  // bukti piksel: panel harus menghasilkan banyak piksel tidak transparan
  const ink = await page.evaluate(() => {
    const cv = document.getElementById('rc-shop-canvas');
    const g = cv.getContext('2d');
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
    return n;
  });
  if (ink < 200000) bad.push(`piksel panel terlalu sedikit: ${ink}`);

  await page.screenshot({ path: OUT });
  const final = await stats();
  await b.close();
  server.close();

  const ok = bad.length === 0;
  console.log(JSON.stringify({
    pass: ok, slots: final.slots, drawn: final.drawn, items: final.items, pages: final.pages,
    bgTris: final.bgTris, bgInk: final.bgInk, itemTris: final.itemTris, itemInk: final.itemInk,
    tabInk: final.tabInk, categories: final.categories, scale: final.scale, ink,
    coins: `${coins0}->${coins1}`, bought: added, saves: bought, screenshot: OUT,
    problems: bad,
  }, null, 2));
  if (!ok) process.exit(1);
  console.log('SHOP PASS');
})().catch((e) => { console.error('SHOP FAIL: ' + (e && e.stack || e)); process.exit(1); });
