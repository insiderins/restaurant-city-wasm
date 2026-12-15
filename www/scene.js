/* Scene satu ruangan restoran Restaurant City — murni dari aset asli indoor_asset.
 *
 * Basis tile (80x40): T(gx,gy) = ((gx-gy)*40, (gx+gy)*20); tile menempati
 * T + [(0,20),(40,0),(80,20),(40,40)] dan titik tengahnya T + (40,20).
 *
 * Layout 1:1 mengikuti restoran asli Restaurant City:
 * - Dinding panel kayu vertikal polos (Wall13)
 * - Lantai ubin keramik putih (FloorTile4) + border ubin mozaik (FloorTile15) + ubin dapur (FloorTile2)
 * - Pintu masuk putih (indoor_asset:960, daun pintu bersih dari Door7 tanpa mc_mask hijau #96ff00) di dinding kiri diapit 2 jendela biru (WindowInside11)
 * - Penghargaan emas (AwardRatingGold), 3 pohon topiary (ElegantPine), MenuHolder, dan LetterBox di dinding kanan
 */
const TW = 10, TH = 10;
const scene = [];
const T = (gx, gy) => ({ x: (gx - gy) * 40, y: (gx + gy) * 20 });
function push(cls, x, y, depth, flip = 1, frame = null, s = 1) {
  scene.push({ cls, x, y, s, flip, depth, frame });
}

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

/* Lantai: ubin putih keramik (FloorTile4), border mozaik (FloorTile15) di sepanjang dinding,
 * dan ubin checker gelap (FloorTile2) di area kompor kanan. */
for (let gy = 0; gy < TH; gy++) {
  for (let gx = 0; gx < TW; gx++) {
    const t = T(gx, gy);
    let tile = 'FloorTile4';
    if (gx >= 6 && gx <= 8 && gy >= 1 && gy <= 5) {
      tile = 'FloorTile2';
    } else if (gx === 0 || gy === 0) {
      tile = 'FloorTile15';
    }
    push(tile, t.x, t.y, (gx + gy) * 100, 1, 0);
  }
}

/* Dinding belakang: Wall13 (papan kayu vertikal coklat/tan polos tanpa kotak inset, 40x136.9).
 * Tepi bawah sprite berada di y_local = 136.9 (kiri) dan 116.9 (kanan); agar 100% rata dengan
 * tepi lantai T(0,gy) + [(0,20),(40,0)] tanpa segitiga coklat menjorok ke rumput: WALL_DY = -117. */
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
  const t = side === 'left' ? T(0, i) : T(i, 0);
  const w = WB[cls][0] * s, h = WB[cls][1] * s;
  const baseY = t.y + WALL_DY + WALL_H - up;
  const x = side === 'left'
    ? t.x + 20 - w / 2
    : t.x + 60 + w / 2;
  push(cls, x, baseY - h, i * 100 - 49, side === 'left' ? 1 : -1, 0, s);
}

/* Dinding kiri: 1 pintu putih (indoor_asset:960 — daun pintu Door7 tanpa mc_mask hijau #96ff00)
 * di gy=4 skala proporsional diapit 2 jendela kecil (WindowInside11) */
wallDecor('WindowInside11', 'left', 2, 32, 0.94);
wallDecor('indoor_asset:960', 'left', 4, 0, 0.88);
wallDecor('WindowInside11', 'left', 7, 32, 0.94);

/* Dinding kanan: 1 bingkai penghargaan emas (AwardRatingGold) */
wallDecor('AwardRatingGold', 'right', 2, 42, 0.94);

/* Dekor lantai menempel rapi di dinding kanan (pohon topiary, menu holder, kotak surat merah) */
function place(cls, gx, gy, dx = 0, dy = 0, bias = 25) {
  const t = T(gx, gy);
  const w = (WB[cls] || [80, 40])[0], h = (WB[cls] || [80, 40])[1];
  push(cls, t.x + 40 - w / 2 + dx, t.y + 32 - h + dy, (gx + gy) * 100 + bias, 1, 0);
}

place('ElegantPine', 1, 0, 8, -4, 20);
place('ElegantPine', 3, 0, 8, -4, 20);
place('indoor_asset:1870', 4, 0, 6, -4, 22);
place('ElegantPine', 5, 0, 8, -4, 20);
place('LetterBox', 6, 0, 2, -2, 24);

scene.sort((a, b) => a.depth - b.depth);

window.RC_SCENE_BASE = scene.slice();
window.RC_SCENE_TEXT_BASE = scene
  .map(o => `${o.cls};${o.x.toFixed(2)};${o.y.toFixed(2)};${o.s};${o.flip}` +
    (o.frame === null ? '' : ';' + o.frame))
  .join('\n');
window.RC_SCENE = scene;
window.RC_SCENE_TEXT = scene
  .map(o => `${o.cls};${o.x.toFixed(2)};${o.y.toFixed(2)};${o.s};${o.flip}` +
    (o.frame === null ? '' : ';' + o.frame))
  .join('\n');
