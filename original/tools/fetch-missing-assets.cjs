/* Fetch aset Restaurant City yang belum pernah masuk capture.
 *
 * Kenapa ada: capture-session.cjs menyimpan body non-teks sebagai string
 * '<<binary N>>' sehingga 89 file (gambar/font/sound/bin) rusak. Skrip ini
 * mengambil ulang HANYA yang masih hilang, dengan byte asli.
 *
 * Jalur yang terbukti: curl langsung kena Cloudflare 403, tapi fetch() dari
 * dalam konteks halaman Chromium (same-origin, cookies + TLS nyata) dapat 200.
 *
 * Pemakaian:
 *   node tools/fetch-missing-assets.cjs --list     # cetak daftar URL, tanpa unduh
 *   node tools/fetch-missing-assets.cjs            # unduh semua yang hilang
 *   node tools/fetch-missing-assets.cjs --only media   # media saja (51 file)
 *   node tools/fetch-missing-assets.cjs --only data    # quiz/challenge/appointment
 *   node tools/fetch-missing-assets.cjs --only extra   # news/preloader/newsletter
 *
 * Output:
 *   imported-assets/<safe-url>          media + extra (dipakai build-assets.py)
 *   imported-assets/manifest.json       url -> {status, ct, size}
 *   remake/data/bins/<name>.bin         payload zlib mentah
 *   remake/data/gamedata/<name>.raw     payload ter-inflate (XML)
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BASE = 'https://restaurantcity.fbgamesweb.com';
const VER = '?v=8ec1532b0a';
const IMP = path.join(ROOT, 'imported-assets');
const ASSETS = path.join(ROOT, 'remake/assets');
const GD = path.join(ROOT, 'remake/data/gamedata');
const BINS = path.join(ROOT, 'remake/data/bins');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';

const safe = u => u.replace(BASE, '').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 110) || 'root';
const enc = p => p.split('/').map(encodeURIComponent).join('/');

// ---------- daftar URL ----------
function missingMedia() {
  const out = [];
  for (const lib of fs.readdirSync(ASSETS)) {
    const f = path.join(ASSETS, lib, 'library.json');
    if (!fs.existsSync(f)) continue;
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    const have = d.media || {};
    for (const [cid, c] of Object.entries(d.characters)) {
      const src = c.src || c.file || (c.type === 'statictext' ? c.svg : null);
      if (!src || have[cid]) continue;
      out.push({ group: 'media', lib, id: cid, url: `${BASE}/swflib/${lib}.swf/${enc(src)}` });
    }
  }
  return out;
}

const DATA = [
  ['quiz', VER], ['challenge', VER], ['appointment', VER],
];

const EXTRA = [
  ['newsletter.xml', `${BASE}/newsletter.xml`],
  ['news0.png', `${BASE}/news0.png`],
  ['news1.png', `${BASE}/news1.png`],
  ['news2.png', `${BASE}/news2.png`],
  ['preloader.png', `${BASE}/preloader.png`],
  ['preloader_asset.library.json.bin', `${BASE}/swflib/preloader_asset.swf/library.json.bin`],
  ['preloader_asset.shapes.pack.json.bin', `${BASE}/swflib/preloader_asset.swf/shapes.pack.json.bin`],
  ['preloader_asset.framescripts.json.bin', `${BASE}/swflib/preloader_asset.swf/framescripts.json.bin`],
];

function buildTasks(only) {
  const t = [];
  if (only === 'all' || only === 'media') t.push(...missingMedia());
  if (only === 'all' || only === 'data') for (const [n, qs] of DATA) t.push({ group: 'data', name: n, url: `${BASE}/${n}.bin${qs}` });
  if (only === 'all' || only === 'extra') for (const [n, u] of EXTRA) t.push({ group: 'extra', name: n, url: u });
  return t;
}

function looksValid(url, b) {
  const h = b.subarray(0, 16);
  const hex = h.toString('hex');
  if (/\.png$/i.test(url)) return hex.startsWith('89504e470d0a1a0a');
  if (/\.jpe?g$/i.test(url)) return hex.startsWith('ffd8ff');
  if (/\.ttf$/i.test(url)) return hex.startsWith('00010000') || h.toString('latin1').startsWith('OTTO') || h.toString('latin1').startsWith('true');
  if (/\.svg$/i.test(url)) return b.toString('latin1', 0, 2048).includes('<svg');
  if (/\.xml$/i.test(url)) return b.toString('latin1', 0, 64).includes('<?xml');
  if (/\.bin$/i.test(url)) return b.length > 16 && !/^<!doctype|^<html/i.test(b.toString('latin1', 0, 32).trim());
  return b.length > 0;
}

// ---------- main ----------
(async () => {
  const argv = process.argv.slice(2);
  const only = (argv.find(a => a.startsWith('--only=')) || '--only=all').split('=')[1];
  const list = argv.includes('--list');
  const tasks = buildTasks(only);

  console.log(`target: ${tasks.length} URL (group=${only})`);
  if (list) {
    for (const t of tasks) console.log(`  [${t.group}] ${t.lib || ''} ${t.id || ''} ${t.url.replace(BASE, '')}`);
    return;
  }
  if (!tasks.length) { console.log('tidak ada yang hilang'); return; }
  fs.mkdirSync(IMP, { recursive: true });
  fs.mkdirSync(BINS, { recursive: true });
  fs.mkdirSync(GD, { recursive: true });

  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--disable-blink-features=AutomationControlled'] });
  const ctx = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    locale: 'es-ES', viewport: { width: 1280, height: 800 },
  });
  const page = await ctx.newPage();
  await page.goto(BASE + '/?n=ingresa', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);

  const manifestPath = path.join(IMP, 'manifest.json');
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
  const problems = [];
  let ok = 0;

  for (const t of tasks) {
    const r = await page.evaluate(async (url) => {
      try {
        const res = await fetch(url, { credentials: 'include' });
        const buf = new Uint8Array(await res.arrayBuffer());
        let s = '';
        const CH = 0x8000;
        for (let i = 0; i < buf.length; i += CH) s += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
        return { status: res.status, ct: res.headers.get('content-type') || '', b64: btoa(s) };
      } catch (e) { return { status: 0, err: String(e) }; }
    }, t.url).catch(e => ({ status: 0, err: String(e) }));

    if (r.status !== 200 || !r.b64) {
      problems.push({ url: t.url, status: r.status, err: r.err || '' });
      console.log(`  FAIL ${r.status} ${t.url.replace(BASE, '')} ${r.err || ''}`);
      continue;
    }
    const body = Buffer.from(r.b64, 'base64');
    if (!looksValid(t.url, body)) {
      problems.push({ url: t.url, status: r.status, err: 'magic tidak cocok' });
      console.log(`  BAD  ${body.length}b magic tidak cocok: ${t.url.replace(BASE, '')}`);
      continue;
    }

    if (t.group === 'data') {
      fs.writeFileSync(path.join(BINS, t.name + '.bin'), body);
      try {
        fs.writeFileSync(path.join(GD, t.name + '.raw'), require('zlib').inflateSync(body));
      } catch (e) {
        problems.push({ url: t.url, status: r.status, err: 'inflate: ' + e.message });
        console.log(`  WARN inflate gagal ${t.name}: ${e.message}`);
      }
    }
    const key = safe(t.url);
    fs.writeFileSync(path.join(IMP, key), body);
    manifest[key] = { url: t.url, status: r.status, ct: r.ct, size: body.length };
    ok++;
    console.log(`  ok ${String(body.length).padStart(8)}  ${t.url.replace(BASE, '')}`);
  }

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
  await browser.close();
  console.log(`\nselesai: ${ok}/${tasks.length} tersimpan, ${problems.length} gagal`);
  if (problems.length) fs.writeFileSync(path.join(IMP, 'problems.json'), JSON.stringify(problems, null, 1));
})();
