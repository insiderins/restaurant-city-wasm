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
  import('./sim.mjs').then((m) => {
    footprintFn = m.footprint;
    rebuild();
  }).catch(() => {});

  const WALL_DECOR_CLASSES = new Set([
    'WindowInside', 'WindowInside11', 'WindowInside2', 'WindowInside3', 'WindowInside4',
    'WindowInside5', 'WindowInside6', 'WindowInside7', 'WindowInside8', 'WindowInside9',
    'WindowInside10', 'Picture', 'ChiliPeppersPicture', 'WindowInside12', 'WindowInside13',
    'SpecialsChalkboard', 'DartBoard', 'BambooWallScroll', 'ClassicFireplace', 'SilverMirror',
    'FemaleToiletSign', 'MaleToiletSign', 'RedDrapery', 'BlueDrapery', 'WhiteDrapery',
    'BlackDrapery', 'GreenDrapery', 'BrownDrapery', 'PlantPicture', 'ShipWheelDecor',
    'TribalMask', 'TribalShield', 'KnightShield', 'WallTriCandleHolder', 'FlowerDecor',
    'PersianWallRug', 'Vent', 'WallOilLamp', 'ClassicWhiteFireplace', 'WindowInside14',
    'DeerWallDecor', 'MonsterClock', 'WindowInside15', 'LargeSheild', 'LargeOceanPainting',
    'ChestnutPicture', 'FallWreath', 'WindowInside16', 'WindowInside17', 'EgyptianPainting',
    'KingTutWallDecor', 'EgyptianWallDecor', 'WindowInside18', 'WallMountedOilLamp',
    'WallMountedCowSkull', 'WagonWheel', 'PirateFlag', 'SwordsWallDecor', 'WindowInside19',
    'BulletHoles', 'LuckyWallSticker', 'GoodFortuneCalligraphy', 'HeartWreath',
    'PinkDrapery', 'WindowInside20', 'WindowInside21',
    'MenuHolder', 'AchievementPanel',
    'AwardTrashGold', 'AwardTrashSilver', 'AwardTrashBronze',
    'AwardDishGold', 'AwardDishSilver', 'AwardDishBronze',
  ]);
  const DOOR_CLASSES = new Set([
    'Door', 'Door2', 'Door3', 'Door4', 'Door5', 'Door6', 'Door7', 'Door8', 'Door9',
    'SpaceDoor', 'DoubleGlassDoor', 'MorrocanDoorway', 'InDoor10', 'MetalDoubleDoor',
    'RedRetailDoubleDoors', 'HalloweenDoor', 'GingerbreadDoubleDoors', 'IgloDoor',
    'SaloonDoubleDoor', 'ShipDoor', 'VdayDoor',
    'DoorNorenAnimation', 'SpaceDoorAnimation',
  ]);
  const isDoorClass = (cls) => DOOR_CLASSES.has(cls) || /^(?:Doord*|.*Door.*)$/i.test(String(cls || "")) && !/Outdoor/i.test(String(cls || ""));
  const isWallItemClass = (cls) => DOOR_CLASSES.has(cls) || WALL_DECOR_CLASSES.has(cls);

  const ANIM_PROP_MAP = {
    FishTankSmall: { cls: 'indoor_asset:1153', flipMul: 1 },
    FishTankLarge: { cls: 'indoor_asset:1148', flipMul: 1 },
    FishTankHuge: { cls: 'indoor_asset:1141', flipMul: -1 },
    GiantTV: { cls: 'indoor_asset:1428', flipMul: -1 },
    ClawMachine: { cls: 'indoor_asset:831', flipMul: -1 },
    InDoor10: { cls: 'DoorNorenAnimation', flipMul: 1 },
    SpaceDoor: { cls: 'SpaceDoorAnimation', flipMul: 1 },
  };
  const FIREPLACE_BODY = {
    ClassicFireplace: 'indoor_asset:794',
    ClassicWhiteFireplace: 'indoor_asset:810',
  };

  const MB = new Map();          // cache [x0,y0,x1,y1] per kelas|frame
  let lastSig = '';
  let lastText = '';
  let mode = 'idle';

  const w = () => window;
  const sim = () => window.RC_SIM && window.RC_SIM.sim;
  const items = () => (sim() && sim().state && sim().state.items) || [];
  const mess = () => (sim() && sim().state && sim().state.mess) || [];
  const num = (n) => Math.round(n * 100) / 100;

  function boundsOf(cls, frame = 0) {
    const f = frame == null ? 0 : (frame | 0);
    const ck = `${cls}|${f}`;
    if (MB.has(ck)) return MB.get(ck);
    let rect = [0, 0, 40, 40];
    try {
      const b = w().__rcBox(`${cls};0;0;1;1;${f}`);
      if (b && b[4] > 0 && b[2] > b[0] && b[3] > b[1]) {
        rect = [b[0], b[1], b[2], b[3]];
      }
    } catch (e) { /* kelas tidak dikenal -> ukuran default */ }
    MB.set(ck, rect);
    return rect;
  }

  function cellsOf(it) {
    if (!footprintFn) return [{ x: it.x, y: it.y }];
    try { return footprintFn(it); } catch (e) { return [{ x: it.x, y: it.y }]; }
  }

  function makeLine(cls, x, y, flip, frame, depth) {
    return {
      cls, x, y, s: 1, flip, frame, depth,
      text: `${cls};${num(x)};${num(y)};1;${flip}` + (frame === null ? '' : ';' + frame),
    };
  }

  /* satu atau lebih baris scene untuk satu item: dasar sprite di tengah tile footprint atau menempel dinding */
  function linesFor(it) {
    const cells = cellsOf(it);
    const n = cells.length || 1;
    const ax = cells.reduce((s, c) => s + c.x, 0) / n;
    const ay = cells.reduce((s, c) => s + c.y, 0) / n;
    const maxDiag = cells.reduce((m, c) => Math.max(m, c.x + c.y), ax + ay);
    const rot = (((it.rotation || 0) % 4) + 4) % 4;
    const t = { x: (ax - ay) * 40, y: (ax + ay) * 20 };

    if (isWallItemClass(it.name)) {
      const anim = ANIM_PROP_MAP[it.name];
      const fpBody = FIREPLACE_BODY[it.name];
      const renderCls = fpBody || (anim ? anim.cls : it.name);
      const flipMul = anim ? anim.flipMul : 1;
      let side = (rot === 1 || rot === 2) ? 'right' : 'left';
      if (it.x === 0 && it.y !== 0) side = 'left';
      else if (it.y === 0 && it.x !== 0) side = 'right';
      const flip = (side === 'left' ? 1 : -1) * flipMul;
      const frame = anim ? null : 0;
      const [x0, , x1, y1] = boundsOf(renderCls, frame === null ? 0 : frame);
      const cx = (x0 + x1) / 2;
      const x = (side === 'left' ? t.x + 20 : t.x + 60) - flip * cx;
      const up = isDoorClass(it.name) ? 0 : (fpBody ? 2 : 28);
      const y = t.y + 20 - up - y1;
      const depth = maxDiag * 100 + 5 + ax * 0.01;
      const out = [makeLine(renderCls, x, y, flip, frame, depth)];
      if (fpBody) {
        out.push(makeLine('indoor_asset:18', x + flip * 21.5, y + 19.95, flip, null, depth + 0.01));
      }
      return out;
    }

    // ChairNN di indoor_asset punya 4 frame arah (0=SE, 1=SW/flipped, 2=NW, 3=NE/flipped);
    // memakai frame langsung menghindari flip ganda dan menampilkan sandaran belakang.
    const isFourDirChair = /^Chair\d+$/i.test(it.name);
    const isStove = /Stove/i.test(it.name);
    const anim = ANIM_PROP_MAP[it.name];
    const renderCls = anim ? anim.cls : it.name;
    const flipMul = anim ? anim.flipMul : 1;
    const frame = isFourDirChair ? rot : (isStove ? 0 : null);
    const flip = (isFourDirChair ? 1 : ((rot === 1 || rot === 2) ? -1 : 1)) * flipMul;
    const [x0, , x1, y1] = boundsOf(renderCls, frame === null ? 0 : frame);
    // Stove01/Stove02 terdiri dari badan kompor (sub0, 80x58) + alas topi chef (sub1, +40,+20).
    // Anchor ke sub0 (cx = x0 + 40, dasar sub0 = y1 - 20) agar badan kompor pas di tile (x,y)
    // dan alas topi chef pas di tile tetangga (+1,0 saat flip=1; 0,+1 saat flip=-1).
    const cx = isStove ? (x0 + 40) : (x0 + x1) / 2;
    const x = t.x + 40 - flip * cx;
    const y = isStove ? (t.y + 60 - y1) : (maxDiag * 20 + 32 - y1);
    const depth = (maxDiag + (isStove ? 1 : 0)) * 100 + 30 + ax * 0.01;
    return [makeLine(renderCls, x, y, flip, frame, depth)];
  }

  let lastDimW = 0;
  let lastDimH = 0;
  let skinApplying = false;

  function roomDims() {
    const st = sim() && sim().state;
    const rw = Math.max(6, Math.min(20, Math.round(Number(st && st.width) || 8)));
    const rh = Math.max(6, Math.min(20, Math.round(Number(st && st.height) || 8)));
    return { rw, rh };
  }

  function signature() {
    const { rw, rh } = roomDims();
    const itSig = items().map((i) => `${i.id}:${i.name}:${i.x},${i.y}:${i.rotation || 0}`).join('|');
    const msSig = mess().map((m) => `${m.id}:${m.cls}:${m.x},${m.y}`).join('|');
    return `${rw}x${rh}::` + (msSig ? `${itSig}||${msSig}` : itSig);
  }

  function rebuild() {
    const R = w();
    if (!R.__rcSetScene || !R.__rcBox) return false;
    if (R.RC_MODE === 'outdoor') return false;
    const { rw, rh } = roomDims();
    let dimsChanged = false;
    if ((rw !== lastDimW || rh !== lastDimH) && typeof R.RC_BUILD_SCENE_BASE === 'function') {
      lastDimW = rw;
      lastDimH = rh;
      dimsChanged = true;
      R.RC_BUILD_SCENE_BASE(rw, rh);
      if (!skinApplying && R.RC_SKIN && typeof R.RC_SKIN.restore === 'function') {
        skinApplying = true;
        try { R.RC_SKIN.restore(); } catch (e) {}
        skinApplying = false;
      }
    }
    const doorGy = Math.min(4, Math.max(2, Math.floor(rh / 2)));
    const hasCustomEntryDoor = items().some((it) => it && isDoorClass(it.name) && it.x === 0 && it.y === doorGy);
    const base = R.RC_SCENE_BASE || [];
    const lines = [];
    for (const o of base) {
      if (hasCustomEntryDoor && o.cls === 'indoor_asset:960') continue;
      lines.push({
        cls: o.cls, x: o.x, y: o.y, s: o.s, flip: o.flip, frame: o.frame, depth: o.depth,
        text: `${o.cls};${num(o.x)};${num(o.y)};${o.s};${o.flip}` +
          (o.frame === null || o.frame === undefined ? '' : ';' + o.frame),
      });
    }
    for (const it of items()) {
      if (!it || !it.name) continue;
      for (const ln of linesFor(it)) lines.push(ln);
    }
    // Floor mess rendered crisply on actors.js canvas via ingredient_asset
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
    if (dimsChanged && R.RCView && typeof R.RCView.fit === 'function') {
      try { R.RCView.fit(); } catch (e) {}
    }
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
