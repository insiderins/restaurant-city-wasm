# swf-dissect — parser SWF tag-level untuk rc-lite-wasm

Membaca file `.swf` **biner** langsung ke struktur tag (header, DefineShape,
DefineSprite + child tags, PlaceObject2, DefineEditText, DoAction, …), bukan
lewat artefak hasil dekomposisi server (`library.json.bin`, `shapes.pack.json.bin`).

Ini penting karena artefak server menormalisasi banyak hal (frame list tanpa
matriks PlaceObject lengkap, tanpa clipDepth per frame, tanpa tag bytecode).
Dump tag-level memungkinkan audit balik: apakah sprite/timeline yang saya
rekonstruksi memang sesuai tag aslinya.

## Sumber (upstream, GPL-2.0)

| Komponen | Repo | Dipakai untuk |
|---|---|---|
| SWF parser | `github.com/sporst/SWFREtools` | parsing header + 130-an tag SWF |
| splib | `github.com/sporst/splib` | binary parser (`UINT16`, `Bits`, `BinaryParser`) |
| `SwfDump.java` | repo ini | CLI tipis: header + tag tree + `--json` |

Hanya paket `parser` + `utils` yang dikompilasi. GUI (Flash Dissector,
Minimizer, StatsGenerator) tidak dibangun karena butuh JHexView dan Swing.

## Build

```bash
tools/swf-dissect/build.sh          # clone upstream ke .cache/swfre (sekali), compile, bikin swfdump.jar
```

Butuh JDK. Di mesin ini brew `openjdk@17` sudah ada tapi **tidak** di PATH;
script mendeteksi sendiri dan memvalidasi dengan `javac -version` — `/usr/bin/javac`
di macOS adalah stub yang selalu gagal, jadi tidak boleh dipercaya hanya dari `command -v`.

## Pakai

```bash
tools/swf-dissect/swfdump hore.swf            # tree tag, mudah dibaca
tools/swf-dissect/swfdump --json hore.swf     # stdout = JSON valid (diagnostik parser ke stderr)
```

Contoh output:

```
/tmp/ruffle-named_shapes.swf  version=32  compressed=false  length=883  size=10.0x10.0px  fps=60.00  frames=1
@18     FileAttributes         len=4     FileAttributesTag
@24     EnableDebugger2        len=7     EnableDebugger2Tag
@51     DefineShape3           len=7     DefineShape3Tag
@60     PlaceObject2           len=11    PlaceObject2Tag
@73     DoAction               len=800   DoActionTag
@879    ShowFrame              len=0     ShowFrameTag
@881    End                    len=0     EndTag
```

`DefineSprite` direkursi (child tag ikut tampil), jadi timeline sprite bisa
dibaca per sprite id + frame count.

## Bukti uji (2026-12-13)

Dua SWF nyata dari fixture Ruffle (`tests/tests/swfs/avm1/`):

| File | Ukuran | Format | Hasil |
|---|---|---|---|
| `named_shapes/test.swf` | 883 B | `FWS` v32, 60 fps, 10×10 px | 7 tag: FileAttributes, EnableDebugger2, DefineShape3, PlaceObject2, DoAction(800 B), ShowFrame, End |
| `clone_sprite_types/test.swf` | 1242 B | **`CWS`** (zlib) v8, 24 fps, 550×400 px | 21 tag termasuk DefineButton2, DefineEditText, DefineText2, DefineSprite(4), DefineMorphShape, DefineBitsJPEG4, DefineVideoStream |

- File terkompresi `CWS` otomatis di-decompress parser (`compressed: true` di JSON).
- `--json` divalidasi `json.load()` → 21 tag, 1 sprite, offset/len/class per tag.
- Contoh keluaran disimpan: [`sample-dump.json`](sample-dump.json).

## Batas & temuan soal SWF Restaurant City

SWF asli **tidak bisa diunduh lagi** dari server game. Tiga percobaan:

1. `GET https://restaurantcity.fbgamesweb.com/swflib/preloader_asset.swf` → **403**
   (`Attention Required! | Cloudflare`).
2. Request yang sama + `Referer: /play`, `Origin`, UA Chrome → **404** (0 byte):
   lolos WAF tapi route-nya memang tidak ada.
3. `?v=8ec1532b0a` dan `game.swf` → tetap **404**.

`original/bundle-capture/manifest.json` juga hanya mencatat turunan
(`/swflib/<x>.swf/library.json.bin`, `/shapes.pack.json.bin`, `/images/…`),
bukan file `.swf`-nya: server mendekomposisi SWF per path, bukan menyajikan
biner. Karena itu pipeline tetap memakai artefak dekomposisi server, dan
`swfdump` dipakai begitu ada SWF dari jalur lain (arsip, cache browser,
kiriman user).

## Gotcha

- Parser upstream mencetak diagnostik `No: Wanted 101 but was 109` ke
  **stdout** saat parse. `SwfDump` menangkapnya dan memindahkannya ke stderr
  dengan prefiks `[parser]`, supaya `--json` tetap bisa di-`json.load()`.
- `DefineSprite` bisa punya `frameCount 0` pada SWF uji; jangan menganggap
  sprite = animasi tanpa cek `frames > 1`.
- Kompilasi butuh `-source 8 -target 8` (kode era Java 6); javac 17 masih
  menerima dengan warning.
