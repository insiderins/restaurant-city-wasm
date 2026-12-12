/* Histogram warna dominan pada sebuah region PNG (kuantisasi 32 level per kanal). */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const FILE = process.env.FILE || '/Users/promac/Projects/rc-lite-wasm/shots/anim-0.png';
const REG = (process.env.REGION || '384,252,640,379').split(',').map(Number); // x,y,w,h
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true });
  const p = await b.newPage();
  const url = 'data:image/png;base64,' + fs.readFileSync(FILE).toString('base64');
  const r = await p.evaluate(async ([url, reg]) => {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(reg[0], reg[1], reg[2], reg[3]).data;
    const m = new Map(); const n = d.length / 4;
    for (let k = 0; k < d.length; k += 4) {
      const key = [d[k] >> 5 << 5, d[k + 1] >> 5 << 5, d[k + 2] >> 5 << 5].join(',');
      m.set(key, (m.get(key) || 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => ({ rgb: k, pct: +(v * 100 / n).toFixed(1) }));
  }, [url, REG]);
  await b.close();
  console.log(JSON.stringify({ file: FILE, region: REG, top: r }, null, 1));
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
