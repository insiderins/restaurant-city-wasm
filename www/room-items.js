/* room-items.js — furnitur ruangan dirender dari sim.state.items.
 *
 * Alasan: sebelumnya scene.js menggambar 8 meja + 16 kursi + 3 kompor secara
 * hardcoded, sedangkan sim hanya punya 2 meja + 2 kursi + 1 kompor. Akibatnya
 * membeli furnitur tidak pernah terlihat, dan kursi yang dipakai pelanggan
 * (sim.seats) tidak sama dengan kursi di layar. Sekarang scene = base statis
 * (dinding + dekor) + furnitur dari gameplay, jadi beli -> taruh -> tampil.
 *
 * Proyeksi memakai rumus scene.js (T(gx,gy)=((gx-gy)*40,(gx+gy)*20)), ukuran
 * sprite diukur dari wasm lewat __rcBox (bukan tabel tebakan), dan footprint
 * diimpor dari sim.mjs supaya area gambar = area validasi simulasi.
 */
(function () {
  'use strict';
  let footprintFn = null;
  import('./sim.mjs').then((m) => { footprintFn = m.footprint; }).catch(() => {});

  const MB = new Map();          // cache [w,h] per kelas
  let lastSig = '';
  let lastText = '';
  let mode = 'idle';

  const w = () => window;
  const sim = () => window.RC_SIM && window.RC_SIM.sim;
  const items = () => (sim() && sim().state && sim().state.items) || [];
  const num = (n) => Math.round(n * 100) / 100;

  function boundsOf(cls) {
    if (MB.has(cls)) return MB.get(cls);
    let wh = [40, 40];
    try {
      const b = w().__rcBox(`${cls};0;0;1;1;0`);
      if (b && b[4] > 0) wh = [Math.max(1, b[2] - b[0]), Math.max(1, b[3] - b[1])];
    } catch (e) { /* kelas tidak dikenal -> ukuran default */ }
    MB.set(cls, wh);
    return wh;
  }

  function cellsOf(it) {
    if (!footprintFn) return [{ x: it.x, y: it.y }];
    try { return footprintFn(it); } catch (e) { return [{ x: it.x, y: it.y }]; }
  }

  /* satu baris scene untuk satu item: dasar sprite di tengah tile footprint */
  function lineFor(it) {
    const cells = cellsOf(it);
    const n = cells.length || 1;
    const ax = cells.reduce((s, c) => s + c.x, 0) / n;
    const ay = cells.reduce((s, c) => s + c.y, 0) / n;
    const [wpx, hpx] = boundsOf(it.name);
    const t = { x: (ax - ay) * 40, y: (ax + ay) * 20 };
    const flip = (it.rotation === 1 || it.rotation === 2) ? -1 : 1;
    const x = flip === 1 ? (t.x + 40 - wpx / 2) : (t.x + 40 + wpx / 2);
    const y = t.y + 32 - hpx;
    const depth = (ax + ay) * 100 + 30;
    const frame = /^Stove/i.test(it.name) ? 0 : null;
    return {
      cls: it.name, x, y, s: 1, flip, frame, depth,
      text: `${it.name};${num(x)};${num(y)};1;${flip}` + (frame === null ? '' : ';' + frame),
    };
  }

  function signature() {
    return items().map((i) => `${i.id}:${i.name}:${i.x},${i.y}:${i.rotation || 0}`).join('|');
  }

  function rebuild() {
    const R = w();
    if (!R.__rcSetScene || !R.__rcBox) return false;
    if (R.RC_MODE === 'outdoor') return false;
    const base = R.RC_SCENE_BASE || [];
    const lines = base.map((o) => ({
      cls: o.cls, x: o.x, y: o.y, s: o.s, flip: o.flip, frame: o.frame, depth: o.depth,
      text: `${o.cls};${num(o.x)};${num(o.y)};${o.s};${o.flip}` +
        (o.frame === null || o.frame === undefined ? '' : ';' + o.frame),
    }));
    for (const it of items()) if (it && it.name) lines.push(lineFor(it));
    lines.sort((a, b) => a.depth - b.depth);

    const text = lines.map((l) => l.text).join('\n');
    try {
      R.__rcSetScene(text);
    } catch (e) { return false; }
    R.RC_SCENE = lines;
    R.RC_SCENE_TEXT = text;
    lastText = text;
    lastSig = signature();
    mode = 'indoor';
    document.dispatchEvent(new CustomEvent('rc-room-items', {
      detail: { items: items().length, lines: lines.length },
    }));
    return true;
  }

  function stats() {
    return {
      mode,
      items: items().length,
      classes: [...new Set(items().map((i) => i.name))],
      lines: (w().RC_SCENE || []).length,
      baseLines: (w().RC_SCENE_BASE || []).length,
      sig: lastSig,
      applied: mode === 'indoor',
    };
  }

  /* tick ringan: bangun ulang saat item berubah, atau saat scene indoor kita
   * ditimpa (mis. kembali dari mode taman). Outdoor tidak diganggu. */
  function tick() {
    const R = w();
    if (!R.__rcSetScene) return;
    if (R.RC_MODE === 'outdoor') { mode = 'outdoor'; return; }
    const sig = signature();
    if ((sig !== lastSig || (mode !== 'indoor' && sig !== '')) || (mode === 'indoor' && R.RC_SCENE_TEXT !== lastText)) {
      rebuild();
    }
  }

  // event langsung dari alur beli/taruh/ambil supaya tidak menunggu tick
  for (const ev of ['rc-shop-place', 'rc-room-refresh', 'rc-sim-ready']) {
    document.addEventListener(ev, () => rebuild());
  }

  window.RC_ROOM = {
    rebuild,
    stats,
    get items() { return items(); },
  };
  Object.defineProperty(window, '__roomStats', { get: stats, configurable: true });

  setInterval(tick, 400);
  // percobaan pertama setelah runtime wasm siap (app.js memuat loop sinkron)
  let tries = 0;
  const ready = setInterval(() => {
    if (rebuild() || ++tries > 60) clearInterval(ready);
  }, 250);
})();
