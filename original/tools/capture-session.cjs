/* Recon: buka /play pakai cookie sesi yang sudah login, sadap semua aset klien.
 * Jalankan: RC_COOKIE='__Host-rc_anon=..; __Host-rc_sesion=..' node capture-session.cjs [headful]
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'https://restaurantcity.fbgamesweb.com';
const OUT = path.join(__dirname, 'capture');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const HEADFUL = process.argv[2] === 'headful';

const raw = process.env.RC_COOKIE || '';
if (!raw) { console.error('RC_COOKIE kosong'); process.exit(2); }
const cookies = raw.split(';').map(s => s.trim()).filter(Boolean).map(pair => {
  const i = pair.indexOf('=');
  return { name: pair.slice(0, i), value: pair.slice(i + 1), domain: 'restaurantcity.fbgamesweb.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' };
});

fs.mkdirSync(OUT, { recursive: true });
const safe = u => u.replace(BASE, '').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 110) || 'root';

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: !HEADFUL, args: ['--disable-blink-features=AutomationControlled'] });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    locale: 'es-ES',
  });
  await ctx.addCookies(cookies);

  const files = {};
  const seen = new Set();
  const net = [];

  ctx.on('response', async res => {
    const url = res.url();
    if (!url.startsWith('http')) return;
    const ct = (res.headers()['content-type'] || '');
    const st = res.status();
    net.push({ url, status: st, ct });
    if (st >= 300 && !ct.match(/javascript|json|html|css|text/)) return;
    try {
      const body = await res.body();
      if (!body || body.length > 12 * 1024 * 1024) return;
      const key = safe(url);
      if (seen.has(key)) return;
      seen.add(key);
      const text = /javascript|json|html|css|text|xml|wasm/.test(ct) || /\.(js|json|html|css|svg)$/.test(url);
      files[key] = { url, status: st, ct, size: body.length, body: text ? body.toString('utf8') : '<<binary ' + body.length + '>>' };
    } catch (_) {}
  });

  const page = await ctx.newPage();
  const logs = [];
  page.on('console', m => logs.push(m.type() + ': ' + m.text().slice(0, 300)));
  page.on('pageerror', e => logs.push('pageerror: ' + String(e).slice(0, 300)));

  let navStatus = null;
  for (const target of [BASE + '/play', BASE + '/']) {
    const r = await page.goto(target, { waitUntil: 'networkidle', timeout: 60000 }).catch(e => { logs.push('goto ' + target + ' ' + e.message); return null; });
    navStatus = r ? r.status() : null;
    if (r && r.status() < 400 && !page.url().includes('ingresa')) break;
  }
  await page.waitForTimeout(6000);

  const probe = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    const canv = [...document.querySelectorAll('canvas')].map(c => ({ w: c.width, h: c.height, css: c.className || '', id: c.id || '' }));
    return {
      url: location.href,
      title: document.title,
      webgl: gl ? (gl.getParameter(gl.VERSION) + ' | ' + gl.getParameter(gl.RENDERER)) : null,
      canvases: canv,
      scripts: [...document.querySelectorAll('script[src]')].map(s => s.src),
      bodyLen: document.body ? document.body.innerHTML.length : 0,
      bodyHead: document.body ? document.body.innerHTML.slice(0, 1500) : '',
      storage: Object.keys(localStorage),
      globals: Object.keys(window).filter(k => /^(RC|rc_|game|Game|APP|__)/.test(k)).slice(0, 40),
    };
  }).catch(e => ({ error: String(e) }));

  const info = { finishedAt: new Date().toISOString(), headful: HEADFUL, navStatus, finalUrl: page.url(), probe, logs: logs.slice(0, 60), requestCount: net.length, files: Object.keys(files) };
  fs.writeFileSync(path.join(OUT, 'info.json'), JSON.stringify(info, null, 2));
  fs.writeFileSync(path.join(OUT, 'network.json'), JSON.stringify(net, null, 2));
  for (const [k, v] of Object.entries(files)) {
    fs.writeFileSync(path.join(OUT, k), typeof v.body === 'string' ? v.body : JSON.stringify(v));
  }
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, { url: v.url, status: v.status, ct: v.ct, size: v.size }])), null, 2));

  await page.screenshot({ path: path.join(OUT, 'play.png'), fullPage: false }).catch(() => {});
  console.log(JSON.stringify({ navStatus, finalUrl: page.url(), fileCount: Object.keys(files).length, requestCount: net.length, webgl: probe.webgl, canvases: probe.canvases }, null, 2));
  await browser.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
