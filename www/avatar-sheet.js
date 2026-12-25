// RC_AVATAR — sprite avatar 3D (mesh COLLADA asli) untuk renderer wasm.
//
// Lapisan sprite di atas AvatarComposer: merender avatar 128x128 ke canvas dan
// meng-cache per (role, seed, atlas, poseKey, dir, held, look) untuk drawImage.
// Mendukung animasi pose prosedural (walk/work/sit/eat/clean/idle), arah 8-dir/4-dir,
// properti pegangan, serta kustomisasi look wardrobe dengan anggaran build lazy per frame.
//
// Pakai:
//   <script type="module" src="avatar-sheet.js?v=20261225a"></script>
//   const cv = RC_AVATAR.sprite('cook', 0);         // null kalau aset belum siap
//   RC_AVATAR.draw(ctx, 'waiter', x, y, 0.6);       // kaki avatar di (x, y)
//   await RC_AVATAR.ready;                           // composer siap (atau null)

import { AvatarComposer, CHEF_AVATAR, WAITER_AVATAR, DEFAULT_AVATAR, MESH_GROUPS } from './avatar.js?v=20261225a';
import { build as buildAtlas } from './avatar-atlas.js';

export const SIZE = 128;
const SPACE = 256;                 // ruang avatar asli; render di 256 lalu di-scale
const TOP = 8, BOTTOM = 244;       // batas vertikal avatar di ruang 256
const FOOT_Y = BOTTOM / SPACE;     // y kaki (z = z0) di sprite, fraksi tinggi
const FOOT_X = 0.5;

const ROLES = Object.freeze({
  // CHEF_AVATAR memakai hat04 (dua cuping kelinci); hat06 = topi putih chef.
  cook: { ...CHEF_AVATAR, meshes: CHEF_AVATAR.meshes.map(m => m === 'hat04' ? 'hat06' : m) },
  waiter: WAITER_AVATAR,
  customer: DEFAULT_AVATAR,
});

function presetOf(role) {
  if (role === 'cook' || role === 'chef') return ROLES.cook;
  if (role === 'waiter' || role === 'cleaner' || role === 'janitor' || role === 'rest') return ROLES.waiter;
  return ROLES[role] || DEFAULT_AVATAR;
}

// Warna per mesh, fallback per material (hair/shirt/pants semuanya material "texture").
const BASE_COLORS = {
  shirt01: '#e6e2da', armleft: '#e6e2da', armright: '#e6e2da',
  pants01: '#525663', dress: '#cbc3b8',
  tray: '#e8e8e8', bucket: '#c9d4de', brush: '#d9b36c', repair: '#8a8a8a',
  // topi: semua material "texture" (abu-abu default), jadi diberi warna kain sendiri
  hat01: '#f4f4ef', hat02: '#f4f4ef', hat03: '#f4f4ef', hat04: '#f4f4ef', hat05: '#f4f4ef',
  hat06: '#f4f4ef', hat07: '#f4f4ef', hat08: '#f4f4ef', hat09: '#f4f4ef', hat10: '#f4f4ef',
};

