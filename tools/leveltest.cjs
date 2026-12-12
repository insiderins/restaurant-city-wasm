'use strict';
// Test kurva Gourmet Points + level-up rc-lite-wasm (parity dgn bundle asli RC).
// Jalankan: node tools/leveltest.cjs
const path = require('path');
const RRC = require(path.join(__dirname, '..', 'www', 'data.js'));

const fails = [];
const checks = [];
function ok(name, cond, detail) {
  checks.push(name);
  if (!cond) fails.push(name + (detail ? ' :: ' + detail : ''));
}
const eq = (name, got, want) =>
  ok(name, JSON.stringify(got) === JSON.stringify(want), 'got=' + JSON.stringify(got) + ' want=' + JSON.stringify(want));

(async () => {
  const sim1 = await import('file://' + path.join(__dirname, '..', 'www', 'sim.mjs'));
  const { Simulation, newGame, gourmetPointsFor, GP_SCALE } = sim1;
  const make = () => {
    const sim = new Simulation(newGame(), { levels: RRC.LV, random: () => 0.5 });
    sim.state.open = false; // isolasi: tanpa spawn customer, GP hanya dari aksi eksplisit
    return sim;
  };

  // ---- tabel LV ----
  eq('LV[0] level 1 titik 0', [RRC.LV[0][0], RRC.LV[0][1], RRC.LV[0][6]], [1, 0, 0]);
  eq('LV[1] level 2 titik 50 reward 3500', [RRC.LV[1][0], RRC.LV[1][1], RRC.LV[1][6]], [2, 50, 3500]);
  eq('LV[2] level 3 titik 70 employees 3', [RRC.LV[2][1], RRC.LV[2][3]], [70, 3]);
  eq('LV panjang 66 level (paritas bundle asli)', [RRC.LV.length, RRC.LV[RRC.LV.length - 1][0]], [66, 66]);

  // ---- (a) akumulasi GP x10 + ambang 50 ----
  {
    const sim = make();
    for (let i = 0; i < 10; i++) sim.addGourmetPoints(1);
    eq('a1 10 porsi raw=100', sim.state.gpRaw, 100);
    eq('a2 10 porsi GP=10', sim.getGourmetPoints(), 10);
    eq('a3 points mirror = GP', sim.state.points, 10);
    for (let i = 0; i < 39; i++) sim.addGourmetPoints(1);
    sim.tick(0.25);
    eq('a4 GP 49 belum naik level', [sim.getGourmetPoints(), sim.state.level], [49, 1]);
    sim.addGourmetPoints(1); // tepat 50
    sim.tick(0.25);
    eq('a5 GP 50 -> level 2', [sim.getGourmetPoints(), sim.state.level], [50, 2]);
    eq('a6 koin +3500 saat level 2', sim.state.coins, 1000 + 3500);
    eq('a7 staffLimit ikut tabel', sim.staffLimit(), 2);
    const lvl = sim.events.filter((e) => e.type === 'level').pop();
    eq('a8 payload level 2', [lvl.level, lvl.coinReward, lvl.roomSize, lvl.employees, lvl.numDishes], [2, 3500, '8x8', 2, 1]);
    ok('a9 event levelup alias ada', sim.events.some((e) => e.type === 'levelup' && e.level === 2));
  }

  // ---- (b) maksimal 1 level per tick ----
  {
    const sim = make();
    sim.addGourmetPoints(1000); // cukup untuk lompat ke level 7 (ambang 50,70,100,200,500,1000)
    const seen = [];
    for (let i = 0; i < 6; i++) {
      sim.tick(0.25);
      seen.push(sim.state.level);
    }
    eq('b1 satu level per tick (6 tick)', seen, [2, 3, 4, 5, 6, 7]);
    sim.tick(0.25);
    eq('b2 berhenti di ambang berikutnya', [sim.state.level, sim.getGourmetPoints()], [7, 1000]);
    eq('b3 staffLimit level 7 = 4', sim.staffLimit(), 4);
    eq('b4 coins = 1000 + reward L2..L7', sim.state.coins, 1000 + 3500 + 2500 + 1000 + 1000 + 1000 + 1000);
  }

  // ---- (c) resep level menaikkan GP per porsi ----
  {
    eq('c0 rumus GP resep', [gourmetPointsFor(1), gourmetPointsFor(2), gourmetPointsFor(3)], [1, 1.2, 1.4]);
    const sim = make();
    sim.state.recipes['Tomato and Basil Soup'] = 2;
    const c = { id: 99, x: 0, y: 7, chair: null, table: 1, recipe: 'Tomato and Basil Soup', status: 'eating', path: [] };
    sim.pay(c);
    eq('c1 resep L2 -> raw 12', sim.state.gpRaw, 12);
    eq('c2 resep L2 -> GP 1 (floor)', [sim.getGourmetPoints(), sim.state.points], [1, 1]);
    eq('c3 resep L2 -> delta event 1.2', sim.events.filter((e) => e.type === 'gp').pop().delta, 1.2);
    for (let i = 0; i < 9; i++) sim.pay({ ...c, id: 100 + i });
    eq('c4 10 porsi resep L2 -> raw 120', sim.state.gpRaw, 120);
    eq('c5 10 porsi resep L2 -> GP 12', sim.getGourmetPoints(), 12);
    sim.state.recipes['Tomato and Basil Soup'] = 3;
    sim.pay({ ...c, id: 200 });
    eq('c6 resep L3 -> raw +14', sim.state.gpRaw, 134);
    eq('c7 koin per porsi resep L2 = 20', sim.events.filter((e) => e.type === 'paid')[0].coins, 20);
    eq('c8 served bertambah', sim.state.served, 11);
  }

  // ---- (d) event gp membawa posisi meja ----
  {
    const sim = make();
    const c = { id: 42, x: 0, y: 7, chair: null, table: 1, recipe: 'Tomato and Basil Soup', status: 'eating', path: [] };
    sim.pay(c);
    const gp = sim.events.filter((e) => e.type === 'gp').pop();
    eq('d1 event gp x,y dari meja', [gp.x, gp.y], [3, 3]);
    const sim2 = make();
    sim2.addGourmetPoints(1);
    eq('d2 gp tanpa posisi -> null', [sim2.events.pop().x, sim2.events.pop?.y ?? null], [null, null]);
  }

  // ---- (e) save/load mempertahankan GP ----
  {
    const sim = make();
    for (let i = 0; i < 57; i++) sim.addGourmetPoints(1);
    sim.tick(0.25);
    const raw = sim.serialize();
    const back = Simulation.load(raw, { levels: RRC.LV });
    eq('e1 load identik byte', back.serialize(), raw);
    eq('e2 gpRaw & level setelah load', [back.state.gpRaw, back.getGourmetPoints(), back.state.level], [sim.state.gpRaw, sim.getGourmetPoints(), sim.state.level]);
    const legacy = JSON.parse(raw);
    delete legacy.gpRaw;
    legacy.points = 42;
    const old = Simulation.load(JSON.stringify(legacy), { levels: RRC.LV });
    eq('e3 save lama tanpa gpRaw dimigrasi', [old.state.gpRaw, old.getGourmetPoints()], [420, 42]);
  }

  // ---- (f) level maksimum 66 ----
  {
    const sim = make();
    sim.addGourmetPoints(4000000);
    let guard = 0;
    while (sim.state.level < RRC.LV.length && guard++ < 500) sim.tick(0.25);
    eq('f1 mencapai level maksimum', sim.state.level, RRC.LV.length);
    const before = sim.events.filter((e) => e.type === 'level').length;
    for (let i = 0; i < 20; i++) sim.tick(0.25);
    eq('f2 tidak naik lagi setelah maksimum', [sim.state.level, sim.events.filter((e) => e.type === 'level').length], [RRC.LV.length, before]);
  }

  // ---- (g) levelInfo untuk UI ----
  {
    const sim = make();
    for (let i = 0; i < 25; i++) sim.addGourmetPoints(1);
    const info = sim.levelInfo();
    eq('g1 levelInfo level 1 target 50', [info.level, info.current, info.next, info.remaining], [1, 0, 50, 25]);
    ok('g2 progress 0.5', Math.abs(info.progress - 0.5) < 1e-9, 'progress=' + info.progress);
  }

  const out = {
    checks: checks.length,
    failed: fails.length,
    gpPerDish: [gourmetPointsFor(1), gourmetPointsFor(2), gourmetPointsFor(3)],
    scale: GP_SCALE,
    thresholds: RRC.LV.slice(0, 5).map((r) => r[1]),
  };
  if (fails.length) {
    console.error('LEVEL FAIL ' + JSON.stringify({ ...out, fails }, null, 2));
    process.exit(1);
  }
  console.log('LEVEL PASS ' + JSON.stringify(out));
})().catch((e) => {
  console.error('LEVEL FAIL ' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
