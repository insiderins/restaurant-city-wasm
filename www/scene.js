/* Scene satu ruangan restoran Restaurant City — murni dari aset asli library.json.
 *
 * Basis tile (80x40): T(gx,gy) = ((gx-gy)*40, (gx+gy)*20); tile menempati
 * T + [(0,20),(40,0),(80,20),(40,40)] dan titik tengahnya T + (40,20).
 *
 * Wall10 = shape 2570, bbox x[0..40] y[-96.6..40.3] (tinggi 136.9, origin
 * di tepi ATAS, badan menggantung ke bawah). Tepi bawahnya (0,136.9)->(40,116.9)
 * harus duduk di garis tile B(gx,gy) = T(gx,gy)+(40,0):
 *   kiri  (gx=0, flip +1): x = T.x
 *   kanan (gy=0, flip -1): x = T.x+80
 *   y = T.y - 116.9 untuk keduanya
 * flip ikut poros x karena shape hanya punya satu varian (frame 1 = 2571
 * adalah cerminnya, bukan bentuk lain). Salah flip/offset membuat tepi bawah
 * tiap potongan melompat 20-40 px -> dinding tampak bergerigi (bug 2026-12-11).
 *
 * Bounds world tiap kelas (diukur tools/bounds.cjs, 1:1):
 *   Wall10 40x137 (origin top-left, badan 137 px ke bawah)
 *   WindowInside 37x37, WindowInside14 41x88, PlantPicture 37x98
 *   PottedPalmtree 90x108, LargeFlowerPot 49x99, Sunflowers 64x137
 *   ClassicFloorLamp 40x102, WhiteTable1x1 80x64
 * Ruangan 10x10 (sebelumnya 8x8) + dekor dinding/lantai supaya kepadatan
 * visualnya mendekati tangkapan layar RC asli, bukan lantai kosong.
 */
const TW = 10, TH = 10;
const scene = [];
const T = (gx, gy) => ({ x: (gx - gy) * 40, y: (gx + gy) * 20 });
function push(cls, x, y, depth, flip = 1, frame = null) {
  scene.push({ cls, x, y, s: 1, flip, depth, frame });
}

/* bounds world asli: [w, h] — dipakai untuk menaruh dasar sprite di lantai
 * dan untuk menggeser dekor dinding tepat di permukaan Wall10. */
const WB = {
  WhiteTable1x1: [80, 64], Chair01: [40, 60], Stove13Up: [80, 63],
  StainlessSteelKitchenCounter: [80, 63], DoubleSaloonDoorAnim: [80, 67],
  WindowInside: [37, 37], WindowInside14: [41, 88], PlantPicture: [37, 98],
  WoodenTable: [80, 60],
  PottedPalmtree: [90, 108], LargeFlowerPot: [49, 99],
  Sunflowers: [64, 137], ClassicFloorLamp: [40, 102],
};

/* lantai papan kayu: FloorTile38 #97621b + FloorTile34 #af8b4c — dua warna
 * ini yang paling dekat dengan coklat dominan tangkapan layar RC asli
 * (#906030 5.8% dan #b08060 3.7%); checker tan lama (#b8a884/#9e9c91) terlalu
 * pucat sehingga lantai terlihat cuci warna. */
for (let gy = 0; gy < TH; gy++) {
  for (let gx = 0; gx < TW; gx++) {
    const t = T(gx, gy);
    push((gx + gy) % 2 ? 'FloorTile34' : 'FloorTile38', t.x, t.y, (gx + gy) * 100, 1, 0);
  }
}

/* dinding belakang — tepi bawah tiap potongan harus duduk di garis B(gx,gy)
 * = T(gx,gy)+(40,0). Frame 0 (shape 2570) bawahnya (0,136.9)->(40,116.9),
 * jadi origin y = t.y - 116.9; flip dipilih agar lerak tepi bawah -0.5
 * (dinding kiri) / +0.5 (dinding kanan) sama dengan garis tile. */
