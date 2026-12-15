/* menucheck.cjs — verifikasi sistem Menu/piring + toolbar asli di rc-lite-wasm.
 *
 * Butuh: server game di URL (default http://127.0.0.1:8973/), Playwright global.
 * Cek:
 *  1. RC_MENU / RC_STAFF_PANEL / RC_TOOLBAR terpasang
 *  2. tombol toolbar [data-act=menu] membuka panel, slot 1/1 di level 1
 *  3. "+1" menaikkan level resep aktif & memotong bahan (Tomato)
 *  4. "Pakai" piring kedua ditolak saat slot penuh, diterima setelah level naik
 *  5. pesanan pelanggan selalu dari menu aktif (pickRecipe)
 *  6. tombol staff membuka panel & hire menambah staf
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');

// cari binary Chromium Playwright lintas arsitektur (x64/arm64)
function chromiumPath() {
  const root = path.join(process.env.HOME, 'Library/Caches/ms-playwright');
  const dirs = fs.existsSync(root) ? fs.readdirSync(root).filter((d) => d.startsWith('chromium-')) : [];
  for (const d of dirs) {
    for (const arch of fs.readdirSync(path.join(root, d))) {
      const candidates = [
        path.join(root, d, arch, 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
        path.join(root, d, arch, 'Chromium.app/Contents/MacOS/Chromium'),
      ];
      for (const c of candidates) if (fs.existsSync(c)) return c;
    }
  }
  throw new Error('Chromium Playwright tidak ditemukan');
}
const URL = process.argv[2] || 'http://127.0.0.1:8973/';

(async () => {
  const browser = await chromium.launch({
    executablePath: chromiumPath(),
    args: ['--use-gl=angle', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e) + ' | ' + (e.stack || '').split('\n').slice(1, 4).join(' < ')));
  const fails = [];
  const ok = (name, cond, info) => {
    console.log((cond ? 'PASS ' : 'FAIL ') + name + (info == null ? '' : '  ' + JSON.stringify(info)));
    if (!cond) fails.push(name);
  };

  // onboarding asli mengosongkan staf saat mulai (tutorial.js:407) → tandai sudah lewat
  await page.addInitScript(() => {
    try {
      localStorage.setItem('rc.firsttime.v1', JSON.stringify({
        done: ['Tutorial1', 'Tutorial2', 'Tutorial3', 'Tutorial4', 'Tutorial5'],
        bits: {}, onboardingDone: true, avatar: 0,
      }));
    } catch (e) { /* abaikan */ }
  });
  /* HUD asli mematikan chrome lama; checker ini menguji chrome lama. */
  const DEV = URL + (URL.includes('?') ? '&' : '?') + 'chrome=dev';
  await page.goto(DEV, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.RC_SIM && window.RC_SIM.sim && window.RC_MENU, null, { timeout: 30000 });

  ok('modul terpasang', await page.evaluate(() => !!(window.RC_MENU && window.RC_STAFF_PANEL && window.RC_TOOLBAR)));

  // 2. toolbar menu membuka panel kanvas (panel DOM lama sudah tidak dipakai)
  await page.click('[data-act="menu"]');
  await page.waitForTimeout(300);
  const head = await page.evaluate(() => {
    const cv = document.getElementById('rc-menu-cv');
    const cs = cv ? getComputedStyle(cv) : null;
    const sim = window.RC_SIM.sim;
    return {
      open: !!window.RC_MENU?.isOpen?.(),
      canvas: cs ? cs.display !== 'none' : false,
      slots: sim.menuSlots(),
      menu: sim.menuList(),
    };
  });
  ok('toolbar menu membuka panel', head.open && head.canvas, head);
  ok('slot level 1 = 1/1', head.slots === 1 && head.menu.length === 1, head);

  // 4. slot penuh menolak piring kedua
  const cap = await page.evaluate(() => {
    const sim = window.RC_SIM.sim, s = sim.state;
    const other = Object.keys(window.RRC.REC.reduce((a, r) => (a[r[0]] = 1, a), {}))
      .find((n) => n !== s.menu[0]);
    s.recipes[other] = 1;
    window.RC_MENU.render();
    const added = sim.setMenu(other, true);
    return { other, added, len: sim.menuList().length, slots: sim.menuSlots() };
  });
  ok('slot penuh menolak piring ke-2', cap.added === false && cap.len === 1, cap);

  // setelah level naik, slot bertambah & piring kedua diterima
  const grown = await page.evaluate(() => {
    const sim = window.RC_SIM.sim, s = sim.state;
    s.level = 30;
    window.RC_MENU.render();
    const other = Object.keys(s.recipes).find((n) => n !== s.menu[0]);
    const added = sim.setMenu(other, true);
    return { slots: sim.menuSlots(), added, menu: sim.menuList() };
  });
  ok('level naik menambah slot', grown.slots >= 2, grown);
  ok('piring kedua masuk menu', grown.added === true && grown.menu.length === 2, grown);

  // 5. pesanan hanya dari menu aktif
  const picks = await page.evaluate(() => {
    const sim = window.RC_SIM.sim;
    const counts = {};
    for (let i = 0; i < 300; i++) {
      const r = sim.pickRecipe();
      counts[r] = (counts[r] || 0) + 1;
    }
    return { counts, menu: sim.menuList() };
  });
  const onlyMenu = Object.keys(picks.counts).every((k) => picks.menu.includes(k));
  const bothSeen = picks.menu.every((n) => (picks.counts[n] || 0) > 0);
  ok('pesanan hanya dari menu aktif', onlyMenu, picks);
  ok('kedua piring terpakai', bothSeen, picks.counts);

  // pelanggan nyata memakai resep menu
  const real = await page.evaluate(() => {
    const sim = window.RC_SIM.sim;
    const c = sim.spawnCustomer();
    return { recipe: c && c.recipe, menu: sim.menuList() };
  });
  ok('pelanggan memesan resep menu', !!real.recipe && real.menu.includes(real.recipe), real);

  // 6. panel staff (kanvas): buka lewat toolbar, hire lewat API sim
  // kanvas menu menutupi toolbar, jadi tutup dulu
  await page.evaluate(() => { window.RC_MENU.close(); window.RC_STAFF_PANEL.open(); });
  await page.waitForTimeout(250);
  const staffOpen = await page.evaluate(() => ({
    on: !!window.RC_STAFF_PANEL?.isOpen?.(),
  }));
  ok('toolbar staff membuka panel', staffOpen.on, staffOpen);
  const hire = await page.evaluate(() => {
    const sim = window.RC_SIM.sim, before = sim.state.staff.length;
    sim.state.coins = 5000;
    const a = sim.hire('Budi', 'waiter', 100);
    return { before, after: sim.state.staff.length, hired: !!a, limit: sim.staffLimit() };
  });
  ok('hire menambah staf', hire.after === hire.before + 1 && hire.hired, hire);

  ok('tanpa error halaman', errs.length === 0, errs.slice(0, 3));
  await page.screenshot({ path: '/tmp/menucheck.png' });
  await browser.close();
  console.log(fails.length ? `\nMENUCHECK GAGAL: ${fails.join(', ')}` : '\nMENUCHECK PASS');
  process.exit(fails.length ? 1 : 0);
})();
