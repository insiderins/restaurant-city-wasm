/* gap4shot.cjs — screenshot bukti gelombang 4: panel hadiah & popup foto.
 * Pakai server statis yang sudah jalan (default :8973, sama seperti checker).
 * Output: docs/gap4-gift.png, docs/gap4-photo.png
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');

function exe() {
  const root = path.join(process.env.HOME, 'Library/Caches/ms-playwright');
  for (const d of fs.readdirSync(root).filter((x) => x.startsWith('chromium-'))) {
    for (const arch of fs.readdirSync(path.join(root, d))) {
      for (const c of [
        path.join(root, d, arch, 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
        path.join(root, d, arch, 'Chromium.app/Contents/MacOS/Chromium'),
      ]) if (fs.existsSync(c)) return c;
    }
  }
  throw new Error('chromium tidak ada');
}
const URL = process.argv[2] || 'http://127.0.0.1:8973/';
const OUT = path.join(__dirname, '..', 'docs');

(async () => {
  const b = await chromium.launch({ executablePath: exe(), args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await p.addInitScript(() => {
    try {
      localStorage.setItem('rc.firsttime.v1', JSON.stringify({
        done: ['Tutorial1', 'Tutorial2', 'Tutorial3', 'Tutorial4', 'Tutorial5'],
        bits: {}, onboardingDone: true, avatar: 0,
      }));
    } catch (e) { /* abaikan */ }
  });
  await p.goto(URL, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.RC_GIFT && window.RC_PHOTO, null, { timeout: 30000 });
  await p.waitForTimeout(4000);

  // panel hadiah: pilih tetangga + bahan supaya tombol kirim hidup
  await p.evaluate(() => {
    const s = window.RC_SIM.sim.state;
    s.ingredients = Object.assign({ Tomato: 4, Saffron: 2 }, s.ingredients || {});
    s.gpRaw = 40 * 10; s.points = 40;
    window.RC_GIFT.pick('Chef Marta', 'Tomato');
    window.RC_GIFT.open();
  });
  await p.waitForTimeout(400);
  const g = await p.evaluate(() => {
    const r = document.getElementById('rc-gift-panel').getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
  });
  await p.screenshot({ path: path.join(OUT, 'gap4-gift.png'), clip: g });
  console.log('saved docs/gap4-gift.png', JSON.stringify(g));

  // popup foto (tanpa panel hadiah)
  await p.evaluate(() => { window.RC_GIFT.close(); window.RC_PHOTO.open(); });
  await p.waitForTimeout(600);
  const f = await p.evaluate(() => {
    const r = document.getElementById('rc-photo-panel').getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
  });
  await p.screenshot({ path: path.join(OUT, 'gap4-photo.png'), clip: f });
  console.log('saved docs/gap4-photo.png', JSON.stringify(f));
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
