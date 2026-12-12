# Avatar Restaurant City — arsitektur asli (terverifikasi)

Status: **dibongkar dari sumber asli**, bukan inferensi. Tanggal 2026-12-11.

## Ringkasan: avatar = model 3D COLLADA ber-skeleton, bukan komposisi 2D

Recon sebelumnya menyimpulkan avatar = 326 shape 2D yang harus ditumpuk, lalu
placement-nya hilang. Itu salah arah. Placement tidak hilang — **tidak pernah ada**,
karena avatar Restaurant City adalah **model 3D ber-skin (skinned mesh)**, dan shape
2D di `avatar_asset.swf` berperan sebagai **tekstur / ikon item**, bukan potongan badan.

## Bukti

### 1. `avatar.bin` = database item, bukan data avatar
`avatar.bin` (8.805 byte, zlib) berisi XML `<database>` dengan `<group>`/`<item>`:

```xml
<group name="Shirt">
  <item cost="0" iconName="ShirtIcon" id="1020027" name="Blue Fish Shirt"
        object="shirt01, armleft, armright" texture="Shirt"/>
```

`object=` menunjuk **nama mesh** di COLLADA (`shirt01`, `armleft`, `armright`).
`iconName=` menunjuk kelas 2D di `avatar_asset.swf` — itulah guna kelas 2D.

### 2. `model.bin` = COLLADA 3D lengkap
`model.bin` (94.407 byte, zlib → 668 KB XML):

| Bagian | Isi |
|---|---|
| `<geometry>` | 37 mesh: `shirt01`, `pants01`, `dress`, `face0`, `armleft/right`, `hair01..18`, `hat01..10`, `tray`, `bucket`, `brush`, `repair` |
| `<controller>` | 36 `<skin>` dengan `bind_shape_matrix` + `bind_poses` + bobot |
| `<library_visual_scenes>` | 57 node + skeleton **Bip01** (Pelvis, Spine, Neck, Head, Clavicle, UpperArm, Forearm, Hand, Thigh, Calf, Foot) |
| `<library_materials>` | 5: `hair`, `texture`, `tray`, `cleaner`, `repair` |

Tidak ada `<library_images>` — tekstur dimuat runtime lewat `texturePath + textureFileName`.

### 3. Engine memakainya sebagai model bertekstur UV
Bundle `js/dist/bundle.js`:

- `constructTextureBitmapData()` melukis **satu bitmap 256×256** dari daftar item,
  diurutkan `sortItemsByPriority` (prioritas per item) — jadi tekstur avatar
  dirakit runtime, dan material-nya `PhantomBitmapMaterial`/`BitmapMaterial`.
- `getBase()` menggambar quad `0,0,256,256` berwarna `skinColour` → dasar UV 256×256.
- `setSkinColour` / `setHairColour` → warna jadi **uniform material**, bukan shape.
- `showObjectsForItem(itemConfig)` → `getObjectNamesForItem` = `item.object.toLowerCase().split(',')`
  lalu `showChild(nama)`; `hideGroup` pakai `item.hideGroup`.
  Artinya item = **sekumpulan nama mesh** yang di-on/off-kan, bukan gambar ditempel.

### 4. Urutan render = `rawDepth` per item
`sortItemsByPriority(e)` mengurutkan naik berdasarkan `itemConfig.rawDepth`.
Lapisan bukan dari `depth` shape 2D.

### 5. UV mesh memetakan ke tekstur 2D yang sama
Contoh `shirt01`: UV `v 0.011..0.493` → dibalik jadi y `130..253`, sedangkan
bounds shape `Shirt` = `y 125.1..255.1`. Cocok. Jadi 326 shape 2D itu
**isi tekstur**, dan avatar merender mesh dengan UV tersebut.

## Konsekuensi untuk remake

