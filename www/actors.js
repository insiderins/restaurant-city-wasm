/* actors.js — gambar staff & pelanggan di atas kanvas WebGL.
 *
 * Tidak menyentuh wasm/app.js: overlay 2D transparan di atas #c, membaca
 * window.RC_SIM.snapshot() tiap frame lalu memetakan grid → layar:
 *
 *   scene.js: T(gx,gy) = ((gx-gy)*40, (gx+gy)*20)     (koordinat art)
 *   tile center            = T + (40, 20)
 *   layar (css px)         = art * view.s + view.x  , dibagi rasio DPR kanvas
 *
 * ANIMASI (sejak sprint parity):
 *
 *   avatar-sheet.js hanya menyimpan SATU render statis per (role,seed) —
 *   jadi animasi tidak bisa "memilih frame", harus DISINTESIS di sini:
 *
 *   1. Posisi render diinterpolasi eksponensial (`render += (target-render)*rate`),
 *      sehingga lompatan grid 4×/detik dari sim.tick(dt=0.25) berubah jadi glide.
 *   2. Kecepatan nyata (grid/detik) menentukan state: walk / work / eat / idle.
 *   3. Fase langkah menumpuk dari JARAK tempuh (bukan waktu) → kaki tidak
 *      "berenang" saat aktor berhenti, konsisten di semua fps.
 *   4. Pose = geser vertikal (bob), squash-stretch, lean, dan mirror arah.
 *
 * Urutan gambar: painter (x+y asc) memakai POSISI RENDER, supaya aktor yang
 * sedang menyeberang tidak tertukar depth-nya dengan yang diam.
 * Kalau avatar 3D belum siap, jatuh ke kotak warna (tidak pernah blank).
 */
