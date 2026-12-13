# Cakupan Aset rc-lite-wasm

Status per 2026-12-13: **2.220 / 2.476 kelas library asli tampil di renderer (89,66%)**.
Sebelum pekerjaan ini, cakupan terukur hanya **168 / 2.490 kelas (6,7%)** — angka itu hanya
menghitung kelas yang kebetulan dipakai di scene game, bukan kapasitas renderer.

## Kenapa angkanya bisa naik tanpa mesin baru

Renderer Rust→wasm sudah punya `rc_build` yang mampu membangun objek dari kelas mana pun yang
terdaftar di library. Yang kurang bukan kemampuan render, tapi:

1. hanya beberapa library yang dimuat saat boot (`www/app.js`),
2. tidak ada daftar kelas yang bisa dienumerasi dari luar,
3. tidak ada jalur render per kelas untuk diukur.

Perbaikan yang dilakukan:

- `www/app.js` — boot multi-library (`?libs=` / `?packs=`), expose `__rcClassList()`,
  `__rcSetScene()`, `__rcSceneLine()`, plus guard `paintHud` saat halaman tanpa `RC_SCENE`.
- `tools/gen-asset-catalog.py` — memindai tree aset asli, menulis `www/assets/catalog.json`
  (bbox, frame, kind, tag per kelas).
- `www/catalog.html` + `www/catalog.js` — galeri yang benar-benar meng-instansiasi setiap kelas
  di wasm, thumbnail lewat `__rcAtlas`, klik tile untuk preview interaktif.
- `tools/asset-coverage.cjs` — server statis + Playwright, mengukur dan menulis
  `docs/asset-coverage.json` + screenshot, exit non-zero bila di bawah `--min`.

## Definisi angka

| Istilah | Arti |
|---|---|
| katalog | kelas yang ada di `www/assets/catalog.json` |
| terdaftar | nama kelas berhasil di-resolve ke id wasm setelah semua library dimuat |
| bergeometri | tessellasi menghasilkan `tri > 0` |
| **tampil** | thumbnail hasil `__rcAtlas` punya piksel non-transparan (**bukti piksel**, bukan asumsi) |
| tanpa geometri | terdaftar tapi tidak menghasilkan piksel (mis. kelas yang memang kosong/placeholder) |

Catatan penting: `rc_class_list` mengembalikan nama **tanpa** namespace library. Namespace
(`lib:Nama`) hanya dipakai untuk id karakter. Resolusi harus mencoba nama polos lebih dulu —
kesalahan ini sempat membuat `resolved = 0`.

## Hasil

```
total 2476 · resolved 2476 · built 2403 · visible 2220 · empty 256
percentVisible 89.66   pass: true   errors: []
```

| Library | tampil / total |
|---|---|
| avatar_asset | 248 / 326 |
| game_asset | 775 / 798 |
| indoor_asset | 803 / 893 |
| ingredient_asset | 72 / 92 |
| outdoor_asset | 309 / 350 |
| perk_asset | 13 / 17 |

`missing: []` — tidak ada kelas yang gagal resolve.

256 kelas sisanya adalah `noGeometry`: kelas yang terdaftar di library tapi tidak punya
geometri untuk digambar (contoh: `avatar_asset:Eyes1`, `avatar_asset:Hair04`,
`avatar_asset:Extra07`). Ini bukan kegagalan renderer.

Halaman game tetap sehat setelah perubahan: `sceneNames 15, resolved 15`.

## Reproduksi

```bash
# bangkitkan ulang katalog dari tree aset asli
python3 tools/gen-asset-catalog.py --root /Users/promac/Projects/rc-recon/remake/assets

# ukur cakupan (gagal bila < 50%)
node tools/asset-coverage.cjs --min 50

# bukti visual pada library tertentu (filter dropdown + screenshot)
node tools/asset-coverage.cjs --min 50 --shot-lib game_asset
```

Artefak: `docs/asset-coverage.json`, `shots/catalog.png`, `shots/catalog-indoor_asset.png`.
Grid katalog dipaginasi 240 tile, jadi screenshot awal selalu berisi `avatar_asset`; pakai
`--shot-lib` untuk memotret library yang punya geometri.

## Sisa pekerjaan

- 256 kelas `noGeometry` perlu dipetakan satu per satu: apakah memang kosong di SWF asli atau
  ada jalur render khusus (mask/attachment) yang belum diimplementasi.
- Cakupan **dipakai di gameplay** masih terpisah dari cakupan **bisa dirender**. Galeri
  membuktikan kapasitas renderer; menaikkan pemakaian nyata butuh konten scene (furniture,
  dekor, avatar) memakai kelas-kelas tersebut.
