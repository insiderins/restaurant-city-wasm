/* Uji port animasi avatar asli (avatar-anim.js + assets/avatar-anim.json) di
 * atas avatar-sheet.js. Tidak merender ulang data; hanya memverifikasi bahwa
 * tabel 22 animasi ter-load benar dan dipakai konsumen (frames/delay/spriteFrame).
 *
 * node tools/avataranimcheck.cjs   → AVATARANIM PASS + ringkasan JSON
 * Butuh server statis di BASE (default http://127.0.0.1:8973).
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const BASE = process.env.BASE || 'http://127.0.0.1:8973';
const URL = BASE + '/avatar-lab.html';
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'www', 'assets', 'avatar-anim.json');

const fails = [];
function ok(name, cond, detail) {
  if (cond) { console.log('ok   ' + name + (detail ? '  ' + detail : '')); return true; }
  fails.push(name + (detail ? '  ' + detail : ''));
  console.log('FAIL ' + name + (detail ? '  ' + detail : ''));
  return false;
}

(async () => {
  const json = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const ref = json.animations;

  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1024, height: 768 } });
  const errs = [];
  const ignore = u => /favicon/.test(u);
  p.on('pageerror', e => errs.push('pageerror: ' + String(e).slice(0, 240)));
  p.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) errs.push('console: ' + m.text().slice(0, 240)); });
  p.on('response', r => { if (r.status() >= 400 && !ignore(r.url())) errs.push(r.status() + ' ' + r.url()); });
  p.on('requestfailed', r => { if (!ignore(r.url())) errs.push('failed ' + r.url()); });

  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.RC_AVATAR_LAB?.ready, { timeout: 60000 });

  // Tunggu modul animasi benar-benar siap (dynamic import di avatar-sheet.js).
  await p.waitForFunction(() => window.RC_AVATAR_ANIM && window.RC_AVATAR_ANIM.loaded === true, { timeout: 60000 });
  await p.waitForFunction(() => window.RC_AVATAR && window.RC_AVATAR.sprite('cook', 0), null, { timeout: 60000 });
  await p.waitForTimeout(2000);

  const res = await p.evaluate(async (ref) => {
    const A = window.RC_AVATAR_ANIM;
    const S = window.RC_AVATAR;

    // hash isi canvas 128x128 (FNV-1a atas piksel alpha>32)
    const hashOf = (cv) => {
      if (!cv) return null;
      const c = document.createElement('canvas');
      c.width = cv.width; c.height = cv.height;
      const g = c.getContext('2d');
      g.drawImage(cv, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let h = 2166136261, px = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 32) { px++; h ^= (d[i] << 16) ^ (d[i + 1] << 8) ^ d[i + 2] ^ d[i + 3]; h = Math.imul(h, 16777619); }
      }
      return { hash: (h >>> 0).toString(16), pixels: px };
    };

    const out = {
      loaded: A.loaded, count: A.names.length, names: A.names.slice(),
      perAnim: [], mismatches: [],
      phaseStart: [], rotation: A.rotation('COOKING', 3),
      hashes: {}, determinism: {}, bonesOpposite: 0, bonesFrames: 0,
      staticBefore: null, staticAfter: null, exported: typeof S.spriteFrame === 'function',
    };

    // Kontrol statis: sprite tanpa frame harus identik sebelum & sesudah render animasi.
    out.staticBefore = hashOf(window.RC_AVATAR.sprite('cook', 0));

    for (const r of ref) {
      const rec = A.get(r.name);
      const row = {
        name: r.name, id: rec ? rec.id : null,
        frames: S.frames('cook', 0, r.name), delay: S.delay('cook', 0, r.name),
        range: A.range(r.name), dirs: A.directions(r.name).length,
      };
      out.perAnim.push(row);
      if (!rec) out.mismatches.push(r.name + ': tidak ada di API');
      else {
        if (row.frames !== r.frames) out.mismatches.push(r.name + ': frames ' + row.frames + '!=' + r.frames);
        if (row.delay !== r.delayMs) out.mismatches.push(r.name + ': delay ' + row.delay + '!=' + r.delayMs);
        if (!row.range || row.range.start !== r.start || row.range.end !== r.end) out.mismatches.push(r.name + ': range ' + JSON.stringify(row.range) + '!=' + r.start + '-' + r.end);
        if (rec.id !== r.id) out.mismatches.push(r.name + ': id ' + rec.id + '!=' + r.id);
        if (row.dirs !== r.cacheDirections.length) out.mismatches.push(r.name + ': dirs ' + row.dirs + '!=' + r.cacheDirections.length);
      }
      const pose0 = A.pose(r.name, r.start, 0);
      const poseLast = A.pose(r.name, r.end, 0);
      // frame sesudah akhir harus kembali ke awal animasi (loop)
      const poseWrap = A.pose(r.name, r.end + 1, 0);
      out.phaseStart.push({ name: r.name, phase: pose0.phase, localFrame: pose0.localFrame });
      out.phaseStart.push({ name: r.name + '#last', phase: poseLast.phase, localFrame: poseLast.localFrame, frames: r.frames });
      out.phaseStart.push({ name: r.name + '#wrap', phase: poseWrap.phase, localFrame: poseWrap.localFrame });
    }

    // Hash frame: COOKING frame 0 vs tengah harus beda; frame sama 2x harus sama.
    out.hashes.cooking0 = hashOf(S.spriteFrame('cook', 0, 0, 'COOKING'));
    out.hashes.cooking1 = hashOf(S.spriteFrame('cook', 0, 1, 'COOKING'));
    out.hashes.cooking3 = hashOf(S.spriteFrame('cook', 0, 3, 'COOKING'));
    out.hashes.walk3 = hashOf(S.spriteFrame('customer', 0, 3, 'WALK'));
    out.determinism.cooking0b = hashOf(S.spriteFrame('cook', 0, 0, 'COOKING'));
    out.determinism.cooking1b = hashOf(S.spriteFrame('cook', 0, 1, 'COOKING'));
    out.hashes.clean4 = hashOf(S.spriteFrame('customer', 0, 4, 'CLEAN'));
    // jumlah frame yang tampak berbeda (pose prosedural, bukan mesh asli)
    const hs = new Set();
    for (let f = 0; f < 4; f++) hs.add(hashOf(S.spriteFrame('cook', 0, f, 'COOKING')).hash);
    out.hashes.cookingDistinct = hs.size;

    for (let i = 0; i < 8; i++) {
      const bb = S.bones('walk', i);
      out.bonesFrames++;
      if (bb && bb.legL * bb.legR < 0) out.bonesOpposite++;
    }

    out.staticAfter = hashOf(window.RC_AVATAR.sprite('cook', 0));
    return out;
  }, ref);

  // --- asersi -------------------------------------------------------------
  ok('RC_AVATAR_ANIM.loaded', res.loaded === true);
  ok('jumlah animasi = 22', res.count === 22, String(res.count));
  ok('urutan + nama sesuai JSON', JSON.stringify(res.names) === JSON.stringify(ref.map(r => r.name)));
  ok('avatar-sheet mengekspor spriteFrame', res.exported === true);
  ok('0 mismatch frames/delay/range/id/dirs', res.mismatches.length === 0, res.mismatches.slice(0, 4).join(' | '));
  ok('rotation dir 3 = 135°', res.rotation === 135, String(res.rotation));

  const badPhase = res.phaseStart.filter(x => !x.name.includes('#') && x.phase !== 0);
  ok('phase(start) = 0 untuk 22 animasi', badPhase.length === 0, badPhase.slice(0, 3).map(x => x.name + '=' + x.phase).join(' '));

  const lastBad = res.phaseStart.filter(x => {
    if (!x.name.endsWith('#last')) return false;
    const nm = x.name.replace('#last', '');
    const rec = ref.find(r => r.name === nm);
    return Math.abs(x.phase - (rec.frames - 1) / rec.frames) > 1e-6 || x.localFrame !== rec.frames - 1;
  });
  ok('phase(end) = (frames-1)/frames', lastBad.length === 0, lastBad.slice(0, 3).map(x => x.name + '=' + x.phase).join(' '));

  const wrapBad = res.phaseStart.filter(x => {
    if (!x.name.endsWith('#wrap')) return false;
    return x.phase !== 0 || x.localFrame !== 0;
  });
  ok('phase(end+1) wrap ke 0 (loop)', wrapBad.length === 0, wrapBad.slice(0, 3).map(x => x.name + '=' + x.phase).join(' '));

  ok('frame 0 vs 1 COOKING beda', res.hashes.cooking0.hash !== res.hashes.cooking1.hash,
    res.hashes.cooking0.hash + ' vs ' + res.hashes.cooking1.hash);
  ok('frame 1 vs 3 COOKING beda', res.hashes.cooking1.hash !== res.hashes.cooking3.hash,
    res.hashes.cooking1.hash + ' vs ' + res.hashes.cooking3.hash);
  ok('frame COOKING berisi piksel', res.hashes.cooking0.pixels > 1000 && res.hashes.cooking1.pixels > 1000,
    res.hashes.cooking0.pixels + '/' + res.hashes.cooking1.pixels);
  ok('COOKING punya >= 3 pose berbeda dari 4 frame', res.hashes.cookingDistinct >= 3, String(res.hashes.cookingDistinct));
  ok('render 2x deterministik (frame 0)', res.hashes.cooking0.hash === res.determinism.cooking0b.hash);
  ok('render 2x deterministik (frame 1)', res.hashes.cooking1.hash === res.determinism.cooking1b.hash);
  ok('frame 3 WALK beda dari frame 0 COOKING', res.hashes.walk3.hash !== res.hashes.cooking0.hash);
  ok('frame 4 CLEAN ter-render', res.hashes.clean4.pixels > 1000, String(res.hashes.clean4.pixels));
  ok('sprite statis tidak berubah setelah render animasi',
    res.staticBefore.hash === res.staticAfter.hash,
    res.staticBefore.hash + ' vs ' + res.staticAfter.hash);
  ok('bones walk: legL/legR berlawanan tanda >= separuh frame',
    res.bonesOpposite >= res.bonesFrames / 2, res.bonesOpposite + '/' + res.bonesFrames);

  // Bukti visual: 6 frame COOKING berjajar + 4 CLEAN.
  const strip = await p.evaluate(async () => {
    const S = window.RC_AVATAR;
    const items = [['COOKING', 0], ['COOKING', 1], ['COOKING', 2], ['COOKING', 3], ['CLEAN', 0], ['CLEAN', 4]];
    const SZ = 160, W = SZ * items.length, cv = document.createElement('canvas');
    cv.width = W; cv.height = SZ + 22;
    const c = cv.getContext('2d');
    c.fillStyle = '#22262c'; c.fillRect(0, 0, cv.width, cv.height);
    c.imageSmoothingEnabled = false;
    c.font = 'bold 14px monospace'; c.textAlign = 'center'; c.fillStyle = '#99ffdd';
    items.forEach(([nm, f], i) => {
      const sc = S.spriteFrame('cook', 0, f, nm);
      if (sc) c.drawImage(sc, i * SZ, 0, SZ, SZ);
      c.fillText(nm + ' #' + f, i * SZ + SZ / 2, SZ + 16);
    });
    return cv.toDataURL('image/png');
  });
  fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'docs', 'avatar-anim.png'), Buffer.from(strip.split(',')[1], 'base64'));

  ok('0 pageerror / console error / 404 / request gagal', errs.length === 0, errs.slice(0, 3).join(' | '));

  await b.close();

  console.log('');
  if (fails.length) {
    console.log('AVATARANIM FAIL (' + fails.length + ' asersi gagal)');
    process.exit(1);
  }
  console.log('AVATARANIM PASS  ' + JSON.stringify({
    animasi: res.count,
    frameTotal: res.perAnim.reduce((a, r) => a + r.frames, 0),
    docs: 'docs/avatar-anim.png',
  }));
})().catch(e => { console.error('AVATARANIM FAIL  ' + (e && e.stack || e)); process.exit(1); });
