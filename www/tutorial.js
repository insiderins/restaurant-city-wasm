/* Onboarding / tutorial — port dari sistem asli Restaurant City
 * (com.playfish.games.cooking.tutorials.*, lihat docs/TUTORIAL.md).
 *
 * Struktur asli yang dipertahankan:
 *   TutorialScript   : step machine (tick / wait / displayHelpTextBox / remove)
 *   TutorialTextPopUp: kotak teks bantuan + tombol OK
 *   TutArrowAnim     : panah kuning penunjuk target
 *   Tutorial1..5     : welcome → WorldCustomiseAvatar → WorldHire → serve → mail
 *   FIRST_TIME_ACCESS_BIT_* : tutorial fitur (resep, kuis, mail, street, dst.)
 *
 * API: window.RC_TUTORIAL
 *   start()                  jalankan Tutorial1 (kalau belum selesai)
 *   skip()                   lewati rantai onboarding
 *   reset()                  hapus semua flag first-time (debug)
 *   feature(name, target?)   jalankan tutorial fitur sekali saja
 *   state()                  { done:[], bits:{}, avatar }
 * URL: ?notut=1 menonaktifkan, ?tut=reset mengulang onboarding.
 */
(() => {
  const QS = new URLSearchParams(location.search);
  const DISABLED = QS.get('notut') === '1' || QS.get('tut') === 'done';
  const STORE_KEY = 'rc.firsttime.v1';

  // Bit first-time yang dikenal dari bundle asli (GameSettings.TYPE_FIRST_TIME_ACCESS*).
  const BITS = [
    'GIFT_INVITE_FOOD', 'ASK_FOR_INGREDIENT', '2_DISHES_PER_COURSE',
    'BOOKMARK', 'INGRADIANT_SHOP', 'GOURMET_STREET', 'PHOTO',
  ];
  const ONBOARDING = ['Tutorial1', 'Tutorial2', 'Tutorial3', 'Tutorial4', 'Tutorial5'];

  const store = { done: [], bits: {}, avatar: 0, onboardingDone: false };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.done)) store.done = raw.done.filter(x => typeof x === 'string');
      if (raw.bits && typeof raw.bits === 'object') store.bits = Object.assign({}, raw.bits);
      if (Number.isFinite(raw.avatar)) store.avatar = raw.avatar | 0;
      if (typeof raw.onboardingDone === 'boolean') store.onboardingDone = raw.onboardingDone;
    }
  } catch { /* localStorage rusak: mulai bersih */ }
  if (QS.get('tut') === 'reset') {
    store.done = []; store.bits = {}; store.avatar = 0; store.onboardingDone = false;
  }

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch {}
  }
  const done = n => store.done.includes(n);
  function markDone(n) {
    if (!done(n)) { store.done.push(n); save(); }
  }
  function bit(name) { return !!store.bits[name]; }
  function setBit(name) { store.bits[name] = true; save(); }

  // --------------------------------------------------------------- DOM ------
  let root, dimEl, spotEl, boxEl, arrowEl, skipEl, panelEl;
  let boxResolve = null;
  let panelResolve = null;
  let skipped = false;

  function ensureRoot() {
    if (root) return root;
    root = document.createElement('div');
    root.id = 'rc-tut';
    root.hidden = true;
    root.innerHTML =
      '<div class="rc-tut-dim"></div>' +
      '<div class="rc-tut-spot"></div>' +
      '<svg class="rc-tut-arrow" viewBox="0 0 64 64" aria-hidden="true">' +
        '<path d="M32 4 L56 34 L40 34 L40 60 L24 60 L24 34 L8 34 Z" fill="#ffd84a" stroke="#a86700" stroke-width="3" stroke-linejoin="round"/>' +
      '</svg>' +
      '<div class="rc-tut-box" data-title=""><div class="rc-tut-text"></div>' +
        '<div class="rc-tut-row"><button type="button" class="rc-tut-ok">OK</button></div></div>' +
      '<button type="button" class="rc-tut-skip">Lewati tutorial ✕</button>';
    document.body.appendChild(root);
    dimEl = root.querySelector('.rc-tut-dim');
    spotEl = root.querySelector('.rc-tut-spot');
    boxEl = root.querySelector('.rc-tut-box');
    arrowEl = root.querySelector('.rc-tut-arrow');
    skipEl = root.querySelector('.rc-tut-skip');
    boxEl.querySelector('.rc-tut-ok').addEventListener('click', () => closeBox(true));
    skipEl.addEventListener('click', () => skip());
    return root;
  }

  function closeBox(ok) {
    if (boxEl) boxEl.classList.remove('on');
    if (spotEl) spotEl.classList.remove('on');
    if (arrowEl) arrowEl.classList.remove('on');
    const r = boxResolve; boxResolve = null;
    if (r) r(ok);
  }

  /** Kotak teks bantuan ala TutorialTextPopUp: kembali Promise saat OK diklik. */
  function helpBox(title, text, opts = {}) {
    ensureRoot();
    root.hidden = false;
    boxEl.dataset.title = title || '';
    boxEl.querySelector('.rc-tut-text').innerHTML = text;
    boxEl.querySelector('.rc-tut-ok').textContent = opts.ok || 'OK';
    boxEl.classList.add('on');
    let target = opts.target;
    if (typeof target === 'string') target = document.querySelector(target);
    // Lapisan gelap hanya dipakai untuk menyorot target. Tanpa target, scene
    // dibiarkan terang supaya tidak ada wash hitam/marun di seluruh ruangan
    // (perbaikan bug "hitam merah"): sebelumnya #00000066 menutup seluruh
    // kanvas selama onboarding walau tak ada yang disorot.
    root.classList.toggle('no-dim', opts.noDim === true || !target);
    if (target) {
      const r = target.getBoundingClientRect();
      spotEl.style.left = (r.left - 6) + 'px';
      spotEl.style.top = (r.top - 6) + 'px';
      spotEl.style.width = (r.width + 12) + 'px';
      spotEl.style.height = (r.height + 12) + 'px';
      spotEl.classList.add('on');
      if (opts.arrow !== false) {
        arrowEl.style.left = (r.left + r.width / 2 - 27) + 'px';
        arrowEl.style.top = Math.max(8, r.top - 66) + 'px';
        arrowEl.classList.add('on');
      }
    }
    return new Promise(res => { boxResolve = res; });
  }

  /** Panel (pengganti popup Flash): html bebas, kembali {el, close}. */
  function panel(html) {
    ensureRoot();
    root.hidden = false;
    closePanel();
    panelEl = document.createElement('div');
    panelEl.className = 'rc-tut-panel';
    panelEl.innerHTML = html;
    root.appendChild(panelEl);
    requestAnimationFrame(() => panelEl && panelEl.classList.add('on'));
    return panelEl;
  }

  function closePanel() {
    if (!panelEl) return;
    const el = panelEl; panelEl = null;
    el.classList.remove('on');
    setTimeout(() => el.remove(), 220);
    const r = panelResolve; panelResolve = null;
    if (r) r();
  }

  function hideRoot() {
    closeBox(false);
    closePanel();
    if (root) {
      root.hidden = true;
      root.classList.remove('no-dim');
    }
    document.body.classList.remove('rc-tut-on');
  }

  // ------------------------------------------------------------ base class --
  /** Padanan TutorialScript asli: step machine + wait + popup + tick. */
  class TutorialScript {
    constructor(name) {
      this.name = name;
      this.step = 0;
      this.waitTimer = 0;
      this.curHelpTextBox = null;
      this.dead = false;
    }
    wait(ms) { this.waitTimer = Math.max(this.waitTimer, ms); return this; }
    tick(dt) {
      if (this.dead) return;
      if (this.waitTimer > 0) { this.waitTimer -= dt; return; }
      if (typeof this.tickScript === 'function') this.tickScript(dt);
    }
    displayHelpTextBox(title, text, opts) {
      return helpBox(title, text, opts).then(ok => {
        this.curHelpTextBox = null;
        this.step += 1;
        return ok;
      });
    }
    remove() { this.dead = true; this.curHelpTextBox = null; }
  }

  // ------------------------------------------------------ util sim / coins ---
  function simState() {
    const sim = window.RC_SIM && window.RC_SIM.sim;
    return sim && sim.state ? sim.state : null;
  }
  function addCoins(n) {
    const s = simState();
    if (!s) return false;
    s.coins = Math.max(0, s.coins + n);
    if (window.RC_SIM && window.RC_SIM.save) window.RC_SIM.save();
    return true;
  }
  function playerAvatarSeed() { return store.avatar | 0; }

  // --------------------------------------------------------- Tutorial1..5 ---
  /** Tutorial1 — welcome, lalu pindah ke layar buat avatar (WorldCustomiseAvatar). */
  class T1 extends TutorialScript {
    constructor() { super('Tutorial1'); this.step = 0; }
    async run() {
      if (!done('Tutorial1')) {
        const ok = await this.displayHelpTextBox('', 'Welcome to <b>Restaurant City</b>!<br>Create your chef and name your restaurant.<br>Click <b>OK</b> to start.', { ok: 'OK' });
        this.remove();
        if (skipped || !ok) return;
        markDone('Tutorial1');
      }
      if (skipped) return;
      await T2View();
    }
  }

  /** Tutorial2 — WorldCustomiseAvatar: pilih tampilan chef, lalu world masuk. */
  async function T2View() {
    if (skipped) return;
    if (done('Tutorial2')) return T3Hire();
    if (window.RC_WARDROBE && typeof window.RC_WARDROBE.open === 'function') {
      if (root) root.hidden = true;
      await new Promise((res) => window.RC_WARDROBE.open(0, { onboarding: true, onDone: res }));
      if (skipped) return;
      window.RC_COOK_SEED = playerAvatarSeed();
      markDone('Tutorial2');
      return T3Hire();
    }
    const looks = [0, 1, 2, 3];
    const cards = looks.map(i => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const label = ['Chef', 'Cook', 'Sous', 'Pastry'][i] || ('Gaya ' + (i + 1));
      return { i, canvas, label };
    });
    const el = panel(
      '<h3>Create your chef</h3>' +
      '<div class="rc-tut-grid">' +
      cards.map(c => `<div class="rc-tut-opt${store.avatar === c.i ? ' sel' : ''}" data-i="${c.i}"></div>`).join('') +
      '</div>' +
      '<div class="rc-tut-row" style="margin-top:14px"><button type="button" class="rc-tut-ok" data-go="1">Mulai</button></div>'
    );
    // render preview pakai atlas avatar asli
    for (const c of cards) {
      const opt = el.querySelector(`[data-i="${c.i}"]`);
      opt.appendChild(c.canvas);
      const name = document.createElement('span');
      name.textContent = c.label;
      opt.appendChild(name);
      const sp = window.RC_AVATAR && window.RC_AVATAR.sprite ? window.RC_AVATAR.sprite('cook', c.i) : null;
      const cx = c.canvas.getContext('2d');
      if (sp) cx.drawImage(sp, 0, 0, 64, 64);
      else { cx.fillStyle = '#e8b98d'; cx.fillRect(16, 8, 32, 52); }
      opt.addEventListener('click', () => {
        store.avatar = c.i; save();
        el.querySelectorAll('.rc-tut-opt').forEach(o => o.classList.toggle('sel', o === opt));
        if (window.RC_AVATAR.sprite) { /* cache per (role,seed) sudah menangani */ }
      });
    }
    await new Promise(res => {
      panelResolve = res;
      el.querySelector('[data-go]').addEventListener('click', () => closePanel());
    });
    if (skipped) return;
    window.RC_COOK_SEED = playerAvatarSeed();
    markDone('Tutorial2');
    return T3Hire();
  }

  /** Tutorial3 — WorldHire: karyawan pertama (cook + waiter). */
  function T3Hire() {
    if (skipped) return Promise.resolve();
    if (done('Tutorial3')) return T4Serve();
    return new Promise(resolve => {
      const el = panel('');
      const render = () => {
        const s = simState();
        const staff = s ? s.staff.length : 0;
        const cand = [
          { name: 'Mia', role: 'cook', cost: 100, blurb: 'Cepat memasak' },
          { name: 'Ben', role: 'waiter', cost: 100, blurb: 'Rajin melayani' },
          { name: 'Lia', role: 'waiter', cost: 100, blurb: 'Ramah ke tamu' },
        ];
        el.innerHTML =
          '<h3>Hire your staff</h3>' +
          '<div class="rc-tut-text" style="text-align:center;margin-bottom:12px">' +
            'Restoran butuh <b>2 karyawan</b>: satu <b>cook</b> dan satu <b>waiter</b>.<br>' +
            `<span style="font-size:12px;color:#8a7440">Karyawan: ${staff}/2 · Koin: ${s ? Math.round(s.coins) : '—'}</span>` +
          '</div>' +
          '<div class="rc-tut-grid">' +
            cand.map((c, i) => `<div class="rc-tut-opt" data-c="${i}">` +
              `<canvas width="64" height="64" data-cv="${i}"></canvas>${c.name}<br>` +
              `<span style="font-size:10px;color:#8a7440">${c.role} · ${c.cost} koin</span></div>`).join('') +
          '</div>' +
          `<div class="rc-tut-row" style="margin-top:14px">` +
            `<button type="button" class="rc-tut-ok" data-next="1" ${staff >= 2 ? '' : 'disabled style="filter:grayscale(1);opacity:.55"'}>Lanjut</button>` +
          '</div>';
        for (let i = 0; i < cand.length; i++) {
          const cv = el.querySelector(`[data-cv="${i}"]`);
          const sp = window.RC_AVATAR && window.RC_AVATAR.sprite
            ? window.RC_AVATAR.sprite(cand[i].role, i + 1) : null;
          const cx = cv.getContext('2d');
          if (sp) cx.drawImage(sp, 0, 0, 64, 64);
          el.querySelector(`[data-c="${i}"]`).addEventListener('click', () => {
            const s2 = simState();
            if (!s2) return;
            if (s2.staff.length >= 2) return;
            if (!window.RC_SIM || !window.RC_SIM.sim) return;
            const hired = window.RC_SIM.sim.hire(cand[i].name, cand[i].role, cand[i].cost);
            if (!hired) {
              el.querySelector('h3').textContent = 'Koin tidak cukup';
              return;
            }
            window.RC_SIM?.save?.();
            render();
          });
        }
        const next = el.querySelector('[data-next]');
        if (next && staff >= 2) next.addEventListener('click', () => closePanel());
      };
      render();
      panelResolve = () => { if (!skipped) markDone('Tutorial3'); resolve(); };
    }).then(() => (skipped ? undefined : T4Serve()));
  }

  /** Tutorial4 — karyawan sudah ada, lanjut ke layanan pertama. */
  async function T4Serve() {
    if (skipped) return;
    if (done('Tutorial4')) return T5Mail();
    const s = new TutorialScript('Tutorial4');
    const ok = await helpBox('', 'Great! Your team is ready.<br>Customers will come in and your <b>cook</b> prepares the dish, ' +
      'the <b>waiter</b> serves it.<br>Keep them happy to earn coins and Gourmet Points.', { ok: 'Lanjut' });
    s.remove();
    if (skipped || !ok) return;
    markDone('Tutorial4');
    return T5Mail();
  }

  /** Tutorial5 — kotak surat / hadiah pertama (GameStartMessageMail). */
  async function T5Mail() {
    if (skipped) return;
    if (done('Tutorial5')) return finish();
    const gifted = addCoins(200);
    const s = new TutorialScript('Tutorial5');
    const ok = await helpBox('Mail', 'You\'ve got <b>mail</b>! Your welcome gift has arrived: <b>200 coins</b>.<br>' +
      'Check the mailbox regularly for gifts from friends.', { ok: 'Ambil hadiah' });
    s.remove();
    if (skipped || !ok) return;
    if (gifted && window.RC_UI && window.RC_UI.refresh) window.RC_UI.refresh();
    setBit('GIFT_INVITE_FOOD');
    markDone('Tutorial5');
    return finish();
  }

  function finish() {
    hideRoot();
    ONBOARDING.forEach(markDone);
    store.onboardingDone = true;
    save();
    if (window.RC_UI && window.RC_UI.refresh) window.RC_UI.refresh();
  }

  // ------------------------------------------------ tutorial fitur (flags) ---
  const FEATURES = {
    TutorialRecipeMenu: {
      target: '#rc-unlocks',
      steps: [
        ['Recipe Menu', 'Open the <b>Recipe Menu</b> to see the dishes you can cook.'],
        ['Recipe Menu', 'Choose a dish to see the <b>ingredients</b> it needs.'],
        ['Recipe Menu', 'Cook it and serve it to earn <b>Gourmet Points</b>.'],
      ],
    },
    TutorialQuiz: {
      target: '#rc-hud',
      steps: [['Quiz', 'Answer the <b>cooking quiz</b> to earn bonus coins!']],
    },
    TutorialMailClient: {
      target: '#rc-hud',
      steps: [['Mail', 'This is your <b>mailbox</b>. Friends can send you gifts and ingredients.']],
    },
    TutorialStreet: {
      target: '#rc-hud',
      steps: [['Gourmet Street', 'Visit <b>Gourmet Street</b> to meet other chefs and taste their dishes.']],
    },
    TutorialDrinks: {
      target: '#rc-hud',
      steps: [['Drinks', 'Add <b>drinks</b> to your menu — customers love them.']],
    },
    TutorialGardenPlot: {
      target: '#rc-hud',
      steps: [['Garden', 'Plant <b>seeds</b> in your garden plot to grow fresh ingredients.']],
    },
    TutorialGourmetStreet: {
      target: '#rc-hud',
      steps: [['Gourmet Street', 'Your restaurant is on <b>Gourmet Street</b> now. Decorate it to stand out!']],
    },
    TutorialHappyCustomers: {
      target: '#rc-hud',
      steps: [['Happy Customers', 'Happy customers give more <b>Gourmet Points</b>. Keep tables clean and service fast.']],
    },
    TutorialTwoDishesPerCourse: {
      target: '#rc-hud',
      steps: [['Menu', 'You can now serve <b>two dishes per course</b>. Update your menu!']],
    },
  };

  async function runFeature(name, targetSel) {
    const f = FEATURES[name];
    if (!f || done(name)) return false;
    const target = targetSel || f.target;
    for (const [title, text] of f.steps) {
      await helpBox(title, text, { ok: 'OK', target });
      if (!root || root.hidden) break;
    }
    markDone(name);
    setBit(name);
    hideRoot();
    return true;
  }

  // ------------------------------------------------------------- runner -----
  let current = null;
  let busy = false;

  async function runOnboarding() {
    if (busy) return false;
    if (store.onboardingDone && ONBOARDING.every(done)) return false;
    if (ONBOARDING.every(done)) { store.onboardingDone = true; save(); return false; }
    busy = true;
    skipped = false;
    ensureRoot();
    root.hidden = false;
    // Tutorial asli menyembunyikan sebagian HUD & mengosongkan staf saat mulai.
    document.body.classList.add('rc-tut-on');
    // Biarkan staf awal tetap standby di restoran agar chef langsung siap di kompor.
    try {
      await new T1().run();
    } catch (e) {
      console.warn('tutorial berhenti:', e && e.message);
      hideRoot();
    } finally {
      busy = false;
      document.body.classList.remove('rc-tut-on');
    }
    return true;
  }

  function skip() {
    skipped = true;
    if (window.RC_WARDROBE && typeof window.RC_WARDROBE.isOpen === 'function' && window.RC_WARDROBE.isOpen()) {
      window.RC_WARDROBE.close();
    }
    ONBOARDING.forEach(markDone);
    busy = false;
    store.onboardingDone = true;
    save();
    hideRoot();
  }

  function reset() {
    store.done = []; store.bits = {}; store.avatar = 0; store.onboardingDone = false;
    skipped = false;
    save();
    return state();
  }

  function state() {
    return { done: store.done.slice(), bits: Object.assign({}, store.bits), avatar: store.avatar, busy };
  }

  // Mulai setelah preloader hilang (padanan Engine.isLoadingComplete).
  function waitPreloader(cb) {
    let tries = 0;
    const tick = () => {
      const el = document.getElementById('rc-preloader');
      const gone = !el || el.classList.contains('rc-out');
      if (gone || ++tries > 400) cb();
      else requestAnimationFrame(tick);
    };
    tick();
  }

  window.RC_TUTORIAL = {
    version: 1,
    start: runOnboarding,
    skip,
    reset,
    state,
    feature: runFeature,
    features: Object.keys(FEATURES),
    get running() { return busy; },
  };

  if (!DISABLED) {
    waitPreloader(() => {
      setTimeout(() => { runOnboarding(); }, 420);
    });
  }
})();
