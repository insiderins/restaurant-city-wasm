/* Muat halaman bersih, laporkan kelas scene + histogram warna piksel kanvas. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'www');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
(async () => {
  await new Promise(r => srv.listen(8976, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto('http://127.0.0.1:8976/', { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(9000);
  const shot = await p.screenshot();
  fs.writeFileSync(path.join(__dirname, '..', 'shots', 'color-fresh.png'), shot);
  const info = await p.evaluate(() => {
    const counts = {};
    for (const o of window.RC_SCENE) counts[o.cls] = (counts[o.cls] || 0) + 1;
    return { classes: counts, sceneLen: window.RC_SCENE.length };
  });
  // histogram warna dari screenshot (di sisi node, lewat canvas halaman)
  const hist = await p.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; const m = {};
    for (let i = 0; i < d.length; i += 4 * 7) {
      const k = ((d[i] >> 5) << 6 | (d[i + 1] >> 5) << 3 | (d[i + 2] >> 5)).toString(8).padStart(3, '0');
      m[k] = (m[k] || 0) + 1;
    }
    const tot = Object.values(m).reduce((a, v) => a + v, 0);
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => {
      const n = parseInt(k, 8); const r = ((n >> 6) & 7) * 36 + 18, g = ((n >> 3) & 7) * 36 + 18, bl = (n & 7) * 36 + 18;
      return '#' + [r, g, bl].map(q => q.toString(16).padStart(2, '0')).join('') + ' ' + (100 * v / tot).toFixed(1) + '%';
    });
  }, shot.toString('base64'));
  await b.close(); srv.close();
  console.log(JSON.stringify({ info, topColors: hist }));
})().catch(e => { console.error('FAIL', e.message); srv.close(); process.exit(1); });
