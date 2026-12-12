# Audio — RC Lite

18 trek asli dari `sound_asset.swf` (Restaurant City). File ada di `www/assets/sound/<Kelas>.mp3`,
pengendali di `www/audio.js`, halaman uji di `www/sound.html`.

Semua audio di-decode lewat `AudioContext.decodeAudioData` dan di-cache. Kalau decode gagal,
file yang sama diputar via elemen `<audio>`. Kalau file hilang, `play()` mengembalikan `false`
tanpa melempar error.

## Autoplay policy

Audio tidak akan bunyi sebelum ada gesture user. `audio.js` memasang listener sekali pakai
untuk `pointerdown` dan `keydown` yang memanggil `RC_AUDIO.unlock()` (resume `AudioContext`).
`play()` / `music()` mengembalikan `false` selama audio belum di-unlock. `decodeAll()` boleh
dipanggil kapan saja — itu hanya menyiapkan buffer, tidak memutar apa pun.

## API — `window.RC_AUDIO`

| Anggota | Arti |
|---|---|
| `play(name, {volume, loop})` | Putar SFX, default volume `0.6`. `Promise<boolean>`. |
| `music(name, {volume})` | Ganti musik latar (loop), default volume `0.35`. `Promise<boolean>`. |
| `stopMusic()` | Hentikan musik latar. |
| `unlock()` | Buka audio setelah gesture user. `Promise<boolean>`. |
| `decodeAll()` | Decode semua file, kembalikan `status()`. |
| `status()` | `{total, decoded, fallback, failed, unlocked, enabled, music}` |
| `enabled` | Get/set. `false` = senyap total. |
| `names` | Daftar 18 nama trek. |

Ducking: saat SFX diputar, gain musik turun ke `0.3` lalu pulih ~220 ms setelah SFX selesai.

## Daftar suara

| Nama | File | Kapan dipakai |
|---|---|---|
| `SfxCoinDrop` | `SfxCoinDrop.mp3` | Uang jatuh ke kasir / pembayaran masuk |
| `SfxCoinPickUp` | `SfxCoinPickUp.mp3` | Ambil koin / klaim pendapatan |
| `SfxCash` | `SfxCash.mp3` | Buka kasir, terima bayaran pelanggan |
| `SfxCooking` | `SfxCooking.mp3` | Masak hidangan di kompor (selama proses) |
| `SfxEating` | `SfxEating.mp3` | Pelanggan makan |
| `SfxLevelUp` | `SfxLevelUp.mp3` | Naik level restoran / chef |
| `SfxGift` | `SfxGift.mp3` | Terima hadiah / gift |
| `SfxMessage` | `SfxMessage.mp3` | Pesan masuk / notifikasi |
| `SfxWatering` | `SfxWatering.mp3` | Siram tanaman |
| `SfxPlaceItem` | `SfxPlaceItem.mp3` | Taruh / pindah furnitur |
| `SfxCamera` | `SfxCamera.mp3` | Ambil foto / snapshot |
| `MusicRestaurant` | `MusicRestaurant.mp3` | Musik latar default restoran |
| `MusicClassical` | `MusicClassical.mp3` | Tema dekor klasik |
| `MusicIrish` | `MusicIrish.mp3` | Tema dekor Irlandia |
| `MusicMexican` | `MusicMexican.mp3` | Tema dekor Meksiko |
| `MusicOriental` | `MusicOriental.mp3` | Tema dekor Oriental |
| `MusicStreet` | `MusicStreet.mp3` | Tema jalanan / outdoor |
| `MusicEditor` | `MusicEditor.mp3` | Musik saat mode editor / build |

## Pemakaian

```js
await RC_AUDIO.unlock();                 // dipanggil otomatis pada gesture pertama
await RC_AUDIO.music('MusicRestaurant'); // musik latar
await RC_AUDIO.play('SfxCoinDrop');      // SFX
```

## Verifikasi

```bash
python3 -m http.server 8973 --directory www
node tools/audiocheck.cjs     # -> AUDIO PASS {"decoded":18,"failed":[],"totalBytes":508282}
```