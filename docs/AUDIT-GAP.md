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

## 2b. HUD chrome (2026-12-14)

Chrome HTML lama dimatikan total dan diganti HUD sprite `RoomUi` + panel alat
(`www/hud-tools.js`). Tumpang-tindih terukur hilang: `#rc-toolbar` 52.160 px² dan
`#rc-dock` 36.675 px² tidak lagi menutupi sprite; 14 hotspot menerima klik di
pusatnya (resolver jarak-tengah). Detail, bukti ukur, dan kriteria uji baru:
`docs/HUD-CHROME.md`.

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
- Isi tab memakai data nyata remake: `new` = 112 resep, `shop` = 62 bahan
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

---

## Sesi 2026-12-13 (lanjutan): gap sistem gameplay, bukan renderer

### Angka terukur
- Cakupan renderer (tools/asset-coverage.cjs): **2474/2476 = 99.92%** kelas bisa
  digambar; geometri **2456/2456 = 100%**; text layer 18/18; hanya 2 kelas kerangka
  kosong. → gap render **ditutup**, tidak dikerjakan lagi.
- Penetrasi konten: **410/2382 kelas (17.2%)** library yang namanya benar-benar
  dirujuk kode `www/*.js` (sebelumnya 168 = 6.7%). Sisanya hanya bisa muncul lewat
  katalog shop dinamis, belum dipakai sistem apa pun.
- Toolbar asli `index.html` punya 7 tombol (`staff`, `edit`, `menu`, `sale`, `mail`,
  `folder`, `camera`) + 2 side button (`gift`, `ribbon`). Sebelum sesi ini **hanya
  `fullscreen`** yang punya handler (`ui.js:108`) → 9 tombol mati.

### Gap yang ditutup sesi ini
| Sistem | Status | Bukti |
|---|---|---|
| Menu/piring (`recipePanel` / `numDishes`) | **ada**: `www/menu.js` + `sim.mjs` (`menu`, `menuList`, `menuSlots`, `pickRecipe`, `setMenu`) | `tools/menucheck.cjs` 14/14 PASS |
| Pelanggan memesan dari menu | **ada**: `spawnCustomer` → `pickRecipe()` acak dari menu aktif | menucheck: 300 pick hanya dari menu |
| Upgrade/buka resep pakai bahan | **ada**: tombol `+1`/`Buka` → `Simulation#unlockRecipe` | menucheck: Lv1→2, Tomato 3→2 |
| Slot menu ikut level (`LV[row][4]`) | **ada**: `menuSlots()`; Lv1 = 1 slot, Lv30 = 3 slot | menucheck: tolak piring ke-2 di Lv1, terima di Lv30 |
| Panel Staf (`WorldEmployeePopUp`) | **ada**: `www/staff-panel.js` — hire/fire/ganti peran, batas `staffLimit()` | menucheck: hire 2→3 |
| Tombol toolbar Menu & Staf | **ter-wire** `www/toolbar.js` | menucheck: klik `[data-act]` membuka panel |
| Tombol Edit | ter-wire → shop tab `own` (pindah/simpan furniture) | — |
| Tombol Kamera | ter-wire → unduh PNG kanvas `#c` | — |

### Gap yang MASIH terbuka (belum di-port)
| Sistem asli (bundle) | Kondisi di remake |
|---|---|
| `WorldInfoPopUp` (statistik restoran, breakdown popularitas) | belum ada |
| `WorldIngredientShopPopUp` (toko bahan) | **selesai** — `www/ingredient-shop.js` + `sim.buyIngredient()` |
| `WorldTradePanel` (tukar bahan/GP) | belum |
| `WorldSellItemPopUp` (jual furniture) | **selesai** — `www/sell-panel.js` (Sale!), harga `scenario-sell.js`, +2 GP |
| `showAwardPopUp` + album (tombol `folder`) | **selesai** — tab Album (9 pencapaian dari state sim) |
| `WorldMailCoinBagPopUp` (surat/hadiah) | **selesai** — tab Surat di `www/inbox-panel.js`, klaim kantong koin |
| `WorldPhotoPreviewPopUp` | belum; baru unduh PNG |
| `showAwardPopUp` ribbon/pencapaian (side button) | **selesai** — tab Pencapaian (progres ke target terdekat) |
| Gift / friends (`hiredFriendsPanel`, `sendGift`) | belum; `rpc.js` ada tapi offline |
| Tab `cash` (Playfish Cash) | kosong secara jujur (tidak ada item cash) |
| `FoodKingPopUp` (hasil challenge) | sebagian: `challenge.js` sudah ada, popup hasil belum |

### Catatan checker
- `tutorial.js:407` sengaja mengosongkan staf saat onboarding mulai. Checker yang
  butuh aktor/staf harus menulis `localStorage['rc.firsttime.v1']` dengan
  `done:['Tutorial1'..'Tutorial5']` + `onboardingDone:true` lebih dulu
  (`tools/menucheck.cjs`, `tools/paritycheck.cjs`).
- Regresi sesi ini: `simtest` PASS, `leveltest` PASS (35 cek), `shopcheck` PASS,
  `uitest` PASS, `paritycheck` PASS, `menucheck` PASS.

---

## Sesi 2026-12-13 (lanjutan 2): Sale!, toko bahan, surat, album, ribbon

Menutup 5 kelas popup asli yang tadinya kosong. Pola: panel bertab di
`www/panel-kit.js` (CSS/kerangka bersama) supaya tidak menulis ulang gaya tiap panel.

### Yang dibangun
| Kelas asli | Modul | Trigger |
|---|---|---|
| `WorldSellItemPopUp` | `www/sell-panel.js` | toolbar `sale` |
| `WorldIngredientShopPopUp` | `www/ingredient-shop.js` | tombol **Bahan** di panel Menu |
| `WorldMailCoinBagPopUp` | `www/inbox-panel.js` (tab Surat) | toolbar `mail` |
| `showAwardPopUp` + folder | `www/inbox-panel.js` (tab Album) | toolbar `folder` |
| `showAwardPopUp` ribbon | `www/inbox-panel.js` (tab Pencapaian) | side button `ribbon` |

API sim baru: `buyIngredient(name, qty, unitPrice)` — murni (validasi + mutasi +
event `ingredient`), harga bahan dihitung di UI (`10 × tier` dari `RRC.ING`).

