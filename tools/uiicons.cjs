/* Render kelas aset asli (library.json) menjadi PNG transparan untuk UI DOM.
 * Pakai: node tools/uiicons.cjs LevelGating CoinRewardIcon CashIcon ...
 * Output: www/assets/ui/<Kelas>.png (trim otomatis, tanpa padding).
 * Catatan: __rcAtlas menggambar ke canvas utama 1:1 px lalu readPixels; kita
 * ambil pixels, cari bbox non-transparan, lalu encode PNG lewat canvas 2D.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('/usr/local/lib/node_modules/playwright');

const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const OUT = path.join(__dirname, '..', 'www', 'assets', 'ui');
const SIZE = 512;

(async () => {
  const names = process.argv.slice(2);
  if (!names.length) { console.error('kelas?'); process.exit(2); }
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ executablePath: EXE, headless: true });
  const p = await b.newPage({ viewport: { width: 900, height: 700 } });
  await p.goto(process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : 'http://127.0.0.1:8765/', { waitUntil: 'load' });
  await p.waitForFunction(() => window.__rcAtlas && window.__rcStats && window.__rcStats.classes > 0, { timeout: 120000 });
  // Kelas UI (mc_*, LevelGating, ikon) ada di library game_asset, bukan library
  // scene: daftarkan dulu + resolusi teksturnya, kalau tidak __rcAtlas kosong.
  const lib = process.argv.includes('--lib') ? process.argv[process.argv.indexOf('--lib') + 1] : 'game_asset';
  await p.evaluate(async (lib) => { await window.__rcAddPack(lib); await window.__rcAddLib(lib); await window.__rcLoadTex(lib); }, lib);
  await p.waitForTimeout(600);

  const res = await p.evaluate(({ names, SIZE }) => {
    const out = {};
    for (const n of names) {
      const px = window.__rcAtlas([`${n};0;0;1;1`], SIZE);
      // bbox non-transparan
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, count = 0;
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        if (px[(y * SIZE + x) * 4 + 3] > 4) { count++; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
      }
      if (!count) { out[n] = { empty: true }; continue; }
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d');
      const im = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) im.data.set(px.subarray(((y + y0) * SIZE + x0) * 4, ((y + y0) * SIZE + x1 + 1) * 4), y * w * 4);
      ctx.putImageData(im, 0, 0);
      out[n] = { w, h, count, png: cv.toDataURL('image/png') };
    }
    return out;
  }, { names, SIZE });

  for (const [n, r] of Object.entries(res)) {
    if (r.empty) { console.log(`${n.padEnd(22)} KOSONG`); continue; }
    const f = path.join(OUT, `${n}.png`);
    fs.writeFileSync(f, Buffer.from(r.png.split(',')[1], 'base64'));
    console.log(`${n.padEnd(22)} ${String(r.w).padStart(4)}x${String(r.h).padEnd(4)} px=${String(r.count).padStart(6)} -> ${path.relative(process.cwd(), f)}`);
  }
  await b.close();
})();
