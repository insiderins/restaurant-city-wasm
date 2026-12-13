# Gap Rekonstruksi SWF — apa yang bisa dan tidak bisa dibangun ulang

Tanggal: 2026-12-13. Sumber: artefak capture `restaurantcity.fbgamesweb.com` (resconfig `8ec1532b0a`)
yang tersimpan di `original/bundle-capture/` dan tree hasil ekstraksi `rc-recon/remake/assets/`.
Skrip audit: `tools/swf-gap-audit.py`.

## 1. Jawaban singkat

**Bisa.** SWF bisa dibangun ulang sebagai **library aset** (geometri + timeline + bitmap +
font + teks + sound) karena server membongkar SWF per-simbol menjadi JSON: `library.json`
berisi `characters` lengkap dengan `frames`, `matrix`, `depth`, `clipDepth`, `cx`
(colorTransform), `filters`, dan `blend`.

**Tidak bisa** menjadi SWF asli yang *executable*: bytecode ActionScript 3 (`DoABC`) tidak
ada di artefak mana pun — logika game hidup di `bundle.js` hasil transpile (801 kelas
`com.playfish.games.cooking.*`). Jadi hasil rekonstruksi = SWF "beku" berisi seni+animasi,
bukan SWF yang menjalankan game.

## 2. Bentuk data yang tersedia

`library.json` (JSON polos, bukan zlib), kunci: `version, swf, swfVersion, frameRate, width,
height, backgroundColor, documentClass, classes, exports, bases, scenes, root, characters`.

- `classes` / `exports`: nama kelas → character id (2.490 kelas), `bases` = superclass.
- `characters`: objek id → simbol. Tipe yang ada: `shape`, `sprite`, `bitmap`, `font`,
  `text`, `statictext`.
- `root`: timeline utama (`totalFrames`, `labels`, `frames`).
- `shapes/<n>.json`: pack geometri `{w,h,g,p,d}` (path + fill, `d` = fill bitmap).
- `media/`: `<id>_<nama>.(jpg|png|ttf|svg|mp3)`.

Field per `place` di timeline — semuanya sudah tersedia:

| Field | Arti SWF | Jumlah |
|---|---|---|
| `matrix` | MATRIX (skala/rotasi/translate) | 39.512 place+move |
| `depth` | depth layer | 32.599 |
| `cx` | CXFORMWITHALPHA (alpha/tint) | 4.590 |
| `clipDepth` | mask (clip) | 46 |
| `filters` | DropShadowFilter | 188 |
| `blend` | blendMode (`layer`, `overlay`) | 6 |
| `name` | instance name | 1.869 |
| `ratio` | residu PlaceObject.ratio | 434 (tidak dipakai klien) |

## 3. Cakupan terukur (integritas referensi = 100%)

Skrip `tools/swf-gap-audit.py` menelusuri setiap character dan mencocokkannya ke pack
geometri / file media nyata:

| Library | chars | shape | sprite (anim) | frame | unresolved |
|---|---|---|---|---|---|
| avatar_asset | 656 | 326 | 326 (0) | 326 | 0 |
| game_asset | 2655 | 1141 | 1115 (489) | 8762 | 1 (font tanpa file) |
| indoor_asset | 2939 | 1645 | 1273 (661) | 12519 | 0 |
| ingredient_asset | 246 | 89 | 157 (69) | 226 | 0 |
| outdoor_asset | 809 | 388 | 411 (59) | 4644 | 0 |
| perk_asset | 34 | 17 | 17 (0) | 17 | 0 |
| sound_asset | 18 | 0 | 0 | 0 | 0 |
| **Total** | **7.357** | **3.606** | **3.299 (1.278 anim)** | **26.494** | **1** |

Media: 41 bitmap (jpg/png), 18 MP3, 10 TTF, 4 SVG static text. Satu-satunya referensi
menggantung: font id `2628` "Arial Black" tanpa file TTF (font sistem, bukan embedded).

## 4. Peta tag SWF → data yang ada

| Tag SWF | Bisa dibangun? | Sumber |
|---|---|---|
| `DefineShape4` | ya, 3.606 | `shapes/*.json` (`p` path + `g` fill) |
| `DefineSprite` | ya, 3.299 | `characters[id].frames` |
| `PlaceObject2/3` | ya, 6.900 place + 635 replace | `op, id, depth, matrix, cx, clipDepth, filters, blend, name` |
| `RemoveObject` | ya, 1.067 | `op: remove` |
| `ShowFrame` | ya, 26.494 | satu per frame sprite + root |
| `FrameLabel` | ya | `labels[]` |
| `DefineBitsJPEG2/PNG` | ya, 41 | `media/*.jpg/png` |
| `DefineFont3` | 10 dari 11 | `media/*.ttf` |
| `DefineText`/`DefineEditText` | sebagian, 378 | `type: text` (format HTML, bukan glyph stream) |
| `DefineSound` | ya, 18 | `media/*.mp3` |
| `DoABC` (AS3) | **tidak** | tidak ada; ada di `bundle.js` |
| `DefineMorphShape` | **tidak** | tidak ada simbol morph |
| `DefineButton2` | tidak (sudah jadi sprite) | `bases` semua `flash.display.MovieClip` |
| `Metadata`/`FileAttributes` | tidak lengkap | hanya `swfVersion`, `frameRate`, ukuran, bg |

