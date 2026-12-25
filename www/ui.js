/* Rain + interaksi ruangan. Bergantung pada window.RCView (dari app.js). */
(() => {
  /* ---------- hujan ---------- */
  const rc = document.getElementById('rain');
  const rx = rc.getContext('2d');
  const drops = [];
  const SPLASH = [];
  const WIND = -0.45;
  let W = 1, H = 1, DPR = 1;
  function sizeRain() {
    DPR = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    rc.width = Math.round(W * DPR); rc.height = Math.round(H * DPR);
    rx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const n = Math.round((W * H) / 26000);
    drops.length = 0;
    for (let i = 0; i < n; i++) drops.push({
      x: Math.random() * W, y: Math.random() * H,
      len: 8 + Math.random() * 16, v: 380 + Math.random() * 520, a: 0.08 + Math.random() * 0.22,
    });
  }
  addEventListener('resize', sizeRain); sizeRain();

  let rainOn = true;
  let rainVis = false, rainVisAt = 0;
  function frame(t) {
    if (t - rainVisAt > 500) {
      rainVisAt = t;
      rainVis = rc && rc.offsetParent !== null && getComputedStyle(rc).display !== 'none';
    }
    if (!rainVis) {
      frame.t = t;
      requestAnimationFrame(frame);
      return;
    }
    const dt = Math.min(0.05, (t - (frame.t || t)) / 1000); frame.t = t;
    rx.clearRect(0, 0, W, H);
    if (rainOn) {
      rx.lineCap = 'round';
      for (const d of drops) {
        d.y += d.v * dt; d.x += d.v * dt * WIND * 0.25;
        if (d.y > H) { d.y = -d.len; d.x = Math.random() * (W + 120) - 60; }
        rx.strokeStyle = `rgba(190,215,235,${d.a})`;
        rx.lineWidth = 1;
        rx.beginPath(); rx.moveTo(d.x, d.y); rx.lineTo(d.x - d.len * WIND, d.y - d.len); rx.stroke();
        if (d.y > H - 4 && Math.random() < 0.02) SPLASH.push({ x: d.x, y: H - 6 - Math.random() * 10, r: 0 });
      }
    }
    for (let i = SPLASH.length - 1; i >= 0; i--) {
      const s = SPLASH[i]; s.r += 60 * dt;
      rx.strokeStyle = `rgba(180,205,225,${Math.max(0, 0.25 - s.r / 90)})`;
      rx.lineWidth = 1;
      rx.beginPath(); rx.ellipse(s.x, s.y, s.r, s.r * 0.35, 0, 0, 6.283); rx.stroke();
      if (s.r > 22) SPLASH.splice(i, 1);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* ---------- tooltip objek ---------- */
  const tip = document.getElementById('tip');
  const log = document.getElementById('log');
  let boxes = null;
  const picked = [];

  function buildBoxes() {
    if (!window.RCView || !window.__rcBox || !window.RC_SCENE_TEXT) return false;
    boxes = window.RC_SCENE_TEXT.split('\n').map((l, i) => {
      const b = window.__rcBox(l);
      return { cls: l.split(';')[0], x0: b[0], y0: b[1], x1: b[2], y1: b[3], depth: i };
    });
    window.__rcPicking = true;
    return true;
  }
  const wait = setInterval(() => { if (buildBoxes()) clearInterval(wait); }, 120);

  const cvs = document.getElementById('c');
  addEventListener('pointermove', e => {
    // mode Taman & Kebun: picking lama dilewati, garden.js yang menangani
    // hover/klik (tip & kursor ikut diatur di sana).
    if (window.RC_MODE === 'outdoor') { tip.classList.remove('on'); return; }
    if (!boxes || !window.RCView) return;
    const w = window.RCView.toWorld(e.clientX, e.clientY);
    let hit = null;
    for (const b of boxes) if (w.x >= b.x0 && w.x <= b.x1 && w.y >= b.y0 && w.y <= b.y1) hit = b;
    if (hit) {
      tip.textContent = hit.cls;
      tip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
      tip.classList.add('on');
      cvs.style.cursor = 'pointer';
    } else {
      tip.classList.remove('on');
      cvs.style.cursor = 'grab';
    }
  });
  addEventListener('pointerleave', () => tip.classList.remove('on'));

  /* ---------- kontrol ---------- */
  const btn = (id, fn) => document.getElementById(id).addEventListener('click', fn);
  btn('zin', () => { window.RCView.view.s *= 1.25; window.RCView.mark(); });
  btn('zout', () => { window.RCView.view.s *= 0.8; window.RCView.mark(); });
  btn('zfit', () => window.RCView.fit());
  btn('rain-toggle', e => {
    rainOn = !rainOn;
    e.currentTarget.classList.toggle('off', !rainOn);
    e.currentTarget.textContent = rainOn ? 'hujan: nyala' : 'hujan: mati';
  });

  /* ---------- kontrol gaya RC (slider zoom + ikon sistem) ----------
     Hanya memanggil tombol #zin/#zout/#zfit lama (tersembunyi lewat CSS). */
  const proxy = (id, target) => {
    const el = document.getElementById(id), t = document.getElementById(target);
    if (el && t) el.addEventListener('click', () => t.click());
  };
  proxy('rc-zoom-in', 'zin');
  proxy('rc-zoom-out', 'zout');
  proxy('rc-zoom-track', 'zfit');
  document.querySelectorAll('.rc-sys-btn[data-act="fullscreen"]').forEach(b => {
    b.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
    });
  });
})();

