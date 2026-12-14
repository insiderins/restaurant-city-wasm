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
  /* Pengunjung baru selalu kena tutorial modal, dan selama tutorial hotspot HUD
   * memang dimatikan (lihat tutorial.js rc-tut-on). Checker ini menguji HUD,
   * bukan tutorial, jadi onboarding ditandai selesai lebih dulu. */
  await page.addInitScript(() => {
    try {
      localStorage.setItem('rc.firsttime.v1', JSON.stringify({
        done: ['Tutorial1', 'Tutorial2', 'Tutorial3', 'Tutorial4', 'Tutorial5'],
        bits: {}, onboardingDone: true, avatar: 0,
      }));
    } catch (e) { /* abaikan */ }
  });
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
  const tutOn = await page.evaluate(() => document.body.classList.contains('rc-tut-on'));
  ok(!tutOn, 'tutorial tidak aktif (hotspot HUD bisa diklik)', String(tutOn));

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
  ok(chrome.hud.startsWith('none'), 'chrome CSS lama (rc-hud) mati', chrome.hud);
  ok(chrome.dock.startsWith('none') && chrome.toolbar.startsWith('none'),
    'dock & toolbar lama mati total', `dock=${chrome.dock} toolbar=${chrome.toolbar}`);
  /* escape hatch: ?chrome=dev harus menghidupkan lagi chrome lama */
  const devBack = await page.evaluate(() => {
    document.body.classList.add('rc-chrome-dev');
    const cs = getComputedStyle(document.getElementById('rc-toolbar'));
    const out = { display: cs.display };
    document.body.classList.remove('rc-chrome-dev');
    return out;
  });
  ok(devBack.display !== 'none', 'mode ?chrome=dev menghidupkan chrome lama', devBack.display);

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

  /* ---- chrome lama tidak boleh menimpa HUD (keluhan "ketumpuk2") -------- */
  const clash = await page.evaluate(() => {
    const img = document.querySelector('.rc-oh-layer:not(.rc-oh-hover)');
    if (!img) return { err: 'tanpa sprite' };
    const h = img.getBoundingClientRect();
    const area = (r) => Math.max(0, Math.min(h.right, r.right) - Math.max(h.left, r.left)) *
      Math.max(0, Math.min(h.bottom, r.bottom) - Math.max(h.top, r.top));
    const hit = [];
    for (const id of ['rc-dock', 'rc-toolbar', 'rc-side', 'rc-sys', 'rc-zoom', 'rc-hud', 'rc-wallet']) {
      const e = document.getElementById(id);
      if (!e) continue;
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const a = area(e.getBoundingClientRect());
      if (a > 0) hit.push(id + '=' + Math.round(a));
    }
    return { hit };
  });
  ok(!clash.err && clash.hit.length === 0, 'nol chrome lama menimpa HUD',
    clash.err || clash.hit.join(','));

  /* ---- semua hotspot harus benar-benar bisa diklik ---------------------- */
  const clickable = await page.evaluate(() => {
    const bad = [];
    for (const h of window.RC_ORIG_HUD.hotspots()) {
      const el = document.querySelector('.rc-oh-hot[data-act="' + h.name + '"]');
      if (!el) { bad.push(h.name + ':hilang'); continue; }
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!top || top.dataset.act !== h.name) bad.push(h.name + ':' + (top ? (top.id || top.className) : 'null'));
    }
    return bad;
  });
  ok(clickable.length === 0, 'semua hotspot menerima klik', clickable.slice(0, 4).join(','));

  /* ---- panel alat tambahan (pengganti toolbar lama) --------------------- */
  const tools = await page.evaluate(() => {
    const t = window.RC_HUD_TOOLS;
    if (!t) return { err: 'RC_HUD_TOOLS hilang' };
    const n = t.items().length;
    t.open();
    const panel = document.getElementById('rc-tools');
    const visible = panel && !panel.hidden && panel.getBoundingClientRect().height > 100;
    t.close();
    return { n, visible, closed: panel.hidden };
  });
  ok(!tools.err && tools.n >= 15 && tools.visible && tools.closed,
    'panel alat tambahan', JSON.stringify(tools));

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
    /* Panel toko dibuat lazy oleh RC_SHOP.mount() (fetch assets/shop-layout.json
     * + sprite), jadi di live bisa >500 ms. Tunggu elemennya, bukan menebak jeda. */
    await page.waitForSelector('#rc-shop-canvas', { timeout: 20000, state: 'attached' }).catch(() => {});
    const shop = await page.evaluate(() => {
      const c = document.getElementById('rc-shop-canvas');
      return c ? getComputedStyle(c).display : 'missing';
    });
    ok(shop !== 'none' && shop !== 'missing', 'klik buttonMarket membuka toko', shop);
    await page.evaluate(() => { const m = window.RC_SHOP; if (m && m.toggle) m.toggle(); });
  }

  /* ---- setiap hotspot WAJIB berefek (tombol mati = bug playability) ---- */
  const sig = () => page.evaluate(() => {
    const vis = [...document.querySelectorAll('body > div, body > canvas')]
      .filter((e) => e.id !== 'rc-orig-hud' && getComputedStyle(e).display !== 'none')
      .map((e) => e.id || String(e.className)).sort().join('|');
    const g = window.RC_GARDEN, a = window.RC_AUDIO;
    return [vis, g ? g.mode : '', a ? String(a.enabled) : '',
      window.RCView ? window.RCView.view.s : ''].join('#');
  });
  const closeAll = () => page.evaluate(() => {
    ['RC_MENU', 'RC_FURN', 'RC_STAFF_PANEL', 'RC_INBOX', 'RC_WARDROBE', 'RC_INFO', 'RC_PHOTO', 'RC_GIFT']
      .forEach((n) => { const m = window[n]; if (m && typeof m.close === 'function') { try { m.close(); } catch (e) { /* */ } } });
    const inst = window.RC_SHOP && window.RC_SHOP.instance;
    if (inst && typeof inst.close === 'function') { try { inst.close(); } catch (e) { /* */ } }
  });
  const hotList = await page.evaluate(() => window.RC_ORIG_HUD.hotspots().map((h) => h.name));
  const dead = [];
  for (const name of hotList) {
    await closeAll();
    await page.waitForTimeout(180);
    const pt = await page.evaluate((n) => {
      const h = window.RC_ORIG_HUD.hotspots().find((x) => x.name === n);
      const box = document.querySelector('.rc-oh-stage').getBoundingClientRect();
      const k = box.width / 760;
      return { x: box.left + (h.rect[0] + h.rect[2] / 2) * k, y: box.top + (h.rect[1] + h.rect[3] / 2) * k };
    }, name);
    const before = await sig();
    await page.mouse.click(pt.x, pt.y);
    await page.waitForTimeout(450);
    const after = await sig();
    if (before === after) dead.push(name);
  }
  await closeAll();
  ok(dead.length === 0, 'tiap hotspot punya efek nyata', dead.length ? dead.join(',') : hotList.length + '/' + hotList.length);

  ok(errors.length === 0, 'nol pageerror', errors.slice(0, 2).join(' | '));

  await page.screenshot({ path: '/tmp/hudcheck.png' });
  await browser.close();
  if (fail.length) {
    console.log('\nGAGAL ' + fail.length + ' kriteria');
    process.exit(1);
  }
  console.log('\nOK — chrome HUD memakai sprite RoomUi asli (' + st.hotspots + ' hotspot)');
})();
