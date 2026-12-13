/* Verifikasi harga jual furnitur (tombol asli `SellItem`, cid 130) di rc-lite-wasm.
 *
 * Padanan alur asli: ItemChooserScene tombol mc_sell -> ItemChooserEvent:item_sell
 * -> getSellPrice(t) = t.cash>0 ? cash*330 : floor(cost/3), + 2 GP per item.
 *
 * Yang dibuktikan:
 *   1. rumus harga jual = floor(cost/3) dari modul skenario (bukan angka acak)
 *   2. tombol SellItem asli tergambar (tinta > 0) dan bisa diklik
 *   3. mode jual: klik slot = jual 1 item -> coins naik sebesar harga, item hilang
 *   4. hadiah +2 GP (gpRaw +20 karena GP_SCALE=10)
 *   5. jual item terpasang juga jalan (items turun, bukan hanya gudang)
 *   6. `?scenario=off` mematikan tombol jual: coins & item tidak berubah, klik
 *      slot kembali ke perilaku normal (taruh/simpan) -> jalur balikin aman
 * Screenshot: docs/sell.png
 *
 * Pemakaian: node tools/sellcheck.cjs [--port 8805]
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'www');
const OUT = path.join(__dirname, '..', 'docs', 'sell.png');
const PORT = (() => {
  const i = process.argv.indexOf('--port');
  return i > 0 ? +process.argv[i + 1] : 8805;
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

async function boot(b, query) {
  const page = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const bad = [];
  page.on('pageerror', (e) => bad.push('pageerror: ' + String(e).slice(0, 200)));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/favicon|Failed to load resource/i.test(t)) bad.push('console: ' + t.slice(0, 200));
  });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto(`http://127.0.0.1:${PORT}/?${query}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.RC_SIM?.sim && window.RC_SHOP?.mount, null, { timeout: 120000 });
  return { page, bad };
}

async function openOwn(page) {
  return page.evaluate(async () => {
    window.RC_SHOP_INSTANCE = window.RC_SHOP_INSTANCE || await window.RC_SHOP.mount();
    window.RC_SHOP_INSTANCE.open('own');
    return window.RC_SHOP_INSTANCE.items();
  });
}

const stats = (page) => page.evaluate(() => window.__shopStats);
const state = (page) => page.evaluate(() => {
  const st = window.RC_SIM.sim.state;
  return { coins: st.coins, items: st.items.length, inventory: st.inventory.length, gpRaw: st.gpRaw };
});

// klik nyata di kanvas pada pusat sebuah rect
async function clickRect(page, r) {
  if (!r) throw new Error('rect null');
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
}

// tanda tangan tombol jual: tinta kanvas + jumlah RGB. State up/over/down asli
// hanya beda warna (alpha sama), jadi tinta saja tidak bisa membedakan state.
async function sellSign(page) {
  return page.evaluate(() => {
    const inst = window.RC_SHOP_INSTANCE, r = inst.sellRect();
    if (!r) return { ink: 0, rgb: 0 };
    const cv = document.getElementById('rc-shop-canvas');
    const dpr = cv.width / innerWidth;
    const d = cv.getContext('2d').getImageData(
      Math.round(r.x * dpr), Math.round(r.y * dpr),
      Math.round(r.w * dpr), Math.round(r.h * dpr)).data;
    let ink = 0, rgb = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 8) ink++;
      rgb += d[i] + d[i + 1] + d[i + 2];
    }
    return { ink, rgb };
  });
}

// slot pertama yang punya item di gudang / terpasang
async function slotOf(page, where) {
  return page.evaluate((w) => {
    const inst = window.RC_SHOP_INSTANCE;
    const rows = inst.items();
    const idx = rows.findIndex((r) => (w === 'stored' ? r.stored : r.placed) > 0);
    if (idx < 0) return { idx: -1 };
    const rects = inst.slotRects();
    const sr = rects[idx % rects.length];
    return {
      idx, page: Math.floor(idx / rects.length), name: rows[idx].name,
      x: sr.x + sr.w / 2, y: sr.y + sr.h / 2,
      price: window.RC_SCENARIO_SELL.sellPrice(rows[idx].name),
      cost: window.RC_SCENARIO_SELL.cost(rows[idx].name),
    };
  }, where);
}

(async () => {
  const server = await serve();
  const b = await chromium.launch({
    executablePath: EXE, headless: true,
    args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader'],
  });

  // ---------- halaman A: skenario hidup ----------
  const { page, bad } = await boot(b, 'notut=1');

  const formula = await page.evaluate(() => {
    const S = window.RC_SCENARIO_SELL;
    return ['Chair01', 'Chair07', 'WhiteTable1x1', 'Stove01', 'Barrel', 'Award01'].map((n) => ({
      n, cost: S.cost(n), price: S.sellPrice(n), ok: S.sellPrice(n) === Math.max(1, Math.floor(S.cost(n) / 3)),
    }));
  });
  for (const f of formula) if (!f.ok) bad.push(`rumus salah untuk ${f.n}: ${f.price} != floor(${f.cost}/3)`);
  const enabled = await page.evaluate(() => !!window.RC_SCENARIO_SELL?.enabled);
  if (!enabled) bad.push('skenario harga jual tidak aktif secara default');

  // seed: satu furnitur ke gudang supaya jual dari gudang bisa diuji
  await page.evaluate(() => {
    const sim = window.RC_SIM.sim;
    const it = sim.state.items.find((i) => typeof i.name === 'string');
    if (it) sim.storeItem(it.id);
  });

  await openOwn(page);
  await page.waitForTimeout(300);
  const sellRect = await page.evaluate(() => window.RC_SHOP_INSTANCE.sellRect());
  if (!sellRect) bad.push('tombol SellItem asli tidak ditemukan di layout');
  const sigOff = await sellSign(page);
  if (sigOff.ink <= 0) bad.push('tombol jual tidak tergambar (tinta 0)');

  // klik tombol jual -> mode jual aktif
  await clickRect(page, sellRect);
  await page.waitForTimeout(250);
  let st = await stats(page);
  if (!st?.sellMode) bad.push('mode jual tidak aktif setelah klik tombol SellItem');
  const sigOn = await sellSign(page);
  if (sigOn.rgb === sigOff.rgb) {
    bad.push(`state tombol jual tidak berubah (rgb ${sigOff.rgb} -> ${sigOn.rgb})`);
  }

  // jual item gudang
  const stored = await slotOf(page, 'stored');
  if (stored.idx < 0) throw new Error('tidak ada item gudang untuk dijual');
  const before = await state(page);
  await page.mouse.click(stored.x, stored.y);
  await page.waitForTimeout(300);
  const afterStored = await state(page);
  st = await stats(page);
  if (afterStored.coins !== before.coins + stored.price) {
    bad.push(`coins ${before.coins} + ${stored.price} != ${afterStored.coins}`);
  }
  if (afterStored.inventory !== before.inventory - 1) {
    bad.push(`inventory ${before.inventory} -> ${afterStored.inventory} (harus -1)`);
  }
  if (afterStored.gpRaw - before.gpRaw !== 20) {
    bad.push(`GP ${before.gpRaw} -> ${afterStored.gpRaw} (harus +20 = +2 GP)`);
  }
  if (st?.sold !== 1) bad.push(`jumlah terjual ${st?.sold} (harus 1)`);
  if (st?.lastSell?.name !== stored.name || st?.lastSell?.price !== stored.price) {
    bad.push(`lastSell ${JSON.stringify(st?.lastSell)} != ${stored.name}/${stored.price}`);
  }

  // jual item terpasang (bukan hanya gudang)
  await page.screenshot({ path: OUT, fullPage: false }).catch(() => {});
  const placed = await slotOf(page, 'placed');
  const before2 = await state(page);
  if (placed.idx >= 0) {
    await page.mouse.click(placed.x, placed.y);
    await page.waitForTimeout(300);
    const afterPlaced = await state(page);
    if (afterPlaced.coins !== before2.coins + placed.price) {
      bad.push(`jual terpasang: coins ${before2.coins} + ${placed.price} != ${afterPlaced.coins}`);
    }
    if (afterPlaced.items !== before2.items - 1) {
      bad.push(`jual terpasang: items ${before2.items} -> ${afterPlaced.items} (harus -1)`);
    }
  } else bad.push('tidak ada item terpasang untuk diuji');

  const soldTotal = (await stats(page))?.sold;
  const sellModeAfter = (await stats(page))?.sellMode;
  if (!sellModeAfter) bad.push('mode jual mati sendiri setelah transaksi');

  // ---------- halaman B: skenario dimatikan (jalur balikin) ----------
  const { page: pageOff, bad: badOff } = await boot(b, 'notut=1&scenario=off');
  const offEnabled = await pageOff.evaluate(() => !!window.RC_SCENARIO_SELL?.enabled);
  if (offEnabled) bad.push('?scenario=off tidak mematikan modul harga');

  await openOwn(pageOff);
  await pageOff.waitForTimeout(300);
  const rOff = await pageOff.evaluate(() => window.RC_SHOP_INSTANCE.sellRect());
  const offBefore = await state(pageOff);
  await clickRect(pageOff, rOff);
  await pageOff.waitForTimeout(200);
  const offSt = await stats(pageOff);
  if (offSt?.sellMode) bad.push('mode jual tetap bisa aktif saat skenario dimatikan');
  const storedOff = await slotOf(pageOff, 'stored');
  if (storedOff.idx >= 0) {
    await pageOff.mouse.click(storedOff.x, storedOff.y);
    await pageOff.waitForTimeout(300);
  }
  const offAfter = await state(pageOff);
  if (offAfter.coins !== offBefore.coins) bad.push(`skenario off tapi coins berubah: ${offBefore.coins} -> ${offAfter.coins}`);
  if (offAfter.items + offAfter.inventory !== offBefore.items + offBefore.inventory) {
    bad.push('skenario off tapi jumlah furnitur berubah (seharusnya hanya taruh/simpan)');
  }
  if (!(offSt?.refused >= 1)) bad.push(`klik tombol jual saat off tidak tercatat ditolak (refused ${offSt?.refused})`);

  for (const m of badOff) bad.push('off: ' + m);

  const ok = bad.length === 0;
  console.log(JSON.stringify({
    ok,
    scenario: { enabled, formula, gpPerItem: 2 },
    sellButton: { sigOff, sigOn, states: (await stats(page))?.sellStates },
    storedSale: {
      name: stored.name, cost: stored.cost, price: stored.price,
      coins: `${before.coins}->${afterStored.coins}`,
      inventory: `${before.inventory}->${afterStored.inventory}`,
      gpRaw: `${before.gpRaw}->${afterStored.gpRaw}`,
    },
    placedSale: placed.idx >= 0 ? {
      name: placed.name, price: placed.price,
      items: `${before2.items}->${(await state(page)).items}`,
      coins: `${before2.coins}->${(await state(page)).coins}`,
    } : null,
    soldTotal, sellModeAfter,
    scenarioOff: { enabled: offEnabled, refused: offSt?.refused, coins: offAfter.coins, mode: offSt?.sellMode },
    screenshot: OUT,
    problems: bad,
  }, null, 2));
  await b.close();
  server.close();
  if (!ok) process.exit(1);
  console.log('SELL PASS');
})().catch((e) => { console.error('SELL FAIL: ' + (e && e.stack || e)); process.exit(1); });
