/* Tri per objek scene. Pakai: node tools/perobj.cjs [URL] */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.argv[2] || 'http://127.0.0.1:8973/';
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1024, height: 700 } });
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.__rcTris, { timeout: 120000 });
  const rows = await p.evaluate(() => window.RC_SCENE_TEXT.split('\n').map(l => ({ l, t: window.__rcTris(l) })));
  await b.close();
  const by = new Map();
  for (const r of rows) {
    const cls = r.l.split(';')[0];
    const e = by.get(cls) || { n: 0, tris: 0, zero: 0 };
    e.n++; e.tris += r.t; if (!r.t) e.zero++;
    by.set(cls, e);
  }
  for (const [cls, e] of [...by].sort((a, b) => a[1].tris - b[1].tris)) {
    console.log(`${String(e.tris).padStart(8)}  x${String(e.n).padStart(3)}  zero=${e.zero}  ${cls}`);
  }
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