const cache = new Map();
let composer = null;
// Atlas tekstur item dirakit dari shape avatar_asset asli lewat wasm; mesh yang
// materialnya "texture" disampel ke atlas, sisanya warna solid.
//
// Urutan mengikuti constructTextureBitmapData() engine asli: kuad base kulit
// 256x256 -> alis -> mata -> mulut -> baju -> celana. Rambut TIDAK ikut: di
// avatar-items.json grup Hair/HairColour ber-`texture=None` (warna solid).
// --- variasi per-avatar -----------------------------------------------------
// Nama di bawah ini adalah kelas tekstur ASLI di avatar_asset/library.json,
// diambil dari grup Eyes/Mouth/Eyebrows/Shirt/Pants di avatar-items.json.
// Satu outfit dipilih deterministik dari hash(seed), jadi tiap NPC punya
// wajah + pakaian berbeda tanpa membangun atlas baru setiap render.
const OUTFITS = [
  { brow: 'EyeBrow01', eyes: 'Eyes',    mouth: 'Mouth',   shirt: 'Shirt',    pants: 'PantsClassic' },
  { brow: 'EyeBrow06', eyes: 'Eyes5',   mouth: 'Mouth7',  shirt: 'Shirt3',   pants: 'Pants8' },
  // Tiga outfit bergaun: mesh `dress` menutupi torso+c kaki, dan UV-nya jatuh di
  // kuadran Pants (u 0,35..0,99 / v 0,42..0,53), jadi hanya kelas Pants yang
  // coverage-nya 100% terhadap UV itu yang dipakai (terukur: Pants19/26/34).
  { brow: 'EyeBrow02', eyes: 'Eyes4',   mouth: 'Mouth3',  shirt: 'Shirt',    pants: 'Pants19', dress: true },
  { brow: 'EyeBrow03', eyes: 'Eyes2',   mouth: 'Mouth1',  shirt: 'Shirt6',   pants: 'Pants4' },
  { brow: 'EyeBrow09', eyes: 'Eyes1',   mouth: 'Mouth8',  shirt: 'Shirt12',  pants: 'Pants7' },
  { brow: 'EyeBrow04', eyes: 'Eyes6',   mouth: 'Mouth2',  shirt: 'Shirt3',   pants: 'Pants26', dress: true },
  { brow: 'EyeBrow05', eyes: 'Eyes3',   mouth: 'Mouth5',  shirt: 'Shirt4',   pants: 'Pants12' },
  { brow: 'EyeBrow08', eyes: 'Eyes7',   mouth: 'Mouth6',  shirt: 'Shirt6',   pants: 'Pants34', dress: true },
];
// Topi: mesh -> kelas tekstur topi pada atlas yang sama (bounds-nya sudah di
// kuadran kanan-atas ruang 256, UV mesh-nya juga di sana — terbukti u>=0,46).
const HAT_TEX = {
  hat01: 'Hat101', hat03: 'Hat301', hat04: 'Hat401', hat05: 'Hat201',
  hat06: 'Hat101',   // preset cook memakai mesh hat06; Chef Hat tetap cocok di kuadran ini
  hat08: 'Hat801',
  hat02: 'Hat501',   // terukur 100% coverage UV (mesh hat02 -> Hat501)
  hat09: 'Hat901',   // ditto (hat09 -> Hat901/Hat902)
  hat10: 'Hat601',   // ditto (hat10 -> Hat601/Hat602)
};

// Topi yang boleh dipakai NPC acak. Diambil dari uji coverage UV tiap mesh topi
// terhadap tiap kelas Hat* di library asli: hat07 DIBUANG karena UV-nya tidak
// tercakup kelas mana pun (maks 70%, topi akan bolong/transparan). Sisanya 100%.
const HAT_ROTATION = ['hat01', 'hat02', 'hat03', 'hat05', 'hat08', 'hat09', 'hat10'];
const TEX_MESHES = new Set(['face0', 'shirt01', 'armleft', 'armright', 'pants01', 'dress']);

// ---- look kustom per aktor ------------------------------------------------
// Dipakai panel Penampilan (www/wardrobe.js): pemain memilih rambut, topi,
// outfit, dan warna kulit untuk tiap staf. Kunci = seed aktor (id staf), karena
// renderer memanggil sprite(role, id). Look kosong = perilaku acak seed lama.
const LOOKS = new Map();
const SKINS = ['#f6d0a6', '#e8b98d', '#c68642', '#a1662f', '#6b4423'];
const HAIRS = MESH_GROUPS.hair;
const HATS = ['hat01', 'hat02', 'hat03', 'hat04', 'hat05', 'hat06', 'hat08', 'hat09', 'hat10'];
// Atlas bergantung pada (warna kulit + outfit + topi), jadi disimpan per kunci.
const atlases = new Map();
const primaryAtlas = new Map();      // skin -> kunci atlas pertama (aksesor lama)
const atlasPending = new Set();

const outfitKey = (o, hatMesh) => [o.brow, o.eyes, o.mouth, o.shirt, o.pants, hatMesh ? HAT_TEX[hatMesh] || hatMesh : ''].join(',');
const atlasKey = (skin, o, hatMesh) => skin + '|' + outfitKey(o, hatMesh);
const texList = (o, hatMesh) => [o.brow, o.eyes, o.mouth, o.shirt, o.pants,
  hatMesh && HAT_TEX[hatMesh]].filter(Boolean);
