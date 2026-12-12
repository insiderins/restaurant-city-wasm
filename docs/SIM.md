# Simulasi gameplay (`www/sim.mjs`)

Port langsung dari `rc-recon/remake/src/simulation.mjs` (logika tidak ditulis ulang).
Simulasi murni JS tanpa dependensi — bisa dijalankan di browser maupun Node.

```
www/sim.mjs         kelas Simulation + newGame/kind/footprint (ESM)
www/data.js         katalog RRC = {REC,ING,LV} (107 resep, 62 bahan, 65 level)
www/sim-bridge.js   adapter: load save, loop 30 FPS, window.RC_SIM, HUD
tools/simtest.cjs   tes headless 400 tick (SIM PASS)
```

## API `www/sim.mjs`

```js
import { Simulation, newGame, kind, footprint } from './sim.mjs';
const sim = new Simulation(newGame(), { levels: RRC.LV, random: Math.random });
```

| Ekspor / method | Fungsi |
| --- | --- |
| `newGame()` | state awal (8×8, 1000 koin, 2 staff, 2 meja) |
| `new Simulation(state, {levels, random})` | `levels` = `RRC.LV`, `random` = RNG (penting untuk determinisme) |
| `tick(seconds)` | majukan simulasi; diakumulasi ke langkah tetap 0,25 s |
| `step(dt=0.25)` | satu langkah logika (spawn, pelanggan, staff) |
| `path(start, goal)` / `route(actor, target, adjacent)` | A* grid → daftar `{x,y}` atau `null`; `route` langsung menulis ke `actor.path` |
| `place/moveItem/rotateItem/storeItem/restoreItem` | edit furnitur (validasi footprint + koin) |
| `hire/fire/setRole/feed/staffLimit` | SDM, energy, kapasitas dari `LV[level-1][3]` |
| `unlockRecipe(name, ingredients)` | resep dari `RRC.REC` |
| `serialize()` / `Simulation.load(raw, {levels})` | simpan/muat JSON (versi 1) |
| `sim.state`, `sim.events` | state mentah + 100 event terakhir (`order/cooked/served/paid/level/hire/fire`) |

Objek bergerak ada di `sim.state.staff[]` dan `sim.state.customers[]`:
`{id, name, role|status, x, y, path:[{x,y}], energy|patience, chair, table, job}`.

## Renderer membaca posisi

`www/sim-bridge.js` dipasang setelah `data.js`; ia membuat `Simulation` dari
localStorage key `restaurant-city-remake.v1` (fallback `newGame()`), menjalankan
loop `requestAnimationFrame` cap 30 FPS yang berhenti saat `document.hidden`,
dan mengekspos:

```js
window.RC_SIM.sim                 // instance Simulation
window.RC_SIM.snapshot()          // {time, running, coins, level, popularity, served, missed,
                                  //  staff:[{id,name,role,x,y,energy,status,chair,table,path}],
                                  //  customers:[...]}
window.RC_SIM.events(clear=false) // event sejak pembacaan terakhir
window.RC_SIM.save()              // tulis localStorage sekarang
window.RC_SIM.reset()             // hapus save, mulai baru
window.RC_SIM.tickStep(dt)        // majukan manual (kalau renderer punya loop sendiri)
window.RC_SIM.attach()            // mulai loop internal (idempotent)
window.RC_SIM.running = false     // pause (state.open=false); true = buka
```

Contoh gambar aktor tiap frame:

```js
function frame() {
  const snap = window.RC_SIM.snapshot();
  for (const a of snap.staff.concat(snap.customers)) drawActor(a.x, a.y, a.role || a.status);
  requestAnimationFrame(frame);
}
document.addEventListener('rc-sim-ready', () => { window.RC_SIM.tickStep(0); });
```

HUD: bridge menyisipkan node `#hud-sim` ke dalam `#hud` dan menulis
`koin/level/pop/disajikan/lewat/tamu`. `app.js` menimpa `hud.innerHTML`; bridge
memasang ulang node-nya lewat `MutationObserver`, jadi teks milik `app.js`
tidak diubah.

`www/index.html` belum memuat `data.js` + `sim-bridge.js` (dipegang worker lain).
Tambahkan dua tag ini sebelum `app.js` untuk mengaktifkan simulasi di halaman:

```html
<script src="data.js"></script>
<script src="sim-bridge.js"></script>
```

## Simpan

`RC_SIM.save()` / otomatis tiap 5 s, saat tab disembunyikan, dan saat `pagehide`.
Format = `JSON.stringify(sim.state)` versi 1, key `restaurant-city-remake.v1`.
Muat: `Simulation.load(localStorage.getItem(key), { levels: RRC.LV })`.
Save dengan `version` lain atau `items`/`staff` bukan array → `Error("Unsupported save")`;
bridge menangkapnya dan mulai `newGame()`.

## Verifikasi

```bash
node tools/simtest.cjs
# SIM PASS {"coins":1180,"served":12,"missed":0,"staff":2,"customers":1,...}
```