# tools/swf-rebuild — bangun ulang `.swf` dari artefak capture

Server Restaurant City membongkar SWF jadi tiga artefak:

| Artefak | Isi |
|---|---|
| `www/assets/<lib>/library.json` | daftar `characters` (id → type/bounds/…), `symbols`, `frames` |
| `www/assets/<lib>.pack.json` | geometri per shape: `{w,h,g,p,d}` — `p` = daftar `[path, fill, alpha]`, `d` = spesifikasi gradient |
| `original/bundle-capture/…` | media: JPG/PNG bitmap, TTF font, MP3 |

Tool di folder ini menyusun ulang artefak tersebut menjadi file SWF biner yang bisa
dibaca parser SWF standar (diverifikasi dengan `tools/swf-dissect/swfdump` → SWFREtools).

## Pemakaian

```bash
# satu library
python3 tools/swf-rebuild/build-swf.py --lib game_asset --check

# semua library sekaligus (perk, ingredient, avatar, outdoor, indoor, game)
python3 tools/swf-rebuild/build-swf.py --all --check

# buktikan geometri hasil build == pack (parser independen, bukan swf_writer)
python3 tools/swf-rebuild/verify-geometry.py --all
```

Output: `build/swf/<lib>.swf` (tag FWS, tidak dikompresi).

## Cakupan tag

| Tag | Sumber | Status |
|---|---|---|
| `DefineShape3` (32) | `*.pack.json` `p`/`d` | penuh: solid fill + linear/radial gradient |
| `DefineSprite` (39) + `PlaceObject2`/`RemoveObject2` | `library.json` `symbols`/`frames` | penuh, diurutkan topologis (anak dulu) |
| `DefineBitsJPEG2` (21) / `DefineBitsLossless2` (36) | media JPG/PNG | penuh (RGBA lossless) |
| `DefineFont3` (75) | `.ttf` asli (`_swflib_*_swf_fonts_<id>_*.ttf`) | penuh, 8 font / 286 glyph di game, subset per codepoint yang dipakai teks |
| `DefineText2` (33) | `library.json` `texts` | penuh (371 teks di game) |
| `DefineSound` (14) | MP3 | penuh, 18 sound |
| `PlaceObject3` (70) filter/blend | `library.json` | penuh (150 di game, 43 di indoor) |
| `DefineEditText` / `DefineText` statis | `texts/<id>.svg` | **belum** — tidak ada sumber SVG di artefak (game 3, outdoor 1) |

Bitmap fill `@PatternID_*` belum punya data bitmap di pack → jatuh ke solid `#808080`
dan dihitung sebagai `pattern~`.

## Hasil terukur (2026-12-13)

```
perk_asset          12,592 B  shapes=   17 sprites=   17
ingredient_asset    59,811 B  shapes=   89 sprites=  157
avatar_asset       151,876 B  shapes=  326 sprites=  326 bitmap=  4 grad=  5
outdoor_asset      442,378 B  shapes=  388 sprites=  411 font=2/12g text=7 po3=1
indoor_asset     1,660,493 B  shapes= 1645 sprites= 1273 bitmap= 21 po3=43
game_asset         990,986 B  shapes= 1141 sprites= 1115 bitmap= 16 font=8/286g text=371 po3=150
sound_asset        508,541 B  sound=18
```

`swfdump` melaporkan **0** peringatan `No: tag … Wanted … but was …` untuk ketujuh file.

Semua lolos `--check` (jumlah shape/sprite/bitmap hasil re-parse == yang ditulis) dan
`verify-geometry.py` (3.606 shape, edge + fill cocok dengan pack dalam toleransi 1 px).

## Gotcha yang mahal (jangan diulang)

- **MATRIX di dalam FILLSTYLE harus di-align ke byte.** Ini kebalikan dari dugaan awal
  (sempat ditulis "jangan ada padding"): setelah MATRIX gradient, spec mengakhiri di batas
  byte, sedangkan header gradient (`Spread`/`Interp`/`NumGradients`) melanjutkan bit-stream
  yang sama. Tanpa `w.align()` parser membaca header di posisi bergeser → `FillStyleArray`
  membaca jumlah entri sampah (0xFF → ribuan fill) dan tag meledak sampai ~157 KB.
  Inilah bug `avatar_asset` shape 553/557 dan `game_asset` 209/211.
- **`NumGradients` = jumlah record apa adanya, bukan `n-1`.** Menulis `len(stops)-1` membuat
  parser kehilangan satu `GRADIENTRECORD` (5 byte) lalu desync. Dipakai `len(stops) & 0x0F`.
- **`DefineFont3` glyph: fill style hanya ditulis di record pertama.** `Shape3Parser` SWFREtools
  mengosongkan `numFillBits` setelah `StyleChangeRecord` pertama (hanya diisi ulang bila
  `StateNewStyles=1`), jadi bit `FillStyle0/1` tambahan di `MoveTo` subpath berikutnya
  menggeser stream. Fill memang berlaku sampai diubah, jadi subpath lanjutan cukup `MoveTo`.
- **Edge lurus butuh `NumBits >= 2`.** `signed_bits(0) == 1` → `NumBits - 2 == -1` → tertulis
  15 (4 bit) dan parser membaca 17 bit. Selalu `max(2, ...)`.
- **`RemoveObject2` (tag 28) hanya berisi `Depth`** (2 byte). Menambahkan flags/charId
  membuat tag berikutnya bergeser.
- **Bisect per shape menyesatkan**: shape ber-gradient bisa valid sendirian tapi gagal
  saat berpasangan dengan shape ber-gradient lain — cari bug di pustaka penulis, bukan
  di data shape.
