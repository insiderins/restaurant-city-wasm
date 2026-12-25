/* swf-ui.js?v=20261225a — Shared pure-SWF/WASM asset renderer for Restaurant City UI.
 *
 * Renders built-in SWF classes & character IDs from game_asset, indoor_asset,
 * outdoor_asset, ingredient_asset, and avatar_asset directly via __rcBox /
 * __rcAtlas onto <canvas>, using exact placement matrices from library.json.
 * Zero custom CSS/SVG chrome.
 */
(function () {
  'use strict';

  // Eagerly load authentic SWF TTF fonts from assets/game_asset/media/ so Canvas 2D renders them immediately
  if (typeof FontFace !== 'undefined' && document.fonts) {
    const fontsToLoad = [
      ['Huggable', 'assets/game_asset/media/19_Fontdinerdotcom%20Huggable.ttf'],
      ['Fontdinerdotcom Huggable', 'assets/game_asset/media/19_Fontdinerdotcom%20Huggable.ttf'],
      ['Myriad Pro', 'assets/game_asset/media/543_Myriad%20Pro.ttf'],
      ['RCExpanded', 'assets/game_asset/media/2105_%2344%20Font%20Expanded.ttf'],
    ];
    for (const [fam, url] of fontsToLoad) {
      try {
        const ff = new FontFace(fam, `url("${url}")`);
        ff.load().then((loaded) => document.fonts.add(loaded)).catch(() => {});
      } catch {}
    }
  }

  const LIB_URLS = {
    game_asset: 'assets/game_asset/library.json',
    indoor_asset: 'assets/indoor_asset.library.json',
    outdoor_asset: 'assets/outdoor_asset/library.json',
    ingredient_asset: 'assets/ingredient_asset/library.json',
    avatar_asset: 'assets/avatar_asset/library.json',
  };

  const libPromises = new Map();
  const libCache = new Map();
  const spriteCache = new Map();
  let wasmReadyPromise = null;

  function clearNullSprites() {
    for (const [k, v] of spriteCache.entries()) {
      if (v === null) spriteCache.delete(k);
    }
  }

  function waitWasm(timeoutMs = 60000) {
    if (wasmReadyPromise) return wasmReadyPromise;
    wasmReadyPromise = new Promise((resolve, reject) => {
      const t0 = performance.now();
      (function poll() {
        if (window.__rcBox && window.__rcAtlas && window.__rcAddPack && window.__rcAddLib) {
          return resolve(true);
        }
        if (performance.now() - t0 > timeoutMs) {
          wasmReadyPromise = null;
          return reject(new Error('WASM renderer timeout'));
        }
        setTimeout(poll, 40);
      })();
    });
    return wasmReadyPromise;
  }

  async function ensureLibs(names) {
    await waitWasm();
    const list = Array.isArray(names) ? names : [names];
    let loadedAny = false;
    await Promise.all(list.map((lib) => {
      if (libPromises.has(lib)) return libPromises.get(lib);
      loadedAny = true;
      const pr = (async () => {
        try { await window.__rcAddPack(lib); } catch (e) {}
        try { await window.__rcAddLib(lib); } catch (e) {}
        try { await window.__rcLoadTex?.(lib); } catch (e) {}
      })();
      libPromises.set(lib, pr);
      return pr;
    }));
    if (loadedAny) clearNullSprites();
  }

  async function getLib(name) {
    if (libCache.has(name)) return libCache.get(name);
    const url = LIB_URLS[name] || `assets/${name}/library.json`;
    const p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Failed to load ${url}: ${r.status}`);
      return r.json();
    }).catch((err) => {
      libCache.delete(name);
      throw err;
    });
    libCache.set(name, p);
    return p;
  }

  function box(key, frame = 0) {
    if (!window.__rcBox) return null;
    try {
      const b = window.__rcBox(`${key};0;0;1;1;${frame | 0}`);
      if (!b || !(b[4] > 0)) return null;
      const w = b[2] - b[0], h = b[3] - b[1];
      if (!(w > 0 && h > 0)) return null;
      return { x0: b[0], y0: b[1], x1: b[2], y1: b[3], w, h, tris: b[4] | 0 };
    } catch {
      return null;
    }
  }

  function sprite(key, frame = 0, scale = 1, maxAtlas = 1024) {
    const sc = Number.isFinite(scale) && scale > 0 ? scale : 1;
    const ma = Math.min(512, Math.max(64, maxAtlas | 0));
    const ck = `${key}|${frame | 0}|${sc.toFixed(3)}|${ma}`;
    if (spriteCache.has(ck)) return spriteCache.get(ck);
    if (!window.__rcBox || !window.__rcAtlas) return null;
    const bb = box(key, frame);
    if (!bb) {
      spriteCache.set(ck, null);
      return null;
    }
    const maxDim = Math.max(bb.w, bb.h);
    const s = Math.min(sc, (ma - 4) / maxDim);
    const pw = Math.max(1, Math.ceil(bb.w * s));
    const ph = Math.max(1, Math.ceil(bb.h * s));
    const atlasSize = Math.min(ma, Math.max(64, 1 << Math.ceil(Math.log2(Math.max(pw, ph)))));
    const bx = -bb.x0 * s;
    const by = -bb.y0 * s;
    let px = null;
    try {
      px = window.__rcAtlas(`${key};${bx.toFixed(2)};${by.toFixed(2)};${s.toFixed(4)};1;${frame | 0}`, atlasSize);
    } catch {
      spriteCache.set(ck, null);
      return null;
    }
    if (!px || px.length !== atlasSize * atlasSize * 4) {
      spriteCache.set(ck, null);
      return null;
    }
    let ink = 0;
    const cv = document.createElement('canvas');
    cv.width = pw;
    cv.height = ph;
    const g = cv.getContext('2d');
    const img = g.createImageData(pw, ph);
    for (let y = 0; y < ph; y++) {
      const s0 = y * atlasSize * 4;
      img.data.set(px.subarray(s0, s0 + pw * 4), y * pw * 4);
      for (let x = 0; x < pw; x++) {
        if (px[s0 + x * 4 + 3] > 8) ink++;
      }
    }
    if (!ink) {
      spriteCache.set(ck, null);
      return null;
    }
    g.putImageData(img, 0, 0);
    const res = {
      cv,
      x0: bb.x0,
      y0: bb.y0,
      w: bb.w,
      h: bb.h,
      pw,
      ph,
      renderScale: s,
    };
    spriteCache.set(ck, res);
    return res;
  }

  function draw(ctx, spr, x, y, sx = 1, sy = 1) {
    if (!spr || !spr.cv) return;
    ctx.drawImage(
      spr.cv,
      x + spr.x0 * sx,
      y + spr.y0 * sy,
      spr.w * sx,
      spr.h * sy
    );
  }

  const imgCache = new Map();
  function loadImg(url) {
    if (imgCache.has(url)) return imgCache.get(url);
    const pr = new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve({ cv: im, x0: 0, y0: 0, w: im.naturalWidth, h: im.naturalHeight });
      im.onerror = () => {
        imgCache.delete(url);
        resolve(null);
      };
      im.src = url;
    });
    imgCache.set(url, pr);
    return pr;
  }

  function drawCenter(ctx, spr, cx, cy, sx = 1, sy = 1) {
    if (!spr || !spr.cv) return;
    const dw = spr.w * sx, dh = spr.h * sy;
    ctx.drawImage(spr.cv, cx - dw / 2, cy - dh / 2, dw, dh);
  }

  function drawFit(ctx, spr, cx, cy, maxW, maxH) {
    if (!spr || !spr.cv || !(spr.w > 0 && spr.h > 0)) return;
    const s = Math.min(maxW / spr.w, maxH / spr.h);
    const dw = spr.w * s, dh = spr.h * s;
    ctx.drawImage(spr.cv, cx - dw / 2, cy - dh / 2, dw, dh);
  }

  async function sceneLayout(libName, cidOrName) {
    const lib = await getLib(libName);
    const cid = String(lib.exports?.[cidOrName] ?? lib.classes?.[cidOrName] ?? cidOrName);
    const ch = lib.characters?.[cid];
    if (!ch || !ch.frames?.length) return [];
    const inv = {};
    for (const [k, v] of Object.entries(lib.classes || {})) inv[String(v)] = k;
    for (const [k, v] of Object.entries(lib.exports || {})) {
      if (!inv[String(v)]) inv[String(v)] = k;
    }
    const items = [];
    for (const e of ch.frames[0]) {
      if (e.op !== 'place') continue;
      const m = e.matrix || [1, 0, 0, 1, 0, 0];
      const ecid = String(e.id);
      const cls = inv[ecid] || null;
      const key = cls || `${libName}:${ecid}`;
      items.push({
        name: e.name || null,
        cid: ecid,
        cls,
        key,
        depth: e.depth || 0,
        x: m[4],
        y: m[5],
        sx: m[0],
        sy: m[3],
        frames: (lib.characters?.[ecid]?.frames?.length) || 1,
      });
    }
    items.sort((a, b) => a.depth - b.depth);
    return items;
  }

  function text(ctx, str, x, y, opts = {}) {
    if (str == null) return;
    const txt = String(str);
    const {
      size = 14,
      font = '"Huggable","Fontdinerdotcom Huggable","Trebuchet MS",sans-serif',
      color = '#ffffff',
      stroke = '#2b1e10',
      strokeWidth = null,
      align = 'center',
      baseline = 'middle',
      bold = false,
      maxWidth = null,
    } = opts;
    const sz = Math.max(6, Number(size) || 14);
    const sw = strokeWidth === null
      ? (sz < 12 ? 2 : Math.max(2.5, Math.round(sz * 0.24)))
      : strokeWidth;
    ctx.save();
    ctx.font = `${bold ? 'bold ' : ''}${sz}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    if (stroke && sw > 0) {
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.lineWidth = sw;
      ctx.strokeStyle = stroke;
      if (maxWidth != null) ctx.strokeText(txt, x, y, maxWidth);
      else ctx.strokeText(txt, x, y);
    }
    ctx.fillStyle = color;
    if (maxWidth != null) ctx.fillText(txt, x, y, maxWidth);
    else ctx.fillText(txt, x, y);
    ctx.restore();
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const ss = s % 60;
    return `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }

  const MODAL_KEYS = [
    'RC_FURN', 'RC_MENU', 'RC_ING_SHOP', 'RC_CASH', 'RC_INFO', 'RC_PERKS',
    'RC_INBOX', 'RC_PHOTO', 'RC_STREET_VIEW', 'RC_STAFF_DETAIL', 'RC_OUTSIDE_MODAL', 'RC_HOME_GARDEN', 'RC_STAFF_PANEL',
    'RC_EXTERIOR', 'RC_DAILY', 'RC_FOODKING', 'RC_TRADE', 'RC_GIFT', 'RC_SELL_PANEL',
    'RC_WARDROBE',
  ];

  function anyModalOpen(exceptKey) {
    for (const k of MODAL_KEYS) {
      if (k === exceptKey) continue;
      const m = window[k];
      if (m && typeof m.isOpen === 'function' && m.isOpen()) return true;
    }
    return false;
  }

  function syncTutVisibility(forceHide) {
    const tut = document.getElementById('rc-tut');
    if (!tut) return;
    tut.style.visibility = (forceHide || anyModalOpen()) ? 'hidden' : '';
  }

  function closeOtherModals(exceptKey) {
    for (const k of MODAL_KEYS) {
      if (k === exceptKey) continue;
      const m = window[k];
      if (m && typeof m.isOpen === 'function' && m.isOpen() && typeof m.close === 'function') {
        try { m.close(); } catch {}
      }
    }
    syncTutVisibility(Boolean(exceptKey));
  }

  window.RC_SWF = {
    ensureLibs,
    getLib,
    box,
    sprite,
    draw,
    drawFit,
    drawCenter,
    loadImg,
    sceneLayout,
    text,
    formatTime,
    anyModalOpen,
    closeOtherModals,
    syncTutVisibility,
  };
})();
