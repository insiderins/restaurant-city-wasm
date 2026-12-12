/* Probe: render daftar kelas asli ke PNG untuk diperiksa.
 * Pakai: node tools/probe.cjs "FloorTile,Wall10,WhiteTable1x1" [cols]
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const list = process.argv[2] || 'FloorTile,Wall10,WhiteTable1x1';
const cols = process.argv[3] || '6';
const out = process.argv[4] || '/Users/promac/Projects/rc-lite-wasm/docs/probe.png';
const BASE = process.env.BASE || 'http://127.0.0.1:8973/';
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const logs = [];
  p.on('console', m => logs.push(m.type() + ': ' + m.text().slice(0, 200)));
  p.on('pageerror', e => logs.push('pageerror: ' + String(e).slice(0, 200)));
  const url = `${BASE}probe.html?list=${encodeURIComponent(list)}&cols=${cols}&cell=170`;
  await p.goto(url, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => document.title.startsWith('PROBE'), { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(600);
  const info = await p.evaluate(() => window.__probe || null);
  await p.screenshot({ path: out, fullPage: true });
  await b.close();
  console.log(JSON.stringify({ info, logs: logs.slice(0, 5), out }));
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
