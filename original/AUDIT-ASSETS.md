# Audit kelengkapan sumber aset — Restaurant City (web remake)

Tanggal: 2026-12-12 · Target: `https://restaurantcity.fbgamesweb.com/` (versi resconfig `8ec1532b0a`)
Repo hasil: `~/Projects/rc-recon/remake` → dipakai `~/Projects/rc-lite-wasm`.

## 1. Ringkasan

| Pertanyaan | Jawaban |
|---|---|
| Ada sumber yang harus diunduh ulang? | **Ya — tadinya 80 URL**: 73 media (tekstur/font/sound) + 3 payload `quiz/challenge/appointment` + 8 berkas root |
| Sekarang sudah diunduh? | **Ya, 77/80 tersimpan** (`imported-assets/` + `remake/data/gamedata/`) |
| Sisanya? | `news0.png`, `news1.png`, `news2.png` — **404 di semua path** (memang sudah tidak ada di server) |
| Aset hilang setelah rebuild | **0** (`missingMedia: 0`, `missingGameData: []`) |

## 2. Inventaris library (dari `resconfig.xml` resmi)

| Library | Karakter | Shape | Kelas | Media dibutuhkan | Media ada |
|---|---|---|---|---|---|
| `game_asset` | 2.655 | 1.141 | 798 | 27 (16 bitmap + 8 font + 3 lama) | **27** |
| `indoor_asset` | 2.939 | 1.645 | 893 | 21 (bitmap minigame Cave) | **21** |
| `outdoor_asset` | 809 | 388 | 350 | 3 (2 font + 1 lama) | **3** |
| `avatar_asset` | 656 | 326 | 326 | 4 (atlas tekstur jpg) | **4** |
| `ingredient_asset` | 246 | 89 | 92 | 0 | — |
| `perk_asset` | 34 | 17 | 17 | 0 | — |
| `sound_asset` | 18 | 0 | 18 | 18 MP3 | **18** |
| `preloader_asset` | — | — | — | library+shapes+framescripts | **3** (baru) |
| **Total** | | **3.606** | **2.494** | | **73 berkas / 1,28 MB** |

Data game (`*.bin`, zlib → XML): **12/12 lengkap**
`model, avatar, ingredient, recipe, restaurant, front, perk, quiz, challenge, appointment, lang_en, lang_fr`

## 3. Yang tadinya rusak, sekarang benar

`capture-session.cjs` menyimpan body non-teks sebagai string `'<<binary N>>'`, sehingga
**89 file capture adalah placeholder** (bukan byte asli): 25 `game_asset`, 21 `indoor_asset`,
18 `sound_asset`, 4 `avatar_asset`, 2 `outdoor_asset`, 19 root.

Penyebab tambahan: `fetch-gamedata.py` hanya menangani 9 dari 12 payload — `quiz`, `challenge`,
`appointment` **belum pernah** diunduh.

Sudah diperbaiki lewat `tools/fetch-missing-assets.cjs` (byte asli, validasi magic bytes):

| Kelompok | Isi | Status |
|---|---|---|
| `game_asset` | 16 bitmap UI/dish (`213–228.jpg`, `231–238/276/288/296.png`, `1890.jpg`) + 8 font (`Fontdinerdotcom Huggable`, `Arial`, `Myriad Pro`, `#44 Font Expanded`) | 24/24 |
| `indoor_asset` | 21 bitmap minigame **Cave** (`2919–2939`) | 21/21 |
| `avatar_asset` | 4 atlas tekstur avatar `571, 574, 577, 580.jpg` | 4/4 |
| `outdoor_asset` | 2 font (`Fontdinerdotcom Huggable`, `Arial`) | 2/2 |
| `sound_asset` | 18 MP3 (7 musik + 11 SFX) — sebelumnya hanya ada di `www`, kini ter-map per karakter | 18/18 |
| data | `quiz.bin` (20.084 B raw), `challenge.bin` (400 B), `appointment.bin` (508 B) | 3/3 |
| root | `preloader_asset.swf` (library + shapes.pack + framescripts), `preloader.png`, `newsletter.xml` | 5/5 |
| root gagal | `news0-2.png` | **404 di `/`, `/res/`, `/images/`, `/swflib/`, `/ui/img/`** |

## 4. Temuan akses sumber (penting untuk reproduksi)

