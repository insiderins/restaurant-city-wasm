/* Pisahkan sumber piksel hitam/marun: hitung per lapisan (canvas utama vs canvas lain vs DOM). */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.env.URL || 'http://127.0.0.1:8973/';
const R = { x: 384, y: 252, w: 640, h: 379 };
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 1010 } });
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.__rcTris && window.RCView, { timeout: 120000 });
  await p.waitForTimeout(3000);
  const count = async (label) => {
    const shot = await p.screenshot({ clip: { x: R.x, y: R.y, width: R.w, height: R.h } });
    const r = await p.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0, dark = 0, maroon = 0;
      for (let i = 0; i < d.length; i += 4) {
        n++;
        const r = d[i], gg = d[i + 1], bb = d[i + 2];
        if (r + gg + bb < 60) dark++;
        else if (r > 70 && r < 130 && gg < 40 && bb < 40) maroon++;
      }
      return { darkPct: +(dark * 100 / n).toFixed(2), maroonPct: +(maroon * 100 / n).toFixed(2) };
    }, shot.toString('base64'));
    return { label, ...r };
  };
  const info = await p.evaluate((R) => {
    const cs = [...document.querySelectorAll('canvas')].map(c => { const r = c.getBoundingClientRect(); return { id: c.id, cls: c.className, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y), z: getComputedStyle(c).zIndex, op: getComputedStyle(c).opacity, mix: getComputedStyle(c).mixBlendMode }; });
    cs.forEach((c, i) => c.i = i);
    const pts = [[567, 312], [834, 357], [600, 435], [765, 504], [435, 534], [711, 600]];
    const stack = pts.map(([x, y]) => document.elementsFromPoint(x, y).slice(0, 6).map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '')));
    return { cs, stack };
  }, R);
  const out = { info, runs: [] };
  out.runs.push(await count('normal'));
  // tandai canvas terbesar
  await p.evaluate(() => {
    const cs = [...document.querySelectorAll('canvas')];
    cs.sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height);
    cs[0].setAttribute('data-main', '1');
  });
  await p.addStyleTag({ content: 'canvas:not([data-main]){visibility:hidden !important}' });
  out.runs.push(await count('canvas-lain-hidden'));
  await p.addStyleTag({ content: 'body *{visibility:hidden !important} canvas[data-main]{visibility:visible !important}' });
  out.runs.push(await count('hanya-canvas-utama'));
  await p.addStyleTag({ content: 'canvas[data-main]{visibility:hidden !important}' });
  out.runs.push(await count('canvas-utama-hidden(latar)'));
  await b.close();
  console.log(JSON.stringify(out, null, 1));
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
