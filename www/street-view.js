/* street-view.js — layar "Street View" ala Restaurant City asli (1000438822.jpg).
 * Menampilkan langit biru, siluet kota & bianglala, trotoar, restoran tetangga,
 * papan iklan Food King, kartu peringkat atas, dan bar teman di bawah.
 * API: window.RC_STREET = { open, close, toggle, isOpen }
 */
(() => {
  'use strict';

  let root = null, cv = null, ctx = null, openState = false, raf = 0, page = 0;

  const FRIENDS = [
    { rank: 1, name: 'Sataa_Andagii', rest: 'OSAKER', lv: 42, gp: 1369976, color: '#e85a71', roof: '#8b4a2b' },
    { rank: 2, name: 'RUBENSB', rest: 'LA CARLITA', lv: 40, gp: 1221097, color: '#f4c742', roof: '#c45b28' },
    { rank: 3, name: 'Sarbosa', rest: 'Sarbosa', lv: 33, gp: 640702, color: '#9b59b6', roof: '#5d4a66' },
    { rank: 4, name: 'Infinite', rest: 'Galadia', lv: 33, gp: 631448, color: '#e74c3c', roof: '#7a2c2c' },
    { rank: 5, name: 'agustinap', rest: 'agustinap', lv: 33, gp: 596104, color: '#39a9db', roof: '#2d6a8e' },
    { rank: 6, name: 'Xanandra', rest: 'Xanandra', lv: 31, gp: 468573, color: '#6ec23d', roof: '#3e7321' },
    { rank: 7, name: 'anahel', rest: "Taylor's Version", lv: 31, gp: 445796, color: '#f39c12', roof: '#996008' },
  ];

  const WALKERS = Array.from({ length: 8 }, (_, i) => ({
    x: 80 + i * 150,
    dir: i % 2 === 0 ? 1 : -1,
    speed: 26 + (i % 3) * 12,
    shirt: ['#e85a71', '#5aa8e8', '#72c949', '#f4c742', '#9b59b6', '#ffffff'][i % 6],
    hair: ['#3b2a1e', '#b8864b', '#f5f0dc', '#222'][i % 4],
  }));

  const css = document.createElement('style');
  css.id = 'rc-street-style';
  css.textContent = `
  #rc-street{position:fixed;inset:0;z-index:52;display:none;flex-direction:column;justify-content:space-between;font-family:var(--rc-hfont,"Trebuchet MS",sans-serif);user-select:none}
  #rc-street.on{display:flex}
  #rc-street-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
  .rc-st-top{position:relative;z-index:2;display:flex;align-items:flex-start;gap:18px;padding:12px 16px}
  .rc-st-pcard{
    display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.18);backdrop-filter:blur(2px);
    padding:4px 10px 4px 4px;border-radius:10px;
  }
  .rc-st-pframe{position:relative;width:54px;height:54px;background:#fff;border:3px solid #969a9e;border-radius:4px;display:grid;place-items:center;font-size:28px}
  .rc-st-rank{position:absolute;left:-8px;top:-8px;font-size:20px;color:#fff;text-shadow:var(--rc-hstroke)}
  .rc-st-pmeta{display:flex;flex-direction:column;gap:2px}
  .rc-st-pmeta b{font-size:13px;color:#fff;text-shadow:var(--rc-hstroke)}
  .rc-st-pmeta span{font-size:12px;color:#ffcf5c;text-shadow:var(--rc-hstroke)}

  .rc-st-bot{position:relative;z-index:2;width:min(760px,calc(100vw - 24px));margin:0 auto 10px}
  .rc-st-acts{display:flex;align-items:flex-end;gap:12px;padding:0 12px;margin-bottom:-10px;position:relative;z-index:3}
  .rc-st-act{
    width:46px;height:46px;border:0;background:none;cursor:pointer;padding:0;
    filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));transition:transform .12s;font-size:30px;display:grid;place-items:center;
  }
  .rc-st-act:hover{transform:translateY(-3px) scale(1.08)}
  .rc-st-act img{width:100%;height:100%;object-fit:contain}

  .rc-st-dock{
    background:linear-gradient(180deg,#ffffff 0%,#ece9ec 100%);
    border:3px solid #a6abae;border-radius:18px;box-shadow:inset 0 2px 0 #fff,0 6px 18px rgba(0,0,0,.28);
    padding:14px 10px 10px;display:flex;align-items:center;gap:8px;
  }
  .rc-st-nav{flex:none;width:30px;height:86px;border-radius:8px;border:2px solid #9c6a09;background:linear-gradient(#f5c73d,#e39b14);cursor:pointer;display:grid;place-items:center}
  .rc-st-friends{flex:1;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
  @media (max-width:740px){.rc-st-friends{grid-template-columns:repeat(4,minmax(0,1fr))}}
  .rc-st-fcard{
    border-radius:8px;border:2px solid #a0a4a8;background:linear-gradient(#fafafa,#e2e4e7);
    padding:4px 3px;display:flex;flex-direction:column;align-items:center;gap:2px;cursor:pointer;text-align:center;
    transition:transform .1s,border-color .1s;
  }
  .rc-st-fcard:hover{transform:translateY(-2px);border-color:#f0a518}
  .rc-st-frest{font-size:9px;color:#4a3822;background:#fff;border:1px solid #c5c0b5;border-radius:4px;padding:1px 4px;width:92%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .rc-st-fbox{position:relative;width:44px;height:40px;background:#fff;border:2px solid #8c9094;border-radius:4px;display:grid;place-items:center;font-size:22px}
  .rc-st-frank{position:absolute;top:-5px;left:50%;transform:translateX(-50%);font-size:15px;color:#fff;text-shadow:var(--rc-hstroke)}
  .rc-st-flv{position:absolute;right:-5px;bottom:-3px;background:#ffcf5c;border:1.5px solid #3b2a1e;border-radius:99px;font-size:10px;padding:0 4px;color:#fff;text-shadow:var(--rc-hstroke)}
  .rc-st-fname{font-size:10px;color:#fff;text-shadow:var(--rc-hstroke);width:95%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .rc-st-fgp{font-size:10px;color:#fff;text-shadow:var(--rc-hstroke)}
  `;

  function drawScene(now) {
    if (!openState || !cv || !ctx) return;
    raf = requestAnimationFrame(drawScene);

    const w = cv.width = innerWidth;
    const h = cv.height = innerHeight;
    const roadY = Math.round(h * 0.62);

    // Langit biru
    const sky = ctx.createLinearGradient(0, 0, 0, roadY);
    sky.addColorStop(0, '#3a95d9');
    sky.addColorStop(1, '#7bc2f5');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, roadY);

    // Awan putih
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (let cx = 60; cx < w + 120; cx += 190) {
      ctx.beginPath();
      ctx.arc(cx, roadY - 75, 48, 0, Math.PI * 2);
      ctx.arc(cx + 50, roadY - 88, 56, 0, Math.PI * 2);
      ctx.arc(cx + 105, roadY - 72, 44, 0, Math.PI * 2);
      ctx.fill();
    }

    // Siluet kota + Bianglala
    ctx.fillStyle = '#5da4d6';
    const bHeights = [90, 140, 110, 175, 95, 130, 160, 105, 150, 120];
    for (let bx = 0, i = 0; bx < w; bx += 54, i++) {
      const bh = bHeights[i % bHeights.length];
      ctx.fillRect(bx, roadY - bh - 36, 48, bh + 36);
    }
    // Bianglala
    ctx.strokeStyle = '#5da4d6';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(w * 0.31, roadY - 96, 44, 0, Math.PI * 2); ctx.stroke();

    // Trotoar pink & Jalan raya abu-abu
    ctx.fillStyle = '#d9a19a';
    ctx.fillRect(0, roadY - 26, w, 34);
    ctx.fillStyle = '#8b8d90';
    ctx.fillRect(0, roadY + 8, w, h - roadY);
    ctx.fillStyle = '#5c5e61';
    ctx.fillRect(0, roadY + 8, w, 5);

    // Bangunan Restoran Tetangga
    const buildings = [
      { x: w * 0.13, w: 205, name: 'chunky.butter', wall: '#d9c5b2', roof: '#8f4739' },
      { x: w * 0.45, w: 215, name: 'Aroma', wall: '#d4b483', roof: '#7a5234' },
    ];
    for (const b of buildings) {
      const by = roadY - 122;
      // atap
      ctx.fillStyle = b.roof;
      ctx.strokeStyle = '#3b2a1e'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(b.x - 10, by + 32); ctx.lineTo(b.x + 18, by); ctx.lineTo(b.x + b.w - 18, by); ctx.lineTo(b.x + b.w + 10, by + 32);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // dinding
      ctx.fillStyle = b.wall;
      ctx.fillRect(b.x, by + 32, b.w, 86);
      ctx.strokeRect(b.x, by + 32, b.w, 86);
      // papan nama
      ctx.fillStyle = '#f5e2ba';
      ctx.fillRect(b.x + b.w / 2 - 48, by + 8, 96, 20);
      ctx.strokeRect(b.x + b.w / 2 - 48, by + 8, 96, 20);
      ctx.fillStyle = '#3b2a1e'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(b.name, b.x + b.w / 2, by + 22);
      // pintu & jendela
      ctx.fillStyle = '#fff';
      ctx.fillRect(b.x + b.w / 2 - 16, by + 56, 32, 62);
      ctx.strokeRect(b.x + b.w / 2 - 16, by + 56, 32, 62);
      ctx.fillStyle = '#bfe3f7';
      ctx.fillRect(b.x + 22, by + 56, 36, 32); ctx.strokeRect(b.x + 22, by + 56, 36, 32);
      ctx.fillRect(b.x + b.w - 58, by + 56, 36, 32); ctx.strokeRect(b.x + b.w - 58, by + 56, 36, 32);
    }

    // Billboard Food King di kanan
    const fx = w * 0.77, fy = roadY - 148;
    ctx.fillStyle = '#2b3036';
    ctx.fillRect(fx, fy, 200, 118);
    ctx.fillStyle = '#47b8f0';
    ctx.fillRect(fx + 6, fy + 6, 188, 106);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Food King', fx + 100, fy + 82);
    ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffeb70';
    ctx.fillText('Loves to share!', fx + 100, fy + 102);
    // Food King karakter
    ctx.fillStyle = '#6f2da8'; ctx.strokeStyle = '#3b2a1e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(fx + 76, fy + 44, 48, 30, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(fx + 100, fy + 32, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6d0a6'; ctx.beginPath(); ctx.arc(fx + 100, fy + 34, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(fx + 88, fy + 22); ctx.lineTo(fx + 93, fy + 10); ctx.lineTo(fx + 100, fy + 18); ctx.lineTo(fx + 107, fy + 10); ctx.lineTo(fx + 112, fy + 22); ctx.closePath(); ctx.fill(); ctx.stroke();

    // Pejalan kaki
    const t = now * 0.001;
    for (const p of WALKERS) {
      const px = ((p.x + t * p.speed * p.dir) % (w + 60) + (w + 60)) % (w + 60) - 30;
      const py = roadY - 4;
      const bob = Math.abs(Math.sin(t * 6 + p.x)) * 2;
      ctx.fillStyle = p.shirt;
      ctx.strokeStyle = '#333'; ctx.lineWidth = 1.5;
      ctx.fillRect(px - 7, py - 24 - bob, 14, 16);
      ctx.strokeRect(px - 7, py - 24 - bob, 14, 16);
      ctx.fillStyle = '#f6d0a6';
      ctx.beginPath(); ctx.arc(px, py - 32 - bob, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = p.hair;
      ctx.beginPath(); ctx.arc(px, py - 35 - bob, 9, Math.PI, Math.PI * 2); ctx.fill();
    }
  }

  function build() {
    if (root) return;
    document.head.appendChild(css);
    root = document.createElement('div');
    root.id = 'rc-street';
    root.innerHTML = `
      <canvas id="rc-street-cv"></canvas>
      <div class="rc-st-top">
        <div class="rc-st-pcard">
          <div class="rc-st-pframe">🧑<span class="rc-st-rank">52</span></div>
          <div class="rc-st-pmeta"><b>chunky.butter</b><span>★ Lv 7 · 2979</span></div>
        </div>
        <div class="rc-st-pcard">
          <div class="rc-st-pframe">🧑‍🍳<span class="rc-st-rank">51</span></div>
          <div class="rc-st-pmeta"><b id="st-myname">insider</b><span id="st-myinfo">★ Lv 1 · 0</span></div>
        </div>
      </div>
      <div class="rc-st-bot">
        <div class="rc-st-acts">
          <button type="button" class="rc-st-act" id="st-home" title="Kembali ke Restoran">🏠</button>
          <button type="button" class="rc-st-act" id="st-garden" title="Taman & Kebun">🌻</button>
          <button type="button" class="rc-st-act" id="st-visit" title="Kunjungi">👥</button><button type="button" class="rc-st-act" id="st-staff" title="Pegawai">🧑‍🍳</button><button type="button" class="rc-st-act" id="st-mail" title="Kotak Surat"><svg viewBox="0 0 46 38"><rect x="4" y="6" width="38" height="26" rx="4" fill="#fff7e0" stroke="#3b2a1e" stroke-width="2.2"/><path d="M5 8l18 14L41 8" fill="none" stroke="#3b2a1e" stroke-width="2.2" stroke-linejoin="round"/></svg></button>
          <button type="button" class="rc-st-act" id="st-cam" title="Kamera"><img src="assets/ui/ButtonRoomPhoto.png" alt="Kamera"></button>
        </div>
        <div class="rc-st-dock">
          <button type="button" class="rc-st-nav" id="st-prev"><img src="assets/ui/Arrow.png" width="16" alt="<"></button>
          <div class="rc-st-friends">
            ${FRIENDS.map(f => `
              <div class="rc-st-fcard" data-rank="${f.rank}">
                <div class="rc-st-frest">${f.rest}</div>
                <div class="rc-st-fbox">🧑<span class="rc-st-frank">${f.rank}</span><span class="rc-st-flv">${f.lv}</span></div>
                <div class="rc-st-fname">${f.name}</div>
                <div class="rc-st-fgp">${f.gp}</div>
              </div>
            `).join('')}
          </div>
          <button type="button" class="rc-st-nav" id="st-next"><img src="assets/ui/ArrowRight.png" width="16" alt=">"></button>
        </div>
      </div>
    `;
    document.body.appendChild(root);
    cv = root.querySelector('#rc-street-cv');
    ctx = cv.getContext('2d');

    root.querySelector('#st-home').addEventListener('click', close);
    root.querySelector('#st-garden').addEventListener('click', () => {
      close();
      window.RC_GARDEN && window.RC_GARDEN.toggleOutdoor && window.RC_GARDEN.toggleOutdoor();
    });
    root.querySelector('#st-mail').addEventListener('click', () => {
      window.RC_INBOX && window.RC_INBOX.open && window.RC_INBOX.open();
    });
    root.querySelector('#st-cam').addEventListener('click', () => {
      window.RC_PHOTO && window.RC_PHOTO.open && window.RC_PHOTO.open();
    });
    root.querySelectorAll('.rc-st-fcard').forEach(c => {
      c.addEventListener('click', () => {
        const f = FRIENDS.find(v => v.rank === Number(c.dataset.rank));
        if (f) window.RC_PANEL_KIT?.toast?.(`Mengunjungi ${f.rest} (${f.name})!`);
      });
    });
  }

  function open() {
    build();
    const s = window.RC_SIM && window.RC_SIM.sim && window.RC_SIM.sim.state;
    if (s) {
      const info = root.querySelector('#st-myinfo');
      if (info) info.textContent = `★ Lv ${s.level || 1} · ${Math.round(s.points || 0)}`;
    }
    openState = true;
    root.classList.add('on');
    raf = requestAnimationFrame(drawScene);
  }
  function close() {
    openState = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (root) root.classList.remove('on');
  }
  function toggle() { openState ? close() : open(); }

  window.RC_STREET = { open, close, toggle, isOpen: () => openState };
})();
