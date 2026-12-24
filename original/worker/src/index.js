/**
 * rc-capture — Cloudflare Worker
 * 1) Proxy transparan lewat domain sendiri: login di domain ini, cookie disimpan otomatis ke KV.
 * 2) Halaman /__ui untuk menarik /play + seluruh aset klien game asli.
 *
 *   /__ui              halaman kontrol (isi cookie manual juga bisa)
 *   POST /api/save     {cookie} simpan sesi manual
 *   POST /api/capture  tarik /play + aset ke KV
 *   GET  /api/files    manifest
 *   GET  /api/raw?p=   isi satu file
 *   POST /api/clear    hapus sesi + bundle
 *   /*                 proxy transparan ke ORIGIN
 */
const ORIGIN = 'https://restaurantcity.fbgamesweb.com';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const J = (o, s = 200) => new Response(JSON.stringify(o, null, 1), {
  status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

const PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>RC capture</title><style>
body{margin:0;padding:24px auto;background:#0b1416;color:#e9e4d8;font:15px/1.55 ui-rounded,system-ui,sans-serif;max-width:840px;margin:auto}
h1{font-size:20px;margin:18px 0 2px}p{color:#9b948a;margin:6px 0}
a{color:#f2b544}code{background:#152426;padding:1px 5px;border-radius:5px;font-size:13px}
textarea{width:100%;height:100px;background:#132226;color:#e9e4d8;border:1px solid #2b3f42;border-radius:10px;padding:10px;font:12px/1.4 ui-monospace,monospace}
button{font:inherit;font-weight:700;padding:10px 16px;border-radius:10px;border:0;background:#ef6b52;color:#1a1113;cursor:pointer;margin:8px 6px 0 0}
button.alt{background:#22383b;color:#e9e4d8}button:disabled{opacity:.5}
pre{background:#132226;border:1px solid #2b3f42;border-radius:10px;padding:10px;overflow:auto;max-height:360px;font-size:12px}
.s{margin-top:20px;padding-top:14px;border-top:1px solid #223336}
</style>
<h1>Restaurant City · capture</h1>
<p>Origin memblokir request dari IP datacenter (Cloudflare bot-management), jadi Worker ini
tidak bisa menarik file sendiri — yang menarik adalah browser kamu yang sudah login.
Worker hanya menyimpan hasilnya. Proxy di domain ini tetap ada untuk keperluan lain,
tapi login lewat situ akan ditolak.</p>
<p>Login normal di <a href="${ORIGIN}/?login=1" target="_blank" rel="noreferrer">situs asli</a>,
lalu jalankan <code>snippet.js</code> di Console.</p>
<div class="s"><b>A. Taruh bundle di sini</b>
<p>Di tab game yang sudah login: DevTools → Console → tempel isi <code>rc-recon/snippet.js</code> → Enter.
Skrip mencetak <code>copied N files</code> ke clipboard. Tempel hasilnya di kotak bawah, lalu Simpan.</p>
<textarea id="bd" placeholder='{"__play.html":"<html>...","/ui/js/game.js":"..."}' style="height:130px"></textarea>
<button id="put">Simpan bundle</button></div>
<div class="s"><b>B. Sesi (opsional)</b>
<textarea id="ck" placeholder="__Host-rc_ses=...; __Host-rc_anon=..."></textarea>
<button id="save">Simpan sesi</button><button class="alt" id="cap">Tarik dari server</button><button class="alt" id="clr">Hapus</button></div>
<div class="s"><b>2. Hasil</b><pre id="out">—</pre></div>
<script>
const out=document.getElementById('out'),show=o=>out.textContent=typeof o==='string'?o:JSON.stringify(o,null,1);
const post=(u,b)=>fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b||{})}).then(r=>r.json());
document.getElementById('put').onclick=async()=>{const t=document.getElementById('bd').value.trim();if(!t)return show('kosong');let o;try{o=JSON.parse(t)}catch(e){return show('JSON tidak valid: '+e.message)}show('menyimpan '+Object.keys(o).length+' file...');show(await post('/api/put',{files:o}));};
document.getElementById('save').onclick=async()=>{const c=document.getElementById('ck').value.trim();if(!c)return show('cookie kosong');show('memeriksa...');show(await post('/api/save',{cookie:c}));};
document.getElementById('cap').onclick=async()=>{show('menarik /play + aset...');show(await post('/api/capture'));};
document.getElementById('clr').onclick=async()=>show(await post('/api/clear'));
fetch('/api/files').then(r=>r.json()).then(f=>{if(f.count)show(f)});
</script>`;

/* ---------- cookie jar in KV ---------- */
const parseCookies = s => {
  const m = {};
  (s || '').split(/;\s*/).forEach(p => {
    const i = p.indexOf('=');
    if (i > 0) m[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  });
  return m;
};
async function jar(env) { return parseCookies(await env.RC.get('cookie')); }
async function mergeJar(env, setCookieHeaders) {
  if (!setCookieHeaders || !setCookieHeaders.length) return;
  const cur = await jar(env);
  for (const sc of setCookieHeaders) {
    const first = sc.split(';')[0], i = first.indexOf('=');
    if (i < 0) continue;
    const n = first.slice(0, i).trim(), v = first.slice(i + 1).trim();
    if (/max-age=0/i.test(sc) || v === 'deleted') delete cur[n]; else cur[n] = v;
  }
  const s = Object.entries(cur).map(([k, v]) => k + '=' + v).join('; ');
  if (s) await env.RC.put('cookie', s);
}
const cookieHeader = m => Object.entries(m).map(([k, v]) => k + '=' + v).join('; ');

/* ---------- capture ---------- */
function collect(html) {
  const urls = new Set();
  const re = /<(?:script|link|img)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html))) {
    const u = m[1];
    if (!u || u.startsWith('data:') || u.startsWith('blob:')) continue;
    try { urls.add(new URL(u, ORIGIN + '/play').href); } catch (e) {}
  }
  return [...urls].filter(u => u.startsWith(ORIGIN));
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;

    if (p === '/__ui') return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

    if (p.startsWith('/api/')) {
      if (p === '/api/save' && req.method === 'POST') {
        const { cookie } = await req.json().catch(() => ({}));
        if (!cookie || cookie.length < 10) return J({ ok: false, error: 'cookie tidak valid' }, 400);
        const j = parseCookies(cookie);
        const r = await fetch(ORIGIN + '/_fb/estado.json?t=' + Date.now(), { headers: { cookie: cookieHeader(j), 'user-agent': UA } });
        if (!r.ok) return J({ ok: false, error: 'ditolak server asal (cookie salah / belum login)' }, 400);
        await env.RC.put('cookie', cookieHeader(j));
        return J({ ok: true, cookies: Object.keys(j) });
      }
      if (p === '/api/clear' && req.method === 'POST') {
        const list = await env.RC.list({ prefix: 'file:' });
        await Promise.all(list.keys.map(k => env.RC.delete(k.name)));
        for (const k of ['cookie', 'manifest']) await env.RC.delete(k);
        return J({ ok: true });
      }
      if (p === '/api/files') {
        return J((await env.RC.get('manifest', 'json')) || { count: 0, files: [] });
      }
      if (p === '/api/put' && req.method === 'POST') {
        const { files } = await req.json().catch(() => ({}));
        if (!files || typeof files !== 'object') return J({ ok: false, error: 'files kosong' }, 400);
        const list = await env.RC.list({ prefix: 'file:' });
        await Promise.all(list.keys.map(k => env.RC.delete(k.name)));
        const manifest = [];
        for (const [path, body] of Object.entries(files)) {
          if (typeof body !== 'string' || !body.length) continue;
          const key = path.slice(0, 200);
          await env.RC.put('file:' + key, body);
          await env.RC.put('ct:' + key, /\.js$/.test(key) ? 'text/javascript' : /\.css$/.test(key) ? 'text/css' : /\.json$/.test(key) ? 'application/json' : 'text/html; charset=utf-8');
          manifest.push({ path: key, bytes: body.length, type: 'text/plain' });
        }
        const out = { count: manifest.length, source: 'browser', captured: Date.now(), files: manifest };
        await env.RC.put('manifest', JSON.stringify(out));
        return J(out);
      }
      if (p === '/api/raw') {
        const key = url.searchParams.get('p') || '';
        const body = await env.RC.get('file:' + key, 'arrayBuffer');
        if (body === null) return new Response('not found', { status: 404 });
        const ct = (await env.RC.get('ct:' + key)) || 'application/octet-stream';
        return new Response(body, { headers: { 'content-type': ct, 'cache-control': 'no-store' } });
      }
      if (p === '/api/capture' && req.method === 'POST') {
        const m = await jar(env);
        if (!Object.keys(m).length) return J({ ok: false, error: 'belum ada sesi' }, 400);
        const ck = cookieHeader(m);
        const r = await fetch(ORIGIN + '/play', { headers: { cookie: ck, 'user-agent': UA, accept: 'text/html' }, redirect: 'manual' });
        if (r.status >= 300 && r.status < 400) {
          return J({ ok: false, error: 'sesi tidak valid: /play -> ' + r.headers.get('location') }, 400);
        }
        const html = await r.text();
        const assets = collect(html);
        const manifest = [{ path: '__play.html', bytes: html.length, type: 'text/html' }];
        await env.RC.put('file:__play.html', html);
        await env.RC.put('ct:__play.html', 'text/html; charset=utf-8');
        for (const u of assets.slice(0, 60)) {
          const res = await fetch(u, { headers: { cookie: ck, 'user-agent': UA, referer: ORIGIN + '/play' } });
          if (!res.ok) continue;
          const buf = await res.arrayBuffer();
          if (!buf.byteLength || buf.byteLength > 4 * 1024 * 1024) continue;
          const nu = new URL(u), key = nu.pathname + nu.search;
          const ct = res.headers.get('content-type') || 'application/octet-stream';
          await env.RC.put('file:' + key, buf);
          await env.RC.put('ct:' + key, ct);
          manifest.push({ path: key, bytes: buf.byteLength, type: ct });
        }
        const out = { count: manifest.length, origin: ORIGIN, captured: Date.now(), files: manifest };
        await env.RC.put('manifest', JSON.stringify(out));
        return J(out);
      }
      return new Response('not found', { status: 404 });
    }

    /* ---------- transparent proxy (terbatas path klien asli) ---------- */
    // Root `/` sekarang milik game remake (lihat [assets] di wrangler.toml).
    const PROXY_RE = /^\/(play|_fb\/|ui\/|crossdomain\.xml|favicon\.ico)/;
    if (!PROXY_RE.test(p)) return new Response('not found', { status: 404 });

    const target = ORIGIN + p + url.search;
    const h = new Headers(req.headers);
    h.delete('host'); h.delete('cf-connecting-ip'); h.delete('cf-ipcountry');
    h.set('host', new URL(ORIGIN).host);
    const m = await jar(env);
    if (Object.keys(m).length) h.set('cookie', cookieHeader(m));
    const init = { method: req.method, headers: h, redirect: 'manual' };
    if (req.method !== 'GET' && req.method !== 'HEAD') init.body = await req.arrayBuffer();

    let res;
    try { res = await fetch(target, init); }
    catch (e) { return new Response('proxy error: ' + e.message, { status: 502 }); }

    await mergeJar(env, res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean));

    const out = new Headers(res.headers);
    out.delete('set-cookie');
    out.delete('content-security-policy-report-only');
    out.delete('strict-transport-security');
    out.delete('cf-cache-status');
    out.delete('report-to'); out.delete('nel');
    return new Response(res.body, { status: res.status, headers: out });
  },
};
