/* Uji klien RPC (www/rpc.js) tanpa server: mode offline + tanda tangan HMAC.
 * node tools/rpccheck.cjs → RPC PASS
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.env.URL || 'http://127.0.0.1:8973/';

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true });
  const p = await b.newPage({ viewport: { width: 900, height: 700 } });
  const bad = [];
  p.on('pageerror', e => bad.push(String(e).slice(0, 160)));
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });

  const r = await p.evaluate(async () => {
    const out = {};
    // 1) offline: tanpa key/origin semua call sukses lokal
    const off = new window.RcRpc();
    out.offlineDefault = off.offline;
    const res = await off.post('/g/rpc/cooking', new TextEncoder().encode(
      JSON.stringify([{ op: 'saved', data: { coins: 777 } }])).buffer);
    out.offlineStatus = res.status;
    const st = JSON.parse(new TextDecoder().decode(res.bytes));
    out.offlineCoins = st.state.coins;
    out.offlineNoNetwork = res.offline === true;

    // 2) seq naik per request dan header berbentuk "<seq>.<hex64>"
    const signed = new window.RcRpc({ origin: 'https://example.invalid', keyHex: 'ab'.repeat(32) });
    const a = await signed.sign('/g/rpc/cooking');
    const c = await signed.sign('/g/rpc/cooking');
    out.headers = [a.header, c.header];
    out.seq = [a.seq, c.seq];
    out.shape = /^\d+\.[0-9a-f]{64}$/.test(a.header);
    // 3) MAC berbeda untuk path berbeda pada seq sama
    const d = new window.RcRpc({ origin: 'https://x.invalid', keyHex: 'ab'.repeat(32) });
    const p1 = await d.sign('/g/rpc/cooking');
    const d2 = new window.RcRpc({ origin: 'https://x.invalid', keyHex: 'ab'.repeat(32) });
    const p2 = await d2.sign('/g/rpc/billing');
    out.diffByPath = p1.header !== p2.header;
    out.actions = (window.RC_RPC_ACTIONS || []).length;
    return out;
  });

  await b.close();
  console.log(JSON.stringify({ ...r, errors: bad.slice(0, 3) }));
  const ok = r.offlineDefault && r.offlineStatus === 200 && r.offlineCoins === 777
    && r.offlineNoNetwork && r.seq[0] === 0 && r.seq[1] === 1 && r.shape
    && r.diffByPath && r.actions > 10 && bad.length === 0;
  if (!ok) { console.error('RPC FAIL'); process.exit(1); }
  console.log('RPC PASS ' + JSON.stringify({ seq: r.seq, actions: r.actions }));
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