const texMeshesFor = (hatMesh) => {
  const set = new Set(TEX_MESHES);
  if (hatMesh && HAT_TEX[hatMesh]) set.add(hatMesh);
  return set;
};

function ensureAtlas(skin = (ROLES.cook || DEFAULT_AVATAR).skin, outfit, hatMesh = null) {
  const o = outfit || OUTFITS[0];
  const key = atlasKey(skin, o, hatMesh);
  if (!primaryAtlas.has(skin)) primaryAtlas.set(skin, key);
  if (!atlases.has(key) && !atlasPending.has(key)) {
    atlasPending.add(key);
    buildAtlas(texList(o, hatMesh), { base: skin })
      .then(a => { atlases.set(key, a); cache.clear(); })   // sprite warna solid dibuang
      .catch(e => console.warn('atlas avatar belum siap:', e.message))
      .finally(() => atlasPending.delete(key));
  }
  return atlases.get(key) || null;
}

// Bangun semua outfit untuk tiap warna kulit preset di awal (biar tak ada NPC
// yang sempat tampil solid saat atlas outfit-nya belum selesai).
function prewarm() {
  // Iterasi ROLES (bukan preset mentah) supaya remap mesh seperti cook
  // hat04->hat06 ikut terpakai, dan dedupe lewat atlasPending di ensureAtlas.
  // Pelanggan bisa memakai topi mana pun di HAT_ROTATION, jadi atlasnya dibangun
  // untuk semua kombinasi; staf tetap memakai topi preset masing-masing.
  for (const [role, preset] of Object.entries(ROLES)) {
    const hats = role === 'customer' ? [null, ...HAT_ROTATION] : [hatOf(preset.meshes)];
    for (const o of OUTFITS) {
      if (o.dress) {
        for (const hm of hats) ensureAtlas(preset.skin, { ...o, pants: null, dress: false }, hm);
        ensureAtlas(preset.skin, { brow: null, eyes: null, mouth: null, shirt: null, pants: o.pants, dress: true }, null);
      } else {
        for (const hm of hats) ensureAtlas(preset.skin, o, hm);
      }
    }
  }
}

const hatOf = (meshes) => meshes.find(m => m.startsWith('hat')) || null;

