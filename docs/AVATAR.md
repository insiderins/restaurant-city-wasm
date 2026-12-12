# Avatar Restaurant City — 3D asli di rc-lite-wasm

Sumber recon: `/Users/promac/Projects/rc-recon/remake/docs/AVATAR.md` (2026-12-11).
Ringkas: avatar RC = **skinned mesh COLLADA**, bukan tumpukan 326 shape 2D. Shape 2D
di `avatar_asset.swf` adalah isi tekstur / ikon toko (`iconName`).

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

## Aset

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

## Yang dipindah ke proyek wasm

```
www/avatar.js                       6,3 KB  AvatarComposer (salinan recon, 1 baris diubah)
www/avatar-sheet.js                 4,2 KB  window.RC_AVATAR — cache sprite + draw()
www/avatar-lab.html                 1,5 KB  halaman uji 3 role
www/assets/avatar/avatar-mesh.json  143 KB  37 mesh + index (dipakai)
www/assets/avatar/avatar-items.json  38 KB  database item (dipakai bila perlu item)
                                   ────────
                                   184 KB   total aset avatar disalin
tools/avatarcheck.cjs                      checker Playwright (AVATAR PASS)
docs/avatar-3d.png                          bukti render 3 role
```

`avatar-model.json` (223 KB, COLLADA mentah) **tidak** disalin: `avatar.js` hanya
membaca mesh + items. Simpan salinan itu di recon kalau nanti butuh skeleton.

Satu-satunya perubahan pada `www/avatar.js`: base path data
`data/…` → `assets/avatar/…`. API publik tetap: `AvatarComposer.load(base)`,
`.render(ctx, meshes, opt)`, `.project()`, `.extent()`, `DEFAULT_AVATAR`,
`CHEF_AVATAR`, `WAITER_AVATAR`, `MESH_GROUPS`, `AVATAR_SPACE`.

## Cara dipakai di proyek wasm

```html
<script type="module" src="avatar-sheet.js"></script>
```

```js
// 1. tunggu aset (sekali). Gagal fetch → composer null, game tetap jalan tanpa avatar.
await RC_AVATAR.ready;

// 2. sprite 128×128, cache per (role, seed). null selagi belum siap.
const cv = RC_AVATAR.sprite('cook', 0);          // atau 'waiter' | 'customer'
ctx.drawImage(cv, x - 18, y - 52, 36, 36);       // pola aktor di main.js recon

// 3. atau langsung, kaki avatar mendarat di (x, y)
RC_AVATAR.draw(ctx, 'waiter', isoX, isoY, 0.6);  // scale relatif kanvas 128 px

RC_AVATAR.roles;    // ['cook', 'waiter', 'customer']
RC_AVATAR.presets;  // { cook: {meshes, skin, hair}, ... }
```

Seed ≠ 0 memvariasikan mesh rambut + yaw secara deterministik (pelanggan acak);
seed 0 = preset apa adanya. Warna per mesh bisa di-override lewat argumen ketiga
`sprite(role, seed, colors)`.

Catatan ukuran: `avatar-sheet.js` menormalkan sendiri `fit`/`cy` dari bbox semua
mesh yang dipakai (bukan cuma mesh inti), jadi topi `hat06`/`hat08` dan tinggi
avatar lain tidak terpotong di kanvas 128×128.

## Verifikasi (dijalankan, bukan asumsi)

```bash
python3 -m http.server 8973 --directory www     # port 8973 sudah dipakai sesi lain → URL sama
node tools/avatarcheck.cjs
```

```
{"pixels":{"cook":4132,"waiter":4889,"customer":4854},"hashes":3,"logs":[]}
AVATAR PASS {"cook":4132,"waiter":4889,"customer":4854}
```

Checker menolak: piksel berwarna ≤ 3000 per role, hash role tidak unik,
atau ada request ≥ 400 / pageerror / console error saat halaman dimuat.

Bukti: `docs/avatar-3d.png` — cook bertopi putih, waiter, customer, 3 siluet
berbeda. Halaman uji: `http://127.0.0.1:8973/avatar-lab.html`.

## Kunci kebenaran render

1. Mesh mentah **sudah** di ruang avatar bersama (Z = tinggi). Tidak perlu skinning.
2. Index `<p>` harus dibaca dengan `offset` per-input (VERTEX 0 / NORMAL 1 / TEXCOORD 2).
   Bug awal: index dipakai langsung sebagai vertex id → max index > jumlah vertex,
   badan tergambar sebagai garis tipis.
3. Tekstur item belum ada (lihat bawah), jadi warna = uniform per mesh/material.
   Semua topi ber-material `texture`, jadi tanpa entri warna eksplisit topi jadi abu-abu.

## Yang masih terbuka

