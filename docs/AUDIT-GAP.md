# Audit Gap — rc-lite-wasm vs Restaurant City asli

Tanggal: 2026-12-12. Target: `/Users/promac/Projects/rc-lite-wasm` (remake) vs bundle asli `rc-recon/capture/_js_dist_bundle.js_v_1e7b48cf45` + library SWF (`game_asset`, `indoor_asset`, `avatar_asset`).

## 1. Ringkasan gap

| Area | Asli (bukti bundle/library) | Remake sekarang | Gap | Prioritas |
|---|---|---|---|---|
| HUD & UI | `uiLevelBar` (`mc_level`, `mc_levelIcon`, tooltip), `uiPopularity` (`mc_popularity`, `tf_demand`), `cashPanel`, `topButtonLayer.tf_dishesSelected`, panel `mc_panel0..5`, tab `mc_tabShop`, `itemPanel` | HUD debug 4 baris teks (`#hud`) + `#hud-sim` koin/level/pop; panel HTML `#rc-panel` "Menu & Bahan" | tidak ada level bar, ikon, panel/tab asli, tooltip | **tinggi** |
| Animasi karakter | avatar 3D: `animationTypes`, `cachingDirectionIndex`, frame delay `0x50` (80 ms ≈ 12 fps), asset `avatar_asset` 326 kelas @12 fps | `av.sprite(a.role,id)` = frame 0 statis; posisi langsung `project(x,y)` tanpa lerp; bubble "…"/"!" | aktor meluncur 4 Hz, tanpa walk/idle/eat/serve, tanpa arah hadap | **tinggi** |
| Animasi scene | `game_asset` 489 + `indoor_asset` 661 karakter multi-frame @25 fps | 28 instance / 5 kelas animated jalan via `rc_build_at(t)` (Wall10, Chair01, DoubleSaloonDoorAnim 36f, Stove13Up 20f, StainlessSteelKitchenCounter 4f) | mesin frame sudah ada, tapi baru 5 kelas dipakai dari 1.150 animated | sedang |
| Leveling | level = `floor(gourmetPoint/10)` dibanding `LEVEL_THRESHOLDS[i].points` (absolut 0,50,70,100,200,500,1000,2000,4000,6000…); XP per dish `1 + 0.2*(recipeLevel-1)`; hadiah `coinReward`; unlock `roomSizeX/Y`, `employees`, `numDishes`, `gardenPlots`, `layouts` | `points += 2` per pesanan; syarat `points >= row[2]` (delta 50,20,30,100,300…); hadiah `row[6]`; hanya koin + staff limit | kurva & reward benar (salinan tabel asli), tapi **XP 2× terlalu cepat**, level resep diabaikan, unlock kategori tidak diterapkan | **tinggi** |
| Feedback | `GameObject('GourmetPointAdded')` → `mc_content.tf_amount` teks `"+1"` melayang + `levelBar.refresh()`; animasi koin `CoinsAdded` 766 (20f), `CoinsSubtract` 769 (20f), `CoinRewardIcon` 763; `showLevelUpPopUp` + `LevelUpIcons` | hanya SFX (`SfxCoinPickUp`, `SfxLevelUp`) + bubble status | tidak ada teks GP melayang, animasi koin, popup level-up, ikon unlock | **tinggi** |
| Layar | `showLevelUpPopUp`, `LevelUpIcons` (roomSize/employees/dishes/garden/layouts), popup & tab shop asli | tidak ada layar level-up/menu; belanja lewat panel HTML | tidak ada layar progres & reward | sedang |

## 2. Bukti asli (offset bundle)

