/* Verifikasi popup angka asli (CoinsAdded 766 / CoinsSubtractAsset 769 /
 * GourmetPointAdded 1929) di HUD rc-lite-wasm.
 *
 * Yang dibuktikan:
 *   - anim-float.json hasil ekstraksi library termuat (20 frame @25fps)
 *   - node FX benar-benar dipasang, teksnya "+40", warnanya gold #ffd600
 *   - transform mengikuti timeline asli: frame awal skala > 1 (pop), lalu turun
 *   - node dilepas setelah 20 frame (~0.8 s)
 * Screenshot: docs/coinfx.png  ·  JSON: docs/coinfx.json
 *
 * Pemakaian: node tools/coinfx.cjs [--port 8795]
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'www');
const OUT = path.join(__dirname, '..', 'docs', 'coinfx.png');
const PORT = (() => { const i = process.argv.indexOf('--port'); return i > 0 ? +process.argv[i + 1] : 8795; })();
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf', '.atlas': 'text/plain',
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
    args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const bad = [];
  page.on('pageerror', (e) => bad.push('pageerror: ' + String(e).slice(0, 200)));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/favicon|Failed to load resource/i.test(t)) bad.push('console: ' + t.slice(0, 200));
  });

  await page.goto(`http://127.0.0.1:${PORT}/?notut=1`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.RC_UI && window.RC_UI.ready && window.RC_FloatFX, null, { timeout: 120000 });
  await page.waitForFunction(() => window.RC_FloatFX.stats.loaded === true, null, { timeout: 30000 }).catch(() => {});
  // tunggu scene benar-benar ter-render supaya screenshot tidak hitam
  await page.waitForFunction(() => {
    const s = window.__rcStats;
    return s && typeof s.tris === 'number' && s.tris > 500;
  }, null, { timeout: 60000 }).catch(() => {});

  const anim = await page.evaluate(() => {
    const d = window.__rcFloatJSON || null;
    return d;
  });

  // pop skala hanya hidup 3 frame (~120 ms); polling 70 ms bisa melewatinya.
  // MutationObserver merekam SEMUA transform node FX sehingga pengukuran tidak
  // bergantung pada keberuntungan waktu sampling.
  await page.evaluate(() => {
    window.__fxTransforms = [];
    window.__fxFrames = [];
    new MutationObserver((muts) => {
      for (const m of muts) {
        const t = m.target;
        if (!t.classList || !t.classList.contains('rc-float-fx')) continue;
        if (t.style && t.style.transform) window.__fxTransforms.push(t.style.transform);
        if (window.RC_FloatFX) window.__fxFrames.push(window.RC_FloatFX.stats.lastFrame);
      }
    }).observe(document.body, { attributes: true, attributeFilter: ['style'], subtree: true });
  });

  // picu lewat funnel HUD yang sama dengan gameplay ('paid' -> koin)
  const fired = await page.evaluate(() => {
    window.RC_UI.showPointGain(40, 640, 240, 'koin');
    return window.RC_FloatFX.stats.played > 0 && !!document.querySelector('.rc-float-fx');
  });
  const samples = [];
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(70);
    samples.push(await page.evaluate(() => {
      const n = document.querySelector('.rc-float-fx');
      const st = window.RC_FloatFX.stats;
      return {
        frame: st.lastFrame,
        alive: !!n,
        text: n ? n.textContent : null,
        color: n ? getComputedStyle(n).color : null,
        transform: n ? n.style.transform : null,
        opacity: n ? n.style.opacity : null,
        cls: n ? n.dataset.cls : null,
      };
    }));
  }
  await page.waitForFunction(() => !document.querySelector('.rc-float-fx'), null, { timeout: 5000 }).catch(() => {});
  const after = await page.evaluate(() => ({
    alive: !!document.querySelector('.rc-float-fx'),
    stats: window.RC_FloatFX.stats,
    jsonLoaded: !!window.RC_FloatFX.stats.loaded,
  }));
  const observed = await page.evaluate(() => window.__fxTransforms || []);
  // pemutaran kedua khusus untuk screenshot di tengah animasi
  await page.evaluate(() => window.RC_UI.showPointGain(40, 640, 240, 'koin'));
  await page.waitForTimeout(260);
  await page.screenshot({ path: OUT });
  const lib = await page.evaluate(async () => {
    const r = await fetch('assets/game_asset/anim-float.json');
    const j = await r.json();
    return { frameRate: j.frameRate, coins: j.classes.CoinsAdded.totalFrames, minus: j.classes.CoinsSubtractAsset.totalFrames, gp: j.classes.GourmetPointAdded.totalFrames, color: j.classes.CoinsAdded.text.color, font: j.classes.CoinsAdded.text.font };
  });
  await b.close();
  server.close();

  const seenFrames = [...new Set(samples.map((s) => s.frame))].filter((f) => f >= 0);
  const texts = [...new Set(samples.map((s) => s.text).filter(Boolean))];
  const colors = [...new Set(samples.map((s) => s.color).filter(Boolean))];
  const scales = [...samples.map((s) => s.transform || ''), ...observed]
    .map((t) => t.match(/scale\(([\d.]+),\s*([\d.]+)\)/))
    .filter(Boolean)
    .map((m) => +m[1]);

  const prob = [...bad];
  if (!fired) prob.push('showPointGain tidak mengembalikan node FX');
  if (!after.jsonLoaded) prob.push('anim-float.json tidak termuat');
  if (lib.coins !== 20) prob.push(`totalFrames CoinsAdded ${lib.coins} (harus 20)`);
  if (lib.frameRate !== 25) prob.push(`frameRate ${lib.frameRate} (harus 25)`);
  if (lib.color !== '#ffd600') prob.push(`warna teks ${lib.color} (harus #ffd600)`);
  if (!texts.includes('+40')) prob.push(`teks FX salah: ${JSON.stringify(texts)}`);
  if (!colors.some((c) => /rgb\(255,\s*214,\s*0\)/.test(c))) prob.push(`warna render bukan gold: ${JSON.stringify(colors)}`);
  if (seenFrames.length < 5) prob.push(`frame timeline tidak berjalan (${seenFrames.join(',')})`);
  if (!scales.some((s) => s > 1.05)) prob.push(`tidak ada pop skala > 1.05 (${scales.join(',')})`);
  if (after.alive) prob.push('node FX tidak dilepas setelah 20 frame');
  if (after.stats.lastFrame < 15) prob.push(`timeline berhenti di frame ${after.stats.lastFrame}`);

  const out = {
    pass: prob.length === 0,
    fired,
    jsonLoaded: after.jsonLoaded,
    lib,
    texts,
    colors,
    framesSeen: seenFrames,
    scales: scales.slice(0, 8),
    lastFrame: after.stats.lastFrame,
    played: after.stats.played,
    removed: !after.alive,
    problems: prob,
    shot: OUT,
  };
  fs.writeFileSync(path.join(__dirname, '..', 'docs', 'coinfx.json'), JSON.stringify(out, null, 2) + '\n');
  console.log(JSON.stringify(out, null, 2));
  console.log(out.pass ? '\nCOINFX PASS' : '\nCOINFX FAIL');
  process.exit(out.pass ? 0 : 1);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
