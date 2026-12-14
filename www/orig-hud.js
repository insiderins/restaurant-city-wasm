/* orig-hud.js — HUD Restaurant City yang setia ke tampilan asli (seperti screenshot).
 *
 * Menggunakan aset PNG asli di `assets/ui/*.png` + avatar 3D dari `RC_AVATAR`,
 * menggantikan sprite komposit `RoomUi` mentah yang dulu menampilkan kotak
 * coklat placeholder dan menutupi bar staf.
 *
 * API tetap kompatibel dengan `window.RC_ORIG_HUD`:
 *   { show, hide, toggle, zoomCycle, isOn, refresh, elements, hotspots, stats, boot }
 */
(function () {
  'use strict';

  const BODY_CLASS = 'rc-orig-chrome';
  const PER_PAGE = 4;
  const TOTAL_SLOTS = 7;
  const UNLOCK_LEVELS = [1, 2, 4, 6, 8, 11, 14];

  const ACT = {
    buttonStreet: { ns: 'RC_STREET', fns: ['open', 'toggle'], fallbackNs: 'RC_GARDEN', fallbackFns: ['toggleOutdoor', 'setMode'] },
    buttonDecorate: { ns: 'RC_FURN', fns: ['toggle', 'open'] },
    buttonChangeMenu: { ns: 'RC_MENU', fns: ['toggle', 'open'] },
    buttonMarket: { ns: 'RC_SHOP', fns: ['toggle', 'open'] },
    buttonMessage: { ns: 'RC_INBOX', fns: ['toggle', 'open'] },
    buttonHireFriends: { ns: 'RC_STAFF_PANEL', fns: ['toggle', 'open'] },
    buttonPhoto: { ns: 'RC_PHOTO', fns: ['toggle', 'open'] },
    buttonAvatar: { ns: 'RC_WARDROBE', fns: ['toggle', 'open'] },
    buttonAward: { ns: 'RC_INBOX', fns: ['openAwards', 'toggle'] },
    buttonMusicPlayer: { ns: 'RC_AUDIO', fns: ['toggleMute', 'setEnabled'] },
    mc_gift: { ns: 'RC_GIFT', fns: ['toggle', 'open'] },
    mc_level: { ns: 'RC_INFO', fns: ['toggle', 'open'] },
    mc_stars: { ns: 'RC_INFO', fns: ['toggle', 'open'] },
    mc_zoom: { ns: 'RC_ORIG_HUD', fns: ['zoomCycle'] },
  };

  const css = document.createElement('style');
  css.id = 'rc-orig-hud-css';
  css.textContent = `
  @font-face{
    font-family:"RC Huggable";
    src:url("preloader/fontdinerdotcom-huggable.ttf") format("truetype");
    font-display:swap;
  }
  :root{
    --rc-hfont:"RC Huggable","Trebuchet MS",system-ui,sans-serif;
    --rc-hstroke:-1.5px -1.5px 0 #3b2a1e,1.5px -1.5px 0 #3b2a1e,-1.5px 1.5px 0 #3b2a1e,1.5px 1.5px 0 #3b2a1e,0 -2px 0 #3b2a1e,0 2px 0 #3b2a1e,-2px 0 0 #3b2a1e,2px 0 0 #3b2a1e;
  }
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-hud,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-status,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-unlocks,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-staff,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-wallet,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-pop-pill,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-dock,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-toolbar,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-side,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-sys,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-zoom,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #ctl,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #ui,
  body.${BODY_CLASS}:not(.rc-chrome-dev) #rc-menu-btn{display:none !important}
  body.${BODY_CLASS} #rc-tut .rc-tut-box{bottom:170px}
  body.${BODY_CLASS}.rc-tut-on .rc-oh-hot{pointer-events:none}

  #rc-orig-hud{position:fixed;inset:0;pointer-events:none;z-index:40;display:none;font-family:var(--rc-hfont);user-select:none;-webkit-user-select:none}
  #rc-orig-hud.on{display:block}
  #rc-orig-hud button{font-family:inherit}

  /* Atas-Kiri: Koin + RC Cash + Ikon Sistem */
  .rc-oh-tl{position:fixed;left:10px;top:8px;display:flex;align-items:center;gap:14px;pointer-events:auto}
  .rc-oh-stat{display:flex;align-items:center;gap:6px;cursor:pointer}
  .rc-oh-stat img{height:30px;width:auto;filter:drop-shadow(0 2px 0 rgba(0,0,0,.35));pointer-events:none}
  .rc-oh-val{font-size:21px;line-height:1;color:#fff;text-shadow:var(--rc-hstroke);letter-spacing:.3px}

  .rc-oh-sys{position:fixed;left:8px;top:46px;display:flex;flex-direction:column;gap:4px;pointer-events:auto}
  .rc-oh-sysbtn{
    width:24px;height:24px;padding:0;border-radius:5px;cursor:pointer;
    background:linear-gradient(#f5f5f5,#d6d6d6);border:2px solid #575757;
    box-shadow:0 2px 0 rgba(0,0,0,.25);display:grid;place-items:center;color:#333;
  }
  .rc-oh-sysbtn:hover{filter:brightness(1.08)}
  .rc-oh-sysbtn.off{opacity:.55;filter:grayscale(.7)}
  .rc-oh-sysbtn svg{width:14px;height:14px}

  /* Atas-Tengah: Topi Koki + Bar XP + Level */
  .rc-oh-tc{position:fixed;left:50%;top:8px;transform:translateX(-50%);display:flex;align-items:center;pointer-events:auto;cursor:pointer}
  .rc-oh-chef{width:38px;height:38px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffcf5c,#e98412);border:2.5px solid #fff3d2;box-shadow:0 0 0 2px #3b2a1e;display:grid;place-items:center;z-index:2;margin-right:-14px}
  .rc-oh-chef img{width:26px;height:26px;object-fit:contain}
  .rc-oh-xpwrap{position:relative;width:190px;height:22px;background:#2b2118;border:2.5px solid #f7ebd2;border-radius:4px 8px 8px 4px;box-shadow:0 0 0 2px #3b2a1e,0 2px 0 rgba(0,0,0,.3);overflow:hidden}
  .rc-oh-xpfill{height:100%;width:35%;background:linear-gradient(180deg,#fff7d6 0%,#f7c948 55%,#e09b1a 100%);transition:width .35s ease}
  .rc-oh-xptxt{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:15px;color:#fff;text-shadow:var(--rc-hstroke)}
  .rc-oh-lvnum{margin-left:8px;font-size:24px;color:#ffcf5c;text-shadow:var(--rc-hstroke);line-height:1}

  /* Atas-Kanan: Popularitas */
  .rc-oh-tr{position:fixed;right:14px;top:8px;display:flex;align-items:center;gap:6px;pointer-events:auto;cursor:pointer}
  .rc-oh-tr img{height:30px;width:auto;filter:drop-shadow(0 2px 0 rgba(0,0,0,.35))}

  /* Kanan: Slider Zoom */
  .rc-oh-zoom{position:fixed;right:12px;top:52%;transform:translateY(-50%);width:28px;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:auto;
    background:linear-gradient(#e7e7e7,#c5c5c5);border:2px solid #6b6b6b;border-radius:8px;padding:4px 2px;box-shadow:0 3px 8px rgba(0,0,0,.25)}
  .rc-oh-zbtn{width:22px;height:22px;border:0;background:none;cursor:pointer;padding:0;display:grid;place-items:center;font-size:18px;font-weight:900;color:#444;line-height:1}
  .rc-oh-zbtn:hover{color:#111;transform:scale(1.1)}
  .rc-oh-ztrack{position:relative;width:8px;height:68px;background:#7e8287;border-radius:4px;box-shadow:inset 0 1px 3px rgba(0,0,0,.4);cursor:pointer}
  .rc-oh-zknob{position:absolute;left:-7px;width:22px;height:14px;border-radius:4px;background:linear-gradient(#7dc4f7,#2f80c9);border:2px solid #1d4e7d;box-shadow:0 1px 3px rgba(0,0,0,.35);transform:translateY(-50%);top:50%}

  /* Kiri-bawah: Hadiah & Trofi */
  .rc-oh-side{position:fixed;left:12px;bottom:146px;display:flex;flex-direction:column;gap:8px;pointer-events:auto}
  .rc-oh-sidebtn{width:46px;height:46px;border:0;background:none;padding:0;cursor:pointer;transition:transform .12s;filter:drop-shadow(0 3px 3px rgba(0,0,0,.3))}
  .rc-oh-sidebtn:hover{transform:scale(1.08)}
  .rc-oh-sidebtn img{width:100%;height:100%;object-fit:contain}

  /* Dock Bawah: Panel Krem + Tombol Aksi di Tepi Atas + Kartu Staf */
  .rc-oh-dock{
    position:fixed;left:50%;bottom:8px;transform:translateX(-50%);
    width:min(760px,calc(100vw - 24px));height:132px;
    background:linear-gradient(180deg,#ffffff 0%,#ece9ec 100%);
    border:3px solid #a6abae;border-radius:18px;
    box-shadow:inset 0 2px 0 #fff,0 6px 18px rgba(0,0,0,.28);
    pointer-events:auto;display:flex;align-items:center;padding:8px 10px;box-sizing:border-box;
  }

  /* Tombol Aksi di atas tepi dock */
  .rc-oh-actions{
    position:absolute;left:10px;right:10px;top:-34px;height:46px;
    display:flex;align-items:flex-end;justify-content:space-between;pointer-events:none;
  }
  .rc-oh-actgrp{display:flex;align-items:flex-end;gap:10px;pointer-events:auto}
  .rc-oh-actbtn{
    position:relative;width:46px;height:46px;border:0;background:none;padding:0;cursor:pointer;
    transition:transform .12s ease;filter:drop-shadow(0 2px 2px rgba(0,0,0,.3));
  }
  .rc-oh-actbtn:hover{transform:translateY(-3px) scale(1.08)}
  .rc-oh-actbtn img{width:100%;height:100%;object-fit:contain;display:block}
  .rc-oh-badge{
    position:absolute;right:-3px;bottom:2px;min-width:17px;height:17px;padding:0 4px;
    border-radius:99px;background:#fff;border:2px solid #3b2a1e;color:#3b2a1e;
    font-size:12px;line-height:14px;text-align:center;font-weight:700;box-sizing:border-box;
  }
  .rc-oh-sale{
    position:absolute;left:50%;bottom:-4px;transform:translateX(-50%);
    background:#e82b2b;color:#fff;font-size:12px;padding:1px 6px;border-radius:6px;
    border:1.5px solid #fff;text-shadow:0 1px 0 #700;white-space:nowrap;
  }
  .rc-oh-mutemask{position:absolute;inset:4px;border-radius:50%;background:rgba(0,0,0,.45);display:none;pointer-events:none}

  /* Navigasi Kiri/Kanan Dock */
  .rc-oh-nav{
    flex:none;width:30px;height:78px;border-radius:8px;cursor:pointer;
    background:linear-gradient(#f5c73d,#e39b14);border:2px solid #9c6a09;
    box-shadow:inset 0 1px 0 #fff7c2,0 2px 0 rgba(0,0,0,.2);
    display:grid;place-items:center;padding:0;
  }
  .rc-oh-nav:disabled{background:linear-gradient(#e0e0e0,#c5c5c5);border-color:#9e9e9e;opacity:.65;cursor:default}
  .rc-oh-nav img{width:16px;height:20px;object-fit:contain}

  /* Trek Kartu Staf & Slot Terkunci */
  .rc-oh-track{
    flex:1;min-width:0;height:100%;margin:0 8px;
    display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;align-items:stretch;
  }
  @media (max-width:720px){
    .rc-oh-track{grid-template-columns:repeat(5,minmax(0,1fr))}
  }

  .rc-oh-card{
    position:relative;border-radius:8px;overflow:hidden;cursor:pointer;
    background:linear-gradient(180deg,#f9f9fa 0%,#e3e5e8 100%);
    border:2px solid #a9adb2;box-shadow:inset 0 0 0 1.5px #fff;
    display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:3px 2px 2px;
    transition:transform .1s,border-color .1s;
  }
  .rc-oh-card:hover{transform:translateY(-2px);border-color:#f0a518}
  .rc-oh-card.role-rest{background:linear-gradient(180deg,#fef5d6 0%,#f5da7d 100%);border-color:#d4a328}

  .rc-oh-photo{
    width:46px;height:36px;background:#fff;border:2px solid #909498;border-radius:3px;
    box-shadow:0 1px 2px rgba(0,0,0,.2);overflow:hidden;display:grid;place-items:center;flex:none;
  }
  .rc-oh-photo canvas{width:44px;height:36px;display:block}

  .rc-oh-clockrow{
    display:flex;align-items:center;gap:2px;margin-top:-10px;z-index:2;
    background:rgba(255,255,255,.88);border-radius:99px;padding:1px 4px 1px 1px;
    border:1px solid #999;
  }
  .rc-oh-clockico{width:14px;height:14px;border-radius:50%;background:conic-gradient(#5cd147 0deg 270deg,#ddd 270deg 360deg);border:1.5px solid #2e6b22;position:relative;flex:none}
  .rc-oh-clocktxt{font-size:11px;line-height:1;color:#fff;text-shadow:var(--rc-hstroke)}

  .rc-oh-rolebg{position:absolute;left:50%;bottom:4px;transform:translateX(-50%);width:54px;height:44px;opacity:.48;pointer-events:none;display:grid;place-items:center}
  .rc-oh-rolebg img,.rc-oh-rolebg svg{max-width:100%;max-height:100%}

  .rc-oh-body{position:relative;width:54px;height:52px;z-index:1;display:grid;place-items:center;margin-top:-4px}
  .rc-oh-body canvas{width:52px;height:52px;display:block}
  .rc-oh-cname{position:absolute;bottom:1px;left:2px;right:2px;text-align:center;font-size:10px;color:#fff;text-shadow:var(--rc-hstroke);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;z-index:2}

  .rc-oh-lock{
    border-radius:8px;background:linear-gradient(180deg,#f5f2f4 0%,#e2dde0 100%);
    border:2px solid #9b9799;box-shadow:inset 0 0 0 1.5px #fff;
    display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px;text-align:center;
  }
  .rc-oh-lock img{width:34px;height:40px;object-fit:contain;margin-bottom:2px}
  .rc-oh-lock span{font-size:11px;line-height:1.05;color:#fff;text-shadow:var(--rc-hstroke)}
  `;

  let root = null, built = false;
  let elCoins, elCash, elLevel, elXpFill, elXpTxt, elPop, elTrack, elPrev, elNext, elMailBadge, elMuteMask, elZoomKnob;
  let staffPage = 0, lastStaffSig = '';
  const hotspots = [];

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function state() { const s = sim(); return s && s.state; }

  function fire(name) {
    const act = ACT[name];
    if (!act) return false;
    let mod = window[act.ns];
    let fns = act.fns;
    if (!mod && act.fallbackNs) {
      mod = window[act.fallbackNs];
      fns = act.fallbackFns;
    }
    if (!mod) return false;
    for (const fn of fns) {
      if (typeof mod[fn] === 'function') {
        mod[fn]();
        if (name === 'buttonMusicPlayer') setTimeout(syncMute, 20);
        return true;
      }
    }
    return false;
  }

  function regHot(name, el, label) {
    el.classList.add('rc-oh-hot');
    el.dataset.act = name;
    el.title = label;
    el.setAttribute('aria-label', label);
    el.addEventListener('click', (e) => {
      if (document.body.classList.contains('rc-tut-on')) return;
      e.stopPropagation();
      fire(name);
    });
    hotspots.push({ name, el, rect: [0, 0, 44, 44], src: name });
  }

  function syncMute() {
    if (!elMuteMask) return;
    const a = window.RC_AUDIO;
    elMuteMask.style.display = (a && a.enabled === false) ? 'block' : 'none';
  }

  const ZOOMS = [1, 1.35, 0.8];
  let zoomIx = 0;
  function zoomCycle() {
    const view = window.RCView && window.RCView.view;
    if (!view) return;
    zoomIx = (zoomIx + 1) % ZOOMS.length;
    view.s = ZOOMS[zoomIx];
    if (window.RCView.mark) window.RCView.mark();
    syncZoomKnob();
  }

  function setZoomFactor(norm) {
    const view = window.RCView && window.RCView.view;
    if (!view) return;
    const minS = 0.55, maxS = 2.4;
    view.s = minS + Math.max(0, Math.min(1, norm)) * (maxS - minS);
    if (window.RCView.mark) window.RCView.mark();
    syncZoomKnob();
  }

  function syncZoomKnob() {
    if (!elZoomKnob || !window.RCView || !window.RCView.view) return;
    const s = window.RCView.view.s || 1;
    const norm = Math.max(0, Math.min(1, (s - 0.55) / (2.4 - 0.55)));
    elZoomKnob.style.top = ((1 - norm) * 86 + 7).toFixed(1) + '%';
  }

  function clockStr(energy) {
    const secs = Math.max(0, Math.round((energy == null ? 100 : energy) * 144));
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function roleIconHtml(role) {
    if (role === 'cook') return '<svg viewBox="0 0 40 36"><path d="M11 24h18v5H11z" fill="#fff" stroke="#5d6369" stroke-width="2"/><path d="M10 24c-4-1-5-7-1-11 2-2 6-1 7-4 1-3 7-3 8 0 1 3 5 2 7 4 4 4 3 10-1 11z" fill="#fff" stroke="#5d6369" stroke-width="2"/></svg>';
    if (role === 'rest') return '<svg viewBox="0 0 40 32"><rect x="4" y="16" width="32" height="10" rx="3" fill="#d9a236" stroke="#6b4a10" stroke-width="2"/><rect x="6" y="10" width="10" height="7" rx="2" fill="#fff" stroke="#6b4a10" stroke-width="1.5"/></svg>';
    if (role === 'janitor') return '<svg viewBox="0 0 40 36"><path d="M10 12h20l-3 18H13z" fill="#e6b83c" stroke="#6b4a10" stroke-width="2"/><path d="M12 12c0-6 16-6 16 0" fill="none" stroke="#666" stroke-width="2"/></svg>';
    return '<svg viewBox="0 0 40 32"><path d="M6 22a14 14 0 0128 0z" fill="#c7ccd1" stroke="#5d6369" stroke-width="2"/><circle cx="20" cy="7" r="3" fill="#c7ccd1" stroke="#5d6369" stroke-width="1.5"/><rect x="4" y="22" width="32" height="4" rx="2" fill="#9ea5ac" stroke="#5d6369" stroke-width="1.5"/></svg>';
  }

  function renderStaffCards(st) {
    if (!elTrack) return;
    const staff = (st && st.staff) || [];
    const lv = (st && st.level) || 1;
    const avReady = !!(window.RC_AVATAR && window.RC_AVATAR.composer);
    const sig = [avReady ? 1 : 0, staffPage, lv].concat(staff.map(a => `${a.id}:${a.role}:${a.name}:${JSON.stringify(a.look || {})}`)).join('|');

    if (sig !== lastStaffSig) {
      lastStaffSig = sig;
      elTrack.textContent = '';

      const visStaff = staff.slice(staffPage * PER_PAGE, staffPage * PER_PAGE + TOTAL_SLOTS);
      for (const a of visStaff) {
        const card = document.createElement('div');
        card.className = 'rc-oh-card' + (a.role === 'rest' ? ' role-rest' : '');
        card.dataset.staffId = String(a.id);
        card.title = `${a.name} (${a.role || 'waiter'}) — klik untuk kelola`;
        card.innerHTML =
          `<div class="rc-oh-photo"><canvas width="44" height="36"></canvas></div>` +
          `<div class="rc-oh-clockrow"><i class="rc-oh-clockico"></i><span class="rc-oh-clocktxt">${clockStr(a.energy)}</span></div>` +
          `<div class="rc-oh-rolebg">${roleIconHtml(a.role)}</div>` +
          `<div class="rc-oh-body"><canvas width="52" height="52"></canvas></div>` +
          `<div class="rc-oh-cname"></div>`;
        card.querySelector('.rc-oh-cname').textContent = a.name || 'Staf';

        if (avReady) {
          try {
            const seed = (a.role === 'cook' && Number.isFinite(window.RC_COOK_SEED)) ? window.RC_COOK_SEED : (a.id == null ? 1 : a.id);
            const spr = window.RC_AVATAR.sprite(a.role || 'waiter', seed);
            if (spr) {
              const cvs = card.querySelectorAll('canvas');
              const g0 = cvs[0].getContext('2d');
              g0.drawImage(spr, 0, 0, spr.width, spr.height * 0.52, 0, 0, 44, 36);
              const g1 = cvs[1].getContext('2d');
              g1.drawImage(spr, 0, 0, spr.width, spr.height, 0, 0, 52, 52);
            }
          } catch (e) { /* abaikan */ }
        }

        card.addEventListener('click', (e) => {
          e.stopPropagation();
          if (window.RC_STAFF_DETAIL && window.RC_STAFF_DETAIL.open) {
            window.RC_STAFF_DETAIL.open(a.id);
          } else if (window.RC_STAFF_PANEL && window.RC_STAFF_PANEL.open) {
            window.RC_STAFF_PANEL.open();
          }
        });
        elTrack.appendChild(card);
      }

      // Isi sisa slot sampai 7 dengan slot terkunci "Unlocks at level N"
      const remaining = Math.max(0, TOTAL_SLOTS - visStaff.length);
      for (let i = 0; i < remaining; i++) {
        const idx = visStaff.length + i;
        const reqLv = UNLOCK_LEVELS[idx] || (lv + i + 1);
        const lock = document.createElement('div');
        lock.className = 'rc-oh-lock';
        lock.innerHTML = `<svg width="34" height="40" viewBox="0 0 44 52"><path d="M11 23V15a11 11 0 0122 0v8" fill="none" stroke="#7a7a7a" stroke-width="5.5" stroke-linecap="round"/><rect x="5" y="22" width="34" height="25" rx="5" fill="#e5b83b" stroke="#7a5a0a" stroke-width="2.5"/><rect x="9" y="26" width="26" height="7" rx="3" fill="#fae078" opacity=".75"/></svg><span>Unlocks<br>at level ${reqLv}</span>`;
        elTrack.appendChild(lock);
      }
    } else {
      // Update timer energi tanpa rebuild DOM
      for (const a of staff) {
        const txt = elTrack.querySelector(`.rc-oh-card[data-staff-id="${a.id}"] .rc-oh-clocktxt`);
        if (txt) {
          const cs = clockStr(a.energy);
          if (txt.textContent !== cs) txt.textContent = cs;
        }
      }
    }

    if (elPrev) elPrev.disabled = staffPage <= 0;
    if (elNext) elNext.disabled = (staffPage + 1) * PER_PAGE >= staff.length;
  }

  function paint() {
    const st = state();
    if (!st) return;
    if (elCoins) elCoins.textContent = String(Math.max(0, Math.round(st.coins || 0)));
    if (elCash) elCash.textContent = String(Math.max(0, Math.round(st.cash || 0)));
    const lv = st.level == null ? 1 : st.level;
    if (elLevel) elLevel.textContent = String(lv);
    const gp = Math.max(0, Math.round(st.gp != null ? st.gp : (st.points || 0)));
    const lvRows = (window.RRC && window.RRC.LV) || [];
    const need = (lvRows[lv - 1] && Number(lvRows[lv - 1][2])) || (lv * 50);
    if (elXpTxt) elXpTxt.textContent = String(gp);
    if (elXpFill) elXpFill.style.width = Math.min(100, Math.max(4, (gp / Math.max(1, need)) * 100)).toFixed(1) + '%';
    const pop = Number(st.popularity != null ? st.popularity : (st.pop || 0));
    if (elPop) elPop.textContent = `${pop.toFixed(1)} / 50`;
    syncZoomKnob();
    syncMute();
    renderStaffCards(st);
  }

  function build() {
    if (built) return;
    built = true;
    document.head.appendChild(css);

    root = document.createElement('div');
    root.id = 'rc-orig-hud';
    root.innerHTML = `
      <div class="rc-oh-tl">
        <div class="rc-oh-stat" data-hot="mc_coins"><svg width="34" height="28" viewBox="0 0 36 30"><rect x="2" y="6" width="28" height="17" rx="3" fill="#82c952" stroke="#2d5a14" stroke-width="2"/><circle cx="16" cy="14.5" r="4.5" fill="#d9f5bd" stroke="#2d5a14" stroke-width="1.5"/><circle cx="28" cy="20" r="6.5" fill="#ffd23f" stroke="#7a5400" stroke-width="2"/></svg><span class="rc-oh-val" id="oh-coins">1000</span></div>
        <div class="rc-oh-stat" data-hot="mc_cash"><svg width="30" height="30" viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="#3da8e8" stroke="#c8ecff" stroke-width="2.5"/><path d="M9 16c3-4 9-4 12 0-3 4-9 4-12 0zm11 0l4-3v6z" fill="#fff"/></svg><span class="rc-oh-val" id="oh-cash">0</span></div>
      </div>

      <div class="rc-oh-sys">
        <button type="button" class="rc-oh-sysbtn" data-sys="sound" title="Suara"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 9a4 4 0 010 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
        <button type="button" class="rc-oh-sysbtn" data-sys="music" title="Musik"><svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="7" cy="18" r="3" fill="currentColor"/><circle cx="17" cy="16" r="3" fill="currentColor"/></svg></button>
        <button type="button" class="rc-oh-sysbtn" data-sys="quality" title="Kualitas"><svg viewBox="0 0 24 24"><path d="M12 3l8 9-8 9-8-9 8-9z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg></button>
        <button type="button" class="rc-oh-sysbtn" data-sys="full" title="Layar penuh"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
      </div>

      <div class="rc-oh-tc" id="oh-level-btn">
        <div class="rc-oh-chef"><svg width="26" height="26" viewBox="0 0 32 32"><path d="M9 21h14v4H9z" fill="#fff" stroke="#3b2a1e" stroke-width="2"/><path d="M8 21c-3-1-4-6-1-9 2-2 5-1 6-3 1-3 5-3 6 0 1 2 4 1 6 3 3 3 2 8-1 9z" fill="#fff" stroke="#3b2a1e" stroke-width="2" stroke-linejoin="round"/></svg></div>
        <div class="rc-oh-xpwrap">
          <div class="rc-oh-xpfill" id="oh-xp-fill"></div>
          <div class="rc-oh-xptxt" id="oh-xp-txt">0</div>
        </div>
        <div class="rc-oh-lvnum" id="oh-lv-num">1</div>
      </div>

      <div class="rc-oh-tr" id="oh-pop-btn">
        <img src="assets/ui/PopularityIcon.png" alt="Popularitas">
        <span class="rc-oh-val" id="oh-pop">20.0 / 50</span>
      </div>

      <div class="rc-oh-zoom" id="oh-zoom">
        <button type="button" class="rc-oh-zbtn" id="oh-zin" title="Perbesar">+</button>
        <div class="rc-oh-ztrack" id="oh-ztrack"><div class="rc-oh-zknob" id="oh-zknob"></div></div>
        <button type="button" class="rc-oh-zbtn" id="oh-zout" title="Perkecil">&minus;</button>
      </div>

      <div class="rc-oh-side">
        <button type="button" class="rc-oh-sidebtn" id="oh-gift"><img src="assets/ui/ButtonIngredientGift.png" alt="Hadiah"></button>
        <button type="button" class="rc-oh-sidebtn" id="oh-award"><svg viewBox="0 0 44 44"><path d="M13 8h18v10c0 6-4 10-9 10s-9-4-9-10z" fill="#ffd23f" stroke="#3b2a1e" stroke-width="2.2"/><path d="M13 11H8c0 5 2 8 5 8M31 11h5c0 5-2 8-5 8" fill="none" stroke="#ffd23f" stroke-width="3"/><path d="M19 28h6v6h-6z" fill="#e0a818" stroke="#3b2a1e" stroke-width="2"/><rect x="14" y="34" width="16" height="5" rx="2" fill="#8b5a2b" stroke="#3b2a1e" stroke-width="2"/></svg></button>
      </div>

      <div class="rc-oh-dock">
        <div class="rc-oh-actions">
          <div class="rc-oh-actgrp">
            <button type="button" class="rc-oh-actbtn" id="oh-street" title="Street"><svg viewBox="0 0 48 48"><circle cx="15" cy="18" r="6" fill="#f6d0a6" stroke="#3b2a1e" stroke-width="2"/><path d="M8 38c0-6 14-6 14 0z" fill="#e86f52" stroke="#3b2a1e" stroke-width="2"/><circle cx="33" cy="18" r="6" fill="#f6d0a6" stroke="#3b2a1e" stroke-width="2"/><path d="M26 38c0-6 14-6 14 0z" fill="#5aa8e8" stroke="#3b2a1e" stroke-width="2"/><circle cx="24" cy="14" r="7" fill="#f6d0a6" stroke="#3b2a1e" stroke-width="2"/><path d="M15 40c0-8 18-8 18 0z" fill="#f4c742" stroke="#3b2a1e" stroke-width="2"/></svg></button>
            <button type="button" class="rc-oh-actbtn" id="oh-decor" title="Dekorasi"><svg viewBox="0 0 44 44"><path d="M12 32L28 16" stroke="#8b5a2b" stroke-width="6" stroke-linecap="round"/><path d="M22 10l12 12-5 4-12-12z" fill="#9ea5ac" stroke="#3b2a1e" stroke-width="2" stroke-linejoin="round"/></svg></button>
            <button type="button" class="rc-oh-actbtn" id="oh-menu" title="Menu Restoran"><svg viewBox="0 0 44 46"><rect x="7" y="4" width="30" height="38" rx="4" fill="#f59a23" stroke="#3b2a1e" stroke-width="2.2" transform="rotate(-6 22 23)"/><rect x="11" y="8" width="22" height="30" rx="2" fill="#ffd88a" transform="rotate(-6 22 23)"/><path d="M18 15v15M15 15v5c0 2 6 2 6 0v-5M27 15v15M25 15c3 0 4 4 2 7h-2" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg></button>
            <button type="button" class="rc-oh-actbtn" id="oh-market" title="Toko Bahan"><svg viewBox="0 0 46 44"><circle cx="15" cy="20" r="8" fill="#e84a3c" stroke="#3b2a1e" stroke-width="2"/><circle cx="26" cy="17" r="8" fill="#f5c73d" stroke="#3b2a1e" stroke-width="2"/><circle cx="32" cy="24" r="7" fill="#72c949" stroke="#3b2a1e" stroke-width="2"/><path d="M8 26h30l-4 12H12z" fill="#c88b4b" stroke="#3b2a1e" stroke-width="2"/></svg><span class="rc-oh-sale">Sale!</span></button>
          </div>
          <div class="rc-oh-actgrp">
            <button type="button" class="rc-oh-actbtn" id="oh-avatar" title="Penampilan" style="display:none"></button>
            <button type="button" class="rc-oh-actbtn" id="oh-music" style="display:none"><span class="rc-oh-mutemask" id="oh-mutemask"></span></button>
            <button type="button" class="rc-oh-actbtn" id="oh-mail" title="Surat"><svg viewBox="0 0 46 38"><rect x="4" y="6" width="38" height="26" rx="4" fill="#fff7e0" stroke="#3b2a1e" stroke-width="2.2"/><path d="M5 8l18 14L41 8" fill="none" stroke="#3b2a1e" stroke-width="2.2" stroke-linejoin="round"/></svg><span class="rc-oh-badge" id="oh-mail-n">6</span></button>
            <button type="button" class="rc-oh-actbtn" id="oh-hire"><img src="assets/ui/ButtonFolder.png" alt="Pegawai"></button>
            <button type="button" class="rc-oh-actbtn" id="oh-photo"><img src="assets/ui/ButtonRoomPhoto.png" alt="Kamera"></button>
          </div>
        </div>
        <button type="button" class="rc-oh-nav" id="oh-prev" title="Sebelumnya"><img src="assets/ui/Arrow.png" alt="<"></button>
        <div class="rc-oh-track" id="oh-track"></div>
        <button type="button" class="rc-oh-nav" id="oh-next" title="Berikutnya"><img src="assets/ui/ArrowRight.png" alt=">"></button>
      </div>
    `;
    document.body.appendChild(root);

    elCoins = root.querySelector('#oh-coins');
    elCash = root.querySelector('#oh-cash');
    elLevel = root.querySelector('#oh-lv-num');
    elXpFill = root.querySelector('#oh-xp-fill');
    elXpTxt = root.querySelector('#oh-xp-txt');
    elPop = root.querySelector('#oh-pop');
    elTrack = root.querySelector('#oh-track');
    elPrev = root.querySelector('#oh-prev');
    elNext = root.querySelector('#oh-next');
    elMailBadge = root.querySelector('#oh-mail-n');
    elMuteMask = root.querySelector('#oh-mutemask');
    elZoomKnob = root.querySelector('#oh-zknob');

    regHot('buttonStreet', root.querySelector('#oh-street'), 'Street');
    regHot('buttonDecorate', root.querySelector('#oh-decor'), 'Dekorasi');
    regHot('buttonChangeMenu', root.querySelector('#oh-menu'), 'Menu Restoran');
    regHot('buttonMarket', root.querySelector('#oh-market'), 'Toko');
    regHot('buttonAvatar', root.querySelector('#oh-avatar'), 'Penampilan');
    regHot('buttonMusicPlayer', root.querySelector('#oh-music'), 'Musik');
    regHot('buttonMessage', root.querySelector('#oh-mail'), 'Surat');
    regHot('buttonHireFriends', root.querySelector('#oh-hire'), 'Pegawai');
    regHot('buttonPhoto', root.querySelector('#oh-photo'), 'Kamera');
    regHot('mc_gift', root.querySelector('#oh-gift'), 'Hadiah');
    regHot('buttonAward', root.querySelector('#oh-award'), 'Pencapaian');
    regHot('mc_level', root.querySelector('#oh-level-btn'), 'Level');
    regHot('mc_stars', root.querySelector('#oh-pop-btn'), 'Rating');
    regHot('mc_zoom', root.querySelector('#oh-zoom'), 'Zoom');

    elPrev.addEventListener('click', (e) => { e.stopPropagation(); if (staffPage > 0) { staffPage--; lastStaffSig = ''; paint(); } });
    elNext.addEventListener('click', (e) => { e.stopPropagation(); staffPage++; lastStaffSig = ''; paint(); });

    root.querySelector('#oh-zin').addEventListener('click', (e) => {
      e.stopPropagation();
      const v = window.RCView && window.RCView.view;
      if (v) { v.s = Math.min(2.4, v.s * 1.18); window.RCView.mark && window.RCView.mark(); syncZoomKnob(); }
    });
    root.querySelector('#oh-zout').addEventListener('click', (e) => {
      e.stopPropagation();
      const v = window.RCView && window.RCView.view;
      if (v) { v.s = Math.max(0.55, v.s / 1.18); window.RCView.mark && window.RCView.mark(); syncZoomKnob(); }
    });
    root.querySelector('#oh-ztrack').addEventListener('click', (e) => {
      e.stopPropagation();
      const r = e.currentTarget.getBoundingClientRect();
      const norm = 1 - (e.clientY - r.top) / Math.max(1, r.height);
      setZoomFactor(norm);
    });

    root.querySelectorAll('.rc-oh-sysbtn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.dataset.sys;
        if (act === 'sound' || act === 'music') {
          if (window.RC_AUDIO && window.RC_AUDIO.toggleMute) window.RC_AUDIO.toggleMute();
          btn.classList.toggle('off', window.RC_AUDIO && !window.RC_AUDIO.enabled);
          syncMute();
        } else if (act === 'full') {
          if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
          else document.exitFullscreen?.().catch(() => {});
        } else if (act === 'quality') {
          btn.classList.toggle('off');
        }
      });
    });

    root.querySelector('[data-hot="mc_coins"]').addEventListener('click', () => fire('mc_level'));
    root.querySelector('[data-hot="mc_cash"]').addEventListener('click', () => fire('buttonMarket'));
  }

  function wantsCss() {
    const q = new URLSearchParams(location.search).get('hud');
    if (q === 'css') return true;
    try { return localStorage.getItem('rc.hud') === 'css'; } catch (e) { return false; }
  }
  function devChrome() {
    const q = new URLSearchParams(location.search).get('chrome');
    if (q === 'dev') return true;
    if (q === 'hud') return false;
    try { return localStorage.getItem('rc.chrome') === 'dev'; } catch (e) { return false; }
  }

  let loop = null;
  function show() {
    if (!built) build();
    root.classList.add('on');
    document.body.classList.add(BODY_CLASS);
    document.body.classList.toggle('rc-chrome-dev', devChrome());
    if (!loop) loop = setInterval(paint, 400);
    paint();
  }
  function hide() {
    if (root) root.classList.remove('on');
    document.body.classList.remove(BODY_CLASS, 'rc-chrome-dev');
    if (loop) { clearInterval(loop); loop = null; }
  }
  const toggle = () => (root && root.classList.contains('on') ? hide() : show());

  async function boot() {
    if (wantsCss()) return { disabled: true };
    if (root && root.classList.contains('on')) return { already: true };
    build();
    show();
    return { composite: { w: 760, h: 600 }, hotspots: hotspots.length };
  }

  window.RC_ORIG_HUD = {
    show, hide, toggle, zoomCycle,
    isOn: () => !!(root && root.classList.contains('on')),
    refresh: () => { lastStaffSig = ''; paint(); },
    elements: () => hotspots.map((h) => h.name),
    hotspots: () => hotspots.map((h) => {
      const r = h.el.getBoundingClientRect();
      return { name: h.name, rect: [r.left, r.top, r.width, r.height], src: h.src };
    }),
    stats: () => ({
      mode: 'orig-ui-v2',
      composite: { w: 760, h: 600, x0: 0, y0: 0, solid: 1 },
      hotspots: hotspots.length,
      texts: ['tf_level', 'tf_point', 'tf_demand'],
      scale: 1, ox: 0, oy: 0,
    }),
    boot,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => boot().catch(() => {}));
  } else {
    boot().catch(() => {});
  }
})();