/* =====================================================================
   HUD — level bar, dompet, feedback "+N", popup level-up.
   Sumber angka HANYA dari simulasi:
     - window.RC_SIM.sim.state  (level, gp|points, coins, cash, popularity)
     - window.RC_SIM.events(false)  (paid / level / hire / fire / ...)
   Node DOM diambil dari index.html (#rc-hud, #rc-wallet, #rc-levelup, ...)
   dan TIDAK memakai #hud (app.js menimpa #hud.innerHTML tiap ~350 ms).

   API publik untuk worker lain (stabil, aman dipanggil kapan saja):
     window.RC_UI.ready                      -> true setelah modul terpasang
     window.RC_UI.showPointGain(n, x?, y?, unit?)
        Teks "+n" melayang. x/y opsional (px); default di bawah pill koin.
     window.RC_UI.showLevelUp({level, coinReward, roomSize, employees, numDishes})
        Popup level-up; semua field opsional, fallback ke RRC.LV.
     window.RC_UI.setHudState({level, gp, gpNeed, coins, cash, popularity})
        Set nilai HUD secara manual (partial); angka dompet di-count-up.
     window.RC_UI.getHudState()              -> salinan state HUD sekarang
     window.RC_UI.refresh()                  -> baca ulang sim + drain event
   ===================================================================== */
