# Cakupan Aset rc-lite-wasm

Status per 2026-12-13: **2.456 / 2.476 kelas library asli tampil di renderer (99,19%)** —
dan **2.456 / 2.456 = 100% untuk seluruh kelas yang punya geometri**.
Sebelum pekerjaan ini, cakupan terukur hanya **168 / 2.490 kelas (6,7%)** — angka itu hanya
menghitung kelas yang kebetulan dipakai di scene game, bukan kapasitas renderer.

Sisa 20 kelas (0,81%) bukan kegagalan renderer: semuanya `TextField` dinamis SWF yang di
pohonnya tidak ada satu pun `shape`/`bitmap`, jadi tidak ada geometri glif untuk digambar.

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
  (bbox, frame pilihan, kind, tag, flag `textOnly` per kelas).
- `www/catalog.html` + `www/catalog.js` — galeri yang benar-benar meng-instansiasi setiap kelas
  di wasm, thumbnail lewat `__rcAtlas`, klik tile untuk preview interaktif.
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

Dua metrik dilaporkan terpisah karena maknanya beda:

- **cakupan bergeometri** = `geometryVisible / geometryTotal` — inilah kapasitas renderer
  sebenarnya, dan sekarang **100%**.
- **cakupan semua kelas** = `visible / total` — memasukkan kelas teks yang secara struktural
  tidak punya geometri, jadi plafonnya 99,19%.

Catatan penting: `rc_class_list` mengembalikan nama **tanpa** namespace library. Namespace
(`lib:Nama`) hanya dipakai untuk id karakter. Resolusi harus mencoba nama polos lebih dulu —
kesalahan ini sempat membuat `resolved = 0`.

## Hasil

```
total 2476 · resolved 2476 · built 2456 · visible 2456 · empty 20
cakupan semua kelas   : 2456/2476 = 99.19%
cakupan bergeometri   : 2456/2456 = 100%
kelas TextField (teks): 20
```

| Library | tampil / total |
|---|---|
| avatar_asset | 326 / 326 |
| game_asset | 778 / 798 |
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

Ini teks dinamis (angka koin, poin gourmet, nama pemain) yang di SWF asli dirender font engine
sebagai glif runtime — bukan geometri tersimpan. Untuk menampilkannya perlu font + string
runtime, bukan pekerjaan cakupan aset. Di galeri kelas ini diberi placeholder `TEXT` garis
putus-putus supaya statusnya jujur, bukan tile kosong.

## Enam bug yang ditemukan & diperbaiki

| # | Bug | Efek | Perbaikan |
|---|---|---|---|
| 1 | urutan `bounds` di `library.json` dianggap `[xmin,xmax,ymin,ymax]` | bbox kosong 238 kelas | baca sebagai `[xmin,ymin,xmax,ymax]` di `gen-asset-catalog.py` |
| 2 | penempatan tile mengurangkan `e.x/e.y` | objek terlempar keluar tile | grammar scene = translasi+skala koordinat lokal |
| 3 | `noGeometry` dipotong `.slice(0,50)` | daftar masalah tak lengkap | daftar penuh |
| 4 | generator cuma baca 3 field grammar | frame animasi tak pernah dipakai | pakai field ke-6 `frame`, pilih frame pertama yang berisi |
| 5 | bbox katalog Python ≠ bbox wasm (offset lokal) | 8 kelas bertris tapi 0 piksel (`DishCountdown`, `GameOverlay`, `RoomEditorUi`, …) | ukur bbox via `__rcBox` per kelas pada frame terpilih, pakai `bx0/by0/bw/bh` |
| 6 | frame ber-area terbesar ternyata hanya teks (`tris=0`) | 9 kelas game hilang | pilih frame pertama berisi + fallback pindai frame di galeri |

Pelajaran utama: **sumber kebenaran bbox adalah wasm (`__rcBox`)**, bukan tebakan urutan tag SWF
maupun bbox hasil Python. `cls;0;0;1;1` adalah translasi+skala biasa atas koordinat lokal —
tidak menormalkan bbox — jadi kelas dengan offset lokal (mis. `DishCountdown` di x -78,3)
wajib dikompensasi.

## Reproduksi

```bash
# bangkitkan ulang katalog dari tree aset asli
python3 tools/gen-asset-catalog.py --root /Users/promac/Projects/rc-recon/remake/assets

# ukur cakupan (gate memakai cakupan BERGEOMETRI; 100 = harus penuh)
node tools/asset-coverage.cjs --min 100

# bukti visual pada library tertentu (filter dropdown + screenshot)
node tools/asset-coverage.cjs --min 100 --shot-lib indoor_asset
```

Artefak: `docs/asset-coverage.json`, `shots/catalog.png`,
`shots/catalog-<lib>.png`. Grid katalog dipaginasi 240 tile, jadi screenshot awal selalu berisi
`avatar_asset`; pakai `--shot-lib` untuk memotret library lain.

## Sisa pekerjaan

- 20 kelas `textOnly` butuh font engine + string runtime bila memang mau ditampilkan; bukan
  celah geometri.
- Cakupan **dipakai di gameplay** masih terpisah dari cakupan **bisa dirender**. Galeri
  membuktikan kapasitas renderer; menaikkan pemakaian nyata butuh konten scene (furniture,
  dekor, avatar) memakai kelas-kelas tersebut.
