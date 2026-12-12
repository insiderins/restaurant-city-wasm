# rc-lite-wasm — engine Restaurant City dalam Rust → WebAssembly

Remake **aset asli**, bukan gambar ulang: `shapes.pack.json` hasil ekstraksi SWF
dibaca oleh Rust di dalam wasm, path di-flatten, lalu digambar WebGL2 dengan
stencil even-odd (lubang dan lekuk tetap benar).

```
www/
  index.html          title card + kontrol
  scene.js            satu ruangan isometrik (lantai, dinding, meja, kursi, dapur, pintu)
  app.js              host WebGL2 (11,3 KB) — stencil fill, rebuild per frame, pan, zoom, picking
  ui.js               hujan, tooltip nama kelas, tombol zoom
  sim.mjs             sim restoran (koin, pelanggan, staff, popularitas) — murni, tanpa DOM
  sim-bridge.js       jembatan sim ⇄ halaman (event ke document, snapshot ke HUD)
  data.js             tabel resep/bahan/harga hasil ekstraksi recon
  avatar.js           komposisi avatar 3D dari mesh + tekstur asli
  avatar-sheet.js     cache bitmap avatar
  audio.js            WebAudio: 18 MP3 asli + musik, aman autoplay policy
  gameplay.js         event sim → SFX, panel beli bahan
  rpc.js              klien POST /g/rpc/* (HMAC-SHA256, fallback offline)
  actors.js           overlay canvas: avatar 3D berjalan mengikuti sim
  rc_lite.wasm        94,4 KB (Rust, opt-level=z, lto, strip, panic=abort)
  assets/             pack.json + library.json (geometri SWF asli) + avatar + 18 MP3
src/lib.rs            parser JSON mini + flattener path + eksekutor display-list + tessellasi fan
tools/shoot.cjs       smoke test headless (assert subpath, tri, tanpa error console)
tools/geocheck.cjs    assert geometri: lebar/tinggi/kesinambungan 16 potongan Wall10
tools/scenecheck.cjs  regresi dinding: frame struktural 0 + rantai 16 segmen utuh
tools/uitest.cjs      zoom, fit, tooltip kelas, tombol hujan
tools/animcheck.cjs   animasi multi-frame + laju rebuild (ANIM PASS)
tools/avatarcheck.cjs 3 role avatar 3D, hash unik per role (AVATAR PASS)
tools/audiocheck.cjs  18 MP3 ter-decode lewat WebAudio (AUDIO PASS)
tools/rpccheck.cjs    klien RPC: urutan seq, HMAC per path, mode offline (RPC PASS)
tools/simtest.cjs     sim deterministik tanpa DOM (SIM PASS)
tools/perobj.cjs      tri per kelas scene (mencari kelas yang gagal render)
```

## Jalankan

```bash
python3 -m http.server 8973 --directory www
# buka http://127.0.0.1:8973/
node tools/shoot.cjs          # smoke: subpath/tri + tanpa error console
node tools/geocheck.cjs       # assert geometri dinding (GEO PASS)
node tools/uitest.cjs         # zoom, fit, tooltip kelas (UI PASS)
node tools/scenecheck.cjs     # regresi dinding bergerigi (SCENE PASS)
node tools/animcheck.cjs      # animasi multi-frame (ANIM PASS)
node tools/avatarcheck.cjs    # avatar 3D per role (AVATAR PASS)
node tools/audiocheck.cjs     # 18 MP3 asli (AUDIO PASS)
node tools/rpccheck.cjs       # klien RPC bertanda tangan (RPC PASS)
node tools/simtest.cjs        # sim deterministik (SIM PASS)
```

Build ulang wasm (butuh rustup + target `wasm32-unknown-unknown`):

```bash
cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/rc_lite.wasm www/
```

## Hasil terukur (headless Chromium, 1280×800)

| Metrik | Nilai |
|---|---|
| Ukuran wasm | **94,4 KB** (multi-frame) |
| Kode host JS | **11,3 KB** + scene 2,8 KB + ui 3,7 KB; modul fitur 45 KB total |
| Parse `pack.json` di wasm | **460 ms** |
| Muat `library.json` (893 kelas, 1.220 sprite) | **55 ms** |
| Susun ruangan 96 objek | **1,0–1,5 ms** per frame (rebuild penuh) |
| Subpath tergambar | **983** statis, **963–983** saat animasi |
| Triangle | **26.217** statis, **26.190–26.265** saat animasi |
| FPS | **60** (animasi mati), **53** (animasi nyala) |
| Dependensi crate | **nol** |

Smoke test + assert geometri:

