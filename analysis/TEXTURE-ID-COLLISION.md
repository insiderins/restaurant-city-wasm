# Bug: kursi/texture merah-hitam belang (ID collision antar pack)

Tanggal: 2026-12-12. Target: `www/rc_lite.wasm` + `www/app.js`.

## Gejala
Sebagian objek indoor tampil dengan warna asing (merah `#a7051d` / hitam `#17181b`) —
terutama `Chair01` yang jadi merah-hitam belang. Persentase piksel merah di layar
1280x800: **3.96% (40594 px)**.

## Akar masalah
WASM menyimpan `SHAPES`, `BITMAPS`, dan `SPRITES` di HashMap global ber-key **id mentah**
dari pack. `avatar_asset` memakai id 0..~500, `indoor_asset` juga 0..~1200, `game_asset` dst.
Boot memuat beberapa pack (`www/avatar-atlas.js` memanggil `__rcAddPack('avatar_asset')`),
sehingga id yang sama saling menimpa. `Chair01` (indoor id 411) ter-resolve ke shape 411
milik avatar (fill `#17181b` + `#a7051d`) → kursi merah-hitam.

Skala tabrakan id: avatar∩indoor 211, game∩indoor 628, indoor∩outdoor 244,
game∩outdoor 171, avatar∩game 147, ingredient∩outdoor 45.

Bukti vertex sebelum patch (scene `Chair01;-14.00;62.00;1;1`):
117 verts, warna `23,24,27`×9 + `167,5,29`×108, `patDraws` 0.
Indoor asli: sprite 411 → shape 408/409/410, fill `#684d31 #9b7451 #7c5a38 #b58f66`.

## Perbaikan
1. `src/lib.rs` — helper `ns_key(ns, id)`; `rc_add_pack` menyimpan shape/bitmap/sprite
   ber-prefix `<pack>:<id>`; `rc_add_library` memakai namespace pack aktif;
   `rc_class_id`/`build()` punya fallback suffix `:<id>` untuk baris scene ber-id mentah.
2. `www/app.js` — `rc_add_pack_ns(ptr,len,nsPtr,nsLen)` dan `rc_add_library_ns(...)`;
   boot default ns `indoor_asset`; `__rcAddPack`/`__rcAddLib` mengirim nama lib sebagai ns.
3. `src/lib.rs` — pemilihan frame dinamis hanya untuk sprite **≥9 frame**.
   Sprite 2–8 frame di data asli adalah varian bentuk/arah (kursi 4 arah, meja 2 varian),
   bukan animasi; memilihnya dari jam animasi membuat kursi berubah bentuk tiap tick
   dan membuat `animcheck` gagal (`STAT BERGERAK Chair01`). Animasi nyata: pintu 36 frame,
   kompor 20 frame.

Backup sebelum patch: `src/lib.rs.bak-20261212-225835`,
`www/app.js.bak-20261212-225835`, `www/rc_lite.wasm.bak-20261212-225835`.

## Hasil verifikasi (semua PASS)
| Checker | Hasil |
|---|---|
| scenecheck | SCENE PASS — wallSegments 20, subpaths 2395, tris 102889 |
| animcheck | ANIM PASS — chairSig `176/7968/2196595997` stabil, staticOk true, animOk true |
| uitest | UI PASS — zoom 1.25, refit 0, tooltip `WoodenTable` (selector diperbarui ke `#rc-zoom-*`) |
| avatarcheck | AVATAR PASS — cook 4132 / waiter 4889 / customer 4854 px |
| simtest | SIM PASS — coins 1180, served 12, missed 0 |
| leveltest | LEVEL PASS — 35 checks, 0 failed |
| tutorialcheck | SEMUA LOLOS |
| paritycheck | PARITY PASS |

Warna kursi setelah patch: 1494 verts, `104,77,49`×555 / `155,116,81`×399 /
`124,90,56`×249 / `181,143,102`×291 — coklat indoor asli.

Piksel merah turun 40594 → 8085 px (**3.96% → 0.79%**). Sisa merah adalah warna asli:
`FloorTile38` `#fe4d00`, `WindowInside14` `#c54c4b`, `LargeFlowerPot` `#b52144`.

Screenshot: `analysis/shots/fix-chair-namespace.png` (`?notut=1` agar overlay tutorial tidak menutup scene).

## Catatan alat
- Build: `export PATH="$HOME/.cargo/bin:$PATH"; cargo build --release --target wasm32-unknown-unknown`
  lalu salin `target/wasm32-unknown-unknown/release/rc_lite.wasm` → `www/rc_lite.wasm`.
- Checker default `http://127.0.0.1:8973/`; jangan mematikan/menyalakan ulang server.
- Loop banyak checker dalam satu perintah bash pernah diblokir guard; jalankan 1–3 per perintah.
