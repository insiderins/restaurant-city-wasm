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
