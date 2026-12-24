/* Scene satu ruangan restoran Restaurant City — murni dari aset asli indoor_asset.
 *
 * Basis tile (80x40): T(gx,gy) = ((gx-gy)*40, (gx+gy)*20); tile menempati
 * T + [(0,20),(40,0),(80,20),(40,40)] dan titik tengahnya T + (40,20).
 *
 * Ukuran ruangan dinamis mengikuti level pemain (Level 1 = 7x7, naik bertahap tiap level).
 */
(function () {
  'use strict';

  const T = (gx, gy) => ({ x: (gx - gy) * 40, y: (gx + gy) * 20 });

  /* bounds world asli dari __rcBox: [w, h] */
  const WB = {
    Door7: [64.5, 131.8],
    'indoor_asset:960': [42.95, 116.6],
    WindowInside11: [33, 62.5],
    WindowInside: [37.2, 67],
    AwardRatingGold: [29, 42.6],
    ElegantPine: [42.8, 78],
    MenuHolder: [46.1, 83.1],
    'indoor_asset:1870': [46.1, 83.1],
    'indoor_asset:1': [40.8, 74.6],
    LetterBox: [57.2, 83.5],
    WhiteTable1x1: [80, 63.8],
    Bench: [80, 62.7],
    Chair01: [41.4, 60.2],
    Stove02: [123, 84],
  };

  function buildSceneBase(tw = 7, th = 7) {
    const TW = Math.max(6, Math.min(20, Math.round(Number(tw) || 7)));
    const TH = Math.max(6, Math.min(20, Math.round(Number(th) || 7)));
    const scene = [];
    function push(cls, x, y, depth, flip = 1, frame = null, s = 1, meta = null) {
      const obj = { cls, x, y, s, flip, depth, frame };
      if (meta) Object.assign(obj, meta);
      scene.push(obj);
    }

    /* Layer 1 (-3000..-2600): Lantai dasar seragam (FloorTile21 White Flooring starter original). */
    for (let gy = 0; gy < TH; gy++) {
      for (let gx = 0; gx < TW; gx++) {
        const t = T(gx, gy);
        push('FloorTile21', t.x, t.y, -3000 + (gx + gy) * 10 + gx * 0.01, 1, 0);
      }
    }

    /* Layer 2 (-2000..-1800): Dinding belakang (selalu di atas lantai, di bawah jendela & barang). */
    const WALL_DY = -117;
    const WALL_H = 137;
    for (let gy = 0; gy < TH; gy++) {
      const t = T(0, gy);
      push('Wall2', t.x, t.y + WALL_DY, -2000 + gy * 10, 1, 0, 1, { wallTile: true, wallSide: 'left', gx: 0, gy });
    }
    for (let gx = 0; gx < TW; gx++) {
      const t = T(gx, 0);
      push('Wall2', t.x + 80, t.y + WALL_DY, -2000 + gx * 10, -1, 0, 1, { wallTile: true, wallSide: 'right', gx, gy: 0 });
    }

    /* Layer 3 (-1000..-600): Dekor dinding (selalu di atas dinding, di belakang karpet & furnitur). */
    function wallDecor(cls, side, i, up = 24, s = 1) {
      const idx = Math.max(0, Math.min((side === 'left' ? TH : TW) - 1, i));
      const gx = side === 'left' ? 0 : idx;
      const gy = side === 'left' ? idx : 0;
      const t = T(gx, gy);
      const w = WB[cls][0] * s, h = WB[cls][1] * s;
      const baseY = t.y + WALL_DY + WALL_H - up;
      const x = side === 'left'
        ? t.x + 20 - w / 2
        : t.x + 60 + w / 2;
      push(cls, x, baseY - h, -1000 + idx * 10, side === 'left' ? 1 : -1, 0, s, {
        gx, gy, baseDecor: true, isWallDecor: true,
      });
    }

    /* Dinding kiri: 1 pintu utama dari sim.state.items diapit 2 Basic Window (WindowInside11) */
    const doorGy = Math.min(4, Math.max(2, Math.floor(TH / 2)));
    wallDecor('WindowInside11', 'left', Math.max(1, doorGy - 2), 34, 0.96);
    /* Pintu utama kini berasal dari sim.state.items agar bisa dipindah/diganti di mode Decorate */
    wallDecor('WindowInside11', 'left', Math.min(TH - 1, doorGy + 2), 34, 0.96);

    /* Layer 5 (>= 20): Perlengkapan dasar fungsional di dinding kanan (Menu & Kotak Surat saja di awal) */
    function place(cls, gx, gy, dx = 0, dy = 0, bias = 25, s = 1) {
      if (gx < 0 || gx >= TW || gy < 0 || gy >= TH) return;
      const t = T(gx, gy);
      const w = (WB[cls] || [80, 40])[0] * s, h = (WB[cls] || [80, 40])[1] * s;
      push(cls, t.x + 40 - w / 2 + dx, t.y + 32 - h + dy, (gx + gy) * 100 + bias, 1, 0, s, {
        gx, gy, baseDecor: true, isWallDecor: false,
      });
    }

    const menuGx = Math.max(3, TW - 3);
    const achGx = Math.max(1, menuGx - 2);
    const mailGx = Math.min(TW - 1, Math.max(menuGx + 2, TW - 1));

    /* Plakat AchievementPanel di dinding kanan (indoor_asset:1 = bingkai emas + piala & 3 bintang,
     * sudah menghadap sejajar dinding kanan pada flip=1 tanpa spotlight putih indoor_asset:3). */
    (function placeAchievementPlaque(idx) {
      const gx = Math.max(0, Math.min(TW - 1, idx));
      const t = T(gx, 0);
      const s = 0.84;
      const w = WB['indoor_asset:1'][0] * s;
      const h = WB['indoor_asset:1'][1] * s;
      const baseY = t.y + WALL_DY + WALL_H - 34;
      const x = t.x + 60 - w / 2;
      push('indoor_asset:1', x, baseY - h, -1000 + gx * 10, 1, 0, s, {
        gx, gy: 0, baseDecor: true, isWallDecor: true,
      });
    })(achGx);

    place('indoor_asset:1870', menuGx, 0, -2, 2, 22, 0.76);
    place('LetterBox', mailGx, 0, -10, 6, 24, 0.72);

    scene.sort((a, b) => a.depth - b.depth);

    const textBase = scene
      .map(o => `${o.cls};${o.x.toFixed(2)};${o.y.toFixed(2)};${o.s};${o.flip}` +
        (o.frame === null ? '' : ';' + o.frame))
      .join('\n');

    window.RC_SCENE_DIMS = { w: TW, h: TH };
    window.RC_SCENE_BASE = scene.slice();
    window.RC_SCENE_TEXT_BASE = textBase;
    window.RC_SCENE = scene;
    window.RC_SCENE_TEXT = textBase;
    return scene;
  }

  window.RC_BUILD_SCENE_BASE = buildSceneBase;
  buildSceneBase(7, 7);
})();
