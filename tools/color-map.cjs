/* Peta lokasi piksel gelap/merah dari sebuah PNG: grid 10x8, hanya sel dengan >1.5% dilaporkan. */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const FILE = process.env.FILE || '/Users/promac/Projects/rc-lite-wasm/shots/anim-0.png';
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true });
  const p = await b.newPage();
  const url = 'data:image/png;base64,' + fs.readFileSync(FILE).toString('base64');
  const r = await p.evaluate(async (url) => {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const GX = 10, GY = 8, cw = c.width / GX, ch = c.height / GY, cells = [];
    for (let gy = 0; gy < GY; gy++) for (let gx = 0; gx < GX; gx++) {
      const d = g.getImageData(Math.floor(gx * cw), Math.floor(gy * ch), Math.floor(cw), Math.floor(ch)).data;
      let dark = 0, red = 0, n = d.length / 4;
      for (let k = 0; k < d.length; k += 4) {
        const R = d[k], G = d[k + 1], B = d[k + 2];
        if (R + G + B < 60) dark++; else if (R > 150 && G < 80 && B < 80) red++;
      }
      const dp = dark * 100 / n, rp = red * 100 / n;
      if (dp > 1.5 || rp > 1.5) cells.push({ cell: gx + ',' + gy, px: [Math.floor(gx * cw), Math.floor(gy * ch)], dark: +dp.toFixed(1), red: +rp.toFixed(1) });
    }
    return { w: c.width, h: c.height, cells };
  }, url);
  await b.close();
  console.log(JSON.stringify(r, null, 1));
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