export const ready = AvatarComposer.load('')
  .then(a => { composer = a; prewarm(); return a; })
  .catch(e => { console.warn('avatar 3D gagal:', e.message); return null; });

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// seed -> variasi rambut + yaw, deterministik supaya cache stabil.
function variant(preset, seed, look = null, role = null) {
  const h = hash(String(seed));
  let meshes = preset.meshes.slice();
  if (seed) {   // seed 0 = preset apa adanya; seed lain variasi rambut (pelanggan acak)
    const hair = MESH_GROUPS.hair[h % MESH_GROUPS.hair.length];
    const i = meshes.findIndex(m => m.startsWith('hair'));
    if (i >= 0 && !meshes.includes(hair)) meshes[i] = hair;
  }
  // seed 0 memakai outfit 0 supaya cook/waiter tetap seperti semula.
  // Campur bit tinggi+rendah agar ID berurutan (20,21,22) tidak jatuh ke outfit yang sama.
  let outfit = OUTFITS[(seed ? ((h ^ (h >>> 16)) >>> 0) : 0) % OUTFITS.length];
  const isCustomer = role === 'customer' || (role == null && preset === DEFAULT_AVATAR);
  if (seed && isCustomer) {
    // Hanya sebagian pelanggan acak yang memakai topi terverifikasi di HAT_ROTATION;
    // mayoritas tampil dengan gaya rambut masing-masing seperti RC asli.
    const i = meshes.findIndex(m => m.startsWith('hat'));
    if (((h >>> 12) % 3) === 0) {
      const hat = HAT_ROTATION[(h >>> 14) % HAT_ROTATION.length];
      if (i >= 0) meshes[i] = hat; else meshes.push(hat);
    } else if (i >= 0) {
      meshes.splice(i, 1);
    }
  }
  let yaw = 0.3 + ((h >>> 8) % 100) / 100 * 0.4;
  if (look) {
    if (look.hair && MESH_GROUPS.hair.includes(look.hair)) {
      const i = meshes.findIndex(m => m.startsWith('hair'));
      if (i >= 0) meshes[i] = look.hair; else meshes.push(look.hair);
    }
    if (look.hat !== undefined) {
      const i = meshes.findIndex(m => m.startsWith('hat'));
      if (i >= 0) meshes.splice(i, 1);
      if (look.hat && HATS.includes(look.hat)) meshes.push(look.hat);
    }
    if (Number.isInteger(look.outfit) && OUTFITS[look.outfit]) outfit = OUTFITS[look.outfit];
    // Pakai nama kelas tekstur SWF asli dari Wardrobe bila tersedia
    if (look.shirtCls || look.pantsCls || look.skirtCls || look.Eyes || look.Mouth || look.Eyebrows) {
      outfit = {
        ...outfit,
        brow: look.Eyebrows || outfit.brow,
        eyes: look.Eyes || outfit.eyes,
        mouth: look.Mouth || outfit.mouth,
        shirt: look.shirtCls || outfit.shirt,
        pants: look.skirtCls || look.pantsCls || outfit.pants,
        dress: Boolean(look.skirtCls || (look.pantsCls ? false : outfit.dress)),
      };
    }
    if (Number.isFinite(look.yaw)) yaw = look.yaw;
  }
  // Mesh `dress` hanya menutup area rok (z=[690,1319]), bukan torso (shirt01) maupun kaki (pants01).
  // Membuang shirt01/pants01 membuat torso & kaki menghilang dan menyisakan pita rok mengambang.
  // Pertahankan shirt01 + pants01, dan jangan pasang rok pada chef (cook/chef).
  const isCook = role === 'cook' || role === 'chef';
  if (outfit.dress && !isCook) {
    if (!meshes.includes('dress')) meshes.push('dress');
  } else {
    meshes = meshes.filter(m => m !== 'dress');
  }
  if (preset.meshes.includes('shirt01') && !meshes.includes('shirt01')) meshes.push('shirt01');
  if (preset.meshes.includes('pants01') && !meshes.includes('pants01')) meshes.push('pants01');
  return { meshes, yaw, outfit, hatMesh: hatOf(meshes), skin: (look && look.skin) || null };
}

function sprite(role, seed = 0, colors, pose = null, poseKey = '', lazy = false, opts = null) {
  if (!composer) return null;
  const preset = presetOf(role);
  const look = LOOKS.get(String(seed)) || null;
  const { meshes, yaw: seedYaw, outfit, hatMesh, skin: lookSkin } = variant(preset, seed, look, role);
  // Arah 8-dir asli (cacheDirections): yaw per 45°, bukan mirror bitmap.
  const normDir = opts && Number.isInteger(opts.dir) ? (((opts.dir % 8) + 8) % 8) : null;
  const yaw = normDir !== null ? normDir * (Math.PI / 4) - Math.PI / 2 : seedYaw;
  // Objek pegangan animasi asli (tray/bucket/brush/repair) ikut dirender.
  const held = (opts && opts.held) || [];
  const have = composer.mesh.meshes;
  for (const h of held) if (have[h] && !meshes.includes(h)) meshes.push(h);
  const skinKey = (colors && colors.face0) || lookSkin || preset.skin;
  // Pisahkan atlas untuk outfit bergaun (Pants19/26/34 mencakup x=88..255, y=116..255
  // sehingga bila digabung satu kanvas akan menimpa sebagian kuadran Shirt/lengan).
  let atlas = null;
  let meshAtlases = null;
  if (outfit.dress) {
    atlas = ensureAtlas(skinKey, { ...outfit, pants: null, dress: false }, hatMesh);
    const skirtAtlas = ensureAtlas(skinKey, { brow: null, eyes: null, mouth: null, shirt: null, pants: outfit.pants, dress: true }, null);
    if (skirtAtlas) meshAtlases = { dress: skirtAtlas, pants01: skirtAtlas };
  } else {
    atlas = ensureAtlas(skinKey, outfit, hatMesh);
  }
  const skirtReady = !outfit.dress || Boolean(meshAtlases);
  const outSize = (opts && Number.isFinite(opts.size) && opts.size > 0) ? Math.round(opts.size) : SIZE;
  const key = role + '|' + seed + (outSize !== SIZE ? '|sz' + outSize : '') + '|' + (atlas && skirtReady ? 'T:' + skinKey + '|' + outfitKey(outfit, hatMesh) : 'C')
    + '|' + (colors ? JSON.stringify(colors) : '') + '|' + poseKey
    + (normDir !== null ? '|d' + normDir : '')
    + (held.length ? '|h' + held.join('+') : '')
    + (look ? '|L' + JSON.stringify(look) : '');
  const hit = cache.get(key);
  if (hit) return hit;
  if (lazy) { if (spent >= 6) return null; spent++; }   // anggaran build per frame layar
  // composer.extent() hanya dari mesh inti; topi/held lebih tinggi, jadi hitung
  // span sendiri lalu turunkan fit + cy supaya avatar utuh dalam 0..256.
  const e = composer.extent();
  // Normalisasi ke batas tinggi global tetap (REF_Z_TOP=9000) agar karakter
  // bertopi tinggi (chef hat06, top hat hat08, hat05, hat04) memiliki ukuran
  // kepala & tubuh 1:1 sama persis dengan karakter tanpa topi.
  const REF_Z_TOP = 9000;
  const span = Math.max(REF_Z_TOP - e.z0, 1);
  const fit = ((BOTTOM - TOP) / span) * e.h;
  const cy = BOTTOM - fit / 2;     // project(): kaki = cy + fit/2
  const col = {
    ...BASE_COLORS,
    hair: (look && look.hairColor) || preset.hair,
    face0: skinKey,
    ...colors,
  };
  const cv = document.createElement('canvas');
  cv.width = cv.height = outSize;
  const c = cv.getContext('2d');
  c.scale(outSize / SPACE, outSize / SPACE);
  composer.render(c, meshes, { yaw, fit, cx: 128, cy, colors: col, atlas, meshAtlases, texMeshes: texMeshesFor(hatMesh), pose });
  cache.set(key, cv);
  return cv;
}

