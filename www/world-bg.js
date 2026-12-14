/* world-bg.js — lingkungan luar ruangan ala Restaurant City asli di belakang kanvas WebGL (#c).
 * Menggambar rumput hijau, trotoar bata pink, jalan raya, papan iklan "Ingredient sale!",
 * petak kebun berpagar di kanan-atas, pohon, kotak surat merah, dan pejalan kaki animasi
 * tersinkron 1:1 dengan kamera RCView.view ({x, y, s}).
 */
(() => {
  'use strict';

  const cv = document.createElement('canvas');
  cv.id = 'rc-world-bg';
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:0;pointer-events:none;display:block';

  function mountCanvas() {
    if (!document.body) return;
    const c = document.getElementById('c');
    if (c && c.parentNode) {
      c.style.position = 'relative';
      c.style.zIndex = '1';
      c.parentNode.insertBefore(cv, c);
    } else {
      document.body.prepend(cv);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountCanvas);
  else mountCanvas();

  const ctx = cv.getContext('2d');
  let W = 1, H = 1, DPR = 1;
  function resize() {
    DPR = Math.min(2, devicePixelRatio || 1);
    W = Math.max(1, innerWidth);
    H = Math.max(1, innerHeight);
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
  }
  addEventListener('resize', resize);
  resize();

  /* Konversi grid isometrik T(gx, gy) = ((gx-gy)*40, (gx+gy)*20) */
  const T = (gx, gy) => ({ x: (gx - gy) * 40, y: (gx + gy) * 20 });

  /* Pejalan kaki di trotoar kiri (gx < 0, sepanjang gy) */
  const PEDS = [
    { gy: 2.5, dir: 1, speed: 0.55, shirt: '#ffffff', hair: '#b8864b', skin: '#f3c69f', pants: '#3b4d63' },
    { gy: 7.2, dir: -1, speed: 0.42, shirt: '#2b2b2b', hair: '#f5f0dc', skin: '#f7d5b5', pants: '#222222' },
    { gy: 11.4, dir: 1, speed: 0.48, shirt: '#e85a71', hair: '#4a2c18', skin: '#eab990', pants: '#354b6e' },
  ];

  /* Hitbox klik di koordinat world (untuk billboard, kebun, kotak surat, papan sale) */
  const HITBOXES = [];

  function isoPoly(pts, fill, stroke, lw = 2) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }

  function drawTree(wx, wy, scale = 1) {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.scale(scale, scale);
    // bayangan
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath(); ctx.ellipse(0, 8, 42, 18, 0, 0, Math.PI * 2); ctx.fill();
    // batang
    ctx.fillStyle = '#7a4f2b';
    ctx.strokeStyle = '#4e3119';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-8, -32, 16, 40, 4);
    ctx.fill(); ctx.stroke();
    // tajuk daun
    const blobs = [[-22, -48, 26], [22, -46, 25], [0, -70, 32], [-12, -58, 26], [14, -56, 24]];
    ctx.fillStyle = '#5ca832';
    ctx.strokeStyle = '#3c731d';
    ctx.lineWidth = 3;
    for (const [bx, by, r] of blobs) {
      ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#6ec23d';
    for (const [bx, by, r] of blobs) {
      ctx.beginPath(); ctx.arc(bx - 2, by - 3, r * 0.78, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawRoadAndSidewalk() {
    // Trotoar bata pink di sepanjang sisi kiri ruangan (gx = -3.8 .. -0.8)
    const sw = [T(-3.8, -8), T(-0.8, -8), T(-0.8, 22), T(-3.8, 22)];
    isoPoly(sw, '#d89b94', '#b87b74', 2);

    // Garis ubin trotoar
    ctx.strokeStyle = 'rgba(130, 68, 62, 0.22)';
    ctx.lineWidth = 1.5;
    for (let gy = -7; gy <= 21; gy += 1.2) {
      const a = T(-3.8, gy), b = T(-0.8, gy);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }

    // Jalan aspal abu-abu di kiri trotoar (gx = -9.5 .. -3.8)
    const rd = [T(-9.5, -8), T(-3.8, -8), T(-3.8, 22), T(-9.5, 22)];
    isoPoly(rd, '#7c7e80', '#5a5c5e', 2);

    // Garis putus-putus jalan
    ctx.strokeStyle = '#d4d6d8';
    ctx.lineWidth = 4;
    ctx.setLineDash([22, 22]);
    const r0 = T(-6.6, -7), r1 = T(-6.6, 21);
    ctx.beginPath(); ctx.moveTo(r0.x, r0.y); ctx.lineTo(r1.x, r1.y); ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawBillboard() {
    // Papan iklan "Ingredient sale!" di trotoar kiri (sekitar gx=-3.0, gy=4.8)
    const p0 = T(-3.0, 6.8);
    const p1 = T(-3.0, 2.5);
    const h = 115;

    // Tiang penyangga
    ctx.strokeStyle = '#3f454b';
    ctx.lineWidth = 7;
    const m1 = { x: p0.x * 0.72 + p1.x * 0.28, y: p0.y * 0.72 + p1.y * 0.28 };
    const m2 = { x: p0.x * 0.28 + p1.x * 0.72, y: p0.y * 0.28 + p1.y * 0.72 };
    ctx.beginPath();
    ctx.moveTo(m1.x, m1.y); ctx.lineTo(m1.x, m1.y - 24);
    ctx.moveTo(m2.x, m2.y); ctx.lineTo(m2.x, m2.y - 24);
    ctx.stroke();

    // Bingkai papan
    const tl = { x: p1.x, y: p1.y - h - 18 };
    const tr = { x: p0.x, y: p0.y - h - 18 };
    const br = { x: p0.x, y: p0.y - 18 };
    const bl = { x: p1.x, y: p1.y - 18 };
    isoPoly([tl, tr, br, bl], '#2b3036', '#1b1f24', 5);

    // Layar biru di dalam papan (pakai transform skew isometrik)
    ctx.save();
    const dx = p1.x - p0.x, dy = p1.y - p0.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    ctx.transform(ux, uy, 0, 1, p0.x, p0.y - h - 14);
    const bw = len, bh = h - 8;

    const grad = ctx.createLinearGradient(0, 0, 0, bh);
    grad.addColorStop(0, '#5ec2f2');
    grad.addColorStop(1, '#3da1d6');
    ctx.fillStyle = grad;
    ctx.fillRect(6, 4, bw - 12, bh - 8);

    // Teks & ilustrasi
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1c4d6e';
    ctx.lineWidth = 3;
    ctx.font = 'bold 18px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeText('Ingredient sale!', bw / 2, 26);
    ctx.fillText('Ingredient sale!', bw / 2, 26);

    // Kotak kayu bahan
    ctx.fillStyle = '#c88b4b';
    ctx.strokeStyle = '#6b421b';
    ctx.lineWidth = 2;
    ctx.fillRect(bw / 2 - 22, 34, 44, 28);
    ctx.strokeRect(bw / 2 - 22, 34, 44, 28);
    // Sayuran di atas kotak
    ctx.fillStyle = '#65b832';
    ctx.beginPath(); ctx.arc(bw / 2 - 8, 34, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e84a3c';
    ctx.beginPath(); ctx.arc(bw / 2 + 8, 35, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f5c73d';
    ctx.beginPath(); ctx.arc(bw / 2, 31, 7, 0, Math.PI * 2); ctx.fill();

    // Teks bawah
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
    ctx.fillText('50% off on cash', bw / 2, bh - 22);
    ctx.fillText('ingredients!', bw / 2, bh - 8);
    ctx.restore();

    HITBOXES.push({
      id: 'billboard',
      label: 'Ingredient Sale!',
      x0: Math.min(tl.x, bl.x) - 10,
      y0: Math.min(tl.y, tr.y) - 10,
      x1: Math.max(tr.x, br.x) + 10,
      y1: Math.max(bl.y, br.y) + 10,
      act: () => { if (window.RC_SHOP) window.RC_SHOP.open(); }
    });
  }

  function drawGardenPlot() {
    // Petak kebun berpagar di kanan-atas ruangan (gx=11.2..16.5, gy=-3.2..2.8)
    const g0 = T(11.4, -2.5), g1 = T(16.4, -2.5), g2 = T(16.4, 2.5), g3 = T(11.4, 2.5);
    isoPoly([g0, g1, g2, g3], '#7a593b', '#e8e4dc', 5);

    // Bedengan tanah & tanaman
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const gx = 12.1 + c * 1.45, gy = -1.7 + r * 2.1;
        const b0 = T(gx, gy), b1 = T(gx + 1.1, gy), b2 = T(gx + 1.1, gy + 1.5), b3 = T(gx, gy + 1.5);
        isoPoly([b0, b1, b2, b3], '#634329', '#4f351f', 1.5);
        // tunas hijau
        for (let k = 0; k < 3; k++) {
          const sp = T(gx + 0.55, gy + 0.35 + k * 0.45);
          ctx.fillStyle = '#68b536';
          ctx.beginPath(); ctx.arc(sp.x - 4, sp.y - 3, 5, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(sp.x + 4, sp.y - 2, 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#84d448';
          ctx.beginPath(); ctx.arc(sp.x, sp.y - 6, 4.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // Pagar putih depan
    ctx.strokeStyle = '#f5f3ee';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(g3.x, g3.y - 6); ctx.lineTo(g2.x, g2.y - 6);
    ctx.lineTo(g1.x, g1.y - 6);
    ctx.stroke();

    HITBOXES.push({
      id: 'garden',
      label: 'Taman & Kebun',
      x0: Math.min(g0.x, g3.x),
      y0: Math.min(g0.y, g1.y) - 10,
      x1: Math.max(g1.x, g2.x),
      y1: Math.max(g2.y, g3.y) + 10,
      act: () => { if (window.RC_GARDEN && window.RC_GARDEN.toggleOutdoor) window.RC_GARDEN.toggleOutdoor(); }
    });
  }

  function drawMailboxAndSign() {
    // Kotak surat merah di depan kanan (sekitar gx=10.5, gy=7.5)
    const mb = T(10.6, 7.2);
    ctx.save();
    ctx.translate(mb.x, mb.y);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.beginPath(); ctx.ellipse(0, 4, 14, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(-3, -24, 6, 26);
    ctx.fillStyle = '#d12648';
    ctx.strokeStyle = '#751225';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-14, -44, 28, 22, [10, 10, 3, 3]); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillRect(-8, -36, 12, 7);
    ctx.restore();
    HITBOXES.push({
      id: 'mailbox',
      label: 'Kotak Surat',
      x0: mb.x - 18, y0: mb.y - 48, x1: mb.x + 18, y1: mb.y + 8,
      act: () => { if (window.RC_INBOX) window.RC_INBOX.open(); }
    });

    // Papan merah "ON SALE" di rumput depan-kiri (sekitar gx=1.5, gy=11.8)
    const sg = T(1.6, 11.7);
    ctx.save();
    ctx.translate(sg.x, sg.y);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.beginPath(); ctx.ellipse(0, 4, 16, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(-3, -22, 6, 24);
    ctx.fillStyle = '#c82828';
    ctx.strokeStyle = '#6b1414';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(-22, -46, 44, 28, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ON', 0, -34);
    ctx.fillText('SALE', 0, -23);
    ctx.restore();
    HITBOXES.push({
      id: 'onsale',
      label: 'On Sale!',
      x0: sg.x - 24, y0: sg.y - 48, x1: sg.x + 24, y1: sg.y + 8,
      act: () => { if (window.RC_SHOP) window.RC_SHOP.open(); }
    });
  }

  function drawPedestrians(dt) {
    for (const p of PEDS) {
      p.gy += p.dir * p.speed * dt;
      if (p.gy > 15) p.dir = -1;
      if (p.gy < -2) p.dir = 1;
      const pos = T(-2.1, p.gy);
      const bob = Math.abs(Math.sin(performance.now() * 0.006 + p.gy)) * 2.5;
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath(); ctx.ellipse(0, 2, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
      // kaki
      ctx.fillStyle = p.pants;
      ctx.fillRect(-5, -12 - bob * 0.3, 4, 12);
      ctx.fillRect(1, -12 + bob * 0.3, 4, 12);
      // badan
      ctx.fillStyle = p.shirt;
      ctx.strokeStyle = '#333'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(-8, -28 - bob, 16, 17, 4); ctx.fill(); ctx.stroke();
      // kepala
      ctx.fillStyle = p.skin;
      ctx.beginPath(); ctx.arc(0, -37 - bob, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // rambut
      ctx.fillStyle = p.hair;
      ctx.beginPath(); ctx.arc(0, -40 - bob, 10.2, Math.PI, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  let lastT = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    if (document.body.classList.contains('mode-outdoor')) {
      cv.style.display = 'none';
      return;
    }
    cv.style.display = 'block';

    // Rumput dasar mengisi seluruh layar
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const grass = ctx.createLinearGradient(0, 0, 0, H);
    grass.addColorStop(0, '#96cf4b');
    grass.addColorStop(1, '#82be38');
    ctx.fillStyle = grass;
    ctx.fillRect(0, 0, W, H);

    const RV = window.RCView && window.RCView.view;
    if (!RV) return;

    HITBOXES.length = 0;
    const vx = RV.x / DPR, vy = RV.y / DPR, vs = RV.s / DPR;
    ctx.save();
    ctx.translate(vx, vy);
    ctx.scale(vs, vs);

    drawRoadAndSidewalk();
    drawGardenPlot();
    drawBillboard();
    drawPedestrians(dt);
    drawMailboxAndSign();

    // Pohon di sekitar halaman
    drawTree(-390, 440, 1.15);
    drawTree(615, 345, 1.05);
    drawTree(220, -90, 0.85);

    ctx.restore();
  }
  requestAnimationFrame(frame);

  /* Klik objek luar ruangan (hanya jika bukan drag pan) */
  let downPos = null;
  window.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointerup', (e) => {
    if (!downPos) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist > 6) return;
    if (e.target && e.target.id !== 'c') return;
    if (document.body.classList.contains('mode-outdoor')) return;
    if (!window.RCView || !window.RCView.toWorld) return;
    const w = window.RCView.toWorld(e.clientX, e.clientY);
    for (const hb of HITBOXES) {
      if (w.x >= hb.x0 && w.x <= hb.x1 && w.y >= hb.y0 && w.y <= hb.y1) {
        hb.act();
        return;
      }
    }
  });
})();
