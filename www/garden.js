/* garden.js — Mode "Taman & Kebun" outdoor untuk rc-lite-wasm.
 *
 * Scene indoor asli (RC_SCENE) disimpan lalu diganti scene outdoor dari
 * outdoor_asset (350 kelas) tanpa mengubah PACKS default: library + pack
 * dimuat lewat __rcAddLib/__rcAddPack, tekstur lewat __rcLoadTex.
 *
 * Basis geometri (terukur 2026-12-12 lewat __rcBox):
 *   - skala sprite menjaga sudut kiri-atas di (x,y) yang ditulis di baris
 *     scene: bbox = line + (b0*s, b1*s). Kelas berat punya offset negatif
 *     (WaterFountain b0=-84), jadi penempatan WAJIB memakai bbox hasil ukur.
 *   - tile diamond 80x40: T(gx,gy) = ((gx-gy)*40, (gx+gy)*20), pusat tile
 *     = T + (40,20), tepi depan = T.y + 40.
 *
 * Interaksi: klik plot kebun = tanam/siram/panen (tumbuh berbasis waktu,
 * persistensi localStorage), klik dekor = aksi (lampu malam, duduk, air).
 * Hover memakai #tip milik ui.js; picking lama di ui.js dilewati saat
 * window.RC_MODE === 'outdoor'.
 */
