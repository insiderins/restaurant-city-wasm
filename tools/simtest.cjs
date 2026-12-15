/* Headless test: simulation murni di Node, tanpa browser.
 * node tools/simtest.cjs  ->  SIM PASS {json}
 */
const assert = require('node:assert/strict');
const path = require('node:path');
const RRC = require(path.join(__dirname, '..', 'www', 'data.js'));

let sim;
(async () => {
  const { Simulation, newGame, kind, footprint } = await import(
    'file://' + path.join(__dirname, '..', 'www', 'sim.mjs')
  );

  // mulberry32 — determinisme penuh, tidak bergantung Math.random
  const rng = (seed => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  })(12345);

  sim = new Simulation(newGame(), { levels: RRC.LV, random: rng });

  // sanity katalog + furniture
  assert.equal(kind('Chair01'), 'chair');
  assert.equal(kind('WhiteTable1x1'), 'table');
  assert.equal(kind('Stove01'), 'stove');
  assert.equal(footprint({ x: 0, y: 0, name: 'Table2x2' }).length, 4);
  assert(sim.seats().length >= 1, 'harus ada kursi yang menempel meja');
  // Setiap kursi wajib bisa dijangkau: kursi yang terkurung membuat pelanggan
  // tidak pernah bisa dilayani (layout awal sempat punya kursi buntu).
  for (const s of sim.seats()) {
    const reach = sim.neighbors(s.chair).some((n) => sim.path(sim.door, n) !== null);
    assert(reach, 'kursi buntu (tidak terjangkau dari pintu): ' + JSON.stringify(s.chair));
  }

  // pathfinding: pintu -> tetangga kursi
  const seat = sim.seats()[0].chair;
  const p = sim.path(sim.door, sim.neighbors(seat)[0]);
  assert(p && p.length > 0, 'path pintu->kursi harus ada');

  const coinsBefore = sim.state.coins;
  let moved = 0, spawned = 0, paidCount = 0;
  const pos = a => a.x + ',' + a.y;
  const snap = () => new Map(
    [...sim.state.staff, ...sim.state.customers].map(a => [a.id, pos(a)])
  );

  for (let i = 0; i < 400; i++) {
    const before = snap();
    const nCust = sim.state.customers.length;
    sim.tick(0.25);
    if (sim.state.customers.length > nCust) spawned++;
    if (sim.state.customers.some(c => c.status === 'eating') && nCust === 0) spawned++;
    for (const [id, at] of snap()) if (before.has(id) && before.get(id) !== at) moved++;
    if (sim.events.some(e => e.type === 'paid')) paidCount += sim.events.filter(e => e.type === 'paid').length;
    sim.events.length = 0;
  }

  const st = sim.state;
  // 1) spawn pelanggan
  assert(spawned > 0 || st.served > 0 || st.missed > 0, 'pelanggan tidak pernah spawn');
  assert(st.time > 90, 'waktu simulasi tidak maju');
  // 2) ada yang paid -> coins naik, served > 0, event paid tercatat
  assert(paidCount > 0, 'tidak ada event paid');
  assert(st.served > 0, 'tidak ada pelanggan yang dilayani');
  assert(st.coins > coinsBefore, 'coins tidak naik');
  assert(st.stats.cooked >= st.served, 'cook < served');
  // 3) staff benar-benar bergerak (path terpakai)
  assert(moved > 0, 'staff tidak pernah bergerak');
  assert(st.staff.some(a => a.path?.length || a.job), 'staff tidak pernah mengambil job');

  // posisi valid, tanpa NaN
  for (const a of [...st.staff, ...st.customers]) {
    assert(Number.isFinite(a.x) && Number.isFinite(a.y), 'posisi NaN: ' + JSON.stringify(a));
    assert(Number.isInteger(a.x) && Number.isInteger(a.y), 'posisi bukan sel: ' + JSON.stringify(a));
    assert(a.x >= 0 && a.y >= 0 && a.x < st.width && a.y < st.height, 'posisi di luar ruangan');
  }
  for (const a of st.staff) assert(Number.isFinite(a.energy), 'energy NaN');

  // save -> load identik
  const raw = sim.serialize();
  const back = Simulation.load(raw, { levels: RRC.LV, random: rng });
  assert.equal(JSON.stringify(back.state), JSON.stringify(st), 'save/load tidak identik');
  assert.equal(back.serialize(), raw, 'reserialize berbeda');

  console.log('SIM PASS ' + JSON.stringify({
    coins: st.coins,
    served: st.served,
    missed: st.missed,
    staff: st.staff.length,
    customers: st.customers.length,
    level: st.level,
    popularity: +st.popularity.toFixed(2),
    moves: moved,
    paidEvents: paidCount,
    time: st.time,
  }));
})().catch(e => { console.error('SIM FAIL ' + e.message); process.exit(1); });