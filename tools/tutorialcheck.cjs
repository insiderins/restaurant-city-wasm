/* Uji onboarding/tutorial: Tutorial1 → avatar → hire 2 → serve → mail, plus skip.
 * Pakai: node tools/tutorialcheck.cjs [URL] [--shot]
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.argv[2] || 'http://127.0.0.1:8765/';
const SHOT = process.argv.includes('--shot');

const fail = [];
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' - ' + m); if (!c) fail.push(m); };

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.RC_TUTORIAL && window.RCView, { timeout: 120000 });

  // 1. welcome popup muncul sendiri setelah preloader
  await p.waitForSelector('#rc-tut .rc-tut-box.on', { timeout: 25000 });
  ok(await p.isVisible('#rc-tut'), 'root tutorial tampil');
  const t1 = await p.textContent('#rc-tut .rc-tut-text');
  ok(/Welcome/i.test(t1), 'teks Tutorial1 = welcome');
  ok(await p.isVisible('#rc-tut .rc-tut-skip'), 'tombol lewati ada');
  if (SHOT) await p.screenshot({ path: 'tools/out/tut-1-welcome.png' });

  // 2. OK → layar buat chef: sekarang kanvas RC_WARDROBE (mode onboarding),
  //    bukan panel DOM #rc-tut .rc-tut-panel lagi.
  await p.click('#rc-tut .rc-tut-ok');
  await p.waitForFunction(() => window.RC_WARDROBE?.isOpen?.() === true, null, { timeout: 30000 });
  // render digambar di rAF pertama setelah ensureAssets(), jadi hotspot bisa
  // masih kosong sesaat setelah open() resolve.
  await p.waitForFunction(() => (window.RC_WARDROBE.hits?.() || []).length > 0, null, { timeout: 30000 });
  const ward = await p.evaluate(() => {
    const cv = document.getElementById('rc-wardrobe-cv');
    const cs = cv ? getComputedStyle(cv) : null;
    return {
      open: !!window.RC_WARDROBE.isOpen(),
      canvas: !!cs && cs.display !== 'none',
      hits: (window.RC_WARDROBE.hits?.() || []).length,
    };
  });
  ok(ward.open && ward.canvas, 'layar buat chef (wardrobe) terbuka');
  ok(ward.hits >= 4, 'kontrol wardrobe punya hotspot yang bisa diklik: ' + ward.hits);
  if (SHOT) await p.screenshot({ path: 'tools/out/tut-2-avatar.png' });

  // 3. selesaikan pembuatan chef → seed avatar dipakai, lalu lanjut hire
  await p.evaluate(() => window.RC_WARDROBE.finish());
  await p.waitForFunction(() => window.RC_WARDROBE?.isOpen?.() === false, null, { timeout: 15000 });
  const seed = await p.evaluate(() => ({
    seed: window.RC_COOK_SEED,
    avatar: window.RC_TUTORIAL.state().avatar,
    done: window.RC_TUTORIAL.state().done,
  }));
  ok(Number.isFinite(seed.seed) || Number.isFinite(seed.avatar),
    'seed avatar chef diambil dari wardrobe: ' + JSON.stringify(seed));
  await p.waitForSelector('#rc-tut .rc-tut-panel .rc-tut-opt[data-c="0"]', { timeout: 20000 });

  // 4. hire: sim mulai dengan 3 staf sendiri, panel hanya butuh >= 2 karyawan
  //    sebelum tombol Lanjut aktif (kartu kandidat menolak hire saat sudah cukup).
  const hirePanel = await p.evaluate(() => {
    const st = window.RC_SIM.sim.state;
    const next = document.querySelector('#rc-tut .rc-tut-panel [data-next]');
    return { staff: st.staff.length, nextEnabled: !!next && !next.disabled, coins: st.coins };
  });
  ok(hirePanel.staff >= 2, 'staf awal cukup untuk tutorial: ' + hirePanel.staff);
  ok(hirePanel.nextEnabled, 'tombol Lanjut aktif tanpa hire tambahan');
  if (SHOT) await p.screenshot({ path: 'tools/out/tut-3-hire.png' });

  // 5. Lanjut → popup serve → OK → mail (hadiah koin)
  await p.click('#rc-tut .rc-tut-panel [data-next]');
  await p.waitForFunction(() => {
    const el = document.querySelector('#rc-tut .rc-tut-text');
    return el && /team is ready/i.test(el.textContent);
  }, { timeout: 8000 });
  ok(true, 'Tutorial4 muncul setelah hire');
  const coins0 = await p.evaluate(() => window.RC_SIM.sim.state.coins);
  await p.click('#rc-tut .rc-tut-ok');
  await p.waitForFunction(() => {
    const el = document.querySelector('#rc-tut .rc-tut-text');
    return el && /mail/i.test(el.textContent);
  }, { timeout: 8000 });
  await p.click('#rc-tut .rc-tut-ok');
  const coins1 = await p.evaluate(() => window.RC_SIM.sim.state.coins);
  ok(coins1 >= coins0 + 200, `hadiah mail menambah koin (${Math.round(coins0)} → ${Math.round(coins1)})`);
  await p.waitForTimeout(700);
  ok(await p.evaluate(() => { const el = document.getElementById('rc-tut'); return !el || el.hidden === true; }), 'UI tutorial ditutup setelah selesai');
  const st = await p.evaluate(() => window.RC_TUTORIAL.state());
  ok(['Tutorial1', 'Tutorial2', 'Tutorial3', 'Tutorial4', 'Tutorial5'].every(n => st.done.includes(n)), 'semua flag onboarding tersimpan');
  ok(await p.evaluate(() => Number.isFinite(window.RC_COOK_SEED) && window.RC_COOK_SEED === window.RC_TUTORIAL.state().avatar), 'seed avatar chef diterapkan ke aktor');
  if (SHOT) await p.screenshot({ path: 'tools/out/tut-4-done.png' });

  // 6. reload: tutorial tidak muncul lagi, API reset berfungsi
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.RC_TUTORIAL && window.RCView, { timeout: 120000 });
  await p.waitForTimeout(2500);
  ok(await p.evaluate(() => { const el = document.getElementById('rc-tut'); return !el || el.hidden === true; }), 'reload: tutorial tidak diulang');
  await p.evaluate(() => window.RC_TUTORIAL.reset());
  ok((await p.evaluate(() => window.RC_TUTORIAL.state().done.length)) === 0, 'reset() menghapus flag');

  // 7. skip berfungsi di sesi baru
  const p2 = await ctx.newPage();
  await p2.goto(URL + '?tut=reset', { waitUntil: 'load' });
  await p2.waitForFunction(() => window.RC_TUTORIAL && window.RCView, { timeout: 120000 });
  await p2.waitForSelector('#rc-tut .rc-tut-skip', { timeout: 25000 });
  await p2.click('#rc-tut .rc-tut-skip');
  await p2.waitForTimeout(500);
  ok(await p2.evaluate(() => { const el = document.getElementById('rc-tut'); return !el || el.hidden === true; }), 'skip menutup tutorial');
  ok(await p2.evaluate(() => window.RC_TUTORIAL.state().done.length === 5), 'skip menandai semua selesai');

  ok(errs.length === 0, 'tanpa error halaman' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fail.length ? `\n${fail.length} GAGAL` : '\nSEMUA LOLOS');
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
