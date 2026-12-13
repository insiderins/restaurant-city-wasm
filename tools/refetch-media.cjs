/* refetch-media.cjs — ambil ulang aset Restaurant City yang di capture hanya
 * tersimpan sebagai placeholder 15 byte (body non-teks dibuang saat capture).
 *
 * Jalur yang terbukti: curl langsung ke restaurantcity.fbgamesweb.com kena
 * Cloudflare 403, tapi fetch() same-origin dari konteks halaman Chromium
 * (cookies + TLS nyata) dapat 200.
 *
 * Pemetaan nama capture -> URL tidak ditebak: kunci placeholder dibangun ulang
 * dari `src`/`file` di library.json dengan sanitasi yang sama seperti capture
 * (encodeURIComponent per segmen, lalu non [A-Za-z0-9._-] jadi '_'), sehingga
 *     fonts/9_Fontdinerdotcom Huggable.ttf -> fonts_9_Fontdinerdotcom_20Huggable.ttf
 *
 * Pemakaian:
 *   node tools/refetch-media.cjs --list    # tampilkan rencana, tanpa unduh
 *   node tools/refetch-media.cjs           # unduh + validasi + pasang
 *   node tools/refetch-media.cjs --dry     # unduh ke karantina saja
 *
 * Output:
 *   original/bundle-capture/<nama>         file asli (setelah validasi magic)
 *   original/bundle-capture/_refetch/      karantina salinan + backup placeholder
 *   docs/refetch-manifest.json             hasil per URL (status, byte, magic)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CAPTURE = path.join(ROOT, 'original/bundle-capture');
const QDIR = path.join(CAPTURE, '_refetch');
const MANIFEST = path.join(ROOT, 'docs/refetch-manifest.json');
const BASE = 'https://restaurantcity.fbgamesweb.com';
const PLACEHOLDER_MAX = 20;

const sanitize = s => s.replace(/[^a-zA-Z0-9._-]+/g, '_');
const encPath = p => p.split('/').map(encodeURIComponent).join('/');
const keyOfPath = p => sanitize(encPath(p));

function loadLib(file) {
  const raw = fs.readFileSync(file);
  try { return JSON.parse(raw.toString('utf8')); }
  catch (e) { return JSON.parse(require('zlib').inflateSync(raw).toString('utf8')); }
}

/** kunci capture -> {lib, src} untuk media (bitmap/font/sound/svg) */
function srcIndex() {
  const idx = new Map();
  for (const f of fs.readdirSync(CAPTURE)) {
    const m = /^_swflib_(.+?)\.swf_library\.json\.bin/.exec(f);
    if (!m) continue;
    const lib = m[1];
    const d = loadLib(path.join(CAPTURE, f));
    for (const c of Object.values(d.characters || {})) {
      const src = c.src || c.file || null;
      if (!src) continue;
      idx.set(`_swflib_${lib}.swf_${keyOfPath(src)}`, src);
    }
  }
  return idx;
}

function magicOk(file, b, err) {
  const hex = b.subarray(0, 12).toString('hex');
  if (/\.jpe?g$/i.test(file)) return hex.startsWith('ffd8ff');
  if (/\.png$/i.test(file)) return hex.startsWith('89504e470d0a1a0a');
  if (/\.mp3$/i.test(file)) return b.length > 512 && (b.subarray(0, 3).toString('latin1') === 'ID3' || b[0] === 0xff);
  if (/\.bin$/i.test(file)) return hex.startsWith('78') || hex.startsWith('1f8b');
  if (/\.ttf$/i.test(file)) return hex.startsWith('00010000') || b.subarray(0, 4).toString('latin1') === 'OTTO' || b.subarray(0, 4).toString('latin1') === 'true';
  return b.length > 8 && !/^<!doctype|^<html/i.test(b.subarray(0, 32).toString('latin1').trim());
}

/** placeholder non-media: endpoint REST statis (bukan media di library) */
function planData() {
  const out = [];
  for (const f of fs.readdirSync(CAPTURE)) {
    const p = path.join(CAPTURE, f);
    if (!fs.statSync(p).isFile()) continue;
    if (fs.statSync(p).size > PLACEHOLDER_MAX) continue;
    if (f.startsWith('_swflib_')) continue;
    const base = f.replace(/_v_[0-9a-f]+$/, '');
    let url = null, why = '';
    if (/^_g_rpc_/.test(base)) why = 'RPC butuh sesi game';
    else if (/^rpc\/res-/.test(base)) why = 'payload respons RPC sesi';
    else if (/^_api_/.test(base)) why = 'telemetry, 404';
    else if (/^_lang_/.test(base)) { why = '404 saat diuji'; url = null; }
    else if (/^_g_cara_(\d+)\.png/.test(base)) url = `${BASE}/g/cara/${/^_g_cara_(\d+)/.exec(base)[1]}.png`;
    else if (/^_ui_img_brand_icon-64\.png/.test(base)) url = `${BASE}/ui/img/brand/icon-64.png`;
    else if (/^_[a-z0-9_]+\.bin$/.test(base)) url = `${BASE}/${base.slice(1)}?v=8ec1532b0a`;
    else why = 'pola tidak dikenal';
    out.push({ file: f, group: 'data', url, why });
  }
  return out;
}

