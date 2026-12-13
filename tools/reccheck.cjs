#!/usr/bin/env node
/**
 * tools/reccheck.cjs — bukti bahwa peta ikon resep memakai TABEL EKSPLISIT asli,
 * bukan lagi model turunan hash.
 *
 * Yang dibuktikan:
 *   1. `recipe-icons-explicit.js` (hasil tools/extract-recipe-icons.py dari
 *      _recipe.bin) termuat: 112 resep → 112 kelas unik (92 FoodItem + 20 DrinkItem).
 *   2. RRC.REC berisi 112 resep dan SETIAP nama punya kelas `explicit`
 *      (stats().derived harus 0); tidak ada lagi tebakan Soup3..6.
 *   3. Setiap kelas ikon yang dipakai benar-benar ada di katalog runtime
 *      game_asset dan `__rcAtlas` menghasilkan piksel solid > 0 (bukan transparan).
 *   4. Lima resep yang sebelumnya hilang (Meat Platter, Vegetarian Soup Noodles,
 *      Chicken Tacos, Carrot Cake, Chocolate Mousse) ada di REC dan bubble-nya berisi.
 *   5. Nol pageerror / HTTP error.
 *
 * Jalankan: node tools/reccheck.cjs
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const { chromium } = require('/usr/local/lib/node_modules/playwright');

const WWW = path.join(__dirname, '..', 'www');
const EXE = '/Users/promac/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const IGNORE_404 = /favicon\.ico$/i;

const assetGaps = [];
function missingOnDisk(url) {
  try {
    const rel = decodeURIComponent(new URL(url).pathname).replace(/^([/\\])+/, '');
    return !fs.existsSync(path.join(WWW, path.normalize(rel)));
  } catch (_) { return false; }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.ico': 'image/x-icon',
};

let pass = 0;
const fails = [];
function ok(label, cond, detail) {
  if (cond) { pass++; console.log('PASS  ' + label + (detail ? '  [' + detail + ']' : '')); }
  else { fails.push(label); console.log('FAIL  ' + label + (detail ? '  [' + detail + ']' : '')); }
  return !!cond;
}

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

const NEW_RECIPES = ['Meat Platter', 'Vegetarian Soup Noodles', 'Chicken Tacos', 'Carrot Cake', 'Chocolate Mousse'];

(async () => {
  const { srv, port } = await serve();
  const url = `http://127.0.0.1:${port}/?notut=1`;
  console.log('reccheck — ' + url + '  (www=' + WWW + ')');

  const pageErrors = [];
  const httpErrors = [];
  let browser = null;

  try {
    browser = await chromium.launch({
      executablePath: EXE, headless: true,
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
    await page.waitForFunction(() => window.RC_ACTORS && window.RC_SIM && window.RCView && window.RRC,
      null, { timeout: 120000 });
    await page.waitForFunction(() => !!(window.__rcStats && window.__rcStats.tris > 500),
      null, { timeout: 120000 });
    await page.waitForTimeout(600);

    /* ---------------- 1. tabel eksplisit termuat & valid ---------------- */
    const tbl = await page.evaluate(() => {
      const t = window.RC_RECIPE_ICON_TABLE || null;
      if (!t) return null;
      const vals = Object.values(t.icons || {});
      return {
        count: t.count, icons: t.icons, meta: t.meta || {},
        n: vals.length, unique: new Set(vals).size,
        food: vals.filter(v => /^FoodItem\d+$/.test(v)).length,
        drink: vals.filter(v => /^DrinkItem\d+$/.test(v)).length,
        soups: vals.filter(v => /^Soup\d$/.test(v)).length,
      };
    });
    ok('window.RC_RECIPE_ICON_TABLE termuat', !!tbl);
    ok('tabel berisi 112 resep', !!tbl && tbl.n === 112, 'n=' + (tbl && tbl.n));
    ok('semua kelas ikon unik', !!tbl && tbl.unique === 112, 'unique=' + (tbl && tbl.unique));
    ok('komposisi 92 FoodItem + 20 DrinkItem',
      !!tbl && tbl.food === 92 && tbl.drink === 20, tbl ? `food=${tbl.food} drink=${tbl.drink}` : '');
    ok('tidak ada ikon mangkuk Soup* (model turunan lama)', !!tbl && tbl.soups === 0,
      'soup=' + (tbl && tbl.soups));

    /* ---------------- 2. stats peta: explicit 112 / derived 0 ---------- */
    const iconsRes = await page.evaluate(async () => {
      try { return await window.RC_ACTORS.iconsReady(); } catch (e) { return 'throw:' + e.message; }
    });
    await page.waitForTimeout(150);
    const st = await page.evaluate(() => ({
      stats: window.RC_ACTORS.recipeIconStats(),
      rec: (window.RRC.REC || []).map(r => r[0]),
    }));
    const s = st.stats || {};
    ok('iconsReady() true', iconsRes === true, 'ret=' + JSON.stringify(iconsRes));
    ok('RRC.REC berisi 112 resep', st.rec.length === 112, 'n=' + st.rec.length);
    ok('stats().total = 112', s.total === 112, 'total=' + s.total);
    ok('stats().explicit = 112 (semua dari _recipe.bin)', s.explicit === 112, 'explicit=' + s.explicit);
    ok('stats().derived = 0 (tidak ada tebakan hash)', s.derived === 0, 'derived=' + s.derived);
    ok('stats().missing kosong', Array.isArray(s.missing) && s.missing.length === 0,
      'missing=' + JSON.stringify(s.missing || []).slice(0, 80));
    ok('peta diverifikasi ke katalog runtime', s.verifiedAgainstCatalog === true);

    /* ---------------- 3. resolve per nama == tabel --------------------- */
    const mismatch = await page.evaluate(() => {
      const A = window.RC_ACTORS, T = window.RC_RECIPE_ICON_TABLE.icons;
      const bad = [];
      for (const name of (window.RRC.REC || []).map(r => r[0])) {
        const got = A.recipeIconOf(name);
        const want = T[name];
        if (!want) bad.push({ name, why: 'tak ada di tabel' });
        else if (got !== want) bad.push({ name, want, got });
      }
      return bad;
    });
    ok('setiap nama REC me-resolve ke kelas eksplisit yang sama',
      mismatch.length === 0, 'beda=' + mismatch.length + (mismatch.length ? ' ' + JSON.stringify(mismatch.slice(0, 4)) : ''));

    /* ---------------- 4. kelas ada di katalog runtime ------------------ */
    const inCatalog = await page.evaluate(() => {
      const raw = (typeof window.__rcClassList === 'function') ? window.__rcClassList() : '';
      const set = new Set(String(raw).split('\n').map(l => l.split('\t')[0].trim()).filter(Boolean));
      const vals = [...new Set(Object.values(window.RC_RECIPE_ICON_TABLE.icons))];
      const miss = vals.filter(v => !set.has(v));
      return { n: vals.length, missing: miss, catalog: set.size };
    });
    ok('semua 112 kelas ikon terdaftar di katalog game_asset',
      inCatalog.missing.length === 0,
      `katalog=${inCatalog.catalog}, hilang=${inCatalog.missing.length}` +
      (inCatalog.missing.length ? ' ' + inCatalog.missing.join('|') : ''));

    /* ---------------- 5. piksel atlas: tiap kelas benar-benar berisi --- */
    const classes = await page.evaluate(() =>
      [...new Set(Object.values(window.RC_RECIPE_ICON_TABLE.icons))]);
    const empty = [];
    const CHUNK = 14;
    for (let i = 0; i < classes.length; i += CHUNK) {
      const slice = classes.slice(i, i + CHUNK);
      const res = await page.evaluate(list => list.map(cls => {
        const px = window.__rcAtlas(cls + ';0;0;1;1', 48);
        let solid = 0;
        for (let k = 3; k < px.length; k += 4) if (px[k] > 8) solid++;
        return { cls, solid };
      }), slice);
      for (const r of res) if (r.solid <= 0) empty.push(r.cls);
      await page.waitForTimeout(20);
    }
    ok('semua kelas ikon menghasilkan piksel solid (>0)', empty.length === 0,
      `kosong=${empty.length}` + (empty.length ? ' ' + empty.slice(0, 8).join('|') : ''));

    /* ---------------- 6. lima resep baru ada & bubble berisi ----------- */
    const newOnes = await page.evaluate(list => {
      const A = window.RC_ACTORS, T = window.RC_RECIPE_ICON_TABLE.icons;
      const rec = new Set((window.RRC.REC || []).map(r => r[0]));
      return list.map(n => {
        if (!rec.has(n)) return { n, inRec: false };
        A.bubbleAt(1, 1, n);
        return { n, inRec: true, cls: A.recipeIconOf(n), table: T[n], icon: A.lastBubbleIcon() };
      });
    }, NEW_RECIPES);
    ok('lima resep baru ada di RRC.REC', newOnes.every(r => r.inRec),
      newOnes.map(r => (r.inRec ? '+' : '-') + r.n).join(' '));
    ok('lima resep baru punya ikon eksplisit & bubble berisi',
      newOnes.every(r => r.inRec && r.cls && r.cls === r.table && r.icon === r.cls),
      newOnes.map(r => r.n + '=' + r.cls).join(' | '));

    /* ---------------- 7. kebersihan runtime --------------------------- */
    ok('nol pageerror', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
    ok('nol HTTP error', httpErrors.length === 0, httpErrors.slice(0, 3).join(' | '));
    if (assetGaps.length) console.log('INFO  aset absen di disk (bukan bug kode): ' + assetGaps.length);
  } catch (e) {
    fails.push('exception: ' + (e && e.stack || e));
    console.log('FAIL  exception: ' + (e && e.stack || e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }

  console.log('\nRECCHECK ' + (fails.length ? 'GAGAL' : 'PASS') + ` — ${pass} lulus, ${fails.length} gagal`);
  if (fails.length) { for (const f of fails) console.log('  - ' + f); process.exit(1); }
})();
