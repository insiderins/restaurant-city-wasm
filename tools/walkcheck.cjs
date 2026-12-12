/* Cek animasi jalan avatar: frame berbeda, 0 error, simpan contact sheet + screenshot scene. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'www');
const OUT = path.join(__dirname, '..', 'shots');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
(async () => {
  await new Promise(r => srv.listen(8975, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const logs = [];
  p.on('pageerror', e => logs.push('pageerror: ' + String(e).slice(0, 240)));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) logs.push('console: ' + m.text().slice(0, 200)); });
  await p.goto('http://127.0.0.1:8975/', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.RC_AVATAR && window.RC_AVATAR.composer, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(6000);
  const res = await p.evaluate(async () => {
    const av = window.RC_AVATAR, out = { roles: {} };
    const cell = 128, roles = ['cook', 'waiter', 'customer'];
    const sheet = document.createElement('canvas');
    sheet.width = cell * 8; sheet.height = cell * roles.length;
    const sc = sheet.getContext('2d');
    for (let r = 0; r < roles.length; r++) {
      const hashes = new Set(); let bad = 0;
      for (let i = 0; i < 8; i++) {
        let cv = null;
        const stat = av.sprite(roles[r], 0);
        // tunggu sampai frame BENAR-BENAR terbangun (bukan fallback sprite statis)
        for (let t = 0; t < 200 && (!cv || cv === stat); t++) { cv = av.posed(roles[r], 0, 'walk', i / 8 + 0.0001); await new Promise(rr => setTimeout(rr, 30)); }
        if (cv === stat) { out.roles[roles[r]] = { uniqueFrames: 0, notBuilt: i }; continue; }
        // frame jalan yang benar punya cache sendiri; bandingkan piksel
        const d = cv.getContext('2d').getImageData(0, 0, cell, cell).data;
        let h = 2166136261; for (let k = 0; k < d.length; k += 4) { h ^= d[k] | (d[k + 1] << 8) | (d[k + 2] << 16) | (d[k + 3] << 24); h = Math.imul(h, 16777619); }
        hashes.add(h >>> 0);
        sc.drawImage(cv, i * cell, r * cell);
      }
      out.roles[roles[r]] = { uniqueFrames: hashes.size };
    }
    out.sheet = sheet.toDataURL('image/png');
    out.actors = window.RC_ACTORS ? window.RC_ACTORS.stats() : null;
    return out;
  });
  fs.writeFileSync(path.join(OUT, 'walk-sheet.png'), Buffer.from(res.sheet.split(',')[1], 'base64'));
  await p.screenshot({ path: path.join(OUT, 'walk-scene.png') });
  await b.close(); srv.close();
  const uniq = Object.values(res.roles).map(r => r.uniqueFrames);
  // sinus 1 siklus x 8 frame -> 5 pose unik (0/4, 1/3, 2, 5/7, 6); itu normal untuk ayun bolak-balik
  const ok = uniq.every(n => n >= 5) && logs.length === 0;
  console.log(JSON.stringify({ roles: res.roles, actors: res.actors, logs: logs.slice(0, 5) }));
  console.log(ok ? 'WALK PASS' : 'WALK FAIL');
})().catch(e => { console.error('FAIL', e.message); srv.close(); process.exit(1); });
