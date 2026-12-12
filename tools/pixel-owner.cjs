/* Cari objek scene di bawah piksel hitam/marun: screenshot -> sampel piksel -> koordinat world -> baris scene yang bbox-nya memuat titik. */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.env.URL || 'http://127.0.0.1:8973/';
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 1010 } });
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.__rcTris && window.RCView, { timeout: 120000 });
  await p.waitForTimeout(4000);
  const shot = await p.screenshot();
  const res = await p.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const X0 = 384, Y0 = 252, W = 640, H = 379;
    const d = g.getImageData(X0, Y0, W, H).data;
    const blacks = [], maroons = [];
    for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) {
      const k = (y * W + x) * 4, R = d[k], G = d[k + 1], B = d[k + 2];
      if (R + G + B < 60) blacks.push([X0 + x, Y0 + y]);
      else if (R > 70 && R < 130 && G < 40 && B < 40) maroons.push([X0 + x, Y0 + y]);
    }
    const pick = (arr, n) => arr.length ? Array.from({ length: Math.min(n, arr.length) }, (_, i) => arr[Math.floor(i * arr.length / Math.min(n, arr.length))]) : [];
    const samples = [...pick(blacks, 6).map(s => ['black', s]), ...pick(maroons, 6).map(s => ['maroon', s])];
    // bbox + info warna tiap baris scene
    const lines = [];
    for (const l of window.RC_SCENE_TEXT.split('\n')) {
      if (!l.trim()) continue;
      window.__rcTris(l);
      const w = window.__rc, n = w.exports.rc_vertex_len();
      const v = new Float32Array(w.exports.memory.buffer, w.exports.rc_verts(), n);
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, solid = 0, tex = 0, col = null;
      for (let i = 0; i < n; i += 7) {
        if (v[i] < x0) x0 = v[i]; if (v[i] > x1) x1 = v[i];
        if (v[i + 1] < y0) y0 = v[i + 1]; if (v[i + 1] > y1) y1 = v[i + 1];
        if (v[i + 5] < -0.5) { solid++; if (!col) col = [v[i + 2], v[i + 3], v[i + 4]].map(q => Math.round(q * 255)); } else tex++;
      }
      if (n) lines.push({ cls: l.split(';')[0], x0, y0, x1, y1, solid, tex, col });
    }
    const out = samples.map(([kind, [sx, sy]]) => {
      const wp = window.RCView.toWorld(sx, sy);
      const hits = lines.filter(o => wp.x >= o.x0 && wp.x <= o.x1 && wp.y >= o.y0 && wp.y <= o.y1);
      return { kind, px: [sx, sy], world: [Math.round(wp.x), Math.round(wp.y)], hits: hits.slice(-4).map(o => ({ cls: o.cls, solid: o.solid, tex: o.tex, col: o.col })) };
    });
    return { nBlack: blacks.length, nMaroon: maroons.length, nLines: lines.length, out };
  }, shot.toString('base64'));
  await b.close();
  console.log(JSON.stringify(res, null, 1));
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