/* Material: Wall4 (#c4a072, 40x137 — geometri identik Wall10) dipilih karena
 * dinding RC asli hangat/kayu; Wall10 (#4c4238) terlalu gelap dan mendominasi
 * metrik dark. Bounds sama, jadi WALL_DY tidak berubah. */
const WALL_DY = -116.9;   // origin y dinding (h=137, tepi bawah di t.y+20.1)
const WALL_H = 137;       // tinggi terpancang dinding di layar
for (let gy = 0; gy < TH; gy++) {
  const t = T(0, gy);
  push('Wall4', t.x, t.y + WALL_DY, gy * 100 - 50, 1, 0);
}
for (let gx = 0; gx < TW; gx++) {
  const t = T(gx, 0);
  push('Wall4', t.x + 80, t.y + WALL_DY, gx * 100 - 50, -1, 0);
}

/* Dekor yang menempel di dinding. Dasar dinding (world y) untuk potongan di
 * T(gx,gy) adalah t.y + WALL_DY + WALL_H - 1 = t.y + 19.1; `up` = jarak dari
 * dasar itu ke tepi bawah sprite (px). Sisi kiri dinding digambar dari x=t.x
 * selebar 40 px; sisi kanan dicerminkan sehingga menempati x t.x+40..t.x+80. */
function wallDecor(cls, side, i, up = 26) {
  const t = side === 'left' ? T(0, i) : T(i, 0);
  const w = WB[cls][0], h = WB[cls][1];
  const baseY = t.y + WALL_DY + WALL_H - 1 - up;   // tepi bawah sprite
  const x = side === 'left'
    ? t.x + 20 - w / 2          // pusat potongan dinding kiri
    : t.x + 60 + w / 2;         // cermin: origin = pusat + w/2
  push(cls, x, baseY - h, i * 100 - 49, side === 'left' ? 1 : -1, 0);
}

/* jendela besar + lukisan tanaman berselang-seling, pintu masuk di gy=4 */
const LEFT_WALL = [
  [1, 'WindowInside14'], [2, 'PlantPicture'], [3, 'WindowInside14'],
  [5, 'WindowInside14'], [6, 'PlantPicture'], [7, 'WindowInside14'],
  [8, 'WindowInside'], [9, 'WindowInside'],
];
for (const [gy, cls] of LEFT_WALL) wallDecor(cls, 'left', gy, 24);

const RIGHT_WALL = [
  [1, 'WindowInside14'], [3, 'WindowInside14'], [5, 'WindowInside14'],
  [7, 'PlantPicture'], [9, 'WindowInside'],
];
for (const [gx, cls] of RIGHT_WALL) wallDecor(cls, 'right', gx, 24);

/* perabot: dasar sprite duduk di titik tengah tile */
function place(cls, gx, gy, dx = 0, dy = 0, bias = 30) {
  const t = T(gx, gy);
  const w = (WB[cls] || [80, 40])[0], h = (WB[cls] || [80, 40])[1];
  push(cls, t.x + 40 - w / 2 + dx, t.y + 32 - h + dy, (gx + gy) * 100 + bias);
}

/* Perabot (meja/kursi/kompor) TIDAK lagi hardcoded di sini: semuanya milik
 * sim.state.items dan digambar www/room-items.js, supaya membeli furnitur
 * benar-benar menambah kursi/meja di layar (sumber tunggal = gameplay).
 * Scene ini hanya dinding, dekor dinding, dan dekor lantai tetap. */

/* pintu masuk di dinding kiri */
place('DoubleSaloonDoorAnim', 0, 4, 10, 0, 45);

/* dekor lantai: tanaman besar di pojok, lampu berdiri, pot bunga */
place('PottedPalmtree', 1, 1, 0, 0, 40);
place('PottedPalmtree', 1, 9, 0, 0, 40);
place('PottedPalmtree', 9, 9, 0, 0, 40);
place('Sunflowers', 1, 5, 0, 0, 40);
place('LargeFlowerPot', 2, 9, 0, 0, 40);
place('ClassicFloorLamp', 5, 9, 0, 0, 40);
place('ClassicFloorLamp', 8, 8, 0, 0, 40);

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
