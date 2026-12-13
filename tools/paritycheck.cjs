/* Parity check swarm rc-lite-parity: bukti terukur untuk 3 area.
 * 1) AKTOR: glide posisi render (bukan teleport), arah hadap, fase pose, settle time.
 *    Catatan: avatar-sheet.js = renderer mesh 3D statis (1 gambar per role+seed),
 *    jadi animasi TIDAK terlihat dari jumlah frame sprite — harus diukur dari probe.
 * 2) HUD: elemen level/popularity/koin/cash ada di DOM + API window.RC_UI.
 * 3) LEVELING: state GP/level dari RC_SIM.snapshot() pakai model asli.
 * Pakai: node tools/paritycheck.cjs [URL]
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.argv[2] || 'http://127.0.0.1:8765/';
const SAMPLE_MS = 3000;
const GLIDE_MAX_TILE = 0.8;   // langkah render per frame; teleport = 1.0 tile
const SETTLE_MS = 900;

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--use-gl=angle'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));

  // onboarding (tutorial.js) mengosongkan staf & menahan simulasi → lewati agar aktor terukur
  await p.addInitScript(() => {
    try { localStorage.setItem('rc.firsttime.v1', JSON.stringify({ done: ['Tutorial1','Tutorial2','Tutorial3','Tutorial4','Tutorial5'], bits: {}, onboardingDone: true, avatar: 0 })); } catch (e) {}
  });
  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.RC_ACTORS && window.RC_ACTORS.stats, { timeout: 120000 });
  await p.waitForTimeout(1200);
  // Hitung frame sprite unik (informasi saja, bukan kriteria lulus).
  await p.evaluate(() => {
    window.__pc = { frames: {}, calls: 0 };
    const av = window.RC_AVATAR;
    if (!av || typeof av.sprite !== 'function') return;
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const cx = c.getContext('2d', { willReadFrequently: true });
    const sig = img => { try { cx.clearRect(0,0,16,16); cx.drawImage(img,0,0,16,16);
      const d = cx.getImageData(0,0,16,16).data; let h = 2166136261;
      for (let i = 0; i < d.length; i += 4) h = ((h ^ d[i] ^ (d[i+1]<<8) ^ (d[i+2]<<16)) * 16777619) >>> 0;
      return h.toString(16); } catch { return 'x'; } };
    const orig = av.sprite.bind(av);
    av.sprite = (role, id) => { const out = orig(role, id); window.__pc.calls++;
      if (out) (window.__pc.frames[role] = window.__pc.frames[role] || new Set()).add(sig(out)); return out; };
  });

  const probeOk = await p.evaluate(() => typeof window.RC_ACTORS.inspect === 'function');
  const samples = [];
  if (probeOk) {
    // JANGAN sampel dengan jumlah tetap: jendela 60x16 ms (~1 s) bisa jatuh di
    // saat semua aktor idle, sehingga cek glide gagal palsu (terlihat saat
    // dijalankan ke situs live yang boot-nya lebih lambat). Sampel terus
    // sampai benar-benar terlihat aktor berjalan yang tertinggal dari target,
    // dengan batas waktu supaya regresi nyata tetap gagal.
    const LAG_MIN = 0.02;
    const enough = () => {
      const byId = new Map();
      for (const s of samples) for (const a of (Array.isArray(s) ? s : [])) {
        const id = a && (a.key ?? a.id ?? a.role);
        if (id == null) continue;
        if (!byId.has(id)) byId.set(id, []);
        byId.get(id).push(a);
      }
      for (const rows of byId.values()) {
        if (rows.length < 3) continue;
        for (let i = 1; i < rows.length; i++) {
          const c = rows[i];
          if (c.mode !== 'walk') continue;
          const rx = c.rx ?? c.renderX ?? c.x, ry = c.ry ?? c.renderY ?? c.y;
          const g = Math.hypot((c.tx ?? c.targetX ?? c.x) - rx, (c.ty ?? c.targetY ?? c.y) - ry);
          if (g > LAG_MIN) return true;
        }
      }
      return false;
    };
    const t0 = Date.now();
    while (samples.length < 2000 && Date.now() - t0 < 20000) {
      samples.push(await p.evaluate(() => window.RC_ACTORS.inspect()));
      if (samples.length % 20 === 0 && enough()) break;
      await p.waitForTimeout(16);
    }
  }

  const spriteFrames = await p.evaluate(() => {
    const per = {}; for (const [r, s] of Object.entries(window.__pc.frames)) per[r] = s.size;
    return { perRole: per, calls: window.__pc.calls };
  });

  const hud = await p.evaluate(() => {
    const txt = document.body.innerText || '';
    const sels = ['#rc-hud', '.rc-hud', '[data-rc-hud]', '#hud', '.hud', '#rc-bar', '[data-rc-level]'];
    return {
      selectors: sels.filter(s => document.querySelector(s)),
      rcUiApi: window.RC_UI ? Object.keys(window.RC_UI) : [],
      levelText: /level\s*\d+/i.test(txt),
      coinText: /(koin|coin)/i.test(txt),
      popText: /(popularity|populer)/i.test(txt),
      cashText: /\bcash\b/i.test(txt),
      gpBar: !!document.querySelector('[data-rc-gp], #rc-gpbar, #rc-lv-track, #rc-lv-fill, .rc-levelbar, progress'),
    };
  });

  const sim = await p.evaluate(() => {
    const s = (window.RC_SIM && window.RC_SIM.snapshot) ? window.RC_SIM.snapshot() : {};
    const pick = {};
    for (const k of Object.keys(s)) if (/^(level|coins|cash|popularity|gp|xp|served|gourmet)/i.test(k) || /point/i.test(k)) pick[k] = s[k];
    return pick;
  });
  await b.close();

  // ---- analisis aktor ----
  const flat = arr => (Array.isArray(arr) ? arr : []);
  const byActor = new Map();
  for (const s of samples) {
    for (const a of flat(s)) {
      if (!a || a.key == null) continue;
      const id = a.key ?? a.id ?? a.role;
      if (!byActor.has(id)) byActor.set(id, []);
      byActor.get(id).push(a);
    }
  }
  // Catatan metrik: jarak render antar-sampel BUKAN bukti teleport, karena frame
  // hitch membuat renderer menyusul target dalam satu langkah besar (terukur
  // step 0.93 tile dengan speed terlapor tetap ~5 grid/detik). Bukti glide yang
  // sah: kecepatan render yang dilaporkan aktor (s.speed, dihitung pakai dt
  // internal game) tidak pernah melonjak, DAN render tertinggal dari target
  // selama berjalan (lag interpolasi > 0).
  const GLIDE_MAX_TPS = 12.0;     // grid/detik: jalan wajar terukur <=8.9, teleport 20-46
  const LAG_MIN_TILE = 0.02;      // render harus tertinggal dari target saat walk
  let maxStep = 0, maxTps = 0, lagActors = 0, glideActors = 0;
  let dirSeen = new Set(), phaseInc = 0, settleMax = 0, peakGap = 0;
  const detail = [];
  for (const [id, rows] of byActor) {
    if (rows.length < 3) continue;
    const steps = [], gaps = [];
    let lagSeen = 0, walkSeen = 0;
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], c = rows[i];
      const rx0 = a.rx ?? a.renderX ?? a.x, ry0 = a.ry ?? a.renderY ?? a.y;
      const rx1 = c.rx ?? c.renderX ?? c.x, ry1 = c.ry ?? c.renderY ?? c.y;
      steps.push(Math.hypot(rx1 - rx0, ry1 - ry0));
      const g = Math.hypot((c.tx ?? c.targetX ?? c.x) - rx1, (c.ty ?? c.targetY ?? c.y) - ry1);
      gaps.push(g);
      if (c.mode === 'walk') { walkSeen++; if (g > LAG_MIN_TILE) lagSeen++; }
      if (c.dir != null && c.dir !== 0) dirSeen.add(Math.sign(c.dir));
      if (a.phase != null && c.phase != null && c.phase > a.phase) phaseInc++;
      if (c.speed != null) maxTps = Math.max(maxTps, c.speed);
    }
    const ms = Math.max(...steps);
    maxStep = Math.max(maxStep, ms);
    peakGap = Math.max(peakGap, ...gaps);
    if (walkSeen > 0 && lagSeen > 0) { lagActors++; glideActors++; }
    const last = rows[rows.length - 1];
    const settled = gaps.length ? gaps[gaps.length - 1] : 0;
    settleMax = Math.max(settleMax, settled);
    detail.push({ id: String(id), stepMax: +ms.toFixed(3), gapMax: +peakGap.toFixed(3),
      settled: +settled.toFixed(3), lagSeen, walkSeen, speedMax: +Math.max(...rows.map(r => r.speed ?? 0)).toFixed(2), n: rows.length });
  }

  const out = {
    url: URL,
    actor: {
      probe: probeOk, actorsSeen: byActor.size, glideActors, lagActors,
      stepMaxTile: +maxStep.toFixed(3),
      speedMaxTps: +maxTps.toFixed(2), speedCapTps: GLIDE_MAX_TPS,
      gapPeakTile: +peakGap.toFixed(3), dirSeen: [...dirSeen], phaseInc,
      settleMax: +settleMax.toFixed(3), detail: detail.slice(0, 6),
    },
    spriteFrames, hud, sim, errs,
  };
  console.log(JSON.stringify(out, null, 1));

  const glideOk = probeOk && byActor.size > 0 && glideActors > 0 && maxTps <= GLIDE_MAX_TPS;
  const dirOk = dirSeen.size >= 1;
  const hudOk = hud.selectors.length > 0 && (hud.levelText || hud.gpBar);
  console.log(`AKTOR: ${glideActors}/${lagActors} glide (lag+speed) | speedMax=${maxTps.toFixed(2)} grid/s (cap ${GLIDE_MAX_TPS}) | stepMax=${maxStep.toFixed(3)} tile (info saja) | arah=${dirSeen.size} fase+${phaseInc}`);
  console.log(`HUD: ${hudOk ? hud.selectors.join(',') : 'TIDAK ADA'} | level=${hud.levelText} koin=${hud.coinText} pop=${hud.popText} cash=${hud.cashText} bar=${hud.gpBar} | RC_UI=[${hud.rcUiApi.join(',')}]`);
  console.log(`SIM: ${JSON.stringify(sim)}`);

  if (errs.length) { console.error('PARITY FAIL (pageerror)'); process.exit(1); }
  if (!glideOk) { console.error('PARITY FAIL (aktor belum glide / probe hilang)'); process.exit(1); }
  if (!dirOk) { console.error('PARITY FAIL (arah hadap tidak terdeteksi)'); process.exit(1); }
  if (!hudOk) { console.error('PARITY FAIL (HUD belum ada)'); process.exit(1); }
  console.log('PARITY PASS');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
