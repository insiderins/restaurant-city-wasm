/* Uji regresi pack: semua *.pack.json harus sah secara kontrak DAN terpakai
 * runtime, setelah regenerasi oleh tools/pack-from-shapes.py.
 *
 * Stage 1  boot default (?packs=indoor_asset) → scene 96 item, tri/subpath > 0,
 *          screenshot tersimpan dan tidak kosong (cek ukuran PNG).
 * Stage 2  boot per lib `?packs=<lib>&lib=<lib>` (lib yang punya library.json)
 *          → tiap pack masuk lewat jalur loader produksi app.js:139-145.
 *          Lib tanpa library.json (ingredient/outdoor/perk) diuji dengan
 *          `?lib=indoor_asset` supaya pack-nya tetap lewat jalur fetch yang sama.
 *          Run yang scene-nya tetap memakai nama kelas indoor (avatar/game)
 *          boleh tris=0 — yang wajib: __rcStats ada, RC_SCENE 96 item, dan
 *          tidak ada HTTP >=400 untuk *.pack.json.
 * Stage 3  kontrak data tiap pack: key numerik menaik, tiap entri punya
 *          w/h/g[6 angka]/p[...], keyset w,h,g,p (+d opsional), dan tiap elemen
 *          p panjang 4 [path, fill, int, number] ATAU 9 (varian stroke style),
 *          fill hex / referensi `@name` yang resolve di e.d.
 *
 * pageerror yang stack-nya menunjuk preloader.js dicatat terpisah sebagai
 * "external" (di luar scope pack) dan TIDAK menggagalkan uji pack. Sejak bug
 * komentar `*\/library.json` di preloader.js diperbaiki, daftar ini kosong.
 *
 * node tools/packcheck.cjs → PACK PASS + JSON
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const BASE = process.env.URL || 'http://127.0.0.1:8765/';
const LIBS = ['avatar_asset', 'game_asset', 'indoor_asset', 'ingredient_asset', 'outdoor_asset', 'perk_asset'];
const HAS_LIB = { avatar_asset: 1, game_asset: 1, indoor_asset: 1 };
const EXTERNAL = /preloader\.js/;   // bug komentar di file itu, bukan pack

// Klasifikasi: error yang menyebut preloader.js bukan salah pack.
function external(e) {
  const s = String(e) + ' ' + String(e && e.stack || '');
  return EXTERNAL.test(s);
}

function attach(page, bad) {
  page.on('pageerror', e => bad.push({ msg: 'pageerror: ' + String(e).slice(0, 180), ext: external(e), stack: String(e && e.stack || '').split('\n').slice(0, 3).join(' | ') }));
  page.on('console', m => {
    if (m.type() === 'error' && !/favicon/i.test(m.text())) bad.push({ msg: 'console: ' + m.text().slice(0, 180), ext: /preloader/i.test(m.text()), stack: '' });
  });
  page.on('response', r => {
    if (r.status() >= 400 && !/favicon/.test(r.url())) bad.push({ msg: r.status() + ' ' + r.url(), ext: /preloader/i.test(r.url()), stack: '' });
  });
}

const real = arr => arr.filter(x => !x.ext);
const extOnly = arr => arr.filter(x => x.ext);

(async () => {
  const b = await chromium.launch({
    executablePath: EXE, headless: true,
    args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'],
  });
  const allBad = [];
  const runs = [];

  // ---- Stage 1 + Stage 2: boot per lib ----
  const targets = [
    { label: 'default(indoor)', q: '', expectRender: true },
    ...LIBS.map(lib => ({
      label: lib,
      q: `?packs=${lib}&lib=${HAS_LIB[lib] ? lib : 'indoor_asset'}`,
      // avatar/game punya library.json sendiri, tapi scene 96 item-nya masih
      // merujuk nama kelas indoor → tris sah-sah saja 0. Sisanya wajib render.
      requireTris: lib === 'indoor_asset' || !HAS_LIB[lib],
      expectRender: lib === 'indoor_asset',
    })),
  ];
  for (const t of targets) {
    const bad = [];
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    attach(p, bad);
    let err = null;
    try {
      await p.goto(BASE + t.q, { waitUntil: 'load', timeout: 60000 });
      if (t.requireTris !== false) {
        await p.waitForFunction(() => window.__rcStats && window.__rcStats.tris > 0, { timeout: 60000 });
      } else {
        await p.waitForFunction(() => window.__rcStats && window.RC_SCENE && window.RC_SCENE.length > 0, { timeout: 60000 });
      }
    } catch (e) { err = String(e.message).slice(0, 160); }
    const st = err ? null : await p.evaluate(() => ({
      sceneItems: window.RC_SCENE.length,
      tris: window.__rcStats.tris / 3,
      subpaths: window.__rcStats.subpaths,
      classes: window.__rcStats.classes,
      sprites: window.__rcStats.sprites,
      wasmKB: Math.round(window.__rcStats.wasmKB),
    }));
    let shot = null, png = 0;
    if (t.expectRender) {
      shot = path.join('/tmp', `rc-pack-${t.label.replace(/\W+/g, '_')}-${Date.now()}.png`);
      await p.screenshot({ path: shot });
      png = fs.statSync(shot).size;
    }
    await p.close();
    runs.push({
      run: t.label, query: t.q || '(kosong)', requireTris: t.requireTris !== false,
      err, stats: st,
      pack404: real(bad).filter(x => /\.pack\.json/.test(x.msg)).map(x => x.msg),
      screenshot: shot, pngBytes: png,
      errors: real(bad).map(x => x.msg), externalErrors: extOnly(bad).map(x => x.msg),
    });
    allBad.push(...bad);
  }

  // ---- Stage 3: kontrak data tiap pack ----
  const p = await b.newPage({ viewport: { width: 800, height: 600 } });
  const bad3 = [];
  attach(p, bad3);
  await p.goto(BASE, { waitUntil: 'load', timeout: 60000 });
  const contract = await p.evaluate(async (libs) => {
    const out = [];
    const HEX = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;
    for (const name of libs) {
      const res = await fetch(`assets/${name}.pack.json`);
      const txt = await res.text();
      const o = JSON.parse(txt);
      const keys = Object.keys(o);
      const nums = keys.map(Number);
      const sorted = nums.every((v, i) => i === 0 || nums[i - 1] < v);
      let badEntry = null, shapes = 0, paths = 0, len4 = 0, len9 = 0, refs = 0, defs = 0;
      for (const k of keys) {
        const e = o[k];
        if (!e || typeof e.w !== 'number' || typeof e.h !== 'number' || !Array.isArray(e.g) || e.g.length !== 6 ||
            e.g.some(v => typeof v !== 'number' || !isFinite(v)) || !Array.isArray(e.p)) { badEntry = k; break; }
        // `d` opsional: map nama gradient/pattern yang dirujuk fill `@name`.
        const d = (e.d && typeof e.d === 'object') ? e.d : null;
        if (e.d !== undefined && !d) { badEntry = k + ':d-bukan-objek'; break; }
        if (d) defs += Object.keys(d).length;
        for (const pr of e.p) {
          const bad = (why) => { badEntry = k + ':' + why + ':' + JSON.stringify(pr).slice(0, 60); };
          if (!Array.isArray(pr)) { bad('bukan-array'); break; }
          if (pr.length === 4) {
            if (typeof pr[0] !== 'string' || !pr[0]) { bad('path'); break; }
            if (typeof pr[1] !== 'string') { bad('fill-bukan-string'); break; }
            if (pr[1][0] === '@') {
              const ref = pr[1].slice(1);
              if (!d || !(ref in d)) { bad('fill-ref-' + ref + '-tidak-resolve'); break; }
              refs++;
            } else if (!HEX.test(pr[1])) { bad('fill-hex'); break; }
            if (typeof pr[2] !== 'number' || !isFinite(pr[2])) { bad('flags'); break; }
            if (typeof pr[3] !== 'number' || !isFinite(pr[3])) { bad('alpha'); break; }
            len4++;
          } else if (pr.length === 9) {
            // Varian stroke style: [path, null, 0, 1, '#warna', 1, cap, join, 1]
            if (typeof pr[0] !== 'string' || pr[1] !== null || typeof pr[4] !== 'string' || !HEX.test(pr[4])) { bad('len9'); break; }
            len9++;
          } else { bad('len-' + pr.length); break; }
          paths++;
        }
        if (badEntry) break;
        shapes++;
      }
      out.push({ lib: name, status: res.status, bytes: txt.length, entries: keys.length, firstKey: keys[0], lastKey: keys[keys.length - 1], numericAscending: sorted, shapes, paths, len4, len9, fillRefs: refs, gradientDefs: defs, badEntry });
    }
    return out;
  }, LIBS);
  await p.close();
  await b.close();
  allBad.push(...bad3);

  const packErrs = real(allBad).map(x => x.msg);
  const extErrs = [...new Set(extOnly(allBad).map(x => x.msg))];
  const contractFail = contract.filter(c => c.status !== 200 || !c.numericAscending || c.badEntry || c.bytes === 0);
  const bootFail = runs.filter(r => r.err || !r.stats || r.stats.sceneItems !== 96 || r.errors.length ||
    r.pack404.length || (r.requireTris && !(r.stats.tris > 0)));
  const render = runs.find(r => r.label === 'default(indoor)');

  console.log(JSON.stringify({ runs, contract, externalErrors: extErrs, screenshot: render && render.screenshot }, null, 1));

  if (packErrs.length) { console.error('FAIL pack: ' + packErrs[0]); process.exit(1); }
  if (bootFail.length) { console.error('FAIL boot: ' + JSON.stringify(bootFail.map(r => ({ run: r.run, err: r.err, scene: r.stats && r.stats.sceneItems, tris: r.stats && r.stats.tris, errors: r.errors, pack404: r.pack404 })))); process.exit(1); }
  if (contractFail.length) { console.error('FAIL kontrak: ' + JSON.stringify(contractFail)); process.exit(1); }
  if (!(render.pngBytes > 8000)) { console.error('FAIL: screenshot tampak kosong (' + render.pngBytes + ' byte)'); process.exit(1); }
  console.log('PACK PASS ' + JSON.stringify({ boots: runs.length, packs: contract.length, entries: contract.reduce((a, c) => a + c.entries, 0), paths: contract.reduce((a, c) => a + c.paths, 0), scene: render.stats.sceneItems, tris: render.stats.tris, png: render.pngBytes }));
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
