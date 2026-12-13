/* www/asset-gallery.js — galeri 2476 kelas aset Restaurant City (rc-lite-wasm)
 *
 * Panel pencarian/filter/animasi seluruh kelas dari 6 library SWF yang sudah
 * diekstrak ke catalog.json. Semua thumbnail dirender lewat jalur yang sama
 * dengan scene game: `__rcBox` (bbox + jumlah triangle hasil wasm) lalu
 * `__rcAtlas` (render atlas 4x4 tile 128px, readback RGBA).
 *
 * Catatan performa (terukur di mesin ini):
 *   - muat 6 library (`__rcAddPack` + `__rcAddLib`)  ~10 s  -> jangan bloking
 *   - satu panggilan `__rcAtlas` (1 tile / 512 px)     ~90 ms
 *   - satu panggilan `__rcAtlas` (16 tile / 512 px)   ~130 ms -> batch 16
 *   - satu panggilan `__rcBox`                       0.15 ms  -> probe murah
 * Karena itu thumbnail dirender lazy (IntersectionObserver) per batch 16, dan
 * `stats()` mengambil angka katalog langsung supaya deterministik sejak awal.
 */
(function () {
  'use strict';

  const LIBS = ['avatar_asset', 'game_asset', 'indoor_asset', 'ingredient_asset', 'outdoor_asset', 'perk_asset'];
  const LIB_CN = {
    avatar_asset: 'Avatar', game_asset: 'Game', indoor_asset: 'Indoor',
    ingredient_asset: 'Ingredient', outdoor_asset: 'Outdoor', perk_asset: 'Perk'
  };
  const TILE = 128, COLS = 4, ATLAS = TILE * COLS, THUMB = 56, PAGE = 120, BATCH = COLS * COLS;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const S = {
    cat: null, entries: [], byName: new Map(), reg: null,
    libsReady: false, libsErr: null, libsPromise: null,
    pending: [], pumping: false, obs: null,
    rendered: 0, probed: 0, blank: 0, resolved: 0,
    filter: { q: '', lib: '', mode: '' }, shown: 0,
    open: false, built: false, view: null, playing: null,
    catPromise: null, probePromise: null
  };

  /* ---------------------------------------------------------------- utilitas */

  function find(name) {
    if (!name) return null;
    const s = String(name);
    if (S.byName.has(s)) return S.byName.get(s);
    const i = s.indexOf(':');
    if (i > 0) return S.byName.get(s.slice(i + 1)) || null;
    return null;
  }

  function apiReady() {
    return typeof window.__rcAtlas === 'function' && typeof window.__rcBox === 'function';
  }

  async function waitApi(limit) {
    for (let i = 0; i < (limit || 300); i++) {
      if (apiReady()) return true;
      await sleep(50);
    }
    return false;
  }

  function boxOf(key, frame) {
    const b = window.__rcBox(`${key};0;0;1;1;${frame | 0}`);
    if (!b) return { x0: 0, y0: 0, x1: 0, y1: 0, tris: 0 };
    return { x0: b[0], y0: b[1], x1: b[2], y1: b[3], tris: b[4] | 0 };
  }

  // Penempatan tile: sama persis dengan www/catalog.js — pakai bbox hasil wasm
  // (bukan bbox katalog Python) lalu pusatkan di tile.
  function place(box, size, pad) {
    const bw = Math.max(0, box.x1 - box.x0), bh = Math.max(0, box.y1 - box.y0);
    const inner = Math.max(8, size - (pad == null ? 10 : pad) * 2);
    if (!(bw > 0 && bh > 0)) return { s: 1, bx: size / 2, by: size / 2 };
    const s = Math.min(inner / bw, inner / bh, 4);
    return { s, bx: (size - bw * s) / 2 - box.x0 * s, by: (size - bh * s) / 2 - box.y0 * s };
  }

  function drawFromPx(px, size, cv) {
    if (!px || px.length !== size * size * 4) return 0;
    const g = cv.getContext('2d');
    const img = g.createImageData(size, size);
    img.data.set(px);
    g.putImageData(img, 0, 0);
    let n = 0;
    for (let i = 3; i < img.data.length; i += 4) if (img.data[i] > 8) n++;
    return n;
  }

  // Render 1 kelas jadi canvas `size`x`size` pada frame tertentu.
  function renderFrame(e, frame, size) {
    const pad = Math.max(4, Math.round(size * 0.06));
    const f = Math.max(0, Math.min((e.frames || 1) - 1, frame | 0));
    const box = boxOf(e.key, f);
    const P = place(box, size, pad);
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    if (box.tris <= 0) return { cv, px: 0, tris: 0 };
    const line = `${e.key};${P.bx.toFixed(2)};${P.by.toFixed(2)};${P.s.toFixed(4)};1;${f}`;
    const px = window.__rcAtlas(line, size);
    return { cv, px: drawFromPx(px, size, cv), tris: box.tris };
  }

  /* --------------------------------------------------------------- katalog */

  function ensureCatalog() {
    if (S.catPromise) return S.catPromise;
    S.catPromise = (async () => {
      let data = null;
      try {
        const res = await fetch(`assets/catalog.json?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) data = await res.json();
      } catch (err) { /* jatuh ke bawah */ }
      if (!data) { S.cat = null; return null; }
      S.cat = data;
      const libs = data.libs || {};
      const entries = [];
      for (const lib of Object.keys(libs)) {
        const cls = (libs[lib] && libs[lib].classes) || [];
        for (const c of cls) {
          const e = {
            lib, name: c.name, full: `${lib}:${c.name}`, kind: c.kind,
            w: c.w, h: c.h, frames: c.frames || 1, textOnly: !!c.textOnly,
            textEmpty: !!c.textEmpty, tag: c.tag || 'other',
            key: null, tris: -1, box: null, blank: false, cv: null,
            haveThumb: false, step: 0, card: null, el: null
          };
          entries.push(e);
          if (!S.byName.has(`${lib}:${c.name}`)) S.byName.set(`${lib}:${c.name}`, e);
          if (!S.byName.has(c.name)) S.byName.set(c.name, e);
        }
      }
      S.entries = entries;
      return data;
    })();
    return S.catPromise;
  }

  function ensureLibs() {
    if (S.libsPromise) return S.libsPromise;
    S.libsPromise = (async () => {
      const ok = await waitApi(400);
      if (!ok) { S.libsErr = 'runtime wasm (__rcAtlas) tidak tersedia'; return; }
      for (let i = 0; i < LIBS.length; i++) {
        const lib = LIBS[i];
        setStatus(`memuat ${LIB_CN[lib] || lib}… (${i + 1}/${LIBS.length})`);
        try { if (window.__rcAddPack) await window.__rcAddPack(lib); } catch (err) { /* pack opsional */ }
        try { if (window.__rcAddLib) await window.__rcAddLib(lib); } catch (err) { console.warn('gagal muat', lib, err); }
        if (S.built) paintStatus();
      }
      // `__rcClassList()` mengembalikan nama polos tanpa namespace library.
      let lines = [];
      try { lines = (window.__rcClassList() || '').trim().split('\n'); } catch (err) { lines = []; }
      S.reg = new Set(lines.map((l) => l.split('\t')[0]).filter(Boolean));
      S.resolved = 0;
      for (const e of S.entries) {
        e.key = S.reg.has(e.full) ? e.full : (S.reg.has(e.name) ? e.name : null);
        if (e.key) S.resolved++;
      }
      S.libsReady = true;
      if (S.built) { paintStatus(); paintFooter(); refreshCards(); }
      S.probePromise = probeBlank();
    })();
    return S.libsPromise;
  }

  // Probe kosong: kelas tanpa triangle di wasm (atau semua frame-nya kosong)
  // dihitung "kerangka kosong". Chunk ~200 kelas + setTimeout(0) supaya UI
  // tidak membeku (total ~0.4 s untuk 2476 kelas).
  function probeBlank() {
    return (async () => {
      const list = S.entries;
      let i = 0;
      while (i < list.length) {
        const end = Math.min(list.length, i + 200);
        for (; i < end; i++) {
          const e = list[i];
          S.probed++;
          if (!e.key) { e.tris = 0; e.blank = true; S.blank++; continue; }
          let box = boxOf(e.key, 0);
          if (!(box.tris > 0) && e.frames > 1) {
            const lim = Math.min(e.frames, 16);
            for (let f = 0; f < lim; f++) {
              const b2 = boxOf(e.key, f);
              if (b2.tris > 0) { box = b2; e.step = f; break; }
            }
          }
          e.tris = box.tris;
          e.box = box;
          if (!(box.tris > 0)) { e.blank = true; S.blank++; }
        }
        paintFooter();
        paintStatus();
        await sleep(0);
      }
      // probe selesai: status harus berubah dari "ukur NN%" menjadi jumlah kelas
      paintStatus();
      paintFooter();
      refreshCards();
    })();
  }

  /* ------------------------------------------------------------------- API */

  function list(filter) {
    const f = filter || {};
    const q = String(f.q || '').trim().toLowerCase();
    const lib = f.lib || '';
    const mode = f.mode || '';
    const out = [];
    for (const e of S.entries) {
      if (lib && e.lib !== lib) continue;
      if (mode === 'anim' && !(e.frames > 1)) continue;
      if (mode === 'statis' && e.frames > 1) continue;
      if (q && e.name.toLowerCase().indexOf(q) < 0) continue;
      out.push({ lib: e.lib, name: e.name, frames: e.frames, w: e.w, h: e.h });
    }
    return out;
  }

  function currentFrame(e) {
    if (S.playing && S.playing.name === e.name) return S.playing.frame;
    return e.step || 0;
  }

  function render(name, size) {
    const e = find(name);
    if (!e || !e.key || !apiReady()) return '';
    const sz = Math.max(32, Math.min(512, (size | 0) || 128));
    const r = renderFrame(e, currentFrame(e), sz);
    if (!r.px) return '';
    return r.cv.toDataURL('image/png');
  }

  function tick() {
    const st = S.playing;
    if (!st) return;
    const e = st.entry;
    st.frame = (st.frame + 1) % Math.max(1, e.frames);
    e.step = st.frame;
    if (e.card && e.card.cv) {
      const r = renderFrame(e, st.frame, TILE);
      if (r.px) {
        const g = e.card.cv.getContext('2d');
        g.clearRect(0, 0, THUMB, THUMB);
        g.drawImage(r.cv, 0, 0, THUMB, THUMB);
        if (!e.haveThumb) { e.haveThumb = true; S.rendered++; }
      }
      e.card.frames.textContent = `${st.frame + 1}/${e.frames}f`;
    }
    if (S.view && S.view.entry === e && S.view.cv) drawPreviewView();
  }

  function play(name) {
    const e = find(name);
    if (!e || !e.key || !(e.frames > 1)) return false;
    pause();
    S.playing = { name: e.name, entry: e, frame: currentFrame(e), timer: 0 };
    S.playing.timer = setInterval(tick, 140);
    S.view = S.view || { entry: null, cv: null, slider: null };
    if (S.view.entry !== e) showDetail(e);
    return true;
  }

  function pause() {
    if (!S.playing) return false;
    clearInterval(S.playing.timer);
    S.playing = null;
    return true;
  }

  function stats() {
    const byLib = {}, animatedByLib = {};
    let total = 0, animated = 0, textOnly = 0;
    for (const lib of LIBS) { byLib[lib] = 0; animatedByLib[lib] = 0; }
    if (S.cat && S.cat.libs) {
      for (const lib of Object.keys(S.cat.libs)) {
        const cls = (S.cat.libs[lib] && S.cat.libs[lib].classes) || [];
        byLib[lib] = cls.length; total += cls.length;
      }
    }
    for (const e of S.entries) {
      if (e.frames > 1) { animated++; if (animatedByLib[e.lib] != null) animatedByLib[e.lib]++; }
      if (e.textOnly) textOnly++;
    }
    return {
      total: total || (S.cat && S.cat.total) || 0,
      byLib, animated, animatedByLib, textOnly,
      blank: S.blank, probed: S.probed, rendered: S.rendered,
      resolved: S.resolved, libsReady: S.libsReady, keyed: S.resolved
    };
  }

  /* ----------------------------------------------------------------- panel */

  const CSS = `
  #rcg-panel{position:fixed;right:18px;top:70px;bottom:18px;width:392px;z-index:41;display:none;
    flex-direction:column;background:rgba(18,22,30,.97);color:#e6ebf4;border:1px solid #2b3444;
    border-radius:14px;box-shadow:0 18px 48px rgba(0,0,0,.55);font:13px/1.45 system-ui,-apple-system,sans-serif;overflow:hidden}
  #rcg-panel.on{display:flex}
  .rcg-head{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #2b3444;background:rgba(255,255,255,.03)}
  .rcg-head b{font-size:13px;letter-spacing:.2px}
  .rcg-head small{margin-left:auto;color:#8c98ab;font-size:11px}
  .rcg-x{border:0;background:transparent;color:#8c98ab;font-size:16px;cursor:pointer;padding:0 4px}
  .rcg-x:hover{color:#fff}
  .rcg-ctrl{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:8px 12px;border-bottom:1px solid #232b38}
  .rcg-ctrl input,.rcg-ctrl select{background:#0f131a;border:1px solid #2b3444;color:#e6ebf4;
    border-radius:8px;padding:6px 8px;font:12px system-ui,sans-serif;min-width:0}
  .rcg-ctrl input:focus,.rcg-ctrl select:focus{outline:none;border-color:#4a7ec8}
  .rcg-ctrl .rcg-q{grid-column:1/-1}
  .rcg-body{flex:1;overflow:auto;padding:8px}
  .rcg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:6px}
  .rcg-card{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;
    padding:5px 3px;border:1px solid #232b38;border-radius:9px;background:rgba(255,255,255,.02);cursor:pointer}
  .rcg-card:hover{border-color:#4a7ec8;background:rgba(74,126,200,.12)}
  .rcg-card canvas{width:${THUMB}px;height:${THUMB}px;background:#0b0e13;border-radius:5px;display:block}
  .rcg-card b{font-size:9px;font-weight:600;color:#cfd8e6;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center}
  .rcg-card i{font-size:8px;font-style:normal;color:#6f7d92}
  .rcg-card em{position:absolute;top:3px;right:3px;font-style:normal;font-size:8px;padding:0 3px;border-radius:4px;
    background:rgba(0,0,0,.6);color:#8ea4c4}
  .rcg-card em.anim{color:#6ad0a0}
  .rcg-card em.kosong{color:#e0a24a}
  .rcg-more{display:block;width:100%;margin:8px 0 4px;padding:7px;border-radius:9px;border:1px solid #2b3444;
    background:#161b24;color:#cfd8e6;font:12px system-ui,sans-serif;cursor:pointer}
  .rcg-more:hover{border-color:#4a7ec8}
  .rcg-empty{padding:22px 10px;text-align:center;color:#6f7d92;font-size:12px}
  .rcg-foot{border-top:1px solid #2b3444;padding:7px 12px;font-size:11px;color:#8c98ab;display:flex;gap:10px;flex-wrap:wrap}
  .rcg-detail{border:1px solid #2b3444;border-radius:10px;padding:8px;margin-bottom:8px;background:rgba(74,126,200,.07)}
  .rcg-detail h4{margin:0 0 6px;font-size:12px;color:#e6ebf4;word-break:break-all}
  .rcg-detail .rcg-row{display:flex;gap:8px;align-items:center}
  .rcg-detail canvas{width:150px;height:150px;background:#0b0e13;border-radius:8px;flex:0 0 auto}
  .rcg-detail .rcg-meta{font-size:11px;color:#8c98ab;min-width:0}
  .rcg-detail .rcg-meta code{color:#9dc4ff;font-size:10px}
  .rcg-detail input[type=range]{width:100%;margin:7px 0 0}
  .rcg-detail .rcg-btns{display:flex;gap:6px;margin-top:6px}
  .rcg-detail .rcg-btns button{flex:1;padding:4px 0;border-radius:7px;border:1px solid #2b3444;background:#161b24;
    color:#cfd8e6;font:11px system-ui,sans-serif;cursor:pointer}
  .rcg-detail .rcg-btns button:hover{border-color:#4a7ec8}
  `;

  let el = null, bodyEl = null, gridEl = null, statEl = null, footEl = null;
  let qEl = null, libEl = null, modeEl = null, moreEl = null, detailEl = null, statusEl = null;

  function style() {
    if (document.getElementById('rcg-style')) return;
    const s = document.createElement('style');
    s.id = 'rcg-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function build() {
    if (S.built) return;
    style();
    el = document.createElement('div');
    el.id = 'rcg-panel';
    el.innerHTML = `
      <div class="rcg-head"><b>Galeri Aset</b><small class="rcg-status">memuat…</small>
        <button class="rcg-x" title="tutup">✕</button></div>
      <div class="rcg-ctrl">
        <input class="rcg-q" type="search" placeholder="cari nama kelas (mis. chair)" autocomplete="off">
        <select class="rcg-lib"><option value="">semua library</option></select>
        <select class="rcg-mode">
          <option value="">semua</option><option value="anim">animasi</option><option value="statis">statis</option>
        </select>
      </div>
      <div class="rcg-body"><div class="rcg-detail" style="display:none"></div><div class="rcg-grid"></div></div>
      <div class="rcg-foot"><span class="rcg-foot-txt">…</span></div>`;
    document.body.appendChild(el);
    bodyEl = el.querySelector('.rcg-body');
    gridEl = el.querySelector('.rcg-grid');
    statEl = el.querySelector('.rcg-status');
    footEl = el.querySelector('.rcg-foot-txt');
    detailEl = el.querySelector('.rcg-detail');
    qEl = el.querySelector('.rcg-q');
    libEl = el.querySelector('.rcg-lib');
    modeEl = el.querySelector('.rcg-mode');
    for (const lib of LIBS) {
      const o = document.createElement('option');
      o.value = lib; o.textContent = `${LIB_CN[lib] || lib}`;
      libEl.appendChild(o);
    }
    el.querySelector('.rcg-x').onclick = () => close();
    let timer = 0;
    qEl.oninput = () => { clearTimeout(timer); timer = setTimeout(applyFilter, 120); };
    libEl.onchange = applyFilter;
    modeEl.onchange = applyFilter;
    S.built = true;
  }

  function setStatus(t) { if (statEl) statEl.textContent = t; }
  function paintStatus() {
    if (!statEl) return;
    if (S.libsErr) { statEl.textContent = 'runtime tidak siap'; return; }
    if (!S.libsReady) { statEl.textContent = `memuat library… ${S.rendered ? '' : ''}`; return; }
    const pct = S.entries.length ? Math.round((S.probed / S.entries.length) * 100) : 0;
    statEl.textContent = S.probed < S.entries.length ? `ukur ${pct}%` : `${S.entries.length} kelas`;
  }

  function paintFooter() {
    if (!S.built) return;
    const st = stats();
    const vis = list(S.filter).length;
    footEl.textContent = `${vis} tampil · ${st.total} kelas · ${st.animated} animasi · ` +
      `ter-render ${st.rendered} · kosong ${st.blank}`;
  }

  function applyFilter() {
    S.filter.q = qEl.value;
    S.filter.lib = libEl.value;
    S.filter.mode = modeEl.value;
    S.shown = 0;
    paintGrid();
  }

  function paintGrid() {
    if (!S.built) return;
    const res = list(S.filter);
    gridEl.textContent = '';
    S.shown = Math.min(PAGE, res.length);
    if (!res.length) {
      const d = document.createElement('div');
      d.className = 'rcg-empty';
      d.textContent = S.filter.q ? `tidak ada kelas cocok “${S.filter.q}”` : 'tidak ada kelas';
      gridEl.appendChild(d);
      moreEl = null;
      paintFooter();
      return;
    }
    for (let i = 0; i < S.shown; i++) gridEl.appendChild(makeCard(find(`${res[i].lib}:${res[i].name}`) || find(res[i].name)));
    moreEl = null;
    if (S.shown < res.length) appendMore(res.length);
    paintFooter();
  }

  function appendMore(total) {
    const b = document.createElement('button');
    b.className = 'rcg-more';
    b.textContent = `muat ${Math.min(PAGE, total - S.shown)} lagi (${S.shown}/${total})`;
    b.onclick = () => {
      const res = list(S.filter);
      const from = S.shown;
      S.shown = Math.min(total, from + PAGE);
      b.remove();
      const frag = document.createDocumentFragment();
      for (let i = from; i < S.shown; i++) frag.appendChild(makeCard(find(`${res[i].lib}:${res[i].name}`) || find(res[i].name)));
      gridEl.appendChild(frag);
      if (S.shown < res.length) appendMore(res.length);
      paintFooter();
    };
    gridEl.appendChild(b);
    moreEl = b;
  }

  function makeCard(e) {
    if (!e) return document.createElement('div');
    const d = document.createElement('div');
    d.className = 'rcg-card';
    const cv = document.createElement('canvas');
    cv.width = cv.height = THUMB;
    const b = document.createElement('b');
    b.textContent = e.name;
    const i = document.createElement('i');
    i.textContent = `${LIB_CN[e.lib] || e.lib}${e.frames > 1 ? ' · ' + e.frames + 'f' : ''}`;
    const em = document.createElement('em');
    if (e.frames > 1) { em.className = 'anim'; em.textContent = 'anim'; }
    else if (e.textOnly) { em.textContent = 'teks'; }
    d.append(cv, b, i);
    if (em.textContent) d.appendChild(em);
    d.title = `${e.full}\n${e.frames} frame · ${e.tag} · ${Math.round(e.w)}×${Math.round(e.h)}px`;
    e.card = { el: d, cv, frames: i };
    d.onclick = () => showDetail(e);
    observe(e, d, em, cv);
    return d;
  }

  function observe(e, d, em, cv) {
    if (e.cv) { cv.getContext('2d').drawImage(e.cv, 0, 0, THUMB, THUMB); markBlank(e, em); return; }
    if (!S.obs) {
      S.obs = new IntersectionObserver((items) => {
        for (const it of items) {
          if (!it.isIntersecting) continue;
          S.obs.unobserve(it.target);
          const card = it.target._rcg;
          if (card) queue(card);
        }
        pump();
      }, { root: bodyEl, rootMargin: '160px' });
    }
    d._rcg = e;
    S.obs.observe(d);
  }

  function markBlank(e, em) {
    if (!em || !e.blank) return;
    em.className = 'kosong';
    em.textContent = 'kosong';
  }

  function refreshCards() {
    if (!S.built) return;
    for (const e of S.entries) if (e.card) markBlank(e, e.card.el.querySelector('em'));
    paintGrid();
  }

  function queue(e) {
    if (!e || e.cv || !e.key) return;
    if (S.pending.indexOf(e) < 0) S.pending.push(e);
  }

  // Batch 16 kelas per panggilan `__rcAtlas` (biaya ~130 ms) — antrean dipompa
  // satu batch per giliran supaya scene game tetap sempat repaint.
  async function pump() {
    if (S.pumping) return;
    S.pumping = true;
    try {
      while (S.pending.length) {
        const batch = [];
        while (S.pending.length && batch.length < BATCH) {
          const e = S.pending.shift();
          if (!e.cv && e.key) batch.push(e);
        }
        if (!batch.length) break;
        await sleep(0);
        renderBatch(batch);
        S.rendered += batch.filter((e) => e.cv).length;
        if (S.built) paintFooter();
      }
    } finally { S.pumping = false; }
  }

  function renderBatch(batch) {
    const lines = [];
    const pos = [];
    for (let i = 0; i < batch.length; i++) {
      const e = batch[i];
      const box = e.box && e.box.tris > 0 ? e.box : boxOf(e.key, 0);
      e.box = box;
      const col = i % COLS, row = (i / COLS) | 0;
      const tx = col * TILE, ty = row * TILE;
      const bw = Math.max(0, box.x1 - box.x0), bh = Math.max(0, box.y1 - box.y0);
      const inner = TILE - 14;
      let s = 1, bx = tx + TILE / 2, by = ty + TILE / 2;
      if (bw > 0 && bh > 0) {
        s = Math.min(inner / bw, inner / bh, 3);
        bx = tx + (TILE - bw * s) / 2 - box.x0 * s;
        by = ty + (TILE - bh * s) / 2 - box.y0 * s;
      }
      pos.push({ bx, by, s, tx, ty });
      const f = Math.min(e.frames - 1, e.step || 0);
      lines.push(`${e.key};${bx.toFixed(2)};${by.toFixed(2)};${s.toFixed(4)};1;${f}`);
    }
    while (lines.length < BATCH) lines.push('__kosong__;0;0;1;1');
    const px = window.__rcAtlas(lines.join('\n'), ATLAS);
    if (!px) return;
    for (let i = 0; i < batch.length; i++) {
      const e = batch[i];
      const cv = document.createElement('canvas');
      cv.width = cv.height = TILE;
      const g = cv.getContext('2d');
      const img = g.createImageData(TILE, TILE);
      const col = i % COLS, row = (i / COLS) | 0;
      for (let y = 0; y < TILE; y++) {
        const s0 = ((row * TILE + y) * ATLAS + col * TILE) * 4;
        img.data.set(px.subarray(s0, s0 + TILE * 4), y * TILE * 4);
      }
      g.putImageData(img, 0, 0);
      let n = 0;
      for (let k = 3; k < img.data.length; k += 4) if (img.data[k] > 8) n++;
      if (!n && !e.textOnly) { e.blank = true; }
      e.cv = cv;
      e.haveThumb = true;
      if (e.card && e.card.cv) {
        const cg = e.card.cv.getContext('2d');
        cg.clearRect(0, 0, THUMB, THUMB);
        cg.drawImage(cv, 0, 0, THUMB, THUMB);
        const em = e.card.el.querySelector('em');
        if (e.blank && em) { em.className = 'kosong'; em.textContent = 'kosong'; }
      }
    }
  }

  /* ---------------------------------------------------------------- detail */

  function showDetail(e) {
    if (!e) return;
    if (!S.built) build();
    if (!S.open) openPanel();
    S.view = { entry: e, cv: null, slider: null };
    if (S.playing && S.playing.name !== e.name) pause();
    detailEl.style.display = 'block';
    drawPreviewView();
    bodyEl.scrollTop = 0;
  }

  function drawPreviewView() {
    const v = S.view;
    if (!v || !v.entry) return;
    const e = v.entry;
    const playing = !!(S.playing && S.playing.name === e.name);
    const f = currentFrame(e);
    if (!v.cv) {
      detailEl.innerHTML = `
        <h4></h4>
        <div class="rcg-row"><canvas width="150" height="150"></canvas>
          <div class="rcg-meta"></div></div>
        <input type="range" class="rcg-range" min="0" max="0" value="0">
        <div class="rcg-btns">
          <button class="rcg-prev">◀ frame</button>
          <button class="rcg-play"></button>
          <button class="rcg-next">frame ▶</button>
        </div>`;
      v.cv = detailEl.querySelector('canvas');
      v.slider = detailEl.querySelector('.rcg-range');
      detailEl.querySelector('h4').textContent = e.name;
      detailEl.querySelector('.rcg-meta').innerHTML =
        `<code>${e.lib}</code><br>${e.frames} frame · ${e.tag}<br>` +
        `${Math.round(e.w)}×${Math.round(e.h)} px<br>${e.key ? 'terdaftar di wasm' : 'tidak terdaftar'}<br>` +
        `${e.tris > 0 ? e.tris + ' triangle' : (e.blank ? 'tanpa geometri' : 'belum diukur')}`;
      v.slider.max = String(Math.max(0, e.frames - 1));
      v.slider.oninput = () => {
        pause();
        e.step = parseInt(v.slider.value, 10) || 0;
        drawPreviewView();
      };
      detailEl.querySelector('.rcg-prev').onclick = () => {
        pause(); e.step = (currentFrame(e) - 1 + e.frames) % e.frames; drawPreviewView();
      };
      detailEl.querySelector('.rcg-next').onclick = () => {
        pause(); e.step = (currentFrame(e) + 1) % e.frames; drawPreviewView();
      };
      detailEl.querySelector('.rcg-play').onclick = () => {
        if (S.playing && S.playing.name === e.name) pause(); else play(e.name);
        syncPlayBtn();
        drawPreviewView();
      };
    }
    if (e.frames <= 1) { v.slider.style.display = 'none'; detailEl.querySelector('.rcg-play').disabled = true; }
    else { v.slider.style.display = 'block'; detailEl.querySelector('.rcg-play').disabled = false; }
    v.slider.value = String(f);
    const r = e.key ? renderFrame(e, f, 150) : null;
    const g = v.cv.getContext('2d');
    g.clearRect(0, 0, 150, 150);
    g.fillStyle = '#0b0e13'; g.fillRect(0, 0, 150, 150);
    if (r && r.px) g.drawImage(r.cv, 0, 0);
    else {
      g.fillStyle = '#6f7d92';
      g.font = '11px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText(e.key ? 'tanpa geometri' : 'tidak terdaftar', 75, 76);
    }
    v.slider.title = `frame ${f + 1}/${e.frames}`;
    syncPlayBtn();
  }

  function syncPlayBtn() {
    if (!S.built || !detailEl) return;
    const btn = detailEl.querySelector('.rcg-play');
    if (!btn) return;
    const e = S.view && S.view.entry;
    const on = !!(e && S.playing && S.playing.name === e.name);
    btn.textContent = on ? '❚❚ pause' : '▶ play';
  }

  /* ------------------------------------------------------------- open/close */

  async function open() {
    build();
    S.open = true;
    el.classList.add('on');
    await ensureCatalog();
    paintStatus();
    paintGrid();
    ensureLibs();
    if (S.libsReady) paintStatus();
    return true;
  }

  function close() {
    if (!S.built) { S.open = false; return false; }
    S.open = false;
    el.classList.remove('on');
    pause();
    return true;
  }

  function toggle() { return S.open ? (close(), false) : (open(), true); }
  function isOpen() { return !!S.open && !!S.built && el.classList.contains('on'); }

  /* ------------------------------------------------------------------ boot */

  window.RC_ASSET_GALLERY = {
    open, close, toggle, isOpen, list, render, play, pause, stats,
    detail: (name) => { const e = find(name); if (e) showDetail(e); return !!e; },
    ready: () => ensureCatalog(),
    whenLibs: () => ensureLibs(),
    whenProbed: () => S.probePromise || Promise.resolve(),
    _state: S
  };

  // Mulai ambil katalog segera (murah) supaya stats() deterministik tanpa open().
  ensureCatalog();
  // Pintasan manual/uji: /?gallery=1 langsung membuka panel.
  (function autoOpen() {
    try {
      if (!/[?&]gallery=1/.test(location.search)) return;
      const go = () => open();
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
      else setTimeout(go, 0);
    } catch (err) { /* abaikan */ }
  })();
})();
