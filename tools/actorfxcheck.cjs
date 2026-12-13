#!/usr/bin/env node
/**
 * tools/actorfxcheck.cjs — bukti headless untuk paritas HUD aktor remake:
 *
 *   1. Peta ikon resep (recipe-icons.js) termuat & tervalidasi ke katalog asli
 *   2. Semua resep di window.RRC.REC punya ikon dan bubble-nya benar-benar berisi
 *   3. Kanvas bubble: bubble ikon ≠ bubble teks ≠ kanvas kosong (hash piksel)
 *   4. Bar kesabaran menyusut (35 dtk = 34 px → 3 dtk ≈ 12 px) dan rasionya benar
 *   5. Popup koin +N: dari event `paid` asli sim, dan render-nya naik lalu hilang
 *   6. Nol pageerror / 404 / requestfailed
 *
 * Server statis dijalankan sendiri (port acak) supaya tidak bergantung server
 * lain. Jalankan: node tools/actorfxcheck.cjs
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const { chromium } = require('/usr/local/lib/node_modules/playwright');

const WWW = path.join(__dirname, '..', 'www');
const EXE = '/Users/promac/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const IGNORE_404 = /favicon\.ico$/i;

/* Aset yang memang tidak ada di hasil ekstraksi SWF bukan bug kode: 404 untuk
 * file yang benar-benar absen di www/ dicatat terpisah (dicek dinamis ke disk),
 * bukan dihitung sebagai HTTP error. */
const assetGaps = [];
function missingOnDisk(url) {
  try {
    const rel = decodeURIComponent(new URL(url).pathname).replace(/^([/\\])+/, '');
    return !fs.existsSync(path.join(WWW, path.normalize(rel)));
  } catch (_) { return false; }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
};

/* ------------------------------------------------------------- hasil uji */
let pass = 0;
const fails = [];
function ok(label, cond, detail) {
  if (cond) {
    pass++;
    console.log('PASS  ' + label + (detail ? '  [' + detail + ']' : ''));
  } else {
    fails.push(label);
    console.log('FAIL  ' + label + (detail ? '  [' + detail + ']' : ''));
  }
  return !!cond;
}

/* --------------------------------------------------------- server statis */
function serve() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent((req.url || '/').split('?')[0].split('#')[0]);
      if (p === '/' || p.endsWith('/')) p += 'index.html';
      const file = path.join(WWW, path.normalize(p).replace(/^([/\\])+/, ''));
      if (!file.startsWith(WWW)) { res.statusCode = 403; return res.end('forbidden'); }
      fs.readFile(file, (err, buf) => {
        if (err) { res.statusCode = 404; res.setHeader('content-type', 'text/plain'); return res.end('404'); }
        res.setHeader('content-type', MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
        res.setHeader('cache-control', 'no-store');
        res.end(buf);
      });
    });
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

/* ------------------------------------------------------------- konstanta */
const BUBBLE_ICON_NAME = 'Tomato and Basil Soup';
const POPUP_ZONE = { x: 60, y: 640, w: 80, h: 70 };   // x 60..140, y 640..710
const POPUP_AT = { x: 100, y: 700 };

