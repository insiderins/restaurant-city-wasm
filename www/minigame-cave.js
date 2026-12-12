/*
 * minigame-cave.js — prototipe playable minigame "Cave" (Restaurant City arcsde).
 *
 * Sumber rekonstruksi (bukan dokumentasi resmi):
 *   /Users/promac/Projects/rc-recon/capture/_js_dist_bundle.js_v_1e7b48cf45
 *   paket com.playfish.games.cooking.arcadegame.cave
 *   kelas: WorldArcadeCave, CaveMap2, PlayerFish, CaveFood, CaveBubble,
 *          CaveSparkle, BackgroundFishes, FoodBlock
 *
 * Konstanta asli yang dipakai di sini (dibaca literal dari body WorldArcadeCave
 * pada offset ~4858500-4874000):
 *   STRIP_WIDTH = 20, MIN_GAP_HEIGHT = 80, STRIP_TYPE_SLOPE = 1
 *   HANG_TIME = 60, POINTS_SWIM = 1, BUBBLE_RISE_HEIGHT = 2
 *   BITMAP_FISH 21x15, BITMAP_FOOD 16x16, BITMAP_BUBBLE 5x5,
 *   BITMAP_SPARK 7x12, BITMAP_FONT_WIDTH 10 (glyph 7x8), BACKGROUND_STAGE 400x240
 *   GRAVITY / THRUST / SPEED / TERMINAL_VELOCITY pada PlayerFish (nilai tuning
 *   tidak terbaca numerik di bundle obfuscated -> di sini dipilih agar setara
 *   rasa arcade 60fps).
 *
 * Aset: www/assets/indoor_asset/media/29xx_Cave*.png (12 bitmap asli).
 * API:  window.__rcCave = { mount(host), unmount(), state, reset(), setAssist() }
 */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------- konstanta
  var STAGE_W = 400;              // BACKGROUND_STAGE_WIDTH
  var STAGE_H = 240;              // BACKGROUND_STAGE_HEIGHT
  var PX = 2;                     // skala sprite asli -> unit world
  var STRIP_WIDTH = 20;           // CaveMap2.STRIP_WIDTH
  var MIN_GAP_HEIGHT = 80;        // CaveMap2.MIN_GAP_HEIGHT
  var HANG_TIME = 60;             // WorldArcadeCave.HANG_TIME
  var POINTS_SWIM = 1;            // WorldArcadeCave.POINTS_SWIM
  var BUBBLE_RISE_HEIGHT = 2;     // WorldArcadeCave.BUBBLE_RISE_HEIGHT
  var FISH_W = 21 * PX, FISH_H = 15 * PX;
  var GRAVITY = 0.34;
  var THRUST_V = -4.4;
  var TERMINAL_VELOCITY = 6.0;
  var SCROLL_SPEED = 2.1;

  var ASSETS = {
    title: 'assets/indoor_asset/media/2919_CaveTitleBitmap.png',
    fish: 'assets/indoor_asset/media/2920_CaveFishBitmap.png',
    background: 'assets/indoor_asset/media/2921_CaveBackgroundBitmap.png',
    sparkle: 'assets/indoor_asset/media/2922_CaveSparkleBitmap.png',
    numbers: 'assets/indoor_asset/media/2929_CaveNumbersBitmap.png',
    foreground: 'assets/indoor_asset/media/2930_CaveForegroundBitmap.png',
    food: 'assets/indoor_asset/media/2933_CaveFoodBitmap.png',
    farFish: 'assets/indoor_asset/media/2934_CaveFarBackgroundFish.png',
    gameover: 'assets/indoor_asset/media/2935_CaveGameOverBitmap.png',
    bubbles: 'assets/indoor_asset/media/2936_CaveBubblesBitmap.png',
    click: 'assets/indoor_asset/media/2937_CaveClickScreenBitmap.png',
    trophy: 'assets/indoor_asset/media/2938_CaveSmallTrophyBitmap.png'
  };

  // ------------------------------------------------------------------- utilitas
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function hash(n) { var s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }

  // ------------------------------------------------------------------ aset
  var imgCache = {};
  var loadedCount = 0, totalCount = 0;

  function loadAssets(done) {
    var keys = Object.keys(ASSETS);
    totalCount = keys.length;
    keys.forEach(function (k) {
      if (imgCache[k]) { loadedCount++; return; }
      var im = new Image();
      im.onload = function () { loadedCount++; if (loadedCount >= totalCount) done(); };
      im.onerror = function () { loadedCount++; if (loadedCount >= totalCount) done(); };
      im.src = ASSETS[k];
      imgCache[k] = im;
    });
    // jaring-jaring: kalau semua sudah ada di cache
    if (loadedCount >= totalCount) done();
  }

  function ready(k) {
    var im = imgCache[k];
    return im && im.complete && im.naturalWidth > 0;
  }

  function blit(ctx, k, sx, sy, sw, sh, dx, dy, dw, dh) {
    var im = imgCache[k];
    if (!ready(k)) return false;
    ctx.drawImage(im, sx, sy, sw, sh, dx, dy, dw, dh);
    return true;
  }

  // --------------------------------------------------------------- peta gua
  // CaveMap2: strip atas/bawah membentuk celah. Segmen bergantian slope/sine.
  function CaveMap(seed) {
    this.seed = seed || 1;
    this.segments = [];
    this.genTo(0);
  }

  CaveMap.SEG_LEN = 260;

  CaveMap.prototype.segment = function (i) {
    var s = this.segments[i];
    if (s) return s;
    // segmen harus dibuat berurutan supaya sambungan kontinu
    var prev = i > 0 ? this.segment(i - 1) : null;
    var start = prev ? prev.endCenter : STAGE_H * 0.5;
    var r = hash(i * 7.13 + this.seed * 3.7);
    var target = clamp(start + (r * 2 - 1) * 78, 78, STAGE_H - 78);
    var gapH = MIN_GAP_HEIGHT + 22 + hash(i * 2.31 + this.seed) * 26;
    var kind = (i % 2 === 0) ? 'slope' : 'sine';
    var amp = kind === 'sine' ? (8 + hash(i * 5.7 + 1) * 16) : 0;
    s = {
      i: i,
      x0: i * CaveMap.SEG_LEN,
      x1: (i + 1) * CaveMap.SEG_LEN,
      startCenter: prev ? prev.endCenter : start,
      endCenter: target,
      gapH: gapH,
      kind: kind,
      amp: amp
    };
    this.segments[i] = s;
    return s;
  };

  CaveMap.prototype.genTo = function (x) {
    var last = Math.floor(x / CaveMap.SEG_LEN) + 2;
    for (var i = 0; i <= last; i++) this.segment(i);
  };

  /** celah pada posisi world x -> {top, bottom, center, h} */
  CaveMap.prototype.at = function (x) {
    var i = Math.floor(x / CaveMap.SEG_LEN);
    if (i < 0) i = 0;
    var s = this.segment(i);
    var t = clamp((x - s.x0) / CaveMap.SEG_LEN, 0, 1);
    var c;
    if (s.kind === 'sine') {
      c = s.startCenter + (s.endCenter - s.startCenter) * t + Math.sin(t * Math.PI * 2) * s.amp;
    } else {
      c = s.startCenter + (s.endCenter - s.startCenter) * t;
    }
    var h = s.gapH;
    var top = clamp(c - h / 2, 10, STAGE_H - 10 - h);
    return { top: top, bottom: top + h, center: top + h / 2, h: h, kind: s.kind };
  };

  // ------------------------------------------------------------------ engine
  function CaveGame() {
    this.state = {
      mode: 'boot',      // boot -> splash -> play -> dying -> gameover
      score: 0,
      food: 0,
      alive: false,
      t: 0,              // detik bermain
      frames: 0,
      best: 0,
      fps: 60,
      assist: false,
      mapSeed: 1,
      reason: ''
    };
    this.canvas = null;
    this.ctx = null;
    this.host = null;
    this.raf = 0;
    this.lastTs = 0;
    this.acc = 0;
    this.frameMs = 1000 / 60;
    this.bound = {};
    this.assetsReady = false;
    this.reset();
  }

  CaveGame.prototype.reset = function () {
    var st = this.state;
    st.mode = 'splash';
    st.score = 0;
    st.food = 0;
    st.alive = false;
    st.t = 0;
    st.frames = 0;
    st.reason = '';
    st.mapSeed = (Math.random() * 999) | 0;
    this.map = new CaveMap(st.mapSeed);
    this.worldX = 0;
    this.hang = HANG_TIME;
    this.fish = { y: STAGE_H / 2, vy: 0, angle: 0, frame: 0, animT: 0 };
    this.thrusting = false;
    this.food = [];
    this.bubbles = [];
    this.sparkles = [];
    this.farFish = [
      { x: STAGE_W * 0.9, y: STAGE_H * 0.34, sp: 0.55, f: 0, t: 0 },
      { x: STAGE_W * 1.4, y: STAGE_H * 0.55, sp: 0.42, f: 1, t: 0 }
    ];
    this.swimAcc = 0;
    this.bubbleAcc = 0;
    this.foodAcc = 0;
    this.nextFoodX = STAGE_W + 240;
  };

  CaveGame.prototype.mount = function (host) {
    var el = typeof host === 'string' ? document.querySelector(host) : host;
    if (!el) el = document.body;
    this.host = el;

    var cv = document.createElement('canvas');
    cv.id = 'cave-canvas';
    cv.setAttribute('width', String(STAGE_W * PX));
    cv.setAttribute('height', String(STAGE_H * PX));
    cv.style.width = '100%';
    cv.style.height = '100%';
    cv.style.display = 'block';
    cv.style.imageRendering = 'pixelated';
    cv.style.touchAction = 'none';
    cv.style.background = '#06121c';
    cv.tabIndex = 0;
    el.appendChild(cv);
    this.canvas = cv;

    var ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;

    var self = this;
    this.bound = {
      down: function (e) {
        if (e.type === 'keydown') {
          var k = e.key;
          if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') {
            e.preventDefault();
            self.onPress();
          } else if (k === 'r' || k === 'R') { self.reset(); }
          return;
        }
        e.preventDefault();
        self.onPress();
      },
      up: function () { self.thrusting = false; },
      blur: function () { self.thrusting = false; },
      vis: function () { self.thrusting = false; }
    };
    window.addEventListener('keydown', this.bound.down);
    window.addEventListener('keyup', this.bound.up);
    cv.addEventListener('mousedown', this.bound.down);
    cv.addEventListener('touchstart', this.bound.down, { passive: false });
    cv.addEventListener('mouseup', this.bound.up);
    cv.addEventListener('touchend', this.bound.up);
    window.addEventListener('blur', this.bound.blur);

    loadAssets(function () { self.assetsReady = true; });
    this.lastTs = 0;
    this.raf = requestAnimationFrame(function (ts) { self.tick(ts); });
    return this;
  };

  CaveGame.prototype.unmount = function () {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    var b = this.bound || {};
    window.removeEventListener('keydown', b.down);
    window.removeEventListener('keyup', b.up);
    window.removeEventListener('blur', b.blur);
    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', b.down);
      this.canvas.removeEventListener('touchstart', b.down);
      this.canvas.removeEventListener('mouseup', b.up);
      this.canvas.removeEventListener('touchend', b.up);
      if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    }
    this.canvas = null;
    this.ctx = null;
  };

  CaveGame.prototype.onPress = function () {
    var st = this.state;
    if (st.mode === 'splash') {
      if (this.hang > 0) return;              // HANG_TIME wajib habis dulu
      st.mode = 'play';
      st.alive = true;
      this.fish.y = STAGE_H / 2;
      this.fish.vy = 0;
      return;
    }
    if (st.mode === 'gameover') { this.reset(); return; }
    if (st.mode === 'play') {
      this.thrusting = true;
      this.fish.vy = THRUST_V;
    }
  };

  // ------------------------------------------------------------------- loop
  CaveGame.prototype.tick = function (ts) {
    var self = this;
    if (!this.lastTs) this.lastTs = ts;
    var dt = Math.min(ts - this.lastTs, 100);
    this.lastTs = ts;
    this.acc += dt;
    var steps = 0;
    while (this.acc >= this.frameMs && steps < 5) {
      this.step();
      this.acc -= this.frameMs;
      steps++;
    }
    if (dt > 0) {
      var inst = 1000 / dt;
      this.state.fps = this.state.fps * 0.9 + inst * 0.1;
    }
    this.paint();
    this.raf = requestAnimationFrame(function (t2) { self.tick(t2); });
  };

  CaveGame.prototype.step = function () {
    var st = this.state;
    var f = this.fish;

    if (st.mode === 'splash' || st.mode === 'dying' || st.mode === 'gameover') {
      if (this.hang > 0) this.hang--;
      if (st.mode === 'splash' && this.hang === 0) {
        // siap menerima input; tidak auto-start
      }
      if (st.mode === 'dying' && this.hang === 0) {
        st.mode = 'gameover';
        st.best = Math.max(st.best, st.score);
      }
      // ikan tetap jatuh saat dying
      if (st.mode === 'dying') {
        f.vy = clamp(f.vy + GRAVITY, -8, TERMINAL_VELOCITY);
        f.y += f.vy;
        f.angle = clamp(f.vy * 0.06, -0.5, 1.1);
      }
      this.ageParticles();
      return;
    }
    if (st.mode !== 'play') return;

    st.frames++;
    st.t = st.frames / 60;

    // fisika PlayerFish
    if (this.thrusting) f.vy = THRUST_V;
    else f.vy = clamp(f.vy + GRAVITY, -8, TERMINAL_VELOCITY);
    this.thrusting = false;
    f.y += f.vy;
    f.angle = clamp(f.vy * 0.075, -0.55, 0.95);
    f.animT++;
    if (f.animT % 6 === 0) f.frame = (f.frame + 1) % 4;

    // skor karena berenang (POINTS_SWIM)
    this.swimAcc++;
    if (this.swimAcc % 30 === 0) st.score += POINTS_SWIM;

    // dunia bergulir
    this.worldX += SCROLL_SPEED;
    this.map.genTo(this.worldX + STAGE_W + 200);

    // autopilot (dipakai lab untuk uji headless, tidak aktif default)
    if (st.assist) {
      var g0 = this.map.at(this.worldX + 62);
      var target = g0.center;
      if (f.y > target + 6) { f.vy = THRUST_V * 0.9; }
      else if (f.y < target - 6) { f.vy = clamp(f.vy + GRAVITY * 0.6, -8, TERMINAL_VELOCITY); }
    }

    // gelembung jejak (CaveBubble)
    this.bubbleAcc++;
    if (this.bubbleAcc % 7 === 0) {
      this.bubbles.push({
        x: 62 - FISH_W / 2 + 2, y: f.y + rand(-6, 6),
        age: 1, frame: (Math.random() * 2) | 0, drift: rand(-0.25, -0.05)
      });
    }

    // makan
    for (var i = this.food.length - 1; i >= 0; i--) {
      var fd = this.food[i];
      fd.x -= SCROLL_SPEED;
      fd.bob += 0.07;
      fd.y = fd.baseY + Math.sin(fd.bob) * 3;
      var dx = Math.abs(fd.x - 62);
      var dy = Math.abs(fd.y - f.y);
      if (dx < (FISH_W / 2 + 14) && dy < (FISH_H / 2 + 14)) {
        st.score += 10;
        st.food++;
        this.spawnSparkles(fd.x, fd.y);
        this.food.splice(i, 1);
        continue;
      }
      if (fd.x < -40) this.food.splice(i, 1);
    }

    // spawn makanan di depan
    if (this.worldX + STAGE_W + 560 > this.nextFoodX) {
      var gx = this.nextFoodX;
      var g = this.map.at(gx);
      var fy = g.center + rand(-0.28, 0.28) * g.h;
      this.food.push({
        worldX: gx,
        x: gx - this.worldX,
        baseY: clamp(fy, g.top + 20, g.bottom - 20),
        y: fy, bob: rand(0, 6.28),
        frame: (Math.random() * 5) | 0
      });
      this.nextFoodX += rand(220, 380);
    }

    // ikan latar
    this.farFish.forEach(function (ff) {
      ff.x -= ff.sp;
      ff.t++;
      if (ff.t % 9 === 0) ff.f ^= 1;
      if (ff.x < -40) { ff.x = STAGE_W + rand(20, 160); ff.y = rand(30, STAGE_H - 80); }
    });

    this.ageParticles();

    // tabrakan dinding CaveMap2
    var xs = [62 - FISH_W / 2, 62, 62 + FISH_W / 2];
    var topLim = -1e9, botLim = 1e9;
    for (var k = 0; k < xs.length; k++) {
      var g2 = this.map.at(this.worldX + xs[k]);
      topLim = Math.max(topLim, g2.top);
      botLim = Math.min(botLim, g2.bottom);
    }
    var margin = 2;
    if (f.y - FISH_H / 2 + margin < topLim) this.die('atas');
    else if (f.y + FISH_H / 2 - margin > botLim) this.die('bawah');
  };

  CaveGame.prototype.ageParticles = function () {
    var i;
    for (i = this.bubbles.length - 1; i >= 0; i--) {
      var b = this.bubbles[i];
      b.y -= BUBBLE_RISE_HEIGHT;
      b.x += b.drift;
      b.age -= 0.02;
      if (b.age <= 0 || b.y < -10) this.bubbles.splice(i, 1);
    }
    for (i = this.sparkles.length - 1; i >= 0; i--) {
      var s = this.sparkles[i];
      s.x += s.vx; s.y += s.vy; s.vy += 0.06;
      s.life--;
      if (s.life <= 0) this.sparkles.splice(i, 1);
    }
  };

  CaveGame.prototype.spawnSparkles = function (x, y) {
    for (var i = 0; i < 6; i++) {
      this.sparkles.push({
        x: x, y: y, vx: rand(-1.6, 1.6), vy: rand(-2.4, -0.4),
        life: 18 + ((Math.random() * 10) | 0), frame: (Math.random() * 6) | 0
      });
    }
  };

  CaveGame.prototype.die = function (why) {
    var st = this.state;
    if (st.mode !== 'play') return;
    st.mode = 'dying';
    st.alive = false;
    st.reason = why || 'dinding';
    this.hang = HANG_TIME;
    this.fish.vy = -1.5;
    this.spawnSparkles(62, this.fish.y);
  };

  // ------------------------------------------------------------------ render
  function drawDigits(ctx, num, x, y, scale, alignRight) {
    var str = String(num);
    var cw = 7 * scale, ch = 8 * scale, adv = cw + scale;
    var total = str.length * adv - scale;
    var cx = alignRight ? x - total : x;
    for (var i = 0; i < str.length; i++) {
      var d = str.charCodeAt(i) - 48;
      if (d < 0 || d > 9) continue;
      if (!blit(ctx, 'numbers', d * 7, 0, 7, 8, cx, y, cw, ch)) {
        ctx.fillStyle = '#ffe9a8';
        ctx.font = (8 * scale) + 'px monospace';
        ctx.fillText(str.charAt(i), cx, y + ch);
      }
      cx += adv;
    }
    return total;
  }

  CaveGame.prototype.paint = function () {
    var ctx = this.ctx;
    if (!ctx) return;
    var st = this.state;

    ctx.save();
    ctx.setTransform(PX, 0, 0, PX, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // --- air / latar
    var grd = ctx.createLinearGradient(0, 0, 0, STAGE_H);
    grd.addColorStop(0, '#0a2233');
    grd.addColorStop(0.45, '#0d3348');
    grd.addColorStop(1, '#071c2a');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // --- background parallax (CaveBackgroundBitmap 200x100 -> 400x200)
    var bgW = 200 * PX, bgH = 100 * PX;
    var off = -((this.worldX * 0.22) % bgW);
    ctx.globalAlpha = 0.92;
    for (var bx = off - bgW; bx < STAGE_W + bgW; bx += bgW) {
      blit(ctx, 'background', 0, 0, 200, 100, bx, 0, bgW, bgH);
    }
    ctx.globalAlpha = 1;

    // --- ikan latar jauh
    for (var i = 0; i < this.farFish.length; i++) {
      var ff = this.farFish[i];
      ctx.globalAlpha = 0.55;
      ctx.save();
      ctx.translate(ff.x, ff.y);
      ctx.scale(-PX, PX);
      blit(ctx, 'farFish', 0, 0, 19, 18, 0, 0, 19, 18);
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // --- strip gua (CaveMap2)
    this.paintCave(ctx);

    // --- makanan
    for (var j = 0; j < this.food.length; j++) {
      var fd = this.food[j];
      if (fd.x < -30 || fd.x > STAGE_W + 30) continue;
      ctx.save();
      ctx.translate(fd.x, fd.y);
      ctx.rotate(Math.sin(fd.bob) * 0.08);
      if (!blit(ctx, 'food', fd.frame * 16, 0, 16, 16, -16, -16, 32, 32)) {
        ctx.fillStyle = '#ffb347';
        ctx.beginPath(); ctx.arc(0, 0, 9, 0, 6.283); ctx.fill();
      }
      ctx.restore();
    }

    // --- sparkle
    for (var s = 0; s < this.sparkles.length; s++) {
      var sp = this.sparkles[s];
      ctx.globalAlpha = clamp(sp.life / 22, 0, 1);
      blit(ctx, 'sparkle', sp.frame * 7, 0, 7, 12, sp.x - 7, sp.y - 12, 14, 24);
      ctx.globalAlpha = 1;
    }

    // --- gelembung
    for (var b = 0; b < this.bubbles.length; b++) {
      var bb = this.bubbles[b];
      ctx.globalAlpha = clamp(bb.age, 0, 1);
      blit(ctx, 'bubbles', bb.frame * 5, 0, 5, 5, bb.x - 5, bb.y - 5, 10, 10);
      ctx.globalAlpha = 1;
    }

    // --- ikan pemain
    if (st.mode === 'play' || st.mode === 'dying') this.paintFish(ctx);

    // --- HUD skor
    drawDigits(ctx, st.score, STAGE_W - 8, 8, 2, true);

    // --- overlay mode
    if (st.mode === 'splash') this.paintSplash(ctx);
    else if (st.mode === 'gameover') this.paintGameOver(ctx);

    ctx.restore();
  };

  CaveGame.prototype.paintCave = function (ctx) {
    var ctxd = ctx;
    var step = 4;
    var self = this;
    var topPts = [], botPts = [];

    function sampling(fn) {
      for (var x = -step; x <= STAGE_W + step; x += step) {
        var g = self.map.at(self.worldX + x);
        fn(x, g);
      }
    }

    sampling(function (x, g) { topPts.push([x, g.top]); botPts.push([x, g.bottom]); });

    // poly strip atas
    ctxd.save();
    ctxd.beginPath();
    ctxd.moveTo(-step, -step);
    topPts.forEach(function (p) { ctxd.lineTo(p[0], p[1]); });
    ctxd.lineTo(STAGE_W + step, -step);
    ctxd.closePath();
    ctxd.save();
    ctxd.clip();
    this.paintRockTexture(ctxd, 0, 0, STAGE_W, STAGE_H * 0.75);
    ctxd.restore();
    ctxd.strokeStyle = 'rgba(0,0,0,0.55)';
    ctxd.lineWidth = 1.5;
    ctxd.beginPath();
    topPts.forEach(function (p, idx) { idx ? ctxd.lineTo(p[0], p[1]) : ctxd.moveTo(p[0], p[1]); });
    ctxd.stroke();
    ctxd.restore();

    // poly strip bawah
    ctxd.save();
    ctxd.beginPath();
    ctxd.moveTo(-step, STAGE_H + step);
    botPts.forEach(function (p) { ctxd.lineTo(p[0], p[1]); });
    ctxd.lineTo(STAGE_W + step, STAGE_H + step);
    ctxd.closePath();
    ctxd.save();
    ctxd.clip();
    this.paintRockTexture(ctxd, 0, STAGE_H * 0.25, STAGE_W, STAGE_H * 0.95);
    ctxd.restore();
    ctxd.strokeStyle = 'rgba(255,210,150,0.18)';
    ctxd.lineWidth = 1.5;
    ctxd.beginPath();
    botPts.forEach(function (p, idx) { idx ? ctxd.lineTo(p[0], p[1]) : ctxd.moveTo(p[0], p[1]); });
    ctxd.stroke();
    ctxd.restore();
  };

  CaveGame.prototype.paintRockTexture = function (ctx, x0, y0, w, h) {
    var tileW = 200 * PX, tileH = 71 * PX;
    var off = -((this.worldX * 0.55) % tileW);
    var ok = false;
    for (var ty = y0 - tileH; ty < y0 + h + tileH; ty += tileH) {
      for (var tx = off - tileW; tx < x0 + w + tileW; tx += tileW) {
        if (blit(ctx, 'foreground', 0, 0, 200, 71, tx, ty, tileW, tileH)) ok = true;
      }
    }
    if (!ok) {
      ctx.fillStyle = '#231a13';
      ctx.fillRect(x0, y0, w, h);
    }
    // gelapkan supaya ikan tetap terbaca
    ctx.fillStyle = 'rgba(6,14,20,0.28)';
    ctx.fillRect(x0, y0, w, h);
  };

  CaveGame.prototype.paintFish = function (ctx) {
    var f = this.fish;
    ctx.save();
    ctx.translate(62, f.y);
    ctx.rotate(f.angle);
    blit(ctx, 'fish', f.frame * 21, 0, 21, 15, -FISH_W / 2, -FISH_H / 2, FISH_W, FISH_H);
    ctx.restore();
  };

  CaveGame.prototype.paintSplash = function (ctx) {
    ctx.fillStyle = 'rgba(4,10,16,0.55)';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    var tw = 160 * PX, th = 120 * PX;
    blit(ctx, 'title', 0, 0, 160, 120, (STAGE_W - tw) / 2, (STAGE_H - th) / 2 - 8, tw, th);
    var blink = (Math.floor(performance.now() / 400) % 2) === 0;
    if (blink) {
      var cw = 58 * PX, chh = 7 * PX;
      blit(ctx, 'click', 0, 0, 58, 7, (STAGE_W - cw) / 2, STAGE_H - 42, cw, chh);
    }
    ctx.fillStyle = '#9fd7ef';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    var hint = this.hang > 0 ? 'HANG_TIME ' + this.hang : 'SPACE / KLIK = NAIK';
    ctx.fillText(hint, STAGE_W / 2, STAGE_H - 12);
    ctx.textAlign = 'left';
  };

  CaveGame.prototype.paintGameOver = function (ctx) {
    ctx.fillStyle = 'rgba(4,10,16,0.72)';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    var gw = 128 * PX, gh = 19 * PX;
    blit(ctx, 'gameover', 0, 0, 128, 19, (STAGE_W - gw) / 2, 58, gw, gh);
    blit(ctx, 'trophy', 0, 0, 10, 8, STAGE_W / 2 - 10, 108, 20, 16);
    drawDigits(ctx, this.state.score, STAGE_W / 2 + 18, 108, 2, false);

    ctx.fillStyle = '#9fd7ef';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SKOR ' + this.state.score + '   MAKANAN ' + this.state.food, STAGE_W / 2, 150);
    ctx.fillText('KLIK / R = MAIN LAGI', STAGE_W / 2, 168);
    if (this.state.reason) ctx.fillText('kena ' + this.state.reason, STAGE_W / 2, 186);
    ctx.textAlign = 'left';
  };

  // ------------------------------------------------------------------ publik
  var game = new CaveGame();

  global.__rcCave = {
    mount: function (host) { return game.mount(host); },
    unmount: function () { game.unmount(); },
    reset: function () { game.reset(); },
    setAssist: function (v) { game.state.assist = !!v; },
    press: function () { game.onPress(); },
    hold: function () { if (game.state.mode === 'play') { game.thrusting = true; game.fish.vy = THRUST_V; } },
    get state() { return game.state; },
    get game() { return game; }
  };
})(typeof window !== 'undefined' ? window : this);