- `LEVEL_THRESHOLDS` literal: **@2081563**. L1 `points:0, 8x8, emp 2, dishes 1, coinReward 0`; L2 `points:50, 8x8, emp 2, coinReward 3500`; L3 `points:70, emp 3, coinReward 2500`; L4 `points:100, 9x8, 1000`; L5 `points:200, 9x9, 1000`; L6 `points:500`.
- `getGourmetPoints()` = `floor(gourmetPoints.value/10)` **@1958891**; `addGourmetPoints(t)` → `gourmetPoints.value += floor(t*10)` **@2030648**.
- Konstanta **@2067166**: `GOURMET_POINTS_PER_DISH=1`, `PER_DISH_LEVEL=0.2`, `SELL_ITEM=2`, `TRASH=1`, `HIRE_EMPLOYEE=10`, `SEND_GIFT=5`, `BUY_ITEM_PER_PLAYFISH_CASH=2`.
- Pembayaran pelanggan **@4707502**: `addGourmetPoints(GOURMET_POINTS_PER_DISH + PER_DISH_LEVEL*(recipe.level-1))`.
- Level-up **@2041388–2044234**: `checkLevelUp()` → `showLevelUpPopUp(level, textId, 'roomSize', e.coinReward)`, ikon per kategori (`roomSize`, `employees`, `dishes`), `saveProfileHandler.levelUp(y)`, `cashPanel.addCoins(LEVEL_THRESHOLDS[y].coinReward)`, `GameSound` level-up, event `GameEvent.LEVEL_UP`. Level 1 = "roomSize".
- HUD **@4736814**: `uiLevelBar.mc_level` + tooltip `ToolTipGourmetPointsAndLevel`, `uiPopularity.mc_popularity` + tooltip demand.
- Feedback **@4056419**: `GourmetPointAdded` → `tf_amount` = `"+" + floor(e)` (desimal `.x` bila ada) → `addObject` + `levelBar.refresh()`.
- Preview next level **@2053144**: `tf_points.text = LEVEL_THRESHOLDS[level+1].points`, ikon `LevelUpIcons.gotoAndStop('roomSize')`, tooltip `LevelUpLargerRestaurant`, dst.
- Animasi avatar **@1845174**: `animationTypes`, `cachingDirectionIndex`, `curAnimationFrameDelay` default `0x50`; library `avatar_asset` 326 kelas @12 fps.
- Library: `game_asset` 2.655 karakter/798 kelas/25 fps/**489 animated**; `indoor_asset` 2.939/893/25 fps/**661 animated**; animasi koin `CoinsAdded` 766 (20f), `CoinsSubtract` 769 (20f).

## 3. Bukti remake

- `www/app.js:326-334` — `tickAnim()`: frame global `f = floor((now-t0)/1000*rate)`, `uploadScene(f/rate*1000)`.
- Probe Chromium `http://127.0.0.1:8765/` — scene 96 item, **28 instance multi-frame** dari 5 kelas; tri berubah antar sampel (79.746 → 67.554) = animasi scene nyata.
- `www/actors.js:99-103` — sprite aktor dari `av.sprite(role,id)` (1 frame) di `project(x,y)`; tidak ada lerp/interpolasi.
- `www/sim.mjs` — `pay()`: `coins += 10+5*recipes[c.recipe]`, `points += 2`, `popularity += 0.15`; `levelUp()`: syarat `row[2]`, hadiah `row[6]`, staff `row[3]`.
- `www/data.js` — `LV` 65 level; `[1,50,50,2,1,"8x8",3500]`, `[2,70,20,3,1,"8x8",2500]`, … (delta dari tabel asli).
- `www/gameplay.js` — panel `#rc-panel` "Menu & Bahan" + SFX event; `www/ui.js` — hujan/zoom, bukan UI game.

## 4. Rekomendasi urutan perbaikan

1. **Animasi karakter (dampak visual terbesar)**: interpolasi posisi antar tick sim (lerp 0.25 s), tambah state walk/idle/eat dengan frame avatar asli (12 fps) atau minimal 2–4 frame langkah + flip arah.
2. **Leveling akurat**: ubah `points += 2` → `+= 1 + 0.2*(recipeLevel-1)`; simpan `gourmetPoint` internal ×10 agar desimal tidak hilang; terapkan unlock `numDishes`/`employees`/`roomSize` dari tabel, bukan hanya koin.
3. **HUD asli**: ganti teks debug dengan level bar (progress ke `LEVEL_THRESHOLDS[level].points` berikutnya) + ikon koin/popularity, pakai `tf_level`/`mc_level`/`mc_icon` dari library.
4. **Feedback**: teks `+GP` melayang saat `paid`, animasi `CoinsAdded` 20f saat koin bertambah, popup level-up + ikon unlock.
5. **Layar**: popup level-up asli (ikon roomSize/employees/dishes + coinReward) dan panel shop bertab (`mc_tabShop`, `itemPanel`) menggantikan `#rc-panel`.

## 5. Status

- [x] Inventaris remake
- [x] Bukti asli: HUD, leveling, feedback, animasi, layar
- [x] Rekomendasi urutan perbaikan

## 6. Status terkini (2026-12-13)

Rekomendasi 1–4 sudah dikerjakan; tabel di §1 dibiarkan sebagai catatan
kondisi awal.

| Rekomendasi | Status | Bukti |
|---|---|---|
| 1. Animasi karakter | **selesai** | `www/actors.js`: interpolasi eksponensial posisi, state walk/work/eat/idle, fase langkah dari jarak tempuh, mirror arah |
| 2. Leveling akurat | **selesai** | `tools/leveltest.cjs` → `LEVEL PASS` (35 check; GP/dis 1/1.2/1.4, skala ×10, ambang 0/50/70/100/200) |
| 3. HUD asli | **selesai** | `www/ui.js` + `#rc-hud`: level bar `#rc-lv-fill`, GP sekarang/butuh, pill koin, cash, popularity |
| 4. Feedback | **selesai** | popup level-up `#rc-levelup`; popup angka asli via `www/assets/game_asset/anim-float.json` + `RC_FloatFX` (`tools/coinfx.cjs` → `COINFX PASS`) |
| 5. Layar shop bertab | **selesai** | `www/shop.js` merakit `ItemChooserScene`/`mc_tabShop`/`itemPanel` asli lewat atlas wasm: 4 tab (own/new/shop/cash), 11 tombol kategori, 10 slot `mc_item0..9`, panah halaman; teks slot lewat `RCTextLayer`. `tools/shopcheck.cjs` → `SHOP PASS`, `tools/shopgamecheck.cjs` → `SHOP GAME PASS` (10 slot, 62 item, beli Apple 1000→980, RPC 200, klik luar menutup). `#rc-panel` HTML dihapus dari `www/gameplay.js`. |

### Koreksi penting soal animasi koin

`CoinsAdded` (cid 766) di library ini **bukan ikon koin berputar**, melainkan
popup nominal 20 frame @25 fps: sprite 766 → anak `mc_content` (765) → teks
`tf_amount` (764) contoh `"+2"`, warna `#ffd600`, font "Fontdinerdotcom
Huggable" 18px, drop shadow `#7c5613`. Ke-20 frame hanya berisi
`place`/`move` matrix + color transform; tidak ada shape.

Karena itu:
- `__rcBox('CoinsAdded;...')` selalu mengembalikan 0 tri (sprite tersusun),
  bukan karena library belum termuat. Bukti: setelah `__rcAddLib('game_asset')`
  kelas naik 894 → 2365, tetapi tri tetap 0, sementara `CoinRewardIcon` (763)
  memberi 1931 tri.
- Animasi diputar dari timeline asli hasil `tools/extract-float-anim.py`
  (matrix skala/geser + alpha per frame), bukan efek CSS buatan.
- Varian warna asli yang dipakai: `CoinsAdded` gold `#ffd600`,
  `CoinsSubtractAsset` merah `#ff4f4f`, `GourmetPointAdded` putih `#ffffff`.

### Catatan implementasi panel shop

- Tata letak diambil dari SWF, bukan dikarang: `tools/gen-shop-layout.py` membaca
  `game_asset/library.json` → `www/assets/shop-layout.json` (matriks tiap instans
  `ItemChooserScene` + bbox katalog).
- **11 tombol kategori asli sudah hidup** (commit lanjutan). Tujuh di antaranya
  (`tabChair` 2081, `tabTable` 2085, `tabDoor` 2084, `tabWallDecoration` 2097,
  `tabFloorTile` 2094, `tabWallpaper` 2091, `tabKitchen` 2088) tidak diekspor
  sebagai kelas, tapi `characters` tetap memuatnya. Resolver wasm
  (`rc_build_at`, `src/lib.rs` ~1215) memakai key apa adanya saat key tidak ada
  di peta kelas, jadi key mentah `game_asset:<cid>` merender sprite-nya tanpa
  perlu mengubah Rust/wasm atau menambah alias ke `library.json`.
  Bukti probe: `__rcBox('game_asset:2081;0;0;1;1;0')` = 178 tri, frame 3
  (selected, menambah bg cid 83) = 458 tri; `2084` 277/557, `2085` 122/402,
  `2088` 454/734, `2091` 364/644, `2094` 84/364, `2097` 407/687.
- Keempat state tiap tombol dipakai apa adanya: 0 `up`, 1 `over` (skala
  1.099991), 2 `down` (0.799988), 3 `selected` (bg cid 83 + skala 1.1).
  `tools/gen-shop-layout.py` sekarang menulis `key`, `states`, `stateLabels`
  per instans (bukan hanya kelas).
- Kategori berfungsi sebagai filter di tab `own` (satu-satunya tab berisi
  furnitur nyata milik pemain); klasifikasi memakai regex nama kelas SWF nyata
  (`Chair01`, `WhiteTable1x1`, `Stove01`, `DoubleSaloonDoorAnim`, …). Di tab
  `shop`/`new`/`cash` tombol diredupkan (`globalAlpha 0.45`) dan klik diabaikan,
  karena bahan/resep tidak punya kategori furnitur — data tidak dikarang.
- Hint status dipindah ke bawah panel (y `+18`): baris `-222.8` kini terisi
  penuh 11 tombol, jadi teks di posisi lama menimpa ikon.
- `tools/coinfx.cjs` diperbaiki: pop skala hanya 3 frame (~120 ms) sehingga
  polling 70 ms bisa melewatinya. Kini transform direkam `MutationObserver`
  (menangkap 1.2) — sebelumnya FAIL semu `tidak ada pop skala > 1.05`.
- `game_asset` dimuat lazy di `shop.js` hanya saat panel dibuka, karena halaman
  game default hanya memuat `indoor_asset` (memuat `game_asset` di awal
  menambah 1.471 kelas dan pernah mengganggu scene).
- Isi tab memakai data nyata remake: `new` = 107 resep, `shop` = 62 bahan
  berharga (harga dari `data.js`), `own` = furnitur `sim.state`. Tab `cash`
  kosong karena remake belum punya item Playfish Cash.
- Beli bahan memotong koin di `sim.state` + `save()`, lalu meneruskan event
  `rc-shop-buy` ke jalur RPC lama di `gameplay.js`.
- **Tab `own` sekarang bisa menaruh/menyimpan furnitur** (commit `ab7207f`),
  padanan alur asli `ItemChooserEvent:item_mousedown` → taruh di ruangan:
  - `www/shop.js` memisah baris `own` jadi `placed` vs `stored`
    (`placedIds`/`storedIds`). Klik item gudang → `api.close()` + event
    `rc-shop-place {id,name}`; klik item terpasang → `sim.storeItem(id)` +
    `SfxCamera` + `save()` (tarik kembali ke gudang).
  - `www/place.js` (baru): overlay `#rc-place` (z-index 6, pointer-events none).
    Area digambar dari `sim.footprint` (impor `./sim.mjs`, bukan salinan rumus),
    validasi `sim.validPosition`, klik valid → `sim.restoreItem(id,x,y)` +
    `RC_SIM.save()` + `SfxPlaceItem`, Escape batal, klik chrome UI diabaikan.
  - `www/actors.js` menambah `RC_ACTORS.screenOf(gx,gy)` dan
    `tileAt(cssX,cssY)` (kebalikan `artCenter` + `RCView`), jadi matematika
    isometrik tetap satu sumber. Round-trip tile→px→tile terbukti tepat.
  - Bukti: `tools/placecheck.cjs` → `PLACE PASS` (`items 4->5`,
    `inventory 1->0`, `placedAt {0,0}` = tile klik, `rejects 1` untuk posisi
    invalid tanpa ubah state, `canceled 1` via Escape, `ghostInk 4998` saat
    aktif dan `0` setelah Esc, simpan ke gudang `inventory +1`).
  - Rotasi: `R` memutar ghost (`St.rot`), dipakai di `footprint` +
    `validPosition`, lalu ditulis ke `rotation` item gudang sebelum
    `restoreItem` (signature itu memakai rotasi item). Bukti dengan `Stove01`
    (2 sel): `ghostInk 8253` vs `4998` pada 1 sel, `placedAt.rotation = 1`,
    dan `R` tercatat di `__placeStats.rotated`.
- Catatan gotcha: `save()` ada di **bridge** (`window.RC_SIM.save()`), bukan di
  instance simulasi — `sim.save` tidak ada dan menyebabkan `TypeError` pada
  percobaan pertama. Probe `window.__placeStats` kini getter hidup
  (`Object.defineProperty`), karena snapshot biasa tertinggal satu langkah dan
  membuat checker gagal semu.
### Harga jual furnitur (data skenario, sementara)

- `cost` asli **tidak ada** di artefak server: `www/assets/catalog.json` hanya
  `{name,kind,x,y,w,h,frames,tag}` dan `www/data.js` hanya `ING/REC/LV`. Jadi
  harga jual dihitung dari **tabel skenario** di `www/scenario-sell.js`, bukan
  dibaca dari SWF. Modul itu menandai dirinya `source: 'scenario'`.
- Yang tetap **asli** dan tidak dikarang:
  - rumus jual `getSellPrice(t) = t.cash > 0 ? t.cash*330 : floor(t.cost/3)` —
    cabang yang dipakai `floor(cost/3)`, karena remake belum punya item
    Playfish Cash (tab `cash` kosong secara jujur);
  - hadiah **+2 GP** per item yang dijual;
  - tombol jual `mc_sell` / kelas `SellItem` / `cid 130` di
    `www/assets/shop-layout.json` (`tx 35`, `ty -206`, bbox
    `[-25.4,-26.2,50.6,52.5]`, 3 state `up/over/down`) — mode jual memakai
    frame `down`, bukan warna tambahan.
- Biaya skenario = `base(kelas) * sel + 15*(tier-1) + 3*(sum charCode % 5)`;
  `base` = chair 55, table 110, stove 260, door 90, decor 55. Deterministik dari
  nama, jadi harga stabil antar sesi. Contoh: `Chair01` 67 -> 22,
  `Chair07` 145 -> 48, `WhiteTable1x1` 122 -> 40, `Stove01` 523 -> 174,
  `Barrel` 18, `Award01` 20.
- `sim.sellItem(id, price)` tetap murni: hanya validasi harga, hapus dari
  `items`/`inventory`, `coins += price`, reset grid/traffic, emit `sold`.
  Perhitungan harga tidak masuk `sim` supaya saat `cost` asli tersedia cukup
  ganti modul skenario.
- Alur UI: klik `SellItem` = toggle mode jual (hanya tab `own` + skenario
  hidup); ganti tab / Escape mematikan mode jual; klik slot = jual 1 item
  (`item.storedIds[0] ?? item.placedIds[0]`); Escape baru menutup panel bila
  mode jual sudah mati.
- Bukti (`tools/sellcheck.cjs`, port 8805, `docs/sell.png`): jual gudang
  `WhiteTable1x1` harga 40 -> `coins 1000->1040`, `inventory 1->0`,
  `gpRaw 0->20`; jual terpasang `Chair01` 22 -> `items 4->3`,
  `coins 1040->1077`; `sold 2`, mode jual tetap aktif. Jalur balikin
  `?scenario=off` -> `enabled false`, `refused 1`, `coins 1000` tidak berubah.
- **Cara balikin sepenuhnya** (saat `cost` asli ditemukan): hapus
  `<script src="scenario-sell.js?v=20261213a">` dari `www/index.html`, atau
  `localStorage['rc.scenario.sell']='off'`, atau buka dengan `?scenario=off`.
- Catatan ukur: state tombol `up/over/down` hanya beda **warna** (alpha sama),
  jadi asersi checker memakai signature RGB, bukan hitung tinta (tinta tetap
  6804 di kedua state).
### Preloader 1:1 dari `preloader_asset.swf`

- Sumber ground truth: `original/imported-assets/_swflib_preloader_asset.swf_library.json.bin`
  (scene `PreloadingScene` cid 27) + `_swflib_preloader_asset.swf_shapes.pack.json.bin`.
  SWF 760x600, 25 fps, 200 frame, latar putih, label `loading=45`,
  `complete=145`, `init=165`, `init_complete=190`.
- Isi scene asli (bukan tebakan): wordmark **playfish** (shape cid 14, depth 5,
  f4 scale 1.35 -> f10 1.5), teks **loading** (cid 16, depth 59, `#35c0e9` solid),
  banner abu 500x150 `#d0d0d0` di depth 3, gelombang 2 tile (cid 11/13, depth 16,
  geser 8.625 px/frame), wordmark complete cid 23 (depth 19), teks
  **Initializing...** cid 25 (depth 28), maskot cid 30 hanya di tip bookmark.
  Tidak ada angka persentase di SWF — jadi overlay juga tidak menampilkan angka.
- **`clipDepth: 31` pada gelombang adalah masker.** Depth 17..31 (cid 23 & 25)
  hanya terlihat di dalam area gelombang; warna isi huruf cid 23 =
  `#35c0e9` (sama dengan gelombang) sehingga di atas gelombang terbaca
  putih/knockout. Direplikasi CSS `mask-image: wave.svg` pada `.pf-clip`
  (+ `mask-position-x/y` terpisah; dukungan Chromium sudah diuji) yang ikut
  naik bersama gelombang.
- Konsekuensi urutan depth: teks "loading" (59) ada **di atas** gelombang,
  jadi saat gelombang naik teks itu autentik "tenggelam" — bukan bug.
- Semua SVG (`logo.svg`, `logo-complete.svg`, `word-loading.svg`,
  `word-initializing.svg`, `wave.svg`, `banner.svg`) diekstrak dari shape pack
  asli lewat `tools/gen-preloader-svg.py` (viewBox terpusat di origin SWF, jadi
  CSS cukup memakai matriks PlaceObject asli). Tidak ada artwork karangan.
- Timeline fase complete (dari frame SWF): gelombang naik **linear 104 px**
  dari f46 -> f143 (3,92 s), wordmark cid 23 mengecil 1.5 -> 1.4 (f156-165),
  "loading" 1.0 -> 0.8 lalu hilang (f145-154), "Initializing..." muncul f157
  (`+0,52 s` setelah gelombang tenang). Default overlay memakai `--pf-speed:4`
  agar boot cepat; `?pf=faithful` = timeline 25 fps persis.
- Verifikasi terukur (bukan hanya screenshot): geometri state loading cocok
  dengan SWF — logo `164.19,149.97` (431.63x100.03), loading `336.75,248.97`,
  banner `110,300`; state complete: gelombang & mask di `y=134.17` (naik 104),
  wordmark complete skala 1.4, init opacity 1, loading hilang. Knockout terbukti
  dari piksel: 82% area huruf berwarna biru gelombang, ~5% garis putih.
- Bukti visual: `docs/preloader-loading.png`, `docs/preloader-wave.png`,
  `docs/preloader-complete.png` (dibuat `tools/preloadershot.cjs`).
- Gotcha yang sudah kena: (1) `.pf-wave` tanpa `position:absolute` membuat
  gelombang nyangkut di atas layar; (2) harness `file://` membuat `logo.svg`
  dan `word-loading.svg` 404 sehingga terlihat seperti aset rusak — pakai
  server statis + `<base href>`; (3) `logo.svg` sah "hampir kosong" bila
  dibuka sendiri karena viewBox terpusat origin SWF.

### Dissector SWF tag-level (`tools/swf-dissect`)

- Alat baru: `tools/swf-dissect/swfdump <file.swf>` / `--json`, dibangun dari
  parser open-source **SWFREtools** (`sporst/SWFREtools`, GPL-2.0) + `sporst/splib`.
  `build.sh` meng-clone upstream ke `.cache/swfre` (git-ignored) lalu compile
  hanya paket `parser` + `utils`; GUI Swing-nya tidak dipakai.
- Guna bagi repo ini: membaca SWF **biner** jadi struktur tag asli (DefineSprite +
  child tag, PlaceObject2, DefineEditText, DoAction) — pembanding artefak
  dekomposisi server yang sudah dinormalisasi (tanpa matriks/clipDepth per frame).
- Bukti uji 2026-12-13 (fixture Ruffle yang memang punya `test.swf`):
  `avm1/named_shapes` 883 B `FWS` v32 60 fps → 7 tag (DefineShape3, PlaceObject2,
  DoAction 800 B, ShowFrame, End); `avm1/clone_sprite_types` 1242 B **`CWS`**
  v8 24 fps → 21 tag termasuk DefineSprite(4), DefineMorphShape, DefineBitsJPEG4,
  DefineVideoStream. Output `--json` lolos `json.load()`.
- Keterbatasan yang sudah dipastikan: SWF asli Restaurant City **tidak lagi bisa
  diunduh**. `/swflib/preloader_asset.swf` → 403 Cloudflare; dengan Referer/Origin/UA
  → 404; dengan `?v=8ec1532b0a` → 404. `original/bundle-capture/manifest.json`
  hanya memuat turunan (`<x>.swf/library.json.bin`, `<x>.swf/shapes.pack.json.bin`),
  jadi server memang menyajikan hasil dekomposisi, bukan biner. Pipeline tetap
  memakai artefak server; `swfdump` menunggu SWF dari jalur lain (arsip/cache/user).