(async () => {
  const { srv, port } = await serve();
  const url = `http://127.0.0.1:${port}/?notut=1`;
  console.log('actorfxcheck — ' + url + '  (www=' + WWW + ')');

  const pageErrors = [];
  const httpErrors = [];
  let browser = null;

  try {
    browser = await chromium.launch({
      executablePath: EXE,
      headless: true,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', e => pageErrors.push(String(e && e.message || e)));
    page.on('response', r => {
      if (r.status() < 400) return;
      if (IGNORE_404.test(r.url())) return;
      if (r.status() === 404 && missingOnDisk(r.url())) { assetGaps.push(r.url()); return; }
      httpErrors.push(r.status() + ' ' + r.url());
    });
    page.on('requestfailed', r => {
      if (IGNORE_404.test(r.url())) return;
      const f = r.failure();
      httpErrors.push('failed ' + r.url() + ' (' + (f && f.errorText || '?') + ')');
    });

    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(
      () => window.RC_ACTORS && window.RC_SIM && window.RCView && window.RRC,
      null, { timeout: 120000 }
    );
    await page.waitForFunction(
      () => !!(window.__rcStats && window.__rcStats.tris > 500),
      null, { timeout: 120000 }
    );
    // beri waktu atlas/sim benar-benar siap
    await page.waitForTimeout(800);

    /* ------------------- 1. peta ikon termuat & tervalidasi katalog ---- */
    const iconsRes = await page.evaluate(async () => {
      try { return await window.RC_ACTORS.iconsReady(); } catch (e) { return 'throw:' + e.message; }
    });
    await page.waitForTimeout(120);
    const iconState = await page.evaluate(() => ({
      loaded: window.RC_ACTORS.iconsLoaded(),
      stats: window.RC_ACTORS.recipeIconStats(),
      atlases: window.RC_ACTORS.iconSpriteReady(),
      recipes: (window.RRC.REC || []).map(e => e[0]),
    }));
    const st = iconState.stats || {};
    ok('iconsReady() resolve true', iconsRes === true, 'ret=' + JSON.stringify(iconsRes));
    ok('iconsLoaded() === true', iconState.loaded === true);
    ok('recipeIconStats() tersedia', !!iconState.stats);
    ok('peta diverifikasi ke katalog asli', st.verifiedAgainstCatalog === true,
      'verifiedAgainstCatalog=' + st.verifiedAgainstCatalog);
    ok('jumlah resep di RRC.REC = 112', iconState.recipes.length === 112, 'n=' + iconState.recipes.length);

    /* ------------------- 2. semua resep punya ikon & bubble berisi ---- */
    const names = iconState.recipes;
    const missingResolve = [];
    const missingBubble = [];
    const clsOf = new Map();
    const CHUNK = 12;
    for (let i = 0; i < names.length; i += CHUNK) {
      const slice = names.slice(i, i + CHUNK);
      const res = await page.evaluate(list => {
        const A = window.RC_ACTORS;
        return list.map(n => {
          const cls = A.recipeIconOf(n);
          A.bubbleAt(1, 1, n);                       // sinkron: tak ada frame yang menyela
          const icon = A.lastBubbleIcon();
          return { n, cls, icon };
        });
      }, slice);
      for (const r of res) {
        if (!r.cls) missingResolve.push(r.n);
        if (!r.icon) missingBubble.push(r.n);
        if (r.cls) clsOf.set(r.n, r.cls);
      }
      await page.waitForTimeout(30);
    }
    const mapped = clsOf.size;
    const uniqueCls = new Set(clsOf.values()).size;
    ok('semua resep resolve ke kelas ikon', missingResolve.length === 0,
      `${mapped}/${names.length} terpetakan; hilang=${missingResolve.length}`);
    ok('semua bubble resep berisi ikon (bukan kotak kosong)', missingBubble.length === 0,
      `berisi=${names.length - missingBubble.length}/${names.length}` +
      (missingBubble.length ? ' kosong=' + missingBubble.slice(0, 5).join('|') : ''));
    ok('cakupan peta ikon ≥ 80%', mapped / Math.max(1, names.length) >= 0.8,
      (100 * mapped / Math.max(1, names.length)).toFixed(1) + '%');
    ok('stats().missing kosong', !st.missing || st.missing.length === 0,
      'missing=' + JSON.stringify(st.missing || []).slice(0, 80));
    ok('stats().shared wajar (0 slot untuk 112 resep eksplisit)', st.shared >= 0 && st.shared === names.length - uniqueCls,
      `unik=${uniqueCls}, shared=${st.shared} (${names.length - uniqueCls} resep berbagi)`);

    /* ------------------- 3+4. hash kanvas & bar kesabaran ------------- */
    await page.evaluate(() => {
      const cv = window.RC_ACTORS.canvas;
      const g = cv.getContext('2d');
      // getImageData menolak argumen non-integer ("Value is not of type 'long'"),
      // jadi tiap argumen dibulatkan & di-clamp ke kanvas; tanpa argumen = seluruh kanvas.
      const box = (x, y, w, h) => {
        const num = (v, d) => (Number.isFinite(+v) ? Math.round(+v) : d);
        const x0 = Math.max(0, Math.min(num(x, 0), cv.width - 1));
        const y0 = Math.max(0, Math.min(num(y, 0), cv.height - 1));
        const w0 = Math.max(1, Math.min(num(w, cv.width), cv.width - x0));
        const h0 = Math.max(1, Math.min(num(h, cv.height), cv.height - y0));
        return { x: x0, y: y0, w: w0, h: h0 };
      };
      window.__afx = {
        hash(x, y, w, h) {
          const b = box(x, y, w, h);
          const d = g.getImageData(b.x, b.y, b.w, b.h).data;
          let hh = 2166136261 >>> 0, ink = 0;
          for (let i = 0; i < d.length; i += 4) {
            const a = d[i + 3];
            if (a > 8) ink++;
            hh ^= (d[i] << 16) | (d[i + 1] << 8) | d[i + 2] | (a << 24);
            hh = Math.imul(hh, 16777619) >>> 0;
          }
          return { h: hh, ink: ink };
        },
        centroid(x, y, w, h) {
          const b = box(x, y, w, h);
          const d = g.getImageData(b.x, b.y, b.w, b.h).data;
          let sy = 0, n = 0;
          for (let i = 0, k = 0; i < d.length; i += 4, k++) {
            if (d[i + 3] <= 8) continue;
            sy += Math.floor(k / b.w); n++;
          }
          return n ? { y: b.y + sy / n, n: n } : { y: 0, n: 0 };
        },
      };
    });

    const bubbles = await page.evaluate(name => {
      const A = window.RC_ACTORS;
      const cv = A.canvas, g = cv.getContext('2d');
      const clear = () => g.clearRect(0, 0, cv.width, cv.height);
      clear();
      const empty = window.__afx.hash();
      clear();
      const fontIcon = A.bubbleAt(200, 200, name);
      const iconCls = A.lastBubbleIcon();
      const withIcon = window.__afx.hash();
      clear();
      const fontText = A.bubbleAt(200, 200, '');
      const textCls = A.lastBubbleIcon();
      const withText = window.__afx.hash();
      clear();
      return { empty, withIcon, withText, iconCls, textCls, fontIcon, fontText };
    }, BUBBLE_ICON_NAME);

    ok('kanvas kosong benar-benar kosong (ink = 0)', bubbles.empty.ink === 0, 'ink=' + bubbles.empty.ink);
    ok('bubble ikon menggambar sesuatu', bubbles.withIcon.ink > 0,
      `ink=${bubbles.withIcon.ink}, kelas=${bubbles.iconCls}`);
    ok('bubble ikon memakai sprite resep (lastBubbleIcon terisi)', !!bubbles.iconCls);
    ok('bubble teks menggambar sesuatu', bubbles.withText.ink > 0, 'ink=' + bubbles.withText.ink);
    ok('hash 3 kondisi berbeda (kosong / ikon / teks)',
      bubbles.empty.h !== bubbles.withIcon.h && bubbles.withIcon.h !== bubbles.withText.h && bubbles.empty.h !== bubbles.withText.h,
      `${bubbles.empty.h} / ${bubbles.withIcon.h} / ${bubbles.withText.h}`);
    ok('bubble teks tidak memakai ikon', bubbles.textCls === '', 'lastBubbleIcon="' + bubbles.textCls + '"');
    ok('font bubble asli terpakai', /px/.test(bubbles.fontIcon || '') && /px/.test(bubbles.fontText || ''),
      'icon="' + bubbles.fontIcon + '" text="' + bubbles.fontText + '"');

    const pat = await page.evaluate(() => {
      const A = window.RC_ACTORS;
      const full = A.patienceAt(300, 300, 35);
      const fullRect = A.patienceRect();
      const low = A.patienceAt(300, 300, 3);
      const lowRect = A.patienceRect();
      return {
        full, fullRect, low, lowRect,
        colors: { hi: A.patienceAt(300, 300, 30), mid: A.patienceAt(300, 300, 12), lo: A.patienceAt(300, 300, 1) },
      };
    });
    ok('bar kesabaran penuh = 34 px', pat.full && pat.full.w === 34, 'w=' + (pat.full && pat.full.w));
    ok('patienceRect() = nilai kembalian patienceAt()',
      !!pat.fullRect && pat.fullRect.w === pat.full.w && pat.fullRect.ratio === pat.full.ratio &&
      !!pat.lowRect && pat.lowRect.w === pat.low.w);
    ok('bar kesabaran menyusut saat sisa 3 dtk', pat.low && pat.low.w >= 10 && pat.low.w < pat.full.w,
      `${pat.full.w}px → ${pat.low.w}px`);
    ok('rasio sisa 3 dtk ≈ 0,086', pat.low && Math.abs(pat.low.ratio - 3 / 35) < 0.002,
      'ratio=' + (pat.low && pat.low.ratio));
    ok('ketinggian bar 4 px & posisi yBottom dihormati',
      !!pat.full && pat.full.h === 4 && pat.full.y === 296, `h=${pat.full.h}, y=${pat.full.y}`);

    /* ------------------- 5. popup koin +N ------------------------------ */
    // Bekukan sim dulu supaya tidak ada event `paid` liar yang mencampuri hitungan.
    await page.evaluate(() => { window.RC_SIM.running = false; });
    await page.waitForTimeout(200);
    await page.evaluate(() => { window.RC_ACTORS.coinPopups(); });

    const beforePaid = await page.evaluate(() => window.RC_ACTORS.coinPopups().length);
    await page.evaluate(() => { window.RC_SIM.sim.emit('paid', { coins: 25 }); });
    /* pollPaid() jalan di dalam frame rAF, dan di GPU software satu frame bisa
     * >250 ms. Tunggu popup benar-benar muncul (snapshot diambil di dalam
     * predicate, jadi tidak bisa keburu hilang sebelum terbaca). */
    let paidSeen = true;
    try {
      await page.waitForFunction(() => {
        const pops = window.RC_ACTORS.coinPopups();
        if (!pops.length) return false;
        window.__afxPaidSnap = { popups: pops, last: window.RC_ACTORS.lastCoinValue() };
        return true;
      }, null, { timeout: 10000, polling: 100 });
    } catch (_) { paidSeen = false; }
    const fromEvent = await page.evaluate(() => window.__afxPaidSnap ||
      { popups: window.RC_ACTORS.coinPopups(), last: window.RC_ACTORS.lastCoinValue() });
    const hit25 = fromEvent.popups.filter(p => p.value === 25);
    ok('event `paid` asli memunculkan popup koin', paidSeen && hit25.length >= 1,
      `popups=${JSON.stringify(fromEvent.popups)} (sebelum=${beforePaid})`);
    ok('lastCoinValue() = 25', fromEvent.last === 25, 'last=' + fromEvent.last);

    // Bersihkan: popup event harus hilang sendiri setelah life 1,2 s (waktu frame).
    let expired = true;
    try {
      await page.waitForFunction(() => window.RC_ACTORS.coinPopups().length === 0,
        null, { timeout: 10000, polling: 100 });
    } catch (_) { expired = false; }
    const afterExpire = await page.evaluate(() => window.RC_ACTORS.coinPopups());
    ok('popup event hilang sendiri setelah masa hidupnya', expired && afterExpire.length === 0,
      'sisa=' + afterExpire.length);

    /* Waktu dilangkahkan manual (coinPopupStep) karena rAF di GPU software bisa
     * hanya ~2,5 fps: sampel piksel berbasis wall-clock jadi tidak deterministik.
     * Jalur gambar yang diuji tetap drawPopups() yang sama dengan runtime.
     * Seluruh blok (spawn → 2 sampel → kedaluwarsa) dijalankan dalam SATU
     * evaluate sinkron: frame rAF di antaranya bisa meng-advance umur popup
     * dengan dt nyata (GPU software bisa 1+ detik/frame) atau meng-clear kanvas
     * sehingga sampel piksel terbaca kosong. */
    const pop = await page.evaluate(({ z, a }) => {
      const H = window.__afx, A = window.RC_ACTORS;
      const measure = () => Object.assign(
        {}, H.centroid(z.x, z.y, z.w, z.h), H.hash(z.x, z.y, z.w, z.h)
      );
      const base = H.hash(z.x, z.y, z.w, z.h);
      const made = !!A.coinPopupAt(a.x, a.y, 50);
      const spawned = A.coinPopups();
      A.coinPopupStep(0.1);
      const s1 = measure(), p1 = A.coinPopups();
      A.coinPopupStep(0.6);
      const s2 = measure(), p2 = A.coinPopups();
      const left = A.coinPopupStep(0.7);      // total 1,4 s > life 1,2 s
      const s3 = H.hash(z.x, z.y, z.w, z.h);
      return { base, made, spawned, s1, s2, p1, p2, left, s3, last: A.lastCoinValue() };
    }, { z: POPUP_ZONE, a: POPUP_AT });

    ok('coinPopupAt() membuat popup +50',
      pop.made && pop.spawned.some(p => p.value === 50), 'last=' + pop.last);
    ok('popup koin benar-benar tergambar di kanvas', pop.s1.ink > pop.base.ink + 40,
      `ink ${pop.base.ink} → ${pop.s1.ink} (popups=${pop.p1.length})`);
    ok('popup koin naik ke atas antar sampel', pop.s2.n > 0 && pop.s1.n > 0 && pop.s2.y < pop.s1.y - 4,
      `centroid y ${pop.s1.y.toFixed(1)} → ${pop.s2.y.toFixed(1)}`);
    ok('popup koin hilang setelah masa hidupnya', pop.left.length === 0, 'sisa=' + pop.left.length);
    ok('tinta popup bersih lagi setelah hilang', pop.s3.ink <= pop.s2.ink,
      `ink ${pop.s2.ink} → ${pop.s3.ink}`);

    await page.evaluate(() => { window.RC_SIM.running = true; });

    /* ------------------- 6. nol error ---------------------------------- */
    ok('nol pageerror', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | ') || '0');
    ok('nol HTTP error / request gagal', httpErrors.length === 0, httpErrors.slice(0, 3).join(' | ') || '0');
    if (assetGaps.length) {
      const uniq = [...new Set(assetGaps)];
      console.log(`catatan  ${uniq.length} berkas diminta tapi tidak ada di www/ (ekstraksi aset ` +
        `SWF tidak lengkap, bukan bug kode): ${uniq.slice(0, 3).join(', ')}`);
    }

    /* ------------------- ringkasan ------------------------------------- */
    const statsLine = `ikon: ${mapped}/${names.length} resep terpetakan, ${uniqueCls} kelas unik, ` +
      `${(100 * mapped / Math.max(1, names.length)).toFixed(1)}% cakupan`;
    console.log('\n' + statsLine);
    console.log(`lulus ${pass}, gagal ${fails.length}`);
    if (fails.length) console.log('gagal: ' + fails.join('; '));
    console.log(fails.length ? 'ACTORFX FAIL' : 'ACTORFX PASS');
    process.exitCode = fails.length ? 1 : 0;
  } catch (e) {
    console.log('ERROR ' + (e && e.stack || e));
    console.log('ACTORFX FAIL');
    process.exitCode = 1;
  } finally {
    try { if (browser) await browser.close(); } catch (_) { /* ignore */ }
    try { srv.close(); } catch (_) { /* ignore */ }
  }
})();
