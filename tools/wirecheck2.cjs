/* wirecheck2.cjs — membuktikan panel Sale!/toko bahan/Surat-Album benar-benar
 * mengubah state sim (bukan sekadar terbuka).
 *
 * Cek:
 *  1. modul RC_SELL_PANEL / RC_ING_SHOP / RC_INBOX terpasang
 *  2. toolbar: sale/mail/folder/ribbon/gift semua aktif (tidak aria-disabled)
 *  3. Sale!: klik "Jual" -> koin naik seharga item, GP +2, item hilang dari daftar
 *  4. Toko bahan: beli +1 Tomato -> koin -10, ingredients.Tomato +1
 *  5. Surat: klaim -> koin +250, badge #rc-mail-n menyusut, tombol klaim hilang
 *  6. Album: baris pencapaian >= 9; Ribbon: ada batang progres
 *  7. tidak ada pageerror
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
      localStorage.removeItem('rc.mail.v1');
    } catch (e) { /* abaikan */ }
  });
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.RC_SIM && window.RC_SIM.sim && window.RC_SELL_PANEL, null, { timeout: 30000 });

  ok('modul terpasang', await page.evaluate(() =>
    !!(window.RC_SELL_PANEL && window.RC_ING_SHOP && window.RC_INBOX && window.RC_PANEL_KIT)));

  const dis = await page.evaluate(() => {
    const g = (a) => { const b = document.querySelector('[data-act="' + a + '"]'); return b && b.getAttribute('aria-disabled') === 'true'; };
    return { sale: g('sale'), mail: g('mail'), folder: g('folder'), ribbon: g('ribbon'), gift: g('gift') };
  });
  ok('toolbar sale/mail/folder/ribbon aktif', !dis.sale && !dis.mail && !dis.folder && !dis.ribbon, dis);
  ok('toolbar gift aktif (gelombang 4)', !dis.gift);

  // ---- Sale! ----
  const sold = await page.evaluate(() => {
    const s = window.RC_SIM.sim;
    const before = { coins: s.state.coins, gp: s.getGourmetPoints(), ids: s.state.items.map((i) => i.id) };
    window.RC_SELL_PANEL.open('items');
    const btn = document.querySelector('#rc-sell-panel .body .row button.act');
    if (!btn) return { error: 'tombol jual tidak ada' };
    const price = Number(document.querySelector('#rc-sell-panel .body .row .price').textContent.replace(/\D/g, ''));
    btn.click();
    return {
      before, price,
      after: { coins: s.state.coins, gp: s.getGourmetPoints(), ids: s.state.items.map((i) => i.id) },
    };
  });
  ok('Sale!: koin naik seharga item',
    sold.after && sold.after.coins === sold.before.coins + sold.price, sold.error || sold);
  ok('Sale!: GP +2', sold.after && sold.after.gp === sold.before.gp + 2);
  ok('Sale!: item hilang dari scene', sold.after && sold.after.ids.length === sold.before.ids.length - 1);
  await page.evaluate(() => window.RC_SELL_PANEL.close());

  // ---- Toko bahan ----
  const ing = await page.evaluate(() => {
    const s = window.RC_SIM.sim;
    const before = { coins: s.state.coins, tomato: s.state.ingredients.Tomato || 0 };
    window.RC_ING_SHOP.open();
    const row = Array.from(document.querySelectorAll('#rc-ing-shop .body .row'))
      .find((r) => r.querySelector('b')?.textContent === 'Tomato');
    if (!row) return { error: 'baris Tomato tidak ada' };
    const price = Number(row.querySelector('.price').textContent.replace(/\D/g, ''));
    row.querySelectorAll('button.act')[0].click(); // +1
    const out = { before, price, after: { coins: s.state.coins, tomato: s.state.ingredients.Tomato || 0 } };
    out.rows = document.querySelectorAll('#rc-ing-shop .body .row').length;
    return out;
  });
  const ingN = await page.evaluate(() => (window.RC_ING || window.RRC.ING).length);
  ok(`Toko bahan: ${ingN} bahan tampil`, ing.rows === ingN, { rows: ing.rows, ingN });
  ok('Toko bahan: koin -harga, stok +1',
    ing.after && ing.after.coins === ing.before.coins - ing.price && ing.after.tomato === ing.before.tomato + 1, ing.error || ing);
  await page.evaluate(() => window.RC_ING_SHOP.close());

  // ---- Surat ----
  const mail = await page.evaluate(() => {
    const s = window.RC_SIM.sim;
    const before = s.state.coins;
    const badgeBefore = document.getElementById('rc-mail-n')?.textContent;
    window.RC_INBOX.open('mail');
    const rows = document.querySelectorAll('#rc-inbox-panel .body .row').length;
    document.querySelector('#rc-inbox-panel .body .row button.act').click();
    return {
      before, rows, badgeBefore,
      after: s.state.coins,
      badgeAfter: document.getElementById('rc-mail-n')?.textContent,
      claimsLeft: document.querySelectorAll('#rc-inbox-panel .body .row button.act').length,
    };
  });
  ok('Surat: 3 surat tampil', mail.rows === 3, { rows: mail.rows });
  ok('Surat: klaim menambah koin', mail.after === mail.before + 250, mail);
  ok('Surat: badge menyusut', String(mail.badgeAfter) === String(Number(mail.badgeBefore) - 1), mail);
  ok('Surat: tombol klaim berkurang', mail.claimsLeft === 2);

  // ---- Album + Ribbon ----
  const album = await page.evaluate(() => {
    window.RC_INBOX.open('album');
    const albumRows = document.querySelectorAll('#rc-inbox-panel .body .row').length;
    window.RC_INBOX.open('ribbon');
    const ribbonRows = document.querySelectorAll('#rc-inbox-panel .body .row').length;
    const bars = document.querySelectorAll('#rc-inbox-panel .body .row div[style*="width:"]').length;
    return { albumRows, ribbonRows, bars };
  });
  ok('Album: 9 pencapaian', album.albumRows === 9, album);
  ok('Ribbon: progres tampil', album.ribbonRows >= 1 && album.bars >= 1, album);

  // panel harus benar-benar terlihat di viewport (bukan position:fixed tanpa top/right)
  const geo = await page.evaluate(() => {
    window.RC_SELL_PANEL.open('items');
    const r = document.getElementById('rc-sell-panel').getBoundingClientRect();
    const y = r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 1 && r.width >= 300 && r.height >= 200;
    window.RC_SELL_PANEL.close();
    return { top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height), inView: y };
  });
  ok('panel terlihat di viewport kanan', geo.inView, geo);

  await page.evaluate(() => window.RC_INBOX.close());
  ok('tanpa pageerror', errs.length === 0, errs.slice(0, 3));

  await browser.close();
  console.log(fails.length ? 'WIRECHECK2 FAIL (' + fails.length + ')' : 'WIRECHECK2 PASS');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('WIRECHECK2 CRASH', e); process.exit(2); });
