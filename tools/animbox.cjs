/* Ukur bbox tiap kelas scene SELAMA animasi berjalan (bukan hanya frame 0).
   Satu kelas ditaruh sendirian lewat __rcSetScene, lalu bbox vertex dibaca berulang. */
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
const CLASSES = (process.env.CLS || 'Chair01,Stove13Up,WoodenTable,StainlessSteelKitchenCounter,DoubleSaloonDoorAnim,PottedPalmtree,Sunflowers,ClassicFloorLamp,LargeFlowerPot,Wall4,FloorTile34').split(',');
(async () => {
  await new Promise(r => srv.listen(8978, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto('http://127.0.0.1:8978/', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.__rcSetScene && window.__rc, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(4000);
  for (const cls of CLASSES) {
    const r = await p.evaluate(async (cls) => {
      window.__rcSetScene(cls + ';0;0;1;1');
      const w = window.__rc, seen = new Set();
      let minW = 1e9, maxW = -1e9, minH = 1e9, maxH = -1e9, minX = 1e9, maxX = -1e9, maxTri = 0, samples = 0;
      const t0 = performance.now();
      while (performance.now() - t0 < 3200) {
        const n = w.exports.rc_vertex_len();
        const v = new Float32Array(w.exports.memory.buffer, w.exports.rc_verts(), n);
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (let i = 0; i < n; i += 7) { if (v[i] < x0) x0 = v[i]; if (v[i] > x1) x1 = v[i]; if (v[i + 1] < y0) y0 = v[i + 1]; if (v[i + 1] > y1) y1 = v[i + 1]; }
        if (n) {
          minW = Math.min(minW, x1 - x0); maxW = Math.max(maxW, x1 - x0);
          minH = Math.min(minH, y1 - y0); maxH = Math.max(maxH, y1 - y0);
          minX = Math.min(minX, x0); maxX = Math.max(maxX, x1);
          maxTri = Math.max(maxTri, n / 7);
          seen.add(Math.round(x0) + ',' + Math.round(y0) + ',' + Math.round(x1) + ',' + Math.round(y1) + ',' + n);
          samples++;
        }
        await new Promise(r => setTimeout(r, 25));
      }
      return { w: [Math.round(minW), Math.round(maxW)], h: [Math.round(minH), Math.round(maxH)], x: [Math.round(minX), Math.round(maxX)], distinctShapes: seen.size, maxVerts: maxTri, samples };
    }, cls);
    console.log(cls.padEnd(30), JSON.stringify(r));
  }
  await b.close(); srv.close();
})().catch(e => { console.error('FAIL', e.message); srv.close(); process.exit(1); });
