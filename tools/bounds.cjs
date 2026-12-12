/* Bounds kelas library.json dalam koordinat world.
 * Pakai: node tools/bounds.cjs Kelas1 Kelas2 ...
 *          [--lib indoor_asset] [--frame 0] [--url http://127.0.0.1:8765/]
 * Output: satu baris per kelas: name w h x0 y0 x1 y1 (world, 1:1).
 * Trik: __rcAtlas memetakan world (0,0) -> piksel (0,0) dengan skala 1:1,
 * jadi bbox piksel non-transparan == bounds world sprite tsb.
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const names = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
const LIB = opt('lib', 'indoor_asset');
const FRAME = opt('frame', 'null');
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
  const res = await p.evaluate(({ names, SIZE, FRAME }) => {
    const out = {};
    for (const n of names) {
      const line = FRAME === 'null' ? `${n};0;0;1;1` : `${n};0;0;1;1;${FRAME}`;
      let px;
      try { px = window.__rcAtlas([line], SIZE); } catch (e) { out[n] = { err: String(e) }; continue; }
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, count = 0;
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        if (px[(y * SIZE + x) * 4 + 3] > 4) { count++; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
      }
      out[n] = count ? { w: x1 - x0 + 1, h: y1 - y0 + 1, x0, y0, x1, y1, count } : { empty: true };
    }
    return out;
  }, { names, SIZE, FRAME });
  for (const [n, r] of Object.entries(res)) {
    if (r.empty) console.log(`${n.padEnd(26)} KOSONG`);
    else if (r.err) console.log(`${n.padEnd(26)} ERR ${r.err}`);
    else console.log(`${n.padEnd(26)} w=${String(r.w).padStart(4)} h=${String(r.h).padStart(4)} x0=${String(r.x0).padStart(4)} y0=${String(r.y0).padStart(4)} x1=${String(r.x1).padStart(4)} y1=${String(r.y1).padStart(4)} px=${r.count}`);
  }
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
