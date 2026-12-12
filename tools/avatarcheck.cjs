/* Uji avatar 3D di rc-lite-wasm: 3 role, hitung piksel berwarna per canvas.
 * node tools/avatarcheck.cjs  → AVATAR PASS + JSON {role: pixels}
 * Bukti gambar: docs/avatar-3d.png
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const BASE = process.env.BASE || 'http://127.0.0.1:8973';
const URL = BASE + '/avatar-lab.html';
const ROOT = path.resolve(__dirname, '..');
const ROLES = ['cook', 'waiter', 'customer'];
const MIN_PIXELS = 3000;

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const bad = [];
  const ignore = u => /favicon/.test(u);
  p.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) bad.push('console: ' + m.text().slice(0, 200)); });
  p.on('pageerror', e => bad.push('pageerror: ' + String(e).slice(0, 200)));
  p.on('response', r => { if (r.status() >= 400 && !ignore(r.url())) bad.push(r.status() + ' ' + r.url()); });
  p.on('requestfailed', r => { if (!ignore(r.url())) bad.push('failed ' + r.url()); });

  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.RC_AVATAR_LAB?.ready, { timeout: 60000 });

  const stats = await p.evaluate(roles => {
    const out = {};
    for (const role of roles) {
      const cv = window.RC_AVATAR_SPRITES[role];
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let px = 0, h = 2166136261;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 32) { px++; h ^= (d[i] << 16) ^ (d[i + 1] << 8) ^ d[i + 2] ^ d[i + 3]; h = Math.imul(h, 16777619); }
      }
      out[role] = { pixels: px, hash: (h >>> 0).toString(16), size: cv.width };
    }
    return out;
  }, ROLES);

  // Bukti: 3 sprite di kanvas lebar (2x, tetangga tidak saling blend).
  const proof = await p.evaluate(roles => {
    const S = 256, W = S * roles.length, cv = document.createElement('canvas');
    cv.width = W; cv.height = S + 24;
    const c = cv.getContext('2d');
    c.fillStyle = '#22262c'; c.fillRect(0, 0, cv.width, cv.height);
    c.font = 'bold 16px monospace'; c.textAlign = 'center';
    roles.forEach((role, i) => {
      c.imageSmoothingEnabled = false;
      c.drawImage(window.RC_AVATAR_SPRITES[role], i * S, 0, S, S);
      c.fillStyle = '#99ffdd';
      c.fillText(role, i * S + S / 2, S + 18);
    });
    return cv.toDataURL('image/png');
  }, ROLES);
  fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'docs', 'avatar-3d.png'), Buffer.from(proof.split(',')[1], 'base64'));

  await b.close();

  const pixels = Object.fromEntries(ROLES.map(r => [r, stats[r].pixels]));
  const hashes = new Set(ROLES.map(r => stats[r].hash));
  const fails = ROLES.filter(r => stats[r].pixels <= MIN_PIXELS).map(r => `${r} ${stats[r].pixels}px <= ${MIN_PIXELS}`);

  console.log(JSON.stringify({ pixels, hashes: hashes.size, logs: bad.slice(0, 5) }));
  if (bad.length) { console.error('FAIL: request/console error saat muat halaman'); process.exit(1); }
  if (fails.length) { console.error('FAIL: ' + fails.join(', ')); process.exit(1); }
  if (hashes.size < 3) { console.error('FAIL: hash role tidak unik (' + hashes.size + '/3)'); process.exit(1); }
  console.log('AVATAR PASS ' + JSON.stringify(pixels));
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });