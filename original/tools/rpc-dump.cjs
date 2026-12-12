/* Dump mentah POST /g/rpc/cooking: request headers, body, response bytes. */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const BASE = 'https://restaurantcity.fbgamesweb.com';
const OUT = path.join(__dirname, 'capture', 'rpc');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const cookies = (process.env.RC_COOKIE || '').split(';').map(s => s.trim()).filter(Boolean).map(p => {
  const i = p.indexOf('=');
  return { name: p.slice(0, i), value: p.slice(i + 1), domain: 'restaurantcity.fbgamesweb.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' };
});
fs.mkdirSync(OUT, { recursive: true });
let n = 0;
(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addCookies(cookies);
  const page = await ctx.newPage();
  page.on('request', req => {
    if (!req.url().includes('/g/rpc/')) return;
    const body = req.postDataBuffer();
    const hdrs = req.headers();
    fs.writeFileSync(path.join(OUT, 'req-' + (++n) + '.json'), JSON.stringify({ url: req.url(), method: req.method(), headers: hdrs, bodyB64: body ? body.toString('base64') : null, bodyLen: body ? body.length : 0 }, null, 2));
  });
  page.on('response', async res => {
    if (!res.url().includes('/g/rpc/')) return;
    try {
      const b = await res.body();
      const tag = 'res-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
      fs.writeFileSync(path.join(OUT, tag + '.bin'), b);
      fs.writeFileSync(path.join(OUT, tag + '.json'), JSON.stringify({ url: res.url(), status: res.status(), ct: res.headers()['content-type'] || '', len: b.length }, null, 2));
    } catch (_) {}
  });
  await page.goto(BASE + '/play', { waitUntil: 'networkidle', timeout: 90000 }).catch(e => console.log('goto', e.message));
  await page.waitForTimeout(10000);
  console.log(JSON.stringify({ requests: n, dir: OUT }));
  await browser.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
