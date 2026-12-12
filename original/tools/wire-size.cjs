/* Ukur ukuran transfer (encodedDataLength) aset besar lewat CDP. */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const cookies = (process.env.RC_COOKIE || '').split(';').map(s => s.trim()).filter(Boolean).map(p => {
  const i = p.indexOf('=');
  return { name: p.slice(0, i), value: p.slice(i + 1), domain: 'restaurantcity.fbgamesweb.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' };
});
(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addCookies(cookies);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  const reqs = new Map();
  cdp.on('Network.requestWillBeSent', e => reqs.set(e.requestId, e.request.url));
  let total = 0; const rows = [];
  cdp.on('Network.loadingFinished', e => {
    const url = reqs.get(e.requestId) || '';
    total += e.encodedDataLength;
    rows.push([e.encodedDataLength, url.replace('https://restaurantcity.fbgamesweb.com', '')]);
  });
  await page.goto('https://restaurantcity.fbgamesweb.com/play', { waitUntil: 'networkidle', timeout: 90000 }).catch(e => console.log('goto', e.message));
  await page.waitForTimeout(12000);
  rows.sort((a, b) => b[0] - a[0]);
  for (const [n, u] of rows.slice(0, 10)) console.log(String((n / 1024).toFixed(0)).padStart(6), 'KB', u);
  console.log(String((total / 1048576).toFixed(2)).padStart(6), 'MB TOTAL WIRE');
  await browser.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
