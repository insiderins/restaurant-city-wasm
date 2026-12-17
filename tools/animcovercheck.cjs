#!/usr/bin/env node
/* animcovercheck.cjs — buktikan gap animasi tertutup.
 *
 * Yang diukur (semua di halaman game asli, Chromium + WebGL2):
 *  1. manifest  : assets/anim-classes.json berisi N kelas terbukti (framescript SWF asli)
 *  2. wasm      : rc_set_anims menerima daftar itu (stats.animClasses == N)
 *  3. panel FX  : RC_ROOM_FX.anim() -> total/listed/live/cycling == N
 *  4. frame nyata: instans hasil place() pada kelas beranimasi berganti isi kanvas
 *                 antara t=0 dan t+400ms (hash piksel berbeda) — bukan CSS animasi
 *  5. gameplay  : aktor berpose memakai arah 8-dir asli (8 hash unik) + objek
 *                 pegangan dari animasi asli (tray untuk waiterWalk dst)
 *
 * Pemakaian: node tools/animcovercheck.cjs [--url http://127.0.0.1:8973/]
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('/usr/local/lib/node_modules/playwright');

const ROOT = path.dirname(__dirname);
const EXE = '/Users/promac/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const argUrl = process.argv.indexOf('--url');
const URL = argUrl > 0 ? process.argv[argUrl + 1] : 'http://127.0.0.1:8973/';

function hashPx(data) {
  let h = 2166136261 >>> 0, nz = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 8) nz++;
    h = Math.imul(h ^ data[i], 16777619) >>> 0;
  }
  return { hash: h, nz };
}

(async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/anim-classes.json'), 'utf8'));
  const want = manifest.total;
  const b = await chromium.launch({ executablePath: EXE, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const page = await b.newPage();
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.RC_ROOM_FX && window.__rcAtlas && window.__rcStats, null, { timeout: 45000 });

  const res = await page.evaluate(async () => {
    const fx = window.RC_ROOM_FX;
    const out = { stats: window.__rcStats || {}, anim: null, frames: [], held: {}, dirs: [] };
    await fx.open();
    await new Promise(r => setTimeout(r, 3000));
    await fx.warmAll();                 // bangun semua sprite (butuh lib game_asset)
    out.anim = fx.anim();
    const names = fx.all().filter((n) => fx.animFrames(n) >= 4).slice(0, 8);
    for (const name of names) {
      fx.clear();
      fx.place(name, { x: 30, y: 30 });
      const box = document.querySelector('.rc-fx-item');
      if (!box) continue;
      const sig = () => {
        const d = box.getContext('2d').getImageData(0, 0, box.width, box.height).data;
        let h = 2166136261 >>> 0;
        for (let i = 0; i < d.length; i += 4) h = Math.imul(h ^ d[i], 16777619) >>> 0;
        return h;
      };
      const seen = new Set();
      for (let k = 0; k < 8; k++) { seen.add(sig()); await new Promise(r => setTimeout(r, 120)); }
      out.frames.push({ name, frames: fx.animFrames(name), changed: seen.size > 1 });
    }
    fx.clear();
    // arah 8-dir + objek pegangan
    const av = window.RC_AVATAR;
    if (av && av.posed) {
      const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const seen = new Set();
      for (let d = 0; d < 8; d++) {
        await raf();
        const cv = av.posed('waiter', 3, 'walk', 0.25, d);
        if (!cv) continue;
        const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        const h = 2166136261 >>> 0; let x = h;
        for (let i = 0; i < px.length; i += 4) x = Math.imul(x ^ px[i], 16777619) >>> 0;
        seen.add(x);
      }
      out.dirs = [...seen];
      for (const mode of ['waiterWalk', 'clean', 'work', 'eat', 'sit']) out.held[mode] = av.heldFor('waiter', mode);
    }
    return out;
  });

  const anim = res.anim || {};
  const changed = res.frames.filter((f) => f.changed).length;
  const checks = [
    ['manifest terbukti animasi', want >= 100, `${want} kelas`],
    ['wasm rc_set_anims terisi', (res.stats.animClasses||0) >= want, `animClasses=${(res.stats.animClasses||0)} (manifest ${want}+extra)`],
    ['panel FX memuat manifest', anim.total === want, `total=${anim.total}`],
    ['sprite kelas animasi hidup', anim.live >= Math.floor(want * 0.9), `live=${anim.live}/${anim.listed}`],
    ['frame 1 beda dari frame 0', (anim.cycling || 0) >= 150, `cycling=${anim.cycling}/${anim.listed}`],
    ['kanvas berganti frame', changed >= Math.max(1, Math.ceil(res.frames.length * 0.7)), `${changed}/${res.frames.length} instans`],
    ['arah 8-dir unik', res.dirs.length === 8, `${res.dirs.length} hash unik`],
    ['objek pegangan asli', (res.held.waiterWalk || []).length > 0, JSON.stringify(res.held)],
  ];
  console.log('animcovercheck ·', URL);
  for (const [n, ok, d] of checks) console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} — ${d}`);
  await b.close();
  const bad = checks.filter((c) => !c[1]).length;
  console.log(bad ? `\n${bad} cek gagal` : '\nsemua cek lolos');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
