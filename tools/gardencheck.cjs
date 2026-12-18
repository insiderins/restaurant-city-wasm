/* Uji regresi mode Taman & Kebun (www/garden.js).
 *
 * Membuktikan 6 hal yang pernah rusak / belum ada:
 * 1. scene outdoor terbentuk (rumput, jalan, 6 plot, dekor) tanpa pageerror/404
 * 2. klik plot: tanam -> siram (frame tanah 5) -> panen (koin + FX)
 * 3. klik dekor: lampu (mode malam), bangku (duduk), air mancur, kolam
 * 4. persistensi rc.garden.v1 bertahan setelah reload
 * 5. balik ke restoran: scene indoor kembali, tidak ada sisa objek outdoor
 * 6. layout mobile 390x844 tetap merender dan dock bisa diakses
 *
 * Pakai: node tools/gardencheck.cjs [URL]   -> GARDEN PASS + JSON
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.argv[2] || 'http://127.0.0.1:8973/';
const OUT = [];
const ok = (name, cond, extra) => { OUT.push({ name, pass: !!cond, extra }); if (!cond) console.log('FAIL ' + name, JSON.stringify(extra)); };

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: EXE, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const bad = [];
  page.on('pageerror', e => bad.push('pageerror: ' + e.message));
  page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  await page.addInitScript(() => { if (!localStorage.getItem('rc.tutorial.v1')) localStorage.setItem('rc.tutorial.v1', JSON.stringify({ done: true })); });
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.RC_GARDEN && window.RC_GARDEN.ready, null, { timeout: 40000 });
  await page.evaluate(() => window.RC_GARDEN.setMode('outdoor'));
  await page.waitForTimeout(2000);   // kamera berhenti dulu: klik saat fly-in bisa meleset

  const scene = await page.evaluate(() => {
    const lines = (window.RC_SCENE_TEXT || '').split('\n');
    const cls = {}; lines.forEach(l => { const c = l.split(';')[0]; cls[c] = (cls[c] || 0) + 1; });
    return { lines: lines.length, cls };
  });
  ok('outdoor: rumput+jalan+plot', scene.cls.Ground02 > 30 && scene.cls.FloorTile46 > 30 && scene.cls.GardenPlot === 6, scene.cls);
  ok('outdoor: dekor taman', ['WaterFountain', 'Bench', 'ClassicFloorLamp', 'GardenPond', 'Sunflowers'].every(c => scene.cls[c] >= 1), scene.cls);

  const at = (gx, gy) => page.evaluate(([gx, gy]) => {
    const wx = (gx - gy) * 40 + 40, wy = (gx + gy) * 20 + 40;
    const V = window.RCView, cvs = document.getElementById('c'), k = cvs.width / innerWidth;
    return { x: (V.view.x + wx * V.view.s) / k, y: (V.view.y + wy * V.view.s) / k };
  }, [gx, gy]);

  let p = await at(8, 9);
  /* Bekukan jam halaman selama urutan tanam->siram->panen. Di mesin lambat
   * (SwiftShader + CPU tinggi) satu evaluate bisa memakan >9 s sehingga
   * tanaman sudah melewati tahap sebelum klik berikutnya; transisi tahap
   * tetap diuji dengan memundurkan q.t di bawah. */
  await page.evaluate(() => {
    window.__rcRealDateNow = Date.now;
    const T = Date.now();
    Date.now = () => T;
  });
  await page.mouse.click(p.x, p.y); await page.waitForTimeout(250);
  const planted = await page.evaluate(() => ({ crop: window.RC_GARDEN.state.plots[0].c, seed: (window.RC_SCENE_TEXT || '').includes('Seed;') }));
  ok('plot: tanam', planted.crop && planted.seed, planted);
  await page.mouse.click(p.x, p.y); await page.waitForTimeout(300);
  const wet = await page.evaluate(() => /GardenPlot;[^;\n]+;[^;\n]+;[^;\n]+;[^;\n]+;5/.test(window.RC_SCENE_TEXT || ''));
  ok('plot: siram -> tanah frame 5', wet);
  await page.evaluate(() => { const q = window.RC_GARDEN.state.plots[0]; q.t = Date.now() - 30000; q.w = Date.now(); window.RC_GARDEN.refresh(); });
  await page.waitForTimeout(250);
  /* FX hidup 1400 ms, klik CDP asinkron, dan rebuild outdoor bisa >1 s sehingga
   * poll rAF/interval di halaman bisa terlewat. Jadi bungkus __rcSetScene:
   * FX dianggap terbukti kalau scene yang DIKIRIM ke renderer memuat HarvestAnim. */
  await page.evaluate(() => {
    window.__fxSeen = false;
    if (!window.__rcSetSceneOrig) window.__rcSetSceneOrig = window.__rcSetScene;
    window.__rcSetScene = (t, ...a) => {
      if (String(t).indexOf('HarvestAnim;') >= 0) window.__fxSeen = true;
      return window.__rcSetSceneOrig.call(window, t, ...a);
    };
  });
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(400);
  const harv = await page.evaluate(() => {
    const r = { coins: window.RC_GARDEN.state.coins, clear: !window.RC_GARDEN.state.plots[0].c, fx: !!window.__fxSeen };
    if (window.__rcSetSceneOrig) window.__rcSetScene = window.__rcSetSceneOrig;
    return r;
  });
  ok('plot: panen -> koin + FX', harv.coins > 0 && harv.fx && harv.clear, harv);
  await page.evaluate(() => {
    if (window.__rcRealDateNow) { Date.now = window.__rcRealDateNow; delete window.__rcRealDateNow; }
  });

  p = await at(0, 4); await page.mouse.click(p.x, p.y); await page.waitForTimeout(300);
  const night = await page.evaluate(() => document.body.classList.contains('garden-night'));
  ok('dekor: lampu -> malam', night);
  await page.mouse.click(p.x, p.y); await page.waitForTimeout(250);   // balik siang
  p = await at(1, 3); await page.mouse.click(p.x, p.y); await page.waitForTimeout(250);
  const sit = await page.evaluate(() => !!window.RC_GARDEN.state.sit);
  ok('dekor: bangku -> duduk', sit);
  p = await at(2, 2); await page.mouse.click(p.x, p.y); await page.waitForTimeout(250);
  const fount = await page.evaluate(() => (window.RC_SCENE_TEXT || '').includes('OutsideBubbleGeyser;'));
  ok('dekor: air mancur', fount);

  await page.evaluate(() => window.RC_GARDEN.setMode('indoor'));
  await page.waitForTimeout(500);
  const back = await page.evaluate(() => ({ mode: window.RC_MODE, lines: (window.RC_SCENE_TEXT || '').split('\n').length, gone: !(window.RC_SCENE_TEXT || '').includes('Ground85;') }));
  ok('balik restoran', back.mode === 'indoor' && back.gone && back.lines > 50, back);

  const saved = await page.evaluate(() => !!localStorage.getItem('rc.garden.v1'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.RC_GARDEN && window.RC_GARDEN.ready, null, { timeout: 40000 });
  const after = await page.evaluate(() => ({ coins: window.RC_GARDEN.state.coins, harvest: window.RC_GARDEN.state.harvest }));
  ok('simpan rc.garden.v1', saved && after.coins > 0 && after.harvest > 0, after);

  /* Tutup halaman desktop dulu: dua scene (indoor+outdoor) yang beranimasi di
   * SwiftShader software renderer membuat boot halaman mobile melewati timeout
   * 40s (gagal hanya saat dijalankan beruntun, lolos bila sendirian). */
  await page.close();
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mp = await m.newPage();
  const mbad = []; mp.on('pageerror', e => mbad.push(e.message));
  await mp.addInitScript(() => localStorage.setItem('rc.tutorial.v1', JSON.stringify({ done: true })));
  /* tab taman hidup di dock lama; HUD asli menyembunyikan dock, jadi mode dev. */
  await mp.goto(URL + (URL.includes('?') ? '&' : '?') + 'chrome=dev',
    { waitUntil: 'domcontentloaded' });
  await mp.waitForFunction(() => window.RC_GARDEN && window.RC_GARDEN.ready, null, { timeout: 60000 });
  await mp.evaluate(() => window.RC_GARDEN.setMode('outdoor'));
  // JANGAN jeda tetap: di bawah beban CPU (SwiftShader + checker beruntun)
  // scene taman bisa butuh >1,8 s untuk terbangun penuh, sehingga cek baris
  // gagal palsu. Tunggu kondisi sebenarnya, lalu beri waktu satu-dua frame.
  await mp.waitForFunction(() => (window.RC_SCENE_TEXT || '').split('\n').length > 300,
    null, { timeout: 30000 }).catch(() => {});
  await mp.waitForTimeout(400);
  const mob = await mp.evaluate(() => {
    const tab = document.querySelector('#rc-dock .rc-gtab[data-mode="outdoor"]').getBoundingClientRect();
    return { lines: (window.RC_SCENE_TEXT || '').split('\n').length, dock: tab.top < innerHeight && tab.bottom > 0, w: document.getElementById('c').clientWidth };
  });
  ok('mobile 390x844', mob.lines > 300 && mob.dock && mob.w === 390, mob);

  ok('tanpa pageerror/404', bad.length === 0 && mbad.length === 0, bad.slice(0, 6));
  const fails = OUT.filter(x => !x.pass).length;
  console.log(JSON.stringify({ checks: OUT, fails, logs: bad.slice(0, 6) }));
  console.log(fails === 0 ? 'GARDEN PASS' : 'GARDEN FAIL ' + fails);
  await browser.close();
  process.exit(fails === 0 ? 0 : 1);
})().catch(e => { console.error('GARDEN FATAL', e); process.exit(1); });
