#!/usr/bin/env node
/**
 * hudcheck — membuktikan chrome HUD memakai sprite ASLI (RoomUi characters.2511),
 * bukan CSS/emoji karangan, dan hotspot-nya benar-benar mendarat di tombol.
 *
 * Yang diperiksa:
 *   1. modul RC_ORIG_HUD aktif, body punya kelas rc-orig-chrome
 *   2. sprite komposit punya geometri wajar (611x515) + piksel solid cukup
 *   3. minimal 12 hotspot, tiap hotspot menutupi piksel nyata sprite (>=30%)
 *   4. klik hotspot buttonMarket membuka panel toko (bukan tombol mati)
 *   5. nol pageerror
 *
 * Pakai: node tools/hudcheck.cjs [url]
 * Exit code 1 kalau ada kriteria gagal.
 */
'use strict';
const { chromium } = require('/usr/local/lib/node_modules/playwright');

const CHROME = process.env.RC_CHROME ||
  '/Users/promac/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.argv[2] || 'http://127.0.0.1:8973/';

(async () => {
  const browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const fail = [];
  const ok = (cond, label, detail) => {
    if (!cond) fail.push(label + (detail ? ' — ' + detail : ''));
    console.log((cond ? 'PASS ' : 'FAIL ') + label + (detail ? '  ' + detail : ''));
  };

  await page.goto(URL, { waitUntil: 'load' });
  const ready = await page
    .waitForFunction(() => window.RC_ORIG_HUD && window.RC_ORIG_HUD.stats().hotspots > 0, { timeout: 45000 })
    .then(() => true, () => false);
  ok(ready, 'RC_ORIG_HUD siap');

  const st = await page.evaluate(() => (window.RC_ORIG_HUD ? window.RC_ORIG_HUD.stats() : null));
  ok(!!st, 'stats tersedia');
  if (!st) { await browser.close(); process.exit(1); }

  const comp = st.composite || {};
  ok(comp.w >= 560 && comp.w <= 700 && comp.h >= 460 && comp.h <= 580,
    'sprite komposit RoomUi', `w=${comp.w} h=${comp.h}`);
  ok(comp.solid > 30000, 'piksel solid komposit', String(comp.solid));
  ok(st.hotspots >= 12, 'jumlah hotspot', String(st.hotspots));
  ok((st.texts || []).length >= 3, 'teks dinamis', JSON.stringify(st.texts));

  const chrome = await page.evaluate(() => {
    const cs = (id) => {
      const e = document.getElementById(id);
      if (!e) return 'missing';
      const c = getComputedStyle(e);
      return c.display + '/' + c.opacity;
    };
    return {
      body: document.body.className,
      hud: cs('rc-hud'),
      dock: cs('rc-dock'),
      toolbar: cs('rc-toolbar'),
    };
  });
  ok(/rc-orig-chrome/.test(chrome.body), 'body rc-orig-chrome', chrome.body);
  ok(chrome.hud.startsWith('none'), 'chrome CSS lama (rc-hud) disembunyikan', chrome.hud);
  ok(chrome.toolbar.startsWith('flex') || chrome.toolbar.startsWith('block'),
    'toolbar debug tetap hidup', chrome.toolbar);

  /* setiap hotspot harus menutupi piksel nyata pada sprite */
  const cover = await page.evaluate(() => {
    const img = document.querySelector('.rc-oh-layer:not(.rc-oh-hover)');
    if (!img) return null;
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const g = cv.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    const st = window.RC_ORIG_HUD.stats();
    return window.RC_ORIG_HUD.hotspots().map((h) => {
      const x0 = Math.round(h.rect[0] - st.composite.x0);
      const y0 = Math.round(h.rect[1] - st.composite.y0);
      let solid = 0;
      for (let y = y0; y < Math.min(y0 + h.rect[3], cv.height); y++) {
        for (let x = x0; x < Math.min(x0 + h.rect[2], cv.width); x++) {
          if (x < 0 || y < 0) continue;
          if (d[(y * cv.width + x) * 4 + 3] > 16) solid++;
        }
      }
      return { name: h.name, pct: solid / Math.max(1, h.rect[2] * h.rect[3]) };
    });
  });
  ok(!!cover && cover.length === st.hotspots, 'hotspot terbaca dari sprite');
  const bad = (cover || []).filter((c) => c.pct < 0.3);
  ok(bad.length === 0, 'semua hotspot mendarat di piksel nyata',
    bad.length ? 'meleset: ' + bad.map((b) => `${b.name}=${Math.round(b.pct * 100)}%`).join(',') : '');

  /* tutup tutorial supaya klik tidak tertelan overlay */
  await page.evaluate(() => {
    for (const k of ['RC_TUTORIAL', 'RC_TUT', 'RC_ONBOARD']) {
      const m = window[k];
      if (!m) continue;
      for (const f of ['skip', 'close', 'finish', 'done']) {
        if (typeof m[f] === 'function') { try { m[f](); return; } catch (e) { /* lanjut */ } }
      }
    }
    const t = document.getElementById('rc-tut');
    if (t) t.remove();
    document.body.classList.remove('rc-tut-on');
  });
  await page.waitForTimeout(300);

  const market = (st && await page.evaluate(() => {
    const st2 = window.RC_ORIG_HUD.stats();
    const hs = window.RC_ORIG_HUD.hotspots().find((h) => h.name === 'buttonMarket');
    if (!hs) return null;
    const box = document.querySelector('.rc-oh-stage').getBoundingClientRect();
    const k = box.width / 760;
    return { x: box.left + (hs.rect[0] + hs.rect[2] / 2) * k, y: box.top + (hs.rect[1] + hs.rect[3] / 2) * k };
  }));
  ok(!!market, 'hotspot buttonMarket ada');
  if (market) {
    await page.mouse.click(market.x, market.y);
    await page.waitForTimeout(500);
    const shop = await page.evaluate(() => {
      const c = document.getElementById('rc-shop-canvas');
      return c ? getComputedStyle(c).display : 'missing';
    });
    ok(shop !== 'none' && shop !== 'missing', 'klik buttonMarket membuka toko', shop);
    await page.evaluate(() => { const m = window.RC_SHOP; if (m && m.toggle) m.toggle(); });
  }

  ok(errors.length === 0, 'nol pageerror', errors.slice(0, 2).join(' | '));

  await page.screenshot({ path: '/tmp/hudcheck.png' });
  await browser.close();
  if (fail.length) {
    console.log('\nGAGAL ' + fail.length + ' kriteria');
    process.exit(1);
  }
  console.log('\nOK — chrome HUD memakai sprite RoomUi asli (' + st.hotspots + ' hotspot)');
})();