function plan() {
  const idx = srcIndex();
  const out = [];
  for (const f of fs.readdirSync(CAPTURE)) {
    const p = path.join(CAPTURE, f);
    if (!fs.statSync(p).isFile()) continue;
    if (fs.statSync(p).size > PLACEHOLDER_MAX) continue;
    const m = /^_swflib_(.+?)\.swf_(.+?)(?:_v_[0-9a-f]+)?$/.exec(f);
    if (!m) continue;
    const [, lib, key] = m;
    const src = idx.get(`_swflib_${lib}.swf_${key}`);
    if (!src) { out.push({ file: f, lib, key, status: 'unmapped' }); continue; }
    out.push({ file: f, lib, src, url: `${BASE}/swflib/${lib}.swf/${encPath(src)}` });
  }
  return out;
}

(async () => {
  const argv = process.argv.slice(2);
  const only = (argv.find(a => a.startsWith('--only=')) || '--only=all').split('=')[1];
  const tasks = [...(only === 'media' ? [] : planData()), ...(only === 'data' ? [] : plan())];
  const ready = tasks.filter(t => t.url);
  console.log(`placeholder: ${tasks.length}, terpetakan: ${ready.length}, dilewati: ${tasks.length - ready.length}`);
  for (const t of tasks.filter(t => !t.url)) console.log(`  SKIP ${t.file} (${t.why || 'unmapped'})`);

  if (argv.includes('--list')) {
    for (const t of ready) console.log(`  ${t.file}\n      -> ${t.url.replace(BASE, '')}`);
    return;
  }
  if (!ready.length) return;
  if (!fs.existsSync(QDIR)) fs.mkdirSync(QDIR, { recursive: true });

  const { chromium } = require('/usr/local/lib/node_modules/playwright');
  const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--disable-blink-features=AutomationControlled'] });
  const ctx = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    locale: 'es-ES', viewport: { width: 1280, height: 800 },
  });
  const page = await ctx.newPage();
  await page.goto(BASE + '/?n=ingresa', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1200);

  const hasVer = f => /_v_[0-9a-f]+$/.test(f);
  const manifest = { base: BASE, fetchedAt: new Date().toISOString(), items: [] };
  let ok = 0, bad = 0;

  for (const t of ready) {
    const url = t.url + (hasVer(t.file) ? '?v=' + t.file.split('_v_').pop() : '?v=8ec1532b0a');
    const r = await page.evaluate(async (u) => {
      try {
        const res = await fetch(u, { credentials: 'include' });
        const b = new Uint8Array(await res.arrayBuffer());
        let s = ''; const CH = 0x8000;
        for (let i = 0; i < b.length; i += CH) s += String.fromCharCode.apply(null, b.subarray(i, i + CH));
        return { status: res.status, ct: res.headers.get('content-type') || '', b64: btoa(s) };
      } catch (e) { return { status: 0, err: String(e) }; }
    }, url).catch(e => ({ status: 0, err: String(e) }));

    if (r.status !== 200 || !r.b64) {
      bad++; manifest.items.push({ file: t.file, url, status: r.status, err: r.err || '' });
      console.log(`  FAIL ${r.status} ${t.file}`);
      continue;
    }
    const body = Buffer.from(r.b64, 'base64');
    if (!magicOk(t.file, body)) {
      bad++; manifest.items.push({ file: t.file, url, status: r.status, bytes: body.length, err: 'magic' });
      console.log(`  BAD  ${body.length}b magic: ${t.file}`);
      continue;
    }
    fs.writeFileSync(path.join(QDIR, t.file), body);
    const dest = path.join(CAPTURE, t.file);
    fs.copyFileSync(dest, path.join(QDIR, 'old__' + t.file));
    if (!argv.includes('--dry')) fs.writeFileSync(dest, body);
    ok++;
    manifest.items.push({ file: t.file, src: t.src, url, status: r.status, ct: r.ct, bytes: body.length });
    console.log(`  ok ${String(body.length).padStart(9)}  ${t.file}`);
  }

  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1));
  await browser.close();
  console.log(`\nselesai: ${ok} terpasang, ${bad} gagal dari ${ready.length}`);
})();