// ---- animasi berpose ------------------------------------------------------
// Kaki (pants01 dibelah kiri/kanan) dan lengan diayun dari pivot pinggul/bahu di
// avatar.js?v=20261225a. Positif = ayun maju ke arah kamera. Frame dirender lazy + di-cache.
let spent = 0;
requestAnimationFrame(function reset() { spent = 0; requestAnimationFrame(reset); });

const FRAMES = { walk: 8, waiterWalk: 8, waiterWork: 6, work: 8, eat: 8, sit: 4, clean: 8, idle: 2 };
const AMP = 0.72;
function poseFor(mode, i, frames = 0) {
  const n = frames || FRAMES[mode] || 4, p = (i % n) / n;
  const s = Math.sin(p * Math.PI * 2), c = Math.cos(p * Math.PI * 2);
  if (mode === 'walk') return { legL: AMP * (s + 0.08 * c), legR: AMP * (-s + 0.08 * c), armL: -0.85 * AMP * (s - 0.12 * c), armR: 0.85 * AMP * (s + 0.12 * c), torsoLean: 0.05 };
  if (mode === 'waiterWalk') return { legL: AMP * (s + 0.08 * c), legR: AMP * (-s + 0.08 * c), armL: -0.45 * AMP * (s - 0.12 * c), armR: 1.42 + 0.07 * s, torsoLean: 0.06 };
  if (mode === 'waiterWork') return { legL: 0.04 * s, legR: -0.04 * s, armL: 0.35 + 0.15 * s, armR: 1.28 + 0.22 * s, torsoLean: 0.14 * Math.abs(s), headPitch: 0.08 * Math.abs(s) };
  if (mode === 'work') {
    const stir = Math.sin(p * Math.PI * 4);
    return { legL: 0.08 * s, legR: -0.08 * s, armL: 0.78 + 0.28 * s, armR: 1.18 + 0.48 * stir, torsoLean: 0.12 + 0.04 * Math.abs(s), headPitch: 0.10 + 0.05 * s };
  }
  if (mode === 'clean') return { legL: 0.24 * s, legR: -0.24 * s, armL: 0.55 + 0.35 * s, armR: 1.05 - 0.48 * s, torsoLean: 0.22 + 0.06 * Math.abs(s), headPitch: 0.18 };
  if (mode === 'sit') return { legL: 1.48, legR: 1.48, armL: 0.46 + 0.05 * s, armR: 0.46 - 0.05 * s, torsoLean: 0.05, headPitch: 0.05 * s };
  if (mode === 'eat') {
    const scoop = Math.sin(p * Math.PI * 2);
    return { legL: 1.48, legR: 1.48, armL: 0.52 + 0.12 * c, armR: 1.35 + 0.55 * scoop, torsoLean: 0.16 + 0.04 * (1 - scoop), headPitch: 0.14 - 0.12 * scoop };
  }
  return { legL: 0, legR: 0, armL: 0.06 * s, armR: -0.06 * s };
}
/* mode aktor -> nama animasi asli (avatar-anim.json). Dipakai untuk jumlah
 * frame, delay, arah cache, DAN objek pegangan (tray/bucket/brush/repair). */
