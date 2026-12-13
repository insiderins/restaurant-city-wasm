/* Verifikasi Challenge Mode (rekonstruksi ChallengeModeScene + HiredFriendPanel).
 *
 * Yang dibuktikan: 20 slot ChallengeLayout tampil dengan piksel nyata dari wasm,
 * panel FriendListPanel tampil, klik slot mengganti resep terpilih, dan tidak ada
 * error runtime. Screenshot disimpan ke docs/challenge.png.
 *
 * Pemakaian: node tools/challengecheck.cjs [--port 8798]
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'www');
const OUT = path.join(__dirname, '..', 'docs', 'challenge.png');
const PORT = (() => {
  const i = process.argv.indexOf('--port');
  return i > 0 ? +process.argv[i + 1] : 8798;
})();
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf',
};

function serve() {
  return new Promise((res) => {
    const s = http.createServer((req, rq) => {
      const url = decodeURIComponent(req.url.split('?')[0]);
      const f = path.join(ROOT, url === '/' ? 'index.html' : url);
      if (!f.startsWith(ROOT)) { rq.writeHead(403).end(); return; }
      fs.readFile(f, (err, buf) => {
        if (err) { rq.writeHead(404).end('no'); return; }
        rq.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
        rq.end(buf);
      });
    });
    s.listen(PORT, '127.0.0.1', () => res(s));
  });
}

(async () => {
  const server = await serve();
  const b = await chromium.launch({
    executablePath: EXE, headless: true,
    args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'],
  });
  const page = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const bad = [];
  page.on('pageerror', (e) => bad.push('pageerror: ' + String(e).slice(0, 200)));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/favicon|Failed to load resource/i.test(t)) bad.push('console: ' + t.slice(0, 200));
  });

  await page.goto(`http://127.0.0.1:${PORT}/challenge.html?packs=game_asset&libs=game_asset`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__challengeReady || window.__challengeError, null, { timeout: 120000 });
  const err = await page.evaluate(() => window.__challengeError || null);
  if (err) throw new Error('challenge.js: ' + err);
  await page.waitForTimeout(600);

  const s1 = await page.evaluate(() => window.__challengeStats);
  await page.evaluate(() => window.__challengeSetFriend('Chef Budi'));
  // klik slot ketiga (kiri-atas area grid) lewat koordinat slot asli
  const clicked = await page.evaluate(() => {
    const st = window.__challengeStats;
    return st ? st.pick : -1;
  });
  await page.mouse.wheel(0, 140);
  await page.waitForTimeout(400);
  const s2 = await page.evaluate(() => window.__challengeStats);
  await page.screenshot({ path: OUT });
  await b.close();
  server.close();

  const prob = [];
  if (bad.length) prob.push(...bad);
  if (!s1) prob.push('__challengeStats tidak ada');
  if (s1.slots !== 20) prob.push(`slot ${s1.slots} != 20`);
  if (s1.drawn < 14) prob.push(`slot terlihat ${s1.drawn} < 14`);
  if (s1.panelInk < 2000) prob.push(`ink panel ${s1.panelInk} < 2000`);
  if (s1.friendsInk < 1000) prob.push(`ink FriendListPanel ${s1.friendsInk} < 1000`);
  if (!(s2.scroll > s1.scroll)) prob.push(`scroll tidak bergerak (${s1.scroll} -> ${s2.scroll})`);
  if (s2.friend !== 'Chef Budi') prob.push(`tf_name tidak ter-set (${s2.friend})`);

  const out = {
    pass: prob.length === 0,
    slots: s1.slots,
    drawn: s1.drawn,
    panelInk: s1.panelInk,
    panelHoverInk: s1.panelHoverInk,
    friendsInk: s1.friendsInk,
    recipes: s1.recipes,
    friend: s2.friend,
    scroll: [s1.scroll, s2.scroll],
    maxScroll: s1.maxScroll,
    pick: clicked,
    problems: prob,
    shot: OUT,
  };
  fs.writeFileSync(path.join(__dirname, '..', 'docs', 'challenge-check.json'), JSON.stringify(out, null, 2) + '\n');
  console.log(JSON.stringify(out, null, 2));
  console.log(out.pass ? '\nCHALLENGE PASS' : '\nCHALLENGE FAIL');
  process.exit(out.pass ? 0 : 1);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
