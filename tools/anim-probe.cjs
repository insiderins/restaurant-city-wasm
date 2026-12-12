/* Probe animasi + warna: 5 sampel tiap 700 ms. Simpan shots/anim-N.png. */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.env.URL || 'http://127.0.0.1:8973/';
const DIR = '/Users/promac/Projects/rc-lite-wasm/shots/';
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 1010 } });
  const logs = [];
  p.on('console', m => { const t = m.text(); if (!/favicon/.test(t) && !/404/.test(t)) logs.push(m.type() + ': ' + t.slice(0, 160)); });
  p.on('pageerror', e => logs.push('pageerror: ' + String(e).slice(0, 160)));
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(6000);
  const out = [];
  for (let i = 0; i < 5; i++) {
    const buf = await p.screenshot({ path: DIR + 'anim-' + i + '.png' });
    const url = 'data:image/png;base64,' + buf.toString('base64');
    const r = await p.evaluate(async (url) => {
      const img = new Image(); img.src = url; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let dark = 0, red = 0, n = d.length / 4;
      for (let k = 0; k < d.length; k += 4) {
        const R = d[k], G = d[k + 1], B = d[k + 2];
        if (R + G + B < 60) dark++;
        else if (R > 150 && G < 80 && B < 80) red++;
      }
      const s = window.__rcStats || {};
      return { darkPct: +(dark * 100 / n).toFixed(2), redPct: +(red * 100 / n).toFixed(2), frame: +(s.frame || 0).toFixed(1), fps: +(s.fps || 0).toFixed(1), tSceneMs: +(s.tScene || 0).toFixed(1), tris: s.tris, anim: window.RC_ACTORS ? window.RC_ACTORS.stats() : null };
    }, url);
    out.push(r);
    await p.waitForTimeout(700);
  }
  await b.close();
  console.log(JSON.stringify({ samples: out, logs: logs.slice(0, 8) }, null, 1));
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
