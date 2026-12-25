/* Challenge Mode — rekonstruksi scene yang di SWF asli benar-benar kosong.
 *
 * Bukti dari library.json asli (/Users/promac/Projects/rc-recon/remake/assets/game_asset):
 *   ChallengeModeScene (cid 723) = {"type":"sprite","frames":[[]]}  -> nol display object
 *   ChallengeLayout    (cid 722) = 20 instans ChallengePanel (cid 721, 80x80, 2 frame)
 *                                  bernama mc_challenge0..19
 *   HiredFriendPanel   (cid 1988) = satu-satunya isi: TextField cid 1987 "tf_name"
 *                                  (text:"" di SWF, diisi ActionScript saat runtime)
 *
 * Jadi scene ini dirakit dari aset yang ADA: sel challenge memakai ChallengePanel
 * pada matriks asli ChallengeLayout (bukan posisi karangan), dan nama friend
 * digambar lewat text layer (font asli) seperti kelas TextField lain.
 *
 * Butuh: app.js (host wasm + __rcAtlas), textlayer.js (RCTextLayer), data.js?v=20261225a (RRC).
 */
(() => {
  // Matriks asli ChallengeLayout.frames[0]: [nama instance, tx, ty]
  const SLOTS = [
    ['mc_challenge0', 60.0, -40.0], ['mc_challenge1', -40.5, -40.0],
    ['mc_challenge2', -140.0, -40.0], ['mc_challenge3', -240.0, -40.0],
    ['mc_challenge4', 160.0, -40.0], ['mc_challenge5', 260.0, -40.0],
    ['mc_challenge6', 60.0, 60.0], ['mc_challenge7', 60.35, 160.35],
    ['mc_challenge8', 59.35, 259.3], ['mc_challenge9', -40.0, 160.35],
    ['mc_challenge10', 60.0, -140.0], ['mc_challenge11', 59.35, -238.65],
    ['mc_challenge12', -40.65, -239.6], ['mc_challenge13', 160.0, -240.0],
    ['mc_challenge14', -38.65, -339.6], ['mc_challenge15', 160.35, -340.6],
    ['mc_challenge16', -39.65, -436.6], ['mc_challenge17', 160.35, -439.6],
    ['mc_challenge18', 58.35, -437.6], ['mc_challenge19', 60.35, -540.6],
  ];
  const PANEL = 'ChallengePanel';        // 80x80, bbox (-40,-40)-(40,40)
  const FRIENDS = 'FriendListPanel';     // 113.6x154, bbox (-52.9,-55.5)
  const PANEL_HALF = 40;
  const CFG = { scale: 0.9, title: 'CHALLENGE MODE' };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function when(fn, ms = 120000) {
    return new Promise((res, rej) => {
      const t0 = performance.now();
      (function poll() {
        let v = null;
        try { v = fn(); } catch (e) { v = null; }
        if (v) return res(v);
        if (performance.now() - t0 > ms) return rej(new Error('timeout wasm siap'));
        setTimeout(poll, 50);
      })();
    });
  }

  /* Satu kelas -> canvas RGBA, memakai jalur atlas yang sama dengan katalog.
   *
   * Translasi di grammar scene berlaku pada koordinat LOKAL kelas (bukan bbox
   * dinormalkan), jadi offset dihitung dari bbox hasil wasm (__rcBox), bukan
   * dari bbox Python di katalog — kalau tidak, tile-nya bisa keluar viewport.
   */
  function tileOf(key, frame, size) {
    const line = (tx, ty) => `${key};${tx.toFixed(2)};${ty.toFixed(2)};1;1;${frame}`;
    const bb = window.__rcBox(line(0, 0));
    if (!bb || !(bb[4] > 0)) return { cv: document.createElement('canvas'), ink: 0, tris: 0, bbox: bb };
    const [x0, y0, x1, y1, tris] = bb;
    const w = Math.max(1, Math.ceil(x1 - x0)), h = Math.max(1, Math.ceil(y1 - y0));
    if (w > size || h > size) throw new Error(`tile ${key} ${w}x${h} > atlas ${size}`);
    const px = window.__rcAtlas(line(-x0, -y0), size);
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    const img = g.createImageData(w, h);
    let ink = 0;
    for (let y = 0; y < h; y++) {
      const s0 = (y * size) * 4;
      img.data.set(px.subarray(s0, s0 + w * 4), y * w * 4);
      for (let x = 0; x < w; x++) if (px[s0 + x * 4 + 3] > 8) ink++;
    }
    g.putImageData(img, 0, 0);
    return { cv, ink, tris, bbox: [x0, y0, x1, y1], w, h };
  }

  async function main() {
    // halaman tanpa scene: `tris` tetap 0, jadi cukup atlas + stats siap
    await when(() => window.__rcAtlas && window.__rcStats);
    // font asli harus siap sebelum teks diukur/digambar
    try {
      await Promise.all([document.fonts.load('600 20px Huggable'), document.fonts.load('16px Huggable'),
        document.fonts.load('15px Arial'), document.fonts.ready]);
    } catch (e) { /* fallback font ok */ }

    const panel0 = tileOf(PANEL, 0, 160);
    const panel1 = tileOf(PANEL, 1, 160);
    const friends = tileOf(FRIENDS, 0, 256);

    const gl = document.getElementById('c');
    const ui = document.createElement('canvas');
    ui.id = 'ui';
    ui.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;cursor:pointer';
    gl.parentNode.appendChild(ui);
    const g = ui.getContext('2d');
    let W = 1, H = 1, DPR = 1;

    function size() {
      DPR = Math.min(2, devicePixelRatio || 1);
      W = innerWidth; H = innerHeight;
      ui.width = Math.round(W * DPR); ui.height = Math.round(H * DPR);
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    addEventListener('resize', size); size();

    const recs = (window.RRC && window.RRC.REC) || [];
    const S = { scroll: 0, drag: null, hover: -1, pick: 0, drawn: 0 };

    function bounds() {
      let y0 = 1e9, y1 = -1e9;
      for (const [, , y] of SLOTS) { y0 = Math.min(y0, y - PANEL_HALF); y1 = Math.max(y1, y + PANEL_HALF); }
      return { y0, y1 };
    }
    const B = bounds();

    function layout() {
      const s = CFG.scale;
      const totalH = (B.y1 - B.y0) * s;
      const viewH = H - 150;
      const maxScroll = Math.max(0, totalH - viewH);
      if (S.scroll < 0) S.scroll = 0;
      if (S.scroll > maxScroll) S.scroll = maxScroll;
      return { s, totalH, viewH, maxScroll };
    }

    function pos(slot, L) {
      const [, x, y] = slot;
      // pusatkan grid horizontal, geser vertikal sesuai scroll
      const cx = W * 0.42 + (x - (B.y0 > 0 ? 0 : 0)) * L.s;
      const cy = 120 + (y - B.y0) * L.s - S.scroll;
      return { cx, cy };
    }

    function draw() {
      const L = layout();
      g.clearRect(0, 0, W, H);
      // latar
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#16212c'); bg.addColorStop(1, '#0d131a');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);

      // judul — font asli Huggable
      const face = (window.RCTextLayer && window.RCTextLayer.faceOf('Fontdinerdotcom Huggable'))
        || "'Huggable', 'Trebuchet MS', sans-serif";
      g.fillStyle = '#f5c96b';
      g.font = `600 30px ${face}`;
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(CFG.title, 28, 46);
      g.font = `14px ${face}`;
      g.fillStyle = '#8fa3b8';
      g.fillText(`${SLOTS.length} slot · ChallengeLayout (cid 722)`, 30, 74);

      // 20 slot challenge — ChallengePanel asli = quad datar 80x80
      // (shape 719 #555555, frame 1 shape 720 #00ff00 = hit-area), jadi label
      // nomor + nama resep ditambahkan sebagai chrome UI, bukan aset.
      S.drawn = 0;
      SLOTS.forEach((slot, i) => {
        const { cx, cy } = pos(slot, L);
        const half = PANEL_HALF * L.s;
        if (cy + half < 90 || cy - half > H) return;
        g.drawImage(panel0.cv, cx - half, cy - half, half * 2, half * 2);
        S.drawn++;
        const hot = i === S.hover || i === S.pick;
        if (hot) {
          g.strokeStyle = i === S.pick ? '#7ee0a5' : '#f5c96b';
          g.lineWidth = 2;
          g.strokeRect(cx - half + 2, cy - half + 2, half * 2 - 4, half * 2 - 4);
        }
        g.fillStyle = hot ? '#10161e' : '#e8eef5';
        g.font = `bold ${Math.round(20 * L.s)}px ${face}`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(i + 1), cx, cy - 6 * L.s);
        const rec = recs.length ? recs[i % recs.length] : null;
        if (rec) {
          g.fillStyle = hot ? '#10161e' : '#dfe8f2';
          g.font = `${Math.round(13 * L.s)}px ${face}`;
          const nm = rec[0].replace(/&amp;/g, '&');
          g.fillText(nm.length > 14 ? nm.slice(0, 13) + '…' : nm, cx, cy + 14 * L.s);
        }
      });

      // HiredFriendPanel: wadah FriendListPanel + TextField tf_name (text layer)
      const fx = W - 250, fy = 150;
      g.drawImage(friends.cv, fx, fy, 114, 154);
      const name = S.friendName || 'Hired Friend';
      g.save();
      g.fillStyle = 'rgba(0,0,0,.28)';
      g.fillRect(fx + 14, fy + 120, 88, 20);
      g.font = `bold 15px Arial, Helvetica, sans-serif`;
      g.fillStyle = '#fff8e2'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(name, fx + 58, fy + 130, 84);
      g.restore();
      g.font = '11px system-ui, sans-serif'; g.fillStyle = '#7590a8'; g.textAlign = 'center';
      g.fillText('HiredFriendPanel', fx + 57, fy - 8);
      g.fillText('tf_name', fx + 57, fy + 168);

      // detail resep terpilih
      if (recs.length) {
        const r = recs[S.pick % recs.length];
        if (r) {
          g.textAlign = 'left';
          g.fillStyle = '#e6edf3'; g.font = `600 18px ${face}`;
          g.fillText(`${S.pick % recs.length + 1}. ${r[0]}`, 30, H - 96);
          g.font = '13px system-ui, sans-serif'; g.fillStyle = '#9fb3c8';
          const ings = (r[1] || []).map(([n, q]) => `${n} x${q}`).join('  ·  ');
          g.fillText(ings || 'tanpa bahan', 30, H - 70);
          g.fillText(`level resep ${r[2]}`, 30, H - 48);
        }
      }
      window.__challengeStats = {
        slots: SLOTS.length, drawn: S.drawn, pick: S.pick, hover: S.hover,
        panelInk: panel0.ink, panelHoverInk: panel1.ink, friendsInk: friends.ink,
        panelTris: panel0.tris, panelSize: [panel0.w, panel0.h], friendsTris: friends.tris,
        friendsSize: [friends.w, friends.h],
        friend: name, recipes: recs.length, scroll: Math.round(S.scroll),
        maxScroll: Math.round(L.maxScroll), ui: [ui.width, ui.height],
      };
      requestAnimationFrame(draw);
    }

    const hit = (mx, my) => {
      const L = layout();
      for (let i = 0; i < SLOTS.length; i++) {
        const { cx, cy } = pos(SLOTS[i], L);
        const half = PANEL_HALF * L.s;
        if (mx >= cx - half && mx <= cx + half && my >= cy - half && my <= cy + half) return i;
      }
      return -1;
    };
    ui.addEventListener('mousemove', (e) => {
      if (S.drag) { S.scroll -= e.movementY; }
      S.hover = hit(e.offsetX, e.offsetY);
      ui.style.cursor = S.hover >= 0 ? 'pointer' : (S.drag ? 'grabbing' : 'default');
    });
    ui.addEventListener('mousedown', (e) => { S.drag = { y: e.clientY }; });
    addEventListener('mouseup', () => { S.drag = null; });
    ui.addEventListener('click', (e) => {
      const i = hit(e.offsetX, e.offsetY);
      if (i >= 0) S.pick = i;
    });
    addEventListener('wheel', (e) => { S.scroll += e.deltaY; }, { passive: true });
    addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') S.scroll += 60;
      if (e.key === 'ArrowUp') S.scroll -= 60;
      if (e.key === 'ArrowRight') S.pick = (S.pick + 1) % SLOTS.length;
      if (e.key === 'ArrowLeft') S.pick = (S.pick + SLOTS.length - 1) % SLOTS.length;
    });

    draw();
    window.__challengeReady = true;
    window.__challengeSetFriend = (n) => { S.friendName = n; };
  }

  main().catch((e) => {
    window.__challengeError = String(e && e.message || e);
    console.error('challenge gagal:', e);
  });
})();
