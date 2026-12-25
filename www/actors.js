/* actors.js?v=20261225a — gambar staff & pelanggan di atas kanvas WebGL.
 *
 * Tidak menyentuh wasm/app.js: overlay 2D transparan di atas #c, membaca
 * window.RC_SIM.snapshot() tiap frame lalu memetakan grid → layar:
 *
 *   scene.js?v=20261225a: T(gx,gy) = ((gx-gy)*40, (gx+gy)*20)     (koordinat art)
 *   tile center            = T + (40, 20)
 *   layar (css px)         = art * view.s + view.x  , dibagi rasio DPR kanvas
 *
 * ANIMASI:
 *
 *   avatar-sheet.js?v=20261225a mendukung animasi berpose 8-arah per (role,seed) melalui
 *   av.posed(role, seed, mode, phase, faceDir), dengan fallback otomatis ke
 *   sprite statis (dan mirror arah) selagi frame belum selesai dibangun:
 *
 *   1. Posisi render diinterpolasi eksponensial (`render += (target-render)*rate`),
 *      sehingga lompatan grid 4×/detik dari sim.tick(dt=0.25) berubah jadi glide.
 *   2. Kecepatan nyata (grid/detik) menentukan state: walk / work / eat / idle.
 *   3. Fase langkah menumpuk dari JARAK tempuh (bukan waktu) → kaki tidak
 *      "berenang" saat aktor berhenti, konsisten di semua fps.
 *   4. Pose sekunder = geser vertikal (bob), squash-stretch, dan lean.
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

  /* --------------------------------------------- ikon resep untuk bubble HUD
   * Ikon makanan ASLI berasal dari game_asset.swf (FoodItem0..92, Soup3..6).
   * Peta nama resep → kelas sprite hidup di recipe-icons.js yang dimuat
   * DINAMIS di sini (index.html tidak boleh diubah), jadi bubble digambar
   * ulang tiap frame dan otomatis berisi ikon begitu peta siap. Kalau peta
   * gagal dimuat, HUD jatuh ke bubble teks lama — tidak pernah kosong.
   */
  const iconsReady = (() => {
    // Tabel ikon EKSPLISIT (112 resep → FoodItem/DrinkItem asli) harus siap
    // sebelum recipe-icons.js membaca window.RC_RECIPE_ICON_TABLE.
    const loadOne = src => new Promise(resolve => {
      const el = document.createElement('script');
      el.src = src;
      el.async = false;
      el.onload = () => resolve(true);
      el.onerror = () => resolve(false);
      document.head.append(el);
    });
    const loadScript = async () => {
      if (window.RC_RECIPE_ICONS) return true;
      if (!window.RC_RECIPE_ICON_TABLE) await loadOne('recipe-icons-explicit.js');
      if (!window.RC_RECIPE_ICONS) await loadOne('recipe-icons.js');
      return !!window.RC_RECIPE_ICONS;
    };
    /* Ikon makanan hidup di library `game_asset`, yang TIDAK dimuat saat boot
     * (app.js default hanya indoor_asset). Tanpa ini `__rcAtlas('FoodItem52')`
     * mengembalikan RGBA 100% transparan. Jadi library-nya dimuat lazy di sini,
     * lalu peta resep di-reload supaya verifikasi kelas memakai katalog baru. */
    const loadFoodLib = async () => {
      // __rcAddLib/__rcAtlas baru dipasang setelah wasm boot di app.js, sedangkan
      // script ini bisa dieksekusi lebih dulu — tunggu (maks 30 s) sampai ada.
      for (let i = 0; i < 600 && typeof window.__rcAddLib !== 'function'; i++) {
        await new Promise(r => setTimeout(r, 50));
      }
      if (typeof window.__rcAddLib !== 'function') return false;
      try {
        if (typeof window.__rcAddPack === 'function') await window.__rcAddPack('game_asset');
        const n = await window.__rcAddLib('game_asset');
        if (typeof window.__rcLoadTex === 'function') await window.__rcLoadTex('game_asset');
        if (window.RC_RECIPE_ICONS && window.RC_RECIPE_ICONS.reload) window.RC_RECIPE_ICONS.reload();
        return n > 0;
      } catch { return false; }
    };
    return loadScript().then(async ok => {
      if (!ok) return false;
      await loadFoodLib();
      return true;
    });
  })();
  let iconsOk = !!window.RC_RECIPE_ICONS;
  iconsReady.then(v => { iconsOk = v; });

  const ICON_PX = 128;                     // resolusi atlas per ikon (RGBA)
  const spriteCache = new Map();           // kelas → canvas (hanya yang berisi)
  let lastIconCls = '';                    // kelas ikon bubble terakhir (probe headless)

  // Pre-load SWF FryingPan + AnimatedFlame (indoor_asset) lazily once RC_SWF is ready
  const cookFx = { pan: null, flames: [], loaded: false, loading: false };
  function ensureCookFx() {
    if (cookFx.loaded || cookFx.loading) return;
    const S = window.RC_SWF;
    if (!S || typeof window.__rcBox !== 'function' || typeof window.__rcAtlas !== 'function') return;
    const getSpr = (k, f = 0, sc = 1.0) => (typeof S.getSprite === 'function' ? S.getSprite(k, f, sc) : S.sprite(k, f, sc));
    const populate = () => {
      const pan = getSpr('indoor_asset:FryingPan', 0, 1.0) || getSpr('FryingPan', 0, 1.0);
      const flames = [];
      for (let f = 0; f < 7; f++) {
        const fl = getSpr('indoor_asset:AnimatedFlame', f, 1.0) || getSpr('AnimatedFlame', f, 1.0);
        if (fl && fl.cv) flames.push(fl);
      }
      if (pan && pan.cv) cookFx.pan = pan;
      if (flames.length) cookFx.flames = flames;
      if (cookFx.pan || cookFx.flames.length) cookFx.loaded = true;
    };
    populate();
    if (!cookFx.loaded && typeof S.ensureLibs === 'function') {
      cookFx.loading = true;
      S.ensureLibs(['indoor_asset']).then(() => {
        cookFx.loading = false;
        populate();
      }).catch(() => { cookFx.loading = false; });
    }
  }

  function iconSprite(recipeName) {
    if (window.RC_SWF) {
      const k = 'swf:' + String(recipeName || '');
      if (spriteCache.has(k)) return spriteCache.get(k);
      const map = window.RC_RECIPE_ICONS;
      let cls = null;
      try { cls = map && map.resolve ? map.resolve(recipeName) : null; } catch {}
      if (!cls) cls = /salad/i.test(recipeName || '') ? 'FoodItem1' : 'FoodItem0';
      const sp = window.RC_SWF.sprite(cls, 0, 1.0);
      if (sp && sp.cv) {
        sp.cv._cls = cls;
        spriteCache.set(k, sp.cv);
        return sp.cv;
      }
    }
    const map = window.RC_RECIPE_ICONS;
    if (!map || !iconsOk || typeof window.__rcAtlas !== 'function') return null;
    let cls;
    try { cls = map.resolve(recipeName); } catch { return null; }
    if (!cls) return null;
    if (spriteCache.has(cls)) return spriteCache.get(cls);
    try {
      const px = window.__rcAtlas(cls + ';0;0;1;1', ICON_PX);
      if (!px || !px.length) return null;      // atlas belum siap: JANGAN cache
      const c = document.createElement('canvas');
      c.width = c.height = ICON_PX;
      const g = c.getContext('2d');
      g.putImageData(new ImageData(new Uint8ClampedArray(px), ICON_PX, ICON_PX), 0, 0);
      // Bukti sprite benar-benar berisi (bukan kotak kosong).
      const data = g.getImageData(0, 0, ICON_PX, ICON_PX).data;
      let solid = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 8) solid++;
      if (!solid) return null;                 // kosong: jangan cache, coba lagi nanti
      c._solid = solid;
      c._cls = cls;
      spriteCache.set(cls, c);
      return c;
    } catch { return null; }
  }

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
    if (!v || !v.view || !innerWidth) return null;
    const s = canvas.width / innerWidth || 1;     // device px per css px
    const x = (ax * v.view.s + v.view.x) / s;
    const y = (ay * v.view.s + v.view.y) / s;
    const k = v.view.s / s;                       // skala art → css px
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(k)) return null;
    return { x, y, k };
  }


  // Petakan delta grid (dx, dy) ke 8 arah isometris avatar-sheet (0..7)
  // Proyeksi layar: sx = dx - dy, sy = dx + dy
  // Di avatar-sheet: dir=0 yaw=-90° (kiri), dir=2 yaw=0° (depan), dir=4 yaw=+90° (kanan), dir=6 yaw=180° (belakang)
  function isoDir(dx, dy, fallback = 2) {
    const sx = dx - dy, sy = dx + dy;
    if (Math.hypot(sx, sy) < 1e-4) return fallback;
    const ang = Math.atan2(sy, sx); // 0=kanan, PI/2=bawah/depan, PI=kiri, -PI/2=atas/belakang
    // Map: PI->0, PI/2->2, 0->4, -PI/2->6
    const raw = Math.round(((Math.PI - ang) / (Math.PI / 4))) % 8;
    return (raw + 8) % 8;
  }

  function faceToward(s, dx, dy) {
    const sx = dx - dy;
    if (sx < -1e-4) s.dir = -1;
    else if (sx > 1e-4) s.dir = 1;
    s.faceDir = isoDir(dx, dy, s.faceDir);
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
  const exitingActors = new Map(); // key -> { id, role, s, outX, outY, elapsed, maxTime }
  let stamp = 0;

  function getDoorInfo(itemsById) {
    let door = null;
    if (itemsById) {
      for (const it of itemsById.values()) {
        if (it && it.name && !/outdoor/i.test(it.name) && /door/i.test(it.name)) door = it;
      }
    }
    const dx = door ? door.x : 0;
    const dy = door ? door.y : 4;
    const rightWall = (dy === 0 && dx !== 0);
    return {
      id: door ? door.id : null,
      x: dx,
      y: dy,
      outX: rightWall ? dx : dx - 1.35,
      outY: rightWall ? dy - 1.35 : dy,
    };
  }

  function stateOf(key, a, doorInfo) {
    let s = states.get(key);
    if (!s) {
      let ix = Number.isFinite(a.x) ? a.x : 0;
      let iy = Number.isFinite(a.y) ? a.y : 0;
      let enteringDoor = false;
      let initFaceDir = 2;
      if (a.role === 'customer' && a.status === 'enter' && doorInfo
          && Math.hypot(ix - doorInfo.x, iy - doorInfo.y) <= 1.5) {
        ix = doorInfo.outX;
        iy = doorInfo.outY;
        enteringDoor = true;
        initFaceDir = isoDir(doorInfo.x - ix, doorInfo.y - iy, 2);
        window.RC_ROOM?.triggerDoorAnim?.(doorInfo.id);
      }
      s = {
        rx: ix, ry: iy,         // posisi render (grid)
        tx: Number.isFinite(a.x) ? a.x : ix,
        ty: Number.isFinite(a.y) ? a.y : iy,
        speed: enteringDoor ? 1.8 : 0,
        phase: 0,               // fase langkah (menumpuk dari jarak)
        t: 0,                   // waktu hidup (detik) untuk idle/eat
        dir: 1,                 // 1 = hadap kanan, -1 = kiri
        faceDir: initFaceDir,   // 0..7 arah isometris asli
        mode: enteringDoor ? 'walk' : 'idle',
        lastStatus: a.status || '',
        id: a.id,
        role: a.role,
        enteringDoor,
        seen: stamp,
      };
      states.set(key, s);
    }
    return s;
  }

  function update(s, a, dt, itemsById, liveMap) {
    s.seen = stamp;
    s.t += dt;
    s.lastStatus = a.status || s.lastStatus;

    const live = a._live;
    const seated = a.role === 'customer' && live && (a.status === 'waiting' || a.status === 'ready' || a.status === 'eating');
    const chair = seated && live.chair != null ? itemsById.get(live.chair) : null;
    const table = seated && live.table != null ? itemsById.get(live.table) : null;

    // Jika pelanggan sudah duduk, dudukkan tepat di bantalan kursi (sedikit mundur dari tepi meja)
    const seatBackX = (chair && table) ? Math.sign(chair.x - table.x) * 0.10 : 0;
    const seatBackY = (chair && table) ? Math.sign(chair.y - table.y) * 0.10 : 0;
    const rawTx = chair ? (chair.x + seatBackX) : a.x;
    const rawTy = chair ? (chair.y + seatBackY) : a.y;
    s.tx = Number.isFinite(rawTx) ? rawTx : (Number.isFinite(s.tx) ? s.tx : 0);
    s.ty = Number.isFinite(rawTy) ? rawTy : (Number.isFinite(s.ty) ? s.ty : 0);
    if (!Number.isFinite(s.rx)) s.rx = s.tx;
    if (!Number.isFinite(s.ry)) s.ry = s.ty;
    s.seated = !!chair;
    s.chair = chair || null;
    s.table = table || null;
    s.stove = null;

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
    s.speed += (inst - s.speed) * (1 - Math.exp(-14 * dt));
    if (dist > 1e-4) {
      faceToward(s, dx, dy);
    }

    const walking = s.speed > WALK_EPS;
    if (a.role === 'customer') {
      if (chair && !walking) {
        if (table) faceToward(s, table.x - chair.x, table.y - chair.y);
        s.mode = a.status === 'eating' ? 'eat' : 'sit';
      } else if (walking) {
        s.mode = 'walk';
      } else {
        s.mode = a.status === 'eating' ? 'eat' : 'idle';
      }
    } else if (a.role === 'rest') {
      s.mode = 'idle';
    } else if (a.role === 'cleaner' || a.role === 'janitor') {
      s.mode = walking ? 'walk' : 'clean';
    } else if (a.role === 'waiter') {
      const serving = live && live.job && live.job.type === 'serve';
      if (walking) {
        s.mode = serving ? 'waiterWalk' : 'walk';
      } else if (serving) {
        const targetC = liveMap && live.job.customer != null ? liveMap.get('c:' + live.job.customer) : null;
        const targetItem = targetC && targetC.table != null ? itemsById.get(targetC.table)
          : targetC && targetC.chair != null ? itemsById.get(targetC.chair) : null;
        if (targetItem) faceToward(s, targetItem.x - s.rx, targetItem.y - s.ry);
        s.mode = 'waiterWork';
      } else {
        s.mode = 'idle';
      }
    } else {
      // cook / chef
      const cooking = live && live.job && live.job.type === 'cook';
      if (walking) {
        s.mode = 'walk';
      } else if (cooking) {
        const stove = live.job.stove != null ? itemsById.get(live.job.stove) : null;
        if (stove) {
          s.stove = stove;
          faceToward(s, stove.x - s.rx, stove.y - s.ry);
        }
        s.mode = 'work';
      } else {
        // Standby di samping kompor: tetap menghadap kompor terdekat
        let nearStove = null, bestD = 2.5;
        for (const it of itemsById.values()) {
          if (/stove|oven|grill/i.test(it.name || '')) {
            const d = Math.hypot(it.x - s.rx, it.y - s.ry);
            if (d < bestD) { bestD = d; nearStove = it; }
          }
        }
        if (nearStove) {
          s.stove = nearStove;
          faceToward(s, nearStove.x - s.rx, nearStove.y - s.ry);
        }
        s.mode = 'idle';
      }
    }

    // fase langkah diturunkan dari jarak tempuh → tidak "berenang" saat diam
    s.phase += dist * CADENCE * PHASE0;
    if (s.phase > 1e6) s.phase %= 1000;
    return s;
  }

  /* --------------------------------------------------------------- pose ops */
  // pose(s, k) → { bobY, sx, sy, ang } semuanya dalam css px / radian
  function pose(s, k, h) {
    const TAU = Math.PI * 2;
    if (s.mode === 'walk' || s.mode === 'waiterWalk') {
      const hop = Math.abs(Math.sin(Math.PI * s.phase));
      const sway = Math.sin(TAU * s.phase);
      return {
        bobY: hop * 2.4 * k,
        sx: 1 + 0.018 * (hop - 0.5),
        sy: 1 - 0.028 * (hop - 0.5),
        ang: sway * 0.025,
        shadow: 1 - hop * 0.22,
      };
    }
    if (s.mode === 'work') {
      const toss = Math.abs(Math.sin(TAU * s.t * 1.8));
      const sway = Math.sin(TAU * s.t * 1.8);
      return { bobY: toss * 2.6 * k, sx: 1 - 0.018 * toss, sy: 1 + 0.024 * toss, ang: sway * 0.055, shadow: 1 };
    }
    if (s.mode === 'clean') {
      const sweep = Math.sin(TAU * s.t * 1.5);
      const b = Math.abs(sweep);
      return { bobY: b * 1.8 * k, sx: 1 + 0.015 * b, sy: 0.98 - 0.015 * b, ang: sweep * 0.07, shadow: 1 };
    }
    if (s.mode === 'waiterWork') {
      const b = Math.sin(TAU * s.t * 1.2);
      return { bobY: Math.abs(b) * 1.1 * k, sx: 1, sy: 1, ang: s.dir * 0.035 * b, shadow: 1 };
    }
    if (s.mode === 'sit') {
      const b = Math.sin(TAU * s.t * 0.48);
      return { bobY: 8.5 * k + b * 0.5 * k, sx: 1.0, sy: 0.93, ang: b * 0.012, shadow: 0.45 };
    }
    if (s.mode === 'eat') {
      const scoop = Math.sin(TAU * s.t * 1.45);
      const chew = Math.abs(Math.sin(TAU * s.t * 2.9));
      return {
        bobY: 8.5 * k + chew * 1.1 * k,
        sx: 1 + 0.015 * chew,
        sy: 0.93 + 0.014 * chew,
        ang: s.dir * (0.03 + 0.035 * scoop),
        shadow: 0.45,
      };
    }
    // idle: napas lambat
    const b = Math.sin(TAU * s.t * 0.35);
    return { bobY: b * 0.5 * k, sx: 1 - 0.004 * b, sy: 1 + 0.006 * b, ang: 0, shadow: 1 };
  }

  const FALLBACK = {
    cook: '#fff8e9', chef: '#fff8e9', waiter: '#5798bd',
    cleaner: '#6bbf8a', janitor: '#6bbf8a', rest: '#9aa8b8', customer: '#b984b7',
  };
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

  const MESS_ING_MAP = {
    BananaPeel: 'Banana',
    AppleCore: 'Apple',
    PizzaSlice: 'Cheese',
    SodaCan: 'Ice',
  };
  let messLibRequested = false;
  function drawFloorMess(snap) {
    const messList = snap && snap.mess;
    if (!messList || !messList.length || !window.RC_SWF) return;
    if (!messLibRequested && window.RC_SWF.ensureLibs) {
      messLibRequested = true;
      window.RC_SWF.ensureLibs(['ingredient_asset']).catch(() => {});
    }
    for (const m of messList) {
      const art = artCenter(m.x, m.y);
      const p = project(art.x, art.y);
      if (!p) continue;
      const k = Math.max(0.35, Math.min(2.2, p.k));
      const ing = MESS_ING_MAP[m.cls] || 'Banana';
      const spr = window.RC_SWF.sprite ? window.RC_SWF.sprite(ing, 0, 0.9) : null;
      ctx.save();
      ctx.translate(p.x, p.y + 4 * k);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 6 * k, 14 * k, 6 * k, 0, 0, Math.PI * 2);
      ctx.fill();
      if (spr && spr.cv) {
        ctx.rotate(((m.id % 5) - 2) * 0.22);
        const sz = 28 * k;
        const sc = Math.min(sz / Math.max(1, spr.w), sz / Math.max(1, spr.h));
        const dw = spr.w * sc, dh = spr.h * sc;
        ctx.drawImage(spr.cv, -dw / 2, -dh / 2, dw, dh);
      }
      ctx.restore();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dtRaw = Math.max(0, (now - lastTime) / 1000);
    const dt = Math.min(0.1, dtRaw);   // cap untuk animasi; popup pakai waktu nyata
    lastTime = now;
    if (document.hidden) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sim = window.RC_SIM;
    const av = window.RC_AVATAR;
    if (!sim || !window.RCView || !window.RCView.view) return;
    let snap;
    try { snap = sim.snapshot(); } catch { return; }

    const list = [
      ...(snap.staff || []).map(a => ({ ...a, role: a.role || 'waiter', _key: 's:' + a.id })),
      ...(snap.customers || []).map(a => ({ ...a, role: 'customer', _key: 'c:' + a.id })),
    ];

    // snapshot() actornya TIDAK membawa recipe/patience → ambil dari state sim
    // asli. Dibungkus try/catch supaya perubahan bentuk sim tidak mematikan HUD.
    const live = new Map();
    const itemsById = new Map();
    try {
      const stAll = sim.sim && sim.sim.state;
      if (Array.isArray(stAll?.customers)) for (const c of stAll.customers) live.set('c:' + c.id, c);
      if (Array.isArray(stAll?.staff)) for (const sf of stAll.staff) live.set('s:' + sf.id, sf);
      if (Array.isArray(stAll?.items)) for (const it of stAll.items) itemsById.set(it.id, it);
    } catch { /* abaikan */ }

    const doorInfo = getDoorInfo(itemsById);
    stamp++;
    // 1) update semua state, lalu 2) urutkan pakai POSISI RENDER
    for (const a of list) {
      a._live = live.get(a._key) || null;
      a._s = update(stateOf(a._key, a, doorInfo), a, dt, itemsById, live);
    }
    // Deteksi pelanggan yang baru keluar lewat pintu -> pindahkan ke exitingActors agar berjalan mulus ke trotoar
    for (const [key, s] of states) {
      if (s.seen === stamp - 1 && key.startsWith('c:') && s.lastStatus === 'leave' && !exitingActors.has(key)) {
        exitingActors.set(key, {
          id: s.id,
          role: 'customer',
          _key: key,
          status: 'exiting',
          s,
          outX: doorInfo.outX,
          outY: doorInfo.outY,
          elapsed: 0,
          maxTime: 0.95,
        });
        window.RC_ROOM?.triggerDoorAnim?.(doorInfo.id);
        states.delete(key);
        sitPos.delete(key);
      }
    }
    // Update & gabungkan exitingActors ke daftar render agar depth-sort menyatu
    for (const [key, ex] of exitingActors) {
      ex.elapsed += dt;
      if (ex.elapsed >= ex.maxTime) {
        exitingActors.delete(key);
        continue;
      }
      const s = ex.s;
      const kLerp = 1 - Math.exp(-LERP * 0.78 * dt);
      const px = s.rx, py = s.ry;
      s.rx += (ex.outX - s.rx) * kLerp;
      s.ry += (ex.outY - s.ry) * kLerp;
      const dx = s.rx - px, dy = s.ry - py;
      const dist = Math.hypot(dx, dy);
      if (dist > 1e-4) faceToward(s, dx, dy);
      s.mode = 'walk';
      s.speed = dt > 0 ? dist / dt : 1.5;
      s.phase += dist * CADENCE * PHASE0;
      s.t += dt;
      list.push({
        id: ex.id,
        role: 'customer',
        status: 'exiting',
        _key: key,
        _live: null,
        _s: s,
        _exitAlpha: Math.max(0, 1 - Math.max(0, (ex.elapsed - 0.42) / 0.50)),
      });
    }
    // Tutup ujung cap abu-abu 9px bawaan Wall2 yang mencuat di sudut atas bingkai pintu
    try {
      const stAll = sim.sim && sim.sim.state;
      const wallCls = (stAll && (stAll.skin?.wall || stAll.wall)) || 'Wall2';
      if (wallCls === 'Wall2' && Array.isArray(stAll?.items) && window.RC_MODE !== 'outdoor') {
        const WALL_TOP_Y = -117;
        const lintelH = 24;
        for (const it of stAll.items) {
          if (!it || !it.name || /outdoor/i.test(it.name) || !/door/i.test(it.name)) continue;
          const rightWall = (it.y === 0 && it.x !== 0);
          const tx = (it.x - it.y) * 40;
          const ty = (it.x + it.y) * 20;
          ctx.save();
          ctx.fillStyle = '#f7f7f5';
          ctx.beginPath();
          if (!rightWall) {
            const p0 = project(tx + 41, ty + WALL_TOP_Y + 1);
            const p1 = project(tx + 28, ty + WALL_TOP_Y + 7.5);
            const p2 = project(tx + 28, ty + WALL_TOP_Y + 7.5 + lintelH);
            const p3 = project(tx + 41, ty + WALL_TOP_Y + 1 + lintelH);
            if (p0 && p1 && p2 && p3) {
              ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y);
              ctx.closePath();
              ctx.fill();
            }
          } else {
            const p0 = project(tx + 39, ty + WALL_TOP_Y - 0.5);
            const p1 = project(tx + 52, ty + WALL_TOP_Y + 6);
            const p2 = project(tx + 52, ty + WALL_TOP_Y + 6 + lintelH);
            const p3 = project(tx + 39, ty + WALL_TOP_Y - 0.5 + lintelH);
            if (p0 && p1 && p2 && p3) {
              ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y);
              ctx.closePath();
              ctx.fill();
            }
          }
          ctx.restore();
        }
      }
    } catch (_) {}
    drawFloorMess(snap);
    list.sort((a, b) => (a._s.rx + a._s.ry) - (b._s.rx + b._s.ry));

    for (const a of list) {
      const st = a._s;
      const art = artCenter(st.rx, st.ry);
      const p = project(art.x, art.y);
      if (!p) continue;
      const k = Math.max(0.35, Math.min(2.2, p.k));
      const w = 98 * k, h = 98 * k;
      const po = pose(st, k, h);
      const fx = p.x, fy = p.y - po.bobY;

      const isSpawning = a.role === 'customer' && a.status !== 'exiting' && st.t < 0.4;
      const spawnProg = isSpawning ? Math.max(0, Math.min(1, st.t / 0.4)) : 1;
      const actorAlpha = a._exitAlpha != null ? a._exitAlpha : (isSpawning ? (0.18 + 0.82 * spawnProg) : 1);

      shadow(p.x, p.y, k * 1.15, po.shadow * actorAlpha);

      let drew = false;
      if (av && av.composer) {
        try {
          // seed = id aktor; khusus cook milik pemain, pakai pilihan dari tutorial
          const seed = ((a.role === 'cook' || a.role === 'chef') && Number.isFinite(window.RC_COOK_SEED))
            ? window.RC_COOK_SEED : (a.id ?? 1);
          // Frame berpose (kaki/lengan benar-benar bergerak). Walk: 1 siklus = 2 langkah
          // = 2 unit fase jarak. Work/eat: siklus berbasis waktu. Fallback ke sprite statis
          // selagi frame belum dibangun (av.posed sudah menanganinya).
          const phase = (st.mode === 'walk' || st.mode === 'waiterWalk') ? st.phase * 0.55
            : st.mode === 'eat' ? st.t * 1.45
            : st.mode === 'sit' ? st.t * 0.35
            : (st.mode === 'work' || st.mode === 'clean' || st.mode === 'waiterWork') ? st.t * 1.25 : 0;
          const posedSprite = av.posed
            ? av.posed(a.role, seed, st.mode, phase, st.faceDir)
            : null;
          const sprite = posedSprite || av.sprite(a.role, seed);
          if (sprite) {
            ctx.save();
            if (actorAlpha < 0.999) ctx.globalAlpha = actorAlpha;
            ctx.translate(fx, fy);
            // Sprite berpose sudah memuat arah asli; mirror hanya untuk fallback statis.
            if (!posedSprite && st.dir < 0) ctx.scale(-1, 1);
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

      // Efek hidup: uap memasak di kompor, piring masakan di meja saat makan, nampan makanan pelayan, Zzz istirahat, nama staf
      if (a.role !== 'customer') {
        // Nama staf halus di atas kepala (seperti Akira / Agustina / Insider di game asli)
        if (a.name) {
          ctx.save();
          ctx.font = `700 ${Math.max(10, Math.round(11 * k))}px ${bubbleFace()}`;
          ctx.textAlign = 'center';
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.strokeText(a.name, fx, fy - h * 0.92);
          ctx.fillStyle = '#2b241c';
          ctx.fillText(a.name, fx, fy - h * 0.92);
          ctx.restore();
        }
        // Chef memasak: SWF FryingPan + AnimatedFlame + uap masakan di atas kompor
        if (st.mode === 'work' && (a.role === 'cook' || a.role === 'chef')) {
          const spPos = st.stove ? project(artCenter(st.stove.x, st.stove.y).x, artCenter(st.stove.x, st.stove.y).y) : null;
          const sx0 = spPos ? spPos.x : fx + st.dir * 10 * k;
          const sy0 = spPos ? spPos.y - 22 * k : fy - 24 * k;
          if (st.stove && spPos) {
            ensureCookFx();
            const S = window.RC_SWF;
            if (cookFx.flames.length) {
              const fl = cookFx.flames[Math.floor(st.t * 12) % cookFx.flames.length];
              ctx.save();
              ctx.globalAlpha = 0.85 + 0.15 * Math.sin(st.t * 24);
              if (S && typeof S.drawFit === 'function') {
                S.drawFit(ctx, fl, sx0, sy0 + 4 * k, 24 * k, 28 * k);
              } else if (fl && fl.cv) {
                ctx.drawImage(fl.cv, sx0 - 12 * k, sy0 - 10 * k, 24 * k, 28 * k);
              }
              ctx.restore();
            }
            if (cookFx.pan) {
              const toss = -Math.abs(Math.sin(st.t * 5.6)) * 3.2 * k;
              const tilt = Math.sin(st.t * 5.6) * 0.08;
              ctx.save();
              ctx.translate(sx0, sy0 + 2 * k + toss);
              ctx.rotate(tilt);
              if (S && typeof S.drawFit === 'function') {
                S.drawFit(ctx, cookFx.pan, 0, 0, 34 * k, 22 * k);
              } else if (cookFx.pan.cv) {
                ctx.drawImage(cookFx.pan.cv, -17 * k, -11 * k, 34 * k, 22 * k);
              }
              ctx.restore();
            }
          }
          ctx.save();
          for (let pi = 0; pi < 3; pi++) {
            const prog = (st.t * 1.15 + pi * 0.33) % 1;
            const px = sx0 + Math.sin(st.t * 4.5 + pi * 2.1) * 8 * k;
            const py = sy0 - prog * 30 * k;
            ctx.globalAlpha = (1 - prog) * 0.62;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(px, py, (3.8 + prog * 4.8) * k, 0, Math.PI * 2);
            ctx.fill();
          }
          // Subtle golden sizzle sparkles above frying pan
          for (let si = 0; si < 2; si++) {
            const spg = (st.t * 2.1 + si * 0.5) % 1;
            const spx = sx0 + (si === 0 ? -1 : 1) * (5 + spg * 9) * k;
            const spy = sy0 - 4 * k - Math.sin(spg * Math.PI) * 14 * k;
            ctx.globalAlpha = (1 - spg) * 0.85;
            ctx.fillStyle = '#ffd54f';
            ctx.beginPath();
            ctx.arc(spx, spy, 2.2 * k, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        // Cleaner bersih-bersih: efek gelembung sabun & kilau bersih di lantai
        if (st.mode === 'clean' && (a.role === 'cleaner' || a.role === 'janitor')) {
          ctx.save();
          for (let ci = 0; ci < 3; ci++) {
            const prog = (st.t * 1.4 + ci * 0.33) % 1;
            const cx = fx + Math.cos(st.t * 3 + ci * 2.1) * 14 * k;
            const cy = fy - 4 * k - prog * 14 * k;
            ctx.globalAlpha = (1 - prog) * 0.78;
            ctx.fillStyle = ci % 2 === 0 ? '#b3e5fc' : '#ffffff';
            ctx.strokeStyle = '#4fc3f7';
            ctx.lineWidth = Math.max(0.8, 1.1 * k);
            ctx.beginPath();
            ctx.arc(cx, cy, (2.5 + prog * 2.5) * k, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }
        // Waiter mengantar makanan: nampan perak oval + piring masakan SWF asli di atasnya
        if (a.role === 'waiter' && a._live && a._live.job && a._live.job.type === 'serve') {
          const targetC = live.get('c:' + a._live.job.customer);
          const dish = targetC && targetC.recipe ? iconSprite(targetC.recipe) : null;
          const trayX = fx + st.dir * 13 * k;
          const trayY = fy - 42 * k + Math.sin(st.phase * Math.PI * 2) * 1.2 * k;
          ctx.save();
          ctx.fillStyle = '#d8dee6';
          ctx.strokeStyle = '#6c7785';
          ctx.lineWidth = Math.max(1, 1.5 * k);
          ctx.beginPath();
          ctx.ellipse(trayX, trayY + 6 * k, 14 * k, 5.5 * k, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (dish) {
            ctx.drawImage(dish, trayX - 12 * k, trayY - 12 * k, 24 * k, 24 * k);
          }
          ctx.restore();
        }
        // Indikator lelah/energi rendah berkedip halus di atas staf
        if (a.energy != null && a.energy < 25 && a.role !== 'rest') {
          const pulse = 0.55 + 0.45 * Math.sin(st.t * 5.2);
          const indY = fy - h * 0.92 - (a.name ? 15 * k : 4 * k);
          const indR = Math.max(5.5, 6.5 * k) * (0.94 + 0.1 * pulse);
          ctx.save();
          ctx.globalAlpha = 0.65 + 0.35 * pulse;
          ctx.beginPath();
          ctx.arc(fx, indY, indR, 0, Math.PI * 2);
          ctx.fillStyle = a.energy < 10 ? '#e0443c' : '#f59e0b';
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1.2, 1.6 * k);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = `700 ${Math.max(8, Math.round(9 * k))}px ${bubbleFace()}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('!', fx, indY + 0.5);
          ctx.restore();
        }
        // Pegawai istirahat: animasi Zzz mengambang
        if (a.role === 'rest') {
          const prog = (st.t * 0.6) % 1;
          ctx.save();
          ctx.globalAlpha = 1 - prog;
          ctx.font = `700 ${Math.round(13 * k)}px ${bubbleFace()}`;
          ctx.fillStyle = '#5c93d6';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.strokeText('Zzz', fx + 12 * k, fy - h * 0.85 - prog * 18 * k);
          ctx.fillText('Zzz', fx + 12 * k, fy - h * 0.85 - prog * 18 * k);
          ctx.restore();
        }
      } else if (a.status === 'eating' && st.table) {
        // Pelanggan sedang makan: piring putih + masakan SWF asli di atas permukaan meja + uap hangat
        const ox = st.chair ? (st.chair.x - st.table.x) * 0.22 : 0;
        const oy = st.chair ? (st.chair.y - st.table.y) * 0.22 : 0;
        const tArt = artCenter(st.table.x + ox, st.table.y + oy);
        const tp = project(tArt.x, tArt.y);
        const dish = a._live && a._live.recipe ? iconSprite(a._live.recipe) : null;
        if (tp) {
          const plateY = tp.y - 22 * k;
          ctx.save();
          // Crisp ceramic plate resting on the table surface
          ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
          ctx.beginPath();
          ctx.ellipse(tp.x, plateY + 5 * k, 13 * k, 5.5 * k, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#c8bfb4';
          ctx.lineWidth = Math.max(1, 1.3 * k);
          ctx.beginPath();
          ctx.ellipse(tp.x, plateY + 3.5 * k, 12.5 * k, 5.2 * k, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (dish) {
            ctx.drawImage(dish, tp.x - 13 * k, plateY - 14 * k, 26 * k, 26 * k);
          }
          // Warm rising food aroma steam
          for (let ei = 0; ei < 2; ei++) {
            const prog = (st.t * 0.95 + ei * 0.5) % 1;
            ctx.globalAlpha = (1 - prog) * 0.52;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(tp.x + Math.sin(st.t * 3.2 + ei * 2) * 4 * k, plateY - 12 * k - prog * 15 * k, (2.4 + prog * 2.6) * k, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // --- HUD: bubble ikon pesanan asli + patience bar + popup koin ---
      const topY = fy - h * 0.9;
      const liveC = a._live;
      const icon = (liveC && liveC.recipe) ? iconSprite(liveC.recipe) : null;
      let bubbleTop = 0;
      if (a.status === 'waiting') {
        const r = icon
          ? bubble(fx, topY - 6 * k, '', '#ffffff', '#604421', { icon })
          : bubble(fx, topY - 8 * k, '…', '#ffffff', '#604421');
        bubbleTop = r.top;
      } else if (a.status === 'ready') {
        const r = icon
          ? bubble(fx, topY - 6 * k, '', '#fff6dc', '#a04f00', { icon, badge: '!' })
          : bubble(fx, topY - 8 * k, '!', '#ffe08a', '#a04f00');
        bubbleTop = r.top;
      }
      // sisa kesabaran hanya relevan selama pelanggan menunggu
      if (liveC && (a.status === 'waiting' || a.status === 'ready')) {
        patienceBar(fx, bubbleTop - 3, liveC.patience);
      }
      // posisi duduk direkam SEBELUM pay() mengosongkan table/chair
      if (liveC && (a.status === 'eating' || a.status === 'ready')) {
        sitPos.set(a._key, { x: fx, y: topY });
        lastSitPos = { x: fx, y: topY };
      }
    }

    pollPaid(dtRaw);
    drawPopups();

    if (now - lastPrune > 2000) {                        // buang aktor yang sudah pergi
      lastPrune = now;
      for (const [key, s] of states) {
        if (stamp - s.seen > 120) { states.delete(key); sitPos.delete(key); }
      }
    }
  }

  // Font asli Restaurant City (media/19_...Huggable.ttf via @font-face hud.css),
  // bukan font sistem: teks canvas harus sama dengan HUD DOM.
  function bubbleFace() {
    return (window.RCTextLayer && window.RCTextLayer.faceOf('Fontdinerdotcom Huggable'))
      || "'Huggable', 'Trebuchet MS', sans-serif";
  }

  /* Patience bar: sisa kesabaran pelanggan tampil sebagai strip tipis di atas
   * bubble. Skala 35 dtk mengikuti sim.mjs?v=20261225a spawnCustomer() (patience: 35);
   * lebar ikut menyusut, warna hijau → kuning → merah. */
  const PATIENCE_MAX = 35;
  let lastPatienceRect = { x: 0, y: 0, w: 0, h: 0, ratio: 0 };

  function patienceBar(x, yBottom, patience) {
    const p = Number(patience);
    if (!Number.isFinite(p)) return null;
    const ratio = Math.max(0, Math.min(1, p / PATIENCE_MAX));
    const track = 34, h = 4;
    const w = Math.max(4, Math.round(track * (0.3 + 0.7 * ratio)));  // menyusut, tetap terlihat
    const y = Math.round(yBottom - h);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x - track / 2, y, track, h, 2);
    ctx.fillStyle = '#00000040'; ctx.fill();                 // track penuh (skala jelas)
    ctx.beginPath(); ctx.roundRect(x - w / 2, y, w, h, 2);
    ctx.fillStyle = ratio > 0.5 ? '#38c46a' : ratio > 0.25 ? '#e8b422' : '#e0443c';
    ctx.fill();
    ctx.restore();
    lastPatienceRect = { x: +(x - w / 2).toFixed(2), y, w, h, ratio: +ratio.toFixed(3) };
    return lastPatienceRect;
  }

  /* Popup & efek event sim (paid, tip, gp, cleaned, levelup, expand):
   * RC_SIM tidak punya .on(), jadi sim.events dipolling tiap frame dan ditandai
   * WeakSet `seenEvents` supaya satu event hanya memicu satu efek. Posisi world
   * memakai `sitPos` (saat duduk) atau artCenter(ev.x, ev.y) -> project(...),
   * jatuh ke lastSitPos atau tengah layar bila ev.x/ev.y null. */
  const sitPos = new Map();        // 'c:<id>' → posisi render terakhir saat duduk
  let lastSitPos = null;
  const popups = [];               // { kind, x, baseY, text, value, fill, stroke, fontSize, rise, t, life, shimmer }
  const particles = [];            // { kind: 'sparkle'|'star'|'confetti', x, y, vx, vy, rot, vrot, size, color, t, life }
  const seenEvents = new WeakSet();
  let lastCoinValue = 0;

  function resolveEventPos(ev, yOffset = -40) {
    if (ev && ev.id != null && sitPos.has('c:' + ev.id)) {
      return sitPos.get('c:' + ev.id);
    }
    if (ev && Number.isFinite(ev.x) && Number.isFinite(ev.y)) {
      const tArt = artCenter(ev.x, ev.y);
      const tp = project(tArt.x, tArt.y);
      if (tp) {
        const k = Math.max(0.35, Math.min(2.2, tp.k));
        return { x: tp.x, y: tp.y + yOffset * k, k };
      }
    }
    return lastSitPos || { x: innerWidth / 2, y: innerHeight / 2 };
  }

  function flushPopupsNow() {
    /* Gambar seketika: pada GPU software satu frame bisa 400 ms, jadi tanpa ini
     * popup bisa lahir setelah frame terakhir dan belum pernah tampak saat
     * diperiksa. Frame berikutnya tetap menggambar ulang seperti biasa. */
    try {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawPopups();
    } catch { /* kanvas belum siap: biarkan frame berikutnya */ }
  }

  function spawnSparkles(x, y, count, colors, speed = 36, life = 0.75, kind = 'sparkle') {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = speed * (0.65 + Math.random() * 0.65);
      particles.push({
        kind,
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (kind === 'sparkle' ? 14 : 6),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 4,
        size: kind === 'star' ? (4 + Math.random() * 3) : (2.2 + Math.random() * 1.8),
        color: colors[i % colors.length],
        t: 0,
        life: life * (0.8 + Math.random() * 0.35),
      });
    }
  }

  function spawnConfetti(cx, cy, count = 24) {
    const palette = ['#ffb703', '#fb8500', '#219ebc', '#38c46a', '#ef476f', '#ffd166'];
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const spd = 70 + Math.random() * 110;
      particles.push({
        kind: 'confetti',
        x: cx + (Math.random() - 0.5) * 60,
        y: cy + (Math.random() - 0.5) * 16,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
        size: 5 + Math.random() * 4,
        color: palette[i % palette.length],
        t: 0,
        life: 1.8 + Math.random() * 0.7,
      });
    }
  }

  function spawnCoinPopup(value, ev = null) {
    const v = Number(value);
    if (!Number.isFinite(v) || v <= 0) return null;
    const base = resolveEventPos(ev);
    const p = {
      kind: 'paid',
      x: base.x, baseY: base.y,
      value: Math.round(v),
      text: '+' + Math.round(v),
      fill: '#f5a623', stroke: '#ffffff',
      fontSize: 18, rise: 28, t: 0, life: 1.2,
    };
    popups.push(p);
    lastCoinValue = p.value;
    flushPopupsNow();
    return p;
  }

  function spawnTipPopup(ev) {
    const v = Number(ev && ev.coins);
    if (!Number.isFinite(v) || v <= 0) return null;
    const base = resolveEventPos(ev);
    const p = {
      kind: 'tip',
      x: base.x, baseY: base.y - 20,
      value: Math.round(v),
      text: '+' + Math.round(v) + ' Tip',
      fill: '#ffb703', stroke: '#ffffff',
      fontSize: 16, rise: 34, t: 0, life: 1.4,
    };
    popups.push(p);
    spawnSparkles(base.x, base.y - 24, 6, ['#ffd54f', '#ffb703', '#fff8e1'], 34, 0.7, 'sparkle');
    flushPopupsNow();
    return p;
  }

  function spawnGpPopup(ev) {
    const d = Number(ev && ev.delta);
    if (!Number.isFinite(d) || d <= 0) return null;
    const base = resolveEventPos(ev);
    const fmt = Number.isInteger(d) ? String(d) : d.toFixed(1).replace(/\.0$/, '');
    const p = {
      kind: 'gp',
      x: base.x + 24, baseY: base.y - 8,
      value: d,
      text: '+' + fmt + ' GP',
      fill: '#0ea5e9', stroke: '#ffffff',
      fontSize: 14, rise: 32, t: 0, life: 1.35,
    };
    popups.push(p);
    flushPopupsNow();
    return p;
  }

  function spawnCleanedFx(ev) {
    const base = resolveEventPos(ev, -6);
    spawnSparkles(base.x, base.y, 8, ['#b3e5fc', '#ffffff', '#ffd54f', '#4fc3f7'], 46, 0.8, 'star');
    flushPopupsNow();
  }

  function spawnLevelUpPopup(ev) {
    const lvl = Number(ev && ev.level);
    const label = Number.isFinite(lvl) ? `LEVEL ${lvl}!` : 'LEVEL UP!';
    const base = resolveEventPos(ev);
    const p = {
      kind: 'levelup',
      x: base.x, baseY: base.y - 10,
      value: lvl,
      text: label,
      fill: '#ff9f1c', stroke: '#ffffff',
      fontSize: 24, rise: 36, t: 0, life: 2.2,
      shimmer: true,
    };
    popups.push(p);
    spawnConfetti(base.x, base.y - 16, 26);
    flushPopupsNow();
    return p;
  }

  function spawnExpandPopup(ev) {
    const base = resolveEventPos(ev);
    const p = {
      kind: 'expand',
      x: base.x, baseY: base.y - 18,
      value: 0,
      text: 'EXPANDED!',
      fill: '#f5b700', stroke: '#ffffff',
      fontSize: 22, rise: 30, t: 0, life: 1.9,
      shimmer: true,
    };
    popups.push(p);
    spawnSparkles(base.x, base.y - 16, 10, ['#ffe082', '#ffd54f', '#ffffff'], 58, 1.0, 'star');
    flushPopupsNow();
    return p;
  }

  function stepPopups(dt) {
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.t += dt;
      if (p.t >= p.life) popups.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.t += dt;
      if (pt.t >= pt.life) { particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
      if (pt.kind === 'confetti') {
        pt.vy += 170 * dt;
        pt.vx *= Math.max(0, 1 - 1.1 * dt);
      } else {
        pt.vx *= Math.max(0, 1 - 2.6 * dt);
        pt.vy *= Math.max(0, 1 - 2.6 * dt);
      }
    }
  }

  function pollPaid(dt) {
    const s = window.RC_SIM && window.RC_SIM.sim;
    const evs = s && s.events;
    if (Array.isArray(evs)) {
      for (const ev of evs) {
        if (!ev || seenEvents.has(ev)) continue;
        seenEvents.add(ev);
        if (ev.type === 'paid') spawnCoinPopup(ev.coins, ev);
        else if (ev.type === 'tip') spawnTipPopup(ev);
        else if (ev.type === 'gp') spawnGpPopup(ev);
        else if (ev.type === 'cleaned') spawnCleanedFx(ev);
        else if (ev.type === 'levelup') spawnLevelUpPopup(ev);
        else if (ev.type === 'expand') spawnExpandPopup(ev);
      }
    }
    stepPopups(dt);
  }

  function drawStar(x, y, r, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : r * 0.38;
      const a = (Math.PI * i) / 4;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPopups() {
    if (!popups.length && !particles.length) return;
    ctx.save();

    // Partikel (sparkle, star burst clean, confetti level-up)
    for (const pt of particles) {
      const k = Math.max(0, Math.min(1, pt.t / pt.life));
      const a = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.fillStyle = pt.color;
      if (pt.kind === 'confetti') {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.fillRect(-pt.size / 2, -pt.size * 0.3, pt.size, pt.size * 0.6);
        ctx.restore();
      } else if (pt.kind === 'star') {
        drawStar(pt.x, pt.y, pt.size * (1 - 0.35 * k), pt.rot);
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1 - 0.4 * k), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Teks popup
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const face = bubbleFace();
    for (const p of popups) {
      const k = Math.max(0, Math.min(1, p.t / p.life));
      const y = p.baseY - 12 - (p.rise || 28) * k;
      const a = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
      const popScale = (p.shimmer && k < 0.18) ? (0.7 + 0.42 * (k / 0.18)) : (p.shimmer && k < 0.28) ? (1.12 - 0.12 * ((k - 0.18) / 0.1)) : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.translate(p.x, y);
      if (popScale !== 1) ctx.scale(popScale, popScale);
      if (p.shimmer) {
        const ringR = 16 + 44 * k;
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - k) * 0.32);
        ctx.strokeStyle = '#ffd54f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, ringR, ringR * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.font = `700 ${p.fontSize || 18}px ${face}`;
      const label = p.text != null ? p.text : ('+' + p.value);
      ctx.lineWidth = p.shimmer ? 4 : 3;
      ctx.strokeStyle = p.stroke || '#ffffff';
      ctx.strokeText(label, 0, 0);
      ctx.fillStyle = p.fill || '#f5a623';
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  /* Bubble HUD. Tanpa opts = bubble teks (perilaku lama + ekor).
   * opts.icon = canvas sprite ikon makanan asli; opts.badge = '!' saat siap.
   * Tanpa ikon (peta belum siap / sprite kosong) otomatis balik ke teks. */
  function bubble(x, y, text, bg, fg, opts) {
    const o = opts || {};
    const face = bubbleFace();
    const icon = o.icon || null;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `600 16px ${face}`;
    lastBubbleFont = ctx.font;        // ctx.restore() mengembalikan font lama, jadi simpan di sini

    if (icon) {
      const box = 34, bx = x - box / 2, by = y - box - 5;
      ctx.fillStyle = o.bg || bg || '#ffffff';
      ctx.strokeStyle = '#00000022'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(bx, by, box, box, 10); ctx.fill(); ctx.stroke();
      ctx.drawImage(icon, bx + 4, by + 4, box - 8, box - 8);
      // ekor segitiga menunjuk ke aktor
      ctx.beginPath();
      ctx.moveTo(x - 5, by + box - 1);
      ctx.lineTo(x + 5, by + box - 1);
      ctx.lineTo(x, by + box + 8);
      ctx.closePath(); ctx.fill();
      if (o.badge) {
        ctx.beginPath(); ctx.arc(bx + box - 5, by + 6, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#ffb020'; ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#7a3d00'; ctx.font = `700 12px ${face}`;
        ctx.fillText(o.badge, bx + box - 5, by + 7);
      }
      lastIconCls = icon._cls || '';
      ctx.restore();
      return { w: box, h: box, top: by, icon: true };
    }

    // Ukur dengan font asli; bila font belum selesai dimuat, `fonts.check` false
    // dan lebar fallback dipakai — bubble digambar ulang tiap frame, jadi
    // setelah font siap lebarnya ikut terkoreksi sendiri.
    const w = Math.max(22, ctx.measureText(text).width + 14);
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#00000022'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - 12, w, 24, 8); ctx.fill(); ctx.stroke();
    // ekor kecil supaya bubble teks juga menempel ke aktor, bukan mengambang
    ctx.beginPath();
    ctx.moveTo(x - 5, y + 11); ctx.lineTo(x + 5, y + 11); ctx.lineTo(x, y + 18);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = fg; ctx.fillText(text, x, y + 1);
    lastIconCls = '';
    ctx.restore();
    return { w, h: 24, top: y - 12, icon: false };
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
    if (!v || !v.view || !v.view.s || !innerWidth) return null;
    const sc = canvas.width / innerWidth || 1;     // device px per css px (sama dgn project)
    const ax = (cssX * sc - v.view.x) / v.view.s;
    const ay = (cssY * sc - v.view.y) / v.view.s;
    const u = (ax - ART.tileW) / ART.tileW;        // x - y
    const w = (ay - ART.tileH) / ART.tileH;        // x + y
    const gx = Math.round((u + w) / 2);
    const gy = Math.round((w - u) / 2);
    return (Number.isFinite(gx) && Number.isFinite(gy)) ? { x: gx, y: gy } : null;
  }

  // Probe untuk verifikasi headless: posisi render vs target, kecepatan, fase.
  window.RC_ACTORS = {
    canvas: cv,
    screenOf,
    tileAt,
    tuning: { LERP, WALK_EPS, CADENCE, PHASE0 },
    // Uji visual headless: gambar bubble di posisi layar tertentu tanpa
    // menunggu status staff (font asli vs fallback jadi bisa dibuktikan).
    // Bila `text` adalah nama resep dan peta ikon siap → digambar sebagai
    // bubble ikon asli; kalau tidak, bubble teks seperti sebelumnya.
    bubbleAt: (x, y, text) => {
      const icon = text ? iconSprite(text) : null;
      if (icon) bubble(x, y, '', '#ffffff', '#604421', { icon });
      else bubble(x, y, text || '…', '#ffffff', '#604421');
      return lastBubbleFont;
    },
    // ---- probe paritas HUD aktor (dipakai tools/actorfxcheck.cjs) ----
    iconsReady: () => iconsReady,                  // Promise<boolean>
    iconsLoaded: () => iconsOk,
    iconSpriteReady: () => spriteCache.size,
    lastBubbleIcon: () => lastIconCls,             // kelas ikon bubble terakhir ('')
    recipeIconStats: () => (window.RC_RECIPE_ICONS ? window.RC_RECIPE_ICONS.stats() : null),
    recipeIconOf: (name) => {
      try { return window.RC_RECIPE_ICONS ? window.RC_RECIPE_ICONS.resolve(name) : null; }
      catch { return null; }
    },
    // gambar bar kesabaran langsung (tanpa menunggu pelanggan datang)
    patienceAt: (x, y, patience) => patienceBar(x, y, patience),
    patienceRect: () => lastPatienceRect,
    coinPopups: () => popups.map(p => ({ x: +p.x.toFixed(2), y: +p.baseY.toFixed(2), value: p.value, t: +p.t.toFixed(3) })),
    lastCoinValue: () => lastCoinValue,
    // popup manual (jalur render sama dengan event `paid`)
    coinPopupAt: (x, y, value) => {
      lastSitPos = { x, y };
      return spawnCoinPopup(value);
    },
    /* Langkah waktu popup + gambar ulang sinkron. Dipakai checker karena loop
     * rAF di GPU software bisa hanya ~2,5 fps sehingga sampel piksel tidak
     * deterministik; jalur gambar yang diuji tetap drawPopups() yang sama. */
    coinPopupStep: (seconds) => {
      stepPopups(Number(seconds) || 0);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawPopups();
      return popups.map(p => ({ x: +p.x.toFixed(2), y: +p.baseY.toFixed(2), value: p.value, t: +p.t.toFixed(3) }));
    },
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
      for (const s of states.values()) {
        modes[s.mode] = (modes[s.mode] || 0) + 1;
        if (s.mode === 'walk' || s.mode === 'waiterWalk') moving++;
      }
      return { fallbacks: badFrame, actors: n, tracked: states.size, moving, modes };
    },
  };
})();