```
{"ok":true,"subpaths":963,"tris":26265}   # saat frame berjalan
SMOKE PASS
{"walls":"8/8","tri":26217,"fails":[]}    # frame 0 (statis)
GEO PASS
```

![render](docs/shot.png)

## Kenapa ini lebih enteng dari aslinya

| | Asli | rc-lite-wasm |
|---|---|---|
| Klien | transpile AS3 5 MB, obfuscator.io | 76 KB wasm + 8 KB JS |
| Parse | bundle 4,86 MB + refleksi 399 KB | 11,8 MB JSON (sama asetnya), di Rust |
| Draw call | engine Away3D + Stage3D | 2 × subpath, stencil |
| Aset | `/swflib/*.swf/*.json.bin` dari server | file yang sama, lokal |

Yang **tidak** berubah: geometri. Itu memang 11 MB — 84% dari total, dan
tidak bisa dikecilkan tanpa mengubah visual (kecuali di-bake jadi atlas).

## Yang sudah tersambung

- `library.json` dieksekusi penuh di wasm: `place` → matrix rekursif → shape,
  jadi satu kelas (`WhiteTable1x1`, `Wall10`, …) menggambar dirinya sendiri.
- Ruangan 8×8 tile disusun di `www/scene.js` dari kelas asli, bukan geometri
  hardcode. Offset dinding diturunkan dari bbox aset (`Wall10` = shape 2570,
  tepi bawah `(0,136.9)→(40,116.9)`): kiri `x=T.x, flip +1`, kanan
  `x=T.x+80, flip -1`, `y=T.y-116.9`. Dibuktikan `tools/geocheck.cjs` dan
  invarian rantai di `tools/scenecheck.cjs`.
- Interaksi: pan, zoom, fit, tooltip nama kelas per objek, hujan.
- Animasi: sprite multi-frame dieksekusi di wasm, geometri dibangun ulang per
  frame ([`docs/anim.png`](docs/anim.png)).
- Simulasi: koing, pelanggan, staff, popularitas berjalan penuh di
  `www/sim.mjs`, terhubung ke HUD ([`docs/SIM.md`](docs/SIM.md)).
- Avatar: mesh + tekstur COLLADA asli dirakit per item
  ([`docs/AVATAR.md`](docs/AVATAR.md), [`docs/avatar-3d.png`](docs/avatar-3d.png)).
- Audio: 18 MP3 asli dimainkan lewat WebAudio, dipicu event sim
  ([`docs/AUDIO.md`](docs/AUDIO.md)).
- RPC: `www/rpc.js` menandatangani permintaan (`X-RC-Firma` = HMAC-SHA256 atas
  `seq + "\n" + path`) dan jatuh ke mode offline bila server tak ada.

![game](docs/game.png)

## Aset asli

Seluruh bahan mentah ada di [`original/`](original/README.md) — snapshot bundle klien
asli (`bundle.js` 5,1 MB, library `_swflib_*.swf` beserta shapes pack, font, gambar,
sound) plus hasil ekstraksi SWF. Remake ini membaca pack dari sana, bukan menggambar
ulang dari nol.

## Remake awal (Canvas 2D)

Folder [`remake/`](remake/) adalah versi lokal sebelumnya: satu halaman HTML dengan
`<canvas>` isometrik 912×720, modul `remake/src/` (`main.js`, `assets.js`, `avatar.js`,
`simulation.mjs`), plus `remake/data/gamedata/` berisi 13 file data asli (`model.raw`,
`restaurant.raw`, `recipe.raw`, `avatar.raw`/`avatar.xml`, `lang_*.raw`, dst) dan
`remake/assets/` berisi pack shape asli per kategori. Versi yang dipakai sekarang adalah
yang WASM di `www/` + `src/`; folder ini dipertahankan sebagai acuan data dan pembanding
layout.

## Taman & Kebun

Mode outdoor (`www/garden.js`) memakai 350 kelas library `outdoor_asset` asli: rumput
(`Ground02/10/11/65/70`), jalan batu (`FloorTile46/44`), 6 plot kebun tanam-siram-panen,
dan dekor yang bisa diklik (lampu → mode malam, bangku → duduk, air mancur). State
disimpan di `localStorage` key `rc.garden.v1`.

## Batas saat ini

- Server RPC belum ada; klien selalu jatuh ke mode offline (`rpc: offline · 200`).
- Satu ruangan 8×8; belum ada multi-ruangan, kunjungan tetangga, atau toko.
- Sim berjalan di klien saja; tidak ada otoritas server, jadi tidak anti-cheat.


Langkah berikutnya: server `POST /g/rpc/*` yang memverifikasi `X-RC-Firma`,
lalu sinkronkan state sim ke sana.
