/* Bukti animasi: bandingkan geometri scene pada dua waktu berbeda.
 * Kelas animasi harus berubah (subpath/tri/hash), kelas statis harus tetap.
 * Pakai: node tools/animcheck.cjs [URL]
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.argv[2] || 'http://127.0.0.1:8973/';
// Chair01 punya 4 frame di library, tetapi instance di scene mem-pin frame 0
// (perabot memang statis di Restaurant City), jadi ia masuk daftar statis.
const ANIM = ['DoubleSaloonDoorAnim', 'Stove13Up'];
// 6 titik sampel: fase animasi item bisa bergeser antar-run, jadi satu-titik rawan
// salah simpul. Kelas statis (1 frame) tetap tidak berubah di semua titik.
const MS = [0, 700, 1100, 1700, 2300, 2900]; // 25 fps -> frame 0/17/27/42/57/72

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.__rcAt && window.RC_SCENE_TEXT, { timeout: 120000 });

  const { rate, groups } = await p.evaluate(ANIM => {
    const by = {};
    for (const l of window.RC_SCENE_TEXT.split('\n')) {
      const cls = l.split(';')[0];
      (by[cls] = by[cls] || []).push(l);
    }
    const pick = [...ANIM, 'Chair01', 'WhiteTable1x1', 'FloorTile']; // Wall10 punya 2 frame asli -> ikut animasi
    return { rate: window.__rcRate, groups: Object.fromEntries(pick.map(c => [c, (by[c] || []).join('\n')])) };
  }, ANIM);

  // Stabilkan dulu: Chair01 (dan kelas lain) sempat bergeometri berbeda di ~1-3 s
  // pertama setelah load, lalu konvergen. Sampling sebelum konvergen bikin hasil
  // bimodal (Chair01 88/3984 "bergerak" vs 104/312 diam) -> tunggu 3 bacaan sama.
  const chairTxt = groups['Chair01'] || '';
  const conv = await p.evaluate(async (chairTxt) => {
    let prev = null, same = 0, reads = 0;
    const sig = () => { const r = window.__rcAt(0, chairTxt); return r.subpaths + '/' + r.tris + '/' + r.hash; };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    while (same < 3 && reads < 60) {
      const s = sig(); reads++;
      if (s === prev) same++; else { same = 0; prev = s; }
      if (same < 3) await sleep(250);
    }
    return { sig: prev, reads, converged: same >= 3 };
  }, chairTxt);
  if (!conv.converged) { console.error('ANIM FAIL (scene tidak konvergen)'); process.exit(1); }

  const res = await p.evaluate(({ groups, MS }) => {
    const out = {};
    for (const [cls, txt] of Object.entries(groups)) {
      out[cls] = MS.map(ms => window.__rcAt(ms, txt));
    }
    out.__scene = MS.map(ms => window.__rcAt(ms));
    return out;
  }, { groups, MS });
  await b.close();

  const rows = [];
  let animOk = true, staticOk = true;
  for (const cls of Object.keys(groups)) {
    const s = res[cls];
    const sigs = s.map(x => `${x.subpaths}/${x.tris}/${x.hash}`);
    const moved = new Set(sigs).size > 1;
    const isAnim = ANIM.includes(cls);
    if (isAnim && !moved) animOk = false;
    if (!isAnim && moved) staticOk = false;
    rows.push({ cls, anim: isAnim, moved, sigs });
  }
  const sceneMoved = new Set(res.__scene.map(x => `${x.subpaths}/${x.tris}/${x.hash}`)).size > 1;
  for (const r of rows) {
    console.log(`${r.anim ? 'ANIM' : 'STAT'} ${r.moved ? 'BERGERAK' : 'diam   '} ${r.cls.padEnd(22)} ${r.sigs.join('  ')}`);
  }
  console.log(`scene penuh: ${res.__scene.map(x => `sp=${x.subpaths} tri=${x.tris} h=${x.hash}`).join('  |  ')}`);
  console.log(JSON.stringify({ rate, convergedAfter: conv.reads, chairSig: conv.sig, animOk, staticOk, sceneMoved, errs }));
  if (!animOk || !staticOk || !sceneMoved || errs.length) {
    console.error('ANIM FAIL');
    process.exit(1);
  }
  console.log('ANIM PASS');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });