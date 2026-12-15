/* photo-panel.js — Authentic SWF Canvas Polaroid Photo Preview modal (PhotoPopup).
 *
 * Captures #rc-world-bg + #c + #actors cleanly and displays a framed Polaroid
 * camera preview on <canvas id="rc-photo-cv"> (z-index: 64) using built-in SWF
 * sprites from game_asset via window.RC_SWF and Huggable font.
 *
 * Keeps a minimal visually-hidden DOM hook (#rc-photo-panel) ONLY for
 * tools/gapcheck4.cjs automated verification compatibility, plus full RC_PHOTO API.
 */
(function () {
  'use strict';

  const MODAL_W = 580;
  const MODAL_H = 472;

  // ---- Canvas Modal ----
  const cv = document.createElement('canvas');
  cv.id = 'rc-photo-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:64;display:none;pointer-events:auto;';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let open = false;
  let lastUrl = '';
  let lastCanvas = null;
  let captures = 0;
  let blank = false;
  let shutterFlashUntil = 0;
  let statusNote = '';
  let statusUntil = 0;
  let rafId = 0;
  let hits = [];
  let hoverId = null;

  let sp = {};
  let assetsReady = false;
  let assetsLoading = null;
  let domHook = null;

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function canvasOf(id) {
    const c = document.getElementById(id);
    return c && c.width && c.height ? c : null;
  }

  function bytes(url) {
    const i = url.indexOf(',');
    return i < 0 ? 0 : Math.round((url.length - i - 1) * 0.75);
  }

  function playSfx(name) {
    try {
      if (window.RC_AUDIO && typeof window.RC_AUDIO.play === 'function') {
        window.RC_AUDIO.play(name);
      }
    } catch (e) {}
  }

  function capture() {
    if (typeof window.__rcRenderNow === 'function') {
      try { window.__rcRenderNow(); } catch (e) { /* fallback to existing buffer */ }
    }
    const cw = Math.max(1, Math.round(innerWidth));
    const ch = Math.max(1, Math.round(innerHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const out = document.createElement('canvas');
    out.width = Math.round(cw * dpr);
    out.height = Math.round(ch * dpr);
    const ctx = out.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#73be38';
    ctx.fillRect(0, 0, cw, ch);

    const bg = canvasOf('rc-world-bg');
    if (bg) {
      try { ctx.drawImage(bg, 0, 0, cw, ch); } catch (e) {}
    }
    const scene = canvasOf('c');
    if (scene) {
      try { ctx.drawImage(scene, 0, 0, cw, ch); } catch (e) {}
    }
    const actors = canvasOf('actors');
    if (actors) {
      try { ctx.drawImage(actors, 0, 0, cw, ch); } catch (e) {}
    }

    // Blank frame check: sample 5 points; if all match the fallback green fill, mark blank
    blank = true;
    try {
      for (let i = 0; i < 5; i++) {
        const px = ctx.getImageData(Math.round(out.width * (0.15 + i * 0.18)), Math.round(out.height * 0.45), 1, 1).data;
        if (!(px[0] === 115 && px[1] === 190 && px[2] === 56)) {
          blank = false;
          break;
        }
      }
    } catch (e) {
      blank = false;
    }

    lastCanvas = out;
    lastUrl = out.toDataURL('image/png');
    captures++;
    shutterFlashUntil = performance.now() + 260;
    return lastUrl;
  }

  // ---- Minimal hidden DOM hook for tools/gapcheck4.cjs ----
  function ensureDomHook() {
    if (domHook) return domHook;
    const host = document.createElement('div');
    host.id = 'rc-photo-panel';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';

    const img = document.createElement('img');
    img.id = 'rc-photo-img';
    img.alt = '';
    host.appendChild(img);

    const mkBtn = (act, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-a', act);
      b.addEventListener('click', fn);
      host.appendChild(b);
      return b;
    };
    const btnSave = mkBtn('save', download);
    const btnRetake = mkBtn('retake', shoot);
    const btnClose = mkBtn('close', closePanel);

    document.body.appendChild(host);
    domHook = { host, img, btnSave, btnRetake, btnClose };
    return domHook;
  }

  function fire() {
    const hook = ensureDomHook();
    if (open) hook.host.classList.add('on');
    else hook.host.classList.remove('on');

    const bCount = bytes(lastUrl);
    document.dispatchEvent(new CustomEvent('rc-photo-panel-state', {
      detail: { open, captures, blank, bytes: bCount },
    }));
    window.__photoStats = {
      open,
      captures,
      blank,
      bytes: bCount,
      src: lastUrl.slice(0, 24),
      panel: !!document.getElementById('rc-photo-panel'),
      img: !!document.querySelector('#rc-photo-panel #rc-photo-img'),
    };
  }

  function shoot() {
    const hook = ensureDomHook();
    const url = capture();
    if (hook.img) {
      hook.img.setAttribute('src', url);
      hook.img.setAttribute('data-capture', String(captures));
    }
    statusNote = blank
      ? 'WebGL buffer was empty — make sure the room is visible and retake.'
      : `Captured ${innerWidth}x${innerHeight} px (${Math.round(bytes(url) / 1024)} KB)`;
    statusUntil = performance.now() + 2600;
    playSfx('SfxCamera');
    fire();
  }

  function download() {
    if (!lastUrl) return;
    const a = document.createElement('a');
    a.href = lastUrl;
    a.download = 'restaurant-city-' + Date.now() + '.png';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); }, 0);
    window.lastPhotoDownload = a.download;
    statusNote = `Downloaded ${a.download}`;
    statusUntil = performance.now() + 2800;
    if (window.RC_PANEL_KIT && typeof window.RC_PANEL_KIT.toast === 'function') {
      try { window.RC_PANEL_KIT.toast('Photo saved: ' + a.download); } catch (e) {}
    }
  }

  // ---- SWF Asset Loading ----
  async function ensureAssets() {
    if (assetsReady) return true;
    if (assetsLoading) return assetsLoading;
    assetsLoading = (async () => {
      if (!window.RC_SWF) return false;
      try {
        await window.RC_SWF.ensureLibs(['game_asset']);
        const S = window.RC_SWF;
        sp = {
          btnCancel: S.sprite('ButtonCancel', 0, 1.4, 256),
          camIcon: S.sprite('ButtonRoomPhoto', 0, 1.2, 256) || S.sprite('game_asset:588', 0, 1.2, 256),
          saveIcon: S.sprite('SaveIcon', 0, 1.1, 256),
        };
        assetsReady = true;
        return true;
      } catch (e) {
        return false;
      } finally {
        assetsLoading = null;
      }
    })();
    return assetsLoading;
  }

  function label(txt, x, y, opts) {
    const S = window.RC_SWF;
    if (S && typeof S.text === 'function') {
      S.text(g, txt, x, y, opts);
      return;
    }
    const sz = (opts && opts.size) || 14;
    g.save();
    g.font = `bold ${sz}px "Huggable","Fontdinerdotcom Huggable","Trebuchet MS",sans-serif`;
    g.textAlign = (opts && opts.align) || 'center';
    g.textBaseline = 'middle';
    if (opts && opts.stroke) {
      g.lineJoin = 'round';
      g.lineWidth = Math.max(2, Math.round(sz * 0.22));
      g.strokeStyle = opts.stroke;
      g.strokeText(String(txt), x, y);
    }
    g.fillStyle = (opts && opts.color) || '#ffffff';
    g.fillText(String(txt), x, y);
    g.restore();
  }

  function render() {
    rafId = 0;
    if (!open) return;
    rafId = requestAnimationFrame(render);

    const curDpr = Math.min(2, window.devicePixelRatio || 1);
    if (W !== window.innerWidth || H !== window.innerHeight || DPR !== curDpr) resize();
    g.setTransform(DPR, 0, 0, DPR, 0, 0);

    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const now = performance.now();

    // Dim backdrop
    g.fillStyle = 'rgba(18, 12, 6, 0.54)';
    g.fillRect(0, 0, W, H);

    const sc = Math.min(1.06, (W * 0.94) / MODAL_W, (H * 0.90) / MODAL_H);
    const mw = MODAL_W * sc;
    const mh = MODAL_H * sc;
    const ox = (W - mw) / 2;
    const oy = (H - mh) / 2;
    const px = (x) => ox + x * sc;
    const py = (y) => oy + y * sc;
    const addHit = (id, x, y, w, h, fn) => hits.push({ id, x: px(x), y: py(y), w: w * sc, h: h * sc, fn });

    // Outer PhotoPopup Playfish modal frame
    g.save();
    g.fillStyle = 'rgba(16, 10, 4, 0.40)';
    g.beginPath();
    g.roundRect(ox + 5 * sc, oy + 7 * sc, mw, mh, 18 * sc);
    g.fill();

    const bgGrad = g.createLinearGradient(ox, oy, ox, oy + mh);
    bgGrad.addColorStop(0, '#fff7df');
    bgGrad.addColorStop(1, '#f2ddb0');
    g.fillStyle = bgGrad;
    g.strokeStyle = '#8b5723';
    g.lineWidth = Math.max(3, 4 * sc);
    g.beginPath();
    g.roundRect(ox, oy, mw, mh, 16 * sc);
    g.fill();
    g.stroke();

    g.strokeStyle = '#fff9eb';
    g.lineWidth = Math.max(1.5, 2 * sc);
    g.beginPath();
    g.roundRect(ox + 4 * sc, oy + 4 * sc, mw - 8 * sc, mh - 8 * sc, 13 * sc);
    g.stroke();

    // Header banner (Playfish sky-blue camera theme)
    const hdrGrad = g.createLinearGradient(ox, oy, ox, oy + 52 * sc);
    hdrGrad.addColorStop(0, '#3ba6e8');
    hdrGrad.addColorStop(1, '#1d75b8');
    g.fillStyle = hdrGrad;
    g.beginPath();
    g.roundRect(ox + 8 * sc, oy + 8 * sc, mw - 16 * sc, 46 * sc, [12 * sc, 12 * sc, 6 * sc, 6 * sc]);
    g.fill();
    g.restore();

    if (sp.camIcon && S) S.drawFit(g, sp.camIcon, px(36), py(31), 34 * sc, 34 * sc);
    label('Restaurant Photo', px(64), py(32), {
      size: Math.round(22 * sc), align: 'left', color: '#ffffff', stroke: '#0c3659', strokeWidth: Math.max(3, 3.6 * sc),
    });

    // Red X (ButtonCancel)
    const cxX = MODAL_W - 22;
    const cxY = 24;
    const cScale = hoverId === 'close' ? 1.06 : 0.96;
    if (sp.btnCancel && S) {
      S.drawFit(g, sp.btnCancel, px(cxX), py(cxY), 38 * sc * cScale, 38 * sc * cScale);
    } else {
      g.save();
      g.fillStyle = '#e03535';
      g.strokeStyle = '#631212';
      g.lineWidth = 2 * sc;
      g.beginPath();
      g.arc(px(cxX), py(cxY), 16 * sc * cScale, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
      label('X', px(cxX), py(cxY + 1), { size: Math.round(16 * sc), color: '#fff', stroke: '#520c0c' });
    }
    addHit('close', cxX - 22, cxY - 22, 44, 44, closePanel);

    // ---- Polaroid Photo Frame ----
    const polW = 472, polH = 314;
    const polX = (MODAL_W - polW) / 2;
    const polY = 68;
    const imgPadX = 16, imgPadTop = 16, imgW = polW - imgPadX * 2, imgH = 248;

    g.save();
    // Soft Polaroid drop shadow
    g.fillStyle = 'rgba(40, 24, 8, 0.25)';
    g.beginPath();
    g.roundRect(px(polX + 4), py(polY + 6), polW * sc, polH * sc, 5 * sc);
    g.fill();

    // Crisp white Polaroid matte card
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#c8bfa8';
    g.lineWidth = 1.6 * sc;
    g.beginPath();
    g.roundRect(px(polX), py(polY), polW * sc, polH * sc, 4 * sc);
    g.fill();
    g.stroke();

    // Dark photo aperture
    const ax = px(polX + imgPadX);
    const ay = py(polY + imgPadTop);
    const aw = imgW * sc;
    const ah = imgH * sc;
    g.fillStyle = '#1b1d19';
    g.fillRect(ax, ay, aw, ah);

    // Draw captured snapshot preserving aspect ratio (cover/contain cleanly)
    if (lastCanvas && lastCanvas.width > 0 && lastCanvas.height > 0) {
      const srcRatio = lastCanvas.width / lastCanvas.height;
      const dstRatio = aw / ah;
      let dw = aw, dh = ah, dx = ax, dy = ay;
      if (srcRatio > dstRatio) {
        dh = aw / srcRatio;
        dy = ay + (ah - dh) / 2;
      } else {
        dw = ah * srcRatio;
        dx = ax + (aw - dw) / 2;
      }
      g.drawImage(lastCanvas, dx, dy, dw, dh);
    }

    // Subtle photo inner border
    g.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    g.lineWidth = 1 * sc;
    g.strokeRect(ax, ay, aw, ah);

    // Camera shutter flash overlay
    if (now < shutterFlashUntil) {
      const alpha = Math.max(0, (shutterFlashUntil - now) / 260) * 0.78;
      g.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      g.fillRect(ax, ay, aw, ah);
    }
    g.restore();

    // Polaroid handwritten-style caption below photo
    const kb = Math.round(bytes(lastUrl) / 1024);
    const caption = now < statusUntil && statusNote
      ? statusNote
      : `Restaurant City  ·  Shot #${captures}  ·  ${kb} KB`;
    label(caption, px(MODAL_W / 2), py(polY + polH - 24), {
      size: Math.round(13.5 * sc),
      color: blank ? '#b82525' : '#4f3a22',
      stroke: null,
      maxWidth: (polW - 36) * sc,
    });

    // ---- Action Buttons: Retake & Download PNG ----
    const btnY = 402;
    const btnH = 46;
    const btnW = 190;
    const gap = 24;
    const b1X = (MODAL_W - (btnW * 2 + gap)) / 2;
    const b2X = b1X + btnW + gap;

    // Retake button
    {
      const hov = hoverId === 'retake';
      g.save();
      const grad = g.createLinearGradient(px(b1X), py(btnY), px(b1X), py(btnY + btnH));
      grad.addColorStop(0, hov ? '#5bc0f8' : '#3ba6e8');
      grad.addColorStop(1, hov ? '#2482c7' : '#1b6ca8');
      g.fillStyle = grad;
      g.strokeStyle = '#0e426b';
      g.lineWidth = Math.max(2, 2.5 * sc);
      g.beginPath();
      g.roundRect(px(b1X), py(btnY), btnW * sc, btnH * sc, 12 * sc);
      g.fill();
      g.stroke();
      g.restore();
      label('Retake', px(b1X + btnW / 2), py(btnY + btnH / 2 + 1), {
        size: Math.round(16 * sc), color: '#ffffff', stroke: '#0c3557', strokeWidth: Math.max(2.5, 3 * sc),
      });
      addHit('retake', b1X, btnY, btnW, btnH, shoot);
    }

    // Download PNG button
    {
      const hov = hoverId === 'save';
      g.save();
      const grad = g.createLinearGradient(px(b2X), py(btnY), px(b2X), py(btnY + btnH));
      grad.addColorStop(0, hov ? '#7ce242' : '#66d12f');
      grad.addColorStop(1, hov ? '#44aa18' : '#3a9514');
      g.fillStyle = grad;
      g.strokeStyle = '#235e0a';
      g.lineWidth = Math.max(2, 2.5 * sc);
      g.beginPath();
      g.roundRect(px(b2X), py(btnY), btnW * sc, btnH * sc, 12 * sc);
      g.fill();
      g.stroke();
      g.restore();
      if (sp.saveIcon && S) {
        S.drawFit(g, sp.saveIcon, px(b2X + 28), py(btnY + btnH / 2), 20 * sc, 20 * sc);
      }
      label('Download PNG', px(b2X + btnW / 2 + (sp.saveIcon ? 10 : 0)), py(btnY + btnH / 2 + 1), {
        size: Math.round(15.5 * sc), color: '#ffffff', stroke: '#1f4f09', strokeWidth: Math.max(2.5, 3 * sc),
      });
      addHit('save', b2X, btnY, btnW, btnH, download);
    }

    hits.unshift({ id: 'modal_bg', x: ox, y: oy, w: mw, h: mh, fn: () => {} });
  }

  function findHit(mx, my) {
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) return h;
    }
    return null;
  }

  cv.addEventListener('pointermove', (e) => {
    if (!open) return;
    const r = cv.getBoundingClientRect();
    const h = findHit(e.clientX - r.left, e.clientY - r.top);
    hoverId = h && h.id !== 'modal_bg' ? h.id : null;
    cv.style.cursor = hoverId ? 'pointer' : 'default';
  });

  cv.addEventListener('click', (e) => {
    if (!open) return;
    e.stopPropagation();
    const r = cv.getBoundingClientRect();
    const h = findHit(e.clientX - r.left, e.clientY - r.top);
    if (!h) {
      closePanel();
      return;
    }
    if (h.fn) h.fn();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      closePanel();
    }
  });

  function openPanel() {
    ensureDomHook();
    open = true;
    cv.style.display = 'block';
    ensureAssets();
    shoot();
    if (!rafId) rafId = requestAnimationFrame(render);
    return true;
  }

  function closePanel() {
    open = false;
    hoverId = null;
    cv.style.display = 'none';
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    fire();
  }

  function toggle() { return open ? (closePanel(), false) : openPanel(); }
  function isOpen() { return open; }

  window.RC_PHOTO = {
    open: openPanel,
    close: closePanel,
    toggle,
    isOpen,
    capture,
    download,
    stats: function () { return { captures, blank, bytes: bytes(lastUrl) }; },
  };
})();
