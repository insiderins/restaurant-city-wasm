# HUD Chrome — sprite RoomUi asli tanpa tumpang-tindih

Tanggal: 2026-12-14. Tujuan: layar **playable** — HUD asli (sprite `RoomUi`) jadi satu-satunya chrome,
tidak ada panel HTML lama yang menutupinya, dan setiap tombol bisa diklik.

## 1. Kondisi sebelum (terukur)

`hudcheck` lama hanya memeriksa keberadaan sprite, bukan tumpang-tindih. Hasil pengukuran di
viewport 1280x720 (`?chrome=dev` mereproduksi kondisi lama):

| Elemen lama | Area menutupi sprite | Akibat |
|---|---|---|
| `#rc-toolbar` | 52.160 px² | menelan klik kanvas + sprite HUD |
| `#rc-dock` (transparan) | 36.675 px² | tombol dock asli tak bisa diklik |
| `#rc-tut .rc-tut-box` / `#rc-tut-row` | menutupi 5 tombol | `buttonChangeMenu`, `buttonMessage`, `buttonAward`, `mc_gift`, `buttonHireFriends` mati |
| z-index hotspot | — | `buttonPhoto` menimpa `buttonHireFriends` saat klik |

## 2. Perubahan

1. **Chrome lama dimatikan total** (`www/orig-hud.js`): `#rc-hud, #rc-status, #rc-unlocks, #rc-staff,
   #rc-wallet, #rc-pop-pill, #rc-dock, #rc-toolbar, #rc-side, #rc-sys, #rc-zoom` → `display:none`
   saat `body.rc-orig-chrome`. Sebelumnya dock hanya dibuat transparan, jadi tetap menelan klik.
   Escape hatch untuk alat uji: `?chrome=dev` (atau `localStorage rc.chrome='dev'`).
2. **Panel alat pengganti toolbar** (`www/hud-tools.js`): tombol bulat di pojok kanan bawah membuka
   panel berisi 22 aksi lama (restoran/taman, menu, pegawai, dekorasi, trade, Food King, sale, surat,
   pencapaian, perk, efek, penampilan, kamera, galeri, UI Kit, suara, musik, kualitas, layar penuh,
   simpan). Ikon memakai sprite asli `assets/ui/*.png`. API: `RC_HUD_TOOLS.{open,close,toggle,isOpen,items,click}`.
3. **Hotspot dock tidak lagi saling menelan**:
   - `FALLBACK` box dulu dipusatkan di anchor layout, padahal bbox wasm memakai anchor sebagai
     **pojok kiri-atas** → bergeser ~34 px dan menimpa tetangga. Sekarang `x0/y0 = 0`.
   - bbox dock yang dilaporkan melar (mis. `buttonPhoto` 90x37) dipotong ke ukuran tombol dock
     (≤52x64), jadi pusat tiap tombol hanya dicakup hotspot-nya sendiri.
   - klik diputuskan **resolver jarak-tengah** (`pickHot`) di seluruh stage, bukan tumpukan z:
     klik di tengah tombol B selalu milik B.
4. **Bootstrap tahan balapan**: `boot()` dulu menyerah sekali kalau `window.__rcBox` belum ada
   (wasm siap sesudah `DOMContentLoaded`) sehingga HUD kadang tidak pernah muncul. Sekarang menunggu
   wasm sampai 30 dtk dan mengulang `build()` 3x bila atlas/GL sempat gagal.
5. **Tutorial tidak memblokir HUD**: kotak tutorial dinaikkan di atas dock, dan selama `rc-tut-on`
   hotspot HUD tidak menelan klik.

## 3. Verifikasi

```
node tools/hudcheck.cjs http://127.0.0.1:8973/      # 18/18 PASS
bash tools/run-regress.sh                          # 21 checker, REG RESI HIJAU
```

Kriteria baru `hudcheck` (yang dulu tidak ada): chrome lama `display:none`, `?chrome=dev` menghidupkan
kembali, nol area tumpang-tindih, **setiap** hotspot menerima klik di pusatnya, panel alat ≥15 item
dan bisa dibuka/ditutup.

Bukti visual: `docs/hud-before.png` (chrome lama, `?chrome=dev`), `docs/hud-after.png` (HUD asli saja),
`docs/hud-after-tools.png` (panel alat terbuka).

## 4. Catatan

- Empat checker chrome-lama (`menucheck`, `gardencheck`, `gapcheck3`, `gapcheck4`, `uitest`) kini
  membuka `?chrome=dev`; tanpa itu mereka menguji elemen `display:none` dan timeout.
- 20 kelas UI tetap tanpa sprite (19 `textOnly` + `ChallengeModeScene` 0x0) — batas library, bukan
  regresi HUD.

## 5. Penyisiran 14 tombol HUD (2026-12-14 sesi 2)

Audit otomatis (klik tiap hotspot, bandingkan sidik DOM+state) menemukan **3 tombol
tidak bekerja** dan **1 tombol salah fungsi**:

| Tombol | Sebelum | Sesudah |
|---|---|---|
| `buttonStreet` | mati (panggil `RC_GARDEN.enter/goStreet` yang tidak ada) | `RC_GARDEN.toggleOutdoor()` → masuk/keluar taman, `body.mode-outdoor` ikut berganti |
| `buttonMusicPlayer` | mati (`toggleMute/toggle` tidak ada) | `RC_AUDIO.toggleMute()` → `enabled true→false→true`, tombol digelapkan overlay `.rc-oh-mutemask` saat bisu |
| `buttonAward` | salah: membuka panel info level (sama dengan `mc_level`) | `RC_INBOX.openAwards()` → panel **Pencapaian** (`h2` = "Pencapaian (n/9)") |
| 11 tombol lain | sudah benar | — |

Tambahan kecil biar mirip asli: tiap hotspot punya `title`/`aria-label` nama Indonesia
(Dekorasi, Menu Restoran, Pegawai, Street, Surat, Penampilan, Pencapaian, Toko, Musik,
Kamera, Hadiah, Level, Rating, Zoom).

Kriteria baru `hudcheck`: **"tiap hotspot punya efek nyata" — 14/14**, dihitung dengan
mengklik tiap hotspot dan membandingkan sidik (panel tampak + `RC_GARDEN.mode` +
`RC_AUDIO.enabled` + skala kamera). Bukti: `docs/hud-mute.png`.
