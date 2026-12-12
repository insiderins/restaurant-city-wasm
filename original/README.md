# Original bundle & assets — Restaurant City (Playfish / FBGamesWeb)

Folder ini menyimpan **artefak asli** hasil capture runtime dari klien web Restaurant City
(`restaurantcity.fbgamesweb.com`), dipakai sebagai sumber data oleh remake WASM di repo ini.

Bukan hasil tulis ulang. Semua file di sini adalah byte yang benar-benar dikirim server ke
klien saat sesi capture berjalan.

## Struktur

| Path | Isi |
|---|---|
| `bundle-capture/` | Snapshot penuh aset yang dimuat klien, dinamai sesuai URL aslinya. Termasuk `bundle.js` (5,1 MB, ter-obfuscate), `_swflib_*.swf` (avatar, indoor, outdoor, game, ingredient, sound, preloader) dan turunannya (`.shapes.pack.json.bin`, `.json.bin` library 350 kelas outdoor / 801 kelas game, font, gambar, sound). |
| `imported-assets/` | Hasil ekstraksi dari SWF library: font asli (`Huggable`, `Myriad Pro`, `Arial`, `Font Expanded`), gambar JPEG/PNG (termasuk avatar `images_571/574/577/580`), XML (`newsletter.xml`), png preloader. |
| `worker/` | Cloudflare Worker kecil yang dipakai untuk mengambil aset yang tidak terjangkau langsung (proxy fetch). |
| `tools/` | Skrip capture & analisis: `capture-session.cjs` (rekam sesi), `browser-login.cjs`, `rpc-dump.cjs` (dump RPC), `snippet.js` (hook in-page), `wire-size.cjs`, `fetch-missing-assets.cjs`, `shape-proof.cjs`. |
| `docs/` | Bukti visual shape extraction (`shape-proof.png`). |
| `FINDINGS.md` | Catatan temuan arsitektur klien asli. |
| `AUDIT-ASSETS.md` | Audit kelengkapan aset: mana yang sudah ter-ekstrak vs masih hilang. |

## Catatan teknis

- Klien asli adalah port JavaScript dari Restaurant City AS3 Playfish: 801 kelas
  `com.playfish.games.cooking.*` + Away3D/Stage3D, di-bundle jadi `bundle.js` 5,1 MB ter-obfuscate.
- Library shape/bitmap dikirim sebagai `.bin` dengan header biner lalu diparse di sidecar
  `src/lib.rs` (lihat `docs/` di root repo untuk formatnya).
- `capture/` di repo sumber (`rc-recon`) berisi 165 file; `imported-assets/` 79 file.
- Tidak ada kredensial yang ikut disimpan, sudah diverifikasi: pencarian pola
  `access_token|refresh_token|client_secret|api_key|password` + nilai literal ≥20 karakter
  menghasilkan 0 (nol) temuan; yang ada hanya nama properti di kode `bundle.js` minified.
  `__fb_estado.json` berisi peta rute portal game, bukan sesi. Tidak ada header `Cookie:`
  yang tersimpan di file mana pun.