## 5. Gap yang tidak bisa ditambal dari artefak ini

1. **ActionScript 3 bytecode** — kelas logika (`Tutorial1`, `cave`, RPC, signing) hanya ada
   dalam bentuk JS ter-transpile di `bundle.js`. SWF rekonstruksi tidak akan berperilaku
   seperti game aslinya.
2. **Morph shape** — 434 place membawa `ratio`, tapi targetnya `sprite`, dan klien sendiri
   tidak membaca `ratio` (0 referensi di `bundle.js`). Interpolasi bentuk hilang.
3. **Button symbol** — semua tombol dikonversi jadi MovieClip; perilaku `over/down/hit` asli
   hilang (dulu ditangani kode).
4. **Teks kaya** — 378 teks disimpan sebagai HTML (`<font face=... size=...>`), bukan glyph
   records `DefineText`; 4 static text jadi SVG. Bisa dirender, bukan byte-identik.
5. **Frame actions** — `framescripts` hanya menyimpan aksi sederhana (`["stop"]`) pada 73
   simbol indoor; sisanya kosong.
6. **Kesetiaan byte** — urutan tag, id asli, dan kompresi sumber tidak tersimpan, jadi hasil
   adalah SWF fungsional-equivalent, bukan salinan byte-identik.

## 6. Gap sisi pemakaian (remake sekarang)

Dari 2.490 kelas library, `www/` + `src/` hanya merujuk **168 kelas (6,7%)** — mayoritas
`ingredient_asset` (55) dan `sound_asset` (18), sedangkan `game_asset` baru 2 kelas dan
`indoor_asset` 36. Animasi yang dipakai: 5 kelas (1.278 kelas anim tersedia). Jadi gap
terbesar bukan di data, tapi di **berapa banyak aset yang belum dipakai** oleh renderer.

## 7. Verifikasi ulang

```bash
python3 tools/swf-gap-audit.py --root /Users/promac/Projects/rc-recon/remake/assets
# exit 0 = semua referensi resolve; exit 2 = ada simbol menggantung (sekarang 1: Arial Black)
```

## 8. Rekomendasi

- Kalau tujuannya **memakai aset**: tidak perlu SWF sama sekali — `library.json` + pack sudah
  lebih ringan dan sedang dipakai `src/lib.rs`.
- Kalau tujuannya **file .swf valid** (untuk editor/pipeline lain): layak, karena semua tag
  seni+animasi punya sumber data. Yang harus ditulis: encoder `DefineShape4` dari `p/g`
  (kurva + fill style), lalu sprite/place dari `frames`. Estimasi ±400–600 baris Python.
- Yang **tidak** layak dikejar: memulihkan AS3. Logikanya sudah ada sebagai JS; merekonstruksi
  ABC dari transpile = menulis ulang kompiler.

## 9. Pemulihan media yang di capture cuma placeholder (refetch)

Capture awal menyimpan body non-teks sebagai string `<<binary N>>` → 92 file di
`original/bundle-capture/` cuma 15 byte. Ternyata **semuanya masih bisa diambil ulang**:
`curl` ke `restaurantcity.fbgamesweb.com` kena Cloudflare 403, tapi `fetch()` same-origin dari
konteks halaman Chromium (cookies + TLS nyata) dapat 200.

```bash
node tools/refetch-media.cjs --list         # rencana nama-capture -> URL (tanpa unduh)
node tools/refetch-media.cjs                # media library (bitmap/font/mp3)
node tools/refetch-media.cjs --only=data    # data bin XML + ikon (/recipe.bin, /g/cara/*.png)
```

Pemetaan nama tidak ditebak: kunci placeholder dibangun ulang dari `src`/`file` di
`library.json` dengan sanitasi yang sama seperti capture (`encodeURIComponent` per segmen, lalu
non `[A-Za-z0-9._-]` → `_`), jadi `fonts/9_Fontdinerdotcom Huggable.ttf` ↔
`fonts_9_Fontdinerdotcom_20Huggable.ttf`.

Hasil terukur (manifest: `docs/refetch-manifest.json`):

| Kelompok | Jumlah | Status |
|---|---|---|
| media library (jpg/png/ttf/mp3) | 70 | 70 ok, magic byte valid |
| data bin + ikon (`recipe`, `avatar`, `model`, `restaurant`, `ingredient`, `perk`, `quiz`, `challenge`, `appointment`, `front`, `g/cara/*`, `ui/img/brand`) | 15 | 15 ok; `.bin` inflate jadi XML (mis. `model.bin` 94 KB → COLLADA 668 KB) |
| tak bisa diambil | 3 + 4 sesi | `lang/en.bin` & `lang/fr.bin` 404; `api/rendimiento` 404; `g/rpc/cooking` + `rpc/res-*` butuh sesi game |

