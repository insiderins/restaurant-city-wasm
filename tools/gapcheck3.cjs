/* gapcheck3.cjs — membuktikan tiga panel baru + ikon toolbar asli bekerja nyata.
 *
 * Cek:
 *  1. modul RC_INFO / RC_TRADE / RC_FOODKING terpasang
 *  2. ikon toolbar: semua <img> naturalWidth>0, tidak ada <svg> karangan tersisa
 *  3. Trade: Tomato x3 -> tombol "Semua" -> bahan habis, GP +3 (1 unit = tier GP)
 *  4. Trade: baris bahan hilang dari panel setelah stok habis
 *  5. Info: angka yang tampil = angka sim (koin, level, bar), ada section Menu & Staf
 *  6. Info: diklik dari pil #rc-pop-pill -> panel terbuka
 *  7. Food King: 20 slot (ChallengeLayout), skor = jumlah level 20 kandidat,
 *     klik slot 6 -> detail menyebut mc_challenge5
 *  8. geometri: panel info/trade/foodking masuk viewport
 *  9. tidak ada pageerror
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');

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
  page.on('pageerror', (e) => errs.push(String(e) + ' | ' + (e.stack || '').split('\n').slice(1, 3).join(' < ')));
  const fails = [];
  const ok = (name, cond, info) => {
    console.log((cond ? 'PASS ' : 'FAIL ') + name + (info == null ? '' : '  ' + JSON.stringify(info)));
    if (!cond) fails.push(name);
  };

  await page.addInitScript(() => {
    try {
      localStorage.setItem('rc.firsttime.v1', JSON.stringify({
        done: ['Tutorial1', 'Tutorial2', 'Tutorial3', 'Tutorial4', 'Tutorial5'],
        bits: {}, onboardingDone: true, avatar: 0,
      }));
    } catch (e) { /* abaikan */ }
  });
  /* ikon toolbar lama diperiksa di mode dev (HUD asli mematikannya). */
  const DEV = URL + (URL.includes('?') ? '&' : '?') + 'chrome=dev';
  await page.goto(DEV, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.RC_SIM && window.RC_SIM.sim && window.RC_TRADE, null, { timeout: 30000 });

  ok('modul terpasang', await page.evaluate(() =>
    !!(window.RC_INFO && window.RC_TRADE && window.RC_FOODKING && window.RC_PANEL_KIT)));

  // ---- 2. ikon toolbar asli ---------------------------------------------
  const icons = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('#rc-toolbar .rc-tb, #rc-side .rc-side-btn').forEach((b) => {
      const img = b.querySelector('img');
      const svg = b.querySelector('svg');
      out.push({
        act: b.getAttribute('data-act'),
        src: img ? img.getAttribute('src') : null,
        nat: img ? img.naturalWidth : 0,
        svg: !!svg,
        w: img ? Math.round(img.getBoundingClientRect().width) : 0,
      });
    });
    return out;
  });
  const badIcons = icons.filter((i) => !i.src || i.nat <= 0 || i.svg);
  ok('ikon toolbar = sprite asli termuat', badIcons.length === 0 && icons.length >= 9, badIcons.slice(0, 3));
  ok('ada tombol trade & foodking', icons.some((i) => i.act === 'trade') && icons.some((i) => i.act === 'foodking'),
    icons.map((i) => i.act));

  // ---- 3/4. trade bahan -> GP ------------------------------------------
  const trade = await page.evaluate(async () => {
    const sim = window.RC_SIM.sim;
    sim.state.ingredients = { Tomato: 3 };
    window.RC_INFO.close(); window.RC_FOODKING.close();
    window.RC_TRADE.open();
    const before = sim.getGourmetPoints();
    const rowBefore = !!document.querySelector('#rc-trade-panel [data-ing="Tomato"]');
    const btn = document.querySelector('#rc-trade-panel [data-ing="Tomato"] button[data-qty="3"]');
    if (btn) btn.click();
    await new Promise((r) => setTimeout(r, 60));
    const after = sim.getGourmetPoints();
    const stock = sim.state.ingredients.Tomato;
    const rowAfter = !!document.querySelector('#rc-trade-panel [data-ing="Tomato"]');
    return { before, after, stock, rowBefore, rowAfter, hasAll: !!btn };
  });
  ok('Trade: tombol "Semua" ada', trade.hasAll, trade);
  ok('Trade: GP naik 3 (3 unit x tier 1)', Math.abs(trade.after - trade.before - 3) < 1e-9,
    { before: trade.before, after: trade.after });
  ok('Trade: stok habis dari state', trade.stock === undefined || trade.stock === 0, { stock: trade.stock });
  ok('Trade: baris hilang setelah habis', trade.rowBefore && !trade.rowAfter, trade);

  // ---- 5/6. info panel --------------------------------------------------
  const info = await page.evaluate(async () => {
    const sim = window.RC_SIM.sim;
    window.RC_TRADE.close(); window.RC_FOODKING.close();
    window.RC_INFO.open();
    await new Promise((r) => setTimeout(r, 120));
    const host = document.getElementById('rc-info-panel');
    const txt = (k) => {
      const e = host.querySelector('[data-k="' + k + '"]');
      return e ? e.textContent : null;
    };
    const bar = host.querySelector('[data-k="bar"]');
    const body = host.querySelector('.body');
    return {
      visible: host.classList.contains('on'),
      coins: txt('coins'), coinsSim: sim.state.coins,
      level: txt('level'), levelSim: sim.state.level,
      coinsEls: host.querySelectorAll('[data-k="coins"]').length,
      barW: bar ? bar.style.width : null,
      hasMenu: /Menu aktif/.test(body.textContent),
      hasStaff: /Staf/.test(body.textContent),
      sections: body.querySelectorAll('.sec').length,
    };
  });
  ok('Info: panel terbuka', info.visible, info);
  ok('Info: koin = sim', String(info.coins).replace(/\./g, '') === String(info.coinsSim),
    { shown: info.coins, sim: info.coinsSim });
  ok('Info: level = sim', String(info.level) === String(info.levelSim), { shown: info.level, sim: info.levelSim });
  ok('Info: bar progres terisi', !!info.barW && /%$/.test(info.barW), { w: info.barW });
  ok('Info: section menu & staf ada', info.hasMenu && info.hasStaff && info.sections >= 3, info);

  const pill = await page.evaluate(async () => {
    window.RC_INFO.close();
    await new Promise((r) => setTimeout(r, 40));
    document.getElementById('rc-pop-pill').click();
    await new Promise((r) => setTimeout(r, 60));
    const on = document.getElementById('rc-info-panel').classList.contains('on');
    const pressed = document.getElementById('rc-pop-pill').getAttribute('aria-pressed');
    window.RC_INFO.close();
    return { on, pressed };
  });
  ok('Info: terbuka dari pil Populer', pill.on, pill);
  ok('Info: aria-pressed pil ikut state', pill.pressed === 'true', pill);

  // ---- 7. food king ----------------------------------------------------
  const fk = await page.evaluate(async () => {
    const sim = window.RC_SIM.sim;
    window.RC_FOODKING.open();
    await new Promise((r) => setTimeout(r, 60));
    const host = document.getElementById('rc-foodking-panel');
    const cells = host.querySelectorAll('button[data-slot]');
    const expected = (window.RRC.REC || []).slice(0, 20).reduce((a, r) => a + (sim.state.recipes[r[0]] || 0), 0);
    const apiScore = window.RC_FOODKING.score();
    host.querySelector('button[data-slot="5"]').click();
    await new Promise((r) => setTimeout(r, 60));
    const detail = host.querySelector('.body').textContent;
    return {
      n: cells.length, expected, apiScore, slots: window.RC_FOODKING.slots,
      detailHasSlot: /mc_challenge5/.test(detail),
      hasNote: /ChallengeLayout/.test(document.querySelector('#rc-foodking-panel footer').textContent),
    };
  });
  ok('FoodKing: 20 slot', fk.n === 20 && fk.slots === 20, { n: fk.n, slots: fk.slots });
  ok('FoodKing: skor = jumlah level resep', fk.apiScore === fk.expected, { api: fk.apiScore, expected: fk.expected });
  ok('FoodKing: detail slot 6 = mc_challenge5', fk.detailHasSlot, { detailHasSlot: fk.detailHasSlot });
  ok('FoodKing: footer menyebut ChallengeLayout', fk.hasNote, { hasNote: fk.hasNote });

  // ---- 8. geometri ------------------------------------------------------
  const geo = await page.evaluate(async () => {
    const check = (id, fn) => {
      fn();
      const r = document.getElementById(id).getBoundingClientRect();
      return {
        inView: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 &&
          r.width >= 260 && r.height >= 180,
        w: Math.round(r.width), h: Math.round(r.height),
      };
    };
    const a = check('rc-trade-panel', () => window.RC_TRADE.open());
    window.RC_TRADE.close();
    const b = check('rc-info-panel', () => window.RC_INFO.open());
    window.RC_INFO.close();
    const c = check('rc-foodking-panel', () => window.RC_FOODKING.open());
    window.RC_FOODKING.close();
    return { a, b, c };
  });
  ok('geometri: trade di viewport', geo.a.inView, geo.a);
  ok('geometri: info di viewport', geo.b.inView, geo.b);
  ok('geometri: foodking di viewport', geo.c.inView, geo.c);

  // ---- 9. pageerror ----------------------------------------------------
  ok('tanpa pageerror', errs.length === 0, errs.slice(0, 3));

  await browser.close();
  console.log(fails.length ? 'GAPCHECK3 FAIL (' + fails.length + ')' : 'GAPCHECK3 PASS');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('GAPCHECK3 CRASH', e); process.exit(2); });
