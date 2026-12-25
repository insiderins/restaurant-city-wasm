// Atlas tekstur avatar — 256x256 hasil merender shape `avatar_asset` asli.
//
// Bukan menempel 4 JPG langsung: di avatar_asset hanya 4 shape yang ber-bitmap
// (571/574/577/580), sedangkan tekstur item (`texture="Shirt"`, `PantsClassic`, …)
// adalah shape vektor (grad/solid) yang digambar di ruang 256x256. Engine asli
// memang merakit satu bitmap 256x256 dari daftar item (constructTextureBitmapData),
// dan UV mesh memakai ruang yang sama:
//   px = u * 256 , py = (1 - v) * 256      (v=0 = bawah, sumbu shape y ke bawah)
// Terbukti: shirt01 v 0.011..0.493 -> y 130..253, sedangkan bounds kelas `Shirt`
// 125.1..255.1. Jadi cukup render shape kelasnya 1:1 lewat jalur wasm yang sudah
// terbukti (fill solid + gradient + stencil) lalu pakai hasilnya sebagai tekstur.
//
// Pakai:
//   const atlas = await RC_AVATAR_ATLAS.build(['PantsClassic', 'Shirt']);
//   // atlas = <canvas 256x256>

export const ATLAS = 256;

let libReady = null;
let libJson = null;

// Registry kelas avatar_asset dimuat sekali; jangan gagal keras kalau app.js
// belum siap (halaman tanpa renderer wasm cukup menunggu).
function ensureLib() {
  if (!libReady) {
    libReady = (async () => {
      // Hook wasm dipasang app.js SETELAH modul ini dimuat (dan setelah wasm
      // di-instansiasi), jadi jangan langsung gagal: tunggu sampai siap. Tanpa
      // ini prewarm() di avatar-sheet.js?v=20261225a membangun semua atlas prematur lalu
      // semua gagal dan tidak pernah dicoba lagi.
      for (let i = 0; i < 240 && !window.__rcAtlas; i++) await new Promise(r => setTimeout(r, 50));
      if (!window.__rcAtlas) throw new Error('renderer wasm belum siap (window.__rcAtlas kosong)');
      await window.__rcAddPack('avatar_asset');
      await window.__rcAddLib('avatar_asset');
      await window.__rcLoadTex('avatar_asset');
      libJson = await (await fetch('assets/avatar_asset/library.json')).json();
    })().catch(e => { libReady = null; throw e; });   // gagal = boleh dicoba lagi
  }
  return libReady;
}

const cache = new Map();

// Kelas item adalah sprite 1 frame yang menaruh satu shape; geometry shape
// dinormalkan ke origin lokal (0,0), sedangkan UV mesh memakai ruang bounds
// aslinya (mis. `Shirt` = 0.1,125.1 .. 254.95,255.1). Jadi tiap kelas harus
// digambar pada offset bounds-nya, kalau tidak tekstur bergeser ke pojok atlas.
function placeOf(name) {
  const ch = libJson.characters, classes = libJson.classes;
  const id = classes[name];
  if (id == null) return null;
  let c = ch[id], tx = 0, ty = 0, s = 1, shapeId = String(id);
  for (let guard = 0; c && c.type === 'sprite' && guard < 8; guard++) {
    const fr = c.frames[0] && c.frames[0][0];
    if (!fr) return null;
    const m = fr.matrix || [1, 0, 0, 1, 0, 0];
    tx += m[4] * s; ty += m[5] * s; s *= m[0];
    c = ch[fr.id];
    shapeId = String(fr.id);
  }
  if (!c || !c.bounds) return null;
  // Path SVG shape sudah absolut di ruang 256 (mis. Shirt y 125..255, Pants 175..255);
  // menambah bounds lagi membuat shape keluar kanvas. Hanya matrix sprite yang dipakai.
  // Catatan: emit lewat id sprite memberi geometri berbeda di wasm, jadi simpan id
  // shape anak dan render id itu langsung.
  // wasm menerapkan matrix `g` shape (berisi -bounds) jadi geometri keluar
  // ternormalisasi ke origin; offset bounds dipakai untuk menaruhnya kembali di
  // posisi native ruang 256 (mis. Shirt y 125..255, Pants 175..255).
  return { x: c.bounds[0] * s + tx, y: c.bounds[1] * s + ty, s, id: shapeId };
}

// names: kelas shape tekstur, urut belakang -> depan (item pertama paling bawah).
// opts.base: warna kulit — kuad 256x256 yang diisi lebih dulu (getBase() di engine
// asli). Grup SkinColour/HairColour di avatar.bin memang `texture="None"` alias
// warna solid, sedangkan grup Eyes/Mouth/EyeBrow/Beard punya tekstur; jadi base
// kulit harus diisi, bukan diambil dari shape.
export async function build(names, opts = {}) {
  const list = names.filter(Boolean);
  const base = opts.base || null;
  const key = list.join(',') + '|' + (base || '');
  if (cache.has(key)) return cache.get(key);
  await ensureLib();
  const cv = document.createElement('canvas');
  cv.width = cv.height = ATLAS;
  const c = cv.getContext('2d');
  if (base) { c.fillStyle = base; c.fillRect(0, 0, ATLAS, ATLAS); }
  if (list.length) {
    // Render NAMA KELAS + offset bounds, bukan id shape anak.
    // Terukur 2026-12-12: baris `363;0;0;1;1` (shape id) menghasilkan geometri
    // menyusut 20x137 px, sedangkan `Shirt;0;125.1;1;1` (kelas + offset bounds)
    // menempati 254x130 px tepat di kuadran baju (y 125..255). Id shape melewati
    // matriks frame kelas sehingga skala/posisi aslinya hilang.
    const lines = list.map(n => {
      const p = placeOf(n);
      if (!p) return `${n};0;0;1;1`;
      return `${n};${p.x};${p.y};${p.s};1`;
    }).join('\n');
    const px = window.__rcAtlas(lines, ATLAS);
    const tmp = document.createElement('canvas');
    tmp.width = tmp.height = ATLAS;
    tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px), ATLAS, ATLAS), 0, 0);
    c.drawImage(tmp, 0, 0);      // fitur wajah menimpa base kulit
  }
  cache.set(key, cv);
  return cv;
}

export const ready = () => libReady;

window.RC_AVATAR_ATLAS = { build, ready, placeOf: n => placeOf(n), ATLAS };
