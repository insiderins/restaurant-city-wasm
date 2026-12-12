/* preloader.js — layar loading rc-lite dengan progres nyata.
 * Dimuat SEBELUM app.js supaya bisa membungkus window.fetch dan menghitung byte
 * aset boot (rc_lite.wasm, *.pack.json, <lib>/library.json) lewat ReadableStream clone.
 * Tidak menyentuh app.js: sinyal siap dibaca dari window.RCView + window.__rcStats.
 */
(function () {
  'use strict';

  var el = document.getElementById('rc-preloader');
  if (!el) return;

  // sudut pandang test / debug
  var api = { ready: false, hidden: false, progress: 0, stage: 'init', hide: hide };
  window.__rcPreloader = api;

  var fill = el.querySelector('.rc-fill');
  var pctEl = el.querySelector('.rc-pct');
  var noteEl = el.querySelector('.rc-note');
  var hud = document.getElementById('hud');

  // ---------------------------------------------------------------- konstanta
  // Ukuran asli aset boot (byte) — dipakai kalau HEAD/content-length tidak tersedia.
  var FALLBACK = { wasm: 112606, pack: 6600000, library: 1450000 };
  var KEY_ORDER = ['wasm', 'pack', 'library'];

  // Bobot fasa: byte = 0..90, decode/tekstur/scene = 90..100.
  var BYTE_SPAN = 90;

  var exp = {};        // byte yang diharapkan per key
  var recv = {};       // byte yang sudah diterima
  var started = {};
  var doneKey = {};
  for (var i = 0; i < KEY_ORDER.length; i++) {
    exp[KEY_ORDER[i]] = 0; recv[KEY_ORDER[i]] = 0;
    started[KEY_ORDER[i]] = false; doneKey[KEY_ORDER[i]] = false;
  }

  var shown = 0;       // nilai bar yang sedang tampil (animasi halus)
  var target = 0;      // nilai bar tujuan
  var byteDone = false;
  var labels = { wasm: 'rc_lite.wasm', pack: 'paket ruangan', library: 'library' };
  var activeKey = null;

  // ---------------------------------------------------------------- utils
  function baseURL(name) {
    try { return new URL(name, document.baseURI).href; } catch (e) { return name; }
  }

  function kindOf(u) {
    var s = String(u).split('?')[0];
    if (/rc_lite\.wasm$/.test(s)) return 'wasm';
    if (/\.pack\.json$/.test(s)) return 'pack';
    if (/library\.json$/.test(s)) return 'library';
    return null;
  }

  function sumExpected() {
    var t = 0;
    for (var k = 0; k < KEY_ORDER.length; k++) {
      var key = KEY_ORDER[k];
      t += exp[key] || FALLBACK[key];
    }
    return t;
  }

  function sumReceived() {
    var t = 0;
    for (var k = 0; k < KEY_ORDER.length; k++) {
      var key = KEY_ORDER[k];
      var e = exp[key] || FALLBACK[key];
      t += Math.min(recv[key], e);
    }
    return t;
  }

  function setTarget(v, label) {
    target = Math.max(shown, Math.min(100, v));
    if (label) noteEl.textContent = label;
  }

  // ---------------------------------------------------------------- render
  var raf = 0;
  function tick() {
    raf = 0;
    var d = target - shown;
    if (Math.abs(d) < 0.25) {
      shown = target;
    } else {
      shown += d * 0.22;
    }
    var p = Math.round(shown);
    el.style.setProperty('--p', shown.toFixed(2) + '%');
    pctEl.textContent = p + '%';
    api.progress = p;
    if (shown !== target && !api.hidden) raf = requestAnimationFrame(tick);
  }

  function paint() {
    if (!raf) raf = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- status
  function recompute() {
    var total = sumExpected();
    var got = sumReceived();
    var frac = total > 0 ? Math.min(1, got / total) : 0;
    api.stage = 'bytes';

    if (frac >= 0.9999 && !byteDone) {
      byteDone = true;
    }

    if (!byteDone) {
      var label = 'memuat ' + (labels[activeKey] || 'aset') + '…';
      setTarget(frac * BYTE_SPAN, label);
      paint();
      return;
    }

    // fase decode/render: byte sudah lengkap, kerja tekstur+scene tidak bisa diukur
    // langsung, jadi bar merangkak pelan dan berhenti di 96% sampai scene siap.
    api.stage = 'scene';
    creep();
  }

  var creepTimer = 0;
  function creep() {
    if (creepTimer) return;
    creepTimer = setInterval(function () {
      if (api.ready || target >= 96) {
        clearInterval(creepTimer); creepTimer = 0;
        return;
      }
      setTarget(Math.min(96, target + 0.8), sceneNote());
      paint();
    }, 220);
    setTarget(Math.max(target, BYTE_SPAN + 1), sceneNote());
    paint();
  }

  function sceneNote() {
    if (window.RCView) return 'membangun scene…';
    return 'menyiapkan tekstur…';
  }

  // ---------------------------------------------------------------- hitung byte
  function watchStream(res, key) {
    try {
      var len = parseInt(res.headers.get('content-length') || '0', 10);
      if (len > 0) exp[key] = len;
      started[key] = true;
      activeKey = key;
      recv[key] = 0;

      var r = res.clone();
      if (!r.body || !r.body.getReader) {   // browser tanpa stream body
        recv[key] = exp[key] || FALLBACK[key];
        doneKey[key] = true;
        recompute();
        return;
      }
      var reader = r.body.getReader();
      (function pump() {
        reader.read().then(function (chunk) {
          if (chunk.done) {
            recv[key] = Math.max(recv[key], exp[key] || 0);
            doneKey[key] = true;
            recompute();
            return;
          }
          recv[key] += chunk.value.byteLength;
          recompute();
          pump();
        }, function () {
          doneKey[key] = true;
          recompute();
        });
      })();
    } catch (e) {
      // clone gagal (mis. body sudah dibaca): anggap selesai, jangan blok UI
      recv[key] = exp[key] || FALLBACK[key];
      doneKey[key] = true;
      recompute();
    }
  }

  // HEAD awal untuk mengetahui total byte sebelum GET pertama (progress dari 0).
  function probe() {
    if (!window.fetch) return;
    KEY_ORDER.forEach(function (k) {
      var name = k === 'wasm' ? 'rc_lite.wasm' : null;
      if (!name) return;
      fetch(baseURL(name), { method: 'HEAD', cache: 'no-store' })
        .then(function (r) {
          var len = parseInt(r.headers.get('content-length') || '0', 10);
          if (len > 0) { exp[k] = len; recompute(); }
        })
        .catch(function () {});
    });
  }

  // ---------------------------------------------------------------- bungkus fetch
  var nativeFetch = window.fetch;
  if (typeof nativeFetch === 'function') {
    window.fetch = function (input, init) {
      var p = nativeFetch.apply(this, arguments);
      var url = '';
      try {
        url = typeof input === 'string' ? input : (input && input.url) || String(input);
      } catch (e) { url = ''; }
      var key = kindOf(url);
      if (key) {
        p.then(function (res) {
          if (res && res.ok && res.body) watchStream(res, key);
          else { activeKey = key; started[key] = true; recompute(); }
        }).catch(function () {});
      }
      return p;
    };
  }

  // ukuran pack/library tidak bisa di-HEAD dari sini (nama LIB baru diketahui nanti),
  // jadi pasang fallback lebih besar untuk pack agar bar tidak "lompat mundur".
  probe();
  setTarget(0.6, 'menghubungkan…');
  paint();

  // ---------------------------------------------------------------- siap / gagal
  var readyFrames = 0;
  var readyAt = 0;
  var startedAt = Date.now();

  function hide() {
    if (api.hidden || !el) return;
    api.hidden = true;
    if (noteEl) noteEl.textContent = 'selesai';
    if (fill) el.style.setProperty('--p', '100%');
    if (pctEl) pctEl.textContent = '100%';
    el.classList.add('rc-out');
    var gone = function () { if (el && el.parentNode) el.parentNode.removeChild(el); };
    el.addEventListener('transitionend', gone, { once: true });
    setTimeout(gone, 1400);      // pengaman bila transitionend tidak pernah fire
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function fail(msg) {
    el.classList.add('rc-err');
    api.stage = 'error';
    noteEl.textContent = msg;
    pctEl.textContent = '—';
    if (creepTimer) { clearInterval(creepTimer); creepTimer = 0; }
  }

  function sceneReady() {
    if (window.RCView && window.__rcStats) {
      var s = window.__rcStats;
      // tunggu minimal satu frame yang benar-benar menggambar sesuatu
      if (s && (s.tris > 0 || s.calls > 0 || s.draws > 0 || s.frames > 0)) return true;
      // fallback: window.__rcStats ada tapi bentuknya beda
      return true;
    }
    return false;
  }

  function loop() {
    if (api.hidden) return;

    // 1) error dari app.js: app menulis pesan ke #hud dengan prefix "ERROR "
    if (hud) {
      var t = (hud.textContent || '').trim();
      if (t.indexOf('ERROR ') === 0) {
        fail(t.slice(0, 220));
        return; // jangan telan pesan; overlay tetap tampil dengan error
      }
    }

    // 2) scene siap
    if (sceneReady()) {
      readyFrames++;
      if (readyFrames >= 3 && Date.now() - startedAt > 450) {
        api.ready = true;
        if (creepTimer) { clearInterval(creepTimer); creepTimer = 0; }
        target = 100; shown = Math.max(shown, 99);
        noteEl.textContent = 'selesai';
        paint();
        readyAt = Date.now();
        setTimeout(hide, 260);
        return;
      }
    } else {
      readyFrames = 0;
    }

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
