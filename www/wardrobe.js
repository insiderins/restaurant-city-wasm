/* wardrobe.js — layar "Employee Outfit" ala Restaurant City asli (1000438826.jpg).
 * Menggunakan RC_AVATAR (hairs, hats, outfits, skins) dan sim.state.staff[].look.
 * API: window.RC_WARDROBE = { open, openFor, close, toggle, isOpen }
 */
(() => {
  'use strict';

  let root = null, openState = false, staffId = null, cat = 'shirt', subTab = 'shop', page = 0, rot = 0;

  const sim = () => window.RC_SIM && window.RC_SIM.sim;
  const av = () => window.RC_AVATAR;

  const css = document.createElement('style');
  css.id = 'rc-wardrobe-style';
  css.textContent = `
  #rc-wardrobe{
    position:fixed;inset:0;z-index:60;display:none;flex-direction:column;justify-content:space-between;
    background:linear-gradient(180deg,#b4b4b4 0%,#c7c7c7 52%,#f4f4f4 86%);
    font-family:var(--rc-hfont,"Trebuchet MS",sans-serif);user-select:none;
  }
  #rc-wardrobe.on{display:flex}
  .rc-wd-top{display:flex;align-items:flex-start;justify-content:space-between;padding:16px 24px 0}
  .rc-wd-title{flex:1;text-align:center;font-size:28px;color:#fff;text-shadow:var(--rc-hstroke);margin-top:4px}
  .rc-wd-portbox{display:flex;flex-direction:column;align-items:center;gap:4px}
  .rc-wd-port{width:64px;height:60px;background:#fff;border:3px solid #8c9094;border-radius:4px;box-shadow:0 3px 8px rgba(0,0,0,.25);display:grid;place-items:center}
  .rc-wd-port canvas{width:56px;height:52px}
  .rc-wd-pname{font-size:13px;color:#555;font-weight:700}

  .rc-wd-stage{flex:1;display:flex;align-items:center;justify-content:center;gap:18px;position:relative}
  .rc-wd-rot{width:54px;height:40px;border:0;background:none;cursor:pointer;font-size:34px;color:#fff;text-shadow:var(--rc-hstroke);transition:transform .12s}
  .rc-wd-rot:hover{transform:scale(1.15)}
  .rc-wd-preview{width:176px;height:190px;display:grid;place-items:center;position:relative}
  .rc-wd-preview canvas{width:168px;height:184px;transition:transform .2s}
  .rc-wd-cam{position:absolute;right:calc(50% - 145px);top:42%;width:42px;height:42px;border:0;background:none;cursor:pointer;filter:drop-shadow(0 2px 3px rgba(0,0,0,.3))}
  .rc-wd-cam img{width:100%;height:100%;object-fit:contain}

  .rc-wd-bottom{position:relative;width:min(760px,calc(100vw - 24px));margin:0 auto 12px}
  .rc-wd-bar-top{display:flex;align-items:flex-end;justify-content:space-between;padding:0 12px;margin-bottom:-6px;position:relative;z-index:2}
  .rc-wd-subs{display:flex;gap:6px;align-items:flex-end}
  .rc-wd-sub{
    height:34px;padding:0 10px;border-radius:8px 8px 0 0;border:2.5px solid #7c8084;border-bottom:0;
    background:linear-gradient(#f5f5f5,#dcdcdc);cursor:pointer;font-size:13px;color:#fff;text-shadow:var(--rc-hstroke);
  }
  .rc-wd-sub.on{background:linear-gradient(#fff,#ffe58f);border-color:#d99a16}
  .rc-wd-cats{display:flex;gap:8px;align-items:center}
  .rc-wd-cat{
    width:46px;height:44px;border-radius:50%;border:3px solid #8c9094;background:linear-gradient(#fff,#e4e6e8);
    cursor:pointer;display:grid;place-items:center;font-size:12px;font-weight:700;color:#3b2a1e;
    box-shadow:0 2px 6px rgba(0,0,0,.2);
  }
  .rc-wd-cat.on{border-color:#f0a518;background:linear-gradient(#fff7d1,#ffd659);box-shadow:0 0 0 3px #fff,0 0 12px rgba(240,165,24,.7)}
  .rc-wd-rbtns{display:flex;gap:8px;align-items:center}
  .rc-wd-uniform{height:44px;padding:0 12px;border-radius:8px;border:3px solid #7d1919;background:linear-gradient(#e83e3e,#b81f1f);color:#fff;font-size:14px;cursor:pointer;text-shadow:0 1.5px 0 #500;box-shadow:0 3px 0 rgba(0,0,0,.25)}
  .rc-wd-done{height:44px;padding:0 20px;border-radius:8px;border:3px solid #2e6b14;background:linear-gradient(#7fe043,#4ea822);color:#fff;font-size:20px;cursor:pointer;text-shadow:0 2px 0 #24520e;box-shadow:0 3px 0 rgba(0,0,0,.25)}

  .rc-wd-dock{
    background:linear-gradient(180deg,#ffffff 0%,#ece9ec 100%);
    border:3px solid #a6abae;border-radius:18px;box-shadow:inset 0 2px 0 #fff,0 6px 18px rgba(0,0,0,.28);
    padding:12px;display:flex;align-items:center;gap:10px;
  }
  .rc-wd-nav{flex:none;width:30px;height:86px;border-radius:8px;border:2px solid #9c6a09;background:linear-gradient(#f5c73d,#e39b14);cursor:pointer;display:grid;place-items:center}
  .rc-wd-nav:disabled{background:linear-gradient(#e0e0e0,#c5c5c5);border-color:#9e9e9e;opacity:.6;cursor:default}
  .rc-wd-grid{flex:1;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-template-rows:repeat(2,66px);gap:8px}
  .rc-wd-item{
    position:relative;border-radius:10px;border:2.5px solid #7d8084;background:linear-gradient(#f7f7f7,#dcdedf);
    cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:3px;
    transition:transform .1s,border-color .1s;
  }
  .rc-wd-item:hover{transform:translateY(-2px);border-color:#f0a518}
  .rc-wd-item.on{border-color:#4ea822;background:linear-gradient(#e8ffd9,#c5f2aa)}
  .rc-wd-swatch{width:34px;height:30px;border-radius:6px;border:2px solid #3b2a1e;display:grid;place-items:center;font-size:15px}
  .rc-wd-price{font-size:12px;color:#fff;text-shadow:var(--rc-hstroke);margin-top:2px}
  .rc-wd-new{position:absolute;top:2px;left:4px;background:#ffd43b;color:#3b2a1e;font-size:9px;font-weight:900;padding:1px 4px;border-radius:4px;border:1px solid #8a6400}
  `;

  function currentStaff() {
    const s = sim();
    const list = (s && s.state && s.state.staff) || [];
    if (!list.length) return null;
    return list.find(v => v.id === staffId) || list[0];
  }

  function itemsForCat() {
    const A = av();
    if (cat === 'hat') {
      const hats = (A && A.hats) || ['Hat01', 'Hat02', 'Hat03', 'Hat04', 'Hat05', 'Hat06'];
      return [{ id: '', label: 'Tanpa Topi', price: 0, color: '#ddd' }].concat(
        hats.map((h, i) => ({ id: h, label: h, price: i < 2 ? 0 : 150 + i * 50, color: ['#4a90e2', '#e85a71', '#f4c742', '#6ec23d', '#9b59b6', '#e67e22'][i % 6], isNew: i >= 3 }))
      );
    }
    if (cat === 'hair') {
      const hairs = (A && A.hairs) || ['hair01', 'hair02', 'hair03', 'hair04', 'hair05', 'hair06'];
      return hairs.map((h, i) => ({ id: h, label: h, price: 0, color: ['#3b2a1e', '#8b5a2b', '#d4a04a', '#c0392b', '#2c3e50', '#7f8c8d'][i % 6] }));
    }
    if (cat === 'skin') {
      const skins = (A && A.skins) || ['#f6d0a6', '#eab990', '#c88b5b', '#8d5524', '#ffe0bd'];
      return skins.map((c, i) => ({ id: c, label: 'Kulit ' + (i + 1), price: 0, color: c }));
    }
    // shirt / outfit
    const outfits = (A && A.outfits) || [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const palette = ['#39a9db', '#e84a7a', '#f7f7f7', '#2b2b2b', '#e85d3f', '#72c949', '#9b59b6', '#f4c742', '#1abc9c', '#34495e', '#d35400', '#e74c3c'];
    return outfits.map((o, i) => ({
      id: typeof o === 'object' ? (o.id ?? i) : o,
      label: (o && o.name) || ('Outfit ' + (i + 1)),
      price: i < 2 ? 0 : (i * 100),
      color: palette[i % palette.length],
      isNew: i >= 6,
    }));
  }

  function render() {
    if (!root) return;
    const st = currentStaff();
    if (!st) return;
    staffId = st.id;
    root.querySelector('.rc-wd-pname').textContent = st.name || 'Pegawai';

    const look = st.look || {};
    const items = itemsForCat();
    const PER = 12;
    const pages = Math.max(1, Math.ceil(items.length / PER));
    if (page >= pages) page = pages - 1;
    const vis = items.slice(page * PER, page * PER + PER);

    const grid = root.querySelector('.rc-wd-grid');
    grid.innerHTML = '';
    for (const it of vis) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const active = (cat === 'hat' && (look.hat || '') === it.id)
        || (cat === 'hair' && look.hair === it.id)
        || (cat === 'skin' && look.skin === it.id)
        || (cat === 'shirt' && Number(look.outfit || 0) === Number(it.id));
      btn.className = 'rc-wd-item' + (active ? ' on' : '');
      btn.title = it.label;
      btn.innerHTML = `
        ${it.isNew ? '<span class="rc-wd-new">NEW!</span>' : ''}
        <div class="rc-wd-swatch" style="background:${it.color}">${cat === 'hat' ? '🎩' : cat === 'hair' ? '💇' : cat === 'skin' ? '' : '👕'}</div>
        <div class="rc-wd-price">${it.price === 0 ? 'Free' : it.price}</div>
      `;
      btn.addEventListener('click', () => {
        const s = sim();
        if (it.price > 0 && s && s.state) {
          if (s.state.coins < it.price) {
            window.RC_PANEL_KIT?.toast?.('Koin tidak cukup');
            return;
          }
          s.state.coins -= it.price;
        }
        st.look = Object.assign({}, st.look || {});
        if (cat === 'hat') st.look.hat = it.id;
        else if (cat === 'hair') st.look.hair = it.id;
        else if (cat === 'skin') st.look.skin = it.id;
        else st.look.outfit = it.id;
        if (av() && av().setLook) av().setLook(st.id, st.look);
        window.RC_ORIG_HUD && window.RC_ORIG_HUD.refresh();
        render();
      });
      grid.appendChild(btn);
    }

    root.querySelector('#wd-prev').disabled = page <= 0;
    root.querySelector('#wd-next').disabled = page >= pages - 1;
    root.querySelectorAll('.rc-wd-cat').forEach(b => b.classList.toggle('on', b.dataset.cat === cat));
    root.querySelectorAll('.rc-wd-sub').forEach(b => b.classList.toggle('on', b.dataset.sub === subTab));

    if (av() && av().composer && av().sprite) {
      try {
        const seed = (st.role === 'cook' && Number.isFinite(window.RC_COOK_SEED)) ? window.RC_COOK_SEED : (st.id == null ? 1 : st.id);
        const spr = av().sprite(st.role || 'waiter', seed);
        if (spr) {
          const pCv = root.querySelector('.rc-wd-port canvas');
          pCv.getContext('2d').clearRect(0, 0, pCv.width, pCv.height);
          pCv.getContext('2d').drawImage(spr, 0, 0, spr.width, spr.height * 0.52, 0, 0, pCv.width, pCv.height);

          const mCv = root.querySelector('.rc-wd-preview canvas');
          mCv.getContext('2d').clearRect(0, 0, mCv.width, mCv.height);
          mCv.getContext('2d').drawImage(spr, 0, 0, spr.width, spr.height, 0, 0, mCv.width, mCv.height);
          mCv.style.transform = `scaleX(${rot % 2 === 0 ? 1 : -1})`;
        }
      } catch (e) { /* abaikan */ }
    }
  }

  function build() {
    if (root) return;
    document.head.appendChild(css);
    root = document.createElement('div');
    root.id = 'rc-wardrobe';
    root.innerHTML = `
      <div class="rc-wd-top">
        <div style="width:70px"></div>
        <div class="rc-wd-title">Employee Outfit</div>
        <div class="rc-wd-portbox">
          <div class="rc-wd-port"><canvas width="56" height="52"></canvas></div>
          <div class="rc-wd-pname">Pegawai</div>
        </div>
      </div>
      <div class="rc-wd-stage">
        <button type="button" class="rc-wd-rot" id="wd-rotl" title="Putar kiri">&#8630;</button>
        <div class="rc-wd-preview"><canvas width="168" height="184"></canvas></div>
        <button type="button" class="rc-wd-rot" id="wd-rotr" title="Putar kanan">&#8631;</button>
        <button type="button" class="rc-wd-cam" id="wd-cam" title="Foto"><img src="assets/ui/ButtonRoomPhoto.png" alt=""></button>
      </div>
      <div class="rc-wd-bottom">
        <div class="rc-wd-bar-top">
          <div class="rc-wd-subs">
            <button type="button" class="rc-wd-sub" data-sub="new">NEW!</button>
            <button type="button" class="rc-wd-sub on" data-sub="shop">SHOP</button>
          </div>
          <div class="rc-wd-cats">
            <button type="button" class="rc-wd-cat" data-cat="hat" title="Topi">🎩</button>
            <button type="button" class="rc-wd-cat on" data-cat="shirt" title="Baju">👕</button>
            <button type="button" class="rc-wd-cat" data-cat="hair" title="Rambut">💇</button>
            <button type="button" class="rc-wd-cat" data-cat="skin" title="Kulit">🎨</button>
          </div>
          <div class="rc-wd-rbtns">
            <button type="button" class="rc-wd-uniform" id="wd-reset">Uniform</button>
            <button type="button" class="rc-wd-done" id="wd-done">DONE</button>
          </div>
        </div>
        <div class="rc-wd-dock">
          <button type="button" class="rc-wd-nav" id="wd-prev"><img src="assets/ui/Arrow.png" width="16" alt="<"></button>
          <div class="rc-wd-grid"></div>
          <button type="button" class="rc-wd-nav" id="wd-next"><img src="assets/ui/ArrowRight.png" width="16" alt=">"></button>
        </div>
      </div>
    `;
    document.body.appendChild(root);

    root.querySelector('#wd-done').addEventListener('click', close);
    root.querySelector('#wd-rotl').addEventListener('click', () => { rot++; render(); });
    root.querySelector('#wd-rotr').addEventListener('click', () => { rot++; render(); });
    root.querySelector('#wd-cam').addEventListener('click', () => { window.RC_PHOTO && window.RC_PHOTO.open && window.RC_PHOTO.open(); });
    root.querySelector('#wd-prev').addEventListener('click', () => { if (page > 0) { page--; render(); } });
    root.querySelector('#wd-next').addEventListener('click', () => { page++; render(); });
    root.querySelector('#wd-reset').addEventListener('click', () => {
      const st = currentStaff();
      if (!st) return;
      st.look = {};
      if (av() && av().setLook) av().setLook(st.id, st.look);
      window.RC_ORIG_HUD && window.RC_ORIG_HUD.refresh();
      render();
    });
    root.querySelectorAll('.rc-wd-cat').forEach(b => b.addEventListener('click', () => { cat = b.dataset.cat; page = 0; render(); }));
    root.querySelectorAll('.rc-wd-sub').forEach(b => b.addEventListener('click', () => { subTab = b.dataset.sub; page = 0; render(); }));
  }

  function openFor(id) {
    build();
    staffId = id;
    openState = true;
    root.classList.add('on');
    render();
  }
  function open() { openFor(staffId); }
  function close() { openState = false; if (root) root.classList.remove('on'); }
  function toggle() { openState ? close() : open(); }

  window.RC_WARDROBE = { open, openFor, close, toggle, isOpen: () => openState };
})();