(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const N = {
    root: byId('rc-hud'),
    level: byId('rc-level'),
    track: byId('rc-lv-track'),
    fill: byId('rc-lv-fill'),
    gpNow: byId('rc-gp-now'),
    gpNeed: byId('rc-gp-need'),
    pct: byId('rc-lv-pct'),
    coins: byId('rc-coins'),
    cash: byId('rc-cash'),
    pop: byId('rc-pop'),
    coinPill: byId('rc-coin-pill'),
    gainLayer: byId('rc-gain-layer'),
    popup: byId('rc-levelup'),
    popupN: byId('rc-levelup-n'),
    popupSub: byId('rc-levelup-sub'),
    popupRewards: byId('rc-levelup-rewards'),
    popupClose: byId('rc-levelup-close'),
  };
  if (!N.root || !N.level || !N.fill) {
    console.warn('[hud] markup HUD tidak ditemukan di index.html — modul dilewati');
    return;
  }

  const reduceMotion = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const int = v => Math.round(num(v, 0));

  /* ---------- state tampilan ---------- */
  const st = {
    level: 1,
    gp: 0,
    gpNeed: 50,
    coins: 0,
    cash: 0,
    popularity: 0,
  };
  /* nilai yang benar-benar tertulis di DOM (untuk count-up) */
  const shown = { coins: 0, cash: 0, popularity: 0 };
  const tweens = new Map();
  let rafId = 0;

  const fmtInt = v => {
    try { return Math.round(v).toLocaleString('id-ID'); } catch (_) { return String(Math.round(v)); }
  };

  /* ambang GP level aktif dari tabel asli (data.js?v=20261225a: RRC.LV[level-1][2]) */
  function levelNeed(level) {
    const rows = window.RRC && window.RRC.LV;
    const row = rows && rows[level - 1];
    const need = row ? num(row[2], 0) : 0;
    return need > 0 ? need : 50;
  }
  function levelRow(level) {
    const rows = window.RRC && window.RRC.LV;
    return rows ? rows[level - 1] : null;
  }

  /* ---------- tween angka dompet ---------- */
  function setNumber(key, to) {
    to = num(to, 0);
    const pending = tweens.get(key);
    if (reduceMotion.matches || !isFinite(to)) {
      tweens.delete(key);
      shown[key] = to;
      return;
    }
    if (pending && pending.to === to) return;         /* target sama: jangan restart */
    if (!pending && shown[key] === to) return;
    tweens.set(key, { from: shown[key], to: to, t0: performance.now(), dur: 300 });
    if (!rafId) rafId = requestAnimationFrame(stepTweens);
  }
  function stepTweens(now) {
    rafId = 0;
    let active = false;
    tweens.forEach((tw, key) => {
      const p = Math.min(1, (now - tw.t0) / tw.dur);
      const e = 1 - Math.pow(1 - p, 3);
      shown[key] = tw.from + (tw.to - tw.from) * e;
      if (p >= 1) tweens.delete(key);
      else active = true;
    });
    paintNumbers();
    if (active) rafId = requestAnimationFrame(stepTweens);
  }
  function paintNumbers() {
    if (N.coins) N.coins.textContent = fmtInt(shown.coins);
    if (N.cash) N.cash.textContent = fmtInt(shown.cash);
    if (N.pop) N.pop.textContent = num(shown.popularity, 0).toFixed(1);
  }

  function pulse(node) {
    if (!node || reduceMotion.matches) return;
    node.classList.remove('rc-pulse');
    void node.offsetWidth;               /* paksa reflow agar animasi ulang */
    node.classList.add('rc-pulse');
    clearTimeout(node._rcPulseT);
    node._rcPulseT = setTimeout(() => node.classList.remove('rc-pulse'), 620);
  }

  /* ---------- render level bar ---------- */
  function paintLevel() {
    const level = Math.max(1, int(st.level));
    const need = Math.max(1, num(st.gpNeed, levelNeed(level)));
    const gp = Math.max(0, num(st.gp, 0));
    const ratio = Math.max(0, Math.min(1, gp / need));
    const pct = Math.round(ratio * 100);

    if (N.level) N.level.textContent = 'Level ' + level;
    if (N.gpNow) N.gpNow.textContent = fmtInt(Math.min(gp, need));
    if (N.gpNeed) N.gpNeed.textContent = fmtInt(need);
    if (N.pct) N.pct.textContent = pct + '%';
    if (N.fill) N.fill.style.right = (100 - pct) + '%';
    if (N.track) {
      N.track.setAttribute('aria-valuenow', String(pct));
      N.track.setAttribute('aria-valuemax', '100');
      N.track.setAttribute('aria-valuetext',
        fmtInt(gp) + ' dari ' + fmtInt(need) + ' GP menuju level ' + (level + 1));
      N.track.title = 'Level ' + level + ' · ' + fmtInt(gp) + '/' + fmtInt(need) + ' GP';
    }
    paintUnlocks(level);
  }

  /* ---------- kartu "Unlocks at level N" (baris kanan bawah, ala RC asli) ----------
     Sumber: tabel LV (data.js?v=20261225a) kolom 3 jumlah staf, 4 slot menu, 5 ukuran ruangan.
     Level berikutnya yang menaikkan salah satu kolom itu = kartu unlock. */
  var UNLOCK_ICO = {
    staff: 'assets/ui/CookIcon.png',
    dish: 'assets/ui/FoodItem0.png',
    room: 'assets/ui/ChairIcon.png'
  };
  function unlockPlan(from) {
    var out = [];
    // tabel level ada di data.js?v=20261225a sebagai window.RRC.LV (bukan variabel global)
    var LV = (window.RRC && window.RRC.LV) || null;
    if (!LV || !LV.length) return out;
    for (var i = Math.max(1, from); i < LV.length && out.length < 3; i++) {
      var row = LV[i], prev = LV[i - 1];
      if (!row || !prev) continue;
      var kind = null;
      if (row[4] > prev[4]) kind = 'dish';
      else if (row[3] > prev[3]) kind = 'staff';
      else if (String(row[5]) !== String(prev[5])) kind = 'room';
      if (kind) out.push({ level: row[0], kind: kind });
    }
    return out;
  }
  function paintUnlocks(level) {
    var host = document.getElementById('rc-unlocks');
    if (!host) return;
    var plan = unlockPlan(level || int(st.level));
    var cards = host.children;
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i], p = plan[i];
      if (!p) { card.hidden = true; continue; }
      card.hidden = false;
      var img = card.querySelector('.rc-unlock-ico');
      if (img) img.src = UNLOCK_ICO[p.kind] || UNLOCK_ICO.dish;
      var n = card.querySelector('.rc-unlock-n');
      if (n) n.textContent = String(p.level);
      card.title = 'Unlocks at level ' + p.level;
    }
  }

  /* ---------- API: set state parsial ---------- */
  function setHudState(partial) {
    if (!partial || typeof partial !== 'object') return getState();
    if (partial.level != null) {
      const lv = Math.max(1, int(partial.level));
      if (lv !== st.level) { st.level = lv; st.gpNeed = levelNeed(lv); }
    }
    if (partial.gp != null) st.gp = Math.max(0, num(partial.gp, 0));
    if (partial.gpNeed != null) st.gpNeed = Math.max(1, num(partial.gpNeed, 50));
    if (partial.coins != null) { setNumber('coins', num(partial.coins, 0)); if (partial.coins > st.coins && !reduceMotion.matches) pulse(N.coinPill); }
    if (partial.cash != null) setNumber('cash', num(partial.cash, 0));
    if (partial.popularity != null) setNumber('popularity', Math.max(0, num(partial.popularity, 0)));

    if (partial.coins != null) st.coins = num(partial.coins, 0);
    if (partial.cash != null) st.cash = num(partial.cash, 0);
    if (partial.popularity != null) st.popularity = Math.max(0, num(partial.popularity, 0));

    st.gpNeed = levelNeed(st.level) || st.gpNeed;
    paintLevel();
    paintNumbers();
    return getState();
  }

  function getState() {
    return {
      level: st.level, gp: st.gp, gpNeed: st.gpNeed,
      coins: st.coins, cash: st.cash, popularity: st.popularity,
      percent: Math.round(Math.max(0, Math.min(1, st.gp / Math.max(1, st.gpNeed))) * 100),
    };
  }

  /* ---------- API: teks "+N" melayang ---------- */
  let gainSeq = 0;
  function showPointGain(n, x, y, unit) {
    const amount = int(n);
    if (!amount || !N.gainLayer) return;
    const suffix = unit == null ? '' : String(unit);
    const node = document.createElement('span');
    node.className = 'rc-gain';
    node.textContent = (amount > 0 ? '+' : '') + fmtInt(amount) + (suffix ? ' ' + suffix : '');

    let cx = x, cy = y;
    if (!isFinite(cx) || !isFinite(cy)) {
      const r = N.coinPill ? N.coinPill.getBoundingClientRect() : null;
      const stack = (gainSeq++ % 4) * 15;
      cx = r ? r.left + r.width / 2 : (window.innerWidth - 90);
      cy = (r ? r.bottom : 60) + 12 + stack;
    }
    node.style.left = cx + 'px';
    node.style.top = cy + 'px';
    N.gainLayer.appendChild(node);
    const life = reduceMotion.matches ? 950 : 1000;
    setTimeout(() => { if (node.parentNode) node.parentNode.removeChild(node); }, life);
  }

  /* ---------- API: popup level up ---------- */
  const ICON = {
    coin: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#ffcf5c"/><circle cx="12" cy="12" r="5.6" fill="none" stroke="#b57d10" stroke-width="1.3" opacity=".8"/></svg>',
    room: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2" stroke="#59e3ff" stroke-width="1.6"/><path d="M3.5 15.5h17" stroke="#59e3ff" stroke-width="1.4" opacity=".7"/></svg>',
    staff: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="8.4" r="3.5" fill="#ffb454"/><path d="M5 20c0-3.4 3.1-5.6 7-5.6s7 2.2 7 5.6" stroke="#ffb454" stroke-width="1.7" stroke-linecap="round"/></svg>',
    dish: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><ellipse cx="12" cy="12" rx="8.4" ry="5.4" fill="none" stroke="#7fe0a6" stroke-width="1.6"/><path d="M6 15.6c1.6 1.9 8.4 1.9 12 0" stroke="#7fe0a6" stroke-width="1.4" opacity=".7"/></svg>',
  };

  let popupTimer = 0;
  function rewardRow(icon, label, value) {
    return '<li>' + icon + '<b>' + value + '</b> <span>' + label + '</span></li>';
  }

  function showLevelUp(info) {
    if (!N.popup) return false;
    info = info && typeof info === 'object' ? info : {};
    const level = Math.max(1, int(info.level != null ? info.level : st.level + 1));
    const row = levelRow(level);
    const prev = levelRow(level - 1);

    const coinReward = int(info.coinReward != null
      ? info.coinReward
      : (row && row[6] != null ? row[6] : 0));
    const roomSize = info.roomSize != null ? info.roomSize : (row ? row[5] : null);
    const employees = int(info.employees != null ? info.employees : (row ? row[4] : 0));
    const dishes = int(info.numDishes != null ? info.numDishes : (row ? row[3] : 0));

    if (N.popupN) N.popupN.textContent = level;
    if (N.popupSub) {
      const grew = roomSize && prev && prev[5] && String(roomSize) !== String(prev[5]);
      N.popupSub.textContent = grew
        ? 'Restoranmu makin luas — ruangan ' + roomSize + '.'
        : 'Restoranmu makin terkenal!';
    }
    if (N.popupRewards) {
      let html = '';
      if (coinReward > 0) html += rewardRow(ICON.coin, 'koin bonus', fmtInt(coinReward));
      if (roomSize) html += rewardRow(ICON.room, 'ukuran ruangan', roomSize);
      if (employees > 0) html += rewardRow(ICON.staff, 'maksimal staf', String(employees));
      if (dishes > 0) html += rewardRow(ICON.dish, 'slot menu', String(dishes));
      N.popupRewards.innerHTML = html;
    }

    N.popup.hidden = false;
    if (N.popupClose) N.popupClose.focus({ preventScroll: true });
    clearTimeout(popupTimer);
    popupTimer = setTimeout(hideLevelUp, 3200);
    return true;
  }

  function hideLevelUp() {
    clearTimeout(popupTimer);
    if (N.popup) N.popup.hidden = true;
  }

  if (N.popupClose) N.popupClose.addEventListener('click', hideLevelUp);
  if (N.popup) {
    N.popup.addEventListener('click', e => { if (e.target === N.popup) hideLevelUp(); });
  }
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && N.popup && !N.popup.hidden) hideLevelUp();
  });

  /* ---------- baca simulasi ---------- */
  function readSim() {
    const api = window.RC_SIM;
    const s = api && api.sim && api.sim.state;
    if (!s) return false;
    setHudState({
      level: s.level,
      gp: s.gp != null ? s.gp : s.points,   /* worker leveler mungkin menambah state.gp */
      coins: s.coins,
      cash: s.cash,                          /* belum ada di sim.mjs?v=20261225a -> 0 */
      popularity: s.popularity,
    });
    return true;
  }

  /* ---------- drain event (index sendiri; sim-bridge tidak di-clear) ---------- */
  let seen = 0;
  function drainEvents() {
    const api = window.RC_SIM;
    if (!api || typeof api.events !== 'function') return;
    let list;
    try { list = api.events(false) || []; } catch (_) { return; }
    if (list.length < seen) seen = 0;       /* buffer direset pihak lain */
    for (let i = seen; i < list.length; i++) handleEvent(list[i]);
    seen = list.length;
  }

  function handleEvent(ev) {
    if (!ev || typeof ev !== 'object') return;
    const type = ev.type || ev.t;
    switch (type) {
      case 'paid': {
        const n = int(ev.coins != null ? ev.coins : ev.amount);
        if (n) showPointGain(n, undefined, undefined, 'koin');
        break;
      }
      case 'gp':
      case 'points':
      case 'gourmet':
      case 'gourmetPoint': {
        const n = int(ev.amount != null ? ev.amount : ev.gp);
        if (n) showPointGain(n, undefined, undefined, 'GP');
        break;
      }
      case 'level':
        showLevelUp({ level: ev.level });
        break;
      case 'levelup':
        showLevelUp(ev);
        break;
      default:
        break;                               /* order/cooked/served/hire/fire: bukan HUD */
    }
  }

  /* ---------- refresh + loop ---------- */
  function refresh() {
    readSim();
    drainEvents();
    paintLevel();
    paintNumbers();
    return getState();
  }

  let pumpId = 0;
  function startPump() {
    if (pumpId) return;
    refresh();
    pumpId = setInterval(() => { if (!document.hidden) refresh(); }, 120);
  }

  /* kesiapan simulasi: modul (type=module) bisa siap sebelum ATAU sesudah blok ini */
  if (window.RC_SIM) startPump();
  document.addEventListener('rc-sim-ready', startPump);
  if (!window.RC_SIM) {
    /* jaga-jaga bila event terlewat: coba beberapa kali, lalu berhenti */
    let tries = 0;
    const probe = setInterval(() => {
      if (window.RC_SIM) { clearInterval(probe); startPump(); }
      else if (++tries > 40) clearInterval(probe);
    }, 250);
  }

  /* render awal dengan nilai default (semua 0) supaya tidak ada teks kosong */
  paintLevel();
  paintNumbers();

  window.RC_UI = {
    ready: true,
    version: 1,
    showPointGain: showPointGain,
    showLevelUp: showLevelUp,
    hideLevelUp: hideLevelUp,
    setHudState: setHudState,
    getHudState: getState,
    refresh: refresh,
  };
})();

