# Restaurant City (restaurantcity.fbgamesweb.com) — hasil reverse bundle asli

Status: bundle `/play` **berhasil disadap** (150 file, 21 MB) memakai sesi login user.
Tanggal: 2026-12-10. Metode: cookie sesi → Chromium lokal (IP residensial) → sadap network.

## Stack sebenarnya

Ini **bukan** remake baru. Ini klien Restaurant City asli (Playfish) yang di-transpile
dari Flash/AS3 ke JavaScript, dengan aset SWF asli disajikan ulang per-path.

| Lapisan | Bukti |
|---|---|
| Kelas asli | `/js/dist/reflection.json.bin` (399.391 B) berisi **801 kelas AS3**: `com.playfish.games.cooking.*`, `com.playfish.games.cooking.rpc.*`, `com.playfish.games.cooking.itemfunctions.*`, `com.playfish.coretech.*` |
| Engine 3D | `away3d.animators.SkinAnimation`, `away3d.cameras.Camera3D`, `away3d.blockers.ConvexBlock`, `away3d.materials.*` (20 kelas) → **Away3D / Stage3D** |
| SDK lama | `com.facebook.*` (AS3 Facebook SDK: `Facebook`, `commands.fql.FqlQuery`, `data.*`) masih ikut ter-compile |
| Bundle klien | `/js/dist/bundle.js?v=1e7b48cf45` — 5.097.214 B, obfuscator.io (`rc-manifest.obfuscated = "cadenas"`, tabel string `p90faa6_0x14bd`) |
| Render target | satu `<canvas>` 912×720 di DOM; WebGL2 tersedia (`WebGL 2.0 (OpenGL ES 3.0 Chromium)`) |
| Aset | `/swflib/<nama>.swf/{library,framescripts,shapes.pack}.json.bin` + `sounds/*.mp3` + `images/*.jpg` + `fonts/*.ttf` — SWF asli dibongkar per-path |
| Data game | `/resconfig.xml` + `ingredient.bin`, `model.bin`, `perk.bin`, `quiz.bin`, `recipe.bin`, `challenge.bin`, `avatar.bin`, `front.bin`, `restaurant.bin`, `appointment.bin`, `lang_{en,fr}.bin` |

## Endpoint state / RPC

- **`POST /g/rpc/cooking`** — `content-type: application/octet-stream`, body biner.
  Response biner; full state ±14,7 KB (berisi user, nama restoran, avatar `/g/cara/<uid>.png`).
- `/g/fbfeed/cooking` — feed Facebook.
- `/g/billing/purchase` — pembelian.
- `/api/soporte/resumen`, `/api/chat/*` — panel support & chat (JSON, terpisah dari game).
- `/api/rendimiento` — telemetri performa (204).

## Tanda tangan request (anti-tamper)

Boot config `rc-boot` di `/play` menyisipkan `flashvars.pf_firma` (kunci hex) dan
`pf_session_id`. `installSigner()` di bundle lalu:

```
seq  = 0,1,2,…  (per request POST ber-body, hanya untuk path pf_url)
msg  = String(seq) + "\n" + pathname
mac  = HMAC-SHA256(pf_firma_hex, msg)          // WebCrypto crypto.subtle
hdr  = X-RC-Firma: "<seq>.<hex(mac)>"
```

Counter `seq` murni di klien, jadi replay mudah. Nilai kunci **tidak** dicatat di sini —
lokasinya: JSON `#rc-boot` → `flashvars.pf_firma`.

## Permukaan RPC yang bisa direkonstruksi

`RpcRequestManager` (27): `init, commit, getServerTime, getUserProfile, getAllFriends,
getFriendsDetails, getCashBalance, getPurchasableItems, purchaseItem, purchaseCashItem,
purchaseCashItemIngredients, purchaseCoinsWithPfCash, getPricepoints, getReceivedMails,
sendMail, getHireCandidates, getStreetRestaurant, getGourmetStreetUsers, rankRestaurant,
readBookmarkCount, writeBookmarkCount, replyQuiz, tradeIngredients, waterFriendsPlot,
firstTimeVisitFriend, addRequest, clear`.

`SaveProfileHandler` (31 aksi simpan): `sellItem, moveItem, addRecipe, harvestPlant,
saveRestaurantFloor, waterPlant, waterPlantForFriend, addTrash, addDeletedMail,
addHiredEmployees, addFiredEmployees, addUpdatedEmployees, selectRecipe,
addUnlockedIngredient, addLockedIngredient, consumeItem, purchaseItem, purchaseIngredientItem,
purchasePerkItem, addOffLineMoney, levelUp, addPaidMeal, addPaidFunctional, plantSeed,
addShakenTree, isIngredientHarvested, completedActivityFor, addOpenedMail,
moveAllInGameItemsToInventory, hasItemsChanged, commit`.

## Kenapa berat

- 5 MB JS ter-obfuscate + tabel string raksasa, dimuat penuh sebelum main.
- 21 MB aset dalam satu sesi: 6 trek MP3, puluhan JPG/PNG, semua `shapes.pack.json`.
- Away3D/Stage3D butuh WebGL, plus canvas 912×720 dengan fill rate besar.
- Polling `/api/chat/poll` tiap beberapa detik.

## Cara reproduksi capture

```bash
RC_COOKIE='__Host-rc_anon=…; __Host-rc_sesion=…' node capture-session.cjs        # bundle + info.json + network.json
RC_COOKIE='__Host-rc_anon=…; __Host-rc_sesion=…' node rpc-dump.cjs               # request/response mentah /g/rpc/cooking
```

Keduanya memakai Chromium 1255 lokal (`~/Library/Caches/ms-playwright/chromium-1255/…`),
bukan Worker — origin memblok IP datacenter (`403` bot-management).