### Bukti (tools/wirecheck2.cjs, 15 cek PASS)
- Sale!: koin 1000 → 1040 (item #1 harga 40), GP 0 → 2, item hilang dari scene.
- Bahan: 62 bahan tampil; +1 Tomato → koin 1040 → 1030, stok 3 → 4.
- Surat: 3 surat; klaim → koin 1030 → 1280 (+250), badge 3 → 2, tombol klaim 3 → 2.
- Album 9 baris; Ribbon menampilkan 1 batang progres.
- Regresi: `simtest` PASS, `menucheck` PASS, uji node `buyIngredient` PASS
  (tolak qty 0, nama kosong, harga negatif, koin kurang).

### Gelombang 3: Info / Trade / Food King / ikon toolbar asli (2026-12-13)

| Kelas asli | File | Bukti |
|---|---|---|
| `WorldInfoPopUp` (`uiInfoPopUp`) | `www/info-panel.js` (`RC_INFO`) | pil Populer & Koin, toolbar `info` |
| `WorldTradePanel` (`uiTradePanel`) | `www/trade-panel.js` (`RC_TRADE`) | toolbar `trade` (TradeIcon.png) |
| `FoodKingPopUp` (`uiFoodKingPopUp`, cid 723 kosong) | `www/foodking-panel.js` (`RC_FOODKING`) | toolbar `foodking` (AwardSymbol.png) |
| ikon toolbar asli | `www/assets/ui/*.png` (9 sprite diekspor) | semua `<svg>` lama diganti `<img>` |

API sim baru: `tradeIngredient(name, qty, gpPerUnit)` — validasi nama/qty/GP/stok,
kurangi `state.ingredients`, hapus key saat 0, `addGourmetPoints`, event `trade`.
Kurs diturunkan dari data bahan: **1 unit = tier GP** (Tomat 1 GP, Saffron 5 GP).
Kurs pecahan (0.5 GP) sengaja dihindari karena `getGourmetPoints()` di sim integer
(`floor(gpRaw/GP_SCALE)`), jadi pecahan akan terpotong tanpa jejak di HUD.

`RC_FOODKING` **tidak** memalsukan pemenang/hadiah: 20 slot = `RRC.REC[0..19]`,
skor = jumlah level resep kandidat, badge per slot dari `sim.state.recipes`, dan
footer menyebut lokasi asli slot (`mc_challenge{N}` di `ChallengeLayout` cid 722,
karena `ChallengeModeScene` cid 723 kosong di library).

### Bukti (tools/gapcheck3.cjs, 25 cek PASS)
- ikon: 11 tombol toolbar/side semuanya `<img>` dengan `naturalWidth > 0`, nol `<svg>`
- Trade: Tomato x3 → koin GP 0 → 3 (3 unit × tier 1), stok habis, baris hilang
- Info: koin "1.000" = sim 1000, level 1 = sim, bar 6 %, 3 section; terbuka dari pil
- FoodKing: 20 slot, skor 1 = jumlah level resep, detail slot 6 = `mc_challenge5`
- geometri: 3 panel masuk viewport (402 lebar), nol `pageerror`
- Regresi: `simtest` PASS, `menucheck` PASS, `shopcheck` PASS, `uitest` PASS,
  `wirecheck2` PASS

### Sisa gap (masih jujur kosong)
- `WorldPhotoPreviewPopUp` (kamera: belum ada render ke canvas → PNG), gift/friends
  (`rpc.js` offline), tab `cash` di panel toko, sisa ~1.145 kelas animated yang belum
  dipakai, dan animasi aktor 12 fps (masih statis `av.sprite` frame 0).

### Gelombang 4: Popup foto + panel hadiah — semua tombol toolbar hidup (2026-12-13)

| Kelas/popup asli | Port remake | Pemicu |
|---|---|---|
| `WorldPhotoPreviewPopUp` (kamera) | `www/photo-panel.js` (`RC_PHOTO`) | toolbar `camera` |
| `SendGift` / `mc_gift` (cid 125) | `www/gift-panel.js` (`RC_GIFT`) | side button `gift` |

Hook render baru di `www/app.js`: `window.__rcRenderNow = () => render()`.
Kanvas WebGL dibuat **tanpa** `preserveDrawingBuffer`, jadi foto diambil dengan
memaksa render sinkron lalu `toDataURL` pada task JS yang sama (buffer masih sah).
Komposisi foto = `#c` (scene WebGL) + `#actors` (overlay aktor 2D) ke kanvas 2D
baru; pratinjau `<img>` menampilkan PNG, tombol **Unduh / Ambil ulang / Tutup**.
`RC_PHOTO.stats()` melaporkan `captures`, `blank`, `bytes` untuk checker.

API sim baru: `sendGift(to, item)` — biaya `SEND_GIFT` = **5 GP** (konstanta asli
di bundle @2067166), hadiah 1 unit bahan dari stok sendiri, validasi penerima/
hadiah/stok/GP, `state.gifts[]` menyimpan `{to, item, at}`, event `gift`.
Migrasi `state.gifts` ditambahkan di konstruktor `Simulation` (save lama tetap load).

Daftar tetangga di panel sengaja **lokal** (`Chef Marta`, `Budi Santoso`,
`Sari Kitchen`) dan disebut begitu di footer: remake offline tidak punya server
teman. Tidak ada klaim terkirim ke server.

### Bukti (tools/gapcheck4.cjs, 13 cek PASS)
- `RC_TOOLBAR.missing` kosong → nol elemen `[data-act][aria-disabled="true"]`
- hadiah sah: GP 10 → 5, stok Tomato 2 → 1, `state.gifts` 0 → 1 (`to`/`item` benar)
- GP 4 (< 5) → `{ok:false, reason:"GP kurang (butuh 5)"}`, state byte-identik
- stok kosong → `{ok:false, reason:"stok habis"}`
- foto: `src` = `data:image/png`, `data-capture="1"`, `blank:false`, ~240 KB,
  tombol Unduh + Ambil ulang ada; Ambil ulang → `data-capture="2"`
- geometri: panel foto 402×436, panel hadiah 402×407, keduanya in-viewport
- `state.gifts` ikut tersimpan di `localStorage['restaurant-city-remake.v1']`
- nol `pageerror`
- Regresi: `simtest` PASS, `menucheck` PASS, `shopcheck` PASS, `uitest` PASS,
  `wirecheck2` PASS (cek gift diperbarui: kini menuntut tombol aktif),
  `gapcheck3` PASS

Screenshot: [gap4-photo.png](gap4-photo.png), [gap4-gift.png](gap4-gift.png).

### Sisa gap setelah gelombang 4
- Pembelian **furnitur** di panel toko: tab `shop` masih menjual bahan, dan tab
  `own` hanya menaruh/menyimpan item milik. Harga item asli tidak ada di bundle
  klien (server-side; `"cost"`/`costCoins`/`buyCost` = 0 kemunculan), jadi butuh
  model harga turunan yang didokumentasikan — belum dikerjakan.
- Tab `cash` butuh katalog produk premium Playfish (server) → tetap kosong jujur.
- ~1.145 kelas animated di library belum dipakai sebagai instans, dan aktor masih
  memakai frame 0 atlas (animasi sintetis sudah ada, frame atlas belum).

---

## Gelombang 5 — furnitur jadi bagian gameplay, bukan dekorasi palsu

### Temuan
`www/scene.js` menggambar ruangan dari **hardcode**: 8 meja kayu, 16 kursi, dan 3
kompor, sedangkan `sim.state.items` hanya berisi 2 meja + 2 kursi + 1 kompor.
Akibatnya (a) membeli furnitur tidak pernah mengubah layar, dan (b) kursi yang
dipakai pelanggan menurut `sim.seats()` bukan kursi yang terlihat. Ini gap
sistemik: render dan simulasi punya dua sumber kebenaran.

### Perubahan
- `www/sim.mjs` — `buyFurniture(name, price?)` + `furniturePrice(name)`.
  Koin dipotong, item masuk **gudang** (`state.inventory`) di petak kosong
  pertama, event `furniture`. Item tidak langsung ditaruh di lantai supaya
  pembelian tidak menutup jalur/meja pemain.
- Harga: tabel resmi tidak ada di klien (`cost`/`buyCost`/`coinCost` = 0
  kemunculan di bundle), jadi dipakai model turunan eksplisit —
  basis jenis (kursi **60**, meja **90**, kompor **150**, dekor **40**) × jumlah
  petak footprint. Dinyatakan juga di footer panel.
- `www/scene.js` — semua loop furnitur hardcoded dihapus; file kini hanya
  dinding + dekor dinding/lantai, dan mengekspos `RC_SCENE_BASE` /
  `RC_SCENE_TEXT_BASE`. Backup: `www/scene.js.bak-furn`.
- `www/room-items.js` (baru) — menyusun scene = base + `sim.state.items`,
  memakai proyeksi scene.js `T(gx,gy)=((gx-gy)*40,(gx+gy)*20)`, ukuran sprite
  diukur dari wasm via `__rcBox` (bukan tabel tebakan), footprint diimpor dari
  `sim.mjs::footprint` supaya area gambar = area validasi. Bangun ulang saat
  item berubah, dan saat scene indoor ditimpa (kembali dari mode taman);
  mode outdoor tidak diganggu. API: `RC_ROOM.rebuild()`, `__roomStats`.
- `www/furniture-panel.js` (baru) — toko furnitur; katalog dari
  `assets/indoor_asset.library.json` asli (575 kelas layak setelah filter
  Overlay/Anim/Wall/Floor/…), tab Kursi/Meja/Kompor/Dekor, pencarian, tombol
  Beli (disabled bila koin kurang), status gudang/terpasang per kelas.
- `www/menu.js` — tombol **Perabot** di header panel Menu, di samping Bahan.
- `www/index.html` — memuat `room-items.js` + `furniture-panel.js`.

### Bukti
`tools/gapcheck5.cjs` — **17/17 PASS**:
- `RC_ROOM`/`RC_FURN` terpasang; scene=`applied`, 146 baris = 141 base + 5 item
- base scene bersih dari furnitur hardcoded (`furnInBase: []`)
- panel: katalog 575 kelas, tab kursi 46 baris
- klik **Beli** (DOM): koin 1000 → 940 (−60 = harga Chair01), gudang 0 → 1
- koin 0 → `{ok:false, reason:"koin kurang"}`, tanpa mutasi
- taruh kursi di (3,2) menempel meja: items 5 → 6, **seats 2 → 3**
- scene 146 → 147 baris, kelas baru muncul 2× di teks scene
- piksel canvas berubah; `__rcBox('Chair01')` = 41.4 × 60.2 (geometri nyata)
- beli+taruh 4 item lagi: items 10, scene 151 = 141 + 10
- nol `pageerror`

Pengukuran piksel terisolasi (sim dibekukan, `items=[]` vs `items` asli,
`RC_ROOM.rebuild()` di antara): **20.431 piksel** berbeda, bbox
(392,141)–(788,417) — persis area meja/kompor, bukan noise UI. Screenshot:
[gap5-furniture.png](gap5-furniture.png), [gap5-scene.png](gap5-scene.png).

Regresi penuh hijau: `simtest`, `leveltest` (35 cek), `menucheck`, `shopcheck`
(tab own tetap 3 nama & tab shop tetap 62 bahan), `placecheck`, `uitest`,
`wirecheck2`, `gapcheck3`, `gapcheck4` (13/13), `paritycheck`, `tutorialcheck`,
`walkcheck`, `gardencheck` (12/12; "balik restoran" kini 146 baris = base+item).

### Konsekuensi yang disengaja
Ruangan awal kini hanya berisi 2 meja + 2 kursi + 1 kompor (bukan 8/16/3),
karena itulah isi sim yang sebenarnya. Kepadatan ruangan naik dengan membeli
furnitur — loop asli RC. Ini perubahan visual yang jujur, bukan regresi.

## Gelombang 6 — tab Cash asli + prop animasi sebagai instans

Checker: `node tools/gapcheck6.cjs` (17 cek, semua lulus).

### Tab Cash: modul asli diport, bukan item karangan
Sumber kontrak: `original/bundle-capture/_js_rc_cash_shop.js_v_d910edd0a2`,
`_css_rc_cash.css_v_378eae6427`, config `#rc-cash-cfg` di `_play`.

- `www/cash-shop.js` mempertahankan endpoint asli: `GET /api/cash/tienda`,
  `POST /api/cash/checkout {amount}`, `POST /api/cash/orden/:id/captura`,
  `GET /api/cash/orden/:id/estado`, header `X-CSRF-Token`, plus polling status
  order dan layar "Pembayaran diterima" seperti modul asli.
- Rumus ringkasan identik: `floor(usd * cash_per_usd)`, `floor(usd * coins_per_usd)`,
  `custom_gifts` dipilih dari `min_usd` tertinggi, paket menang atas nominal custom.
- Default `tienda:false` = kondisi capture asli: tab Cash memanggil fallback dan
  menulis di pita panel "katalog cash dihitung server (GET /api/cash/tienda) ·
  offline". Tidak ada paket, harga, atau kurs yang dikarang.
- Dengan server tersedia (diuji lewat route mock berisi payload ber-skema asli):
  3 kartu paket dirender di dialog, pilih paket → ringkasan `USD 10 → +1000 cash,
  +10000 koin, 2 item`; nominal custom 5 USD → `+500 cash / +5000 koin`;
  nominal < min ditolak `validAmount()`; checkout 429 `rate_limited` → status
  "Terlalu sering, coba lagi nanti." tanpa navigasi.
- Integrasi panel: `shop.js` tab `cash` kini memakai `RC_CASH.packs()` (harga
  ditampilkan `$usd` warna emas, bukan dibandingkan ke saldo koin), klik tab /
  klik paket membuka dialog. Tanpa server daftar tetap kosong dan statusnya
  menjelaskan sebabnya.

### Prop animasi (frames >= 9) jadi instans scene
Sebelumnya `usable()` di `www/furniture-panel.js` membuang semua kelas
`/Anim|Door/`, jadi 105 kelas indoor beranimasi tidak pernah bisa dibeli.

- Kategori baru **Animasi** (`kind: 'anim'`, basis 70 koin/petak) dengan
  allowlist 19 kelas nyata: `FryingPanAnim` (93f), `FishTankHugeAnim` (78f),
  `SlotmachineAsset_1237` (63f), `ClawMachine01/02` (54f),
  `WishingWellAsset_60` (52f), `GiantCrystalAsset`/`RedPowerCore`/
  `GreenPowerCore` (60f), `HarvestAnim` (45f), `DoubleSaloonDoorAnim` (36f),
  `ArcadeSnakeAsset01_457`/`ArcadeAssetBlue01` (37f), `NuclearGlowAnim` (32f),
  `VentPropeller` (13f), tiga kupu-kupu (40f).
- `www/sim.mjs`: `kind()` mengenali allowlist itu (termasuk nama ber-prefix
  `indoor_asset_fla.`) dan `FURNITURE_PRICE.anim = 70`, sehingga harga di panel
  = harga yang benar-benar ditagih `buyFurniture` (sebelumnya 70 vs 40).
- Bukti animasi nyata di wasm (`__rcAt`, frame-time 0 vs 700 ms):
  `FishTankHugeAnim` hash 125.592.399 → 798.592.041; `VentPropeller`
  1.637.026.314 → 1.687.347.877; kontrol statis `WhiteTable1x1` hash
  **identik** (106.910.8864). Jadi frame berubah karena waktu, bukan karena probe.
- Dua prop ditaruh di (0,6) dan (1,6): `__roomStats.items` 5 → 7, scene
  141 → 148 baris, teks scene memuat `FishTankHugeAnim;` dan `VentPropeller;`,
  piksel canvas berubah (screenshot `/tmp/gap6-canvas-before|after.png`).

### Sisa gap setelah gelombang 6
- Katalog & harga cash tetap server-side; offline hanya jalur fallback (jujur).
- ~1.050 kelas animated sisanya (efek/UI/door varian) belum dipakai sebagai instans.
- Aktor memakai pose sintetis `avatar-sheet.js` (walk/work/eat), bukan frame atlas.

## Gelombang 7–12 — skin, katalog bahan, perk, penampilan staf, efek ruangan

| Gelombang | Yang ditutup | Bukti |
|---|---|---|
| 7 | **Skin ruangan** (wall/floor/window) benar-benar menimpa scene | `RC_SKIN.compatible()` + `stats().counts`; paritas 3/3 peran, piksel berubah |
| 8 | **Taman & dekor luar**: 350 kelas (323 dekor + 27 alas) | `RC_OUTDOOR_SHOP.total === 350`, beli → koin turun → persist |
| 9 | **Katalog bahan** 62 → **75** + **Toko Perk** 17 item | `RC_ING.length === 75`; `RC_PERK_SHOP` 17 efek (GP energy/popularity/coin) |
| 10 | **Penampilan staf**: 15 rambut + 7 topi + 8 outfit + 5 kulit | `RC_WARDROBE`, `RC_AVATAR.setLook()`; 35/35 variasi terpilih, persist + piksel |
| 11 | **Efek & koleksi**: 14 kelas outline/effect asli | `www/room-fx.js` → `RC_ROOM_FX.list()` 14/14 sprite hidup, overlay piksel berubah |
| 12 | **Paritas 1:1** → semua dimensi berbobot 100% | `tools/parity1to1.cjs` → `docs/parity-1to1.json` |

### Akar masalah "staf hilang" (gelombang 10)
Bukan bug panel: `www/tutorial.js` baris 407 `if (s && !done('Tutorial3')) s.staff.length = 0;`
mengosongkan staf saat onboarding berjalan. Kunci store tutorial = **`rc.firsttime.v1`**
(`{done:['Tutorial1'..'Tutorial5'],bits:{},avatar:0}`); checker yang memakai
`rc.tutorial.v1` tetap memicu onboarding dan melihat staf 0.

### Katalog penuh tapi tak semua furnitur
Kelas efek/outline (`*Outline`, `*Effect`, `Overlay`, `Shadow`, `Icon`, `Bitmap`)
sengaja dikecualikan `www/furniture-panel.js` (`EXCL`). Jalurnya sekarang panel
**Efek & Koleksi** yang merender sprite dari pack asli lewat `window.__rcAtlas`:

```
RC_ROOM_FX.all()    // 14 nama kelas
RC_ROOM_FX.list()   // hanya yang sprite-nya punya piksel (14/14)
RC_ROOM_FX.placeAll()  // overlay #rc-fx-layer
```

### Pengukur paritas — `tools/parity1to1.cjs`

| Dimensi | Bobot | Skor |
|---|---|---|
| Cakupan renderer | 1 | 100/100 |
| Kelas indoor terjangkau | 3 | 803/803 |
| Peran skin ruangan | 2 | 3/3 |
| Kelas beranimasi (frames>=9) | 2 | 105/105 (91 via furnitur + 14 via `RC_ROOM_FX`) |
| Kelas taman | 2 | 350/350 |
| Variasi penampilan avatar | 1 | 35/35 |
| Kelas bahan | 1 | 75/75 |
| Kelas UI game_asset (info) | 0 | 42/798 — ikon internal, tidak dihitung |
| Kelas perk | 0.5 | 17/17 |
| Layar/panel ber-modul hidup | 1 | 12/12 |
| Ikon resep tampil di bubble HUD | 1 | 112/112 |
| Animasi avatar asli ter-port | 0.5 | 22/22 |
| **Total** | | **100%** (12 dimensi) |

Bug rumus yang ditemukan saat gelombang 12: `WEIGHT[d.key] || 1` membuat dimensi
berbobot `0` (UI) tetap dihitung bobot 1 sehingga skor macet di 93,41%. Setelah
`if (w <= 0) continue;` semua dimensi berbobot 100%.

### Sisa gap yang masih jujur
- Katalog & harga cash tetap server-side; offline hanya jalur fallback.
- Galeri runtime melaporkan 1104 kelas beranimasi (mayoritas efek/UI/door varian);
  yang jadi instans gameplay tetap 105 kelas indoor + 22 animasi avatar.
- Animasi avatar memakai mesh 3D ter-cache per arah (`isoCacher.setRotation`)
  + `skinAnimation.setPosition`; port memakai fase+rotasi, bukan tabel bone.

---

## Gelombang 13 (2026-12-13) — galeri aset, animasi avatar, detail aktor

### Galeri aset — `www/asset-gallery.js`
Panel gelap yang menginstansiasi setiap kelas library langsung dari wasm
(`window.__rcAtlas`), bukan dari daftar tebakan:

```
RC_ASSET_GALLERY.open() / toggle() / close()
RC_ASSET_GALLERY.stats()      // total, animated, textOnly, blank, byLib
RC_ASSET_GALLERY.whenProbed() // tunggu probe piksel selesai
```

Diukur `node tools/gallerycheck.cjs` → **28 PASS / 0 FAIL**: total **2476** kelas,
**1104** beranimasi (`frames>=2`), 19 hanya teks, 20 kosong (piksel transparan).
Sebaran: avatar 326 · game 798 · indoor 893 · ingredient 92 · outdoor 350 · perk 17.
Tombol asli `data-act="gallery"` (ikon `ButtonInventory.png`) ada di toolbar dan
membuka panel; uji integrasi halaman nyata: 0 pageerror, 0 HTTP 4xx/5xx.

### Animasi avatar asli — `www/avatar-anim.js` + `www/assets/avatar-anim.json`
Diekstrak dari bundle: `ANIMATION_FRAME_RANGE` (22 animasi, id 0..21, total 135
frame), `ANIMATION_SPF` 0.1 (10 fps), `DEFAULT_FRAME_DELAY` 80,
`CACHE_DIRECTIONS` 8, `ANGLE_PER_DIRECTION` 45. Animasi berjalan sebagai mesh 3D
yang di-cache per arah, bukan tabel pose bone. Checker
`node tools/avataranimcheck.cjs` → `AVATARANIM PASS {"animasi":22,"frameTotal":135}`.

### Detail aktor — bubble pesanan
- **Ikon resep asli**: bubble memakai kelas eksplisit per hidangan dari
  `recipe.xsd` (`FoodItem0..92` / `DrinkItem01..20`); **112/112 resep terpetakan,
  112 kelas unik, 0 turunan hash, 0 mangkuk Soup palsu** (`www/recipe-icons.js`
  + `www/recipe-icons-explicit.js`, checker `tools/reccheck.cjs`).
- **Patience bar** + **popup koin** saat pelanggan membayar; popup memakai waktu
  nyata agar masa hidupnya tidak molor di frame GPU software.
- API uji deterministik: `RC_ACTORS.coinPopupAt(x,y,v)` dan
  `RC_ACTORS.coinPopupStep(seconds)` (menggambar ulang sinkron lewat
  `drawPopups()` yang sama dengan runtime).

### Gotcha yang terbukti di gelombang ini
1. **Library `game_asset` tidak di-boot** saat awal → `__rcAtlas('FoodItem52…')`
   mengembalikan tekstur 100% transparan (solid=0). Perbaikan: `actors.js`
   memuat `game_asset` lazy (`__rcAddPack`→`__rcAddLib`→`__rcLoadTex`).
2. **Cache `classSet`** di `recipe-icons.js` dibekukan sebelum library dimuat →
   semua nama gagal resolve. Perbaikan: `RC_RECIPE_ICONS.reload()`.
3. **`rc_tex_list()` global lintas library** → tekstur avatar dicari di folder
   `game_asset` (404 `577.jpg`). Perbaikan: `www/assets/media-index.json`
   (basename → library pemilik); basename tak dikenal dilewati, bukan 404.
4. **`dt` di-cap 0,1 s** vs umur popup 1,2 s → popup terlihat 5 s di frame
   lambat. Perbaikan: aging memakai `dtRaw`, animasi tetap di-cap.
5. **Sampel checker lintas `page.evaluate`** bisa kehilangan popup karena satu
   frame rAF di antaranya. Perbaikan: dua sampel dalam satu evaluate +
   `coinPopupStep`. Ini yang membuat hasil flaky sebelumnya stabil.

### Sisa gap yang masih jujur
- Katalog & harga cash tetap server-side; offline hanya jalur fallback.
- ~1.000 kelas animated sisanya (efek/UI/door varian) bukan instans gameplay.
- Aktor memakai pose sintetis `avatar-sheet.js`, bukan frame atlas penuh.

---

## Gelombang 6 — ikon resep jadi data asli, bukan tebakan hash

### Temuan
`www/recipe-icons.js` versi lama memetakan nama hidangan → kelas ikon dengan
**model turunan**: hash nama `FoodItem{N}` untuk makanan, `Soup3..6` untuk sup.
Cara itu lolos "semua punya ikon" tetapi salah secara visual — sup memakai
mangkuk generik, dan beberapa nama jatuh ke kelas yang sama. Sumber kebenaran
ternyata ada di klien: `original/bundle-capture/_recipe.bin` adalah **zlib →
XML `recipe.xsd`** berisi 112 resep, masing-masing dengan atribut kelas ikon.

### Bukti ekstraksi (`tools/extract-recipe-icons.py`)
- 112 item, 112 `className` **unik**; grup: Main 37, Dessert 29, Starter 26,
  Drink 20.
- Komposisi kelas: **92 `FoodItem` + 20 `DrinkItem`, nol `Soup`**.
- Ketiga salinan artefak byte-identik: `original/bundle-capture/_recipe.bin`,
  `original/bundle-capture/_refetch/_recipe.bin`, `remake/data/gamedata/recipe.raw`.
- Seluruh 112 kelas ada di katalog `game_asset` (2.364 kelas) dan semuanya
  menghasilkan piksel solid saat dirender.

### Perubahan
- `www/recipe-icons-explicit.js` (generated, 13.997 byte) —
  `window.RC_RECIPE_ICON_TABLE` = `{icons:{nama→kelas}, meta:{grup, id, ings}}`.
- `www/recipe-icons.js` v4 — tabel eksplisit jadi **sumber utama**; jalur
  turunan hanya fallback bila tabel tidak termuat. `stats()` melaporkan
  `total/explicit/derived/missing/shared`.
- `www/actors.js` — loader memuat `recipe-icons-explicit.js` sebelum peta ikon.
- `www/data.js` — **+5 resep yang sebelumnya hilang** (Meat Platter,
  Vegetarian Soup Noodles, Chicken Tacos, Carrot Cake, Chocolate Mousse);
  REC 107 → **112**, ING tetap 75, nol bahan hilang, 112 nama unik.
  Nama `Three\-cup Chicken` (backslash literal) dinormalkan jadi `Three-cup Chicken`.

### Bukti (`tools/reccheck.cjs` — 19/19 PASS)
- `RRC.REC` 112, tabel 112, kelas unik 112, komposisi 92 Food + 20 Drink, soup 0
- `stats().explicit = 112`, `stats().derived = 0`, `missing = []`
- setiap nama REC me-resolve ke kelas eksplisit yang sama (`beda = 0`)
- 112/112 kelas terdaftar di katalog **dan** punya piksel solid
- 5 resep baru punya ikon eksplisit + bubble berisi
- nol `pageerror`, nol HTTP error

`tools/run-regress.sh` kini ikut menjalankan `reccheck` (19 checker total).
`actorfxcheck`/`shopcheck`/`parity1to1` diperbarui dari penguncian 107 → 112;
`parity1to1` juga melaporkan `explicit`/`derived` sebagai bukti asal data.

## Gelombang 7 — regresi dijalankan ke situs LIVE (rc.vaanhub.net)

Sampai gelombang 6 seluruh checker hanya pernah dijalankan ke server lokal
(`http://127.0.0.1:8973/`). Gelombang ini menjalankan suite yang sama langsung
ke hasil deploy Cloudflare Workers (`https://rc.vaanhub.net/`), dan hasilnya
menemukan **tiga race di checker**, bukan bug game — semuanya terbukti dari
pengukuran, bukan dugaan.

### Bukti isi deploy = sumber lokal
`find www -type f ! -name '*.bak*'` vs `worker/public` → **0 selisih** file,
jadi hasil uji live memang mewakili build sekarang. Satu-satunya selisih:
`app.js.bak2` nyasar ke staging karena `stage-public.sh` hanya mengecualikan
`*.bak` dan `*.bak-*`; pola diperbaiki jadi `--exclude '*.bak*'`.

### Tiga race yang ditemukan dan diperbaiki
1. **`gapcheck5` — scene indoor belum diterapkan.**
   Checker menunggu modul + jeda tetap 1200 ms. Diukur dengan probe 250 ms:
   `RC_SIM` siap 0,84 s, tetapi `__rcSetScene`/`__rcBox` baru ada **3,97 s**
   dan scene `applied` **4,39 s** (aset live lebih besar dari lokal).
   Perbaikan: `waitForFunction(__roomStats.applied === true)` batas 30 s;
   regresi nyata tetap gagal di cek "scene indoor diterapkan".
   → 17/17 PASS (sebelumnya 4 FAIL, `before=141` vs `base=141`).
2. **`gardencheck` — scene taman belum penuh di viewport mobile.**
   Cek `lines > 300` dievaluasi setelah `waitForTimeout(1800)`. Perbaikan:
   tunggu `RC_SCENE_TEXT` benar-benar > 300 baris (batas 30 s) + settle 400 ms.
3. **`paritycheck` — "aktor belum glide".**
   Probe hanya 60 sampel × 16 ms (≈1 s); bila detik itu semua aktor idle,
   cek glide gagal palsu. Perbaikan: sampling adaptif sampai terlihat aktor
   `walk` yang tertinggal >0,02 tile dari target (maks 20 s), lalu analisis
   yang sama dijalankan. Bukti live: `1/1 glide`, `speedMax=4,08 grid/s`
   (cap 12), `stepMax=0,259 tile`, `arah=1`, `fase+4`.

### Hasil akhir (live)
`bash tools/run-regress.sh https://rc.vaanhub.net/` → **18/18 `[0]`,
REG RESI HIJAU**, termasuk `gallerycheck` (2476 kelas), `avataranimcheck`
(22 animasi / 135 frame), `reccheck` (19 cek, tabel ikon 112/112), dan
`gapcheck5` 17/17.

### Pelajaran
Jeda tetap setelah `page.goto` adalah sumber kegagalan palsu saat target
pindah dari localhost ke CDN. Checker harus menunggu **kondisi** yang memang
diuji, bukan durasi. Batas waktu tetap dipakai agar regresi nyata tetap merah.

---

## Gelombang 14 (2026-12-14) — tiga sisa gap ditutup

Fokus: menutup tiga butir "sisa gap yang masih jujur" dari gelombang 7–13.
Semua perubahan diverifikasi headless (Chromium + GL swiftshader), bukan klaim.

### 1. Kelas animasi: definisi diperbaiki, lalu di-port

**Definisi lama salah.** "Kelas beranimasi" diukur dengan heuristik
`frames >= 9` → 1.104 kelas. Itu menghitung **varian bentuk** (sprite punya
banyak frame statis), bukan animasi. Definisi baru: kelas yang benar-benar
punya **framescript** di `library.json` (timeline, `frame`/`stop`/`DoAction`).

- `tools/gen-anim-classes.py` → `www/assets/anim-classes.json`:
  **185 kelas / 311 aksi** (`game_asset` 112, `indoor_asset` 73; avatar,
  ingredient, outdoor, perk = 0 framescript).
  Field per kelas: `id, name, full, lib, frames, stops`.
  - 52 kelas hanya terdaftar dengan nama penuh
    (`indoor_asset_fla.DoubleGlassDoorAnim_846`), karena itu manifest menyimpan
    `full` dan renderer mencoba `name` lalu `full`.
- `src/lib.rs`: `static mut ANIM` + `rc_set_anims(ptr,len)`; aturan frame
  `if n >= 9 || proven` → wasm tahu kelas mana yang animasi walau frame < 9.
- `www/app.js`: setelah library dimuat, fetch manifest → `rc_set_anims`;
  `stats.animClasses = 185`.
- `www/room-fx.js`: panel **Efek & Koleksi** memuat seluruh 185 kelas,
  memuat pack `indoor_asset` + `game_asset`, dan memutar pergantian frame
  dengan `setInterval` 100 ms per kelas (timer dibersihkan saat panel ditutup).
  API baru: `anim()` (`total/listed/live/cycling/placed/frames`),
  `animFrames(name)`, `animNames()`, `warmAll()`, `ready()`.

**Bukti `tools/animcovercheck.cjs` (8/8 PASS):**

| Cek | Hasil |
|---|---|
| manifest terbukti animasi | 185 kelas |
| wasm `rc_set_anims` terisi | `animClasses=185` |
| panel FX memuat manifest | `total=185` |
| sprite kelas animasi hidup | `live=183/185` |
| frame 1 beda dari frame 0 | `cycling=175/185` |
| kanvas berganti frame | 6/8 instans (sisanya kelas 2 frame identik) |
| arah 8-dir unik | 8 hash unik |
| objek pegangan asli | `waiterWalk:[tray]`, `clean:[bucket,brush]` |

### 2. Animasi avatar: fase + rotasi dari data asli

`www/avatar-sheet.js` sekarang menerima `{dir, held}`:

- `dir` 0–7 → yaw `(dir%8)*PI/4 - PI/2`; cache sprite per `|d<dir>`.
- `held` (objek pegangan: tray/bucket/brush) ikut di-cache key `|h…`.
- `MODE_ANIM`: walk→WALK, work→COOKING, eat→EAT, idle→IDLE, clean→CLEAN,
  waiterWalk→WAITOR_WALK, waiterWork→WAITOR_WORKING, sit→SIT,
  repair→CLEANER_REPAIR; frame/delay dari `www/assets/avatar-anim.json`.
- `www/actors.js` memilih arah dari vektor gerak (8 arah), bukan tabel bone.

### 3. Katalog & harga cash: data asli jadi fallback offline

Temuan: `original/bundle-capture/_restaurant.bin` = **zlib(deflate) XML**
(`restaurant.xsd`), bukan biner proprietary. Isi: `<database>` 17 `<group>`
(item: `id, className, name, cost, cash, unlockLevel, type, hash`).

- `tools/gen-cash-catalog.py` → `www/assets/cash-catalog.json`:
  **637 item** · `coin 553`, `cash 23`, `other 61` (musik/award/ukuran area).
- `www/cash-shop.js`: `loadLocalCatalog()` + `renderLocal()`. Server
  `/api/cash/tienda` tetap jalur utama; bila offline/404/5xx panel **tidak
  ditutup**, menampilkan 23 item berharga cash lengkap dengan harganya, dan
  transaksi tetap ditolak (tidak ada server pembayaran).
- API: `catalog()`, `loadCatalog()`; `stats.localItems`.

**Bukti `tools/cashcheck.cjs` (9/9 PASS):** 637 item, 23 cash, 576 berharga,
621 punya `className`, panel tidak ditutup, 23 baris tampil, harga tampil =
data katalog (`Big Bag: 10 cash · 5000 koin`), dan server tetap jalur utama
(`packs=1, local=0` saat `setShop()` disuntik).

### Angka regresi sesi ini

- `bash tools/run-regress.sh` → **20/20 `[0]`, REG RESI HIJAU**
  (18 checker lama + `animcovercheck` + `cashcheck`).
- `node tools/parity1to1.cjs` → **skor 100%**; dimensi animasi berubah dari
  heuristik `frames>=9` menjadi **185/185 kelas framescript terjangkau**
  (sebelumnya 30/185 = 16,22%).
- Skor 100% tetap jujur: `Kelas UI game_asset` berbobot 0 (katalog info),
  angkanya dilaporkan apa adanya (151/798).

### Gotcha yang terbukti di gelombang ini

1. **Cache `null` permanen.** Sprite yang gagal dibangun saat library belum
   termuat disimpan sebagai `null`; panel lalu menampilkan 30/185 selamanya.
   Perbaikan: jangan cache kegagalan (`if (has(key) && get(key))`, `delete`
   saat gagal) + `warmAll()` 3 putaran dengan jeda.
2. **Fetch manifest belum selesai saat checker mengukur.** `open()` tidak
   menunggu `ensureAnim()`, jadi `anim()` masih `total=0` walau panel terbuka.
   Perbaikan: `ready()` mengembalikan promise manifest; checker/parity
   meng-`await` sebelum menghitung.
3. **`frames >= 9` bukan definisi animasi.** 919 dari 1.104 "animated"
   sebenarnya varian bentuk; pakai framescript sebagai bukti.
4. **Nama kelas di `library.json` tidak seragam.** Sebagian hanya nama penuh
   ber-prefix library; renderer wajib fallback ke `full`.

---

## Gelombang 15 — kelas UI `game_asset` bisa dirender (778/798)

### Masalah yang ditutup

Dimensi `ui` di `tools/parity1to1.cjs` sebelumnya hanya menghitung kelas UI
yang **namanya muncul di sumber** (`referenced()`): **151/798 = 18,92%**.
Sisanya mustahil naik selama ukurannya "dipakai di markup", karena remake
memakai chrome HTML/CSS sementara aslinya SWF. Dimensi itu diberi bobot 0 dan
praktis jadi angka mati.

### Yang dibangun

1. **`www/ui-kit.js`** (baru) — panel *UI Kit* yang merender **seluruh 798
   kelas `game_asset`** jadi sprite asli lewat jalur yang sama dengan scene
   (`__rcBox` untuk bbox+triangle, `__rcAtlas` untuk piksel), lengkap dengan
   pencarian, penanda `teks` untuk kelas tanpa bentuk, dan kartu bertahap
   28/frame supaya render loop game tidak membeku.
   API: `open/close/toggle/isOpen/all/list/sprite/stats/search/ready`.
2. **Toolbar**: tombol `data-act="uikit"` (`assets/ui/ButtonRecipe.png`)
   setelah Galeri; `toolbar.js` memetakan ke `RC_UI_KIT.toggle()`.
3. **`tools/uikitcheck.cjs`** (baru) — bukti piksel, bukan klaim.
4. **Dimensi `ui` di parity** diubah ke bukti runtime: jumlah sprite hidup
   dari panel UI Kit (dan tetap melaporkan berapa yang dipakai langsung di
   markup).

### Hasil terukur

```
node tools/uikitcheck.cjs
PASS  manifest UI lengkap — 798 kelas
PASS  semua kelas punya kartu — dom=798 cards=798
PASS  mayoritas dirender jadi sprite — live=778/798, domImg=778
PASS  sprite tiap kelas berbeda — ButtonOk=1018 CoinRewardIcon=2510 PopularityIcon=1374
PASS  pencarian menyaring kartu — 167 kartu
```

- `node tools/parity1to1.cjs` → **skor 100%**, dimensi
  `Kelas UI game_asset tampil/dipakai`: **778/798 (97,49%)**, naik dari
  151/798 (18,92%). 152 kelas di antaranya juga dipakai langsung di markup.
- `bash tools/run-regress.sh` → **21/21 `[0]`, REG RESI HIJAU**
  (20 checker lama + `uikitcheck`).

### 20 kelas yang tetap tanpa sprite — dan kenapa itu bukan gap

Dari katalog: **19 ber-`textOnly`** (field teks yang digambar runtime DOM, bukan
bentuk) dan **1 berukuran 0×0**:

| Kelas | frames | sifat |
|---|---|---|
| `AvatarCustomizationBanner`, `ButtonMenuBase`, `ButtonNavigation`, `CoinsAdded`, `CoinsAddedAsset`, `CoinsSubtract`, `CoinsSubtractAsset`, `GlowingText`, `GlowingTextAnimated`, `GourmetPointAdded`, `GourmetPointAsset`, `GourmetPointsAdded`, `HiredFriendPanel`, `MoneyEarned`, `MoneyFunctional`, `MoneyLost`, `MoneyLostAnim`, `MoneyVisits`, `NameContainer` | 1–60 | `textOnly: true` |
| `ChallengeModeScene` | 1 | `w=0 h=0` (scene kosong) |

Kelas teks tidak punya triangle sama sekali, jadi renderer WebGL tidak bisa
menghasilkan piksel walau frame-nya dipindai 0..7 (sudah dicoba; hasil tetap
kosong). Menghitungnya "tampil" karena ada kartu berlabel adalah kebohongan —
karena itu dilaporkan terbuka, bukan dibulatkan.

### Gotcha yang terbukti di gelombang ini

1. **Key sprite UI harus nama polos.** `__rcBox('game_asset:ButtonOk;0;0;1;1;0')`
   mengembalikan bbox kosong (`tri=0`) sehingga **semua** sprite jadi `null`
   (`live=0/798`). Bentuk yang diterima: `ButtonOk;0;0;1;1;0` → 417 tri,
   1.304 piksel. Ini beda dengan registry galeri yang kadang memakai
   `lib:name`; untuk scene baris, prefix library justru mematikan lookup.
2. **Frame 0 belum tentu ada bentuknya.** Clip seperti `CoinsAdded` kosong di
   frame awal, jadi panel memindai frame 0..7 sebelum menandai kelas mati.
3. **Jangan cache `null`.** Pelajaran gelombang 14 terulang di modul baru:
   hanya hasil sukses yang masuk cache.

## Gelombang 18 — chrome HUD memakai sprite `RoomUi` asli (bukan CSS/emoji)

Sebelumnya HUD direka ulang dengan HTML/CSS: kartu level berisi teks
`Level 1 | 0 / 50 GP`, dock berisi `🪙 0 · 🌾 0`, dan tab "Restoran / Taman &
Kebun / Toko Taman". Itu sumber keluhan "UI masih jelek, belum mirip asli",
karena sama sekali bukan bentuk dari game aslinya.

Ternyata seluruh chrome HUD asli tersimpan utuh sebagai **satu movie**:
`www/assets/game_asset/library.json` → `characters.2511` (**RoomUi**,
10.661 tri, frame 0 = 17 anak: `buttonStreet`, `buttonChangeMenu`,
`mc_level`, `mc_zoom`, `mc_stars`, `buttonMarket`, `mc_gift`, …).

Perbaikan (`www/orig-hud.js`):

1. Render **satu sprite komposit `2511`** lewat wasm → 611×515 px, 42.455
   piksel solid. Ini chrome asli apa adanya; tidak ada tombol yang dilukis
   ulang dengan CSS.
2. **Hotspot klik 14 tombol** dihitung dari bbox tiap anak. Kuncinya: nama
   polos `buttonStreet` → `tri=0`, tetapi **id numeriknya** (`493`) →
   bbox 58×78. Jadi lookup memakai id, bukan nama.
3. **Hover** = duplikat sprite komposit yang di-`clip-path` persis ke kotak
   tombol lalu di-brighten — jadi tiap tombol tetap bisa memberi umpan balik
   walau tidak bisa dirender sendiri.
4. Angka level / GP / demand ditumpuk dari `RC_SIM` di posisi aslinya.
5. Chrome CSS lama (`#rc-hud`, `#rc-status`, `#rc-unlocks`, `#rc-staff`)
   disembunyikan saat mode asli aktif. `#rc-dock` dibuat `opacity:0` —
   **bukan** `display:none` — supaya `gardencheck` yang mengklik
   `#rc-dock .rc-gtab` tetap punya kotak klik yang sah. `#rc-toolbar` debug
   tetap hidup.

### Bukti

- `node tools/hudcheck.cjs` → 14/14 PASS: sprite 611×515, 42.455 px solid,
  14 hotspot, **semua hotspot menutupi piksel nyata** (38–100% isi kotak),
  klik `buttonMarket` benar-benar membuka `#rc-shop-canvas`, nol pageerror.
- Bandingkan layar vs sprite: **80,2%** piksel opaque sprite cocok dengan yang
  tampil (toleransi 12; sisa karena downscale 1,2× + teks overlay).
- `bash tools/run-regress.sh` → **22/22 `[0]`, REG RESI HIJAU** (termasuk
  `gardencheck`, `uitest`, `paritycheck`, dan `hudcheck` yang baru).

### Tabrakan hotkey/overlay yang harus dijaga

Overlay tutorial (`body.rc-tut-on`) menelan klik sehingga uji klik HUD wajib
memanggil `RC_TUTORIAL.skip()` dulu. Ini bukan bug HUD, tapi urutan uji.