/* =====================================================================
   Popup angka ASLI — `CoinsAdded` (cid 766), `CoinsSubtractAsset` (769),
   `GourmetPointAdded` (1929): sprite 20 frame @25 fps yang menganimasikan
   SKALA + POSISI + ALPHA dari teks `tf_amount`.

   Catatan hasil bedah library: nama "CoinsAdded" di SWF ini BUKAN ikon
   koin berputar, melainkan popup nominal yang memantul. Bukti: characters
   '766' berisi place anak 765 → teks 764 "+2" #ffd600 font
   "Fontdinerdotcom Huggable" 18px, dengan drop shadow #7c5613; seluruh 20
   frame hanya memuat `move` matrix + color transform (tidak ada shape).
   Karena itu animasi di sini memutar TIMELINE ASLI (lihat
   tools/extract-float-anim.py → assets/game_asset/anim-float.json),
   bukan membuat efek CSS sendiri.

   API: window.RC_FloatFX.play(kind, text, x?, y?)  kind: coins|coinsMinus|gp
        window.RC_FloatFX.stats  {loaded, played, frames, lastFrame}
   Alias lama: window.RC_CoinFX.
   Otomatis terpicu dari RC_UI.showPointGain().
   ===================================================================== */
(() => {
  'use strict';

  const SRC = 'assets/game_asset/anim-float.json';
  const KIND = { coins: 'CoinsAdded', coinsMinus: 'CoinsSubtractAsset', gp: 'GourmetPointAdded' };
  const reduceMotion = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  const stats = { loaded: false, played: 0, frames: 0, lastFrame: -1 };
  let data = null;
  let loading = null;
  let seq = 0;

  function load() {
    if (data) return Promise.resolve(data);
    if (loading) return loading;
    loading = fetch(SRC, { cache: 'force-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        data = j && j.classes ? j : null;
        stats.loaded = !!data;
        if (data) stats.frames = Math.max(...Object.values(data.classes).map((c) => c.totalFrames));
        return data;
      })
      .catch(() => null);
    return loading;
  }

  /* teks gaya asli: font Huggable 18px + drop shadow dari data SWF */
  function styleFor(node, text) {
    const sh = text && text.shadow;
    const dist = sh ? (sh.distance || 1) : 1;
    const ang = sh ? (sh.angle == null ? Math.PI / 2 : sh.angle) : Math.PI / 2;
    node.style.fontFamily = "'Huggable','Trebuchet MS',system-ui,sans-serif";
    node.style.fontSize = ((text && text.size) || 18) + 'px';
    node.style.color = (text && text.color) || '#ffd600';
    node.style.lineHeight = '1.15';
    node.style.textAlign = (text && text.align) || 'center';
    node.style.textShadow = sh
      ? `${(Math.cos(ang) * dist).toFixed(1)}px ${(Math.sin(ang) * dist).toFixed(1)}px ${(sh.blur || 3)}px ${sh.color}`
      : '1px 1px 3px #7c5613';
  }

  function play(kind, text, x, y) {
    const cls = KIND[kind] || KIND.coins;
    const label = String(text == null ? '' : text);
    if (!label) return false;
    const run = (d) => {
      const anim = d && d.classes ? d.classes[cls] : null;
      if (!anim) return false;

      let cx = x, cy = y;
      if (!isFinite(cx) || !isFinite(cy)) {
        const pill = document.getElementById('rc-coin-pill');
        const r = pill ? pill.getBoundingClientRect() : null;
        cx = r ? r.left + r.width / 2 : window.innerWidth - 90;
        cy = (r ? r.bottom : 60) + 10 + (seq++ % 4) * 14;
      }

      const node = document.createElement('div');
      node.className = 'rc-float-fx';
      node.dataset.cls = cls;
      node.textContent = label;
      Object.assign(node.style, {
        position: 'fixed', left: cx + 'px', top: cy + 'px',
        pointerEvents: 'none', zIndex: '2147483000', whiteSpace: 'nowrap',
        transformOrigin: '50% 50%', willChange: 'transform, opacity',
      });
      styleFor(node, anim.text);
      document.body.appendChild(node);

      const fps = d.frameRate || 25;
      const n = anim.frames.length;
      stats.played++;
      const t0 = performance.now();
      if (reduceMotion.matches) {
        setTimeout(() => { if (node.parentNode) node.parentNode.removeChild(node); }, 900);
        stats.lastFrame = n - 1;
        return true;
      }
      (function step(now) {
        const k = Math.max(0, (now - t0) / 1000 * fps);
        const idx = Math.max(0, Math.min(n - 1, Math.floor(k)));
        const fr = anim.frames[idx];
        if (!fr) { if (node.parentNode) node.parentNode.removeChild(node); return; }
        const m = fr.m;
        /* matrix SWF: a,b,c,d,tx,ty → skala (a,d) + geser (tx,ty) */
        node.style.transform = `translate(-50%,-50%) translate(${m[4].toFixed(2)}px, ${(-m[5]).toFixed(2)}px) scale(${m[0].toFixed(4)}, ${m[3].toFixed(4)})`;
        node.style.opacity = String(fr.alpha);
        stats.lastFrame = idx;
        if (k < n - 1) requestAnimationFrame(step);
        else if (node.parentNode) node.parentNode.removeChild(node);
      })(t0);
      return true;
    };

    if (data) return run(data);
    load().then((d) => { if (d) run(d); });
    return true;
  }

  window.RC_FloatFX = { play: play, stats: stats, load: load };
  window.RC_CoinFX = window.RC_FloatFX;
  load();

  /* sambungkan ke funnel HUD: setiap "+N koin"/"+N GP" memakai timeline asli */
  let tries = 0;
  const hook = setInterval(() => {
    const ui = window.RC_UI;
    if (ui && typeof ui.showPointGain === 'function' && !ui.__coinHooked) {
      const orig = ui.showPointGain.bind(ui);
      ui.showPointGain = function (n, x, y, unit) {
        const u = unit == null ? '' : String(unit);
        const amount = Math.round(Number(n) || 0);
        if (amount && /gp|gourmet/i.test(u)) play('gp', (amount > 0 ? '+' : '') + amount, x, y);
        else if (amount && /koin|coin/i.test(u)) play(amount > 0 ? 'coins' : 'coinsMinus', (amount > 0 ? '+' : '') + amount, x, y);
        return orig(n, x, y, unit);
      };
      ui.__coinHooked = true;
      ui.playFloatFX = play;
      clearInterval(hook);
    } else if (++tries > 40) clearInterval(hook);
  }, 120);
})();