- `curl` biasa ke aset statis → **403 Cloudflare** ("Attention Required!"), termasuk `*.bin`.
- `/play` tanpa sesi → **303 → `/?n=ingresa`**.
- **Tapi** `fetch()` dari dalam konteks halaman Chromium (same-origin, TLS/JA nyata) → **200**.
  Jadi unduhan tidak butuh sesi login; cukup Chromium asli + fetch dari origin.

## 5. Perubahan kode

| File | Perubahan |
|---|---|
| `tools/fetch-missing-assets.cjs` | **baru** — unduh 80 URL yang hilang, binary-safe, validasi magic, `--list`/`--only` |
| `remake/tools/build-assets.py` | merge `imported-assets/manifest.json`; fallback `gameData` ke `data/gamedata/*.raw` |

Verifikasi:
```
cd ~/Projects/rc-recon && node tools/fetch-missing-assets.cjs        # 77/80 ok
cd remake && python3 tools/build-assets.py                          # missingMedia 0, missingGameData []
```

## 6. Dampak ke remake (`rc-lite-wasm`)

1. **Avatar bisa bertekstur** — 4 atlas jpg kini tersedia; `docs/AVATAR.md` mencatat
   `constructTextureBitmapData()` asli melukis atlas 256×256 dari daftar item. Masih perlu
   komposisi UV di renderer.
2. **UI/dish art** — 16 tekstur `game_asset` (foto dish & panel) siap dipakai; selama ini
   UI digambar vektor/warna datar.
3. **Font asli** — 10 TTF tersedia (Fontdinerdotcom, Arial, Myriad Pro, #44 Expanded);
   sekarang teks jatuh ke font sistem.
4. **Minigame Cave** — 21 bitmap lengkap, tapi fitur minigame belum ada di remake.
5. **Sound** — sudah lengkap sejak `www/assets/sound`; media map kini benar.

Catatan: pack vektor di `www/assets/*.pack.json` memuat geometri shape **dan** definisi
fill bitmap (`d` + fill `"@PatternID_*"`), tetapi gambarnya sendiri tetap berkas terpisah
(`media/`). Lihat bagian 8.

## 8. Fill bitmap (pattern) — tersedia di pack, kini dirender

Koreksi temuan sebelumnya: fill bitmap **tidak hilang**. Tiap shape berpattern menyimpan
objek `d` di shape JSON dan di pack:

```json
{"t":"p","w":256,"h":256,"vb":[0,0,256,256],
 "m":[0.9986,0,0,0.9986,0,0],"iw":256,"ih":256,"src":"../images/580.jpg","bmp":580}
```

- Total fill pattern: **20** — `game_asset` 16, `avatar_asset` 4, sisanya 0 dari 3.606 shape.
- `game_asset`: shape `214→213`, `217→216`, `219→218`, `221→220`, `223→222`, `225→224`,
  `227→226`, `229→228`, `232→231`, `234→233`, `236→235`, `239→238`, `277→276`,
  `289→288`, `297→296`, `1891→1890` (semua `media/*` ada).
- `avatar_asset`: shape `572→571`, `575→574`, `578→577`, `581→580` (atlas 128/128/128/256).
- `bmp` = id karakter bitmap di `library.json`; resolusi berkasnya = `media/<basename(src)>`.

Implementasi renderer (`rc-lite-wasm`): `emit_char` mengirim dua draw per sub-path
berpattern — fan bertanda `PAT_MARK (0x80000000)` untuk stencil even-odd, lalu quad bbox
bertekstur (`PAT_MARK | tex`) dengan UV dari `invers(m_shape × m_pattern) / (w,h)`.
Host WebGL2 (`www/app.js`) merender kedua tahap itu.

**Verifikasi pixel parity:** shape `581` (tile 256, bitmap `580.jpg`) dirender 1:1 lalu
dibandingkan — MAE **0,92/255 (0,36%)** pada orientasi normal di offset (0,0); flip X/Y
memberi galat jauh lebih besar, jadi UV tanpa flip V yang benar. 16/16 shape `game_asset`
berpattern kini bertekstur (0% piksel hitam, std > 0), overfill di luar bbox hanya 1 px
tepi akibat pembulatan. Scene utama tetap 96 item / 26.265 tri / 0 error.

## 7. Sisa pekerjaan (bukan blocker sumber)

- Sambungkan tekstur (atlas avatar + 16 UI) ke renderer WebGL.
- Opsional: minigame Cave, `preloader_asset` untuk layar loading.
- `news0-2.png` tidak bisa diselesaikan dari server (404) — kosmetik newsletter saja.
