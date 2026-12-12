/* Ukur bbox render (world px) tiap kelas unik di scene, via window.__rcBox milik app.js. */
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
  await new Promise(r => srv.listen(8977, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto('http://127.0.0.1:8977/', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.__rcBox && window.RC_SCENE_TEXT, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(5000);
  const rows = await p.evaluate(() => {
    const seen = new Set(), out = [];
    for (const line of window.RC_SCENE_TEXT.split('\n')) {
      const cls = line.split(';')[0];
      if (seen.has(cls)) continue; seen.add(cls);
      let bx = null; try { bx = window.__rcBox(line); } catch (e) { bx = 'ERR ' + e.message; }
      out.push({ cls, line, box: Array.isArray(bx) ? bx.map(v => Math.round(v)) : bx,
        w: Array.isArray(bx) ? Math.round(bx[2] - bx[0]) : null, h: Array.isArray(bx) ? Math.round(bx[3] - bx[1]) : null });
    }
    return out;
  });
  await b.close(); srv.close();
  for (const r of rows) console.log(r.cls.padEnd(30), 'w=' + r.w, 'h=' + r.h, JSON.stringify(r.box));
})().catch(e => { console.error('FAIL', e.message); srv.close(); process.exit(1); });
