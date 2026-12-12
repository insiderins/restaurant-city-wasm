/* Uji regresi scene: dinding/lantai harus memakai frame 0.
 *
 * Dua bug nyata (2026-12-11):
 * 1. Wall10 punya 2 frame; frame 1 = shape 2571 (cermin). Frame dipaksa 0.
 * 2. Origin dinding salah (y-137, flip tertukar) sehingga tepi bawah potongan
 *    melompat 40 px antar segmen -> dinding tampak bergerigi seperti tangga.
 *    Invarian: tepi bawah segmen berurutan harus bertemu di satu titik.
 *    Dihitung dari pack.json + teks scene, bukan dari sumber scene.js.
 *
 * node tools/scenecheck.cjs → SCENE PASS + JSON
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.env.URL || 'http://127.0.0.1:8973/';

(async () => {
  const b = await chromium.launch({
    executablePath: EXE, headless: true,
    args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'],
  });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const bad = [];
  p.on('pageerror', e => bad.push('pageerror: ' + String(e).slice(0, 160)));
  p.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) bad.push('console: ' + m.text().slice(0, 160)); });
  p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) bad.push(r.status() + ' ' + r.url()); });

  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.__rcStats && window.__rcStats.tris > 0, { timeout: 60000 });

  const r = await p.evaluate(() => {
    const lines = window.RC_SCENE_TEXT.split('\n');
    // kelas dipilih dengan pola: nama material scene boleh berganti
    // (Wall10 -> Wall4, FloorTile -> FloorTile38) selama invariant tetap diuji.
    const cls = l => l.split(';')[0];
    const wallCls = (lines.find(l => /^Wall\d+$/.test(cls(l))) || 'Wall10;').split(';')[0];
    const structural = [wallCls, ...new Set(lines.map(cls).filter(c => /^FloorTile\d*$/.test(c)))];
    const rows = lines.map(l => l.split(';')).filter(c => structural.includes(c[0]));
    // frame eksplisit = kolom ke-6 (index 5) harus '0'
    const withoutFrame0 = rows.filter(c => c.length < 6 || Number(c[5]) !== 0);
    const wallLine = lines.find(l => l.startsWith(wallCls + ';'));
    const base = wallLine.split(';').slice(0, 5).join(';');
    // hash buffer vertex: jumlah tri bisa kebetulan sama antar frame
    const at0 = window.__rcAt(0, base + ';0').hash;
    const at1 = window.__rcAt(0, base + ';1').hash;

    // Invarian geometri dinding: N segmen sejenis harus membentuk rantai
    // (N+1 titik sudut unik). Kalau origin/flip salah, ujung segmen melompat
    // 20-40 px dan jumlah titik unik jadi 2N -> dinding bergerigi (bug 2026-12-11).
    const EY = 136.9, DY = 116.9;
    const group = { '1': [], '-1': [] };
    for (const c of lines.map(l => l.split(';'))) {
      if (c[0] !== wallCls) continue;
      const x = +c[1], y = +c[2], sc = +c[3], flip = +c[4];
      group[String(flip)].push(
        [Math.round(x * 100) / 100, Math.round((y + EY * sc) * 100) / 100],
        [Math.round((x + 40 * sc * flip) * 100) / 100, Math.round((y + DY * sc) * 100) / 100]);
    }
    const chain = {};
    for (const k of ['1', '-1']) {
      const pts = new Set(group[k].map(p => p.join(',')));
      chain[k] = { segs: group[k].length / 2, uniq: pts.size };
    }
    const wallSegments = chain['1'].segs + chain['-1'].segs;
    const wallChainBroken = ['1', '-1'].filter(k => chain[k].segs && chain[k].uniq !== chain[k].segs + 1)
      .map(k => ({ flip: k, segs: chain[k].segs, uniq: chain[k].uniq }));
    return {
      structuralRows: rows.length,
      withoutFrame0: withoutFrame0.length,
      wallTrisFrame0: at0, wallTrisFrame1: at1,
      wallSegments, wallChainBroken,
      subpaths: window.__rcStats.subpaths, tris: window.__rcStats.tris / 3,
    };
  });

  await p.screenshot({ path: require('path').join(__dirname, '..', 'docs', 'scene.png') });
  await b.close();

  console.log(JSON.stringify({ ...r, logs: bad.slice(0, 4) }));
  if (bad.length) { console.error('FAIL: ' + bad[0]); process.exit(1); }
  if (r.withoutFrame0) { console.error(`FAIL: ${r.withoutFrame0}/${r.structuralRows} baris struktural tanpa frame 0`); process.exit(1); }
  if (r.wallChainBroken.length) { console.error('FAIL: rantai dinding putus ' + JSON.stringify(r.wallChainBroken)); process.exit(1); }
  if (r.wallTrisFrame0 === r.wallTrisFrame1) { console.error('FAIL: frame 0 dan 1 identik — uji tidak membuktikan apa pun'); process.exit(1); }
  console.log('SCENE PASS ' + JSON.stringify({ wallSegments: r.wallSegments }));
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });