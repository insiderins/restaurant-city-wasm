/* RC Lite audio — SFX + musik asli dari sound_asset.swf.
 * AudioContext dibuat lazy dan baru dibunyikan setelah gesture user (unlock()).
 * Semua error ditelan: file hilang / decode gagal -> play() resolve false.
 */
(() => {
  const DIR = 'assets/sound/';
  const NAMES = [
    'MusicClassical', 'MusicEditor', 'MusicIrish', 'MusicMexican', 'MusicOriental',
    'MusicRestaurant', 'MusicStreet',
    'SfxCamera', 'SfxCash', 'SfxCoinDrop', 'SfxCoinPickUp', 'SfxCooking',
    'SfxEating', 'SfxGift', 'SfxLevelUp', 'SfxMessage', 'SfxPlaceItem', 'SfxWatering',
  ];
  const SFX_VOL = 0.6, MUSIC_VOL = 0.35;

  const st = {
    ctx: null, master: null, musicGain: null,
    cache: new Map(),       // name -> AudioBuffer | HTMLAudioElement
    failed: new Set(),      // fetch gagal / hilang
    fallback: new Set(),    // decode gagal, pakai elemen <audio>
    source: null,           // BufferSource musik aktif
    musicEl: null,          // elemen musik aktif (jalur fallback)
    music: null,
    unlocked: false,
    enabled: true,
    duckTimer: 0,
  };

  function ctx() {
    if (st.ctx) return st.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('no AudioContext');
    st.ctx = new AC();
    st.master = st.ctx.createGain();
    st.master.connect(st.ctx.destination);
    st.musicGain = st.ctx.createGain();
    st.musicGain.gain.value = 1;
    st.musicGain.connect(st.master);
    return st.ctx;
  }

  async function load(name) {
    if (st.cache.has(name)) return st.cache.get(name);
    if (st.failed.has(name)) return null;
    try {
      const res = await fetch(DIR + name + '.mp3');
      if (!res.ok) throw new Error('http ' + res.status);
      const raw = await res.arrayBuffer();
      try {
        const buf = await ctx().decodeAudioData(raw.slice(0));
        st.cache.set(name, buf);
        return buf;
      } catch (e) {
        const el = new Audio(DIR + name + '.mp3');
        el.preload = 'auto';
        st.cache.set(name, el);
        st.fallback.add(name);
        return el;
      }
    } catch (e) {
      st.failed.add(name);
      return null;
    }
  }

  function duck(on) {
    if (!st.ctx || !st.musicGain) return;
    const t = st.ctx.currentTime;
    const g = st.musicGain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(on ? 0.3 : 1, t + (on ? 0.04 : 0.22));
  }

  async function play(name, opts) {
    opts = opts || {};
    try {
      if (!st.enabled || !st.unlocked || !NAMES.includes(name)) return false;
      const item = await load(name);
      if (!item) return false;
      const volume = opts.volume == null ? SFX_VOL : opts.volume;
      const loop = !!opts.loop;
      if (item instanceof AudioBuffer) {
        const c = ctx();
        const src = c.createBufferSource();
        src.buffer = item;
        src.loop = loop;
        const g = c.createGain();
        g.gain.value = volume;
        src.connect(g).connect(st.master);
        src.start();
        if (!st.music) return true;
        duck(true);
        clearTimeout(st.duckTimer);
        st.duckTimer = setTimeout(() => duck(false), Math.max(300, item.duration * 1000));
      } else {
        item.volume = Math.min(1, volume);
        item.loop = loop;
        item.currentTime = 0;
        await item.play();
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function stopMusic() {
    try {
      if (st.source) { st.source.stop(); st.source.disconnect(); }
    } catch (e) {}
    try { if (st.musicEl) { st.musicEl.pause(); st.musicEl.currentTime = 0; } } catch (e) {}
    st.source = null; st.musicEl = null; st.music = null;
    duck(false);
  }

  async function music(name, opts) {
    opts = opts || {};
    try {
      if (!st.enabled || !st.unlocked) return false;
      const item = await load(name);
      if (!item) return false;
      stopMusic();
      st.music = name;
      const volume = opts.volume == null ? MUSIC_VOL : opts.volume;
      if (item instanceof AudioBuffer) {
        const c = ctx();
        const src = c.createBufferSource();
        src.buffer = item;
        src.loop = true;
        const g = c.createGain();
        g.gain.value = volume;
        src.connect(g).connect(st.musicGain);
        src.start();
        st.source = src;
      } else {
        item.volume = Math.min(1, volume);
        item.loop = true;
        item.currentTime = 0;
        await item.play();
        st.musicEl = item;
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  async function unlock() {
    try {
      if (!st.enabled) return false;
      ctx();
      if (st.ctx.state === 'suspended') await st.ctx.resume();
      st.unlocked = true;
      return true;
    } catch (e) {
      return false;
    }
  }

  function status() {
    return {
      total: NAMES.length,
      decoded: NAMES.filter(n => st.cache.has(n) && st.cache.get(n) instanceof AudioBuffer).length,
      fallback: [...st.fallback],
      failed: [...st.failed],
      unlocked: st.unlocked,
      enabled: st.enabled,
      music: st.music,
    };
  }

  async function decodeAll() {
    await Promise.all(NAMES.map(load));
    return status();
  }

  // gesture pertama membuka audio; listener sekali pakai
  const firstGesture = () => { unlock(); };
  ['pointerdown', 'keydown'].forEach(ev =>
    window.addEventListener(ev, firstGesture, { once: true, passive: true }));

  const setEnabled = v => {
    st.enabled = !!v;
    if (!st.enabled) { stopMusic(); duck(false); }
    return st.enabled;
  };

  window.RC_AUDIO = {
    names: NAMES.slice(),
    play, music, stopMusic, unlock, decodeAll, status, setEnabled,
    /* Tombol musik di HUD asli: bisu <-> berbunyi. */
    toggleMute() { return setEnabled(!st.enabled); },
    get enabled() { return st.enabled; },
    set enabled(v) { setEnabled(v); },
  };
})();