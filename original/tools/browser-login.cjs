/* Recon: buka Chrome ber-jendela untuk login manual, lalu sadap semua aset /play.
 * Jalankan: node browser-login.cjs
 * - Jendela Chrome terbuka di layar kamu. Login/daftar seperti biasa (Turnstile lolos karena browser nyata).
 * - Skrip menunggu sampai URL game muncul, lalu menyimpan semua JS/HTML/JSON ke ../capture/.
 * - Sesi disimpan di ../.profile (pakai ulang: login tidak perlu diulang).
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'capture');
const PROFILE = path.join(ROOT, '.profile');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const BASE = 'https://restaurantcity.fbgamesweb.com';

fs.mkdirSync(OUT, { recursive: true });

const safe = u => u.replace(BASE, '').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 110) || 'root';

(async () => {
  const ctx = await chromium.launchPersistentContext(PROFILE, {
    headless: false,
    executablePath: EXE,
    viewport: { width: 1280, height: 900 },
    args: ['--no-first-run', '--no-default-browser-check'],
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  const seen = new Set();

  ctx.on('response', async res => {
    const u = res.url();
    if (!u.startsWith(BASE)) return;
    const ct = (res.headers()['content-type'] || '').toLowerCase();
    if (!/javascript|json|html|css/.test(ct)) return;
    if (seen.has(u)) return;
    seen.add(u);
    try {
      const body = await res.body();
      fs.writeFileSync(path.join(OUT, safe(u)), body);
      console.log('saved', w(body.length), u);
    } catch (e) { /* streamed or redirected */ }
  });

  await page.goto(BASE + '/?login=1&lang=en', { waitUntil: 'domcontentloaded' });
  console.log('>> Login/daftar di jendela Chrome. Skrip menunggu halaman game...');

  const t0 = Date.now();
  while (Date.now() - t0 < 20 * 60 * 1000) {
    const playing = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      const gs = document.getElementById('game-section');
      return !!(canvas || (gs && !gs.classList.contains('hidden')) || location.pathname === '/play');
    }).catch(() => false);
    if (playing) {
      console.log('>> Halaman game terdeteksi:', page.url());
      await page.waitForTimeout(12000); // beri waktu bundle dirender
      await ctx.storageState({ path: path.join(ROOT, 'session.json') });
      const html = await page.content();
      fs.writeFileSync(path.join(OUT, 'play.html'), html);
      await page.screenshot({ path: path.join(ROOT, 'play.png') });
      const info = await page.evaluate(() => ({
        url: location.href,
        canvases: [...document.querySelectorAll('canvas')].map(c => ({ w: c.width, h: c.height, id: c.id, cls: c.className })),
        scripts: [...document.scripts].map(s => s.src).filter(Boolean),
        webgl: (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })(),
        dom: document.body.children.length,
      }));
      fs.writeFileSync(path.join(OUT, 'info.json'), JSON.stringify(info, null, 1));
      console.log('>> Selesai. Hasil di capture/ dan play.png');
      await ctx.close();
      return;
    }
    await page.waitForTimeout(2000);
  }
  console.log('>> Timeout 20 menit, tidak ada halaman game.');
  await ctx.storageState({ path: path.join(ROOT, 'session.json') }).catch(() => {});
  await ctx.close();
})();

function w(n) { return n > 1024 ? (n / 1024).toFixed(1) + 'k' : n + 'b'; }
