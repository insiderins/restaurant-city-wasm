/* room-items.js?v=20261225a — furnitur ruangan dirender dari sim.state.items.
 *
 * Hierarki depth 5-layer:
 * -3000..-2600 : lantai (FloorTile*)
 * -2000..-1800 : dinding (Wall13 / Wall*)
 * -1000..-600  : jendela, pintu, dekor dinding (selalu di belakang karpet & barang)
 *  -500..-100  : karpet / rug / mat lantai (di atas lantai, di bawah furnitur berdiri)
 *    >= 20     : furnitur & prop berdiri (urut back-to-front secara topologis isometrik)
 */
(function () {
  'use strict';
  let footprintFn = null;
  import('./sim.mjs?v=20261225a').then((m) => {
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
  const isDoorClass = (cls) => DOOR_CLASSES.has(cls) || (/^(?:Door\d*|.*Door.*)$/i.test(String(cls || '')) && !/Outdoor/i.test(String(cls || '')));
  const isWallItemClass = (cls) => isDoorClass(cls) || WALL_DECOR_CLASSES.has(cls) || /^Award[A-Z]/.test(String(cls || '').replace(/^.*\./, ''));
  const isFloorMatClass = (cls) => /rug|carpet|doormat|floormat|floortile/i.test(String(cls || '')) && !/wall/i.test(String(cls || ''));

  const ANIM_PROP_MAP = {
    FishTankSmall: { cls: 'indoor_asset:1153', flipMul: 1 },
    FishTankLarge: { cls: 'indoor_asset:1148', flipMul: 1 },
    FishTankHuge: { cls: 'indoor_asset:1141', flipMul: -1 },
    GiantTV: { cls: 'indoor_asset:1428', flipMul: -1 },
    ClawMachine: { cls: 'indoor_asset:831', flipMul: -1 },
  };
  const DOOR_ANIM_MAP = {
    Door: { cls: 'indoor_asset_fla.DoorAnimation_763', frames: 39 },
    Door2: { cls: 'indoor_asset_fla.DoorAnimation2_818', frames: 36 },
    Door3: { cls: 'indoor_asset_fla.DarkWoodDoubleDoorsAnim_824', frames: 36 },
    Door4: { cls: 'indoor_asset_fla.DoorAnimationMedieval_772', frames: 39 },
    Door5: { cls: 'indoor_asset_fla.DoorGreenAnimation_780', frames: 39 },
    Door6: { cls: 'indoor_asset_fla.DoorRedAnimation_784', frames: 39 },
    Door7: { cls: 'indoor_asset_fla.DoorGlassAnimation_788', frames: 39 },
    Door8: { cls: 'indoor_asset_fla.DoorBrownAnimation_792', frames: 39 },
    Door9: { cls: 'DoorSolidGlassnAnimation', frames: 39 },
    InDoor10: { cls: 'DoorNorenAnimation', frames: 39 },
    DoubleGlassDoor: { cls: 'indoor_asset_fla.DoubleGlassDoorAnim_846', frames: 36 },
    SaloonDoubleDoor: { cls: 'DoubleSaloonDoorAnim', frames: 36 },
    GingerbreadDoubleDoors: { cls: 'GingerbreadDoubleDoorAnim', frames: 36 },
    HalloweenDoor: { cls: 'HalloweenDoorAnimation', frames: 39 },
    MetalDoubleDoor: { cls: 'indoor_asset_fla.MetalDoubleDoorsAnim_841', frames: 36 },
    ShipDoor: { cls: 'indoor_asset_fla.pirateDoorAnimation_800', frames: 39 },
    RedRetailDoubleDoors: { cls: 'indoor_asset_fla.RedRetailDoubleDoorsAnim_835', frames: 36 },
    VdayDoor: { cls: 'indoor_asset_fla.VdayDoorsAnim_830', frames: 36 },
    MorrocanDoorway: { cls: 'MoroccanDoorAnimation', frames: 39 },
    SpaceDoor: { cls: 'SpaceDoorAnimation', frames: 39 },
  };
  const doorAnims = new Map(); // doorId -> { start, frames, fps, frame }
  let doorAnimRaf = 0;

  function stepDoorAnims() {
    doorAnimRaf = 0;
    if (!doorAnims.size) return;
    const now = performance.now();
    let changed = false;
    for (const [id, st] of doorAnims) {
      const f = Math.floor(((now - st.start) / 1000) * st.fps);
      if (f >= st.frames) {
        doorAnims.delete(id);
        changed = true;
      } else if (f !== st.frame) {
        st.frame = f;
        changed = true;
      }
    }
    if (changed) rebuild();
    if (doorAnims.size) doorAnimRaf = requestAnimationFrame(stepDoorAnims);
  }

  function triggerDoorAnim(doorId = null) {
    const list = items();
    let target = doorId != null ? list.find((i) => i && i.id === doorId && isDoorClass(i.name)) : null;
    if (!target) {
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i] && isDoorClass(list[i].name)) { target = list[i]; break; }
      }
    }
    if (!target) return false;
    const info = DOOR_ANIM_MAP[target.name];
    if (!info) return false;
    const now = performance.now();
    const cur = doorAnims.get(target.id);
    // Jika pintu sedang terbuka lebar/menutup, tahan sebentar di puncak terbuka agar tidak patah
    if (cur && cur.frame > 10 && cur.frame < info.frames - 4) {
      const holdFrame = Math.min(cur.frame, Math.floor(info.frames * 0.45));
      cur.start = now - (holdFrame / cur.fps) * 1000;
      cur.frame = holdFrame;
    } else if (!cur) {
      doorAnims.set(target.id, { start: now, frames: info.frames, fps: 28, frame: 1 });
      rebuild();
    }
    if (!doorAnimRaf) doorAnimRaf = requestAnimationFrame(stepDoorAnims);
    return true;
  }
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

  function footprintBounds(cells, fallbackX, fallbackY) {
    if (!Array.isArray(cells) || !cells.length) {
      return { minX: fallbackX, maxX: fallbackX, minY: fallbackY, maxY: fallbackY };
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const c of cells) {
      if (c.x < minX) minX = c.x;
      if (c.x > maxX) maxX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.y > maxY) maxY = c.y;
    }
    return { minX, maxX, minY, maxY };
  }

  /* Urutkan Layer 5 standing items secara deterministik dengan Kahn's algorithm.
   * Edge A -> B berarti A harus dirender SEBELUM B (A di belakang B). */
  function topoSortStanding(standingLines) {
    const n = standingLines.length;
    if (n <= 1) {
      if (n === 1) standingLines[0].depth = 20;
      return standingLines;
    }
    const nodes = standingLines.map((ln, idx) => {
      const fp = ln.fp;
      const key = (fp.minX + fp.minY + fp.maxX + fp.maxY) * 100 + fp.minX;
      return { ln, fp, key, idx };
    });
    const cmpNode = (a, b) => {
      if (a.key !== b.key) return a.key - b.key;
      if (a.fp.minY !== b.fp.minY) return a.fp.minY - b.fp.minY;
      return a.idx - b.idx;
    };

    const adj = Array.from({ length: n }, () => []);
    const indeg = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const A = nodes[i].fp;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const B = nodes[j].fp;
        if ((A.maxX < B.minX && A.minY <= B.maxY) || (A.maxY < B.minY && A.minX <= B.maxX)) {
          adj[i].push(j);
          indeg[j]++;
        }
      }
    }

    const placed = new Uint8Array(n);
    const ready = [];
    for (let i = 0; i < n; i++) {
      if (indeg[i] === 0) ready.push(i);
    }
    ready.sort((i, j) => cmpNode(nodes[i], nodes[j]));

    const sorted = [];
    while (sorted.length < n) {
      let u;
      if (ready.length > 0) {
        u = ready.shift();
      } else {
        let best = -1;
        for (let i = 0; i < n; i++) {
          if (placed[i]) continue;
          if (best === -1 || cmpNode(nodes[i], nodes[best]) < 0) best = i;
        }
        u = best;
      }
      if (u < 0 || placed[u]) break;
      placed[u] = 1;
      const ln = nodes[u].ln;
      ln.depth = 20 + sorted.length * 10;
      sorted.push(ln);
      let added = false;
      for (const v of adj[u]) {
        if (placed[v]) continue;
        indeg[v]--;
        if (indeg[v] === 0) {
          ready.push(v);
          added = true;
        }
      }
      if (added) ready.sort((i, j) => cmpNode(nodes[i], nodes[j]));
    }
    return sorted;
  }

  function makeLine(cls, x, y, flip, frame, depth, fp = null) {
    const ln = {
      cls, x, y, s: 1, flip, frame, depth,
      text: `${cls};${num(x)};${num(y)};1;${flip}` + (frame === null ? '' : ';' + frame),
    };
    if (fp) ln.fp = fp;
    return ln;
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
      const doorInfo = DOOR_ANIM_MAP[it.name] || null;
      const anim = doorInfo ? null : ANIM_PROP_MAP[it.name];
      const fpBody = FIREPLACE_BODY[it.name];
      const renderCls = fpBody || (doorInfo ? doorInfo.cls : (anim ? anim.cls : it.name));
      const flipMul = anim ? anim.flipMul : 1;
      let side = (rot === 1 || rot === 2) ? 'right' : 'left';
      if (it.x === 0 && it.y !== 0) side = 'left';
      else if (it.y === 0 && it.x !== 0) side = 'right';
      const flip = (side === 'left' ? 1 : -1) * flipMul;
      const activeDoor = doorInfo ? doorAnims.get(it.id) : null;
      const frame = doorInfo ? (activeDoor ? activeDoor.frame : 0) : (anim ? null : 0);
      // Selalu ukur bounds dari frame 0 (pintu tertutup) agar posisi tidak bergeser saat daun pintu berayun
      const [x0, , x1, y1] = boundsOf(renderCls, 0);
      const cx = (x0 + x1) / 2;
      const x = (side === 'left' ? t.x + 20 : t.x + 60) - flip * cx;
      const up = isDoorClass(it.name) ? 0 : (fpBody ? 2 : 28);
      const y = t.y + 20 - up - y1;
      const depth = -1000 + maxDiag * 10 + ax * 0.01;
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
    if (isFloorMatClass(it.name)) {
      const depth = -500 + maxDiag * 10 + ax * 0.01;
      return [makeLine(renderCls, x, y, flip, frame, depth)];
    }
    const fp = footprintBounds(cells, it.x, it.y);
    const depth = maxDiag * 100 + 30 + ax * 0.01;
    return [makeLine(renderCls, x, y, flip, frame, depth, fp)];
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
    const playerItems = items();
    const doorGy = Math.min(4, Math.max(2, Math.floor(rh / 2)));
    const hasCustomEntryDoor = playerItems.some((it) => it && isDoorClass(it.name) && it.x === 0 && it.y === doorGy);

    const occupiedWallTiles = new Set();
    const occupiedFloorTiles = new Set();
    const doorCutoutTiles = new Set();
    for (const it of playerItems) {
      if (!it || !it.name) continue;
      const targetSet = isWallItemClass(it.name) ? occupiedWallTiles : occupiedFloorTiles;
      const isDoor = isDoorClass(it.name);
      for (const c of cellsOf(it)) {
        const k = `${c.x},${c.y}`;
        targetSet.add(k);
        if (isDoor) doorCutoutTiles.add(k);
      }
    }

    const base = R.RC_SCENE_BASE || [];
    const nonStanding = [];
    const standing = [];
    for (const o of base) {
      if (hasCustomEntryDoor && o.cls === 'indoor_asset:960') continue;
      // Lubangi dinding tepat di belakang pintu agar saat pintu terbuka tembus melihat jalan & trotoar
      if (o.wallTile && doorCutoutTiles.has(`${o.gx},${o.gy}`)) continue;
      if (o.baseDecor && Number.isFinite(o.gx) && Number.isFinite(o.gy)) {
        const k = `${o.gx},${o.gy}`;
        if (o.isWallDecor ? occupiedWallTiles.has(k) : occupiedFloorTiles.has(k)) continue;
      }
      // Wall2 (White Walls) memiliki ketebalan 3D bawaan di SWF (bounds [-9,-101..40,40])
      // dibanding wallpaper datar standar ([0,-96.6..40,40.3]). Kompensasi offset (-9, -4.4)
      // agar bidang dinding putihnya sejajar 1:1 dengan grid & outline 3D tanpa tampak dobel.
      let ox = o.x;
      let oy = o.y;
      if (o.wallTile && o.cls === 'Wall2') {
        ox += (o.flip === -1 ? 9 : -9);
        oy -= 4.4;
      }
      const ln = {
        cls: o.cls, x: ox, y: oy, s: o.s, flip: o.flip, frame: o.frame, depth: o.depth,
        text: `${o.cls};${num(ox)};${num(oy)};${o.s};${o.flip}` +
          (o.frame === null || o.frame === undefined ? '' : ';' + o.frame),
      };
      if (o.depth >= 20 && Number.isFinite(o.gx) && Number.isFinite(o.gy)) {
        ln.fp = { minX: o.gx, maxX: o.gx, minY: o.gy, maxY: o.gy };
        standing.push(ln);
      } else {
        nonStanding.push(ln);
      }
    }
    for (const it of playerItems) {
      if (!it || !it.name) continue;
      for (const ln of linesFor(it)) {
        if (ln.fp) standing.push(ln);
        else nonStanding.push(ln);
      }
    }
    // Floor mess rendered crisply on actors.js?v=20261225a canvas via ingredient_asset
    nonStanding.sort((a, b) => a.depth - b.depth);
    const sortedStanding = topoSortStanding(standing);
    const lines = nonStanding.concat(sortedStanding);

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
      detail: { items: playerItems.length, lines: lines.length },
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
    triggerDoorAnim,
    doorAnimActive: () => doorAnims.size > 0,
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
