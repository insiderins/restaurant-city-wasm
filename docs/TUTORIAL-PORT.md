# Port sistem tutorial Restaurant City → rc-lite-wasm

Sumber: bundle asli `_js_dist_bundle.js` (5,1 MB, obfuscated) dari `/Users/promac/Projects/rc-recon/capture/`.
Kelas asli: `com.playfish.games.cooking.tutorials.*` (lihat `analysis/REPORT.md` / catatan recon).

## Kelas yang dipetakan

| Kelas asli | Peran | Padanan di `www/tutorial.js` |
|---|---|---|
| `TutorialScript` | base state machine: `tick`, `tickScript`, `remove`, `wait`, `displayHelpTextBox` | `class TutorialScript` |
| `TutorialTextPopUp` | kotak teks + tombol OK | `helpBox()` + CSS `.rc-tut-box` |
| `TutArrowAnim` | panah kuning menunjuk target | `.rc-tut-arrow` (SVG + animasi bob) |
| `Tutorial1` | sambutan pertama | `class T1` |
| `Tutorial2` | `WorldCustomiseAvatar` | `T2View()` (panel 4 gaya chef) |
| `Tutorial3` | `WorldHire.open` (hire 2 karyawan) | `T3Hire()` |
| `Tutorial4` | lanjut ke layanan pertama | `T4Serve()` |
| `Tutorial5` | `TutorialMailClient` + hadiah | `T5Mail()` |
| `TutorialRecipeMenu/Quiz/Street/Drinks/GardenPlot/GourmetStreet/HappyCustomers/TwoDishesPerCourse` | tutorial fitur sekali jalan | objek `FEATURES` + `RC_TUTORIAL.feature(name, target)` |

## Alur

```
preloader hilang
  → Tutorial1 (welcome)
  → Tutorial2 (pilih chef, seed dipakai aktor via window.RC_COOK_SEED)
  → Tutorial3 (kosongkan staf, hire cook + waiter)
  → Tutorial4 (info servis)
  → Tutorial5 (mail + 200 koin)
  → finish(): semua flag ditandai, UI ditutup
```

Flag disimpan di `localStorage['rc.firsttime.v1']`:
`{ done: [...nama kelas...], bits: {GIFT_INVITE_FOOD, ...}, avatar: n }`.

## API

- `RC_TUTORIAL.start()` — jalankan onboarding (idempoten).
- `RC_TUTORIAL.skip()` — tandai semua selesai & tutup.
- `RC_TUTORIAL.reset()` — hapus flag (debug).
- `RC_TUTORIAL.state()` — `{done, bits, avatar, busy}`.
- `RC_TUTORIAL.feature(name, targetSelector?)` — tutorial fitur sekali saja.
- URL: `?notut=1` nonaktif, `?tut=reset` ulang onboarding.

## Verifikasi

`node tools/tutorialcheck.cjs http://127.0.0.1:8765/ --shot` → 17 assertion:

1. popup welcome muncul otomatis + tombol lewati
2. panel avatar 4 pilihan, preview ter-render, pilihan tersimpan
3. staf dikosongkan, hire 2 karyawan lewat panel
4. popup serve → mail → +200 koin
5. UI tutup, semua flag tersimpan, `RC_COOK_SEED` aktif
6. reload tidak mengulang tutorial; `reset()` menghapus flag
7. `skip` menandai 5 tutorial selesai

Regresi: `node tools/uitest.cjs`, `node tools/simtest.cjs`, `node tools/avatarcheck.cjs` tetap PASS.

## Catatan

- Teks dialog ditulis ulang bergaya RC: `_lang_en.bin` di capture hanya placeholder (`<<binary 15710>>`), jadi teks asli tidak tersedia.
- Panel hire/avatar adalah reinterpretasi DOM dari popup Flash `WorldHire`/`WorldCustomiseAvatar`; alur dan efek (kosongkan staf, seed chef) mengikuti kelas asli.