1. **Atlas tekstur item** — `texturePath` = direktori `model.bin`, tapi
   `Shirt.jpg`/`Pants20.jpg` 404 di root. Perlu sesi game aktif untuk menyadap
   request tekstur pertama (landing page berhenti di Turnstile).
   Sampai itu ada, avatar diwarnai flat per mesh.
2. **`rawDepth` numerik** — `<item>` di `avatar.bin` tidak punya atribut `rawDepth`;
   nilainya diisi runtime. Grup sudah benar, angka per item belum.
3. **Animasi** — `ANIMATION_FRAME_RANGE`, `ANIMATION_SHOW_OBJECTS`,
   `ANIMATION_OBJECT_NAMES` belum dipetakan; itu yang membuat avatar berjalan/duduk.
   `avatar-sheet.js` sengaja hanya bitmap statis per (role, seed).
4. **Penyambungan ke renderer wasm** — `www/app.js`/`scene.js` dipegang worker lain;
   sheet ini belum dipanggil dari sana.
## Gotcha atlas 2D (terverifikasi 2026-12-12)

`constructTextureBitmapData()` = `getBase()` (quad 256x256 warna kulit) lalu
`addChild(getAsset(item.texture))` untuk tiap item ber-`texture`, diurut
`rawDepth`, lalu `BitmapData(256,256).draw(container)`.

Dua jebakan saat mereproduksi lewat wasm:

1. **Jangan emit id sprite.** `rc_build` dengan nama kelas (`Shirt`) memberi
   geometri 40x70 (bukan 254x130) karena jalur sprite berbeda. Resolve
   kelas -> sprite -> `frames[0][0].id` dan emit **id shape anak** itu.
2. **Offset bounds wajib.** Pack menyimpan path absolut (Shirt y 125..255) dan
   matrix `g` shape = `-bounds`, jadi wasm mengeluarkan geometri ternormalisasi
   ke origin. Untuk menaruhnya kembali di ruang atlas 256, tambahkan
   `bounds[0], bounds[1]` (× skala) dari matrix sprite.

Bukti: atlas bbox `[0,125,255,255]`; UV `shirt01` 100% dan `pants01` 88%
mendarat di piksel tidak transparan.

### Isi atlas yang benar (dibuktikan dari `avatar-items.json`)

Grup item di `avatar-items.json` (sumbernya `avatar.bin`) punya atribut
`texture`:

| Grup | texture |
|---|---|
| `SkinColour`, `HairColour`, `Hair` | `None` (warna solid) |
| `Eyes`, `Mouth`, `Eyebrows`, `Facial Hair` | tekstur shape |
| `Shirt`, `Pants`, `Skirt`, `Hat` | tekstur shape |

Jadi `face0`/`hair01` yang dulu 0%/5% **bukan bug**: kulit & rambut memang
warna solid, bukan bagian dari bitmap item. Yang harus masuk atlas urut
`constructTextureBitmapData()`: **kuad base kulit 256x256** (bukan shape) lalu
`EyeBrow -> Eyes -> Mouth -> Shirt -> Pants`. Hasil: base terisi `#f6d0a6`,
mata 23% piksel gelap, mulut 21%, dan UV `face0`/`hair01`/`shirt01`/`pants01`/
`armleft` semuanya 100% mendarat.

Konsekuensi: atlas bergantung pada warna kulit, jadi `avatar-sheet.js` menyimpan
atlas **per warna kulit** (`atlases` Map) dan `TEX_MESHES` kini termasuk `face0`.
Atlas yang hanya baju (tanpa base) tetap dipakai bila warna kulit belum diketahui.

### Variasi per-avatar (2026-12-12)

Setelah atlas benar, tiap NPC kini bisa beda wajah + pakaian tanpa aset baru:
`avatar-sheet.js` punya tabel `OUTFITS` berisi 8 kombinasi kelas tekstur asli
dari `avatar-items.json` — `EyeBrow01..09`, `Eyes`/`Eyes1..7`, `Mouth`/`Mouth1..8`,
`Shirt`/`Shirt1..12`, `PantsClassic`/`Pants2..16`. Indeks outfit =
`hash(seed) >>> 16 % 8`, jadi deterministik per NPC; seed 0 memakai outfit 0
supaya cook/waiter tetap seperti semula.

Topi ikut bertekstur lewat `HAT_TEX` (mesh -> kelas): `hat06` (preset cook)
memakai `Hat101` (Chef Hat), `hat04 -> Hat401`, `hat05 -> Hat201`, `hat03 -> Hat301`,
`hat08 -> Hat801`. Alasannya UV mesh topi memang duduk di kuadran kanan-atas
ruang 256 (`u 0,46..0,99`, `v 0,54..0,99` -> `px 118..255`, `py 1..118`), sama
dengan bounds kelas topi (mis. `Hat101` = `[140.5, 1.0, 248.95, 79.6]`), jadi
satu atlas cukup untuk tubuh + wajah + topi.

Kunci cache atlas = `kulit|alis,mata,mulut,baju,celana,topi` (bukan hanya kulit),
`atlases` Map dipakai per kunci itu, dan `prewarm()` membangun 8 outfit untuk
tiap warna kulit preset (cook/waiter/customer = 24 atlas, ~70-100 ms per atlas).

Bukti terukur (Chromium + WebGL2, halaman `http://127.0.0.1:8765/`):

- 24 atlas, 24 checksum region wajah unik; hit UV `face0`/`shirt01`/`pants01`/
  `armleft`/`armright`/`hat06` semuanya **100%**.
- Sprite customer seed 1 vs 2: **1198 px** berbeda; seed 0 vs 1: **1990 px**.
- Keragaman warna region kepala cook (bertopi) **231** warna unik vs 65-73 pada
  avatar tanpa topi; torso 380-470 warna (pola baju, bukan isi solid).
- Regresi scene: 96 item, `RC_AVATAR.atlas()` terisi, 0 page error.

Gotcha baru: hook `window.__rcAtlas` dipasang `app.js` **setelah** modul atlas
dimuat, jadi `build()` pertama bisa jatuh dengan "renderer wasm belum siap".
`ensureLib()` sekarang menunggu (poll 50 ms, maks 12 s) alih-alih gagal sekali
dan tidak pernah mencoba lagi — sebelumnya `prewarm()` membangun 8 atlas
prematur, semuanya gagal, dan atlas baru muncul kalau ada sprite yang dirender.

### Variasi topi + gaun per NPC (2026-12-12)

Setelah outfit warna/texture beres, variasi bentuk topi dan gaun ditambahkan.
Dua-duanya dipilih dari bukti ukur, bukan tebakan.

**Matriks coverage UV topi.** Tiap mesh topi (`hat01..hat10`) diuji terhadap
setiap kelas `Hat*` di `avatar_asset/library.json`: sampel = posisi UV tiap
vertex, hit bila piksel atlas alpha > 0. Hasil (coverage 100% = aman):

| mesh | kelas yang 100% |
|---|---|
| hat01 | `Hat101`, `Hat501` |
| hat02 | `Hat501` |
| hat03 | `Hat301`, `Hat302`, `Hat303` |
| hat04 | `Hat401`, `Hat402`, `Hat403`, `Hat404` |
| hat05 | `Hat201`, `Hat202`, `Hat203`, `Hat204` |
| hat06 | **tidak ada** (terbaik `Hat` 98,3%, `Hat101` ~96%) — dipakai apa adanya (chef hat) |
| hat07 | **tidak ada** (maks 70,7%) → DIBUANG dari rotasi |
| hat08 | `Hat801`, `Hat802` |
| hat09 | `Hat901`, `Hat902` |
| hat10 | `Hat601`, `Hat602` |

`HAT_ROTATION = [hat01, hat02, hat03, hat05, hat08, hat09, hat10]`; dipilih
untuk seed ≠ 0 lewat `(h >>> 12) % 7`, dan topi ditambahkan bila preset belum
punya (pelanggan). Seed 0 tetap = preset apa adanya. `prewarm()` membangun
8 outfit × 7 topi untuk role customer + 8/role staf → `atlases.size = 65`.

**Gaun (`dress`).** Tidak ada kelas `Dress*`/`Skirt*` di library. Mesh `dress`
punya UV bbox u 0,352..0,992 / v 0,418..0,532 — yaitu kuadran **Pants**, bukan
Shirt. 8 kelas Pants yang dipakai outfit biasa TIDAK menutupi area itu (0%);
yang 100%: `Pants1/19/21/25/26/30/32/34`. Jadi tiga outfit memakai
`shirt: null`, `pants: Pants19|Pants26|Pants34`, `dress: true`; `variant()`
membuang `shirt01`+`pants01` dan menambah mesh `dress`.

Verifikasi terukur (`/tmp/avatar-final-check.cjs`, `/tmp/avatar-hat-color.cjs`):
24 signature wajah unik, warna area kepala 202–479 per topi (vs 214 tanpa
topi → tekstur topi tersampel), torso seed bergaun 112–142 warna vs 72 pada
outfit biasa, `cook` tetap `hat06` + mesh identik, 0 page error.

Catatan: `hat06` cuma tercakup ~96–98% oleh semua kelas, jadi bila kelak chef
hat perlu tekstur sempurna, jalannya adalah remap UV per-mesh
(`u' = c0 + (u-u0)/(u1-u0)*(c1-c0)`) di renderer, bukan mencari kelas lain.
