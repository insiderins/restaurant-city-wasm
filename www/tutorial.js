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
  const DISABLED = QS.get('notut') === '1';
  const STORE_KEY = 'rc.firsttime.v1';

  // Bit first-time yang dikenal dari bundle asli (GameSettings.TYPE_FIRST_TIME_ACCESS*).
  const BITS = [
    'GIFT_INVITE_FOOD', 'ASK_FOR_INGREDIENT', '2_DISHES_PER_COURSE',
    'BOOKMARK', 'INGRADIANT_SHOP', 'GOURMET_STREET', 'PHOTO',
  ];
  const ONBOARDING = ['Tutorial1', 'Tutorial2', 'Tutorial3', 'Tutorial4', 'Tutorial5'];

  const store = { done: [], bits: {}, avatar: 0 };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.done)) store.done = raw.done.filter(x => typeof x === 'string');
      if (raw.bits && typeof raw.bits === 'object') store.bits = Object.assign({}, raw.bits);
      if (Number.isFinite(raw.avatar)) store.avatar = raw.avatar | 0;
    }
  } catch { /* localStorage rusak: mulai bersih */ }
  if (QS.get('tut') === 'reset') { store.done = []; store.bits = {}; store.avatar = 0; }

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
    root.classList.toggle('no-dim', opts.noDim === true);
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
      await this.displayHelpTextBox('', 'Welcome to <b>Restaurant City</b>!<br>Let\'s get your restaurant ready.<br>Click <b>OK</b> to start.', { ok: 'OK' });
      this.remove();
      markDone('Tutorial1');
      await T2View();
    }
  }

  /** Tutorial2 — WorldCustomiseAvatar: buat karakter chef sendiri ala RC asli. */
  async function T2View() {
    if (done('Tutorial2')) return T3Hire();
    const A = window.RC_AVATAR || {};
    const hairs = A.hairs || ['hair01', 'hair02', 'hair03', 'hair04', 'hair05', 'hair06'];
    const skins = A.skins || ['#f6d0a6', '#eab990', '#c88b5b', '#8d5524', '#ffe0bd'];
    const outfits = (A.outfits || [0, 1, 2, 3, 4, 5, 6, 7]).slice(0, 8);
    const hats = [''].concat(A.hats || ['Hat01', 'Hat02', 'Hat03']);
    const outfitColors = ['#39a9db', '#e84a7a', '#f7f7f7', '#2b2b2b', '#e85d3f', '#72c949', '#9b59b6', '#f4c742'];
    const hairColors = ['#3b2a1e', '#8b5a2b', '#d4a04a', '#c0392b', '#2c3e50', '#7f8c8d'];

    const s0 = simState();
    const chef = (s0 && s0.staff && s0.staff[0]) || { id: 1, name: 'Chef', role: 'cook', look: {} };
    const look = Object.assign({
      hair: hairs[0],
      skin: skins[0],
      outfit: 0,
      hat: hats[1] || '',
    }, chef.look || {});
    let chefName = chef.name || 'Insider';
    let restName = (s0 && s0.restaurantName) || 'My Bistro';
    let tab = 'hair';
    let rot = 0;

    const el = panel('');
    el.classList.add('rc-cc-panel');

    function applyLook() {
      chef.look = Object.assign({}, look);
      chef.name = chefName.trim() || 'Chef';
      if (s0) s0.restaurantName = restName.trim() || 'My Bistro';
      if (A.setLook && chef.id != null) A.setLook(chef.id, chef.look);
    }

    function drawPreview() {
      applyLook();
      const cv = el.querySelector('#cc-cv');
      if (!cv) return;
      const g = cv.getContext('2d');
      g.clearRect(0, 0, cv.width, cv.height);
      const sp = A.sprite ? A.sprite('cook', chef.id != null ? chef.id : 1) : null;
      if (sp) {
        g.drawImage(sp, 0, 0, sp.width, sp.height, 0, 0, cv.width, cv.height);
      } else {
        g.fillStyle = look.skin;
        g.fillRect(50, 24, 48, 48);
        g.fillStyle = outfitColors[Number(look.outfit) % outfitColors.length];
        g.fillRect(46, 74, 56, 58);
      }
      cv.style.transform = `scaleX(${rot % 2 === 0 ? 1 : -1})`;
    }

    function renderOpts() {
      const box = el.querySelector('#cc-opts');
      if (!box) return;
      box.innerHTML = '';
      let list = [];
      if (tab === 'hair') {
        list = hairs.map((h, i) => ({ val: h, label: 'Rambut ' + (i + 1), color: hairColors[i % hairColors.length], active: look.hair === h }));
      } else if (tab === 'skin') {
        list = skins.map((c, i) => ({ val: c, label: 'Kulit ' + (i + 1), color: c, active: look.skin === c }));
      } else if (tab === 'outfit') {
        list = outfits.map((o, i) => {
          const id = typeof o === 'object' ? (o.id ?? i) : o;
          return { val: id, label: 'Baju ' + (i + 1), color: outfitColors[i % outfitColors.length], active: Number(look.outfit) === Number(id) };
        });
      } else {
        list = hats.map((h, i) => ({ val: h, label: h ? ('Topi ' + i) : 'Tanpa Topi', color: h ? '#ffffff' : '#ddd', active: (look.hat || '') === h }));
      }

      for (const it of list) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rc-cc-item' + (it.active ? ' on' : '');
        b.innerHTML = `<span class="rc-cc-dot" style="background:${it.color}"></span><span>${it.label}</span>`;
        b.addEventListener('click', () => {
          look[tab] = it.val;
          drawPreview();
          renderOpts();
        });
        box.appendChild(b);
      }
    }

    el.innerHTML =
      '<h3>Create Your Chef</h3>' +
      '<div class="rc-cc-wrap">' +
        '<div class="rc-cc-stage">' +
          '<div class="rc-cc-preview"><canvas id="cc-cv" width="148" height="162"></canvas></div>' +
          '<div class="rc-cc-ctrls">' +
            '<button type="button" class="rc-cc-btn" id="cc-rotl">&#8630;</button>' +
            '<button type="button" class="rc-cc-btn" id="cc-rand">🎲 Acak</button>' +
            '<button type="button" class="rc-cc-btn" id="cc-rotr">&#8631;</button>' +
          '</div>' +
        '</div>' +
        '<div class="rc-cc-form">' +
          '<div class="rc-cc-inputs">' +
            `<div class="rc-cc-field"><label>Nama Chef</label><input id="cc-cname" maxlength="20" value="${chefName}"></div>` +
            `<div class="rc-cc-field"><label>Nama Restoran</label><input id="cc-rname" maxlength="24" value="${restName}"></div>` +
          '</div>' +
          '<div class="rc-cc-tabs">' +
            '<button type="button" class="rc-cc-tab on" data-t="hair">Rambut</button>' +
            '<button type="button" class="rc-cc-tab" data-t="skin">Kulit</button>' +
            '<button type="button" class="rc-cc-tab" data-t="outfit">Baju</button>' +
            '<button type="button" class="rc-cc-tab" data-t="hat">Topi</button>' +
          '</div>' +
          '<div class="rc-cc-opts" id="cc-opts"></div>' +
          '<div class="rc-tut-row"><button type="button" class="rc-tut-ok" data-go="1">Selesai &amp; Mulai</button></div>' +
        '</div>' +
      '</div>';

    el.querySelector('#cc-cname').addEventListener('input', (e) => { chefName = e.target.value; applyLook(); });
    el.querySelector('#cc-rname').addEventListener('input', (e) => { restName = e.target.value; applyLook(); });
    el.querySelector('#cc-rotl').addEventListener('click', () => { rot++; drawPreview(); });
    el.querySelector('#cc-rotr').addEventListener('click', () => { rot++; drawPreview(); });
    el.querySelector('#cc-rand').addEventListener('click', () => {
      look.hair = hairs[Math.floor(Math.random() * hairs.length)];
      look.skin = skins[Math.floor(Math.random() * skins.length)];
      const o = outfits[Math.floor(Math.random() * outfits.length)];
      look.outfit = typeof o === 'object' ? (o.id ?? 0) : o;
      look.hat = hats[Math.floor(Math.random() * hats.length)];
      drawPreview();
      renderOpts();
    });
    el.querySelectorAll('.rc-cc-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        tab = btn.dataset.t;
        el.querySelectorAll('.rc-cc-tab').forEach(b => b.classList.toggle('on', b === btn));
        renderOpts();
      });
    });

    drawPreview();
    renderOpts();

    await new Promise(res => {
      panelResolve = res;
      el.querySelector('[data-go]').addEventListener('click', () => {
        applyLook();
        if (window.RC_SIM && window.RC_SIM.save) window.RC_SIM.save();
        if (window.RC_ORIG_HUD && window.RC_ORIG_HUD.refresh) window.RC_ORIG_HUD.refresh();
        closePanel();
      });
    });
    window.RC_COOK_SEED = playerAvatarSeed();
    markDone('Tutorial2');
    return T3Hire();
  }

  /** Tutorial3 — WorldHire: karyawan pertama (cook + waiter). */
  function T3Hire() {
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
            render();
          });
        }
        const next = el.querySelector('[data-next]');
        if (next && staff >= 2) next.addEventListener('click', () => closePanel());
      };
      render();
      panelResolve = () => { markDone('Tutorial3'); resolve(); };
    }).then(T4Serve);
  }

  /** Tutorial4 — karyawan sudah ada, lanjut ke layanan pertama. */
  async function T4Serve() {
    if (done('Tutorial4')) return T5Mail();
    const s = new TutorialScript('Tutorial4');
    await helpBox('', 'Great! Your team is ready.<br>Customers will come in and your <b>cook</b> prepares the dish, ' +
      'the <b>waiter</b> serves it.<br>Keep them happy to earn coins and Gourmet Points.', { ok: 'Lanjut' });
    s.remove();
    markDone('Tutorial4');
    return T5Mail();
  }

  /** Tutorial5 — kotak surat / hadiah pertama (GameStartMessageMail). */
  async function T5Mail() {
    if (done('Tutorial5')) return finish();
    const gifted = addCoins(200);
    const s = new TutorialScript('Tutorial5');
    await helpBox('Mail', 'You\'ve got <b>mail</b>! Your welcome gift has arrived: <b>200 coins</b>.<br>' +
      'Check the mailbox regularly for gifts from friends.', { ok: 'Ambil hadiah' });
    s.remove();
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
    ensureRoot();
    root.hidden = false;
    // Tutorial asli menyembunyikan sebagian HUD & mengosongkan staf saat mulai.
    document.body.classList.add('rc-tut-on');
    const s = simState();
    if (s && !done('Tutorial3')) s.staff.length = 0;
    try {
      await new T1().run();
    } catch (e) {
      console.warn('tutorial berhenti:', e && e.message);
      hideRoot();
    }
    busy = false;
    document.body.classList.remove('rc-tut-on');
    return true;
  }

  function skip() {
    if (!busy) { hideRoot(); return; }
    ONBOARDING.forEach(markDone);
    busy = false;
    hideRoot();
    document.body.classList.remove('rc-tut-on');
    store.onboardingDone = true;
    save();
  }

  function reset() {
    store.done = []; store.bits = {}; store.avatar = 0;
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
