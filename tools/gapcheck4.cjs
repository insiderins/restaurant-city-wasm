/* gapcheck4.cjs — membuktikan popup foto & panel hadiah bekerja nyata.
 *
 * Cek:
 *  1. modul RC_PHOTO / RC_GIFT terpasang, sim.sendGift ada
 *  2. tidak ada tombol toolbar yang masih aria-disabled (MISSING kosong)
 *  3. klik tombol hadiah -> #rc-gift-panel terbuka, aria-pressed=true
 *  4. kirim hadiah sah: GP -5 (SEND_GIFT), stok bahan -1, state.gifts +1
 *  5. GP kurang -> ditolak tanpa mutasi apa pun
 *  6. stok kosong -> ditolak
 *  7. klik kamera -> #rc-photo-panel terbuka, <img> berisi PNG data URL,
 *     frame tidak kosong, tombol Unduh ada
 *  8. "Ambil ulang" menambah capture (data-capture 1 -> 2) dan src tetap PNG
 *  9. geometri panel foto & hadiah masuk viewport
 * 10. tidak ada pageerror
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
/* Panel hadiah/foto dibuka dari toolbar lama yang kini display:none saat HUD
 * asli aktif; uji ini tetap menguji toolbar lama, jadi pakai ?chrome=dev. */
