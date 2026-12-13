#!/usr/bin/env node
/* preloadershot.cjs — tangkap 3 state overlay preloader rc-lite-wasm ke docs/.
 *
 * Rekonstruksi 1:1 PreloadingScene (cid 27) preloader_asset.swf: latar, banner,
 * wordmark playfish, gelombang naik, dan teks "Initializing..." yang di-clip
 * gelombang. Skrip ini memuat markup #rc-preloader dari www/index.html apa adanya
 * (bukan salinan), menambahkan <base href> ke root situs supaya src="preloader/*.svg"
 * resolve benar, lalu memotret state loading, tengah-naik, dan complete.
 *
 * Pakai:
 *   cd www && python3 -m http.server 8899 &
 *   node tools/preloadershot.cjs [--url http://127.0.0.1:8899] [--out docs]
 *
 * Hasil: docs/preloader-loading.png, docs/preloader-wave.png, docs/preloader-complete.png
 *
 * GOTCHA (pernah bikin salah kira aset rusak): kalau harness diletakkan di dalam
 * /preloader/, src relatif "preloader/logo.svg" jadi /preloader/preloader/logo.svg
 * -> 404 dan overlay terlihat kosong. Wajib <base href="http://host:port/">.
 */
'use strict';

const path = require('path');
const fs = require('fs');
const { chromium } = require('/usr/local/lib/node_modules/playwright');

const EXE = '/Users/promac/Library/Caches/ms-playwright/chromium_headless_shell-1217/chrome-headless-shell-mac-x64/chrome-headless-shell';

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

(async () => {
  const base = arg('url', 'http://127.0.0.1:8899');
  const out = path.resolve(__dirname, '..', arg('out', 'docs'));
  fs.mkdirSync(out, { recursive: true });

  const browser = await chromium.launch({ executablePath: EXE });
  const page = await browser.newPage({ viewport: { width: 760, height: 600 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });

  await page.goto(base + '/preloader/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async (origin) => {
    const html = await (await fetch('/index.html', { cache: 'no-store' })).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    document.head.innerHTML = '';
    const b = document.createElement('base');
    b.href = origin + '/';
    document.head.appendChild(b);
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/preloader/preloader.css';
    document.head.appendChild(link);
    document.body.style.margin = '0';
    document.body.style.background = '#fff';
    const pf = doc.getElementById('rc-preloader');
    pf.style.setProperty('--pf-k', '1');   // stage 1:1 760x600
    pf.style.setProperty('--pf-speed', '1'); // timeline asli 25 fps untuk foto
    document.body.appendChild(pf);
    await new Promise((r) => { link.onload = r; link.onerror = r; });
    await document.fonts.ready;
  }, base);
  await page.waitForTimeout(700);            // selesaikan animasi masuk wordmark

  const shot = (n) => page.screenshot({ path: path.join(out, n) });
  await shot('preloader-loading.png');

  await page.evaluate(() => document.getElementById('rc-preloader').classList.add('pf-done'));
  await page.waitForTimeout(1960);           // tengah kenaikan (~frame 95)
  await shot('preloader-wave.png');

  await page.waitForTimeout(2600);           // 3.92s naik + 0.52s "Initializing..."
  await shot('preloader-complete.png');

  const geo = await page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); const b = e.getBoundingClientRect();
      return [+b.x.toFixed(2), +b.y.toFixed(2), +b.width.toFixed(2), +b.height.toFixed(2)]; };
    return { logo: r('.pf-logo'), loading: r('.pf-loading'), wave: r('.pf-wave i:nth-child(2)'),
             logoDone: r('.pf-logo-done'), init: r('.pf-init') };
  });
  console.log(JSON.stringify({ out, geo, errors }, null, 2));
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
