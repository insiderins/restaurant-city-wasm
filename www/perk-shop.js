/* perk-shop.js — WorldPerkShopPopUp: 17 perk asli dari perk_asset.
 *
 * Sumber daftar: www/assets/catalog.json libs.perk_asset (17 kelas). Efek tiap
 * perk dipetakan ke API simulasi yang memang ada (bukan karangan):
 *   patience    -> menambah kesabaran pelanggan yang sedang menunggu
 *   energy      -> menambah energi semua staf (maks 100)
 *   popularity  -> menambah popularitas (clamp 0..50 di sim)
 *   gp          -> menambah Gourmet Points
 *
 * Pembelian sekali pakai (perk habis dipakai), koin dari dompet simulasi.
 */
(() => {
  'use strict';

  /* [tipe, nilai, harga] — urutan mengikuti kelas asli di library. */
  const EFFECT = {
    ApplePerk: ['gp', 40, 150],
    BananaPerk: ['gp', 90, 260],
    BasicClean: ['patience', 8, 60],
    DeepClean: ['patience', 20, 120],
    HealthDrink: ['patience', 10, 70],
    HeartLolly: ['popularity', 1, 90],
    HireConsultant: ['gp', 150, 450],
    Newspaper: ['popularity', 1.5, 120],
    PowerBar: ['energy', 50, 100],
    QuickClean: ['patience', 12, 80],
    RubyJuice: ['popularity', 2, 150],
    Sandwich: ['energy', 25, 60],
    SkillBook: ['gp', 60, 200],
    Sundae: ['energy', 30, 70],
    Sweets: ['energy', 35, 80],
    TvAd: ['popularity', 4, 300],
    Water: ['energy', 15, 30],
  };
  const DESC = {
    patience: 'Menambah kesabaran pelanggan',
    energy: 'Memulihkan energi seluruh staf',
    popularity: 'Menaikkan popularitas restoran',
    gp: 'Menambah Gourmet Points',
  };

  let all = [];
  let loading = null;
  let open = false;
  let el = null;

  const pretty = (cls) => String(cls).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/(\d+)/g, ' $1').trim();
  const sim = () => window.RC_SIM && window.RC_SIM.sim;
  function toast(msg) {
    if (window.RC_PANEL_KIT && window.RC_PANEL_KIT.toast) window.RC_PANEL_KIT.toast(msg);
    else if (window.RC_GARDEN && window.RC_GARDEN.toast) window.RC_GARDEN.toast(msg);
  }

  function load() {
    if (loading) return loading;
    loading = fetch('assets/catalog.json', { cache: 'force-cache' })
      .then((r) => r.json())
      .then((j) => {
        const lib = (j.libs && j.libs.perk_asset && j.libs.perk_asset.classes) || [];
        all = lib.filter((c) => c && typeof c.name === 'string').map((c) => ({ name: c.name, tag: c.tag || 'other' }));
        return all;
      })
      .catch(() => { all = []; return all; });
    return loading;
  }

  function apply(name) {
    const s = sim();
    if (!s) return { ok: false, reason: 'simulator belum siap' };
    const def = EFFECT[name];
    if (!def) return { ok: false, reason: 'efek belum dipetakan' };
    const [kind, value, price] = def;
    const pay = typeof s.spendCoins === 'function' ? s.spendCoins(price) : { ok: false, reason: 'dompet tidak tersedia' };
    if (!pay.ok) return pay;
    const st = s.state;
    let detail = '';
    if (kind === 'patience') {
      let n = 0;
      for (const c of st.customers || []) {
        if (c.status !== 'waiting' && c.status !== 'enter') continue;
        c.patience = Math.min(120, (c.patience || 0) + value); n++;
      }
      detail = n ? n + ' pelanggan' : 'belum ada pelanggan menunggu';
    } else if (kind === 'energy') {
      for (const a of st.staff || []) a.energy = Math.min(100, (a.energy || 0) + value);
      detail = (st.staff || []).length + ' staf';
    } else if (kind === 'popularity') {
      st.popularity = Math.max(0, Math.min(50, (Number(st.popularity) || 0) + value));
      detail = 'popularitas ' + Math.round(st.popularity * 10) / 10;
    } else if (kind === 'gp') {
      if (typeof s.addGourmetPoints === 'function') s.addGourmetPoints(value, null);
      else st.gpRaw = (Number(st.gpRaw) || 0) + value * 10;
      detail = '+' + value + ' GP';
    }
    if (typeof s.emit === 'function') s.emit('perk', { name, kind, value, price });
    return { ok: true, name, kind, value, price, coins: st.coins, detail };
  }

  function build() {
    if (el) return el;
    const wrap = document.createElement('div');
    wrap.id = 'rc-perk-shop';
    wrap.className = 'rc-ppanel';
    wrap.innerHTML =
      '<div class="rc-phead"><b>Toko Perk</b><span id="rc-pcoins" class="rc-pcoins"></span>' +
      '<button type="button" class="rc-pclose" title="Tutup">&times;</button></div>' +
      '<div class="rc-pnote">Perk sekali pakai — efek langsung terasa.</div>' +
      '<div id="rc-plist" class="rc-plist"></div>' +
      '<div class="rc-pfoot"><span id="rc-pstat"></span></div>';
    document.body.appendChild(wrap);
    el = wrap;
    wrap.querySelector('.rc-pclose').addEventListener('click', close);
    wrap.querySelector('#rc-plist').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-perk]');
      if (!b) return;
      const r = apply(b.dataset.perk);
      toast(r.ok ? pretty(b.dataset.perk) + ' dipakai · ' + r.detail + ' · -' + r.price + ' koin'
        : 'Gagal: ' + (r.reason || 'tidak diketahui'));
      render();
    });
    return wrap;
  }

  function render() {
    const wrap = build();
    const s = sim();
    wrap.querySelector('#rc-pcoins').textContent = '🪙 ' + Number((s && s.state.coins) || 0).toLocaleString('id-ID');
    const list = wrap.querySelector('#rc-plist');
    list.textContent = '';
    for (const c of all) {
      const def = EFFECT[c.name];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rc-pitem';
      b.dataset.perk = c.name;
      b.innerHTML = '<span class="rc-pname"></span><span class="rc-pdesc"></span><span class="rc-pprice"></span>';
      b.querySelector('.rc-pname').textContent = pretty(c.name);
      b.querySelector('.rc-pdesc').textContent = def ? DESC[def[0]] : 'Efek belum dipetakan';
      b.querySelector('.rc-pprice').textContent = def ? '🪙 ' + def[2] : '—';
      list.appendChild(b);
    }
    wrap.querySelector('#rc-pstat').textContent = all.length + ' perk asli · ' + Object.keys(EFFECT).length + ' berefek';
  }

  function openPanel() {
    load().then(() => { build().classList.add('is-open'); open = true; render(); });
  }
  function close() { open = false; if (el) el.classList.remove('is-open'); }
  const toggle = () => (open ? close() : openPanel());

  function style() {
    if (document.getElementById('rc-pstyle')) return;
    const s = document.createElement('style');
    s.id = 'rc-pstyle';
    s.textContent = `
      .rc-ppanel{position:fixed;right:18px;top:70px;bottom:18px;width:320px;max-width:92vw;z-index:61;display:none;
        flex-direction:column;background:#1b1712f5;border:1px solid #6b5836;border-radius:14px;box-shadow:0 18px 50px #000a;
        color:#f3e8d2;font:13px/1.4 system-ui,sans-serif;overflow:hidden}
      .rc-ppanel.is-open{display:flex}
      .rc-phead{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#2a2318;border-bottom:1px solid #4c3f26}
      .rc-pcoins{margin-left:auto;color:#ffd479;font-variant-numeric:tabular-nums}
      .rc-pclose{background:none;border:0;color:#d8c9a8;font-size:20px;line-height:1;cursor:pointer}
      .rc-pnote{padding:7px 12px;font-size:11px;color:#b8a888;border-bottom:1px solid #332a1c}
      .rc-plist{flex:1;overflow:auto;padding:8px;display:flex;flex-direction:column;gap:6px}
      .rc-pitem{display:grid;grid-template-columns:1fr auto;grid-template-areas:"n p" "d d";gap:2px 8px;
        text-align:left;padding:8px 10px;border-radius:9px;border:1px solid #4c3f26;background:#241e15;color:#f3e8d2;cursor:pointer}
      .rc-pitem:hover{background:#3a2f1c;border-color:#8a6c33}
      .rc-pname{grid-area:n;font-size:12px;font-weight:600}
      .rc-pdesc{grid-area:d;font-size:11px;color:#b8a888}
      .rc-pprice{grid-area:p;color:#ffd479;font-size:12px;font-variant-numeric:tabular-nums;align-self:center}
      .rc-pfoot{padding:8px 12px;border-top:1px solid #4c3f26;font-size:11px;color:#b8a888;background:#221c13}
    `;
    document.head.appendChild(s);
  }

  style();
  window.RC_PERK_SHOP = {
    open: openPanel, close, toggle, isOpen: () => open, render, load,
    all: () => all.slice(), effect: (name) => EFFECT[name] || null,
    buy: apply,
  };
})();