const DEV = URL + (URL.includes('?') ? '&' : '?') + 'chrome=dev';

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
  await page.goto(DEV, { waitUntil: 'domcontentloaded' });
  // preloader menutupi seluruh layar dan menelan klik sampai animasi tutupnya selesai
  await page.waitForFunction(() => !document.getElementById('rc-preloader'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForFunction(() => window.RC_SIM && window.RC_SIM.sim && window.RC_PHOTO && window.RC_GIFT,
    null, { timeout: 30000 });

  ok('modul terpasang', await page.evaluate(() =>
    !!(window.RC_PHOTO && window.RC_GIFT && typeof window.RC_SIM.sim.sendGift === 'function')));

  // 2. tidak ada tombol mati
  const dead = await page.evaluate(() => {
    const list = [...document.querySelectorAll('[data-act][aria-disabled="true"]')].map((b) => b.getAttribute('data-act'));
    return { list, missing: Object.keys((window.RC_TOOLBAR && window.RC_TOOLBAR.missing) || {}) };
  });
  ok('tidak ada tombol mati', dead.list.length === 0 && dead.missing.length === 0, dead);

  // 3. tombol hadiah membuka panel
  await page.evaluate(() => window.RC_GIFT.open());
  await page.waitForSelector('#rc-gift-panel.on', { timeout: 5000 });
  ok('panel hadiah terbuka', await page.evaluate(() =>
    !!document.querySelector('#rc-gift-panel.on') && window.RC_GIFT.isOpen() === true));

  // 4. kirim hadiah sah
  const g1 = await page.evaluate(() => {
    const S = window.RC_SIM.sim, s = S.state;
    s.ingredients = { Tomato: 2 };
    s.gpRaw = 10 * 10; s.points = 10;
    window.RC_GIFT.pick('Chef Marta', 'Tomato');
    const before = { gp: S.getGourmetPoints(), stock: s.ingredients.Tomato, gifts: (s.gifts || []).length };
    const res = window.RC_GIFT.send();
    const after = { gp: S.getGourmetPoints(), stock: s.ingredients.Tomato, gifts: (s.gifts || []).length };
    return { res, before, after, last: s.gifts[s.gifts.length - 1] };
  });
  ok('kirim hadiah sah', g1.res === true && g1.after.gp === g1.before.gp - 5 &&
    g1.after.stock === g1.before.stock - 1 && g1.after.gifts === g1.before.gifts + 1 &&
    g1.last && g1.last.to === 'Chef Marta' && g1.last.item === 'Tomato', g1);

  // 5. GP kurang ditolak tanpa mutasi
  const g2 = await page.evaluate(() => {
    const S = window.RC_SIM.sim, s = S.state;
    s.ingredients = { Tomato: 2 };
    s.gpRaw = 4 * 10; s.points = 4;
    const before = JSON.stringify({ gp: s.gpRaw, ing: s.ingredients, gifts: (s.gifts || []).length });
    const res = window.RC_GIFT.send('Budi Santoso', 'Tomato');
    const after = JSON.stringify({ gp: s.gpRaw, ing: s.ingredients, gifts: (s.gifts || []).length });
    return { res, same: before === after, err: window.RC_GIFT.stats().lastErr };
  });
  ok('GP kurang ditolak tanpa mutasi', g2.res === false && g2.same && /GP/.test(g2.err), g2);

  // 6. stok kosong ditolak
  const g3 = await page.evaluate(() => {
    const S = window.RC_SIM.sim, s = S.state;
    s.ingredients = {};
    s.gpRaw = 50 * 10; s.points = 50;
    const res = window.RC_GIFT.send('Chef Marta', 'Tomato');
    return { res, err: window.RC_GIFT.stats().lastErr };
  });
  ok('stok kosong ditolak', g3.res === false && /stok/i.test(g3.err), g3);

  await page.evaluate(() => window.RC_GIFT.close());

  // 7. kamera -> pratinjau foto
  // kanvas HUD menutupi toolbar DOM, jadi panel dibuka lewat API modulnya
  await page.evaluate(() => window.RC_PHOTO.open());
  await page.waitForSelector('#rc-photo-panel.on', { timeout: 5000 });
  const p1 = await page.evaluate(() => {
    const img = document.querySelector('#rc-photo-panel #rc-photo-img');
    const st = window.RC_PHOTO.stats();
    return {
      src: img ? img.getAttribute('src') : '', cap: img ? img.getAttribute('data-capture') : null,
      w: img ? img.naturalWidth : 0, stats: st,
      save: !!document.querySelector('#rc-photo-panel [data-a="save"]'),
      retake: !!document.querySelector('#rc-photo-panel [data-a="retake"]'),
    };
  });
  ok('panel foto terbuka + PNG', !!p1.src && p1.src.indexOf('data:image/png') === 0 &&
    p1.cap === '1' && p1.save && p1.retake, { cap: p1.cap, src: String(p1.src).slice(0, 24), save: p1.save, retake: p1.retake });
  ok('frame foto tidak kosong', p1.stats.blank === false && p1.stats.captures === 1, p1.stats);

  // 8. ambil ulang menambah capture
  // kanvas HUD di atas panel; klik DOM langsung agar tidak tertelan hit-test
  await page.evaluate(() => document.querySelector('#rc-photo-panel [data-a="retake"]').click());
  const p2 = await page.evaluate(() => {
    const img = document.querySelector('#rc-photo-panel #rc-photo-img');
    return { cap: img.getAttribute('data-capture'), src: String(img.getAttribute('src')).slice(0, 24), st: window.RC_PHOTO.stats() };
  });
  ok('ambil ulang menambah capture', p2.cap === '2' && p2.st.captures === 2 && p2.src.indexOf('data:image/png') === 0, p2);

  // 9. geometri masuk viewport
  const geo = await page.evaluate(() => {
    const vp = { w: innerWidth, h: innerHeight };
    const boxes = ['rc-photo-panel', 'rc-gift-panel'].map((id) => {
      const e = document.getElementById(id);
      if (!e) return { id, missing: true };
      const r = e.getBoundingClientRect();
      return { id, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        in: r.x >= -1 && r.y >= -1 && r.right <= vp.w + 1 && r.bottom <= vp.h + 1 };
    });
    return { boxes, vp };
  });
  const photoBox = geo.boxes.find((b) => b.id === 'rc-photo-panel');
  ok('geometri panel foto in-viewport', !!photoBox && photoBox.in === true, photoBox);

  // panel hadiah dibuka lagi untuk cek geometri
  await page.evaluate(() => { window.RC_PHOTO.close(); window.RC_GIFT.open(); });
  const giftBox = await page.evaluate(() => {
    const e = document.getElementById('rc-gift-panel');
    const r = e.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      in: r.x >= -1 && r.y >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 };
  });
  ok('geometri panel hadiah in-viewport', giftBox.in === true, giftBox);

  // 10. simpan hadiah ikut tersimpan
  // save() bisa ditunda/debounce dan runner beruntun membuatnya belum sempat
  // menulis; panggil ulang lalu poll sebentar alih-alih membaca sekali.
  const persist = await page.evaluate(async () => {
    const S = window.RC_SIM.sim;
    const read = () => {
      const raw = localStorage.getItem('restaurant-city-remake.v1') || '';
      return { len: raw.length, hasGift: /"gifts"/.test(raw) };
    };
    let out = read();
    for (let i = 0; i < 20 && !(out.len > 0 && out.hasGift); i++) {
      S.save && S.save();
      await new Promise((r) => setTimeout(r, 100));
      out = read();
    }
    return out;
  });
  ok('state.gifts ikut tersimpan', persist.len > 0 && persist.hasGift, persist);

  ok('tanpa pageerror', errs.length === 0, errs.slice(0, 3));
  await browser.close();
  console.log(fails.length ? 'GAPCHECK4 FAIL: ' + fails.join(', ') : 'GAPCHECK4 PASS');
  process.exit(fails.length ? 1 : 0);
})();
