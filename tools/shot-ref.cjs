/* Screenshot pembanding referensi: simpan ke shots/ref-match.png (tidak menimpa docs/shot.png). */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.env.URL || 'http://127.0.0.1:8973/';
const OUT = process.env.OUT || '/Users/promac/Projects/rc-lite-wasm/shots/ref-match.png';
const IDS = ['rc-staff', 'rc-sys', 'rc-side', 'rc-toolbar', 'rc-zoom', 'rc-dock', 'rc-unlocks', 'rc-hud', 'rc-wallet', 'rc-status', 'rc-pop-pill'];
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 1010 } });
  const logs = [];
  p.on('console', m => { const t = m.text(); if (!/favicon/.test(t) && !/404 \(File not found\)/.test(t)) logs.push(m.type() + ': ' + t.slice(0, 200)); });
  p.on('pageerror', e => logs.push('pageerror: ' + String(e).slice(0, 200)));
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(6000);
  const staff = await p.evaluate(() => {
    const cards = [...document.querySelectorAll('#rc-staff .rc-staff-card')];
    const px = cards.length ? (() => { const c = cards[0].querySelector('.rc-staff-body canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; })() : 0;
    return { cards: cards.length, names: cards.map(c => c.querySelector('.rc-staff-name')?.textContent), clock: cards[0]?.querySelector('.rc-staff-clock b')?.textContent, bodyPx: px, dataCount: document.getElementById('rc-staff')?.dataset.count, staffLen: window.RC_SIM?.snapshot?.().staff.length };
  });
  const boxes = await p.evaluate(ids => Object.fromEntries(ids.map(id => {
    const el = document.getElementById(id);
    if (!el) return [id, null];
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return [id, { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), display: cs.display }];
  })), IDS);
  await p.screenshot({ path: OUT });
  await b.close();
  console.log(JSON.stringify({ out: OUT, staff, boxes, logs: logs.slice(0, 8) }, null, 1));
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
