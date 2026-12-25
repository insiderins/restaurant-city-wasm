/* hud-tools.js — pintu fitur tambahan saat chrome CSS lama dimatikan.
 *
 * Kenapa ada: HUD asli (RoomUi, lihat orig-hud.js?v=20261225a) hanya punya 14 tombol.
 * Toolbar HTML lama dulu dibiarkan hidup sehingga menimpa sprite asli
 * (52.160 px^2 tumpang-tindih) dan membuat layar tampak bertumpuk. Sekarang
 * toolbar itu `display:none`; semua aksinya dipindah ke satu panel kecil yang
 * dibuka dari tab di pojok kanan bawah. Ikonnya tetap sprite ASLI
 * (assets/ui/*.png) yang dipakai toolbar lama, jadi tidak ada emoji/SVG
 * karangan baru.
 *
 * API: window.RC_HUD_TOOLS = { open, close, toggle, isOpen, items }
 * Escape menutup panel.
 */
(function () {
  'use strict';

  const GROUPS = [
    { title: 'Restoran', items: [
      { id: 'room-indoor', label: 'Restoran', fn: () => setMode('indoor') },
      { id: 'room-outdoor', label: 'Taman & Kebun', fn: () => setMode('outdoor') },
      { id: 'room-gshop', label: 'Toko Taman', fn: () => clickAct('__gshop') },
    ] },
    { title: 'Panel', items: [
      { id: 'menu', act: 'menu', label: 'Menu makanan' },
      { id: 'staff', act: 'staff', label: 'Pegawai' },
      { id: 'edit', act: 'edit', label: 'Dekorasi & furnitur' },
      { id: 'trade', act: 'trade', label: 'Trade bahan' },
      { id: 'foodking', act: 'foodking', label: 'Food King' },
      { id: 'sale', act: 'sale', label: 'Sale!' },
      { id: 'mail', act: 'mail', label: 'Surat & album' },
      { id: 'ribbon', act: 'ribbon', label: 'Pencapaian' },
      { id: 'perk', act: 'perk', label: 'Toko Perk' },
      { id: 'fx', act: 'fx', label: 'Efek & koleksi' },
      { id: 'look', act: 'look', label: 'Penampilan staf' },
      { id: 'camera', act: 'camera', label: 'Kamera' },
      { id: 'gallery', act: 'gallery', label: 'Galeri aset' },
      { id: 'uikit', act: 'uikit', label: 'UI Kit' },
    ] },
    { title: 'Sistem', items: [
      { id: 'sound', act: 'sound', label: 'Suara' },
      { id: 'music', act: 'music', label: 'Musik' },
      { id: 'quality', act: 'quality', label: 'Kualitas' },
      { id: 'fullscreen', act: 'fullscreen', label: 'Layar penuh' },
      { id: 'save', act: 'save', label: 'Simpan' },
    ] },
  ];

  function setMode(mode) {
    const g = window.RC_GARDEN;
    if (g && typeof g.setMode === 'function') { g.setMode(mode); return; }
    if (g && typeof g.enter === 'function') { g.enter(mode); return; }
  }

  function clickAct(act) {
    if (act === '__gshop') {
      const b = document.getElementById('rc-gshop');
      if (b) { b.click(); return; }
    }
    const b = document.querySelector('[data-act="' + act + '"]');
    if (b) b.click();
  }

  function iconFor(act) {
    const b = document.querySelector('[data-act="' + act + '"] img');
    return b ? b.getAttribute('src') : null;
  }

  const root = document.createElement('div');
  root.id = 'rc-tools';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Alat tambahan');

  const css = document.createElement('style');
  css.id = 'rc-tools-css';
  css.textContent = `
  #rc-tools-tab{position:fixed;right:10px;bottom:10px;z-index:45;width:34px;height:34px;
    padding:0;border:0;border-radius:50%;cursor:pointer;opacity:.62;
    background:radial-gradient(circle at 50% 35%,#4a7fa8,#1d3346 70%);
    box-shadow:0 2px 0 #0c1620,0 0 0 2px #9fd8ff44;display:flex;align-items:center;
    justify-content:center;transition:opacity .15s,transform .15s}
  #rc-tools-tab img{width:20px;height:20px;filter:brightness(1.35) saturate(.6)}
  #rc-tools-tab:hover{opacity:1;transform:translateY(-1px)}
  #rc-tools-tab.on{opacity:1}
  body.rc-chrome-dev #rc-tools-tab{display:none}
  #rc-tools{position:fixed;right:10px;bottom:52px;z-index:46;width:min(330px,88vw);
    max-height:66vh;overflow:auto;padding:10px;border-radius:12px;
    background:linear-gradient(#152a3c,#0c1a26);
    box-shadow:0 10px 26px #000a,inset 0 0 0 2px #6cc3ff33;
    font-family:"Trebuchet MS",Verdana,sans-serif;color:#eaf6ff;
    -webkit-overflow-scrolling:touch}
  #rc-tools h4{margin:2px 0 6px;font-size:11px;letter-spacing:1.4px;
    text-transform:uppercase;color:#8fd0ff;opacity:.85}
  #rc-tools .rc-tools-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));
    gap:6px;margin-bottom:10px}
  #rc-tools button.rc-tools-item{display:flex;align-items:center;gap:8px;min-width:0;
    padding:7px 8px;border:0;border-radius:8px;cursor:pointer;text-align:left;
    background:#ffffff10;color:#eaf6ff;font:600 12px/1.25 "Trebuchet MS",Verdana,sans-serif}
  #rc-tools button.rc-tools-item:hover{background:#9fd8ff26}
  #rc-tools button.rc-tools-item:active{transform:translateY(1px)}
  #rc-tools img{width:24px;height:24px;flex:0 0 auto;image-rendering:auto}
  #rc-tools .rc-tools-item span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #rc-tools .rc-tools-empty{font-size:12px;opacity:.6}
  `;

  let built = false;
  const buttons = [];

  function build() {
    if (built) return;
    built = true;
    document.head.appendChild(css);

    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = 'rc-tools-tab';
    tab.title = 'Alat tambahan (Esc untuk menutup)';
    tab.setAttribute('aria-label', 'Alat tambahan');
    const arrow = document.createElement('img');
    arrow.src = 'assets/ui/Arrow.png';
    arrow.alt = '';
    arrow.draggable = false;
    tab.appendChild(arrow);
    tab.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
    document.body.appendChild(tab);
    root.tab = tab;

    for (const g of GROUPS) {
      const h = document.createElement('h4');
      h.textContent = g.title;
      root.appendChild(h);
      const grid = document.createElement('div');
      grid.className = 'rc-tools-grid';
      for (const it of g.items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rc-tools-item';
        b.dataset.id = it.id;
        const src = it.act ? iconFor(it.act) : null;
        if (src) {
          const img = document.createElement('img');
          img.src = src;
          img.alt = '';
          img.draggable = false;
          b.appendChild(img);
        }
        const lab = document.createElement('span');
        lab.textContent = it.label;
        b.appendChild(lab);
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          try {
            if (it.fn) it.fn(); else clickAct(it.act);
          } catch (err) { /* tombol mati: jangan pecah halaman */ }
          close();
        });
        grid.appendChild(b);
        buttons.push(b);
      }
      root.appendChild(grid);
    }
    document.body.appendChild(root);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen()) close();
    });
    document.addEventListener('pointerdown', (e) => {
      if (!isOpen()) return;
      if (root.contains(e.target) || (root.tab && root.tab.contains(e.target))) return;
      close();
    });
  }

  const isOpen = () => !root.hidden && root.isConnected;
  function open() {
    build();
    root.hidden = false;
    if (root.tab) root.tab.classList.add('on');
    document.body.classList.add('rc-tools-open');
    return true;
  }
  function close() {
    root.hidden = true;
    if (root.tab) root.tab.classList.remove('on');
    document.body.classList.remove('rc-tools-open');
    return false;
  }
  const toggle = () => (isOpen() ? close() : open());

  window.RC_HUD_TOOLS = {
    open, close, toggle, isOpen,
    items: () => { build(); return buttons.map((b) => ({ id: b.dataset.id, label: b.textContent.trim() })); },
    click: (id) => {
      build();
      const b = buttons.find((x) => x.dataset.id === id);
      if (!b) return false;
      b.click();
      return true;
    },
  };
})();
