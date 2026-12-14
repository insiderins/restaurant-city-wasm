/* Uji interaksi UI: zoom, fit, tooltip nama kelas.
 * Pakai: node tools/uitest.cjs [URL]
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.argv[2] || 'http://127.0.0.1:8973/';
/* HUD asli menutup total chrome lama (#rc-zoom-*, #rc-toolbar). Uji ini
 * menguji chrome lama itu, jadi harus dibuka lewat escape hatch ?chrome=dev. */
const DEV = URL + (URL.includes('?') ? '&' : '?') + 'chrome=dev';
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto(DEV, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.RCView && window.__rcPicking, { timeout: 120000 });

  const s0 = await p.evaluate(() => window.RCView.view.s);
  // Tombol lama #zin/#zout/#zfit disembunyikan CSS; HUD memakai proxy #rc-zoom-*.
  const zin = (await p.$('#rc-zoom-in')) ? '#rc-zoom-in' : '#zin';
  const zfit = (await p.$('#rc-zoom-track')) ? '#rc-zoom-track' : '#zfit';
  await p.click(zin);
  const s1 = await p.evaluate(() => window.RCView.view.s);
  await p.click(zfit);
  const s2 = await p.evaluate(() => window.RCView.view.s);

  // arahkan kursor ke tengah meja pertama (world -> layar)
  const at = await p.evaluate(() => {
    // meja bisa berganti material (WhiteTable1x1 -> WoodenTable): pilih by pola
    const l = window.RC_SCENE_TEXT.split('\n').find(x => /Table/i.test(x.split(';')[0]));
    const b = window.__rcBox(l);
    const v = window.RCView.view, k = innerWidth / window.RCView.size().w;
    // titik atas meja: kursi menutupi bagian tengah, jadi ambil 25% tinggi
    const wx = (b[0] + b[2]) / 2, wy = b[1] + (b[3] - b[1]) * 0.25;
    return { x: (wx * v.s + v.x) * k, y: (wy * v.s + v.y) * k };
  });
  await p.mouse.move(at.x, at.y);
  await p.waitForTimeout(200);
  const tip = await p.$eval('#tip', e => e.classList.contains('on') ? e.textContent : '');

  await b.close();
  const isCls = /^[A-Za-z][A-Za-z0-9_]*$/.test(tip);
  const ok = Math.abs(s1 / s0 - 1.25) < 0.01 && Math.abs(s2 - s0) < 1e-6 && isCls && !errs.length;
  console.log(JSON.stringify({ zoom: +(s1 / s0).toFixed(3), refit: +Math.abs(s2 - s0).toFixed(6), tip, errs }));
  if (!ok) { console.error('UI FAIL'); process.exit(1); }
  console.log('UI PASS');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
