/* Rata-rata warna tiap kelas lantai (dan kelas lain) dalam koordinat world.
 * Pakai: node tools/tilescan.cjs FloorTile FloorTile2 ... [--lib indoor_asset]
 * Output: name avgR avgG avgB hex px  (urut dari paling gelap)
 * Dipakai untuk memilih material lantai yang warnanya mendekati tangkapan
 * layar RC asli (kayu coklat #704030..#906030), bukan checker tan pucat.
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const names = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
const LIB = opt('lib', 'indoor_asset');
const URL = opt('url', 'http://127.0.0.1:8765/');
const SIZE = 640;

(async () => {
  if (!names.length) { console.error('kelas?'); process.exit(2); }
  const b = await chromium.launch({ executablePath: EXE, headless: true });
  const p = await b.newPage({ viewport: { width: 900, height: 700 } });
  await p.goto(URL, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__rcAtlas && window.__rcStats && window.__rcStats.classes > 0, { timeout: 120000 });
  if (LIB !== 'indoor_asset') await p.evaluate(async (l) => { await window.__rcAddLib(l); await window.__rcLoadTex(l); }, LIB);
  await p.waitForTimeout(400);
  const res = await p.evaluate(({ names, SIZE }) => {
    const out = {};
    for (const n of names) {
      let px;
      try { px = window.__rcAtlas([`${n};0;0;1;1`], SIZE); } catch (e) { out[n] = { err: String(e) }; continue; }
      let r = 0, g = 0, bl = 0, c = 0;
      for (let i = 0; i < SIZE * SIZE; i++) {
        const a = px[i * 4 + 3];
        if (a > 128) { r += px[i * 4]; g += px[i * 4 + 1]; bl += px[i * 4 + 2]; c++; }
      }
      out[n] = c ? { r: Math.round(r / c), g: Math.round(g / c), b: Math.round(bl / c), c } : { empty: true };
    }
    return out;
  }, { names, SIZE });
  const rows = [];
  for (const [n, v] of Object.entries(res)) {
    if (v.empty || v.err) { rows.push({ n, hex: v.err ? 'ERR' : 'empty', lum: 999 }); continue; }
    const hex = '#' + [v.r, v.g, v.b].map(x => x.toString(16).padStart(2, '0')).join('');
    rows.push({ n, hex, r: v.r, g: v.g, b: v.b, c: v.c, lum: (v.r + v.g + v.b) / 3 });
  }
  rows.sort((a, b2) => a.lum - b2.lum);
  for (const r of rows) {
    console.log(`${r.n.padEnd(26)} ${String(r.hex).padEnd(9)} r=${String(r.r ?? '').padStart(3)} g=${String(r.g ?? '').padStart(3)} b=${String(r.b ?? '').padStart(3)} lum=${r.lum === 999 ? ' - ' : r.lum.toFixed(0)} px=${r.c ?? 0}`);
  }
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
