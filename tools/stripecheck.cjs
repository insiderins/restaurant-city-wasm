/* Cari sumber garis merah-hitam: render beberapa kombinasi objek, hitung piksel merah tua & hitam pekat. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'www');
const OUT = path.join(__dirname, '..', 'shots');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
const VARIANTS = {
  table: ['WoodenTable;100;100;1;1'],
  chair: ['Chair01;100;100;1;1'],
  chairs2: ['Chair01;66;110;1;1', 'Chair01;134;110;1;1'],
  tableChairs: ['Chair01;66;110;1;1', 'WoodenTable;100;100;1;1', 'Chair01;134;110;1;1'],
  floorOnly: ['FloorTile34;100;100;1;1', 'FloorTile38;180;120;1;1'],
  floorTable: ['FloorTile34;100;100;1;1', 'WoodenTable;100;100;1;1'],
};
(async () => {
  await new Promise(r => srv.listen(8979, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await p.goto('http://127.0.0.1:8979/', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.__rcSetScene && window.RCView, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(4000);
  await p.evaluate(() => { document.getElementById('anim')?.click(); });   // bekukan animasi
  for (const [name, lines] of Object.entries(VARIANTS)) {
    await p.evaluate((t) => { window.__rcSetScene(t); window.RCView.fit(); }, lines.join('\n'));
    await p.waitForTimeout(700);
    const shot = await p.screenshot();
    fs.writeFileSync(path.join(OUT, 'stripe-' + name + '.png'), shot);
    const r = await p.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let red = 0, black = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] > 110 && d[i + 1] < 45 && d[i + 2] < 55) red++;
        else if (d[i] < 32 && d[i + 1] < 32 && d[i + 2] < 32 && d[i + 3] > 200) black++;
      }
      return { red, black };
    }, shot.toString('base64'));
    console.log(name.padEnd(12), JSON.stringify(r));
  }
  await b.close(); srv.close();
})().catch(e => { console.error('FAIL', e.message); srv.close(); process.exit(1); });