| Salah (pendekatan lama) | Benar |
|---|---|
| tumpuk 326 shape 2D berlapis | render 37 mesh 3D + UV sampel ke tekstur |
| cari offset/skala antar-ruang | pakai posisi mentah mesh apa adanya (bind_shape identitas) |
| `depth` shape sebagai z-order | `rawDepth` item + urutan grup |
| gambar kepala sendiri | `face0` mesh + `hair01..18` mesh |
| `*Icon` = duplikat ruang kecil | `iconName` = ikon toko 2D |

## Aset yang sudah diambil ulang (lengkap)

Semua di `/tmp/rcfetch/` lalu disalin ke `remake/` sebagai `*.raw`:

```
model.raw      668363 B  COLLADA 3D + skeleton Bip01
avatar.raw      31531 B  database item (group/item, object=, texture=, iconName=)
restaurant.raw  81659 B  data restoran
recipe.raw      23005 B
ingredient.raw   9196 B
front.raw       39134 B
perk.raw         8474 B
texture        images/571,574,577,580.jpg (128/256 px)
```

Catatan recon lama: file `.bin` di `capture/` hanya placeholder
`<<binary N>>` karena bug `capture-session.cjs` (body biner di-string-kan).
Ukuran asli tersimpan di `manifest.json`, jadi semuanya bisa diunduh ulang
dari `https://restaurantcity.fbgamesweb.com/<file>?v=8ec1532b0a`
dengan header `Referer` + `User-Agent` browser.

## Status render (terverifikasi visual)

`avatar3d2.html` merender 6 varian; bukti di `docs/avatar-3d-proof.png`:

- `semua yaw0` → badan utuh: rambut di atas, wajah, kemeja, celana, dua lengan
- `semua yaw40` → rotasi benar, tidak ada lapisan terlepas
- `hanya shirt` / `hanya pants` / `hanya face` → tiap mesh berdiri sendiri di posisinya

Kunci kebenaran ada di dua hal:
1. Mesh mentah **sudah** di ruang avatar bersama (Z = tinggi). Tidak perlu skinning.
2. Index `<p>` harus dibaca dengan `offset` per-input (VERTEX 0 / NORMAL 1 / TEXCOORD 2).
   Bug awal: index dipakai langsung sebagai vertex id → max index > jumlah vertex,
   badan tergambar sebagai garis tipis.

## Yang masih terbuka

1. **Atlas tekstur item** — `texturePath` = direktori `model.bin`, tapi
   `Shirt.jpg`/`Pants20.jpg` 404 di root. Perlu sesi game aktif untuk menyadap
   request tekstur pertama (landing page berhenti di Turnstile).
2. **`rawDepth` numerik** — `<item>` di `avatar.bin` tidak punya atribut `rawDepth`;
   nilainya diisi runtime. Grup sudah benar, angka per item belum.
3. **Animasi** — `ANIMATION_FRAME_RANGE`, `ANIMATION_SHOW_OBJECTS`,
   `ANIMATION_OBJECT_NAMES` belum dipetakan; itu yang membuat avatar berjalan/duduk.

## Integrasi ke game (`src/main.js`)

`actor()` sekarang menggambar avatar dari mesh, bukan lagi kanvas tangan:

```js
import { AvatarComposer, CHEF_AVATAR, WAITER_AVATAR, DEFAULT_AVATAR } from './avatar.js';
let avatar = null;
AvatarComposer.load('').then(a => { avatar = a; dirty = true; })
                        .catch(e => console.warn('avatar 3D gagal, pakai 2D:', e.message));

function avatarSprite(role, seed) {           // cache per role
  const preset = AVA[role] || DEFAULT_AVATAR;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d'); c.scale(128/256, 128/256);
  avatar.render(c, preset.meshes, { yaw: 0.5, fit: 230, cx: 128, cy: 130, colors: AV_COLORS });
  return cv;
}
```

Di kanvas game dipakai `ctx.drawImage(img, -18, -52, 36, 36)` per aktor.
Fallback 2D lama tetap ada bila `AvatarComposer.load()` gagal.

Bukti: `docs/game-avatar-3d.png` — cook, waiter, dan customer tampil sebagai
avatar 3D di atas tile isometrik.
