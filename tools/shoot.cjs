/* Uji render rc-lite-wasm: buka halaman, ambil HUD, screenshot. */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.env.URL || 'http://127.0.0.1:8973/';
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const logs = [];
  p.on('console', m => { const t = m.text(); if (!/favicon/.test(t) && !/404 \(File not found\)/.test(t)) logs.push(m.type() + ': ' + t.slice(0, 200)); });
  p.on('pageerror', e => logs.push('pageerror: ' + String(e).slice(0, 200)));
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => document.title.includes('RC Lite') || document.getElementById('hud').textContent.includes('ERROR'), { timeout: 120000 }).catch(() => {});
  await p.waitForTimeout(2500);
  const hud = await p.$eval('#hud', el => el.innerText);
  const info = await p.$eval('#hud', el => el.dataset.info || '');
  await p.screenshot({ path: '/Users/promac/Projects/rc-lite-wasm/docs/shot.png' });
  await b.close();
  const m = hud.match(/subpath\s+(\d+).*?tri\s+([\d,]+)/s);
  const ok = m && +m[1] > 500 && +m[2].replace(/,/g, '') > 15000 && !hud.includes('ERROR');
  console.log(JSON.stringify({ ok, subpaths: m ? +m[1] : 0, tris: m ? +m[2].replace(/,/g, '') : 0, logs: logs.slice(0, 4) }));
  if (!ok) { console.error('SMOKE FAIL'); process.exit(1); }
  console.log('SMOKE PASS');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
