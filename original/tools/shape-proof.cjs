/* Bukti: shapes.pack SWF asli bisa digambar ulang vanilla (Path2D), tanpa transpiler AS3.
 * Output: docs/shape-proof.png + angka parse/draw.
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const CAP = path.join(__dirname, '..', 'capture');
const OUT = path.join(__dirname, '..', 'docs');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';

const packs = {};
const t0 = Date.now();
for (const f of fs.readdirSync(CAP)) {
  const m = f.match(/^_swflib_(.+?)\.swf_shapes\.pack\.json\.bin_/);
  if (!m) continue;
  packs[m[1]] = JSON.parse(fs.readFileSync(path.join(CAP, f), 'utf8'));
}
const parseMs = Date.now() - t0;
const total = Object.values(packs).reduce((a, p) => a + Object.keys(p).length, 0);

// render N shape terbesar dari indoor + game_asset ke satu kanvas
const pick = [];
for (const src of ['indoor_asset', 'game_asset', 'outdoor_asset']) {
  const p = packs[src] || {};
  const ids = Object.keys(p).sort((a, b) => (p[b].w * p[b].h) - (p[a].w * p[a].h)).slice(0, 18);
  for (const id of ids) pick.push({ src, id, s: p[id] });
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const page = await browser.newPage({ viewport: { width: 1100, height: 620 } });
  fs.mkdirSync(OUT, { recursive: true });
  const stats = await page.evaluate(({ pick }) => {
    const c = document.createElement('canvas');
    c.width = 1100; c.height = 620; c.id = 'sheet';
    c.style.cssText = 'display:block;background:#1d1a17';
    document.body.style.margin = '0'; document.body.appendChild(c);
    const x = c.getContext('2d');
    let drawn = 0, x0 = 10, y0 = 10, rowH = 0;
    const t = performance.now();
    for (const it of pick) {
      const k = Math.min(2.2, 190 / Math.max(it.s.w, it.s.h));
      const w = it.s.w * k, h = it.s.h * k;
      if (x0 + w > 1080) { x0 = 10; y0 += rowH + 10; rowH = 0; }
      if (y0 + h > 600) break;
      x.save();
      x.translate(x0 + it.s.g[4] * k, y0 + it.s.g[5] * k);
      x.scale(k, k);
      for (const sp of it.s.p) {
        if (typeof sp[1] !== 'string') continue;
        x.fillStyle = sp[1];
        x.fill(new Path2D(sp[0]), 'nonzero');
        drawn++;
      }
      x.restore();
      x0 += w + 10; rowH = Math.max(rowH, h);
    }
    return { drawn, shapes: pick.length, ms: +(performance.now() - t).toFixed(1) };
  }, { pick });
  await page.screenshot({ path: path.join(OUT, 'shape-proof.png') });
  console.log(JSON.stringify({ parseMs, packs: Object.keys(packs), totalShapes: total, ...stats }));
  await browser.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
