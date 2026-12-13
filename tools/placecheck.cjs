/* Verifikasi mode penempatan furnitur (tab `own` panel shop asli) di rc-lite-wasm.
 *
 * Padanan alur asli `ItemChooserEvent:item_mousedown` → taruh di ruangan.
 * Yang dibuktikan:
 *   1. klik item bergudang di tab own menutup panel dan membuka mode penempatan
 *   2. hover di lantai memvalidasi posisi lewat sim.validPosition (hijau)
 *   3. klik di posisi valid menaruh item: inventory turun, items naik, tersimpan
 *   4. klik di posisi invalid ditolak (inventory tidak berubah)
 *   5. Escape membatalkan mode tanpa mengubah state
 *   6. klik item terpasang di tab own mengembalikannya ke gudang
 * Screenshot: docs/place.png
 *
 * Pemakaian: node tools/placecheck.cjs [--port 8801]
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'www');
const OUT = path.join(__dirname, '..', 'docs', 'place.png');
const PORT = (() => {
  const i = process.argv.indexOf('--port');
  return i > 0 ? +process.argv[i + 1] : 8801;
})();
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf',
};

function serve() {
  return new Promise((res) => {
    const s = http.createServer((req, rq) => {
      const url = decodeURIComponent(req.url.split('?')[0]);
      const f = path.join(ROOT, url === '/' ? 'index.html' : url);
      if (!f.startsWith(ROOT)) { rq.writeHead(403).end(); return; }
      fs.readFile(f, (err, buf) => {
        if (err) { rq.writeHead(404).end('no'); return; }
        rq.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
        rq.end(buf);
      });
    });
    s.listen(PORT, '127.0.0.1', () => res(s));
  });
}

(async () => {
  const server = await serve();
  const b = await chromium.launch({
    executablePath: EXE, headless: true,
    args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'],
  });
  const VW = 1280, VH = 900;
  const page = await b.newPage({ viewport: { width: VW, height: VH } });
  const bad = [];
  page.on('pageerror', (e) => bad.push('pageerror: ' + String(e).slice(0, 200)));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/favicon|Failed to load resource/i.test(t)) bad.push('console: ' + t.slice(0, 200));
  });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });

  await page.goto(`http://127.0.0.1:${PORT}/?notut=1`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.RC_SIM?.sim && window.RC_ACTORS?.tileAt && window.RC_SHOP,
    null, { timeout: 120000 });
  await page.waitForFunction(() => window.RC_VIEW !== undefined || window.RCView, null, { timeout: 30000 })
    .catch(() => {});

  const snap = () => page.evaluate(() => {
    const st = window.RC_SIM.sim.state;
    return { items: st.items.length, inventory: st.inventory.length, coins: st.coins };
  });

  // seed: satu item dipindah ke gudang (default newGame: inventory kosong)
  // pakai furnitur 2 sel (Stove01) supaya rotasi benar-benar mengubah footprint
  const seed = await page.evaluate(() => {
    const s = window.RC_SIM.sim;
    const it = s.state.items.find((i) => i.name === 'Stove01') || s.state.items[0];
    const ok = s.storeItem(it.id);
    window.RC_SIM.save();
    return { ok, id: it.id, name: it.name };
  });
  if (!seed.ok) bad.push('storeItem gagal saat seed');
  const s0 = await snap();

  async function openOwn() {
    return page.evaluate(async () => {
      window.RC_SHOP_INSTANCE = window.RC_SHOP_INSTANCE || await window.RC_SHOP.mount();
      window.RC_SHOP_INSTANCE.open('own');
      return window.RC_SHOP_INSTANCE.items();
    });
  }

  // cari slot yang menampung item gudang, lalu klik slot itu (klik nyata di kanvas)
  async function clickStoredSlot() {
    return page.evaluate(() => {
      const inst = window.RC_SHOP_INSTANCE;
      const rows = inst.items();
      const idx = rows.findIndex((r) => (r.stored || 0) > 0);
      if (idx < 0) return { idx: -1 };
      const rects = inst.slotRects();
      const i = idx % rects.length;
      const r = rects[i];
      return { idx, page: Math.floor(idx / rects.length), x: r.x + r.w / 2, y: r.y + r.h / 2 };
    });
  }

  const placeStats = () => page.evaluate(() => window.__placeStats);
  const shopStats = () => page.evaluate(() => window.__shopStats);

  // --- 1) buka panel tab own, klik item gudang -> mode penempatan
  await openOwn();
  await page.waitForTimeout(350);
  const st1 = await shopStats();
  if (!st1 || st1.tab !== 'own') bad.push('panel own tidak terbuka: ' + JSON.stringify(st1 && st1.tab));

  let slot = await clickStoredSlot();
  if (slot.idx < 0) throw new Error('tidak ada baris gudang di tab own');
  if (slot.page !== 0) bad.push(`item gudang di halaman ${slot.page + 1}, checker hanya klik halaman 1`);
  await page.mouse.click(slot.x, slot.y);
  await page.waitForTimeout(250);

  const afterOpen = await placeStats();
  const shopAfter = await shopStats();
  if (!afterOpen?.active) bad.push('mode penempatan tidak aktif setelah klik item gudang');
  if (shopAfter?.open) bad.push('panel shop tidak tertutup saat masuk mode penempatan');
  if (afterOpen?.id !== seed.id) bad.push(`id aktif ${afterOpen?.id} != ${seed.id}`);

  // --- rotasi: R memutar ghost dan rotasi ikut terpakai saat menaruh
  const rot0 = await placeStats();
  await page.keyboard.press('r');
  await page.waitForTimeout(80);
  const rot1 = await placeStats();
  if (!(rot1?.rotated >= 1)) bad.push('R tidak mencatat rotasi');
  if (rot1?.rot !== (rot0.rot + 1) % 4) bad.push(`rot ${rot0?.rot}->${rot1?.rot} (harus +1 mod 4)`);
  const ROT = rot1.rot;

  // --- 2) posisi valid: cari tile yang lolos validPosition, lalu hover
  const target = await page.evaluate(([id, rot]) => {
    const A = window.RC_ACTORS, sim = window.RC_SIM.sim;
    let best = null;
    for (let x = 0; x < 14 && !best; x++) {
      for (let y = 0; y < 14 && !best; y++) {
        if (sim.validPosition(x, y, id, sim.state.inventory[0].name, rot)) {
          const p = A.screenOf(x, y);
          if (p && p.x > 60 && p.x < innerWidth - 60 && p.y > 80 && p.y < innerHeight - 60) best = { x, y, px: p.x, py: p.y };
        }
      }
    }
    return best;
  }, [seed.id, ROT]);
  if (!target) throw new Error('tidak ada tile valid di viewport untuk uji');

  await page.mouse.move(target.px, target.py);
  await page.waitForTimeout(120);
  const hover = await placeStats();
  if (!hover?.valid) bad.push(`posisi ${target.x},${target.y} seharusnya valid: ${JSON.stringify(hover)}`);
  if (hover?.x !== target.x || hover?.y !== target.y) {
    bad.push(`tileAt tidak balik ke grid: ${hover?.x},${hover?.y} != ${target.x},${target.y}`);
  }
  // bukti visual: kanvas overlay #rc-place benar-benar menggambar area ghost
  const ghostInk = () => page.evaluate(() => {
    const cv = document.getElementById('rc-place');
    if (!cv) return -1;
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 10) n++;
    return n;
  });
  const inkOn = await ghostInk();
  if (!(inkOn > 500)) bad.push(`overlay penempatan kosong saat aktif: ink=${inkOn}`);
  await page.screenshot({ path: OUT });          // ghost area valid (hijau) + label

  // --- 4 dulu: klik di posisi invalid -> ditolak
  const far = await page.evaluate(() => {
    const A = window.RC_ACTORS;
    const p = A.screenOf(-30, -30);
    return p ? { px: Math.max(30, Math.min(innerWidth - 30, p.x)), py: Math.max(80, Math.min(innerHeight - 30, p.y)) } : null;
  });
  const sBeforeBad = await snap();
  if (far) {
    await page.mouse.move(far.px, far.py);
    await page.waitForTimeout(100);
    const inv = await placeStats();
    await page.mouse.click(far.px, far.py);
    await page.waitForTimeout(150);
    const afterBad = await snap();
    const stBad = await placeStats();
    if (inv?.valid) bad.push('tile jauh dianggap valid (screenOf/tileAt salah)');
    if (afterBad.items !== sBeforeBad.items || afterBad.inventory !== sBeforeBad.inventory) {
      bad.push('klik posisi invalid tetap mengubah state');
    }
    if (!(stBad?.rejects > 0)) bad.push('penolakan posisi invalid tidak tercatat di rejects');
    if (!stBad?.active) bad.push('mode penempatan tertutup setelah klik invalid');
  }

  // --- 3) klik di tile valid -> item benar-benar terpasang
  await page.mouse.move(target.px, target.py);
  await page.waitForTimeout(100);
  await page.mouse.click(target.px, target.py);
  await page.waitForTimeout(300);
  const sAfter = await snap();
  const done = await placeStats();
  if (!(done?.placed >= 1)) bad.push('placed tidak bertambah setelah klik valid');
  if (sAfter.inventory !== s0.inventory - 1) bad.push(`inventory ${s0.inventory}->${sAfter.inventory} (harus -1)`);
  if (sAfter.items !== s0.items + 1) bad.push(`items ${s0.items}->${sAfter.items} (harus +1)`);
  if (done?.active) bad.push('mode penempatan masih aktif setelah menaruh');
  const placedAt = await page.evaluate((id) => {
    const it = window.RC_SIM.sim.state.items.find((i) => i.id === id);
    return it ? { x: it.x, y: it.y, rotation: it.rotation } : null;
  }, seed.id);
  if (placedAt && placedAt.rotation !== ROT) {
    bad.push(`rotasi tersimpan ${placedAt.rotation} != ${ROT} (R saat menempatkan diabaikan)`);
  }
  if (!placedAt || placedAt.x !== target.x || placedAt.y !== target.y) {
    bad.push(`posisi tersimpan ${JSON.stringify(placedAt)} != ${target.x},${target.y}`);
  }
  const persisted = await page.evaluate(() => {
    const raw = localStorage.getItem('restaurant-city-remake.v1');
    if (!raw) return null;
    const j = JSON.parse(raw);
    return (j.items || []).some((i) => i.id !== undefined);
  });
  if (!persisted) bad.push('save tidak berisi items setelah penempatan');

  await page.screenshot({ path: OUT.replace('.png', '-done.png') });

  // --- 5) Escape membatalkan mode tanpa mengubah state
  const seed2 = await page.evaluate(() => {
    const s = window.RC_SIM.sim;
    const it = s.state.items.find((i) => i.name === window.RC_PLACE.state.name) || s.state.items[0];
    const ok = s.storeItem(it.id);
    window.RC_SIM.save();
    return { ok, id: it.id, name: it.name };
  });
  const sBeforeCancel = await snap();
  await openOwn();
  await page.waitForTimeout(300);
  slot = await clickStoredSlot();
  await page.mouse.click(slot.x, slot.y);
  await page.waitForTimeout(200);
  const act = await placeStats();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  const canceled = await placeStats();
  const sAfterCancel = await snap();
  if (!act?.active) bad.push('mode penempatan tidak aktif saat uji Escape');
  if (canceled?.active) bad.push('Escape tidak menutup mode penempatan');
  if (!(canceled?.canceled >= 1)) bad.push('canceled tidak tercatat');
  const inkOff = await page.evaluate(async () => {
    const cv = document.getElementById('rc-place');
    await new Promise((r) => requestAnimationFrame(r));
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 10) n++;
    return n;
  });
  if (inkOff !== 0) bad.push(`overlay tidak bersih setelah Esc: ink=${inkOff}`);
  if (sAfterCancel.items !== sBeforeCancel.items || sAfterCancel.inventory !== sBeforeCancel.inventory) {
    bad.push('Escape mengubah state padahal harus batal');
  }

  // --- 6) klik item terpasang di tab own -> kembali ke gudang
  const sBeforeStore = await snap();
  await openOwn();
  await page.waitForTimeout(300);
  const placedSlot = await page.evaluate(() => {
    const inst = window.RC_SHOP_INSTANCE;
    const rows = inst.items();
    const idx = rows.findIndex((r) => (r.placed || 0) > 0 && (r.stored || 0) === 0);
    const rects = inst.slotRects();
    if (idx < 0 || Math.floor(idx / rects.length) !== 0) return { idx: -1 };
    const r = rects[idx % rects.length];
    return { idx, x: r.x + r.w / 2, y: r.y + r.h / 2 };
  });
  if (placedSlot.idx >= 0) {
    await page.mouse.click(placedSlot.x, placedSlot.y);
    await page.waitForTimeout(250);
    const sAfterStore = await snap();
    if (sAfterStore.inventory !== sBeforeStore.inventory + 1) {
      bad.push(`simpan ke gudang: inventory ${sBeforeStore.inventory}->${sAfterStore.inventory} (harus +1)`);
    }
    if (sAfterStore.items !== sBeforeStore.items - 1) {
      bad.push(`simpan ke gudang: items ${sBeforeStore.items}->${sAfterStore.items} (harus -1)`);
    }
  } else {
    bad.push('tidak ada baris terpasang-only untuk uji simpan ke gudang');
  }

  await page.evaluate(() => window.RC_SHOP_INSTANCE.close());
  await b.close();
  server.close();

  const ok = bad.length === 0;
  console.log(JSON.stringify({
    pass: ok,
    seed: seed.name,
    tile: `${target.x},${target.y}`,
    items: `${s0.items}->${sAfter.items}`,
    inventory: `${s0.inventory}->${sAfter.inventory}`,
    placed: done?.placed, rejects: done?.rejects, canceled: canceled?.canceled,
    ghostInk: inkOn,
    placedAt, rot: ROT, screenshot: OUT,
    problems: bad,
  }, null, 2));
  if (!ok) process.exit(1);
  console.log('PLACE PASS');
})().catch((e) => { console.error('PLACE FAIL: ' + (e && e.stack || e)); process.exit(1); });
