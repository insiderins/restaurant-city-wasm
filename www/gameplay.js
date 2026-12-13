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

  /* Menu = panel shop ASLI (ItemChooserScene, www/shop.js).
   * Panel HTML #rc-panel dan daftar teksnya sudah tidak dipakai. */
  function panel() {
    if (document.getElementById('rc-menu-btn')) return;
    if (!window.RC_SHOP) return;                   // shop.js belum dimuat
    const rpc = window.RcRpc ? window.RcRpc.fromBoot() : null;
    const state = { rpc: null };
    let inst = null;

    const btn = document.createElement('button');
    btn.id = 'rc-menu-btn';
    btn.textContent = 'Item (B)';
    Object.assign(btn.style, {
      position: 'fixed', right: '16px', top: '16px', zIndex: '7', cursor: 'pointer',
      background: '#12100ecc', color: '#d9cec1', border: '1px solid #ffffff1f',
      borderRadius: '999px', padding: '8px 14px', font: 'inherit', fontSize: '12px',
    });
    btn.onclick = () => toggle();
    document.body.append(btn);

    async function toggle() {
      inst = inst || await window.RC_SHOP.mount();
      window.RC_SHOP_INSTANCE = inst;
      inst.toggle('shop');
    }

    addEventListener('keydown', e => { if (e.key === 'b' || e.key === 'B') toggle(); });
    document.addEventListener('rc-shop-state', e => {
      btn.textContent = e.detail.open ? 'Tutup (B)' : 'Item (B)';
      btn.style.background = e.detail.open ? '#3a2a1acc' : '#12100ecc';
    });

    // beli dari panel tetap lewat jalur RPC server asli (offline: lokal)
    document.addEventListener('rc-shop-buy', async (e) => {
      if (!rpc) return;
      const s = window.RC_SIM?.sim?.state;
      if (!s) return;
      try {
        const body = new TextEncoder().encode(JSON.stringify([
          { op: 'saved', data: { coins: s.coins, ingredients: s.ingredients } },
        ])).buffer;
        const res = await rpc.post('/g/rpc/cooking', body);
        state.rpc = { status: res.status, offline: !!res.offline, seq: res.seq };
      } catch (err) { state.rpc = { error: err.message }; }
      window.__rcShopRpc = { ...state.rpc, item: e.detail?.name, cost: e.detail?.cost };
    });
  }

  document.addEventListener('rc-sim-ready', panel, { once: true });
  if (window.RC_SIM) panel();

  window.RC_GAMEPLAY = { sfxFor: (t) => MAP[t] || null };
})();