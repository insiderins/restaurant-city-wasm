/* avatar-anim.js — data + waktu animasi avatar asli Restaurant City.
 *
 * Port 1:1 dari bundle klien asli:
 *   original/bundle-capture/_js_dist_bundle.js_v_1e7b48cf45
 * Konstanta diambil dari literal yang ditulis di bundle:
 *   ANIMATION_FRAME_RANGE            @ 1862291
 *   ANIMATION_FRAME_DELAY_MULTIPLIER @ ~1863100
 *   ANIMATION_SHOW_OBJECTS           @ ~1863974
 *   ANIMATION_CACHE_DIRECTIONS       @ 1866346
 *   ANIMATION_OBJECT_NAMES           @ 1869093
 *   ANIMATION_FPS / DEFAULT_FRAME_DELAY / CACHE_DIRECTIONS / ANGLE_PER_DIRECTION
 *                                    @ ~1857070
 *
 * Data numerik disimpan di ./assets/avatar-anim.json (sumber tunggal, mudah diaudit);
 * file ini hanya mesin waktu + resolver nama.
 *
 * KETERBATASAN PENTING (port apa adanya):
 * Animasi asli BUKAN tabel pose bone. `setFrame(n)` menyetel `curAnimationFrame`
 * lalu `skinAnimation.setPosition(ANIMATION_SPF * n)` (playhead timeline SWF
 * `avatar_asset`), dan `isoCacher.setRotation(45 * dir)` meng-cache mesh 3D per
 * arah (8 arah; sebagian animasi hanya 4 arah diagonal / 2 arah). Jadi `.pose()`
 * di sini hanya memetakan frame global -> fase 0..1 + rotasi arah, tanpa data
 * pose bone asli. Pose bone di remake adalah aproksimasi prosedural.
 *
 * Ditulis sebagai script klasik: memakai global `window.RC_AVATAR_ANIM`
 * (dipanggil dari avatar-sheet.js?v=20261225a lewat dynamic import, jadi tetap aman
 * dimuat sebagai module tanpa export).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.RC_AVATAR_ANIM = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  const DATA_URL = 'assets/avatar-anim.json';

  const api = {
    ready: null,
    loaded: false,
    error: null,
    source: null,
    fps: 10,
    spf: 0.1,
    defaultFrameDelay: 80,
    cacheDirections: 8,
    anglePerDirection: 45,
    objectNames: [],
    names: [],
    animations: [],
    byName: Object.create(null),
  };

  function normName(v) {
    if (typeof v === 'number') return api.names[v] || null;
    if (typeof v !== 'string') return null;
    const k = v.trim();
    if (api.byName[k]) return k;
    const up = k.toUpperCase();
    if (api.byName[up]) return up;
    // terima bentuk lowercase/underscore: "waitor_walk" / "waitorwalk"
    const squashed = up.replace(/[\s_-]+/g, '');
    for (const n of api.names) if (n.replace(/[\s_-]+/g, '') === squashed) return n;
    return null;
  }

  function rec(v) {
    const n = normName(v);
    return n ? api.byName[n] : null;
  }

  function apply(json) {
    api.source = json._source || null;
    api.fps = json.fps;
    api.spf = json.spf;
    api.defaultFrameDelay = json.defaultFrameDelay;
    api.cacheDirections = json.cacheDirections;
    api.anglePerDirection = json.anglePerDirection;
    api.objectNames = (json.objectNames || []).slice();
    api.animations = (json.animations || []).map((a) => Object.freeze({
      ...a,
      cacheDirections: a.cacheDirections ? a.cacheDirections.slice() : [],
      objects: a.objects ? a.objects.slice() : null,
    }));
    api.names = api.animations.map((a) => a.name);
    api.byName = Object.create(null);
    for (const a of api.animations) api.byName[a.name] = a;
    api.loaded = api.animations.length > 0;
    return api;
  }

  // ---- API waktu & geometri ------------------------------------------------
  api.index = (name) => {
    const r = rec(name);
    return r ? r.id : -1;
  };
  api.get = (name) => rec(name);

  /** {start,end} frame global, atau null. */
  api.range = (name) => {
    const r = rec(name);
    return r ? { start: r.start, end: r.end } : null;
  };

  /** Jumlah frame animasi (end-start+1). */
  api.frames = (name) => {
    const r = rec(name);
    return r ? r.frames : 0;
  };

  /** FPS engine (global 10) — sama untuk semua animasi. */
  api.fpsOf = () => api.fps;

  /** Durasi satu frame dalam ms = 80 * multiplier. */
  api.delay = (name) => {
    const r = rec(name);
    return r ? r.delayMs : 0;
  };

  /** Daftar arah cache: [0..7] | [1,3,5,7] | [2,6] | [0,4]. */
  api.directions = (name) => {
    const r = rec(name);
    return r ? r.cacheDirections.slice() : [];
  };

  /** Objek yang ditampilkan animasi (tray/bucket/brush/repair) atau null. */
  api.objects = (name) => {
    const r = rec(name);
    return r && r.objects ? r.objects.slice() : null;
  };

  /** Fase 0..1 di dalam siklus animasi (frame lokal / jumlah frame). */
  api.phase = (name, frame) => {
    const r = rec(name);
    if (!r) return 0;
    const local = ((((frame | 0) - r.start) % r.frames) + r.frames) % r.frames;
    return local / r.frames;
  };

  /** Frame lokal 0..frames-1. */
  api.localFrame = (name, frame) => {
    const r = rec(name);
    return r ? ((((frame | 0) - r.start) % r.frames) + r.frames) % r.frames : 0;
  };

  /** Derajat rotasi untuk arah 0..7 = 45*dir (isoCacher.setRotation). */
  api.rotation = (name, dir) => {
    const d = ((dir | 0) % api.cacheDirections + api.cacheDirections) % api.cacheDirections;
    return api.anglePerDirection * d;
  };

  /** Apakah arah ini punya cache mesh di animasi asli. */
  api.dirCached = (name, dir) => {
    const r = rec(name);
    if (!r) return false;
    const d = ((dir | 0) % api.cacheDirections + api.cacheDirections) % api.cacheDirections;
    return r.cacheDirections.indexOf(d) !== -1;
  };

  /**
   * Pemetaan frame+arah -> pose. Sengaja TIDAK mengembalikan sudut bone:
   * animasi asli adalah frame mesh ter-cache per arah, bukan pose bone.
   * {animation,id,frame,localFrame,phase,direction,rotationDeg,dirCached,objects,delayMs}
   */
  api.pose = (name, frame, dir) => {
    const r = rec(name);
    if (!r) return null;
    const f = frame | 0;
    const d = ((dir | 0) % api.cacheDirections + api.cacheDirections) % api.cacheDirections;
    return {
      animation: r.name,
      id: r.id,
      frame: f,
      localFrame: api.localFrame(r.name, f),
      phase: api.phase(r.name, f),
      direction: d,
      rotationDeg: api.anglePerDirection * d,
      dirCached: r.cacheDirections.indexOf(d) !== -1,
      objects: r.objects ? r.objects.slice() : null,
      delayMs: r.delayMs,
    };
  };

  /** Iterasi nama (untuk checker/lab). */
  api.list = () => api.animations.map((a) => a.name);

  // ---- load ---------------------------------------------------------------
  function load() {
    if (typeof fetch !== 'function') {
      api.error = new Error('fetch tidak tersedia');
      return Promise.resolve(api);
    }
    const base = (typeof document !== 'undefined' && document.baseURI) ||
      (typeof location !== 'undefined' ? location.href : '');
    const url = new URL(DATA_URL, base || 'http://localhost/').href;
    api.dataUrl = url;
    return fetch(url, { cache: 'no-cache' })
      .then((r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
        return r.json();
      })
      .then((json) => apply(json))
      .catch((e) => {
        api.error = e;
        api.loaded = false;
        return api;
      });
  }

  api.ready = load();

  return api;
});
