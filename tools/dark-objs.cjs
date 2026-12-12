/* Cari kelas scene yang menghasilkan fill hitam / marun gelap (vertex solid, uv.x < -0.5). */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.env.URL || 'http://127.0.0.1:8973/';
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1024, height: 700 } });
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.__rcTris, { timeout: 120000 });
  const rows = await p.evaluate(() => {
    const out = [];
    for (const l of window.RC_SCENE_TEXT.split('\n')) {
      if (!l.trim()) continue;
      const e = new TextEncoder().encode(l);
      const w = window.__rc;
      const mem = new Uint8Array(w.exports.memory.buffer);
      // pakai helper yang sama dengan __rcBox: upload lewat __rcTris dulu agar buffer vertex terisi
      window.__rcTris(l);
      const n = w.exports.rc_vertex_len();
      const v = new Float32Array(w.exports.memory.buffer, w.exports.rc_verts(), n);
      let solid = 0, black = 0, maroon = 0, tex = 0;
      for (let i = 0; i < n; i += 7) {
        if (v[i + 5] < -0.5) {
          solid++;
          const r = v[i + 2], g = v[i + 3], bl = v[i + 4];
          if (r + g + bl < 0.12) black++;
          else if (r > 0.25 && r < 0.6 && g < 0.1 && bl < 0.1) maroon++;
        } else tex++;
      }
      out.push({ cls: l.split(';')[0], solid, black, maroon, tex });
    }
    return out;
  });
  await b.close();
  const by = new Map();
  for (const r of rows) {
    const e = by.get(r.cls) || { n: 0, solid: 0, black: 0, maroon: 0, tex: 0 };
    e.n++; e.solid += r.solid; e.black += r.black; e.maroon += r.maroon; e.tex += r.tex;
    by.set(r.cls, e);
  }
  const list = [...by].map(([cls, e]) => ({ cls, ...e, badPct: e.solid ? +((e.black + e.maroon) * 100 / e.solid).toFixed(1) : 0 }))
    .filter(e => e.black + e.maroon > 0).sort((a, b) => (b.black + b.maroon) - (a.black + a.maroon)).slice(0, 25);
  console.log(JSON.stringify(list, null, 1));
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
