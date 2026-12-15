#!/usr/bin/env node
/**
 * hudcheck — membuktikan chrome HUD (canvas, sprite SWF asli) benar-benar hidup:
 * kanvas HUD tampil, daftar tombol ada, dan SETIAP tombol melakukan sesuatu
 * (tombol mati = bug playability, bukan sekadar kosmetik).
 *
 * Sejak HUD digambar ke <canvas id="rc-orig-hud-cv">, hotspot tidak lagi berupa
 * elemen DOM; daftarnya diambil dari RC_ORIG_HUD.hits() lalu diklik lewat koordinat.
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
   * dimatikan (lihat tutorial.js rc-tut-on). Checker ini menguji HUD, bukan
   * tutorial, jadi onboarding ditandai selesai lebih dulu. */
  await page.addInitScript(() => {
    try {
      localStorage.setItem('rc.firsttime.v1', JSON.stringify({
        done: ['Tutorial1', 'Tutorial2', 'Tutorial3', 'Tutorial4', 'Tutorial5'],
        bits: {}, onboardingDone: true, avatar: 0,
      }));
    } catch (e) { /* abaikan */ }
  });
  /* fullscreen di headless bisa ditolak; kita hitung panggilan requestFullscreen
   * supaya tombol sys_full tetap bisa dibuktikan "hidup". */
  await page.addInitScript(() => {
    /* Cash Shop lokal tidak punya cfg.tienda, jadi open() sengaja no-op.
     * Flag ini memaksa jalur UI-nya tetap diuji. */
    window.RC_CASH_FORCE_OPEN = true;
    window.__fsCalls = 0;
    const rf = Element.prototype.requestFullscreen;
    if (rf) {
      Element.prototype.requestFullscreen = function (...a) {
        window.__fsCalls++;
        try { return rf.apply(this, a); } catch (e) { return Promise.reject(e); }
      };
    }
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const fail = [];
  const ok = (cond, label, detail) => {
    if (!cond) fail.push(label + (detail ? ' — ' + detail : ''));
    console.log((cond ? 'PASS ' : 'FAIL ') + label + (detail ? '  ' + detail : ''));
  };

  await page.goto(URL, { waitUntil: 'load' });
  /* hits dibangun ulang tiap frame; tunggu sampai dock penuh (bukan frame awal
   * yang baru memuat widget atas) supaya tombol Market & dock ikut diuji. */
  const ready = await page
    .waitForFunction(() => {
      if (!window.RC_ORIG_HUD || !window.RC_ORIG_HUD.isOpen()) return false;
      const hs = (window.RC_ORIG_HUD.hits && window.RC_ORIG_HUD.hits()) || [];
      return hs.length >= 15 && hs.some((h) => h.id === 'market') && hs.some((h) => h.id === 'gift');
    }, { timeout: 60000, polling: 120 })
    .then(() => true, () => false);
  /* Boot HUD bergantung pada aset SWF; di mesin yang sedang sibuk jendela 60 s
   * bisa lewat padahal aset akhirnya siap. Paksa boot lalu tunggu lagi sebelum
   * menyimpulkan gagal. */
  let hudReady = ready;
  const readyPred = () => {
    if (!window.RC_ORIG_HUD || !window.RC_ORIG_HUD.isOpen()) return false;
    const hs = (window.RC_ORIG_HUD.hits && window.RC_ORIG_HUD.hits()) || [];
    return hs.length >= 15 && hs.some((h) => h.id === 'market') && hs.some((h) => h.id === 'gift');
  };
  if (!hudReady) {
    await page.evaluate(() => { try { window.RC_ORIG_HUD?.boot?.(); } catch (e) {} });
    hudReady = await page.waitForFunction(readyPred, { timeout: 45000, polling: 150 })
      .then(() => true, () => false);
  }
  /* Kalau paksa-boot pun tak menghasilkan dock penuh, muat ulang sekali: sesi
   * yang asetnya gagal dimuat sesaat tidak bisa dipulihkan tanpa reload. */
  if (!hudReady) {
    await page.reload({ waitUntil: 'load' });
    hudReady = await page.waitForFunction(readyPred, { timeout: 60000, polling: 150 })
      .then(() => true, () => false);
  }
  ok(hudReady, 'RC_ORIG_HUD hidup (kanvas tampil)');
  if (!hudReady) { await browser.close(); process.exit(1); }

  const tutOn = await page.evaluate(() => document.body.classList.contains('rc-tut-on'));
  ok(!tutOn, 'tutorial tidak aktif (tombol HUD bisa diklik)', String(tutOn));

  const hud = await page.evaluate(() => {
    const cv = document.getElementById('rc-orig-hud-cv');
    const s = cv ? getComputedStyle(cv) : null;
    return { ada: !!cv, display: s ? s.display : null, z: s ? s.zIndex : null, hits: window.RC_ORIG_HUD.hits() };
  });
  ok(hud.ada && hud.display !== 'none', 'kanvas HUD tampil', `${hud.display} z=${hud.z}`);
  ok(hud.hits.length >= 10, 'jumlah tombol HUD memadai', String(hud.hits.length));

  /* geometri: tiap tombol harus berupa kotak wajar dan berada di layar */
  const badGeom = hud.hits.filter((h) => !(h.w >= 12 && h.h >= 12 && h.x >= -4
    && h.y >= -4 && h.x + h.w <= 1284 && h.y + h.h <= 724));
  ok(badGeom.length === 0, 'geometri tiap tombol wajar', badGeom.map((h) => h.id).join(',') || 'ok');

  /* ---- setiap tombol WAJIB berefek (tombol mati = bug playability) ---- */
  /* Sidik harus menangkap SEMUA akibat klik: panel DOM (cash/info/gift), kanvas
   * panel, mode taman, audio, skala kamera (zoom HUD), dan status fullscreen. */
  const sig = () => page.evaluate(() => {
    const vis = [...document.querySelectorAll('canvas')]
      .filter((c) => c.id && c.id !== 'rc-orig-hud-cv' && getComputedStyle(c).display !== 'none')
      .map((c) => c.id).sort().join('|');
    const dom = [...document.querySelectorAll('body [id]')]
      .filter((el) => el.id !== 'rc-orig-hud-cv')
      .filter((el) => {
        const s = getComputedStyle(el);
        return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.01
          && el.getBoundingClientRect().width > 40;
      })
      .map((el) => el.id).sort().join('|');
    const g = window.RC_GARDEN, a = window.RC_AUDIO;
    const zoom = window.RCView && window.RCView.view ? window.RCView.view.s.toFixed(4) : '';
    const dlg = [...document.querySelectorAll('dialog[open]')].length;
    /* hash piksel HUD: menangkap perubahan yang hanya terjadi di dalam kanvas
     * (halaman employee bar, posisi lever zoom, status hover). */
    let hudHash = '';
    const hc = document.getElementById('rc-orig-hud-cv');
    if (hc && hc.width > 1) {
      const c2 = document.createElement('canvas');
      c2.width = 48; c2.height = 27;
      const x2 = c2.getContext('2d');
      x2.drawImage(hc, 0, 0, 48, 27);
      const d = x2.getImageData(0, 0, 48, 27).data;
      let h = 0;
      for (let i = 0; i < d.length; i += 4) {
        h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7 + (d[i + 3] > 8 ? 1 : 0)) | 0;
      }
      hudHash = String(h);
    }
    return [vis, dom, g ? g.mode : '', a ? String(a.enabled) : '', window.RC_MODE || '',
      zoom, String(window.__fsCalls || 0), String(!!document.fullscreenElement), String(dlg), hudHash].join('#');
  });
  const closeAll = () => page.evaluate(() => {
    ['RC_MENU', 'RC_FURN', 'RC_STAFF_PANEL', 'RC_INBOX', 'RC_WARDROBE', 'RC_INFO', 'RC_PHOTO',
      'RC_GIFT', 'RC_STREET_VIEW', 'RC_STAFF_DETAIL'].forEach((n) => {
      const m = window[n];
      if (m && typeof m.close === 'function') { try { m.close(); } catch (e) { /* */ } }
    });
    const inst = window.RC_SHOP && window.RC_SHOP.instance;
    if (inst && typeof inst.close === 'function') { try { inst.close(); } catch (e) { /* */ } }
  });

  /* Bar pegawai (emp_*) hanya tampil di kondisi awal; klik tombol lain bisa
   * menutupnya, jadi grup itu diuji lebih dulu. */
  /* Kartu pegawai dulu (membuka staff detail), paginasi terakhir — klik "next"
   * bisa memindah ke halaman kosong sehingga kartu tidak lagi digambar. */
  const rank = (id) => (id === 'emp_prev' || id === 'emp_next' ? 1
    : id.startsWith('emp_') ? 0 : 2);
  const names = hud.hits.map((h) => h.id).sort((a, b) => rank(a) - rank(b));
  const dead = [];
  for (const name of names) {
    await closeAll();
    await page.waitForTimeout(200);
    /* hits dibangun ulang tiap frame; setelah panel ditutup dock bisa muncul
     * sedikit terlambat, jadi tunggu tombolnya kembali sebelum diklik. */
    const pt = await page.waitForFunction((n) => {
      const h = ((window.RC_ORIG_HUD && window.RC_ORIG_HUD.hits()) || []).find((x) => x.id === n);
      return h ? { x: h.x + h.w / 2, y: h.y + h.h / 2 } : false;
    }, name, { timeout: 10000, polling: 100 }).then((h) => h.jsonValue()).catch(() => null);
    if (!pt) { dead.push(name + '(hilang)'); continue; }
    const before = await sig();
    await page.mouse.click(pt.x, pt.y);
    await page.waitForTimeout(450);
    const after = await sig();
    if (name.startsWith('emp_') && name !== 'emp_prev' && name !== 'emp_next') {
      await page.evaluate(() => { try { window.RC_STAFF_DETAIL?.close?.(); } catch (e) { /* */ } });
      await page.waitForTimeout(220);
    }
    if (before === after && (name === 'emp_prev' || name === 'emp_next')) {
      /* Paginasi memang di-clamp 0..1; bila semua pegawai sudah muat satu
       * halaman klik ini no-op yang benar. Cukup buktikan handlernya jalan
       * (state tetap valid, tanpa error). */
      const pageNum = await page.evaluate(() => window.RC_ORIG_HUD.state().page);
      ok(pageNum === 0 || pageNum === 1, 'paginasi pegawai (' + name + ') sehat', 'page=' + pageNum);
      if (name === 'emp_next' && pageNum > 0) {
        const prev = await page.evaluate(() => {
          const h = (window.RC_ORIG_HUD.hits() || []).find((x) => x.id === 'emp_prev');
          return h ? { x: h.x + h.w / 2, y: h.y + h.h / 2 } : null;
        });
        if (prev) { await page.mouse.click(prev.x, prev.y); await page.waitForTimeout(300); }
      }
      continue;
    }
    if (before === after) dead.push(name);
  }
  await closeAll();
  ok(dead.length === 0, 'tiap tombol HUD punya efek nyata',
    dead.length ? dead.join(',') : names.length + '/' + names.length);

  /* toko: tombol Market harus benar-benar memasang panel toko */
  await closeAll();
  await page.waitForTimeout(200);
  const mk = await page.evaluate(() => {
    const h = window.RC_ORIG_HUD.hits().find((x) => x.id === 'market');
    return h ? { x: h.x + h.w / 2, y: h.y + h.h / 2 } : null;
  });
  ok(!!mk, 'tombol Market ada');
  if (mk) {
    await page.mouse.click(mk.x, mk.y);
    const shop = await page.waitForFunction(() => {
      const cv = document.getElementById('rc-shop-canvas');
      return cv && getComputedStyle(cv).display !== 'none' ? getComputedStyle(cv).display : false;
    }, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => null);
    ok(!!shop, 'klik Market membuka toko', String(shop));
    await closeAll();
  }

  ok(errors.length === 0, 'nol pageerror', errors.slice(0, 2).join(' | '));

  await browser.close();
  if (fail.length) {
    console.log('\nGAGAL ' + fail.length + ' kriteria');
    process.exit(1);
  }
  console.log('\nOK — HUD canvas aktif, tiap tombol berefek (' + names.length + ' tombol)');
})();
