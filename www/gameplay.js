/* gameplay.js — jembatan event simulasi ke suara + panel (SFX asli).
 *
 * Hanya memakai API publik: window.RC_SIM.events(), window.RC_AUDIO.play(),
 * window.RC_SIM.sim (untuk aksi belanja). Tidak menyentuh app.js / wasm.
 *
 *   order  → SfxMessage     paid   → SfxCoinPickUp
 *   cooked → SfxCooking     served → SfxEating
 *   level  → SfxLevelUp     hire/fire → SfxCamera
 *   beli/letak item         → SfxPlaceItem
 *
 * Musik: setelah interaksi pertama (RC_AUDIO.unlock), MusicRestaurant loop.
 */
(() => {
  const MAP = {
    order: 'SfxMessage',
    cooked: 'SfxCooking',
    served: 'SfxEating',
    paid: 'SfxCoinPickUp',
    level: 'SfxLevelUp',
    hire: 'SfxCamera',
    fire: 'SfxCamera',
    coin: 'SfxCoinDrop',
    place: 'SfxPlaceItem',
  };

  let musicStarted = false;
  const unlockMusic = () => {
    if (musicStarted) return;
    musicStarted = true;
    window.RC_AUDIO?.unlock?.();
    window.RC_AUDIO?.decodeAll?.();
    window.RC_AUDIO?.music?.('MusicRestaurant');
  };
  addEventListener('pointerdown', unlockMusic, { once: true });
  addEventListener('keydown', unlockMusic, { once: true });

  // drain event simulasi tiap frame; bridge membatasi <100 event
  let seen = 0;
  function pump() {
    requestAnimationFrame(pump);
    const sim = window.RC_SIM;
    const audio = window.RC_AUDIO;
    if (!sim || !audio || document.hidden) return;
    let list;
    try { list = sim.events(false); } catch { return; }
    if (!Array.isArray(list)) return;
    if (list.length < seen) seen = 0;              // buffer dibersihkan caller lain
    for (let i = seen; i < list.length; i++) {
      const name = MAP[list[i]?.type];
      if (name) audio.play(name);
    }
    seen = list.length;
  }
  requestAnimationFrame(pump);

  /* Panel sederhana: daftar resep + bahan dari katalog resmi. */
  function panel() {
    if (document.getElementById('rc-panel')) return;
    const el = document.createElement('div');
    el.id = 'rc-panel';
    Object.assign(el.style, {
      position: 'fixed', right: '16px', top: '16px', width: 'min(320px, 78vw)',
      maxHeight: '70vh', overflow: 'auto', zIndex: '6', display: 'none',
      background: '#12100ef2', border: '1px solid #ffffff22', borderRadius: '12px',
      padding: '12px 14px', color: '#d9cec1', font: '12px/1.6 ui-monospace,Menlo,monospace',
      backdropFilter: 'blur(8px)',
    });
    el.innerHTML = '<b style="color:#59e3ff">Menu &amp; Bahan</b><div id="rc-panel-body"></div>';
    document.body.append(el);

    const rpc = window.RcRpc ? window.RcRpc.fromBoot() : null;
    const state = { rpc: null };

    const btn = document.createElement('button');
    btn.id = 'rc-menu-btn';
    btn.textContent = 'Menu (M)';
    Object.assign(btn.style, {
      position: 'fixed', right: '16px', top: '16px', zIndex: '7', cursor: 'pointer',
      background: '#12100ecc', color: '#d9cec1', border: '1px solid #ffffff1f',
      borderRadius: '999px', padding: '8px 14px', font: 'inherit', fontSize: '12px',
    });
    btn.onclick = toggle;
    document.body.append(btn);

    addEventListener('keydown', e => { if (e.key === 'm' || e.key === 'M') toggle(); });

    function toggle() {
      const open = el.style.display === 'none';
      el.style.display = open ? 'block' : 'none';
      el.style.top = open ? '56px' : '16px';
      if (open) fill();
    }

    function fill() {
      const body = el.querySelector('#rc-panel-body');
      body.replaceChildren();
      const data = window.RRC;
      const sim = window.RC_SIM;
      if (!data || !sim) { body.textContent = 'Katalog belum siap.'; return; }
      const s = sim.sim.state;

      const head = document.createElement('div');
      head.style.cssText = 'margin:6px 0 10px;color:#9a8d7e';
      head.textContent = `koin ${Math.floor(s.coins)} · level ${s.level} · disajikan ${s.served}`;
      body.append(head);

      const rl = document.createElement('div');
      rl.style.cssText = 'color:#5f574e;font-size:11px';
      rl.textContent = rpc
        ? (state.rpc ? `rpc: ${state.rpc.offline ? 'offline' : 'server'} · ${state.rpc.status ?? '-'}`
                     : `rpc: ${rpc.offline ? 'offline' : 'server'} siap`)
        : 'rpc: tidak dimuat';
      body.append(rl);

      const title = document.createElement('div');
      title.style.cssText = 'margin:10px 0 4px;color:#ffb454';
      title.textContent = `Resep dipelajari (${Object.keys(s.recipes).length})`;
      body.append(title);
      for (const [name, lvl] of Object.entries(s.recipes)) {
        const row = document.createElement('div');
        row.style.cssText = 'padding:4px 0;border-bottom:1px solid #ffffff10';
        row.textContent = `${name} · lv ${lvl}`;
        body.append(row);
      }

      const ings = document.createElement('div');
      ings.style.cssText = 'margin:12px 0 4px;color:#ffb454';
      ings.textContent = 'Bahan dimiliki';
      body.append(ings);
      const list = Object.entries(s.ingredients).filter(([, q]) => q > 0);
      if (!list.length) { const p = document.createElement('div'); p.textContent = '—'; body.append(p); }
      for (const [name, qty] of list) {
        const row = document.createElement('div');
        row.style.cssText = 'padding:4px 0;border-bottom:1px solid #ffffff10';
        row.textContent = `${name} × ${qty}`;
        body.append(row);
      }

      const buy = document.createElement('button');
      buy.textContent = '+ Tomato (10)';
      buy.style.cssText = 'margin-top:12px;background:#1b1917;color:#d9cec1;border:1px solid #ffffff22;border-radius:8px;padding:6px 10px;cursor:pointer;font:inherit';
      buy.onclick = async () => {
        if (s.coins < 10) return;
        s.coins -= 10;
        s.ingredients.Tomato = (s.ingredients.Tomato || 0) + 1;
        window.RC_AUDIO?.play?.('SfxCash');
        sim.save?.();
        // tanam aksi ke jalur RPC yang sama dengan server asli (offline: lokal)
        try {
          const body = new TextEncoder().encode(JSON.stringify([
            { op: 'saved', data: { coins: s.coins, ingredients: s.ingredients } },
          ])).buffer;
          const res = await rpc.post('/g/rpc/cooking', body);
          state.rpc = { status: res.status, offline: !!res.offline, seq: res.seq };
        } catch (e) { state.rpc = { error: e.message }; }
        fill();
      };
      body.append(buy);
    }
  }

  document.addEventListener('rc-sim-ready', panel, { once: true });
  if (window.RC_SIM) panel();

  window.RC_GAMEPLAY = { sfxFor: (t) => MAP[t] || null };
})();