const MODE_ANIM = {
  walk: 'WALK', work: 'COOKING', eat: 'EAT', idle: 'IDLE',
  clean: 'CLEAN', waiterWalk: 'WAITOR_WALK', waiterWork: 'WAITOR_WORKING',
  sit: 'SIT', repair: 'CLEANER_REPAIR',
};
function animRec(mode) {
  const a = animApi();
  if (!a) return null;
  const nm = MODE_ANIM[mode] || (mode || '').toUpperCase();
  try { return { api: a, rec: a.get(nm), name: nm }; } catch (e) { return null; }
}
// Objek di tangan untuk mode ini (tray saat mengantar, bucket+brush saat bersih).
export function heldFor(role, mode) {
  const r = animRec(mode);
  return (r && r.rec && r.rec.objects) ? r.rec.objects.slice() : [];
}
// Jumlah arah cache asli untuk sebuah mode (8 untuk jalan/idle, 4 untuk duduk/eat).
export function directions(mode) {
  const r = animRec(mode);
  const dirs = r && r.rec && r.rec.cacheDirections;
  return (dirs && dirs.length) || 8;
}
function circDist8(a, b) {
  const df = Math.abs(a - b) % 8;
  return Math.min(df, 8 - df);
}
// phase 0..1 = posisi dalam siklus; kembali ke sprite statis bila frame belum siap.
// `dir` 0..7 = arah hadap; dipakai yaw 45° (frame arah asli, bukan mirror).
function posed(role, seed = 0, mode = 'walk', phase = 0, dir = 0) {
  if (!composer) return sprite(role, seed);
  const r = animRec(mode);
  const n = Math.max(FRAMES[mode] || 0, (r && r.rec && r.rec.frames) || 0);
  if (!n) return sprite(role, seed);
  const ph = Number.isFinite(phase) ? phase : 0;
  const i = Math.floor((((ph % 1) + 1) % 1) * n) % n;
  const held = (r && r.rec && r.rec.objects) || [];
  // Arah di snap ke cache asli terdekat secara melingkar mod-8 (mis. SIT hanya punya 1,3,5,7).
  let d = ((dir | 0) % 8 + 8) % 8;
  if (r && r.rec && r.rec.cacheDirections && r.rec.cacheDirections.length) {
    const list = r.rec.cacheDirections;
    if (!list.includes(d)) d = list.reduce((best, x) => (circDist8(x, d) < circDist8(best, d) ? x : best), list[0]);
  }
  const pose = poseFor(mode, i, n);
  return sprite(role, seed, undefined, pose, mode + i, true, { dir: d, held })
    || sprite(role, seed, undefined, null, '', false, { dir: d, held });
}

// ---- animasi asli (port dari bundle) --------------------------------------
// Data frame/delay/arah ada di avatar-anim.js + assets/avatar-anim.json, hasil
// port ANIMATION_FRAME_RANGE / DELAY_MULTIPLIER / CACHE_DIRECTIONS. Animasi asli
// berupa frame mesh ter-cache per arah (bukan pose bone), jadi pose bone di sini
// tetap prosedural lewat poseFor(); animasi asli hanya menyumbang jumlah frame,
// durasi, dan arah cache. Lihat catatan keterbatasan di avatar-anim.js.
const ROLE_ANIM = Object.freeze({
  cook: 'COOKING', chef: 'COOKING', waiter: 'WAITOR_WALK',
  cleaner: 'CLEAN', janitor: 'CLEAN', rest: 'IDLE', customer: 'WALK',
});
let ANIM = null;
function animApi() {
  if (ANIM) return ANIM;
  const g = typeof window !== 'undefined' ? window.RC_AVATAR_ANIM : null;
  if (g && g.loaded) ANIM = g;
  return ANIM;
}
if (typeof window !== 'undefined') {
  import('./avatar-anim.js')
    .then(() => window.RC_AVATAR_ANIM && window.RC_AVATAR_ANIM.ready)
    .then((api) => { if (api && api.loaded) ANIM = api; })
    .catch(() => { /* lab tanpa avatar-anim.js: pakai FRAMES prosedural */ });
}

// Nama animasi asli untuk sebuah role (cook/waiter/customer).
function animOf(role) {
  return ROLE_ANIM[role] || ROLE_ANIM.customer;
}

// Jumlah frame animasi asli untuk role; fallback ke siklus prosedural.
export function frames(role, seed = 0, name = null) {
  const a = animApi();
  const nm = name || animOf(role);
  const n = a ? a.frames(nm) : 0;
  if (n > 0) return n;
  return FRAMES.walk;
}

// Durasi satu frame animasi asli (ms) — 80 * delayMultiplier.
export function delay(role, seed = 0, name = null) {
  const a = animApi();
  if (!a) return 80;
  return a.delay(name || animOf(role)) || 80;
}

// Sprite untuk frame ke-`frame` animasi role. Fase global -> indeks pose
// prosedural (pola jalan), di-cache per (role,seed,anim,frame).
export function spriteFrame(role, seed = 0, frame = 0, name = null, lazy = false) {
  if (!composer) return null;
  const a = animApi();
  const nm = name || animOf(role);
  const n = frames(role, seed, nm);
  const f = ((frame | 0) % n + n) % n;
  const rec = a ? a.get(nm) : null;
  const phase = rec ? a.phase(nm, rec.start + f) : f / n;
  const key = nm + ':' + f;
  const pose = poseFor('walk', Math.floor(phase * FRAMES.walk));
  return sprite(role, seed, undefined, pose, key, lazy) || sprite(role, seed);
}

// Pose bone prosedural untuk (mode, indeks) — dibuka agar checker/lab bisa
// memverifikasi siklus jalan tanpa membaca piksel.
export function bones(mode, i) {
  if (!FRAMES[mode]) return null;
  return poseFor(mode, i);
}

// Kaki avatar mendarat di (x, y); scale 1 = tinggi sprite 128 px (skala kanvas).
// frame < 0 = sprite statis (perilaku lama). frame >= 0 = frame animasi role.
function draw(ctx, role, x, y, scale = 1, seed = 0, frame = -1, name = null) {
  const cv = frame >= 0 ? spriteFrame(role, seed, frame, name) : sprite(role, seed);
  if (!cv) return false;
  const w = cv.width * scale, h = cv.height * scale;
  ctx.drawImage(cv, x - w * FOOT_X, y - h * FOOT_Y, w, h);
  return true;
}

window.RC_AVATAR = {
  ready,
  sprite,
  draw,
  posed,
  heldFor,
  directions,
  frames,
  delay,
  spriteFrame,
  bones,
  animOf,
  get anim() { return animApi(); },
  FRAMES,
  roles: Object.keys(ROLES),
  presets: ROLES,
  SIZE,
  ensureAtlas,
  atlas: (skin) => atlases.get(primaryAtlas.get(skin || (ROLES.cook || DEFAULT_AVATAR).skin)) || null,
  atlases,
  outfits: OUTFITS,
  hairs: HAIRS,
  hats: HATS,
  skins: SKINS,
  setLook(seed, look) {
    if (look) LOOKS.set(String(seed), look); else LOOKS.delete(String(seed));
    return LOOKS.get(String(seed)) || null;
  },
  lookOf: (seed) => LOOKS.get(String(seed)) || null,
  lookCount: () => LOOKS.size,
  clearLooks() { LOOKS.clear(); },
  outfitOf: (role, seed = 0) => variant(presetOf(role), seed, LOOKS.get(String(seed)), role),
  outfitAt: (i) => OUTFITS[i] || null,
  get composer() { return composer; },
};