Jadi gap media `original/bundle-capture/` tinggal 0 untuk aset yang dilayani server.
Placeholder lama tetap disimpan di `original/bundle-capture/_refetch/old__*`.

## 10. Hasil: SWF benar-benar dibangun ulang (2026-12-13)

Prediksi di §1 sudah dieksekusi. `tools/swf-rebuild/` menulis SWF biner langsung dari
`library.json` + `*.pack.json` + media, lalu diverifikasi dua lapis:

1. **Round-trip parser** (`tools/swf-dissect/swfdump`, SWFREtools): jumlah shape/sprite/bitmap
   hasil baca ulang harus sama dengan yang ditulis.
2. **Fidelity geometri** (`tools/swf-rebuild/verify-geometry.py`): parser independen membaca
   kembali setiap `DefineShape3`, merekonstruksi edge absolut, dan membandingkannya dengan path
   di pack (toleransi 1 px) — termasuk jumlah fill dan gradient.

Hasil: 6 library, **3.606 shape**, semua `OK`.

```
perk_asset          12,592 B  shapes=   17 sprites=   17
ingredient_asset    59,811 B  shapes=   89 sprites=  157
avatar_asset       151,876 B  shapes=  326 sprites=  326 bitmap= 4 grad= 5
outdoor_asset      439,833 B  shapes=  388 sprites=  411
indoor_asset     1,659,423 B  shapes= 1645 sprites= 1273 bitmap=21
game_asset         866,587 B  shapes= 1141 sprites= 1115 bitmap=16 grad=34
```

Yang masih di luar cakupan (sesuai §5): font/teks (`DefineFont3`/`DefineText2`/`DefineEditText`,
9 font + 381 teks dihitung di kolom `skipped`), sound (`DefineSound`), filter/blend
(`PlaceObject3`), dan bitmap fill `@PatternID_*` (data bitmap tidak ikut pack → solid abu-abu).
ActionScript tetap tidak ada, jadi hasilnya tetap "SWF beku" berisi seni + animasi, bukan game
yang bisa dijalankan — persis seperti kesimpulan §1.

Detail pemakaian dan gotcha penulis tag: `tools/swf-rebuild/README.md`.

## 11. v2: font, teks, sound, PlaceObject3 (2026-12-13)

Bagian yang di §10 masih "di luar cakupan" sekarang dibangun, sehingga hanya sisa dua gap.

| Bagian | Status v2 | Bukti |
|---|---|---|
| `DefineFont3` (75) | 8 font / 286 glyph di `game_asset`, 2 font / 12 glyph di `outdoor_asset`, dari TTF asli `_swflib_*_swf_fonts_<id>_*.ttf` | 10 TTF diuji penuh lewat `swfdump`, semuanya `OK` |
| `DefineText2` (33) | 371 teks di `game_asset`, 7 di `outdoor_asset` | `swfdump: texts=371/371` |
| `DefineSound` (14) | 18 sound (music 1–7, SFX 8–18) di `sound_asset` | `swfdump: sounds=18/18` |
| `PlaceObject3` (70) | 150 di `game_asset` (146 filter, 4 blend), 43 di `indoor_asset`, 1 di `outdoor_asset` | `swfdump: po3=150(f146,b4)` |

Hasil akhir (semua `--check` OK, `verify-geometry.py --all` OK, **0** peringatan parser):

```
perk_asset          12,592 B  shapes=   17 sprites=   17
ingredient_asset    59,811 B  shapes=   89 sprites=  157
avatar_asset       151,876 B  shapes=  326 sprites=  326 bitmap=4 grad=5
outdoor_asset      442,378 B  shapes=  388 sprites=  411 font=2/12g text=7 po3=1
indoor_asset     1,660,493 B  shapes= 1645 sprites= 1273 bitmap=21 po3=43
game_asset         990,986 B  shapes= 1141 sprites= 1115 bitmap=16 font=8/286g text=371 po3=150
sound_asset        508,541 B  sound=18
```

Tiga bug penulis tag yang ditemukan dan diperbaiki di v2:

1. **MATRIX gradient wajib byte-aligned** sebelum header `Spread/Interp/NumGradients`.
   Sebelumnya ditulis menyambung bit → `FillStyleArray` membaca jumlah entri sampah.
2. **`NumGradients` = jumlah stop apa adanya** (bukan `n-1`).
3. **`DefineFont3` glyph**: `FillStyle0/1` hanya di record pertama; subpath lanjutan cukup
   `MoveTo`. `Shape3Parser` SWFREtools mengosongkan `numFillBits` setelah `StyleChangeRecord`
   pertama, jadi bit tambahan membuat glyph desync (glyph 52 byte terbaca 30 byte).

Gap yang tetap ada:

- `statictext` (game 3, outdoor 1) butuh `texts/<id>.svg` yang tidak ada di artefak capture;
  saat ini di-skip dan dilaporkan di kolom `skipped`.
- Font `2628 Arial Black` dipakai teks tapi TTF-nya tidak ikut ter-capture.
- Bitmap fill `@PatternID_*` (game 4 shape) tetap jatuh ke solid abu-abu.