(() => {
  'use strict';

  const KEY = 'rc.garden.v1';
  const GROW_MS = 9000;       // durasi satu tahap tumbuh
  const WATER_BOOST = 5000;   // tambahan umur efektif setelah disiram
  const FX_MS = 2200;         // durasi sprite efek (siram/panen)
  const TW = 14;              // grid 14x14

  const CROPS = ['Sunflowers', 'Blueflowers', 'WhiteFlowers', 'BloomingBush', 'BambooPlant'];
  const CROP_NAME = {
    Sunflowers: 'Bunga matahari', Blueflowers: 'Bunga biru',
    WhiteFlowers: 'Bunga putih', BloomingBush: 'Semak berbunga',
    BambooPlant: 'Bambu hias',
  };
  /* plot kebun menempati kuadran kanan-bawah; jalan silang di gx/gy = 6..7 */
  const PLOTS = [[8, 9], [10, 9], [12, 9], [8, 11], [10, 11], [12, 11]];
  /* sel tetap yang sudah dipakai dekor bawaan (tidak boleh ditimpa toko) */
  const FIXED_CELLS = [[2, 2], [1, 3], [3, 3], [4, 1], [0, 0], [5, 0], [1, 1], [0, 2],
    [4, 2], [2, 4], [0, 4], [4, 4], [5, 5], [5, 8], [13, 13], [0, 13], [13, 8], [13, 0]];

  const defaultState = () => ({ plots: PLOTS.map(() => ({ c: null, t: 0, w: 0 })), coins: 0, harvest: 0, night: false, sit: false, decor: [], tiles: null });
  const st = loadState();

  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!raw || !Array.isArray(raw.plots)) return defaultState();
      const d = defaultState();
      raw.plots.slice(0, PLOTS.length).forEach((p, i) => {
        if (p && typeof p === 'object' && typeof p.t === 'number') d.plots[i] = { c: p.c || null, t: p.t, w: p.w || 0 };
      });
      d.coins = raw.coins | 0; d.harvest = raw.harvest | 0;
      d.night = !!raw.night; d.sit = !!raw.sit;
      if (Array.isArray(raw.decor)) {
        d.decor = raw.decor.filter((o) => o && typeof o.cls === 'string' && /^[A-Za-z0-9_]+$/.test(o.cls) &&
          Number.isFinite(o.gx) && Number.isFinite(o.gy)).slice(0, 220)
          .map((o) => ({ cls: o.cls, gx: o.gx | 0, gy: o.gy | 0 }));
      }
      if (typeof raw.tiles === 'string' && /^[A-Za-z0-9_]+$/.test(raw.tiles)) d.tiles = raw.tiles;
      return d;
    } catch (e) { return defaultState(); }
  }
  function saveState() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* mode privat */ } }

  const T = (gx, gy) => ({ x: (gx - gy) * 40, y: (gx + gy) * 20 });
  const MB = new Map();   // cache bbox [x0,y0,x1,y1] per "cls;frame"
  const scene = [];
  const hits = [];
  let fx = [];            // efek sementara {cls,cx,cy,s,until}
  let union = null;
  let indoorText = '', indoorScene = null;
  let mode = 'indoor';
  let booted = false;
  let lounge = null;
  let fxTimer = 0;

  const w = () => window;
  const num = (n) => Math.round(n * 100) / 100;

  /* ---------- ukur bbox kelas (sekali per kelas/frame) ---------- */
  function bounds(cls, frame) {
    const k = cls + ';' + (frame || 0);
    if (MB.has(k)) return MB.get(k);
    const line = `${cls};0;0;1;1` + (frame ? ';' + frame : '');
    let b = [0, 0, 0, 0];
    try { const r = w().__rcBox(line); b = [r[0], r[1], r[2], r[3]]; } catch (e) { /* kelas tak ada */ }
    MB.set(k, b);
    return b;
  }

  /* Baris scene untuk sprite ber-anchor 'center' atau 'base'.
   * anchor center: pusat bbox di (cx,cy). base: tepi bawah bbox di cy. */
  function lineFor(cls, cx, cy, s, flip, frame, anchor) {
    const b = bounds(cls, frame);
    const bw = (b[2] - b[0]) * s, bh = (b[3] - b[1]) * s;
    const ax = cx - bw / 2;
    const ay = anchor === 'base' ? cy - bh : cy - bh / 2;
    const x = ax - b[0] * s, y = ay - b[1] * s;
    return {
      text: `${cls};${num(x)};${num(y)};${num(s)};${flip || 1}` + (frame ? ';' + frame : ''),
      box: [ax, ay, ax + bw, ay + bh],
    };
  }

  let depthCounter = 0;
  /* `foot` = true untuk objek berdiri: area klik memakai footprint di alas
   * sprite (bukan bbox penuh). Bbox penuh membuat pohon tinggi menelan objek
   * di belakangnya — terukur: klik air mancur (2,2) malah kena palem (5,5). */
  function add(kind, cx, cy, s, flip, frame, anchor, depth, act, foot) {
    const o = lineFor(kind, cx, cy, s, flip, frame, anchor);
    const d = depth === undefined ? depthCounter++ : depth;
    scene.push({ text: o.text, depth: d });
    unionAdd(o.box);
    if (act) {
      const hw = Math.min(38, Math.max(18, ((o.box[2] - o.box[0]) / 2) * 0.6));
      const b = act.hitBox
        ? [cx + act.hitBox[0], cy + act.hitBox[1], cx + act.hitBox[2], cy + act.hitBox[3]]
        : foot
          ? [cx - hw - 6, cy - 30, cx + hw + 6, cy + 8]
          : [o.box[0], o.box[1], o.box[2], o.box[3]];
      hits.push({ x0: b[0], y0: b[1], x1: b[2], y1: b[3], act, label: act.label, plot: act.plot, depth: d });
    }
    return o.box;
  }

  function unionAdd(b) {
    if (!union) union = [b[0], b[1], b[2], b[3]];
    else {
      union[0] = Math.min(union[0], b[0]); union[1] = Math.min(union[1], b[1]);
      union[2] = Math.max(union[2], b[2]); union[3] = Math.max(union[3], b[3]);
    }
  }

  /* ---------- PRNG deterministik supaya layout rumput stabil ---------- */
  let seed = 20261212;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const pick = (arr) => arr[Math.floor(rnd() * arr.length) % arr.length];

  /* ---------- bangun scene outdoor ---------- */
  function build() {
    scene.length = 0; hits.length = 0; union = null; seed = 20261212;

    const onRoad = (gx, gy) => gx === 6 || gx === 7 || gy === 6 || gy === 7;

    /* 1) alas rumput: satu patch per tile, skala dihitung dari lebar asli
     *    supaya menutup diamond 80x40 tanpa celah. */
    const GRASS = ['Ground02', 'Ground11', 'Ground65', 'Ground70', 'Ground10'];
    for (let gy = 0; gy < TW; gy++) {
      for (let gx = 0; gx < TW; gx++) {
        const t = T(gx, gy);
        const cls = st.tiles || pick(GRASS);
        const bw = bounds(cls)[2] - bounds(cls)[0] || 60;
        const s = (92 + rnd() * 16) / bw;
        add(cls, t.x + 40 + (rnd() - 0.5) * 10, t.y + 20 + (rnd() - 0.5) * 6, s, 1, null, 'center', -9000 + (gx + gy) * 100);
      }
    }
    /* rumput liar besar di luar area jalan untuk variasi warna */
    for (let i = 0; i < 16; i++) {
      const gx = Math.floor(rnd() * TW), gy = Math.floor(rnd() * TW);
      if (onRoad(gx, gy)) continue;
      const t = T(gx, gy);
      const cls = pick(GRASS);
      const bw = bounds(cls)[2] - bounds(cls)[0] || 60;
      add(cls, t.x + 40 + (rnd() - 0.5) * 46, t.y + 20 + (rnd() - 0.5) * 30, (110 + rnd() * 70) / bw, 1, null, 'center', -8990 + (gx + gy) * 100);
    }

    /* 2) tanah kebun (coklat) hanya di sekitar petak plot.
     * Ground85 berat (rata-rata ~5.5k tri per petak; 36 petak = 199k tri dari
     * total 1.27M). Dibatasi 2 petak per plot = 12 petak, tampilan tetap sama
     * karena sisa kuadran kebun memang rumput. */
    {
      const bw = bounds('Ground85')[2] - bounds('Ground85')[0] || 98;
      const dirt = new Set();
      for (const [gx, gy] of PLOTS) { dirt.add(gx + ',' + gy); dirt.add(gx + ',' + (gy - 1)); }
      for (const k of dirt) {
        const [gx, gy] = k.split(',').map(Number);
        if (gx < 0 || gy < 0 || gx >= TW || gy >= TW || onRoad(gx, gy)) continue;
        const t = T(gx, gy);
        add('Ground85', t.x + 40, t.y + 20, (92 + rnd() * 14) / bw, 1, null, 'center', -8000 + (gx + gy) * 100);
      }
    }

    /* 3) jalan: FloorTile46 batu abu, silang gx/gy = 6,7 */
    for (let i = 0; i < TW; i++) {
      for (const g of [6, 7]) {
        let t = T(i, g);
        add('FloorTile46', t.x + 40, t.y + 20, 1, 1, 0, 'center', -7000 + (i + g) * 100);
        t = T(g, i);
        add('FloorTile46', t.x + 40, t.y + 20, 1, 1, 0, 'center', -7000 + (g + i) * 100);
      }
    }
    /* plaza beige di perempatan */
    for (const [gx, gy] of [[6, 6], [7, 6], [6, 7], [7, 7]]) {
      const t = T(gx, gy);
      add('FloorTile44', t.x + 40, t.y + 20, 1, 1, 0, 'center', -6950 + (gx + gy) * 100);
    }

    /* 4) taman kuadran kiri-atas */
    const G = [
      ['WaterFountain', 2, 2, 1, 1, { label: 'Air mancur — klik untuk cipratan', hitBox: [-48, -56, 48, 12], depthBias: 5 }],
      ['Bench', 1, 3, 1, 1, { label: 'Bangku — klik untuk duduk' }],
      ['Bench', 3, 3, 1, -1, { label: 'Bangku — klik untuk duduk' }],
      ['GardenPond', 4, 1, 1, 1, { label: 'Kolam ikan — klik untuk riak air' }],
      ['PineTree', 0, 0, 1, 1, { label: 'Pohon pinus' }],
      ['HeartTree', 5, 0, 0.9, 1, { label: 'Pohon hati' }],
      ['Sunflowers', 1, 1, 0.85, 1, { label: 'Bunga matahari' }],
      ['BloomingBush', 0, 2, 1, 1, { label: 'Semak berbunga' }],
      ['Blueflowers', 4, 2, 1, 1, { label: 'Bunga biru' }],
      ['WhiteFlowers', 2, 4, 1, 1, { label: 'Bunga putih' }],
      ['ClassicFloorLamp', 0, 4, 1, 1, { label: 'Lampu taman — klik untuk mode malam' }],
      ['JapaneseLamp', 4, 4, 1, 1, { label: 'Lampu Jepang — klik untuk mode malam' }],
      ['PalmTreeGarden', 5, 5, 0.8, 1, { label: 'Palem taman' }],
    ];
    for (const [cls, gx, gy, s, flip, act] of G) {
      const t = T(gx, gy);
      add(cls, t.x + 40, t.y + 40, s, flip, null, 'base', (gx + gy) * 100 + 30 + (act && act.depthBias || 0), act, true);
    }

    /* 5) gerbang/tanda di tepi jalan */
    {
      const t = T(5, 8);
      add('Sign01', t.x + 40, t.y + 40, 1, 1, null, 'base', (5 + 8) * 100 + 30, { label: 'Papan: Kebun kota — klik untuk info' }, true);
    }

    /* 6) pepohonan pinggir peta */
    const TREES = [['AutumnTree01', 13, 13, 0.9], ['PalmTree01', 0, 13, 1], ['AutumnTree01', 13, 8, 0.8], ['HeartTree', 13, 0, 0.7]];
    for (const [cls, gx, gy, s] of TREES) {
      const t = T(gx, gy);
      add(cls, t.x + 40, t.y + 40, s, 1, null, 'base', (gx + gy) * 100 + 30, { label: 'Pohon rindang' }, true);
    }

    /* 6b) dekor taman dari Toko Taman (outdoor_asset). Kedalaman mengikuti
     * posisi grid supaya objek depan menutup yang belakang. */
    for (const o of st.decor) {
      const t = T(o.gx, o.gy);
      add(o.cls, t.x + 40, t.y + 40, 1, 1, null, 'base', (o.gx + o.gy) * 100 + 25,
        { label: nameOf(o.cls) + ' — dekor taman' }, true);
    }

    /* 7) plot kebun + tanaman sesuai tahap */
    const now = Date.now();
    PLOTS.forEach(([gx, gy], i) => {
      const t = T(gx, gy);
      const p = st.plots[i];
      const stage = stageOf(p, now);
      const wet = p.w && stage < 3;
      const frame = wet ? 5 : 1;
      add('GardenPlot', t.x + 40, t.y + 40, 0.86, 1, frame, 'base', (gx + gy) * 100 + 20, {
        label: plotLabel(i, stage, wet), plot: i,
      });
      if (stage === 1) add('Seed', t.x + 40, t.y + 38, 1.15, 1, 2, 'base', (gx + gy) * 100 + 30);
      else if (stage >= 2) add(p.c || CROPS[0], t.x + 40, t.y + 38, stage === 3 ? 0.82 : 0.42, 1, null, 'base', (gx + gy) * 100 + 30);
    });

    /* 8) efek sementara (siram/panen) — berada di atas plotnya */
    const alive = [];
    for (const f of fx) {
      if (f.until <= now) continue;
      alive.push(f);
      const bw = bounds(f.cls)[2] - bounds(f.cls)[0] || 80;
      const s = f.s || (60 / bw);
      add(f.cls, f.cx, f.cy, s, 1, null, 'base', f.depth);
    }
    fx = alive;

    scene.sort((a, b) => a.depth - b.depth);
    return scene.map(o => o.text).join('\n');
  }

  function stageOf(p, now) {
    if (!p || !p.c) return 0;
    const age = (now || Date.now()) - p.t + (p.w ? WATER_BOOST : 0);
    if (age < GROW_MS) return 1;
    if (age < GROW_MS * 2) return 2;
    return 3;
  }

  function plotLabel(i, stage, wet) {
    const p = st.plots[i];
    if (stage === 0) return 'Plot kosong — klik untuk menanam';
    const nm = CROP_NAME[p.c] || 'tanaman';
    if (stage === 3) return `${nm} siap panen — klik untuk memanen`;
    if (wet) return `${nm} sedang tumbuh (disiram)`;
    return `${nm} tumbuh — klik untuk menyiram`;
  }

  /* ---------- render ulang scene saat state berubah ---------- */
  let lastText = '';
  function refresh(force) {
    if (mode !== 'outdoor') return;
    const text = build();
    if (!force && text === lastText) return;
    lastText = text;
    try {
      w().__rcSetScene(text);
      w().RC_SCENE = scene.map(o => o);   // paintHud membaca RC_SCENE.length
      w().RC_SCENE_TEXT = text;
    } catch (e) { console.warn('garden: set scene gagal', e); }
    paintStats();
  }

  /* ---------- fit kamera ke bbox scene outdoor ---------- */
  function fitOutdoor() {
    const V = w().RCView;
    const cvs = document.getElementById('c');
    if (!V || !cvs || !union) return;
    const k = cvs.width / (innerWidth || cvs.width);
    const reserve = (innerWidth >= 900 ? 150 : 120) * k;
    const bw = Math.max(40, union[2] - union[0]);
    const bh = Math.max(40, union[3] - union[1]);
    const cx = (union[0] + union[2]) / 2, cy = (union[1] + union[3]) / 2;
    const s = Math.min(cvs.width * 0.94 / bw, Math.max(60 * k, cvs.height - reserve) * 0.94 / bh);
    V.view.s = s;
    V.view.x = cvs.width / 2 - cx * s;
    V.view.y = (cvs.height - reserve) / 2 - cy * s;
    V.mark();
  }

  /* ---------- pindah mode ---------- */
  function setMode(m) {
    if (m === mode) return;
    if (!booted) return;
    const R = w();
    if (m === 'outdoor') {
      mode = 'outdoor';
      R.RC_MODE = 'outdoor';
      document.body.classList.add('mode-outdoor');
      document.body.classList.toggle('garden-night', !!st.night);
      refresh(true);
      setTimeout(fitOutdoor, 40);
    } else {
      mode = 'indoor';
      R.RC_MODE = 'indoor';
      document.body.classList.remove('mode-outdoor');
      document.body.classList.remove('garden-night');
      R.RC_SCENE = indoorScene;
      R.RC_SCENE_TEXT = indoorText;
      try { R.__rcSetScene(indoorText); } catch (e) { console.warn('garden: balik indoor gagal', e); }
      if (R.RCView) R.RCView.fit();
    }
    syncTabs();
    paintStats();
    hideTip();
  }

  function syncTabs() {
    const tabs = document.querySelectorAll('#rc-dock .rc-gtab');
    tabs.forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  }

  function paintStats() {
    const el = document.getElementById('rc-gstats');
    if (!el) return;
    const now = Date.now();
    const ripe = st.plots.filter(p => stageOf(p, now) === 3).length;
    el.textContent = `🪙 ${st.coins} · 🌾 ${st.harvest} · siap panen ${ripe}`;
  }

  /* ---------- toast ---------- */
  let toastEl = null, toastTimer = 0;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'garden-toast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2100);
  }

  function hideTip() {
    const tip = document.getElementById('tip');
    if (tip) tip.classList.remove('on');
  }

  /* ---------- aksi klik ---------- */
  function addFx(cls, cx, cy, depth) {
    fx.push({ cls, cx, cy, depth, until: Date.now() + FX_MS });
    clearTimeout(fxTimer);
    fxTimer = setTimeout(() => refresh(true), FX_MS + 40);
    refresh(true);
  }

  function actOn(hit) {
    if (hit.plot !== undefined) return actPlot(hit.plot);
    const label = hit.label || '';
    if (/Bangku/.test(label)) {
      st.sit = !st.sit; saveState();
      toast(st.sit ? 'Kamu duduk di bangku taman. Santai sejenak…' : 'Kamu berdiri lagi.');
      return;
    }
    if (/Lampu/.test(label)) {
      st.night = !st.night; saveState();
      document.body.classList.toggle('garden-night', st.night);
      toast(st.night ? 'Lampu taman menyala — mode malam aktif.' : 'Lampu taman dimatikan — siang kembali.');
      return;
    }
    if (/Air mancur/.test(label)) {
      const t = T(2, 2);
      addFx('OutsideBubbleGeyser', t.x + 40, t.y + 36, (2 + 2) * 100 + 40);
      toast('Air mancur memancar!');
      return;
    }
    if (/Kolam/.test(label)) {
      const t = T(4, 1);
      addFx('WateringAnim', t.x + 40, t.y + 36, (4 + 1) * 100 + 40);
      toast('Riak air di kolam ikan.');
      return;
    }
    if (/Papan/.test(label)) {
      toast(`Kebun kota: ${st.plots.filter(p => p.c).length}/${PLOTS.length} plot ditanam · panen ${st.harvest} · koin ${st.coins}`);
      return;
    }
    toast(label || 'Taman kota');
  }

  function actPlot(i) {
    const p = st.plots[i];
    const now = Date.now();
    const stage = stageOf(p, now);
    const [gx, gy] = PLOTS[i];
    const t = T(gx, gy);
    if (stage === 0) {
      const crop = CROPS[Math.floor(Math.random() * CROPS.length)];
      st.plots[i] = { c: crop, t: now, w: 0 };
      saveState();
      addFx('WateringAnim', t.x + 40, t.y + 38, (gx + gy) * 100 + 40);
      toast(`${CROP_NAME[crop]} ditanam. Klik lagi untuk menyiram.`);
      return;
    }
    if (stage === 3) {
      const p2 = st.plots[i];
      const gain = 8 + Math.floor(Math.random() * 9);
      st.coins += gain; st.harvest += 1;
      st.plots[i] = { c: null, t: 0, w: 0 };
      saveState();
      addFx('HarvestAnim', t.x + 40, t.y + 38, (gx + gy) * 100 + 40);
      toast(`${CROP_NAME[p2.c] || 'Tanaman'} dipanen: +${gain} koin (total ${st.coins}).`);
      return;
    }
    if (!p.w) {
      p.w = now;
      saveState();
      addFx('WateringAnim', t.x + 40, t.y + 38, (gx + gy) * 100 + 40);
      toast(`${CROP_NAME[p.c] || 'Tanaman'} disiram — tumbuh lebih cepat.`);
      return;
    }
    const left = Math.max(0, GROW_MS * 2 - ((now - p.t) + WATER_BOOST));
    toast(`Sudah disiram. Siap panen sekitar ${Math.ceil(left / 1000)} detik lagi.`);
  }

  /* ---------- hover + klik pada canvas ---------- */
  const cvs = () => document.getElementById('c');
  function hitAt(sx, sy) {
    const V = w().RCView;
    if (!V) return null;
    const p = V.toWorld(sx, sy);
    let found = null;
    for (const h of hits) {
      if (p.x >= h.x0 && p.x <= h.x1 && p.y >= h.y0 && p.y <= h.y1 &&
          (!found || (h.depth || 0) >= (found.depth || 0))) found = h;
    }
    return found;
  }

  function bindPointer() {
    addEventListener('pointermove', e => {
      if (mode !== 'outdoor') return;
      const tip = document.getElementById('tip');
      const hit = hitAt(e.clientX, e.clientY);
      const c = cvs();
      if (hit && tip) {
        tip.textContent = hit.label || 'Objek taman';
        tip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
        tip.classList.add('on');
        if (c) c.style.cursor = 'pointer';
      } else {
        if (tip) tip.classList.remove('on');
        if (c) c.style.cursor = 'grab';
      }
    });

    let down = null;
    addEventListener('pointerdown', e => { if (mode === 'outdoor') down = { x: e.clientX, y: e.clientY }; });
    addEventListener('pointerup', e => {
      if (mode !== 'outdoor' || !down) { down = null; return; }
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 6) return;              // seret = pan, bukan klik
      const hit = hitAt(e.clientX, e.clientY);
      if (hit) actOn(hit);
    });
  }

  /* ---------- dock HUD ---------- */
  function setTabsReady(on) {
    document.querySelectorAll('#rc-dock .rc-gtab').forEach(b => { b.disabled = !on; });
  }

  function buildDock() {
    const dock = document.getElementById('rc-dock');
    if (!dock) return;
    const wrap = document.createElement('div');
    wrap.className = 'rc-garden-tabs';
    wrap.innerHTML =
      '<button type="button" class="rc-gtab" data-mode="indoor" disabled>Restoran</button>' +
      '<button type="button" class="rc-gtab" data-mode="outdoor" disabled>Taman &amp; Kebun</button>' +
      '<button type="button" id="rc-gshop" class="rc-gtab">Toko Taman</button>' +
      '<span id="rc-gstats" class="rc-gstats"></span>';
    dock.appendChild(wrap);
    const shop = wrap.querySelector('#rc-gshop');
    if (shop) shop.addEventListener('click', () => {
      if (w().RC_OUTDOOR_SHOP) w().RC_OUTDOOR_SHOP.toggle();
      else toast('Toko taman belum termuat');
    });
    wrap.querySelectorAll('.rc-gtab').forEach(b => {
      b.addEventListener('click', () => {
        if (!booted) { toast('Menyiapkan taman…'); return; }
        setMode(b.dataset.mode);
      });
    });
  }

  function buildNightOverlay() {
    if (document.getElementById('garden-night')) return;
    const d = document.createElement('div');
    d.id = 'garden-night';
    document.body.appendChild(d);
  }

  /* ---------- boot: tunggu runtime siap, muat aset outdoor ---------- */
  async function boot() {
    const R = w();
    if (!R.__rcSetScene || !R.__rcBox || !R.RCView) return false;
    buildDock();
    buildNightOverlay();
    bindPointer();

    indoorText = R.RC_SCENE_TEXT || '';
    indoorScene = R.RC_SCENE || null;
    R.RC_MODE = R.RC_MODE || 'indoor';

    try {
      await R.__rcAddLib('outdoor_asset');
      await R.__rcAddPack('outdoor_asset');
      /* outdoor_asset tidak punya karakter bitmap (0 dari 809 char), jadi
       * __rcLoadTex tidak dipanggil: tex_list bersifat global lintas library,
       * sehingga memanggilnya dengan base dir outdoor justru memicu 404 untuk
       * tekstur milik indoor/avatar (terukur: 574.jpg & 577.jpg). */
    } catch (e) {
      console.warn('garden: gagal memuat outdoor_asset', e);
      toast('Aset taman gagal dimuat.');
      return false;
    }
    booted = true;
    setTabsReady(true);
    /* panaskan ukuran kelas yang dipakai supaya klik pertama tidak nge-lag */
    ['Ground02', 'Ground85', 'FloorTile46', 'FloorTile44', 'GardenPlot', 'Seed',
      'WaterFountain', 'Bench', 'GardenPond', 'Sign01', 'Sunflowers',
      'OutsideBubbleGeyser', 'WateringAnim', 'HarvestAnim'].forEach(c => bounds(c));
    bounds('GardenPlot', 5);
    return true;
  }

  /* tick: tumbuh + efek kedaluwarsa */
  setInterval(() => { if (booted && mode === 'outdoor') refresh(false); }, 900);

  const wait = setInterval(async () => {
    if (!w().__rcSetScene || !w().RCView) return;
    clearInterval(wait);
    const ok = await boot();
    if (ok) {
      paintStats();
      if (w().RC_MODE === 'outdoor') refresh(true);
    }
  }, 150);

  /* ---------- katalog taman: cari sel kosong, bayar, simpan ---------- */
  function occupied() {
    const set = new Set();
    for (const [gx, gy] of FIXED_CELLS) set.add(gx + ',' + gy);
    for (const [gx, gy] of PLOTS) { for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) set.add((gx + dx) + ',' + (gy + dy)); }
    for (const o of st.decor) set.add(o.gx + ',' + o.gy);
    for (let i = 0; i < TW; i++) for (const g of [6, 7]) { set.add(i + ',' + g); set.add(g + ',' + i); }
    return set;
  }
  function freeCell() {
    const used = occupied();
    const cand = [];
    for (let gy = 0; gy < TW; gy++) {
      for (let gx = 0; gx < TW; gx++) {
        if (used.has(gx + ',' + gy)) continue;
        cand.push([gx, gy, Math.abs(gx - 2) + Math.abs(gy - 3)]);
      }
    }
    cand.sort((a, b) => a[2] - b[2]);
    for (const [gx, gy] of cand) if (!used.has(gx + ',' + gy)) return { gx, gy };
    return null;
  }
  function wallet() {
    const R = w();
    return R.RC_SIM && R.RC_SIM.sim && R.RC_SIM.sim.state ? R.RC_SIM.sim : null;
  }
  /* `cls` divalidasi lewat bounds: kelas yang tidak ada di pack tidak dibeli. */
  function payable(price) {
    if (!Number.isFinite(price) || price < 0) return { ok: false, reason: 'harga tidak sah' };
    const sim = wallet();
    if (!sim) return { ok: false, reason: 'simulator belum siap' };
    if (typeof sim.spendCoins !== 'function') return { ok: false, reason: 'dompet tidak tersedia' };
    const r = sim.spendCoins(price);
    if (!r || !r.ok) return { ok: false, reason: (r && r.reason) || 'koin kurang', price };
    return { ok: true, price, coins: r.coins };
  }
  function addDecor(cls, price) {
    if (typeof cls !== 'string' || !cls) return { ok: false, reason: 'kelas kosong' };
    const b = bounds(cls);
    if (!b[2] && !b[3]) return { ok: false, reason: 'kelas tidak ada' };
    const cell = freeCell();
    if (!cell) return { ok: false, reason: 'taman penuh' };
    const pay = payable(price);
    if (!pay.ok) return pay;
    st.decor.push({ cls, gx: cell.gx, gy: cell.gy });
    saveState();
    refresh(true);
    return { ok: true, cls, gx: cell.gx, gy: cell.gy, price: pay.price, coins: pay.coins, total: st.decor.length };
  }
  function setTiles(cls, price) {
    if (typeof cls !== 'string' || !cls) return { ok: false, reason: 'kelas kosong' };
    const b = bounds(cls);
    if (!b[2] && !b[3]) return { ok: false, reason: 'kelas tidak ada' };
    if (st.tiles === cls) return { ok: true, cls, owned: true, tiles: cls, coins: wallet() ? wallet().state.coins : null };
    const pay = payable(price);
    if (!pay.ok) return pay;
    st.tiles = cls;
    saveState();
    refresh(true);
    return { ok: true, cls, price: pay.price, coins: pay.coins, tiles: cls };
  }
  function removeLastDecor() {
    const o = st.decor.pop();
    if (!o) return { ok: false, reason: 'tidak ada dekor' };
    saveState(); refresh(true);
    return { ok: true, removed: o.cls, total: st.decor.length };
  }
  const PRETTY = new Map();
  function nameOf(cls) {
    if (PRETTY.has(cls)) return PRETTY.get(cls);
    const n = String(cls).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/(\d+)/g, ' $1').trim();
    PRETTY.set(cls, n);
    return n;
  }

  w().RC_GARDEN = {
    get mode() { return mode; },
    get ready() { return booted; },
    setMode,
    /* Tombol Street/Road di HUD asli: pindah restoran <-> taman (street). */
    toggleOutdoor() {
      if (!booted) return mode;
      setMode(mode === 'outdoor' ? 'indoor' : 'outdoor');
      return mode;
    },
    refresh: () => refresh(true),
    fit: fitOutdoor,
    state: st,
    plots: PLOTS,
    toast,
    decor: () => st.decor.slice(),
    tiles: () => st.tiles,
    freeCell,
    addDecor,
    setTiles,
    removeLastDecor,
    nameOf,
    gridWidth: TW,
  };
})();
