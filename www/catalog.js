/* Katalog aset asli: instansiasi SEMUA kelas dari library.json + shape pack asli
 * lewat wasm (rc_lite.wasm), render thumbnail 1:1, dan ukur cakupan.
 *
 * Kenapa lewat halaman game (app.js), bukan Node: jalur produksi (upload pack,
 * registrasi library ber-namespace, tessellasi wasm, stencil even-odd, tekstur)
 * hanya hidup di host WebGL2 ini. Thumbnail katalog memakai `__rcAtlas` yang
 * sudah dipakai checker bounds — jadi yang terbukti di katalog adalah yang
 * dipakai renderer, bukan tiruan terpisah.
 *
 * Hasil ringkas diekspos sebagai window.__catStats untuk tools/asset-coverage.cjs.
 */
(() => {
  const TILE = 128, COLS = 4, ATLAS = TILE * COLS, PAGE = 240, THUMB = 56;
  const $ = (id) => document.getElementById(id);
  const grid = $('grid'), statsEl = $('stats'), infoEl = $('info');

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function when(fn, ms = 120000) {
    return new Promise((res, rej) => {
      const t0 = performance.now();
      (function poll() {
        let v = null;
        try { v = fn(); } catch (e) { v = null; }
        if (v) return res(v);
        if (performance.now() - t0 > ms) return rej(new Error('timeout menunggu wasm siap'));
        setTimeout(poll, 50);
      })();
    });
  }

  const enc = (s) => new TextEncoder().encode(s);

  // Preview: canvas 2D di atas stage (tidak menyentuh GL milik app.js).
  const pv = document.createElement('canvas');
  pv.width = 1024; pv.height = 300;
  pv.style.cssText = 'position:absolute;inset:0;width:100%;height:300px;display:none';
  $('stage').appendChild(pv);

  const state = { all: [], shown: 0, filter: { q: '', lib: '', tag: '', kind: '' } };

  function sliceTile(px, idx, dst) {
    const col = idx % COLS, row = (idx / COLS) | 0;
    const g = dst.getContext('2d');
    const img = g.createImageData(TILE, TILE);
    for (let y = 0; y < TILE; y++) {
      const s0 = ((row * TILE + y) * ATLAS + col * TILE) * 4;
      img.data.set(px.subarray(s0, s0 + TILE * 4), y * TILE * 4);
    }
    g.putImageData(img, 0, 0);
    // hitung piksel yang benar-benar tampil (proof kelas punya geometri terlihat)
    let n = 0;
    for (let i = 3; i < img.data.length; i += 4) if (img.data[i] > 8) n++;
    return n;
  }

  async function renderBatch(batch, out) {
    const lines = [];
    for (let i = 0; i < batch.length; i++) {
      const e = batch[i];
      const col = i % COLS, row = (i / COLS) | 0;
      const tx = col * TILE, ty = row * TILE;
      const inner = TILE - 14;
      // Grammar scene = translasi+skala biasa atas koordinat LOKAL kelas
      // (bukan bbox dinormalkan): `cls;0;0;1;1` pada DishCountdown berakhir di
      // x -78..-36. Jadi penempatan wajib memakai bbox hasil wasm (__rcBox,
      // disimpan di e.bx0/e.by0/e.bw/e.bh), bukan bbox Python dari katalog.
      const bw = e.bw > 0 ? e.bw : e.w, bh = e.bh > 0 ? e.bh : e.h;
      const ox = e.bw > 0 ? e.bx0 : 0, oy = e.bh > 0 ? e.by0 : 0;
      let s = 1, bx = tx + TILE / 2, by = ty + TILE / 2;
      if (bw > 0 && bh > 0) {
        s = Math.min(inner / bw, inner / bh, 3);
        bx = tx + (TILE - bw * s) / 2 - ox * s;
        by = ty + (TILE - bh * s) / 2 - oy * s;
      }
      // field ke-6 = frame paksa; kelas overlay punya frame 0 kosong
      lines.push(`${e.key};${bx.toFixed(2)};${by.toFixed(2)};${s.toFixed(4)};1;${e.frame || 0}`);
      e.pos = { bx, by, s, tx, ty };
    }
    while (lines.length < COLS * COLS) lines.push('__kosong__;0;0;1;1');
    const px = window.__rcAtlas(lines.join('\n'), ATLAS);
    for (let i = 0; i < batch.length; i++) {
      const e = batch[i];
      const cv = document.createElement('canvas');
      cv.width = TILE; cv.height = TILE;
      let vis = sliceTile(px, i, cv);
      // Kelas TextField: wasm selalu 0 tri, jadi gambar string aslinya lewat
      // text layer (font asli) dan ukur pikselnya sebagai bukti tampil.
      if (e.textOnly && window.RCTextLayer && window.RCTextLayer.hasContent(e.texts)) {
        // pos atlas itu global; canvas tile lokal -> kurangi origin tile
        const P = e.pos || { bx: 0, by: 0, s: 1, tx: 0, ty: 0 };
        window.RCTextLayer.draw(cv.getContext('2d'), e.texts, P.bx - P.tx, P.by - P.ty, P.s);
        vis = window.RCTextLayer.countPixels(cv);
      }
      e.visible = vis;
      out.push({ e, cv });
    }
  }

  function tileCard(e, cv) {
    const d = document.createElement('div');
    d.className = 'tile';
    d.title = `${e.full}\n${e.w}×${e.h}px · ${e.frames} frame · ${e.kind} · ${e.tag}` +
      `\nwasm: ${e.tris} tri · tampil: ${e.visible}px`;
    const c = document.createElement('canvas');
    c.width = THUMB; c.height = THUMB;
    const cx = c.getContext('2d');
    if (cv) cx.drawImage(cv, 0, 0, THUMB, THUMB);
    if (e.textOnly) {
      // Tidak ada satu pun shape/bitmap di pohon kelas: ini TextField dinamis
      // SWF, jadi tak ada geometri yang bisa dirender (butuh font engine).
      cx.strokeStyle = 'rgba(255,180,80,.75)';
      cx.setLineDash([4, 3]);
      cx.strokeRect(1.5, 1.5, THUMB - 3, THUMB - 3);
      cx.setLineDash([]);
      cx.fillStyle = 'rgba(255,180,80,.95)';
      cx.font = '600 11px system-ui, sans-serif';
      cx.textAlign = 'center';
      cx.fillText('TEXT', THUMB / 2, THUMB / 2 - 2);
      cx.font = '9px system-ui, sans-serif';
      cx.fillStyle = 'rgba(255,180,80,.7)';
      cx.fillText(`${e.frames}f`, THUMB / 2, THUMB / 2 + 12);
    }
    const b = document.createElement('b');
    b.textContent = e.name;
    d.append(c, b);
    d.onclick = () => select(e);
    return d;
  }

  function select(e) {
    const g = pv.getContext('2d');
    g.clearRect(0, 0, pv.width, pv.height);
    if (e.textOnly && window.RCTextLayer && window.RCTextLayer.hasContent(e.texts)) {
      g.fillStyle = '#1b1f27'; g.fillRect(0, 0, pv.width, pv.height);
      const bw0 = e.bw > 0 ? e.bw : (e.w || 1), bh0 = e.bh > 0 ? e.bh : (e.h || 1);
      const sc = Math.min((pv.width * 0.8) / bw0, (pv.height * 0.8) / bh0, 6);
      const ox = (pv.width - bw0 * sc) / 2, oy = (pv.height - bh0 * sc) / 2;
      window.RCTextLayer.draw(g, e.texts, ox, oy, sc);
      pv.style.display = 'block';
      infoEl.innerHTML = `<h3>${e.name}</h3>
        <div>${e.frames} frame · ${e.kind} · tag <b>${e.tag}</b> · ${e.texts.length} TextField</div>
        <div>Dirender lewat text layer (font asli): <code>${e.texts.map((t) => t.face).filter(Boolean).join(', ')}</code>.</div>`;
      return;
    }
    if (e.textOnly) {
      g.fillStyle = '#1b1f27'; g.fillRect(0, 0, pv.width, pv.height);
      g.fillStyle = '#ffb450'; g.font = '600 20px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText('TextField dinamis', pv.width / 2, pv.height / 2 - 8);
      g.font = '14px system-ui, sans-serif'; g.fillStyle = '#98a2b3';
      g.fillText('tidak ada shape/bitmap di pohon kelas', pv.width / 2, pv.height / 2 + 18);
      pv.style.display = 'block';
      infoEl.innerHTML = `<h3>${e.name}</h3>
        <div>${e.frames} frame · ${e.kind} · tag <b>${e.tag}</b></div>
        <div>Teks dinamis: kelas hanya berisi karakter <code>text</code>, tanpa geometri glif,
        jadi tidak menghasilkan triangle. Butuh font engine + string runtime untuk tampil.</div>`;
      return;
    }
    const bw = e.bw > 0 ? e.bw : (e.w || 1), bh = e.bh > 0 ? e.bh : (e.h || 1);
    const ox = e.bw > 0 ? e.bx0 : 0, oy = e.bh > 0 ? e.by0 : 0;
    const s = Math.min((pv.width * 0.8) / bw, (pv.height * 0.8) / bh, 6);
    const line = `${e.key};${((pv.width - bw * s) / 2 - ox * s).toFixed(2)};` +
      `${((pv.height - bh * s) / 2 - oy * s).toFixed(2)};${s.toFixed(4)};1;${e.frame || 0}`;
    const px = window.__rcAtlas(line, 512);
    const tmp = document.createElement('canvas');
    tmp.width = tmp.height = 512;
    const tg = tmp.getContext('2d');
    const img = tg.createImageData(512, 512);
    img.data.set(px);
    tg.putImageData(img, 0, 0);
    // skala world->layar mengikuti atlas 1:1 di kuadran kiri-atas
    g.drawImage(tmp, 0, 0);
    pv.style.display = 'block';
    infoEl.innerHTML = `<h3>${e.name}</h3>
      <div><code>${e.full}</code></div>
      <div>${e.w}×${e.h} px · ${e.frames} frame · ${e.kind} · tag <b>${e.tag}</b></div>
      <div>wasm: ${e.tris} tri · ${e.visible} piksel tampil</div>
      <button class="act" id="place">Tempatkan di ruang (scene game)</button>`;
    $('place').onclick = () => {
      const room = `Wall10;0;0;1;1\n${e.key};200;120;1;1`;
      window.__rcSetScene(room);
      infoEl.insertAdjacentHTML('beforeend', '<div class="ok">ditempatkan ke scene renderer utama.</div>');
    };
  }

  function matches(e) {
    const f = state.filter;
    if (f.lib && e.lib !== f.lib) return false;
    if (f.tag && e.tag !== f.tag) return false;
    if (f.kind && e.kind !== f.kind) return false;
    if (f.q && !e.name.toLowerCase().includes(f.q)) return false;
    return true;
  }

  function drawPage() {
    const list = state.all.filter(matches);
    const slice = list.slice(0, state.shown);
    grid.textContent = '';
    for (const e of slice) grid.appendChild(tileCard(e, e.cv));
    if (list.length > state.shown) {
      const more = document.createElement('button');
      more.textContent = `muat ${Math.min(PAGE, list.length - state.shown)} lagi (${state.shown}/${list.length})`;
      more.style.cssText = 'grid-column:1/-1;padding:8px;border-radius:8px;border:1px solid #263544;background:#111a24;color:#9fb3c8;font:inherit;cursor:pointer';
      more.onclick = () => { state.shown += PAGE; drawPage(); };
      grid.appendChild(more);
    }
  }

  function paintStats() {
    const t = state.total;
    const pct = (n) => ((n / t) * 100).toFixed(1) + '%';
    const rows = [
      ['kelas di katalog', t],
      ['terdaftar di wasm', state.resolved, pct(state.resolved)],
      ['bergeometri (tri > 0)', state.built, pct(state.built)],
      ['tampil (piksel > 0)', state.visible, pct(state.visible)],
      ['tanpa geometri', state.empty, pct(state.empty)],
      ['kelas teks tampil', `${state.textLayer}/${state.textNeed}`,
        `${state.textNeed ? ((state.textLayer / state.textNeed) * 100).toFixed(2) : 100}%`],
      ['TextField tanpa string', state.textNoString],
    ];
    statsEl.innerHTML = rows.map(([k, v, p]) =>
      `<div><span class="k">${k}</span><span class="v">${v}${p ? ` <span class="${k === 'tanpa geometri' ? 'warn' : 'ok'}">${p}</span>` : ''}</span></div>`).join('') +
      `<div id="prog"><i style="width:${(state.visible / t) * 100}%"></i></div>
       <div style="margin-top:8px" class="k">per library</div>` +
      Object.entries(state.byLib).map(([lib, s]) =>
        `<div><span class="k">${lib}</span><span class="v">${s.visible}/${s.total}</span></div>`).join('');
  }

  async function main() {
    await when(() => window.__rcStats && window.__rcClassList);
    const reg = new Map();
    for (const line of window.__rcClassList().split('\n')) {
      if (!line) continue;
      const [name, id] = line.split('\t');
      reg.set(name, id);
    }
    // font wajib ter-load sebelum piksel diukur, kalau tidak text layer jatuh
    // ke font fallback dan lebar string berbeda dari aslinya
    try {
      await Promise.all([document.fonts.load('600 18px Huggable'), document.fonts.load('18px Huggable'), document.fonts.ready]);
    } catch (e) { /* font opsional: lanjut dengan fallback */ }
    const cat = await (await fetch(`assets/catalog.json?${Date.now()}`)).json();

    const entries = [];
    for (const [lib, info] of Object.entries(cat.libs)) {
      for (const c of info.classes) entries.push({ ...c, lib, full: `${lib}:${c.name}` });
    }
    // Tahap 1: resolusi nama + build tessellasi per kelas.
    // Catatan: `rc_class_list` mengembalikan nama TANPA namespace library
    // (namespace hanya dipakai id karakter), jadi kunci scene = nama polos.
    for (const e of entries) {
      e.registered = reg.has(e.full) || reg.has(e.name);
      e.key = reg.has(e.full) ? e.full : (reg.has(e.name) ? e.name : null);
      if (!e.key) { e.tris = 0; continue; }
      // bbox hasil wasm (bukan tebakan Python) + tris pada frame yang dirender
      let box = window.__rcBox(`${e.key};0;0;1;1;${e.frame || 0}`);
      // Frame terpilih bisa hanya berisi teks (0 triangle). Pindai frame lain
      // sampai ada yang menghasilkan geometri nyata di wasm.
      if (!(box[4] > 0) && e.frames > 1) {
        const lim = Math.min(e.frames, 96);
        for (let f = 0; f < lim; f++) {
          if (f === (e.frame || 0)) continue;
          const b2 = window.__rcBox(`${e.key};0;0;1;1;${f}`);
          if (b2[4] > 0 && b2[2] > b2[0] && b2[3] > b2[1]) { e.frame = f; box = b2; break; }
        }
      }
      e.tris = box[4] | 0;
      e.bx0 = box[0]; e.by0 = box[1];
      e.bw = Math.max(0, box[2] - box[0]);
      e.bh = Math.max(0, box[3] - box[1]);
      if ((entries.indexOf(e) & 255) === 0) {
        statsEl.textContent = `ukur ${entries.indexOf(e)}/${entries.length}…`;
      }
    }
    // Tahap 2: thumbnail (16 kelas per atlas) — sekaligus bukti piksel.
    const out = [];
    for (let i = 0; i < entries.length; i += COLS * COLS) {
      await renderBatch(entries.slice(i, i + COLS * COLS), out);
      if ((i / (COLS * COLS)) % 12 === 0) {
        statsEl.textContent = `render ${out.length}/${entries.length}…`;
        await sleep(0);
      }
    }
    const byCv = new Map(out.map((o) => [o.e, o.cv]));
    for (const e of entries) e.cv = byCv.get(e);

    state.all = entries;
    state.total = entries.length;
    state.resolved = entries.filter((e) => e.registered).length;
    state.built = entries.filter((e) => e.tris > 0).length;
    state.visible = entries.filter((e) => e.visible > 0).length;
    state.empty = entries.length - state.visible;
    state.textOnly = entries.filter((e) => e.textOnly).length;
    // Text layer dinilai dari kelas yang PUNYA string awal di SWF. TextField
    // dengan `text:""` (mis. HiredFriendPanel) diisi ActionScript saat runtime,
    // jadi tidak punya apa pun untuk dirender statis — dihitung terpisah, bukan
    // kegagalan cakupan.
    const textNeed = entries.filter((e) => e.textOnly && (e.texts || []).length > 0);
    state.textNeed = textNeed.length;
    state.textLayer = textNeed.filter((e) => e.visible > 0).length;
    state.textNoString = entries.filter((e) => e.textOnly && !(e.texts || []).length).length;
    // "berkonten" = punya geometri ATAU string teks; sisanya kerangka kosong SWF
    const withContent = entries.filter((e) => e.tris > 0 || (e.texts && e.texts.length));
    state.contentTotal = withContent.length;
    state.contentVisible = entries.filter((e) => e.visible > 0).length;
    // Cakupan geometri hanya menghitung kelas non-teks yang memang punya isi;
    // kelas kosong (tanpa shape/bitmap/teks) masuk ember "kerangka kosong SWF".
    const geo = withContent.filter((e) => !e.textOnly);
    state.geometryTotal = geo.length;
    state.geometryVisible = geo.filter((e) => e.visible > 0).length;
    state.byLib = {};
    for (const e of entries) {
      const s = state.byLib[e.lib] || (state.byLib[e.lib] = { total: 0, visible: 0, built: 0 });
      s.total++;
      if (e.visible > 0) s.visible++;
      if (e.tris > 0) s.built++;
    }

    // filter dropdown
    const libs = [...new Set(entries.map((e) => e.lib))].sort();
    for (const l of libs) $('lib').append(new Option(l, l));
    const tags = [...new Set(entries.map((e) => e.tag))].sort();
    for (const g of tags) $('tag').append(new Option(g, g));

    const onFilter = () => {
      state.filter = { q: $('q').value.trim().toLowerCase(), lib: $('lib').value, tag: $('tag').value, kind: $('kind').value };
      state.shown = PAGE;
      drawPage();
    };
    for (const id of ['q', 'lib', 'tag', 'kind']) {
      $(id).addEventListener(id === 'q' ? 'input' : 'change', onFilter);
    }

    paintStats();
    state.shown = PAGE;
    drawPage();
    window.__catStats = {
      total: state.total,
      resolved: state.resolved,
      built: state.built,
      visible: state.visible,
      empty: state.empty,
      textOnly: state.textOnly,
      textLayer: state.textLayer,
      textNeed: state.textNeed,
      textNoString: state.textNoString,
      percentTextLayer: state.textNeed ? +(state.textLayer / state.textNeed * 100).toFixed(2) : 100,
      contentTotal: state.contentTotal,
      contentVisible: state.contentVisible,
      percentContent: state.contentTotal ? +(state.contentVisible / state.contentTotal * 100).toFixed(2) : 100,
      emptyShells: entries.filter((e) => e.visible === 0).map((e) => e.full),
      geometryTotal: state.geometryTotal,
      geometryVisible: state.geometryVisible,
      percentVisible: +(state.visible / state.total * 100).toFixed(2),
      percentGeometry: state.geometryTotal ? +(state.geometryVisible / state.geometryTotal * 100).toFixed(2) : 100,
      byLib: state.byLib,
      missing: entries.filter((e) => !e.registered).map((e) => e.full).slice(0, 50),
      noGeometry: entries.filter((e) => e.visible === 0).map((e) => e.full),
      textOnlyClasses: entries.filter((e) => e.textOnly).map((e) => e.full),
    };
    window.__catEntries = entries;
    window.__catSelect = select;
    window.__catDone = true;
  }

  main().catch((err) => {
    window.__catError = String(err && err.stack || err);
    statsEl.textContent = 'GAGAL: ' + String(err);
    window.__catDone = true;
  });
})();
