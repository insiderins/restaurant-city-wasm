/* Klien RPC Restaurant City — tanda tangan X-RC-Firma.
 *
 * Dari recon (rc-recon/FINDINGS.md), installSigner() di bundle asli:
 *   seq = 0,1,2,…  (counter klien, per request POST ber-body)
 *   msg = String(seq) + "\n" + pathname
 *   mac = HMAC-SHA256(key, msg)          // WebCrypto crypto.subtle
 *   hdr = X-RC-Firma: "<seq>.<hex(mac)>"
 *
 * seq murni di klien → replay mungkin. Kunci TIDAK pernah ditulis di file ini;
 * diambil runtime dari `#rc-boot` (flashvars.pf_firma) atau dari argumen.
 * Body/response /g/rpc/cooking adalah biner (application/octet-stream), jadi
 * disimpan sebagai ArrayBuffer; pemecahannya milik caller.
 *
 * Default mode OFFLINE: kalau tidak ada kunci/sesi, semua call jatuh ke
 * penyimpanan lokal supaya engine tetap bisa dimainkan tanpa server.
 */
(() => {
  const enc = new TextEncoder();
  const hex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

  class RcRpc {
    constructor({ origin = '', keyHex = '', session = '', fetchImpl = null } = {}) {
      this.origin = origin.replace(/\/+$/, '');
      this.keyHex = keyHex;
      this.session = session;
      this.seq = 0;
      this.fetch = fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
      this.key = null;
      this.log = [];
      this.offline = !this.origin || !this.keyHex;
    }

    static fromBoot(doc = typeof document !== 'undefined' ? document : null) {
      const el = doc && doc.getElementById('rc-boot');
      if (!el) return new RcRpc();
      let cfg = {};
      try { cfg = JSON.parse(el.textContent || '{}'); } catch { return new RcRpc(); }
      const fv = cfg.flashvars || cfg;
      return new RcRpc({ origin: cfg.origin || '', keyHex: fv.pf_firma || '', session: fv.pf_session_id || '' });
    }

    async loadKey() {
      if (this.key) return this.key;
      if (!this.keyHex) throw new Error('rpc: pf_firma tidak ada');
      this.key = await crypto.subtle.importKey(
        'raw', Uint8Array.from(this.keyHex.match(/../g).map(h => parseInt(h, 16))),
        { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      return this.key;
    }

    /** Tanda tangan untuk satu path pada seq berikutnya. */
    async sign(pathname) {
      const seq = this.seq++;
      const key = await this.loadKey();
      const mac = await crypto.subtle.sign('HMAC', key, enc.encode(String(seq) + '\n' + pathname));
      return { seq, header: seq + '.' + hex(mac) };
    }

    /** POST biner bertanda tangan. Mengembalikan {status, bytes, ms, seq}. */
    async post(pathname, body, { contentType = 'application/octet-stream' } = {}) {
      const t0 = performance.now();
      if (this.offline) {
        const local = this.localCall(pathname, body);
        this.log.push({ path: pathname, seq: -1, status: 0, ms: 0, offline: true });
        return local;
      }
      const { seq, header } = await this.sign(pathname);
      const res = await this.fetch(this.origin + pathname, {
        method: 'POST',
        headers: {
          'content-type': contentType,
          'x-rc-firma': header,
          ...(this.session ? { cookie: this.session } : {}),
        },
        body,
        credentials: 'same-origin',
      });
      const bytes = await res.arrayBuffer();
      const out = { status: res.status, bytes, ms: performance.now() - t0, seq };
      this.log.push({ path: pathname, seq, status: res.status, ms: out.ms, len: bytes.byteLength });
      if (this.log.length > 200) this.log.shift();
      return out;
    }

    /* ---------- mode offline: state lokal, kontrak sama ---------- */
    localCall(pathname, body) {
      const key = 'rc-lite.rpc' + pathname;
      if (pathname === '/g/rpc/cooking') {
        let prev = null;
        try { prev = JSON.parse(localStorage.getItem(key) || 'null'); } catch {}
        const text = body instanceof ArrayBuffer || ArrayBuffer.isView(body)
          ? new TextDecoder().decode(body)
          : String(body ?? '');
        let ops = [];
        try { ops = JSON.parse(text); } catch {}
        const state = (prev && prev.state) || { user: 'local', restaurant: 'My Restaurant', coins: 1000, level: 1, seq: 0 };
        for (const op of Array.isArray(ops) ? ops : []) {
          if (op.op === 'saved' && op.data) Object.assign(state, op.data);
          if (op.op === 'coins' && Number.isFinite(op.value)) state.coins = op.value;
        }
        state.seq = (state.seq | 0) + 1;
        localStorage.setItem(key, JSON.stringify({ state, at: Date.now() }));
        const payload = JSON.stringify({ ok: true, offline: true, state });
        return { status: 200, bytes: new TextEncoder().encode(payload).buffer, ms: 0, seq: -1, offline: true };
      }
      return { status: 200, bytes: new ArrayBuffer(0), ms: 0, seq: -1, offline: true };
    }
  }

  /* RpcRequestManager asli punya 27 metode (FINDINGS.md). Ini yang dipakai UI. */
  const ACTIONS = {
    init: 0, commit: 0, getServerTime: 0, getUserProfile: 0, getAllFriends: 0,
    getFriendsDetails: 0, getCashBalance: 0, getPurchasableItems: 0, purchaseItem: 0,
    getHiredEmployees: 0, addHiredEmployees: 0, addFiredEmployees: 0, selectRecipe: 0,
    levelUp: 0, addPaidMeal: 0, plantSeed: 0, waterPlant: 0, harvestPlant: 0,
  };

  window.RcRpc = RcRpc;
  window.RC_RPC_ACTIONS = Object.keys(ACTIONS);
})();