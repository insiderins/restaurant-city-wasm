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
  await p.waitForFunction(() => (window.RC_ORIG_HUD?.hits?.() || []).some((h) => h.id === 'zoom_in'), { timeout: 60000 });

  const s0 = await p.evaluate(() => window.RCView.view.s);
  // HUD asli memakai kanvas: zoom diuji lewat hotspot zoom_in/zoom_out.
  const hitAt = (id) => p.evaluate((name) => {
    const h = (window.RC_ORIG_HUD?.hits?.() || []).find((x) => x.id === name);
    return h ? { x: h.x + h.w / 2, y: h.y + h.h / 2 } : null;
  }, id);
  const zin = await hitAt('zoom_in');
  if (!zin) throw new Error('hotspot zoom_in tidak ada');
  await p.mouse.click(zin.x, zin.y);
  await p.waitForTimeout(150);
  const s1 = await p.evaluate(() => window.RCView.view.s);
  const zout = await hitAt('zoom_out');
  await p.mouse.click(zout.x, zout.y);
  await p.waitForTimeout(150);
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
  const ok = s1 > s0 * 1.1 && Math.abs(s2 - s0) < 1e-3 && isCls && !errs.length;
  console.log(JSON.stringify({ zoom: +(s1 / s0).toFixed(3), refit: +Math.abs(s2 - s0).toFixed(6), tip, errs }));
  if (!ok) { console.error('UI FAIL'); process.exit(1); }
  console.log('UI PASS');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
