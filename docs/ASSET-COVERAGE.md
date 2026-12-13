# Cakupan Aset rc-lite-wasm

Status per 2026-12-13: **2.474 / 2.476 kelas library asli tampil di renderer (99,92%)**, dan
**2.474 / 2.474 = 100% untuk seluruh kelas yang berisi sesuatu** — baik bergeometri (2.456
kelas lewat wasm) maupun berisi string teks (18 kelas lewat text layer font asli).
Sebelum pekerjaan ini, cakupan terukur hanya **168 / 2.490 kelas (6,7%)** — angka itu hanya
menghitung kelas yang kebetulan dipakai di scene game, bukan kapasitas renderer.

Sisa 2 kelas bukan kegagalan renderer dan bukan gap font: `ChallengeModeScene` adalah sprite
tanpa satu pun child (0×0), dan `HiredFriendPanel` adalah `TextField` dengan string kosong yang
diisi runtime. Keduanya tidak punya apa pun untuk digambar di SWF aslinya.

## Kenapa angkanya bisa naik tanpa mesin baru

Renderer Rust→wasm sudah punya `rc_build` yang mampu membangun objek dari kelas mana pun yang
terdaftar di library. Yang kurang bukan kemampuan render, tapi:

1. hanya beberapa library yang dimuat saat boot (`www/app.js`),
2. tidak ada daftar kelas yang bisa dienumerasi dari luar,
3. tidak ada jalur render per kelas untuk diukur.

Perbaikan yang dilakukan:

- `www/app.js` — boot multi-library (`?libs=` / `?packs=`), expose `__rcClassList()`,
  `__rcSetScene()`, `__rcSceneLine()`, `__rcTris()`, `__rcBox()`, `__rcAtlas()`, plus guard
  `paintHud` saat halaman tanpa `RC_SCENE`.
- `tools/gen-asset-catalog.py` — memindai tree aset asli, menulis `www/assets/catalog.json`
  (bbox, frame pilihan, kind, tag, flag `textOnly`, dan daftar `texts` per kelas teks).
- `www/catalog.html` + `www/catalog.js` — galeri yang benar-benar meng-instansiasi setiap kelas
  di wasm, thumbnail lewat `__rcAtlas`, klik tile untuk preview interaktif.
- `www/textlayer.js` — jalur render untuk `TextField` dinamis (lihat bagian Text layer).
- `tools/asset-coverage.cjs` — server statis + Playwright, mengukur dan menulis
  `docs/asset-coverage.json` + screenshot, exit non-zero bila di bawah `--min`.

## Definisi angka

| Istilah | Arti |
|---|---|
| katalog | kelas yang ada di `www/assets/catalog.json` |
| terdaftar | nama kelas berhasil di-resolve ke id wasm setelah semua library dimuat |
| bergeometri | tessellasi wasm menghasilkan `tri > 0` pada frame yang dirender |
| **tampil** | thumbnail hasil `__rcAtlas` punya piksel non-transparan (**bukti piksel**, bukan asumsi) |
| textOnly | seluruh pohon kelas hanya `sprite`+`text`, tanpa `shape`/`bitmap` → TextField dinamis |
| berkonten | punya geometri **atau** punya string teks — sisanya kerangka kosong SWF |

Tiga metrik dilaporkan terpisah karena maknanya beda:

- **cakupan bergeometri** = `geometryVisible / geometryTotal` — kapasitas renderer wasm
  sebenarnya, sekarang **100%**.
- **cakupan berkonten** = `contentVisible / contentTotal` — semua kelas yang punya isi (geometri
  atau teks), sekarang **100%**. Ini plafon jujur yang bisa dicapai tanpa mengarang isi.
- **cakupan semua kelas** = `visible / total` — memasukkan 2 kerangka kosong SWF, jadi plafonnya
  99,92%.

Gate `tools/asset-coverage.cjs` menuntut **bergeometri dan berkonten** dua-duanya ≥ `--min`,
sehingga kelas teks tidak bisa "lolos" hanya karena tidak dihitung.

Catatan penting: `rc_class_list` mengembalikan nama **tanpa** namespace library. Namespace
(`lib:Nama`) hanya dipakai untuk id karakter. Resolusi harus mencoba nama polos lebih dulu —
kesalahan ini sempat membuat `resolved = 0`.

## Text layer: kelas `TextField` digambar dengan font asli

Kelas seperti `MoneyEarned` tidak menyimpan glif sama sekali — yang tersimpan hanya string,
font, ukuran, warna, dan align. Di SWF asli glif itu digambar font engine saat runtime, jadi
wasm (yang hanya mengisi triangle) selalu `tri = 0` untuk kelas ini. Solusinya bukan opcode baru
di wasm, tapi lapisan canvas:

- `tools/gen-asset-catalog.py` — `collect_texts()` menelusuri display list kumulatif sampai
  frame terpilih, mengalikan matriks tiap `place`, lalu menulis
  `texts: [{s, x, y, w, h, face, size, color, bold, align}]` relatif pojok kiri-atas bbox kelas.
- `www/textlayer.js` — `window.RCTextLayer = {draw, faceOf, hasContent, countPixels}`;
  `draw(ctx, texts, ox, oy, s)` memetakan face SWF ke font terpasang (`Fontdinerdotcom Huggable`
  → `Huggable`, `Myriad Pro` → `Myriad Pro`, `Arial` → Arial), font size = `size × s`,
  baseline `y + size×1.05`, align left/center/right, bold → `600`.
- `www/catalog.html` — `@font-face` untuk `Huggable` dan `Myriad Pro` menunjuk TTF hasil
  ekstraksi asli (`assets/game_asset/media/19_Fontdinerdotcom Huggable.ttf`,
  `543_Myriad Pro.ttf`).
- `www/catalog.js` — gambar text layer ke atas tile, lalu **hitung pikselnya** sebagai bukti
  tampil; tunggu `document.fonts.load()` + `document.fonts.ready` supaya pengukuran tidak
  memakai font fallback.

Hasil: **18 dari 20 kelas teks tampil** dengan string aslinya. Contoh: `MoneyEarned` → `$5`
(Huggable 18px, `#ffd600`, bold, center), `GlowingText` → `New!`, `NameContainer` → `Sebastian`
(Arial 10px). Dua sisanya kosong di SWF asli:

| Kelas | Isi asli | Status |
|---|---|---|
| `ChallengeModeScene` | sprite tanpa child, bbox 0×0 | kerangka kosong |
| `HiredFriendPanel` | `TextField` string `''`, bbox 96×20,8 | diisi runtime, tidak ada teks tersimpan |

## Hasil

```
total 2476 · resolved 2476 · built 2456 · visible 2474 · empty 2
cakupan semua kelas   : 2474/2476 = 99.92%
cakupan bergeometri   : 2456/2456 = 100%
cakupan berkonten     : 2474/2474 = 100%
TextField (text layer): 18/20 kelas teks tampil
kerangka kosong SWF   : 2 dari 2476
```

| Library | tampil / total |
|---|---|
| avatar_asset | 326 / 326 |
| game_asset | 796 / 798 |
| indoor_asset | 893 / 893 |
| ingredient_asset | 92 / 92 |
| outdoor_asset | 350 / 350 |
| perk_asset | 17 / 17 |

`missing: []` — tidak ada kelas yang gagal resolve. Halaman game tetap sehat:
`sceneNames 15, resolved 15`.

## 20 kelas TextField (`textOnly`)

Semua di `game_asset`, terbukti `sprite`+`text` saja di seluruh pohon (tidak ada shape/bitmap):
`AvatarCustomizationBanner`, `ButtonMenuBase`, `ButtonNavigation`, `ChallengeModeScene`,
`CoinsAdded`, `CoinsAddedAsset`, `CoinsSubtract`, `CoinsSubtractAsset`, `GlowingText`,
`GlowingTextAnimated`, `GourmetPointAdded`, `GourmetPointAsset`, `GourmetPointsAdded`,
`HiredFriendPanel`, `MoneyEarned`, `MoneyFunctional`, `MoneyLost`, `MoneyLostAnim`,
`MoneyVisits`, `NameContainer`.

