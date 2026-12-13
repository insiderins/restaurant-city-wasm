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
| `DefineFont3` / `DefineText2` / `DefineEditText` | TTF + `library.json` | belum (v1 di-skip, dihitung di kolom `skipped`) |
| `DefineSound` (14) | MP3 | belum (v1 di-skip) |
| `PlaceObject3` filter/blend | `library.json` | belum, diabaikan diam-diam |

Bitmap fill `@PatternID_*` belum punya data bitmap di pack → jatuh ke solid `#808080`
dan dihitung sebagai `pattern~`.

## Hasil terukur (2026-12-13)

```
perk_asset          12,592 B  shapes=   17 sprites=   17 bitmap=  0 grad=  0
ingredient_asset    59,811 B  shapes=   89 sprites=  157 bitmap=  0
avatar_asset       151,876 B  shapes=  326 sprites=  326 bitmap=  4 grad=  5
outdoor_asset      439,833 B  shapes=  388 sprites=  411 grad=  1  skipped font=2, text=7
indoor_asset     1,659,423 B  shapes= 1645 sprites= 1273 bitmap= 21 grad=  2
game_asset         866,587 B  shapes= 1141 sprites= 1115 bitmap= 16 grad= 34 skipped font=9, text=371
```

Semua lolos `--check` (jumlah shape/sprite/bitmap hasil re-parse == yang ditulis) dan
`verify-geometry.py` (3.606 shape, edge + fill cocok dengan pack dalam toleransi 1 px).

## Gotcha yang mahal (jangan diulang)

- **Jangan pernah menulis sub-struktur bit-packed lewat `BitWriter` terpisah.** Matriks
  gradient harus menyambung langsung dengan header `NumGradients` di bit-stream yang sama;
  padding byte di tengah membuat pembaca bergeser dan seluruh tag sesudahnya salah.
  Inilah bug yang membuat `avatar_asset` (shape 553/557) dan `game_asset` (209/211) gagal
  dengan pesan `[parser] No: Wanted 1CF1C but was 1D0E7`.
- **Edge lurus butuh `NumBits >= 2`.** `signed_bits(0) == 1` → `NumBits - 2 == -1` → tertulis
  15 (4 bit) dan parser membaca 17 bit. Selalu `max(2, ...)`.
- **`RemoveObject2` (tag 28) hanya berisi `Depth`** (2 byte). Menambahkan flags/charId
  membuat tag berikutnya bergeser.
- **Bisect per shape menyesatkan**: shape ber-gradient bisa valid sendirian tapi gagal
  saat berpasangan dengan shape ber-gradient lain — cari bug di pustaka penulis, bukan
  di data shape.
