#!/usr/bin/env node
/* tools/gallerycheck.cjs — bukti headless untuk www/asset-gallery.js
 *
 * Yang dibuktikan:
 *   1. stats() deterministik dari catalog.json: 2476 kelas + 6 angka per library
 *   2. animasi nyata: FishTankHugeAnim berubah antar tick, dan BERHENTI berubah
 *      setelah pause() (anti false-positive); WhiteTable1x1 statis tetap identik
 *   3. pencarian: list({q:'chair'}) semua nama mengandung "chair"
 *   4. panel bisa dibuka/ditutup (isOpen konsisten)
 *   5. tidak ada pageerror / respons 404 selama sesi
 *
 * Jalankan: node tools/gallerycheck.cjs
 */
'use strict';

const PW = '/usr/local/lib/node_modules/playwright';
const { chromium } = require(PW);

const BASE = process.env.RC_BASE || 'http://127.0.0.1:8973/';
const CHROME = '/Users/promac/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/' +
  'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';

const EXP_LIB = {
  avatar_asset: 326, game_asset: 798, indoor_asset: 893,
  ingredient_asset: 92, outdoor_asset: 350, perk_asset: 17
};
const EXP_TOTAL = 2476;
const EXP_ANIM = 1104;

let pass = 0, fail = 0;
const fails = [];
function ok(cond, label, extra) {
  if (cond) { pass++; console.log(`  PASS  ${label}`); }
  else {
    fail++; fails.push(label);
    console.log(`  FAIL  ${label}${extra === undefined ? '' : '  -> ' + JSON.stringify(extra)}`);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function head(t) { console.log(`\n[${t}]`); }

(async () => {
  const pageErrors = [];
  const bad404 = [];

  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--disable-dev-shm-usage']
  });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e && e.message || e)));
  page.on('response', (r) => { if (r.status() === 404) bad404.push(r.url()); });

  try {
    head('boot');
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.__rcAtlas && window.__rcClassList, null,
      { timeout: 120000 });
    await page.addScriptTag({ url: '/asset-gallery.js', type: 'module' });
    await page.waitForFunction(() => !!window.RC_ASSET_GALLERY, null, { timeout: 60000 });
    ok(true, 'modul www/asset-gallery.js termuat (window.RC_ASSET_GALLERY)');

    /* ---------------------------------------------------------------- stats */
    head('1. stats() dari catalog.json');
    const st = await page.evaluate(async () => {
      await window.RC_ASSET_GALLERY.ready();
      const s = window.RC_ASSET_GALLERY.stats();
      return { total: s.total, byLib: s.byLib, animated: s.animated };
    });
    ok(st.total === EXP_TOTAL, `stats().total = ${EXP_TOTAL}`, st.total);
    const libNames = Object.keys(EXP_LIB);
    ok(libNames.every((l) => st.byLib[l] === EXP_LIB[l]),
      `stats().byLib tepat (${libNames.map((l) => l.replace('_asset', '') + '=' + EXP_LIB[l]).join(', ')})`,
      st.byLib);

    /* ----------------------------------------------------- muat 6 library */
    head('2. muat 6 library SWF (bisa ~10 s)');
    const libs = await page.evaluate(async () => {
      const t0 = performance.now();
      await window.RC_ASSET_GALLERY.whenLibs();
      const s = window.RC_ASSET_GALLERY.stats();
      return { ms: Math.round(performance.now() - t0), resolved: s.resolved, libsReady: s.libsReady };
    });
    ok(libs.libsReady === true, `semua library termuat (${libs.ms} ms)`);
    ok(libs.resolved >= 2400, `kelas terdaftar di wasm = ${libs.resolved} (>=2400)`, libs.resolved);

    const probe = await page.evaluate(async () => {
      await window.RC_ASSET_GALLERY.whenProbed();
      const s = window.RC_ASSET_GALLERY.stats();
      return { animated: s.animated, blank: s.blank, probed: s.probed, total: s.total };
    });
    ok(probe.animated === EXP_ANIM, `kelas animasi (frames>1) = ${EXP_ANIM}`, probe.animated);
    ok(probe.probed === EXP_TOTAL, `probe geometri selesai untuk ${EXP_TOTAL} kelas`, probe.probed);
    ok(probe.blank >= 0 && probe.blank < EXP_TOTAL, `kelas tanpa geometri = ${probe.blank}`, probe.blank);

    /* ------------------------------------------------ panel buka/tutup */
    head('3. panel buka/tutup');
    const p1 = await page.evaluate(() => { window.RC_ASSET_GALLERY.open(); return window.RC_ASSET_GALLERY.isOpen(); });
    await sleep(300);
    const p2 = await page.evaluate(() => window.RC_ASSET_GALLERY.isOpen());
    const p3 = await page.evaluate(() => { window.RC_ASSET_GALLERY.close(); return window.RC_ASSET_GALLERY.isOpen(); });
    const p4 = await page.evaluate(() => { window.RC_ASSET_GALLERY.open(); return window.RC_ASSET_GALLERY.isOpen(); });
    ok(p1 === true && p2 === true, 'open() -> isOpen() true');
    ok(p3 === false, 'close() -> isOpen() false');
    ok(p4 === true, 'open() lagi -> isOpen() true');
    const ui = await page.evaluate(() => {
      const p = document.getElementById('rcg-panel');
      return { ada: !!p, tampil: !!(p && p.classList.contains('on')), kartu: document.querySelectorAll('.rcg-card').length };
    });
    ok(ui.ada && ui.tampil, 'panel #rcg-panel tampil di DOM');
    ok(ui.kartu > 0, `kartu aset terpasang di grid (${ui.kartu})`, ui.kartu);

    /* ------------------------------------------------------------ animasi */
    head('4. animasi frame-per-frame');
    const anim = await page.evaluate(async () => {
      const G = window.RC_ASSET_GALLERY;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const started = G.play('FishTankHugeAnim');
      await wait(120);
      const a = G.render('FishTankHugeAnim', 128);
      await wait(500);
      const b = G.render('FishTankHugeAnim', 128);
      G.pause();
      const c = G.render('FishTankHugeAnim', 128);
      await wait(500);
      const d = G.render('FishTankHugeAnim', 128);
      const e = G.render('FishTankHugeAnim', 128);
      return { started, a, b, c, d, e };
    });
    ok(anim.started === true, 'play(FishTankHugeAnim) diterima');
    ok(!!anim.a && !!anim.b && anim.a !== anim.b, 'frame berubah saat play (data URL berbeda)', { a: anim.a.length, b: anim.b.length });
    ok(!!anim.c && !!anim.c === !!anim.d, 'render() menghasilkan data URL setelah pause');
    ok(anim.c === anim.d && anim.d === anim.e, 'setelah pause() frame BERHENTI berubah', {
      cd: anim.c === anim.d, de: anim.d === anim.e
    });

    const statis = await page.evaluate(async () => {
      const G = window.RC_ASSET_GALLERY;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const a = G.render('WhiteTable1x1', 128);
      await wait(350);
      const b = G.render('WhiteTable1x1', 128);
      return { a, b, playing: G.play('WhiteTable1x1') };
    });
    ok(!!statis.a && statis.a === statis.b, 'kelas statis WhiteTable1x1 stabil antar render');
    ok(statis.playing === false, 'play() menolak kelas tanpa animasi (frames=1)');

    /* ------------------------------------------------------------ cari */
    head('5. pencarian & filter');
    const cari = await page.evaluate(() => {
      const G = window.RC_ASSET_GALLERY;
      const r = G.list({ q: 'chair' });
      return {
        n: r.length,
        all: r.every((e) => e.name.toLowerCase().indexOf('chair') >= 0),
        sample: r.slice(0, 4).map((e) => e.lib + ':' + e.name),
        animOnly: G.list({ mode: 'anim' }).every((e) => e.frames > 1),
        animN: G.list({ mode: 'anim' }).length,
        libN: G.list({ lib: 'indoor_asset' }).length,
        keys: ['lib', 'name', 'frames', 'w', 'h'].every((k) => k in (r[0] || {}))
      };
    });
    ok(cari.n >= 10, `list({q:'chair'}) -> ${cari.n} hasil (>=10)`, cari.n);
    ok(cari.all, 'semua hasil pencarian mengandung "chair"', cari.sample);
    ok(cari.keys, 'bentuk hasil list() = {lib,name,frames,w,h}');
    ok(cari.animOnly && cari.animN === EXP_ANIM, `filter mode:'anim' = ${EXP_ANIM} & semuanya frames>1`, cari.animN);
    ok(cari.libN === EXP_LIB.indoor_asset, `filter lib:'indoor_asset' = ${EXP_LIB.indoor_asset}`, cari.libN);

    /* -------------------------------------------------- thumbnail galeri */
    head('6. thumbnail dirender nyata (batch)');
    const thumb = await page.evaluate(async () => {
      const G = window.RC_ASSET_GALLERY;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      // beri kesempatan antrean IntersectionObserver memproses kartu terlihat
      // batch dirender bertahap oleh IntersectionObserver; goyangkan daftar tiap
      // putaran supaya observasi ulang jalan bila mesin sedang lambat.
      // Saat suite menjalankan 20+ Chromium berurutan, memuat 6 library SWF bisa
      // >60 s, jadi anggaran tunggu dibuat 75 s (300 x 250 ms) bukan 30 s.
      // Root IntersectionObserver adalah .rcg-body (bukan dokumen); scroll
      // container yang salah membuat hanya kartu awal yang pernah di-queue.
      const list = document.querySelector('.rcg-body') || document.querySelector('.rcg-list') || document.scrollingElement;
      for (let i = 0; i < 300; i++) {
        const s = G.stats();
        if (s.rendered >= 16) break;
        if (list) list.scrollTop = (i * 180) % Math.max(1, list.scrollHeight - list.clientHeight + 1);
        await wait(250);
      }
      const s = G.stats();
      const cards = document.querySelectorAll('.rcg-card canvas');
      let painted = 0;
      for (const cv of cards) {
        const g = cv.getContext('2d');
        const d = g.getImageData(0, 0, cv.width, cv.height).data;
        for (let i = 3; i < d.length; i += 4) { if (d[i] > 8) { painted++; break; } }
      }
      return { rendered: s.rendered, blank: s.blank, cards: cards.length, painted };
    });
    ok(thumb.rendered >= 16, `stats().rendered = ${thumb.rendered} thumbnail (>=16)`, thumb.rendered);
    ok(thumb.painted >= 8, `kartu dengan piksel nyata = ${thumb.painted}/${thumb.cards}`, thumb);

    /* ------------------------------------------------------------ higiene */
    head('7. kebersihan sesi');
    ok(pageErrors.length === 0, 'tanpa pageerror', pageErrors.slice(0, 3));
    const real404 = bad404.filter((u) => !/favicon/i.test(u));
    ok(real404.length === 0, 'tanpa respons HTTP 404', real404.slice(0, 3));
  } catch (err) {
    fail++;
    fails.push('exception: ' + (err && err.message));
    console.log('  FAIL  exception ->', err && err.message);
  } finally {
    await browser.close().catch(() => {});
  }

  console.log('\n---------------------------------------------');
  console.log(`hasil: ${pass} PASS / ${fail} FAIL`);
  if (fail) console.log('gagal: ' + fails.join(' | '));
  console.log(fail ? 'GALLERYCHECK: FAIL' : 'GALLERYCHECK: PASS');
  process.exit(fail ? 1 : 0);
})();
