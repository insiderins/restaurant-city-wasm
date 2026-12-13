/* Bisect sumber garis merah-hitam: render scene asli, lalu hapus satu kelas per percobaan. */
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
const COUNT = async (p, shot) => p.evaluate(async (b64) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let red = 0, dark = 0, h = 2166136261;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] > 90 && d[i] > d[i + 1] * 2.2 && d[i] > d[i + 2] * 2) red++;
    if (d[i] < 40 && d[i + 1] < 40 && d[i + 2] < 40 && d[i + 3] > 200) dark++;
    if (i % 64 === 0) { h ^= d[i] | (d[i + 1] << 8) | (d[i + 2] << 16); h = Math.imul(h, 16777619); }
  }
  return { red, dark, hash: (h >>> 0).toString(16) };
}, shot.toString('base64'));
(async () => {
  await new Promise(r => srv.listen(8980, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto('http://127.0.0.1:8980/', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.__rcSetScene && window.RCView && window.RC_SCENE_TEXT, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(6000);
  // sembunyikan semua selain kanvas WebGL (#c) supaya hanya scene yang dihitung
  await p.addStyleTag({ content: 'body>*:not(#c){display:none!important} body{background:#fff!important}' });
  await p.evaluate(() => { document.getElementById('anim')?.click(); });   // bekukan animasi
  const full = await p.evaluate(() => window.RC_SCENE_TEXT);
  const lines = full.split('\n');
  const classes = [...new Set(lines.map(l => l.split(';')[0]))];
  const run = async (name, text) => {
    await p.evaluate((t) => { window.__rcSetScene(t); window.RCView.fit(); }, text);
    await p.waitForTimeout(800);
    const shot = await p.screenshot();
    if (name === 'BASELINE') fs.writeFileSync(path.join(OUT, 'stripe-baseline.png'), shot);
    const r = await COUNT(p, shot);
    console.log(name.padEnd(32), JSON.stringify(r));
    return r;
  };
  const base = await run('BASELINE', full);
  if (!base.red) console.log('!! baseline tidak punya piksel merah: garis tidak muncul di sini, bisect tidak bermakna');
  for (const cls of classes) await run('tanpa ' + cls, lines.filter(l => l.split(';')[0] !== cls).join('\n'));
  await b.close(); srv.close();
})().catch(e => { console.error('FAIL', e.message); srv.close(); process.exit(1); });