(() => {
  const canvas = document.getElementById('c');
  if (!canvas) return;
  const cv = document.createElement('canvas');
  cv.id = 'actors';
  Object.assign(cv.style, {
    position: 'fixed', inset: '0', width: '100vw', height: '100vh',
    pointerEvents: 'none', zIndex: '2',
    imageRendering: 'auto',
  });
  document.body.append(cv);
  const ctx = cv.getContext('2d');

  let dpr = 1;
  function size() {
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(innerWidth * dpr);
    cv.height = Math.round(innerHeight * dpr);
  }
  addEventListener('resize', size);
  size();

  const ART = { tileW: 40, tileH: 20 };
  const artCenter = (x, y) => ({
    x: (x - y) * ART.tileW + ART.tileW,
    y: (x + y) * ART.tileH + ART.tileH,
  });

  // grid → css px, memakai view milik app.js (device px)
  function project(ax, ay) {
    const v = window.RCView;
    if (!v) return null;
    const s = canvas.width / innerWidth || 1;     // device px per css px
    return {
      x: (ax * v.view.s + v.view.x) / s,
      y: (ay * v.view.s + v.view.y) / s,
      k: v.view.s / s,                            // skala art → css px
    };
  }

  /* ---------------------------------------------------------------- tuning */
  const LERP = 9;          // 1/detik: makin besar makin cepat menyusul target
  const WALK_EPS = 0.35;   // grid/detik: di bawah ini dianggap berhenti
  const CADENCE = 1.7;     // siklus langkah per tile yang ditempuh
  const PHASE0 = 0.9;      // "langkah kaki" per grid unit (untuk lean/ayun)
  const SNAP = 0.0005;     // grid: dianggap sampai

  /* ------------------------------------------------- state per aktor (id) */
  // key = 'c:<id>' untuk pelanggan, 's:<id>' untuk staff (id bisa bentrok)
  const states = new Map();
  let stamp = 0;

  function stateOf(key, a) {
    let s = states.get(key);
    if (!s) {
      s = {
        rx: a.x, ry: a.y,       // posisi render (grid)
        tx: a.x, ty: a.y,       // target terakhir
        speed: 0,               // grid/detik (diukur dari render, bukan target)
        phase: 0,               // fase langkah (menumpuk dari jarak)
        t: 0,                   // waktu hidup (detik) untuk idle/eat
        dir: 1,                 // 1 = hadap kanan, -1 = kiri
        mode: 'idle',
        seen: stamp,
      };
      states.set(key, s);
    }
    return s;
  }

  function update(s, a, dt) {
    s.seen = stamp;
    s.t += dt;

    // target bergerak? (sim hanya menggeser target tiap step 0.25 s)
    s.tx = a.x; s.ty = a.y;

    // interpolasi eksponensial: bebas fps, tidak pernah "teleport"
    const k = 1 - Math.exp(-LERP * dt);
    const px = s.rx, py = s.ry;
    s.rx += (s.tx - s.rx) * k;
    s.ry += (s.ty - s.ry) * k;
    if (Math.abs(s.tx - s.rx) < SNAP) s.rx = s.tx;
    if (Math.abs(s.ty - s.ry) < SNAP) s.ry = s.ty;

    // kecepatan nyata dari perpindahan render
    const dx = s.rx - px, dy = s.ry - py;
    const dist = Math.hypot(dx, dy);
    const inst = dt > 0 ? dist / dt : 0;
    s.speed += (inst - s.speed) * (1 - Math.exp(-14 * dt));  // smoothing
    if (dist > 1e-4) s.dir = dx < 0 ? -1 : dx > 0 ? 1 : s.dir;

    // state: data sim yang ada, tanpa mengarang status baru
    const walking = s.speed > WALK_EPS;
    if (a.status === 'eating') s.mode = 'eat';
    else if (walking) s.mode = 'walk';
    else if (a.role === 'customer' || a.role === 'rest') s.mode = 'idle';
    else s.mode = 'work';

    // fase langkah diturunkan dari jarak tempuh → tidak "berenang" saat diam
    s.phase += dist * CADENCE * PHASE0;
    if (s.phase > 1e6) s.phase %= 1000;
    return s;
  }

  /* --------------------------------------------------------------- pose ops */
  // pose(s, k) → { bobY, sx, sy, ang } semuanya dalam css px / radian
  function pose(s, k, h) {
    const TAU = Math.PI * 2;
    if (s.mode === 'walk') {
      const hop = Math.abs(Math.sin(Math.PI * s.phase));      // 2 langkah/siklus
      const sway = Math.sin(TAU * s.phase);
      return {
        bobY: hop * 1.6 * k,
        sx: 1 + 0.012 * (hop - 0.5),
        sy: 1 - 0.02 * (hop - 0.5),
        ang: s.dir * 0.02 + sway * 0.012,
        shadow: 1 - hop * 0.18,
      };
    }
    if (s.mode === 'work') {
      const b = Math.abs(Math.sin(TAU * s.t * 1.1));
      return { bobY: b * 1.5 * k, sx: 1 - 0.01 * b, sy: 1 + 0.014 * b, ang: 0, shadow: 1 };
    }
    if (s.mode === 'eat') {
      const b = Math.abs(Math.sin(TAU * s.t * 1.6));
      return { bobY: b * 1.1 * k, sx: 1, sy: 1 + 0.010 * b, ang: s.dir * 0.05, shadow: 1 };
    }
    // idle: napas lambat
    const b = Math.sin(TAU * s.t * 0.35);
    return { bobY: b * 0.5 * k, sx: 1 - 0.004 * b, sy: 1 + 0.006 * b, ang: 0, shadow: 1 };
  }

  const FALLBACK = { cook: '#fff8e9', waiter: '#5798bd', customer: '#b984b7' };
  function blob(role, x, y, k, dir, bobY) {
    ctx.save();
    ctx.translate(x, y - bobY);
    ctx.fillStyle = '#00000033';
    ctx.beginPath(); ctx.ellipse(0, 0, 14 * k, 7 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.scale(dir, 1);
    ctx.fillStyle = FALLBACK[role] || '#ccc';
    ctx.strokeStyle = '#5d422f'; ctx.lineWidth = 2 * k;
    ctx.beginPath(); ctx.roundRect(-10 * k, -29 * k, 20 * k, 23 * k, 7 * k); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#efc39a';
    ctx.beginPath(); ctx.ellipse(0, -37 * k, 15 * k, 14 * k, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function shadow(x, y, k, sq) {
    ctx.save();
    ctx.globalAlpha = 0.20 * sq;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(x, y + 1 * k, 15 * k * (0.85 + 0.15 * sq), 6.5 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  let badFrame = 0, lastTime = performance.now();
  let lastPrune = 0;
  let lastBubbleFont = '';                               // font yang dipakai bubble terakhir (probe headless)

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    if (document.hidden) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sim = window.RC_SIM;
    const av = window.RC_AVATAR;
    if (!sim || !window.RCView) return;
    let snap;
    try { snap = sim.snapshot(); } catch { return; }

    const list = [
      ...(snap.staff || []).map(a => ({ ...a, role: a.role || 'waiter', _key: 's:' + a.id })),
      ...(snap.customers || []).map(a => ({ ...a, role: 'customer', _key: 'c:' + a.id })),
    ];

    stamp++;
    // 1) update semua state, lalu 2) urutkan pakai POSISI RENDER
    for (const a of list) a._s = update(stateOf(a._key, a), a, dt);
    list.sort((a, b) => (a._s.rx + a._s.ry) - (b._s.rx + b._s.ry));

    for (const a of list) {
      const st = a._s;
      const art = artCenter(st.rx, st.ry);
      const p = project(art.x, art.y);
      if (!p) return;
      const k = Math.max(0.35, Math.min(2.2, p.k));
      const w = 72 * k, h = 72 * k;
      const po = pose(st, k, h);
      const fx = p.x, fy = p.y - po.bobY;

      shadow(p.x, p.y, k, po.shadow);

      let drew = false;
      if (av && av.composer) {
        try {
          // seed = id aktor; khusus cook milik pemain, pakai pilihan dari tutorial
          const seed = (a.role === 'cook' && Number.isFinite(window.RC_COOK_SEED))
            ? window.RC_COOK_SEED : (a.id ?? 1);
          // Frame berpose (kaki/lengan benar-benar bergerak). Walk: 1 siklus = 2 langkah
          // = 2 unit fase jarak. Work/eat: siklus berbasis waktu. Fallback ke sprite statis
          // selagi frame belum dibangun (av.posed sudah menanganinya).
          const phase = st.mode === 'walk' ? st.phase * 0.5
            : st.mode === 'eat' ? st.t * 1.2
            : st.mode === 'work' ? st.t * 0.9 : 0;
          const sprite = (av.posed && st.mode !== 'idle')
            ? av.posed(a.role, seed, st.mode, phase)
            : av.sprite(a.role, seed);
          if (sprite) {
            ctx.save();
            ctx.translate(fx, fy);
            if (st.dir < 0) ctx.scale(-1, 1);           // mirror, bukan frame lain
            ctx.scale(po.sx, po.sy);                    // squash anchored di kaki
            if (po.ang) {
              const py = -h * 0.5;                      // pivot sekitar pinggul
              ctx.translate(0, py); ctx.rotate(po.ang); ctx.translate(0, -py);
            }
            ctx.drawImage(sprite, -w / 2, -h * 0.86, w, h);
            ctx.restore();
            drew = true;
          }
        } catch { badFrame++; }
      }
      if (!drew) blob(a.role, fx, fy, k, st.dir, 0);

      const topY = fy - h * 0.9;
      if (a.status === 'waiting') bubble(fx, topY - 8 * k, '…', '#ffffff', '#604421');
      else if (a.status === 'ready') bubble(fx, topY - 8 * k, '!', '#ffe08a', '#a04f00');
    }

    if (now - lastPrune > 2000) {                        // buang aktor yang sudah pergi
      lastPrune = now;
      for (const [key, s] of states) if (stamp - s.seen > 120) states.delete(key);
    }
  }

  function bubble(x, y, text, bg, fg) {
    ctx.save();
    // Font asli Restaurant City (media/19_...Huggable.ttf via @font-face hud.css),
    // bukan font sistem: teks canvas harus sama dengan HUD DOM.
    const face = (window.RCTextLayer && window.RCTextLayer.faceOf('Fontdinerdotcom Huggable'))
      || "'Huggable', 'Trebuchet MS', sans-serif";
    ctx.font = `600 16px ${face}`;
    lastBubbleFont = ctx.font;                           // ctx.restore() mengembalikan font lama, jadi simpan di sini
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // Ukur dengan font asli; bila font belum selesai dimuat, `fonts.check` false
    // dan lebar fallback dipakai — bubble digambar ulang tiap frame, jadi
    // setelah font siap lebarnya ikut terkoreksi sendiri.
    const w = Math.max(22, ctx.measureText(text).width + 14);
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#00000022'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - 12, w, 24, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = fg; ctx.fillText(text, x, y + 1);
    ctx.restore();
  }

  // Muat font asli sejak awal supaya lebar bubble sudah benar saat frame
  // pertama staff berstatus waiting/ready (canvas tidak menunggu layout DOM).
  if (document.fonts && document.fonts.load) {
    Promise.all([
      document.fonts.load('600 16px Huggable'),
      document.fonts.load('16px Huggable'),
    ]).catch(() => {});
  }

  requestAnimationFrame(frame);

  // grid -> css px (center tile), dipakai juga oleh mode penempatan furnitur
  function screenOf(gx, gy) {
    const p = project((gx - gy) * ART.tileW + ART.tileW, (gx + gy) * ART.tileH + ART.tileH);
    return p ? { x: p.x, y: p.y, k: p.k } : null;
  }
  // css px -> grid (kebalikan artCenter + project)
  function tileAt(cssX, cssY) {
    const v = window.RCView;
    if (!v) return null;
    const sc = cv.width / innerWidth || 1;         // device px per css px
    const ax = (cssX * sc - v.view.x) / v.view.s;
    const ay = (cssY * sc - v.view.y) / v.view.s;
    const u = (ax - ART.tileW) / ART.tileW;        // x - y
    const w = (ay - ART.tileH) / ART.tileH;        // x + y
    return { x: Math.round((u + w) / 2), y: Math.round((w - u) / 2) };
  }

  // Probe untuk verifikasi headless: posisi render vs target, kecepatan, fase.
  window.RC_ACTORS = {
    canvas: cv,
    screenOf,
    tileAt,
    tuning: { LERP, WALK_EPS, CADENCE, PHASE0 },
    // Uji visual headless: gambar bubble di posisi layar tertentu tanpa
    // menunggu status staff (font asli vs fallback jadi bisa dibuktikan).
    bubbleAt: (x, y, text) => { bubble(x, y, text, '#ffffff', '#604421'); return lastBubbleFont; },
    inspect: () => [...states.entries()].map(([key, s]) => ({
      key, mode: s.mode, rx: +s.rx.toFixed(4), ry: +s.ry.toFixed(4),
      tx: s.tx, ty: s.ty, speed: +s.speed.toFixed(4), phase: +s.phase.toFixed(4),
      dir: s.dir, gap: +Math.hypot(s.tx - s.rx, s.ty - s.ry).toFixed(4),
    })),
    stats: () => {
      const snap = window.RC_SIM?.snapshot?.();
      const n = (snap?.staff?.length || 0) + (snap?.customers?.length || 0);
      const modes = { walk: 0, work: 0, eat: 0, idle: 0 };
      let moving = 0;
      for (const s of states.values()) { modes[s.mode] = (modes[s.mode] || 0) + 1; if (s.mode === 'walk') moving++; }
      return { fallbacks: badFrame, actors: n, tracked: states.size, moving, modes };
    },
  };
})();
