/* Analisis isi PNG UI: urutan warna sepanjang garis tengah horizontal + bbox alpha.
   Pakai: node tools/pnginspect.cjs RoomUiLevelBar CashAndAddCash ... */
const fs = require('fs'), path = require('path');
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const DIR = path.join(__dirname, '..', 'www', 'assets', 'ui');
(async () => {
  const names = process.argv.slice(2);
  const b = await chromium.launch({ executablePath: EXE, headless: true });
  const p = await b.newPage();
  await p.setContent('<html><body></body></html>');
  for (const n of names) {
    const f = path.join(DIR, n + '.png');
    if (!fs.existsSync(f)) { console.log(n.padEnd(24), 'TIDAK ADA'); continue; }
    const b64 = fs.readFileSync(f).toString('base64');
    const r = await p.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const w = img.width, h = img.height;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, w, h).data;
      const name = (r, g, bl, a) => {
        if (a < 30) return '.';
        const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl);
        if (mx < 60) return 'K';             // hitam/gelap
        if (mn > 215) return 'W';            // putih
        if (mx - mn < 28) return mx > 150 ? 'g' : 'd';   // abu terang / abu gelap
        if (r > g && g > bl && r > 170 && g > 110) return r - bl > 110 && g > 150 ? 'Y' : 'O';  // kuning / oranye
        if (r > 130 && g < 110) return 'R';
        if (bl > r && bl > g) return 'B';
        if (g > r && g > bl) return 'G';
        if (r > 100 && g > 70 && bl < 90) return 'N';   // cokelat
        return '?';
      };
      const runs = (cells) => {
        const out = []; let cur = null, n = 0;
        for (const k of cells) { if (k === cur) n++; else { if (cur !== null) out.push(cur + n); cur = k; n = 1; } }
        out.push(cur + n); return out.join(' ');
      };
      const row = (y) => { const a = []; for (let i = 0; i < w; i++) { const o = (y * w + i) * 4; a.push(name(d[o], d[o + 1], d[o + 2], d[o + 3])); } return runs(a); };
      const col = (xx) => { const a = []; for (let i = 0; i < h; i++) { const o = (i * w + xx) * 4; a.push(name(d[o], d[o + 1], d[o + 2], d[o + 3])); } return runs(a); };
      return { w, h, mid: row(Math.floor(h / 2)), top: row(Math.floor(h * 0.25)), midcol: col(Math.floor(w / 2)) };
    }, b64);
    console.log(`${n} ${r.w}x${r.h}\n  tengah-y : ${r.mid}\n  y25%     : ${r.top}\n  tengah-x : ${r.midcol}`);
  }
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
