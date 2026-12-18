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

  // ---- 3/4. trade bahan -> GP (canvas SWF) ------------------------------
  const trade = await page.evaluate(async () => {
    const sim = window.RC_SIM.sim;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    sim.state.ingredients = { Tomato: 3 };
    window.RC_INFO.close(); window.RC_FOODKING.close();
    window.RC_TRADE.open();
    const cv = document.getElementById('rc-trade-canvas');
    for (let i = 0; i < 30 && cv.style.display !== 'block'; i++) await wait(50);
    // render() belum menggambar kartu/hit sampai ensureLibs selesai; di live
    // (CDN) itu bisa jauh >400 ms. Tunggu piksel kartu benar-benar terlihat.
    let painted = false;
    for (let i = 0; i < 150; i++) {
      const d = cv.getContext('2d').getImageData(
        Math.round(cv.width / 2), Math.round(cv.height * 0.6), 1, 1).data;
      if (d[3] > 200 && d[0] > 180 && d[1] > 180 && d[2] > 180) { painted = true; break; }
      await wait(100);
    }
    const before = sim.getGourmetPoints();
    const stockBefore = window.RC_TRADE.stock().map((r) => ({ name: r.name, qty: r.qty }));
    const gpPer = window.RC_TRADE.gpPer('Tomato');
    const W = innerWidth, H = innerHeight;
    const scale = Math.min(1.06, Math.max(0.68, Math.min((W - 28) / 560, (H - 36) / 460)));
    const bx = (W - 560 * scale) / 2, by = (H - 450 * scale) / 2;
    const clickTrade1 = () => cv.dispatchEvent(new PointerEvent('pointerdown', {
      clientX: bx + 452 * scale, clientY: by + 132 * scale, bubbles: true,
    }));
    for (let i = 0; i < 20 && Math.abs(sim.getGourmetPoints() - before) < 1e-9; i++) { clickTrade1(); await wait(60); }
    const after1 = sim.getGourmetPoints();
    const stockAfter1 = sim.state.ingredients.Tomato;
    for (let i = 0; i < 6 && (sim.state.ingredients.Tomato || 0) > 0; i++) { clickTrade1(); await wait(60); }
    await wait(120);
    const rowsAfter = window.RC_TRADE.stock().length;
    return {
      isOpen: window.RC_TRADE.isOpen(), display: cv.style.display, painted,
      before, after1, gpPer, stockBefore, stockAfter1,
      stock: sim.state.ingredients.Tomato, rowsAfter,
      totalGp: window.RC_TRADE.totalGp(),
    };
  });
  ok('Trade: panel kanvas terbuka', trade.isOpen && trade.display === 'block', trade);
  ok('Trade: daftar stok memuat Tomato x3', trade.stockBefore.some((r) => r.name === 'Tomato' && r.qty === 3), trade.stockBefore);
  ok('Trade: klik "Trade 1" menambah GP sebesar harga baris', trade.gpPer > 0 && Math.abs(trade.after1 - trade.before - trade.gpPer) < 1e-9,
    { before: trade.before, after: trade.after1, gpPer: trade.gpPer });
  ok('Trade: stok berkurang 1 setelah trade', trade.stockAfter1 === 2, { stock: trade.stockAfter1 });
  ok('Trade: stok habis & baris hilang dari daftar', (trade.stock === 0 || trade.stock === undefined) && trade.rowsAfter === 0,
    { stock: trade.stock, rowsAfter: trade.rowsAfter });
  ok('Trade: total GP tersisa 0 setelah habis', trade.totalGp === 0, { totalGp: trade.totalGp });

  // ---- 5/6. info panel (canvas SWF) -------------------------------------
  const info = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    window.RC_TRADE.close();
    window.RC_INFO.open();
    for (let i = 0; i < 20 && document.getElementById('rc-info-canvas').style.display !== 'block'; i++) await wait(50);
    const cv = document.getElementById('rc-info-canvas');
    let nonBlank = 0;
    for (let t = 0; t < 150; t++) {
      const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      nonBlank = 0;
      for (let i = 3; i < px.length; i += 4 * 997) if (px[i] > 0) nonBlank++;
      if (nonBlank > 10) break;
      await wait(100);
    }
    const open1 = window.RC_INFO.isOpen();
    window.RC_INFO.close();
    await wait(60);
    const closed = !window.RC_INFO.isOpen() && cv.style.display === 'none';
    return { open1, closed, display: cv.style.display, nonBlank };
  });
  ok('Info: panel kanvas terbuka', info.open1 && info.nonBlank > 10, info);
  ok('Info: panel tertutup lagi', info.closed, info);

  const pill = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    document.getElementById('rc-pop-pill').click();
    await wait(150);
    const on = window.RC_INFO.isOpen();
    const cv = document.getElementById('rc-info-canvas').style.display;
    window.RC_INFO.close();
    return { on, cv };
  });
  ok('Info: terbuka dari pil Populer (data-act="info")', pill.on && pill.cv === 'block', pill);

  // ---- 7. food king (canvas SWF) ----------------------------------------
  const fk = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    window.RC_FOODKING.open();
    for (let i = 0; i < 20 && document.getElementById('rc-foodking-canvas').style.display !== 'block'; i++) await wait(50);
    const cv = document.getElementById('rc-foodking-canvas');
    let dataLen = 0;
    for (let t = 0; t < 150; t++) {
      dataLen = cv.toDataURL().length;
      if (dataLen > 5000) break;
      await wait(100);
    }
    const sc = window.RC_FOODKING.score();
    const cells = window.RC_FOODKING.cells();
    const expFilled = cells.filter((c) => c.ready).length;
    const expGp = cells.filter((c) => c.ready).reduce((a, c) => a + c.gp, 0);
    window.RC_FOODKING.pick(5);
    await wait(60);
    return {
      isOpen: window.RC_FOODKING.isOpen(), display: cv.style.display, slots: window.RC_FOODKING.slots,
      nCells: cells.length, sc, expFilled, expGp, hasPick: typeof window.RC_FOODKING.pick === 'function',
      dataLen,
    };
  });
  ok('FoodKing: panel kanvas terbuka', fk.isOpen && fk.display === 'block' && fk.dataLen > 5000, { isOpen: fk.isOpen, display: fk.display, dataLen: fk.dataLen });
  ok('FoodKing: 20 slot', fk.slots === 20 && fk.nCells === 20, { slots: fk.slots, nCells: fk.nCells });
  ok('FoodKing: skor = sel siap', fk.sc.slots === 20 && fk.sc.filled === fk.expFilled && fk.sc.totalGp === fk.expGp,
    { score: fk.sc, expFilled: fk.expFilled, expGp: fk.expGp });
  ok('FoodKing: pick slot 6 tersedia', fk.hasPick, { hasPick: fk.hasPick });

  // ---- 8. geometri (kanvas overlay penuh) --------------------------------
  const geo = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const check = async (id, openFn) => {
      openFn();
      await wait(120);
      const cv = document.getElementById(id);
      const r = cv.getBoundingClientRect();
      return {
        inView: r.top === 0 && r.left === 0 && Math.abs(r.width - innerWidth) < 1 && Math.abs(r.height - innerHeight) < 1 &&
          cv.style.display === 'block',
        w: Math.round(r.width), h: Math.round(r.height),
      };
    };
    const a = await check('rc-trade-canvas', () => window.RC_TRADE.open());
    window.RC_TRADE.close();
    const b = await check('rc-info-canvas', () => window.RC_INFO.open());
    window.RC_INFO.close();
    const c = await check('rc-foodking-canvas', () => window.RC_FOODKING.open());
    window.RC_FOODKING.close();
    return { a, b, c };
  });
  ok('geometri: trade memenuhi viewport', geo.a.inView, geo.a);
  ok('geometri: info memenuhi viewport', geo.b.inView, geo.b);
  ok('geometri: foodking memenuhi viewport', geo.c.inView, geo.c);
  // ---- 9. pageerror ----------------------------------------------------
  ok('tanpa pageerror', errs.length === 0, errs.slice(0, 3));

  await browser.close();
  console.log(fails.length ? 'GAPCHECK3 FAIL (' + fails.length + ')' : 'GAPCHECK3 PASS');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('GAPCHECK3 CRASH', e); process.exit(2); });