Delapan belas di antaranya menyimpan string konkret dan kini dirender text layer. Hanya
`ChallengeModeScene` dan `HiredFriendPanel` yang tidak punya isi (lihat tabel di atas); di galeri
keduanya memakai placeholder `TEXT` garis putus-putus supaya statusnya jujur, bukan tile kosong.

## Delapan bug yang ditemukan & diperbaiki

| # | Bug | Efek | Perbaikan |
|---|---|---|---|
| 1 | urutan `bounds` di `library.json` dianggap `[xmin,xmax,ymin,ymax]` | bbox kosong 238 kelas | baca sebagai `[xmin,ymin,xmax,ymax]` di `gen-asset-catalog.py` |
| 2 | penempatan tile mengurangkan `e.x/e.y` | objek terlempar keluar tile | grammar scene = translasi+skala koordinat lokal |
| 3 | `noGeometry` dipotong `.slice(0,50)` | daftar masalah tak lengkap | daftar penuh |
| 4 | generator cuma baca 3 field grammar | frame animasi tak pernah dipakai | pakai field ke-6 `frame`, pilih frame pertama yang berisi |
| 5 | bbox katalog Python ≠ bbox wasm (offset lokal) | 8 kelas bertris tapi 0 piksel (`DishCountdown`, `GameOverlay`, `RoomEditorUi`, …) | ukur bbox via `__rcBox` per kelas pada frame terpilih, pakai `bx0/by0/bw/bh` |
| 6 | frame ber-area terbesar ternyata hanya teks (`tris=0`) | 9 kelas game hilang | pilih frame pertama berisi + fallback pindai frame di galeri |
| 7 | `bx/by/s` dideklarasikan di loop pertama, dipakai di loop kedua | `ReferenceError: bx is not defined` → galeri blank | simpan `e.pos = {bx, by, s, tx, ty}` per entri |
| 8 | text layer digambar pakai koordinat atlas global di canvas tile 128 px | 17 dari 18 kelas teks tetap 0 piksel | kurangi origin tile: `draw(..., bx - tx, by - ty, s)` |

Pelajaran utama: **sumber kebenaran bbox adalah wasm (`__rcBox`)**, bukan tebakan urutan tag SWF
maupun bbox hasil Python. `cls;0;0;1;1` adalah translasi+skala biasa atas koordinat lokal —
tidak menormalkan bbox — jadi kelas dengan offset lokal (mis. `DishCountdown` di x -78,3)
wajib dikompensasi. Untuk text layer, koordinat atlas juga global sementara canvas tile lokal,
jadi offset tile wajib dikurangkan.

## Reproduksi

```bash
# bangkitkan ulang katalog dari tree aset asli (termasuk daftar texts)
python3 tools/gen-asset-catalog.py --root /Users/promac/Projects/rc-recon/remake/assets

# ukur cakupan (gate: bergeometri DAN berkonten harus ≥ --min; 100 = harus penuh)
node tools/asset-coverage.cjs --min 100

# bukti visual pada library tertentu (filter dropdown + screenshot)
node tools/asset-coverage.cjs --min 100 --shot-lib game_asset
```

Artefak: `docs/asset-coverage.json`, `shots/catalog.png`,
`shots/catalog-<lib>.png`. Grid katalog dipaginasi 240 tile, jadi screenshot awal selalu berisi
`avatar_asset`; pakai `--shot-lib` untuk memotret library lain. `window.__catEntries` dan
`window.__catSelect` diekspos untuk probe Playwright.

## Sisa pekerjaan

- Text layer baru dipakai di galeri; HUD game masih memakai teks `hud.js` sendiri, jadi
  penyatuan ke `RCTextLayer` adalah pekerjaan terpisah.
- Cakupan **dipakai di gameplay** masih terpisah dari cakupan **bisa dirender**. Galeri
  membuktikan kapasitas renderer; menaikkan pemakaian nyata butuh konten scene (furniture,
  dekor, avatar) memakai kelas-kelas tersebut.
