/* sim-bridge.js — adapter simulasi gameplay (www/sim.mjs?v=20261225a) untuk renderer.
 *
 * Pasang SETELAH data.js?v=20261225a, sebelum/sesudah app.js (tidak ada yang diubah di app.js):
 *   <script src="data.js?v=20261225a"></script>
 *   <script src="sim-bridge.js"></script>
 *
 * API global:
 *   window.RC_SIM.sim              instance Simulation (state hidup)
 *   window.RC_SIM.snapshot()       {time, running, coins, level, open, staff:[...], customers:[...]}
 *                                  tiap actor: {id,name,role,x,y,energy,stamina,status,chair,table,path:[{x,y}]}
 *   window.RC_SIM.events(clear?)   event terakhir (order/cooked/served/paid/level/hire/fire)
 *   window.RC_SIM.save()           tulis state ke localStorage key restaurant-city-remake.v1
 *   window.RC_SIM.reset()          buang save, mulai dari newGame()
 *   window.RC_SIM.tickStep(dt)     majukan simulasi manual (kalau renderer punya loop sendiri)
 *   window.RC_SIM.attach()         mulai loop internal (idempotent)
 *   window.RC_SIM.running          get/set; set false = pause (state.open=false)
 *   event 'rc-sim-ready' di document saat sim siap.
 *
 * Loop internal: requestAnimationFrame, cap 30 FPS, skip total saat document.hidden.
 * HUD: angka ringkas ditulis ke node #hud-sim yang disisipkan ke dalam #hud.
 * app.js menimpa hud.innerHTML; MutationObserver memasang ulang node kita, jadi
 * teks milik app.js tidak pernah diubah/dirusak.
 */
