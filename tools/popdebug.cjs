/* Diagnosa tumpukan teks di pil popularitas: daftar elemen di area itu + style komputasinya. */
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
  await new Promise(r => srv.listen(8981, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto('http://127.0.0.1:8981/', { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(7000);
  const r = await p.evaluate(() => {
    const pill = document.getElementById('rc-pop-pill');
    if (!pill) return { err: 'pil tidak ada' };
    const R = pill.getBoundingClientRect();
    const desc = el => {
      const cs = getComputedStyle(el), b = el.getBoundingClientRect();
      return { tag: el.tagName.toLowerCase(), id: el.id, cls: String(el.className).slice(0, 40), text: (el.textContent || '').trim().slice(0, 24),
        box: [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)], bg: cs.backgroundColor, bgImg: cs.backgroundImage.slice(0, 30),
        pos: cs.position, z: cs.zIndex, disp: cs.display, font: cs.fontSize };
    };
    const seen = new Map();
    for (let x = R.left - 10; x <= R.right + 60; x += 8)
      for (let y = R.top - 6; y <= R.bottom + 6; y += 6)
        for (const el of document.elementsFromPoint(x, y)) if (!seen.has(el) && el !== document.body && el !== document.documentElement) seen.set(el, desc(el));
    return { pill: desc(pill), kids: [...pill.children].map(desc), around: [...seen.values()] };
  });
  await b.close(); srv.close();
  console.log(JSON.stringify(r, null, 1));
})().catch(e => { console.error('FAIL', e.message); srv.close(); process.exit(1); });
