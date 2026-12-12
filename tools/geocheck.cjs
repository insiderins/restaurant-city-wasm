/* Assert geometri scene isometrik: dinding menempel & tidak bolong.
 * Pakai: node tools/geocheck.cjs [URL]
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.argv[2] || 'http://127.0.0.1:8973/';
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.__rcBox, { timeout: 120000 });
  const rows = await p.evaluate(() => window.RC_SCENE_TEXT.split('\n'));
  const boxes = await p.evaluate(ls => ls.map(l => window.__rcBox(l)), rows);
  await b.close();

  const by = cls => rows.map((l, i) => ({ l, b: boxes[i] })).filter(o => o.l.startsWith(cls + ';'));
  const near = (a, b, t = 1.5) => Math.abs(a - b) <= t;
  const fails = [];
  const wallsL = by('Wall10').filter(o => o.l.split(';')[4] === '-1');
  const wallsR = by('Wall10').filter(o => o.l.split(';')[4] === '1');

  // tiap potongan dinding: tinggi ~117 (136.9 termasuk offset), sudut bawah ketemu tetangga
  const corner = o => [o.b[0] + (o.l.split(';')[4] === '-1' ? 0 : o.b[2] - o.b[0]), o.b[3]];
  for (const side of [wallsL, wallsR]) {
    const s = [...side].sort((a, b) => a.b[1] - b.b[1]);
    for (const o of s) {
      const [x0, y0, x1, y1] = o.b;
      if (!near(x1 - x0, 40, 1.5)) fails.push(`lebar dinding ${(x1 - x0).toFixed(1)} != 40 (${o.l})`);
      if (!near(y1 - y0, 136.9, 2)) fails.push(`tinggi ${(y1 - y0).toFixed(1)} != 136.9 (${o.l})`);
      if (o.b[4] !== 3) fails.push(`tri ${o.b[4]} != 3 (${o.l})`);
    }
    // kesinambungan: sudut bawah potongan k = sudut atas potongan k+1 (sepanjang garis iso)
    for (let i = 1; i < s.length; i++) {
      const prev = s[i - 1].b, cur = s[i].b;
      const gapY = (cur[3] - prev[3]);
      if (!near(gapY, 20, 1.5)) fails.push(`jarak dinding ${gapY.toFixed(1)} != 20`);
    }
  }
  const total = boxes.reduce((a, o) => a + o[4], 0);
  console.log(JSON.stringify({ walls: wallsL.length + '/' + wallsR.length, tri: total, fails: fails.slice(0, 8) }));
  if (fails.length) { console.error('GEO FAIL'); process.exit(1); }
  console.log('GEO PASS');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
