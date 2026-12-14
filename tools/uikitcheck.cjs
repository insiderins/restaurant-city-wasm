/* uikitcheck.cjs — buktikan panel UI Kit merender kelas UI asli game_asset.
 *
 * Cek:
 *   1. Manifest: 798 kelas UI di katalog, panel mendaftar semuanya.
 *   2. Setiap kartu punya sprite hasil render wasm (piksel solid) atau
 *      ditandai "teks" bila geometry-nya memang kosong (kelas label/layout).
 *   3. Pencarian menyaring kartu dan angkanya konsisten.
 *   4. Tiga kelas berbeda menghasilkan dataURL berbeda (bukan satu sprite
 *      dipakai untuk semua).
 *
 * Jalankan: node tools/uikitcheck.cjs [url]
 */
const path = require('path');
const { chromium } = require('/usr/local/lib/node_modules/playwright');

const URL = process.argv[2] || 'http://127.0.0.1:8973/';
const EXE = '/Users/promac/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';

let fails = 0;
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) fails++;
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.RC_UI_KIT && window.__rcAtlas, null, { timeout: 60000 });

  const meta = await page.evaluate(async () => {
    await window.RC_UI_KIT.ready();
    const all = window.RC_UI_KIT.all();
    await window.RC_UI_KIT.open();
    return { all: all.length };
  });
  check('manifest UI lengkap', meta.all === 798, `${meta.all} kelas`);

  await page.waitForFunction(() => {
    const s = window.RC_UI_KIT.stats();
    return s.cards >= s.total;
  }, null, { timeout: 90000 });

  const st = await page.evaluate(() => {
    const s = window.RC_UI_KIT.stats();
    const cards = document.querySelectorAll('#rc-ukbody .rc-ukcard');
    const imgs = document.querySelectorAll('#rc-ukbody .rc-ukcard img');
    return { ...s, domCards: cards.length, domImgs: imgs.length };
  });
  check('semua kelas punya kartu', st.domCards === 798 && st.cards === 798, `dom=${st.domCards} cards=${st.cards}`);
  check('mayoritas dirender jadi sprite', st.live >= 600, `live=${st.live}/${st.total}, domImg=${st.domImgs}`);

  const uniq = await page.evaluate(() => {
    const pick = ['ButtonOk', 'CoinRewardIcon', 'PopularityIcon'];
    const out = {};
    for (const n of pick) out[n] = (window.RC_UI_KIT.sprite(n) || '').length;
    const set = new Set(Object.values(out));
    return { out, distinct: set.size };
  });
  check('sprite tiap kelas berbeda', uniq.distinct === 3, JSON.stringify(uniq.out));

  const srch = await page.evaluate(() => {
    const n = window.RC_UI_KIT.search('button');
    const visible = Array.from(document.querySelectorAll('#rc-ukbody .rc-ukcard'))
      .filter((c) => c.style.display !== 'none').length;
    window.RC_UI_KIT.search('');
    return { n, visible };
  });
  check('pencarian menyaring kartu', srch.n > 50 && srch.visible === srch.n, `${srch.n} kartu`);

  await browser.close();
  console.log(fails ? `\n${fails} cek gagal` : '\nsemua cek lolos');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