(function () {
  'use strict';
  if (window.RC_SIM) return;

  const SAVE_KEY = 'restaurant-city-remake.v1';
  const RRC = window.RRC || {};
  const FPS_CAP = 30;
  const FRAME = 1 / FPS_CAP;

  let Simulation;
  let sim = null;
  let hudNode = null;
  let hudText = '';
  let last = 0;
  let acc = 0;
  let lastPaint = 0;
  let attached = false;

  const load = () => {
    try {
      return Simulation.load(localStorage.getItem(SAVE_KEY), { levels: RRC.LV || [] });
    } catch (e) {
      console.warn('[sim] save tidak dimuat:', e.message);
      return new Simulation(undefined, { levels: RRC.LV || [] });
    }
  };

  const save = () => {
    try { localStorage.setItem(SAVE_KEY, sim.serialize()); return true; }
    catch (e) { console.warn('[sim] gagal simpan:', e.message); return false; }
  };

  const actor = a => {
    const energy = Number.isFinite(a.energy) ? a.energy : (Number.isFinite(a.stamina) ? a.stamina : null);
    return {
      id: a.id, name: a.name, role: a.role || null,
      x: a.x, y: a.y, energy, stamina: energy,
      status: a.status || null, chair: a.chair ?? null, table: a.table ?? null,
      path: a.path ? a.path.map(p => ({ x: p.x, y: p.y })) : [],
    };
  };

  const snapshot = () => ({
    time: sim.state.time,
    running: !!sim.state.open,
    coins: sim.state.coins,
    level: sim.state.level,
    popularity: sim.state.popularity,
    served: sim.state.served,
    missed: sim.state.missed,
    staff: sim.state.staff.map(actor),
    customers: sim.state.customers.map(actor),
    mess: (sim.state.mess || []).map(m => ({ ...m })),
    delivery: sim.state.delivery ? { ...sim.state.delivery } : null,
    perks: {
      owned: Array.isArray(sim.state.perks?.owned) ? sim.state.perks.owned.slice() : [],
      active: Array.isArray(sim.state.perks?.active) ? sim.state.perks.active.slice() : [],
    },
    challenges: Array.isArray(sim.state.challenges) ? sim.state.challenges.map(c => ({ ...c })) : [],
  });

  const events = clear => {
    const out = sim.events.slice();
    if (clear) sim.events.length = 0;
    return out;
  };

  const attachHud = () => {
    if (!hudNode) {
      hudNode = document.createElement('div');
      hudNode.id = 'hud-sim';
    }
    const host = document.getElementById('hud');
    if (host) {
      if (hudNode.parentNode !== host) host.appendChild(hudNode);
      hudNode.style.cssText = 'margin-top:4px;opacity:.8';
      if (!hudNode._obs) {
        hudNode._obs = new MutationObserver(() => {
          if (hudNode.parentNode !== host) { host.appendChild(hudNode); hudText = ''; }
        });
        hudNode._obs.observe(host, { childList: true });
      }
    } else if (!hudNode.isConnected) {
      hudNode.style.cssText =
        'position:fixed;left:12px;bottom:12px;color:#8d8175;font:11px/1.7 ui-monospace,monospace;z-index:9';
      document.body.appendChild(hudNode);
    }
    return hudNode;
  };

  const paint = force => {
    const node = attachHud();
    const s = sim.state;
    const coins = Number.isFinite(s.coins) ? Math.round(s.coins) : 0;
    const pop = Number.isFinite(s.popularity) ? s.popularity.toFixed(1) : '0.0';
    const text =
      `resto · koin ${coins} · level ${s.level} · pop ${pop} · ` +
      `disajikan ${s.served} · lewat ${s.missed} · tamu ${s.customers.length}`;
    if (text !== hudText || force) { node.textContent = text; hudText = text; }
  };

  const loop = now => {
    requestAnimationFrame(loop);
    if (document.hidden) { last = 0; acc = 0; return; }
    if (!last) { last = now; return; }
    acc += Math.min((now - last) / 1000, 0.25);
    last = now;
    if (acc < FRAME) return;
    sim.tick(acc);
    acc = 0;
    if (now - lastPaint > 120) { paint(); lastPaint = now; }
  };

  /* Penampilan staf disimpan di state.staff[].look; terapkan lagi ke komposer
   * avatar setiap kali save dimuat (komposer lupa setelah reload). */
  const syncLooks = () => {
    const av = window.RC_AVATAR;
    if (!av || typeof av.setLook !== 'function') return 0;
    let n = 0;
    for (const a of (sim.state.staff || [])) {
      if (a && a.look && typeof a.look === 'object') { av.setLook(a.id, a.look); n++; }
    }
    return n;
  };

  const attach = () => {
    if (attached) return;
    attached = true;
    requestAnimationFrame(loop);
  };

  const api = {
    get sim() { return sim; },
    snapshot, events, save, attach, syncLooks,
    tickStep(dt) {
      const d = Number(dt);
      if (Number.isFinite(d) && d > 0) sim.tick(Math.min(d, 0.25));
      paint();
    },
    reset() {
      localStorage.removeItem(SAVE_KEY);
      if (window.RC_AVATAR && typeof window.RC_AVATAR.clearLooks === 'function') {
        window.RC_AVATAR.clearLooks();
      }
      sim = load();
      paint(true);
      syncLooks();
      return sim.state;
    },
    get running() { return !!sim.state.open; },
    set running(v) { sim.state.open = !!v; },
  };

  (async () => {
    const mod = await import('./sim.mjs?v=20261225a');
    Simulation = mod.Simulation;
    sim = load();
    if (!syncLooks()) {
      addEventListener('load', () => syncLooks(), { once: true });
      setTimeout(() => syncLooks(), 500);
    }
    /* harga dipakai panel (furnitur/skin) supaya tidak ada dua tabel harga */
    api.prices = { furniture: mod.FURNITURE_PRICE, skin: mod.SKIN_PRICE };
    window.RC_SIM = api;
    paint(true);
    attach();
    setInterval(() => { if (!document.hidden) save(); }, 5000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
    addEventListener('pagehide', save);
    document.dispatchEvent(new CustomEvent('rc-sim-ready', { detail: api }));
  })().catch(e => console.error('[sim] gagal start:', e));
})();