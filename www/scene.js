/* Scene satu ruangan restoran Restaurant City — murni dari aset asli indoor_asset.
 *
 * Basis tile (80x40): T(gx,gy) = ((gx-gy)*40, (gx+gy)*20); tile menempati
 * T + [(0,20),(40,0),(80,20),(40,40)] dan titik tengahnya T + (40,20).
 *
 * Ukuran ruangan dinamis mengikuti level pemain (Level 1 = 8x8, naik bertahap tiap level).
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
    LetterBox: [57.2, 83.5],
    WhiteTable1x1: [80, 63.8],
    Bench: [80, 62.7],
    Chair01: [41.4, 60.2],
    Stove02: [123, 84],
  };

  function buildSceneBase(tw = 8, th = 8) {
    const TW = Math.max(6, Math.min(20, Math.round(Number(tw) || 8)));
    const TH = Math.max(6, Math.min(20, Math.round(Number(th) || 8)));
    const scene = [];
    function push(cls, x, y, depth, flip = 1, frame = null, s = 1) {
      scene.push({ cls, x, y, s, flip, depth, frame });
    }

    /* Lantai: ubin putih keramik (FloorTile4), border mozaik (FloorTile15) di sepanjang dinding,
     * dan ubin checker gelap (FloorTile2) di area kompor kanan. */
    const cookX0 = Math.max(4, TW - 3);
    const cookX1 = Math.max(cookX0 + 1, TW - 1);
    const cookY0 = 1;
    const cookY1 = Math.min(TH - 2, 5);
    for (let gy = 0; gy < TH; gy++) {
      for (let gx = 0; gx < TW; gx++) {
        const t = T(gx, gy);
        let tile = 'FloorTile4';
        if (gx >= cookX0 && gx <= cookX1 && gy >= cookY0 && gy <= cookY1) {
          tile = 'FloorTile2';
        } else if (gx === 0 || gy === 0) {
          tile = 'FloorTile15';
        }
        push(tile, t.x, t.y, (gx + gy) * 100, 1, 0);
      }
    }

    /* Dinding belakang: Wall13 (40x136.9). WALL_DY = -117 agar 100% rata dengan tepi lantai. */
    const WALL_DY = -117;
    const WALL_H = 137;
    for (let gy = 0; gy < TH; gy++) {
      const t = T(0, gy);
      push('Wall13', t.x, t.y + WALL_DY, gy * 100 - 50, 1, 0);
    }
    for (let gx = 0; gx < TW; gx++) {
      const t = T(gx, 0);
      push('Wall13', t.x + 80, t.y + WALL_DY, gx * 100 - 50, -1, 0);
    }

    /* Dekor menempel di dinding (jendela, pintu, penghargaan) */
    function wallDecor(cls, side, i, up = 24, s = 1) {
      const idx = Math.max(0, Math.min((side === 'left' ? TH : TW) - 1, i));
      const t = side === 'left' ? T(0, idx) : T(idx, 0);
      const w = WB[cls][0] * s, h = WB[cls][1] * s;
      const baseY = t.y + WALL_DY + WALL_H - up;
      const x = side === 'left'
        ? t.x + 20 - w / 2
        : t.x + 60 + w / 2;
      push(cls, x, baseY - h, idx * 100 - 49, side === 'left' ? 1 : -1, 0, s);
    }

    /* Dinding kiri: 1 pintu putih (indoor_asset:960) di gy=4 (sim.door) diapit 2 jendela kecil */
    const doorGy = Math.min(4, Math.max(2, Math.floor(TH / 2)));
    wallDecor('WindowInside11', 'left', Math.max(1, doorGy - 2), 32, 0.94);
    /* Pintu utama kini berasal dari sim.state.items agar bisa dipindah/diganti di mode Decorate */
    wallDecor('WindowInside11', 'left', Math.min(TH - 1, doorGy + 2), 32, 0.94);

    /* Dinding kanan: 1 bingkai penghargaan emas (AwardRatingGold) */
    wallDecor('AwardRatingGold', 'right', Math.min(TW - 2, 2), 42, 0.94);

    /* Dekor lantai menempel rapi di dinding kanan — ikut bergeser saat ruangan melebar */
    function place(cls, gx, gy, dx = 0, dy = 0, bias = 25) {
      if (gx < 0 || gx >= TW || gy < 0 || gy >= TH) return;
      const t = T(gx, gy);
      const w = (WB[cls] || [80, 40])[0], h = (WB[cls] || [80, 40])[1];
      push(cls, t.x + 40 - w / 2 + dx, t.y + 32 - h + dy, (gx + gy) * 100 + bias, 1, 0);
    }

    const menuGx = Math.max(2, TW - 4);
    const pineEndGx = Math.max(menuGx + 1, TW - 3);
    const mailGx = Math.max(pineEndGx + 1, TW - 2);
    place('ElegantPine', 1, 0, 8, -4, 20);
    if (menuGx > 3) place('ElegantPine', 3, 0, 8, -4, 20);
    place('indoor_asset:1870', menuGx, 0, 6, -4, 22);
    place('ElegantPine', pineEndGx, 0, 8, -4, 20);
    place('LetterBox', mailGx, 0, 2, -2, 24);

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
  buildSceneBase(8, 8);
})();
