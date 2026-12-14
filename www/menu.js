/* menu.js — layar "Menu & Ingredients" ala Restaurant City asli (1000438824.jpg).
 * Menggunakan RRC.REC, RRC.LV, RC_RECIPE_ICONS, dan RC_SIM.sim.
 * API: window.RC_MENU = { open, close, toggle, isOpen }
 */
(() => {
  'use strict';

  let root = null, openState = false, cat = 'starter', dishPage = 0, ingPage = 0;
  const lockedIng = new Set();
  const ING_EMOJI = { tomato:"🍅", salad:"🥬", lettuce:"🥬", bread:"🍞", beef:"🥩", cheese:"🧀", apple:"🍎", lemon:"🍋", mushroom:"🍄", carrot:"🥕", egg:"🥚", milk:"🥛", chocolate:"🍫", strawberry:"🍓", potato:"🥔", onion:"🧅", fish:"🐟", butter:"🧈", bacon:"🥓", banana:"🍌", basil:"🌿", sugar:"🧂", rice:"🍚", chicken:"🍗", orange:"🍊", grape:"🍇" };
  const ingEmoji = (n) => { const k = String(n||"").toLowerCase(); for (const [p,e] of Object.entries(ING_EMOJI)) if (k.includes(p)) return e; return "🥗"; };
  const iconCache = new Map();

  const sim = () => window.RC_SIM && window.RC_SIM.sim;
  const recs = () => (window.RRC && window.RRC.REC) || [];

  const CATS = [
    { key: 'starter', label: 'Starter', tier: 0 },
    { key: 'main', label: 'Main', tier: 1 },
    { key: 'dessert', label: 'Dessert', tier: 2 },
    { key: 'drink', label: 'Drink', tier: 3 },
  ];

  const css = document.createElement('style');
  css.id = 'rc-menu-style';
  css.textContent = `
  #rc-menu-panel{
    position:fixed;inset:0;z-index:55;display:none;flex-direction:column;justify-content:space-between;
    background:linear-gradient(180deg,#e9dfc8 0%,#f7f2e4 46%,#efe8d3 100%);
    font-family:var(--rc-hfont,"Trebuchet MS",sans-serif);user-select:none;overflow:hidden;
  }
  #rc-menu-panel.on{display:flex}
  .rc-mn-top{display:flex;flex-direction:column;align-items:center;padding:54px 16px 0;gap:10px}
  .rc-mn-tabs{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
  .rc-mn-tab{
    min-width:104px;height:34px;border-radius:6px;border:2.5px solid #75797d;
    background:linear-gradient(#dadde0,#b8bcc0);color:#fff;font-size:17px;cursor:pointer;
    text-shadow:var(--rc-hstroke);box-shadow:0 2px 0 rgba(0,0,0,.2);
  }
  .rc-mn-tab.on{background:linear-gradient(#7ee044,#4ea822);border-color:#2b6311}
  .rc-mn-seltxt{font-size:20px;color:#f5a623;text-shadow:var(--rc-hstroke)}

  .rc-mn-mid{display:flex;align-items:center;justify-content:space-between;padding:0 14px;gap:10px;flex:1;min-height:0}
  .rc-mn-pcol{display:flex;flex-direction:column;gap:8px;flex:none}
  .rc-mn-pbtn{
    width:42px;height:42px;border-radius:8px;border:2.5px solid #9c6a09;
    background:linear-gradient(#f5c73d,#e39b14);color:#fff;font-size:22px;font-weight:900;
    cursor:pointer;display:grid;place-items:center;text-shadow:0 1.5px 0 #7a5205;
  }
  .rc-mn-pbtn:disabled{background:linear-gradient(#dcdcdc,#bdbdbd);border-color:#949494;opacity:.6;cursor:default}

  .rc-mn-dishes{flex:1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;max-width:920px;margin:0 auto;align-items:start}
  @media (max-width:780px){.rc-mn-dishes{grid-template-columns:repeat(2,minmax(0,1fr))}}

  .rc-mn-dish{
    display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;cursor:pointer;padding:6px;border-radius:14px;
    transition:transform .12s;
  }
  .rc-mn-dish:hover{transform:translateY(-3px)}
  .rc-mn-dname{font-size:14px;color:#fff;text-shadow:var(--rc-hstroke);min-height:32px;display:flex;align-items:center;justify-content:center}
  .rc-mn-plate{
    position:relative;width:116px;height:88px;border-radius:50%;
    background:radial-gradient(circle at 50% 45%,#ffffff 0%,#e9ecef 70%,#cfd4da 100%);
    border:3px solid #b5bac0;box-shadow:0 5px 10px rgba(0,0,0,.18);display:grid;place-items:center;
  }
  .rc-mn-dish.active .rc-mn-plate{box-shadow:0 0 0 6px #f7c73d,0 6px 14px rgba(240,165,24,.55);border-color:#d99a16}
  .rc-mn-plate canvas{width:84px;height:72px}
  .rc-mn-lvbadge{
    position:absolute;left:-6px;bottom:0;width:30px;height:30px;border-radius:50%;
    background:linear-gradient(#5fb3f6,#2578c4);border:2.5px solid #fff;box-shadow:0 2px 4px rgba(0,0,0,.3);
    color:#fff;font-size:16px;display:grid;place-items:center;text-shadow:0 1px 0 #144a7d;
  }
  .rc-mn-upbtn{
    min-width:112px;height:28px;border-radius:6px;border:2px solid #2b6311;
    background:linear-gradient(#7fe043,#4ea822);color:#fff;font-size:14px;cursor:pointer;text-shadow:0 1.5px 0 #24520e;
  }
  .rc-mn-upbtn.learn{background:linear-gradient(#5fb3f6,#2b82d0);border-color:#195185;text-shadow:0 1.5px 0 #14436e}
  .rc-mn-upbtn:disabled{opacity:.55;cursor:default}
  .rc-mn-reqs{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;min-height:26px}
  .rc-mn-req{font-size:11px;background:#fff;border:1.5px solid #b8b2a4;border-radius:99px;padding:1px 7px;color:#4a3822}
  .rc-mn-req.miss{border-color:#d94e34;color:#b82514;background:#ffe9e6}

  .rc-mn-bot{position:relative;width:min(760px,calc(100vw - 24px));margin:0 auto 10px}
  .rc-mn-dock{
    position:relative;background:linear-gradient(180deg,#ffffff 0%,#ece9ec 100%);
    border:3px solid #a6abae;border-radius:18px;box-shadow:inset 0 2px 0 #fff,0 6px 18px rgba(0,0,0,.26);
    padding:24px 12px 10px;display:flex;align-items:center;gap:10px;
  }
  .rc-mn-btitle{position:absolute;left:0;right:0;top:5px;text-align:center;font-size:12px;color:#4a3822;font-weight:700;pointer-events:none}
  .rc-mn-home{
    position:absolute;left:8px;top:-26px;width:46px;height:46px;border-radius:10px;border:2.5px solid #8c9094;
    background:#fff;cursor:pointer;display:grid;place-items:center;font-size:24px;box-shadow:0 3px 8px rgba(0,0,0,.25);z-index:3;
  }
  .rc-mn-sale{
    position:absolute;left:62px;top:-26px;width:46px;height:46px;border:0;background:none;cursor:pointer;padding:0;z-index:3;
    filter:drop-shadow(0 2px 2px rgba(0,0,0,.3));
  }
  .rc-mn-sale img{width:100%;height:100%;object-fit:contain}
  .rc-mn-inggrid{flex:1;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-template-rows:repeat(2,62px);gap:8px}
  .rc-mn-ing{
    position:relative;border-radius:8px;border:2.5px solid #8c9094;background:linear-gradient(#f8f8f8,#e0e2e5);
    cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2px;
  }
  .rc-mn-ing.locked{border-color:#d4a328;background:linear-gradient(#fff6d6,#f2dc8f)}
  .rc-mn-ing-ico{font-size:22px;line-height:1}
  .rc-mn-ing-cnt{position:absolute;right:4px;top:2px;font-size:11px;color:#fff;text-shadow:var(--rc-hstroke)}
  .rc-mn-ing-stars{font-size:9px;color:#e63946;letter-spacing:1px;margin-top:2px}
  .rc-mn-ing-lock{position:absolute;left:4px;top:2px;font-size:12px}
  `;

  function recipeIconCanvas(name, cv) {
    const g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    const cls = window.RC_RECIPE_ICONS && window.RC_RECIPE_ICONS.resolve ? window.RC_RECIPE_ICONS.resolve(name) : null;
    if (cls && window.__rcBox && window.__rcAtlas) {
      let cached = iconCache.get(cls);
      if (cached === undefined) {
        try {
          const b = window.__rcBox(`${cls};0;0;1;1;0`);
          if (b && (b[4] | 0) > 0) {
            const w = Math.max(1, Math.ceil(b[2] - b[0])), h = Math.max(1, Math.ceil(b[3] - b[1]));
            const S = Math.max(w, h) + 4;
            const px = window.__rcAtlas(`${cls};${(2 - b[0]).toFixed(2)};${(2 - b[1]).toFixed(2)};1.0;1;0`, S);
            if (px && px.length === S * S * 4) {
              const tmp = document.createElement('canvas');
              tmp.width = tmp.height = S;
              const imgd = tmp.getContext('2d').createImageData(S, S);
              imgd.data.set(px);
              tmp.getContext('2d').putImageData(imgd, 0, 0);
              cached = { tmp, w, h };
            } else cached = null;
          } else cached = null;
        } catch (e) { cached = null; }
        iconCache.set(cls, cached);
      }
      if (cached) {
        const sc = Math.min((cv.width - 8) / cached.w, (cv.height - 8) / cached.h);
        const dw = cached.w * sc, dh = cached.h * sc;
        g.drawImage(cached.tmp, 2, 2, cached.w, cached.h, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
        return;
      }
    }
    g.font = '36px serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🍲', cv.width / 2, cv.height / 2);
  }

  function menuSlots() {
    const s = sim();
    const lv = (s && s.state && s.state.level) || 1;
    const rows = (window.RRC && window.RRC.LV) || [];
    const row = rows[lv - 1];
    return Math.max(1, Number(row && row[4]) || 1);
  }

  function render() {
    if (!root) return;
    const s = sim();
    const st = (s && s.state) || { recipes: {}, menu: {}, ingredients: {} };
    const recipesMap = st.recipes || {};
    const menuMap = st.menu || {};
    const ingMap = st.ingredients || {};

    const activeNames = Object.keys(menuMap).filter(k => menuMap[k]);
    const slots = menuSlots();
    root.querySelector('.rc-mn-seltxt').textContent = `${activeNames.length}/${slots} dishes selected`;

    root.querySelectorAll('.rc-mn-tab').forEach(b => b.classList.toggle('on', b.dataset.cat === cat));

    const all = recs();
    const tierIdx = CATS.findIndex(c => c.key === cat);
    const filtered = all.filter((r, idx) => {
      const t = r[2] != null ? Number(r[2]) : (idx % 4);
      return (t % 4) === tierIdx;
    });
    const list = filtered.length ? filtered : all;
    const PER = 4;
    const pages = Math.max(1, Math.ceil(list.length / PER));
    if (dishPage >= pages) dishPage = pages - 1;
    const vis = list.slice(dishPage * PER, dishPage * PER + PER);

    const dishesEl = root.querySelector('.rc-mn-dishes');
    dishesEl.innerHTML = '';
    for (const r of vis) {
      const name = r[0];
      const reqs = r[1] || [];
      const lv = recipesMap[name] || 0;
      const isActive = !!menuMap[name];
      const canUp = lv < 10 && reqs.every(([ing, q]) => (ingMap[ing] || 0) >= q);

      const card = document.createElement('div');
      card.className = 'rc-mn-dish' + (isActive ? ' active' : '');
      card.innerHTML = `
        <div class="rc-mn-dname">${name}</div>
        <div class="rc-mn-plate">
          <canvas width="84" height="72"></canvas>
          <div class="rc-mn-lvbadge">${lv}</div>
        </div>
        <button type="button" class="rc-mn-upbtn ${lv === 0 ? 'learn' : ''}" ${canUp ? '' : 'disabled'}>${lv === 0 ? 'LEARN' : 'Level up'}</button>
        <div class="rc-mn-reqs">
          ${reqs.map(([ing, q]) => `<span class="rc-mn-req ${(ingMap[ing] || 0) >= q ? '' : 'miss'}">${ing} ×${q}</span>`).join('')}
        </div>
      `;
      recipeIconCanvas(name, card.querySelector('canvas'));

      card.querySelector('.rc-mn-plate').addEventListener('click', () => {
        if (lv <= 0) {
          window.RC_PANEL_KIT?.toast?.('Pelajari resep dulu!');
          return;
        }
        st.menu = st.menu || {};
        if (st.menu[name]) {
          delete st.menu[name];
        } else {
          const cur = Object.keys(st.menu).filter(k => st.menu[k]);
          if (cur.length >= slots) {
            delete st.menu[cur[0]];
          }
          st.menu[name] = true;
        }
        render();
      });

      card.querySelector('.rc-mn-upbtn').addEventListener('click', (e) => {
        e.stopPropagation();
        if (!s || !s.unlockRecipe) return;
        if (s.unlockRecipe(name, reqs)) {
          st.menu = st.menu || {};
          if (Object.keys(st.menu).filter(k => st.menu[k]).length < slots) st.menu[name] = true;
          window.RC_PANEL_KIT?.toast?.(`${name} naik ke Level ${st.recipes[name]}!`);
          window.RC_ORIG_HUD && window.RC_ORIG_HUD.refresh();
          render();
        } else {
          window.RC_PANEL_KIT?.toast?.('Bahan belum cukup');
        }
      });

      dishesEl.appendChild(card);
    }

    root.querySelector('#mn-dprev').disabled = dishPage <= 0;
    root.querySelector('#mn-dfirst').disabled = dishPage <= 0;
    root.querySelector('#mn-dnext').disabled = dishPage >= pages - 1;
    root.querySelector('#mn-dlast').disabled = dishPage >= pages - 1;

    // Bahan di dock bawah
    const ingNames = Object.keys(ingMap);
    const ING_PER = 12;
    const ingPages = Math.max(1, Math.ceil(ingNames.length / ING_PER));
    if (ingPage >= ingPages) ingPage = ingPages - 1;
    const visIng = ingNames.slice(ingPage * ING_PER, ingPage * ING_PER + ING_PER);
    const ingGrid = root.querySelector('.rc-mn-inggrid');
    ingGrid.innerHTML = '';
    for (const ing of visIng) {
      const cnt = ingMap[ing] || 0;
      const locked = lockedIng.has(ing);
      const cell = document.createElement('div');
      cell.className = 'rc-mn-ing' + (locked ? ' locked' : '');
      cell.title = `${ing} (${cnt}) — klik untuk ${locked ? 'buka kunci' : 'kunci'} trade`;
      cell.innerHTML = `
        <span class="rc-mn-ing-lock">${locked ? '🔒' : ''}</span>
        <span class="rc-mn-ing-cnt">${cnt}</span>
        <span class="rc-mn-ing-ico">${ingEmoji(ing)}</span>
        <span style="font-size:10px;color:#3b2a1e;max-width:95%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${ing}</span>
        <span class="rc-mn-ing-stars">★★★★★</span>
      `;
      cell.addEventListener('click', () => {
        if (lockedIng.has(ing)) lockedIng.delete(ing);
        else lockedIng.add(ing);
        render();
      });
      ingGrid.appendChild(cell);
    }
    root.querySelector('#mn-iprev').disabled = ingPage <= 0;
    root.querySelector('#mn-inext').disabled = ingPage >= ingPages - 1;
  }

  function build() {
    if (root) return;
    document.head.appendChild(css);
    root = document.createElement('div');
    root.id = 'rc-menu-panel';
    root.innerHTML = `
      <div class="rc-mn-top">
        <div class="rc-mn-tabs">
          ${CATS.map(c => `<button type="button" class="rc-mn-tab" data-cat="${c.key}">${c.label}</button>`).join('')}
        </div>
        <div class="rc-mn-seltxt">1/1 dishes selected</div>
      </div>
      <div class="rc-mn-mid">
        <div class="rc-mn-pcol">
          <button type="button" class="rc-mn-pbtn" id="mn-dprev">&lsaquo;</button>
          <button type="button" class="rc-mn-pbtn" id="mn-dfirst">&laquo;</button>
        </div>
        <div class="rc-mn-dishes"></div>
        <div class="rc-mn-pcol">
          <button type="button" class="rc-mn-pbtn" id="mn-dnext">&rsaquo;</button>
          <button type="button" class="rc-mn-pbtn" id="mn-dlast">&raquo;</button>
        </div>
      </div>
      <div class="rc-mn-bot">
        <button type="button" class="rc-mn-home" id="mn-home" title="Kembali ke restoran">🏠</button>
        <button type="button" class="rc-mn-sale" id="mn-sale" title="Toko Bahan"><svg viewBox="0 0 46 44"><circle cx="15" cy="18" r="8" fill="#e84a3c" stroke="#3b2a1e" stroke-width="2"/><circle cx="26" cy="15" r="8" fill="#f5c73d" stroke="#3b2a1e" stroke-width="2"/><circle cx="32" cy="22" r="7" fill="#72c949" stroke="#3b2a1e" stroke-width="2"/><path d="M8 24h30l-4 12H12z" fill="#c88b4b" stroke="#3b2a1e" stroke-width="2"/></svg><span style="position:absolute;left:50%;bottom:-3px;transform:translateX(-50%);background:#e82b2b;color:#fff;font-size:10px;padding:0 5px;border-radius:5px;border:1.5px solid #fff">Sale!</span></button><button type="button" id="mn-mega" title="Trade Bahan" style="position:absolute;right:12px;top:-26px;width:44px;height:44px;border:0;background:none;cursor:pointer;font-size:30px;z-index:3;filter:drop-shadow(0 2px 2px rgba(0,0,0,.3))">📣</button>
        <div class="rc-mn-dock">
          <div class="rc-mn-btitle">Your current Ingredients - Click to lock and disable trading for the item.</div>
          <button type="button" class="rc-mn-pbtn" id="mn-iprev">&lsaquo;</button>
          <div class="rc-mn-inggrid"></div>
          <button type="button" class="rc-mn-pbtn" id="mn-inext">&rsaquo;</button>
        </div>
      </div>
    `;
    document.body.appendChild(root);

    root.querySelector('#mn-home').addEventListener('click', close);
    root.querySelector('#mn-mega')?.addEventListener('click', () => { close(); window.RC_TRADE && window.RC_TRADE.open && window.RC_TRADE.open(); });
    root.querySelector('#mn-sale').addEventListener('click', () => { close(); window.RC_SHOP && window.RC_SHOP.open && window.RC_SHOP.open(); });
    root.querySelectorAll('.rc-mn-tab').forEach(b => b.addEventListener('click', () => { cat = b.dataset.cat; dishPage = 0; render(); }));
    root.querySelector('#mn-dprev').addEventListener('click', () => { if (dishPage > 0) { dishPage--; render(); } });
    root.querySelector('#mn-dfirst').addEventListener('click', () => { dishPage = 0; render(); });
    root.querySelector('#mn-dnext').addEventListener('click', () => { dishPage++; render(); });
    root.querySelector('#mn-dlast').addEventListener('click', () => { dishPage = 999; render(); });
    root.querySelector('#mn-iprev').addEventListener('click', () => { if (ingPage > 0) { ingPage--; render(); } });
    root.querySelector('#mn-inext').addEventListener('click', () => { ingPage++; render(); });
  }

  function open() { build(); openState = true; root.classList.add('on'); render(); }
  function close() { openState = false; if (root) root.classList.remove('on'); }
  function toggle() { openState ? close() : open(); }

  window.RC_MENU = { open, close, toggle, isOpen: () => openState };
})();
