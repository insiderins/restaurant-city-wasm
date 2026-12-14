/* staff-detail.js — modal detail pegawai ala Restaurant City asli (1000438825.jpg).
 * Dibuka saat kartu staf di dock bawah diklik.
 * Mendukung ganti peran (Rest / Janitor / Chef / Waiter), isi energi (4 minuman/makanan),
 * pecat (Sack), buka Uniform (Employee Outfit), dan navigasi antar pegawai (< / >).
 */
(() => {
  'use strict';

  const BOOSTERS = [
    { name: 'Fruit Juice', price: 80, gain: 25, svg: '<svg viewBox="0 0 40 40"><path d="M12 10h16l-2 14a6 6 0 01-12 0z" fill="#e64545" stroke="#3b2a1e" stroke-width="2"/><path d="M20 24v9M14 33h12" stroke="#3b2a1e" stroke-width="2.5" stroke-linecap="round"/></svg>' },
    { name: 'Heart Lollipop', price: 150, gain: 45, svg: '<svg viewBox="0 0 40 40"><path d="M20 23v12" stroke="#d9c6a5" stroke-width="3" stroke-linecap="round"/><path d="M20 24c-7-4-11-9-11-14a6 6 0 0111-3 6 6 0 0111 3c0 5-4 10-11 14z" fill="#ff5e96" stroke="#3b2a1e" stroke-width="2"/></svg>' },
    { name: 'Berry Sundae', price: 200, gain: 70, svg: '<svg viewBox="0 0 40 40"><path d="M11 18h18l-4 13H15z" fill="#bfe8ff" stroke="#3b2a1e" stroke-width="2"/><circle cx="20" cy="14" r="7" fill="#fff5e6" stroke="#3b2a1e" stroke-width="2"/><circle cx="20" cy="9" r="3" fill="#e82e4a"/></svg>' },
    { name: 'Royal Cake', price: 280, gain: 100, svg: '<svg viewBox="0 0 40 40"><path d="M8 22h24v10H8z" fill="#f7c873" stroke="#3b2a1e" stroke-width="2"/><path d="M8 22c4-5 20-5 24 0" fill="#ff8fb1" stroke="#3b2a1e" stroke-width="2"/><circle cx="20" cy="14" r="3.5" fill="#e82e4a" stroke="#3b2a1e" stroke-width="1.5"/></svg>' },
  ];

  const ROLES = [
    { key: 'rest', label: 'Rest', svg: '<svg viewBox="0 0 40 34"><rect x="4" y="16" width="32" height="10" rx="3" fill="#d9a236" stroke="#3b2a1e" stroke-width="2"/><rect x="6" y="10" width="10" height="7" rx="2" fill="#fff" stroke="#3b2a1e" stroke-width="1.5"/></svg>' },
    { key: 'janitor', label: 'Janitor', svg: '<svg viewBox="0 0 40 34"><path d="M10 10h20l-3 18H13z" fill="#f2c438" stroke="#3b2a1e" stroke-width="2"/><path d="M12 10c0-5 16-5 16 0" fill="none" stroke="#3b2a1e" stroke-width="2"/></svg>' },
    { key: 'cook', label: 'Chef', svg: '<svg viewBox="0 0 40 34"><path d="M11 23h18v5H11z" fill="#fff" stroke="#3b2a1e" stroke-width="2"/><path d="M10 23c-4-1-5-7-1-10 2-2 6-1 7-4 1-3 7-3 8 0 1 3 5 2 7 4 4 3 3 9-1 10z" fill="#fff" stroke="#3b2a1e" stroke-width="2"/></svg>' },
    { key: 'waiter', label: 'Waiter', svg: '<svg viewBox="0 0 40 34"><path d="M6 23a14 14 0 0128 0z" fill="#d4d8dc" stroke="#3b2a1e" stroke-width="2"/><circle cx="20" cy="7" r="3" fill="#d4d8dc" stroke="#3b2a1e" stroke-width="1.5"/><rect x="4" y="23" width="32" height="4" rx="2" fill="#9ea5ac" stroke="#3b2a1e" stroke-width="1.5"/></svg>' },
  ];

  const css = document.createElement('style');
  css.id = 'rc-staff-detail-css';
  css.textContent = `
  #rc-sd-wrap{position:fixed;inset:0;z-index:65;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.35);font-family:var(--rc-hfont,"Trebuchet MS",sans-serif);user-select:none}
  #rc-sd-wrap.on{display:flex}
  .rc-sd-card{
    width:min(450px,calc(100vw - 24px));background:linear-gradient(180deg,#ffffff 0%,#ece9ec 100%);
    border:4px solid #8c9094;border-radius:18px;box-shadow:inset 0 2px 0 #fff,0 14px 36px rgba(0,0,0,.45);
    padding:12px 14px 14px;box-sizing:border-box;color:#3b2a1e;position:relative;
  }
  .rc-sd-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
  .rc-sd-port{position:relative;width:58px;height:56px;background:#fff;border:3px solid #969a9e;border-radius:6px;display:grid;place-items:center;flex:none}
  .rc-sd-port canvas{width:52px;height:48px}
  .rc-sd-roles{display:flex;gap:6px;align-items:center}
  .rc-sd-role{
    width:52px;height:54px;border-radius:8px;border:2.5px solid #969a9e;background:linear-gradient(#fafafa,#dfe2e6);
    cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:2px;
    transition:transform .1s;
  }
  .rc-sd-role:hover{transform:translateY(-2px)}
  .rc-sd-role.on{background:linear-gradient(#fff5cc,#ffd85a);border-color:#e09a14;box-shadow:0 0 0 2px #fff,0 0 10px rgba(240,165,24,.6)}
  .rc-sd-role img,.rc-sd-role svg{width:28px;height:26px;object-fit:contain}
  .rc-sd-role span{font-size:11px;color:#fff;text-shadow:var(--rc-hstroke);line-height:1}
  .rc-sd-clock{display:flex;flex-direction:column;align-items:center;gap:2px;flex:none}
  .rc-sd-clocki{width:40px;height:40px;border-radius:50%;background:conic-gradient(#5cd147 0deg 280deg,#ddd 280deg 360deg);border:3px solid #2e6b22;box-shadow:0 2px 0 rgba(0,0,0,.2)}
  .rc-sd-clock b{font-size:13px;color:#fff;text-shadow:var(--rc-hstroke)}

  .rc-sd-mid{display:grid;grid-template-columns:108px 1fr 108px;align-items:center;gap:8px;min-height:165px;margin:4px 0 10px}
  .rc-sd-col{display:flex;flex-direction:column;align-items:center;gap:10px}
  .rc-sd-center{display:flex;flex-direction:column;align-items:center;justify-content:center}
  .rc-sd-name{font-size:16px;color:#524e4b;margin-bottom:4px;font-weight:700}
  .rc-sd-av{width:128px;height:132px;display:grid;place-items:center}
  .rc-sd-av canvas{width:120px;height:126px}

  .rc-sd-act{border:0;background:none;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;padding:2px;transition:transform .1s}
  .rc-sd-act:hover{transform:scale(1.07)}
  .rc-sd-act span{font-size:13px;color:#fff;text-shadow:var(--rc-hstroke)}
  .rc-sd-arr{width:42px;height:42px;border-radius:8px;border:2.5px solid #9c6a09;background:linear-gradient(#f7cb45,#e39b14);cursor:pointer;display:grid;place-items:center;box-shadow:0 2px 0 rgba(0,0,0,.25)}
  .rc-sd-arr:hover{filter:brightness(1.08)}
  .rc-sd-done{width:54px;height:54px;border-radius:10px;border:3px solid #357519;background:linear-gradient(#7fe043,#4ea822);cursor:pointer;display:grid;place-items:center;color:#fff;font-size:32px;font-weight:900;text-shadow:0 2px 0 #265910;box-shadow:0 3px 0 rgba(0,0,0,.25)}
  .rc-sd-done:hover{filter:brightness(1.08)}

  .rc-sd-bot{
    background:#fff;border:3px solid #b5b8bc;border-radius:12px;padding:8px 10px;
    display:grid;grid-template-columns:repeat(4,1fr);gap:8px;
  }
  .rc-sd-boost{
    border:3px solid #6b6e72;border-radius:10px;background:linear-gradient(#f5f5f5,#d8dbdf);
    cursor:pointer;display:flex;flex-direction:column;align-items:center;padding:4px;transition:transform .1s;
  }
  .rc-sd-boost:hover{transform:translateY(-2px);border-color:#e09a14}
  .rc-sd-boost svg{width:38px;height:38px}
  .rc-sd-boost b{font-size:13px;color:#fff;text-shadow:var(--rc-hstroke);margin-top:-2px}
  `;

  let wrap = null, currentId = null;

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function staffList() { const s = sim(); return (s && s.state && s.state.staff) || []; }

  function clockStr(energy) {
    const secs = Math.max(0, Math.round((energy == null ? 100 : energy) * 144));
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function render() {
    if (!wrap) return;
    const list = staffList();
    if (!list.length) { close(); return; }
    let a = list.find(v => v.id === currentId);
    if (!a) { a = list[0]; currentId = a.id; }

    const activeRole = a._uiRole || a.role || 'waiter';
    wrap.querySelector('.rc-sd-name').textContent = a.name || 'Pegawai';
    wrap.querySelector('.rc-sd-clock b').textContent = clockStr(a.energy);
    const deg = Math.round(Math.max(0, Math.min(100, a.energy == null ? 100 : a.energy)) * 3.6);
    wrap.querySelector('.rc-sd-clocki').style.background = `conic-gradient(#5cd147 0deg ${deg}deg, #ddd ${deg}deg 360deg)`;

    wrap.querySelectorAll('.rc-sd-role').forEach(btn => {
      btn.classList.toggle('on', btn.dataset.role === activeRole);
    });

    if (window.RC_AVATAR && window.RC_AVATAR.composer && window.RC_AVATAR.sprite) {
      try {
        const seed = (a.role === 'cook' && Number.isFinite(window.RC_COOK_SEED)) ? window.RC_COOK_SEED : (a.id == null ? 1 : a.id);
        const spr = window.RC_AVATAR.sprite(a.role || 'waiter', seed);
        if (spr) {
          const pCv = wrap.querySelector('.rc-sd-port canvas');
          const pg = pCv.getContext('2d');
          pg.clearRect(0, 0, pCv.width, pCv.height);
          pg.drawImage(spr, 0, 0, spr.width, spr.height * 0.52, 0, 0, pCv.width, pCv.height);

          const aCv = wrap.querySelector('.rc-sd-av canvas');
          const ag = aCv.getContext('2d');
          ag.clearRect(0, 0, aCv.width, aCv.height);
          ag.drawImage(spr, 0, 0, spr.width, spr.height, 0, 0, aCv.width, aCv.height);
        }
      } catch (e) { /* abaikan */ }
    }
  }

  function build() {
    if (wrap) return;
    document.head.appendChild(css);
    wrap = document.createElement('div');
    wrap.id = 'rc-sd-wrap';
    wrap.innerHTML = `
      <div class="rc-sd-card">
        <div class="rc-sd-top">
          <div class="rc-sd-port"><canvas width="52" height="48"></canvas><span style="position:absolute;right:-6px;bottom:-6px;font-size:18px;filter:drop-shadow(0 1px 1px rgba(0,0,0,.4))">🏠</span></div>
          <div class="rc-sd-roles">
            ${ROLES.map(r => `
              <button type="button" class="rc-sd-role" data-role="${r.key}">
                ${r.img ? `<img src="${r.img}" alt="">` : r.svg}
                <span>${r.label}</span>
              </button>
            `).join('')}
          </div>
          <div class="rc-sd-clock"><div class="rc-sd-clocki"></div><b>3:59:00</b></div>
        </div>
        <div class="rc-sd-mid">
          <div class="rc-sd-col">
            <button type="button" class="rc-sd-act" id="sd-sack">
              <svg width="38" height="38" viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" fill="#d94e34" stroke="#3b2a1e" stroke-width="2"/><path d="M13 13l14 14M27 13L13 27" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></svg>
              <span>Sack</span>
            </button>
            <button type="button" class="rc-sd-act" id="sd-gift">
              <img src="assets/ui/ButtonIngredientGift.png" width="42" height="42" alt="">
              <span>Send Gift</span>
            </button>
            <button type="button" class="rc-sd-arr" id="sd-prev"><img src="assets/ui/Arrow.png" width="18" alt="<"></button>
          </div>
          <div class="rc-sd-center">
            <div class="rc-sd-name">Pegawai</div>
            <div class="rc-sd-av"><canvas width="120" height="126"></canvas></div>
          </div>
          <div class="rc-sd-col">
            <button type="button" class="rc-sd-act" id="sd-uniform">
              <svg width="42" height="42" viewBox="0 0 44 44"><path d="M16 9a6 6 0 0112 0l-6 4z" fill="none" stroke="#666" stroke-width="2.5"/><path d="M10 15l7-4h10l7 4-4 8-3-2v15H17V21l-3 2z" fill="#5aa8e8" stroke="#3b2a1e" stroke-width="2" stroke-linejoin="round"/><path d="M19 11l3 5 3-5" fill="#fff" stroke="#3b2a1e" stroke-width="1.5"/></svg>
              <span>Uniform</span>
            </button>
            <button type="button" class="rc-sd-done" id="sd-done" title="Selesai">&#10003;</button>
            <button type="button" class="rc-sd-arr" id="sd-next"><img src="assets/ui/ArrowRight.png" width="18" alt=">"></button>
          </div>
        </div>
        <div class="rc-sd-bot">
          ${BOOSTERS.map((b, i) => `
            <button type="button" class="rc-sd-boost" data-boost="${i}" title="${b.name} (+${b.gain}% stamina)">
              ${b.svg}
              <b>${b.price}</b>
            </button>
          `).join('')}
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    wrap.querySelector('#sd-done').addEventListener('click', close);

    wrap.querySelectorAll('.rc-sd-role').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = sim();
        if (!s || currentId == null) return;
        const r = btn.dataset.role;
        const simRole = r === 'janitor' ? 'waiter' : r;
        s.setRole(currentId, simRole);
        const stObj = staffList().find(v => v.id === currentId);
        if (stObj) stObj._uiRole = r;
        window.RC_ORIG_HUD && window.RC_ORIG_HUD.refresh();
        render();
      });
    });

    wrap.querySelector('#sd-prev').addEventListener('click', () => {
      const list = staffList();
      const idx = list.findIndex(v => v.id === currentId);
      if (list.length) {
        currentId = list[(idx - 1 + list.length) % list.length].id;
        render();
      }
    });
    wrap.querySelector('#sd-next').addEventListener('click', () => {
      const list = staffList();
      const idx = list.findIndex(v => v.id === currentId);
      if (list.length) {
        currentId = list[(idx + 1) % list.length].id;
        render();
      }
    });

    wrap.querySelector('#sd-sack').addEventListener('click', () => {
      const s = sim();
      if (!s || currentId == null) return;
      if (s.fire(currentId)) {
        window.RC_ORIG_HUD && window.RC_ORIG_HUD.refresh();
        if (!staffList().length) close();
        else { currentId = staffList()[0].id; render(); }
      } else {
        window.RC_PANEL_KIT?.toast?.('Minimal 1 pegawai harus tetap bekerja');
      }
    });

    wrap.querySelector('#sd-gift').addEventListener('click', () => {
      close();
      window.RC_GIFT && window.RC_GIFT.open && window.RC_GIFT.open();
    });

    wrap.querySelector('#sd-uniform').addEventListener('click', () => {
      const id = currentId;
      close();
      if (window.RC_WARDROBE) {
        if (window.RC_WARDROBE.openFor) window.RC_WARDROBE.openFor(id);
        else if (window.RC_WARDROBE.open) window.RC_WARDROBE.open();
      }
    });

    wrap.querySelectorAll('.rc-sd-boost').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = sim();
        const b = BOOSTERS[Number(btn.dataset.boost)];
        if (!s || !b || currentId == null) return;
        if (s.feed(currentId, b.price)) {
          window.RC_PANEL_KIT?.toast?.(`Stamina +${b.gain}%!`);
          window.RC_ORIG_HUD && window.RC_ORIG_HUD.refresh();
          render();
        } else {
          window.RC_PANEL_KIT?.toast?.('Koin tidak cukup');
        }
      });
    });
  }

  function open(id) {
    build();
    const list = staffList();
    currentId = id != null ? id : (list[0] && list[0].id);
    wrap.classList.add('on');
    render();
  }
  function close() { if (wrap) wrap.classList.remove('on'); }

  window.RC_STAFF_DETAIL = { open, close, isOpen: () => !!(wrap && wrap.classList.contains('on')) };
})();
