/* outdoor-shop.js — Toko Taman: katalog penuh outdoor_asset (350 kelas).
 *
 * Sumber daftar: www/assets/catalog.json libs.outdoor_asset (350 kelas hasil
 * ekstraksi SWF asli), bukan daftar karangan. Dua tab:
 *   - Dekorasi : 323 kelas non-tile (nature/other/anim/fx/food/ui/wall) —
 *                dibeli lalu langsung ditanam di sel grid taman kosong.
 *   - Alas     : 27 kelas Tile01..Tile27 — mengganti alas seluruh taman.
 *
 * Harga diturunkan dari tag kelas (deterministik), pembayaran lewat dompet
 * simulasi (RC_SIM.sim.spendCoins) supaya koin satu sumber dengan toko indoor.
 * Penempatan & persistensi ada di garden.js (RC_GARDEN.addDecor/setTiles).
 */
(() => {
  'use strict';

  const PRICE = { nature: 120, other: 90, anim: 110, fx: 70, food: 45, ui: 85, wall: 140, floor: 60 };
  const LABEL = {
    nature: 'Alam', other: 'Dekorasi umum', anim: 'Hiasan bergerak', fx: 'Efek',
    food: 'Makanan', ui: 'Papan & tanda', wall: 'Bangunan & atap', floor: 'Alas',
  };
  let all = [];
  let loading = null;
  let cat = 'decor';
  let q = '';
  let open = false;
  let el = null;

  const pretty = (cls) => (window.RC_GARDEN && window.RC_GARDEN.nameOf ? window.RC_GARDEN.nameOf(cls)
    : String(cls).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/(\d+)/g, ' $1').trim());
  const priceOf = (c) => PRICE[c.tag] || PRICE.other;

  function load() {
    if (loading) return loading;
    loading = fetch('assets/catalog.json', { cache: 'force-cache' })
      .then((r) => r.json())
      .then((j) => {
        const lib = (j.libs && j.libs.outdoor_asset && j.libs.outdoor_asset.classes) || [];
        all = lib.filter((c) => c && typeof c.name === 'string')
          .map((c) => ({ name: c.name, tag: c.tag || 'other', frames: c.frames | 0 }))
          .sort((a, b) => a.name.localeCompare(b.name));
        return all;
      })
      .catch((e) => { console.warn('[toko taman] katalog gagal', e); all = []; return all; });
    return loading;
  }

  const rows = (which) => all.filter((c) => (which === 'tile' ? c.tag === 'floor' : c.tag !== 'floor'));

  function coins() {
    const s = window.RC_SIM && window.RC_SIM.sim && window.RC_SIM.sim.state;
    return s ? s.coins : 0;
  }
  function toast(msg) {
    if (window.RC_GARDEN && window.RC_GARDEN.toast) window.RC_GARDEN.toast(msg);
  }

  function buy(item) {
    const G = window.RC_GARDEN;
    if (!G) { toast('Taman belum siap'); return; }
    if (window.RC_MODE !== 'outdoor' && G.setMode) G.setMode('outdoor');
    const price = priceOf(item);
    const res = item.tag === 'floor' ? G.setTiles(item.name, price) : G.addDecor(item.name, price);
    if (!res || !res.ok) { toast('Gagal: ' + ((res && res.reason) || 'tidak diketahui')); return; }
    if (res.owned) toast(pretty(item.name) + ' sudah dipakai');
    else toast(pretty(item.name) + ' dipasang · -' + price + ' koin');
    render(true);
  }

  function build() {
    if (el) return el;
    const wrap = document.createElement('div');
    wrap.id = 'rc-outdoor-shop';
    wrap.className = 'rc-opanel';
    wrap.innerHTML =
      '<div class="rc-ohead"><b>Toko Taman</b><span id="rc-ocoins" class="rc-ocoins"></span>' +
      '<button type="button" class="rc-oclose" title="Tutup">&times;</button></div>' +
      '<div class="rc-otabs">' +
      '<button type="button" class="rc-otab is-on" data-cat="decor">Dekorasi &amp; Bangunan</button>' +
      '<button type="button" class="rc-otab" data-cat="tile">Alas Taman</button>' +
      '</div>' +
      '<input id="rc-osearch" class="rc-osearch" type="search" placeholder="Cari nama kelas… (mis. Tree, Sign, Decor)">' +
      '<div id="rc-ogrid" class="rc-ogrid"></div>' +
      '<div class="rc-ofoot"><span id="rc-ostat"></span>' +
      '<button type="button" id="rc-oundo" class="rc-obtn">Batalkan dekor terakhir</button></div>';
    document.body.appendChild(wrap);
    el = wrap;

    wrap.querySelector('.rc-oclose').addEventListener('click', close);
    wrap.querySelectorAll('.rc-otab').forEach((b) => b.addEventListener('click', () => {
      cat = b.dataset.cat;
      wrap.querySelectorAll('.rc-otab').forEach((x) => x.classList.toggle('is-on', x === b));
      render(true);
    }));
    wrap.querySelector('#rc-osearch').addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); render(); });
    wrap.querySelector('#rc-oundo').addEventListener('click', () => {
      const G = window.RC_GARDEN;
      const r = G && G.removeLastDecor ? G.removeLastDecor() : null;
      toast(r && r.ok ? 'Dekor dilepas: ' + pretty(r.removed) : 'Tidak ada dekor');
      if (r && r.ok) render(true);
    });
    wrap.querySelector('#rc-ogrid').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-cls]');
      if (!b) return;
      const item = all.find((c) => c.name === b.dataset.cls);
      if (item) buy(item);
    });
    return wrap;
  }

  function money(n) {
    return '🪙 ' + Number(n || 0).toLocaleString('id-ID');
  }

  function render(resetScroll) {
    const wrap = build();
    const grid = wrap.querySelector('#rc-ogrid');
    wrap.querySelector('#rc-ocoins').textContent = money(coins());
    const list = rows(cat).filter((c) => !q || c.name.toLowerCase().includes(q) || LABEL[c.tag].toLowerCase().includes(q));
    const scroll = resetScroll ? 0 : grid.scrollTop;
    grid.textContent = '';
    const frag = document.createDocumentFragment();
    for (const c of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rc-oitem';
      b.dataset.cls = c.name;
      b.title = c.name + ' · ' + LABEL[c.tag] + (c.frames > 1 ? ' · ' + c.frames + ' frame' : '');
      const nm = document.createElement('span');
      nm.className = 'rc-oname';
      nm.textContent = pretty(c.name);
      const pr = document.createElement('span');
      pr.className = 'rc-oprice';
      pr.textContent = (cat === 'tile' && window.RC_GARDEN && window.RC_GARDEN.tiles() === c.name) ? 'dipakai' : money(priceOf(c));
      b.append(nm, pr);
      frag.appendChild(b);
    }
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'rc-oempty';
      empty.textContent = all.length ? 'Tidak ada kelas cocok.' : 'Katalog belum termuat.';
      frag.appendChild(empty);
    }
    grid.appendChild(frag);
    grid.scrollTop = scroll;
    wrap.querySelector('#rc-ostat').textContent =
      list.length + ' / ' + rows(cat).length + ' kelas · ' + (window.RC_GARDEN ? window.RC_GARDEN.decor().length : 0) + ' dekor terpasang';
  }

  function openPanel() {
    load().then(() => {
      build().classList.add('is-open');
      open = true;
      render(true);
    });
  }
  function close() {
    open = false;
    if (el) el.classList.remove('is-open');
  }
  const toggle = () => (open ? close() : openPanel());

  function style() {
    if (document.getElementById('rc-ostyle')) return;
    const s = document.createElement('style');
    s.id = 'rc-ostyle';
    s.textContent = `
      .rc-opanel{position:fixed;right:18px;top:70px;bottom:18px;width:340px;max-width:92vw;z-index:60;
        display:none;flex-direction:column;background:#1e1a14f2;border:1px solid #6b5836;border-radius:14px;
        box-shadow:0 18px 50px #000a;color:#f3e8d2;font:13px/1.4 system-ui,sans-serif;overflow:hidden}
      .rc-opanel.is-open{display:flex}
      .rc-ohead{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#2a2318;border-bottom:1px solid #4c3f26}
      .rc-ohead b{font-size:14px;letter-spacing:.3px}
      .rc-ocoins{margin-left:auto;font-variant-numeric:tabular-nums;color:#ffd479}
      .rc-oclose{background:none;border:0;color:#d8c9a8;font-size:20px;line-height:1;cursor:pointer;padding:0 2px}
      .rc-otabs{display:flex;gap:6px;padding:8px 10px 0}
      .rc-otab{flex:1;padding:7px 6px;border-radius:8px;border:1px solid #4c3f26;background:#241e15;color:#d8c9a8;
        font-size:12px;cursor:pointer}
      .rc-otab.is-on{background:#5a4620;color:#ffe9b5;border-color:#8a6c33}
      .rc-osearch{margin:8px 10px;padding:8px 10px;border-radius:8px;border:1px solid #4c3f26;background:#161208;color:#f3e8d2}
      .rc-ogrid{flex:1;overflow:auto;padding:0 10px 8px;display:grid;grid-template-columns:1fr 1fr;gap:6px;align-content:start}
      .rc-oitem{display:flex;flex-direction:column;gap:2px;text-align:left;padding:7px 8px;border-radius:8px;
        border:1px solid #4c3f26;background:#241e15;color:#f3e8d2;cursor:pointer;min-height:44px}
      .rc-oitem:hover{background:#3a2f1c;border-color:#8a6c33}
      .rc-oname{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .rc-oprice{font-size:11px;color:#ffd479;font-variant-numeric:tabular-nums}
      .rc-oempty{grid-column:1/-1;padding:18px;text-align:center;color:#b8a888}
      .rc-ofoot{display:flex;align-items:center;gap:8px;padding:8px 10px;border-top:1px solid #4c3f26;background:#221c13}
      .rc-ofoot span{font-size:11px;color:#b8a888}
      .rc-obtn{margin-left:auto;padding:6px 9px;border-radius:8px;border:1px solid #6b5836;background:#2a2318;
        color:#f3d9a4;font-size:11px;cursor:pointer}
    `;
    document.head.appendChild(s);
  }

  style();
  window.RC_OUTDOOR_SHOP = {
    open: openPanel, close, toggle, isOpen: () => open, render,
    load, rows, all: () => all.slice(), priceOf, price: (cls) => {
      const c = all.find((x) => x.name === cls);
      return c ? priceOf(c) : null;
    }, cat: () => cat, setCat: (c) => { cat = c; render(true); },
  };
})();
