/* Host WebGL2 untuk rc_lite.wasm — scene kelas asli (library.json).
 * Wasm: parse packs + library, evaluasi grafik sprite, tessellasi, metadata.
 * JS: even-odd fill per-subpath, pan/zoom.
 */
// Default tetap indoor_asset; `?packs=a,b&lib=a` dipakai checker visual.
const QS = new URLSearchParams(location.search);
const PACKS = (QS.get('packs') || 'indoor_asset').split(',');
const LIB = QS.get('lib') || 'indoor_asset';
// Katalog aset butuh SEMUA library terdaftar sekaligus: `?libs=a,b,c`.
// Tiap library butuh pack-nya sendiri (namespace sama), jadi PACKS harus
// menyertakan library yang sama saat memakai `libs`.
const LIBS = (QS.get('libs') || LIB).split(',');
const cvs = document.getElementById('c');
const hud = document.getElementById('hud');
// alpha:true wajib untuk atlas avatar (area kosong harus transparan, bukan hitam);
// scene tetap opak karena clearColor alpha 1.
const gl = cvs.getContext('webgl2', { antialias: true, stencil: true, alpha: true, preserveDrawingBuffer: true });

let wasm, dirty = true;
const view = { x: 0, y: 0, s: 1 };
const stats = { tLoad: 0, tLib: 0, tParse: 0, tScene: 0, subpaths: 0, tris: 0, renderMs: 0, fps: 0, classes: 0, sprites: 0, wasmKB: 0, frame: 0, anim: true };

const mem = () => new Uint8Array(wasm.exports.memory.buffer);
function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  cvs.width = Math.round(innerWidth * dpr);
  cvs.height = Math.round(innerHeight * dpr);
  gl.viewport(0, 0, cvs.width, cvs.height);
  dirty = true;
}
addEventListener('resize', resize);

const VS = `#version 300 es
in vec2 a_pos; in vec3 a_col; in vec2 a_uv; uniform vec4 u_view;
out vec3 v_col; out vec2 v_uv;
void main(){ v_col = a_col; v_uv = a_uv;
  gl_Position = vec4(a_pos * u_view.xy + u_view.zw, 0.0, 1.0); }`;
// uv.x < -0.5 menandai fill solid (warna vertex); selain itu sampel tekstur bitmap.
const FS = `#version 300 es
precision mediump float; in vec3 v_col; in vec2 v_uv;
uniform sampler2D u_tex; out vec4 o;
void main(){
  if (v_uv.x < -0.5) { o = vec4(v_col, 1.0); }
  else { vec4 t = texture(u_tex, v_uv); o = vec4(t.rgb, t.a); }
}`;

function prog(vs, fs) {
  const p = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(t);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}
const P = prog(VS, FS);
const A_POS = gl.getAttribLocation(P, 'a_pos'), A_COL = gl.getAttribLocation(P, 'a_col');
const A_UV = gl.getAttribLocation(P, 'a_uv');
const U_VIEW = gl.getUniformLocation(P, 'u_view'), U_TEX = gl.getUniformLocation(P, 'u_tex');

// Tekstur bitmap asli (karakter bitmap library) — kunci = indeks dari rc_tex_list.
const texCache = new Map();
const texSeen = new Set();

function vaoFor(vbo) {
  const v = gl.createVertexArray();
  gl.bindVertexArray(v);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.enableVertexAttribArray(A_POS);
  gl.vertexAttribPointer(A_POS, 2, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(A_COL);
  gl.vertexAttribPointer(A_COL, 3, gl.FLOAT, false, 28, 8);
  gl.enableVertexAttribArray(A_UV);
  gl.vertexAttribPointer(A_UV, 2, gl.FLOAT, false, 28, 20);
  gl.bindVertexArray(null);
  return v;
}
const vbo = gl.createBuffer(), vao = vaoFor(vbo);
const qvbo = gl.createBuffer(), qvao = vaoFor(qvbo);
const sqvbo = gl.createBuffer(), sqvao = vaoFor(sqvbo);
let solidIdxMap = [];
let usePackedQuads = false;
gl.bindBuffer(gl.ARRAY_BUFFER, qvbo);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(42), gl.DYNAMIC_DRAW);

function upload(bytes) {
  const ptr = wasm.exports.rc_alloc(bytes.length);
  mem().set(bytes, ptr);
  return ptr;
}

// Id shape/kelas di-namespace per pack. Tanpa ini, id mentah yang sama di pack
// berbeda saling menimpa (mis. id 411 = sprite Chair01 di indoor_asset, tapi
// shape baju merah di avatar_asset) sehingga kursi tampil "merah hitam belang".
function addPackNs(ns, enc) {
  const p = upload(enc);
  if (!wasm.exports.rc_add_pack_ns) return wasm.exports.rc_add_pack(p, enc.length);
  const n = new TextEncoder().encode(ns);
  return wasm.exports.rc_add_pack_ns(upload(n), n.length, p, enc.length);
}

// Bersihkan layer SWF tersembunyi (cx alpha=0 seperti mc_contentReverse),
// mask clipDepth yang belum di-clip WebGL2 (FishTank/GiantTV), dan FX api
// kompor idle yang melayang di sudut (actors.js?v=20261225a menggambar api saat chef memasak).
const INDOOR_STOVE_FX_DEPTHS = {
  '1683': new Set([23]),           // Stove01 detached flame
  '1763': new Set([21]),           // Stove02 detached flame
  '1699': new Set([44]),           // Stove03 detached icon
  '1713': new Set([28]),           // Stove04 detached burner ring
  '2385': new Set([42, 44, 46]),   // Stove13 detached flames
  '837':  new Set([276]),          // ClawMachine detached claw overlay
  '1428': new Set([44]),           // GiantTV detached skewed screen overlay
  '2001': new Set([189]),          // PinballMachine detached top FX emblem
};
function sanitizeLibraryJson(ns, txt) {
  if (ns !== 'indoor_asset') return txt;
  try {
    const lib = JSON.parse(txt);
    const chars = lib && lib.characters;
    if (!chars) return txt;
    for (const [id, ch] of Object.entries(chars)) {
      if (!ch || ch.type !== 'sprite' || !Array.isArray(ch.frames)) continue;
      const hidden = new Set(INDOOR_STOVE_FX_DEPTHS[id] || []);
      const clipRanges = [];
      const isClipped = (d) => clipRanges.some(([a, b]) => d > a && d <= b);
      for (let fi = 0; fi < ch.frames.length; fi++) {
        const frame = ch.frames[fi];
        if (!Array.isArray(frame) || !frame.length) continue;
        const out = [];
        for (const op of frame) {
          const d = op.depth;
          if (op.op === 'remove') {
            if (hidden.has(d)) { hidden.delete(d); continue; }
            for (let i = clipRanges.length - 1; i >= 0; i--) {
              if (clipRanges[i][0] === d) clipRanges.splice(i, 1);
            }
            if (isClipped(d)) continue;
            out.push(op);
            continue;
          }
          const isAlphaZero = (Array.isArray(op.cx) && op.cx[3] === 0 && (op.cx[7] || 0) === 0) || op.name === 'mc_mask';
          if (isAlphaZero) {
            hidden.add(d);
            continue;
          }
          if (op.clipDepth && op.clipDepth > d) {
            clipRanges.push([d, op.clipDepth]);
            hidden.add(d);
            continue;
          }
          if (hidden.has(d)) {
            if (op.op === 'replace' || op.op === 'place') {
              if (!INDOOR_STOVE_FX_DEPTHS[id]?.has(d)) {
                hidden.delete(d);
                if (!isClipped(d)) out.push(op);
              }
            }
            continue;
          }
          if (isClipped(d)) continue;
          out.push(op);
        }
        ch.frames[fi] = out;
      }
      // Pastikan karpet logo topi chef kompor (id 758 / sub1) selalu di BAWAH badan kompor (sub0)
      if (ch.frames.length === 1 && Array.isArray(ch.frames[0])) {
        const f0 = ch.frames[0];
        const matOp = f0.find((o) => o && o.op === 'place' && o.id === 758);
        const bodyOp = f0.find((o) => o && o.op === 'place' && o.name === 'sub0' && o.id !== 758);
        if (matOp && bodyOp && matOp.depth > bodyOp.depth) {
          matOp.depth = 1;
          bodyOp.depth = 2;
          f0.sort((a, b) => (a.depth || 0) - (b.depth || 0));
        }
      }
    }
    return JSON.stringify(lib);
  } catch (e) {
    console.warn('sanitizeLibraryJson gagal:', e);
    return txt;
  }
}

function addLibNs(ns, enc) {
  const p = upload(enc);
  if (!wasm.exports.rc_add_library_ns) return wasm.exports.rc_add_library(p, enc.length);
  const n = new TextEncoder().encode(ns);
  return wasm.exports.rc_add_library_ns(upload(n), n.length, p, enc.length);
}

async function loadTex(url) {
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch (e) { console.warn('tekstur gagal:', url); return null; }
  // Decode ke byte RGBA mentah lewat canvas 2D lalu upload sebagai Uint8Array.
  // Upload langsung dari objek gambar membuat browser mengonversi alpha
  // (unpremultiply) sehingga area transparan naik ~+8 dan warna saturasi
  // turun ~5% — terukur 2026-12-12 (diff 9.2 -> 0.0 setelah jalur ini).
  const cw = img.naturalWidth || img.width, ch = img.naturalHeight || img.height;
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  const px = cx.getImageData(0, 0, cw, ch).data;
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  // UV bitmap: v=0 = baris ATAS gambar, jadi jangan flip (flip membuat tekstur
  // terbalik vertikal — terukur lewat korelasi profil baris 2026-12-12).
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(px.buffer));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

// Indeks basename → library pemilik. `rc_tex_list()` bersifat GLOBAL lintas
// library, jadi saat library kedua dimuat (mis. game_asset di actors.js?v=20261225a) daftar
// itu ikut memuat tekstur milik library lain; menebak folder dari `lib` yang
// sedang dimuat menghasilkan 404 (contoh nyata: 577.jpg milik avatar_asset).
let mediaIndex = null;
async function mediaOwner(base) {
  if (!mediaIndex) {
    try { mediaIndex = await (await fetch('assets/media-index.json')).json(); } catch { mediaIndex = {}; }
  }
  return mediaIndex[base] || null;
}

// Muat semua tekstur yang didaftarkan wasm untuk library ini.
async function loadTextures(lib) {
  const ptr = wasm.exports.rc_tex_list();
  const len = wasm.exports.rc_tex_list_len();
  const txt = new TextDecoder().decode(new Uint8Array(wasm.exports.memory.buffer, ptr, len));
  for (const line of txt.split('\n')) {
    if (!line) continue;
    const [idx, , src] = line.split('\t');
    if (texSeen.has(+idx)) continue;
    texSeen.add(+idx);
    const base = String(src).split('/').pop();
    const owner = await mediaOwner(base);
    if (!owner) continue;                 // tidak diekstrak: jangan tembak 404
    const t = await loadTex(`assets/${owner}/media/${base}`);
    if (t) texCache.set(+idx, t);
  }
}

async function boot() {
  const t0 = performance.now();
  const bin = await (await fetch('rc_lite.wasm')).arrayBuffer();
  stats.wasmKB = bin.byteLength / 1024;
  wasm = (await WebAssembly.instantiate(bin, {})).instance;
  stats.tLoad = performance.now() - t0;
  for (const name of PACKS) {
    const txt = await (await fetch(`assets/${name}.pack.json`)).text();
    const enc = new TextEncoder().encode(txt);
    const tp = performance.now();
    addPackNs(name, enc);
    stats.tParse += performance.now() - tp;
  }
  const tl = performance.now();
  stats.sprites = 0;
  for (const name of LIBS) {
    const lib = await (await fetch(`assets/${name}/library.json`)).text();
    stats.sprites += addLibNs(name, new TextEncoder().encode(sanitizeLibraryJson(name, lib)));
    await loadTextures(name);
  }
  stats.classes = wasm.exports.rc_class_count();
  stats.tLib = performance.now() - tl;
  stats.textures = texCache.size;
  // Kelas yang TERBUKTI animasi (framescript asli): wasm memakai daftar ini
  // untuk memilih frame dari jam animasi walau sprite hanya 2..8 frame.
  try {
    const aj = await (await fetch('assets/anim-classes.json')).json();
    const extraAnims = ['18', '796', '812', '831', '836', '837', '981', '1141', '1142', '1148', '1149', '1153', '1154', '1428', '1431', '2322'];
    const mergedIds = [...new Set([
      ...(aj.ids || []).map(String),
      ...extraAnims,
      ...extraAnims.map((x) => `indoor_asset:${x}`),
    ])];
    const ids = mergedIds.join('\n');
    if (wasm.exports.rc_set_anims) {
      const e = new TextEncoder().encode(ids);
      wasm.exports.rc_set_anims(upload(e), e.length);
      stats.animClasses = mergedIds.length;
    }
  } catch (err) {
    stats.animClasses = 0;
    console.warn('anim-classes.json tidak dimuat:', err && err.message);
  }
}

async function main() {
  await boot();
  const txt = window.RC_SCENE_TEXT;
  let enc = new TextEncoder().encode(txt);
  let ptr = upload(enc);
  const rate = wasm.exports.rc_rate ? wasm.exports.rc_rate() : 25;
  let dl = new Uint32Array(0);
  let boxes = [];
  let sceneVerts = new Float32Array(0);

  // Bangun ulang geometri scene untuk satu waktu animasi (tanpa re-parse pack).
  const uploadScene = (ms) => {
    const tS = performance.now();
    stats.tris = wasm.exports.rc_build_at(ptr, enc.length, ms);
    stats.tScene = performance.now() - tS;

    const vlen = wasm.exports.rc_vertex_len();
    const verts = new Float32Array(wasm.exports.memory.buffer, wasm.exports.rc_verts(), vlen).slice();
    sceneVerts = verts;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);

    const dlen = wasm.exports.rc_draw_count();
    dl = new Uint32Array(wasm.exports.memory.buffer, wasm.exports.rc_draws(), dlen).slice();
    stats.subpaths = dlen / 3;
    stats.frame = ms * rate / 1000;

    boxes = [];
    for (let i = 0; i < dl.length; i += 3) {
      const s = dl[i], c = dl[i + 1], tex = dl[i + 2];
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let v = s; v < s + c; v++) {
        const x = verts[v * 7], y = verts[v * 7 + 1];
        if (x < x0) x0 = x; if (y < y0) y0 = y;
        if (x > x1) x1 = x; if (y > y1) y1 = y;
      }
      boxes.push([x0, y0, x1, y1, verts[s * 7 + 2], verts[s * 7 + 3], verts[s * 7 + 4], tex]);
    }
    // Pre-pack all solid-color bbox quads into sqvbo once per scene upload
    let solidCnt = 0;
    solidIdxMap = new Int32Array(boxes.length);
    for (let b = 0; b < boxes.length; b++) {
      if (dl[b * 3 + 2] === 0) solidIdxMap[b] = solidCnt++;
      else solidIdxMap[b] = -1;
    }
    if (solidCnt > 0) {
      const sq = new Float32Array(solidCnt * 42);
      let off = 0;
      for (let b = 0; b < boxes.length; b++) {
        if (solidIdxMap[b] < 0) continue;
        const bx = boxes[b];
        const x0 = bx[0], y0 = bx[1], x1 = bx[2], y1 = bx[3];
        const r = bx[4], g = bx[5], bl = bx[6];
        sq[off++]=x0; sq[off++]=y0; sq[off++]=r; sq[off++]=g; sq[off++]=bl; sq[off++]=-1; sq[off++]=-1;
        sq[off++]=x1; sq[off++]=y0; sq[off++]=r; sq[off++]=g; sq[off++]=bl; sq[off++]=-1; sq[off++]=-1;
        sq[off++]=x0; sq[off++]=y1; sq[off++]=r; sq[off++]=g; sq[off++]=bl; sq[off++]=-1; sq[off++]=-1;
        sq[off++]=x0; sq[off++]=y1; sq[off++]=r; sq[off++]=g; sq[off++]=bl; sq[off++]=-1; sq[off++]=-1;
        sq[off++]=x1; sq[off++]=y0; sq[off++]=r; sq[off++]=g; sq[off++]=bl; sq[off++]=-1; sq[off++]=-1;
        sq[off++]=x1; sq[off++]=y1; sq[off++]=r; sq[off++]=g; sq[off++]=bl; sq[off++]=-1; sq[off++]=-1;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, sqvbo);
      gl.bufferData(gl.ARRAY_BUFFER, sq, sceneHasAnim ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    }
    usePackedQuads = true;
    dirty = true;
  };
  let sceneHasAnim = false;
  const detectSceneAnim = () => {
    try {
      const h = (ms) => {
        wasm.exports.rc_build_at(ptr, enc.length, ms);
        const n = wasm.exports.rc_vertex_len();
        const v = new Float32Array(wasm.exports.memory.buffer, wasm.exports.rc_verts(), n);
        let acc = n >>> 0;
        const step = Math.max(1, Math.floor(n / 2048));
        for (let i = 0; i < n; i += step) acc = Math.imul(acc ^ Math.round(v[i] * 64), 16777619) >>> 0;
        return acc;
      };
      sceneHasAnim = h(0) !== h(200) || h(0) !== h(520);
    } catch { sceneHasAnim = false; }
  };
  detectSceneAnim();
  uploadScene(0);

  let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
  for (const b of boxes) { bx0 = Math.min(bx0, b[0]); by0 = Math.min(by0, b[1]); bx1 = Math.max(bx1, b[2]); by1 = Math.max(by1, b[3]); }
  // Ruang yang dipakai HUD bawah (bar koin/cash + baris kartu Unlocks) dalam
  // piksel CSS. Panel teks kiri sudah tidak dipakai, jadi ruangan melebar
  // penuh seperti layar RC asli, bukan 60% lebar dengan sisa hitam.
  const HUD_RESERVE = () => (innerWidth >= 900 ? 140 : 110);
  const fit = () => {
    const dpr = cvs.width / Math.max(1, innerWidth);
    const reserve = HUD_RESERVE() * dpr;
    const availW = cvs.width * 0.97;
    const availH = Math.max(60 * dpr, cvs.height - reserve) * 0.97;
    view.s = Math.min(availW / (bx1 - bx0), availH / (by1 - by0));
    view.x = cvs.width / 2 - (bx0 + bx1) / 2 * view.s;
    view.y = (cvs.height - reserve) / 2 - (by0 + by1) / 2 * view.s;
    dirty = true;
  };
  fit();
  // koordinat world = piksel art (sama dengan scene.js?v=20261225a), dipakai untuk picking
  window.RCView = {
    view, fit,
    bbox: [bx0, by0, bx1, by1],
    size: () => ({ w: cvs.width, h: cvs.height }),
    toWorld: (sx, sy) => ({ x: (sx * (cvs.width / innerWidth) - view.x) / view.s, y: (sy * (cvs.height / innerHeight) - view.y) / view.s }),
    mark: () => { dirty = true; },
  };

  const q = new Float32Array(42);
  // Loop gambar primitif; `u_view` sudah diset pemanggil (scene atau atlas).
  const drawPrims = () => {
    gl.enable(gl.STENCIL_TEST);
    gl.bindBuffer(gl.ARRAY_BUFFER, qvbo);
    // Bit tanda di draw.tex: fill bitmap (shape bertekstur) memakai dua draw —
    // fan untuk stencil lalu quad bbox bertekstur. Lihat PAT_MARK di lib.rs.
    const PAT = 0x80000000;
    for (let b = 0; b < boxes.length; b++) {
      const bx = boxes[b];
      const start = dl[b * 3], cnt = dl[b * 3 + 1], tex = dl[b * 3 + 2];
      // Tahap 1 fill bitmap: fan ke stencil (even-odd), tanpa warna.
      if (tex === PAT) {
        gl.colorMask(false, false, false, false);
        gl.stencilFunc(gl.ALWAYS, 0, 0xff);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.INVERT);
        gl.bindVertexArray(vao);
        gl.drawArrays(gl.TRIANGLES, start, cnt);
        gl.colorMask(true, true, true, true);
        continue;
      }
      // Tahap 2 fill bitmap: quad bbox dengan UV pattern, dipotong stencil.
      if ((tex & PAT) !== 0) {
        const glt = texCache.get(tex & 0x7fffffff);
        gl.stencilFunc(gl.NOTEQUAL, 0, 0xff);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.ZERO);
        if (!glt) {
          // Tekstur tidak termuat: bersihkan stencil tanpa menulis warna,
          // supaya shape berikutnya tidak mewarisi area ter-invert.
          gl.colorMask(false, false, false, false);
          gl.bindVertexArray(vao);
          gl.drawArrays(gl.TRIANGLES, start, cnt);
          gl.colorMask(true, true, true, true);
          continue;
        }
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, glt);
        gl.uniform1i(U_TEX, 0);
        gl.bindVertexArray(vao);
        gl.drawArrays(gl.TRIANGLES, start, cnt);
        gl.disable(gl.BLEND);
        continue;
      }
      // Quad bitmap: gambar langsung dengan UV asli, tanpa jalur stencil.
      if (tex > 0) {
        const glt = texCache.get(tex);
        if (!glt) continue;
        gl.disable(gl.STENCIL_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, glt);
        gl.uniform1i(U_TEX, 0);
        gl.bindVertexArray(vao);
        gl.drawArrays(gl.TRIANGLES, start, cnt);
        gl.disable(gl.BLEND);
        gl.enable(gl.STENCIL_TEST);
        continue;
      }
      gl.colorMask(false, false, false, false);
      gl.stencilFunc(gl.ALWAYS, 0, 0xff);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.INVERT);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, start, cnt);

      gl.colorMask(true, true, true, true);
      gl.stencilFunc(gl.NOTEQUAL, 0, 0xff);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.ZERO);
      const sidx = usePackedQuads ? solidIdxMap[b] : -1;
      if (sidx >= 0) {
        gl.bindVertexArray(sqvao);
        gl.drawArrays(gl.TRIANGLES, sidx * 6, 6);
      } else {
        const p = [[bx[0], bx[1]], [bx[2], bx[1]], [bx[0], bx[3]], [bx[0], bx[3]], [bx[2], bx[1]], [bx[2], bx[3]]];
        for (let k = 0; k < 6; k++) {
          q[k * 7] = p[k][0]; q[k * 7 + 1] = p[k][1];
          q[k * 7 + 2] = bx[4]; q[k * 7 + 3] = bx[5]; q[k * 7 + 4] = bx[6];
          q[k * 7 + 5] = -1; q[k * 7 + 6] = -1;
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, qvbo);
        gl.bindVertexArray(qvao);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, q);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    }
    gl.disable(gl.STENCIL_TEST);
  };

  const render = () => {
    const t = performance.now();
    // Transparan: latar terang (gradien CSS di hud.css) yang terlihat, bukan
    // kotak hitam. Konteks webgl2 sudah alpha:true.
    gl.clearColor(0, 0, 0, 0);
    gl.stencilMask(0xff);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.useProgram(P);
    gl.uniform4f(U_VIEW, 2 * view.s / cvs.width, -2 * view.s / cvs.height,
      -1 + 2 * view.x / cvs.width, 1 - 2 * view.y / cvs.height);
    drawPrims();
    stats.renderMs = performance.now() - t;
  };

  let frames = 0, last = performance.now(), acc = 0;
  const t0 = performance.now();
  let animOn = true, curFrame = -1;
  const animBtn = document.getElementById('anim');
  const paintAnim = () => {
    if (!animBtn) return;
    animBtn.classList.toggle('off', !animOn);
    animBtn.textContent = animOn ? 'anim: nyala' : 'anim: mati';
  };
  if (animBtn) animBtn.addEventListener('click', () => { animOn = !animOn; paintAnim(); });
  paintAnim();
  // frame global: hanya rebuild saat scene benar-benar punya animasi (di-throttle 8 fps)
  const ANIM_HZ = 10;
  const tickAnim = () => {
    if (!animOn || !sceneHasAnim || document.hidden) return;
    if (window.RC_INTRO?.isOpen?.() || window.RC_STREET_VIEW?.isOpen?.()) return;
    const f = Math.floor((performance.now() - t0) / 1000 * ANIM_HZ);
    if (f === curFrame) return;
    curFrame = f;
    uploadScene(f / ANIM_HZ * 1000);
  };
  const paintHud = () => {
    if (!hud || document.body.classList.contains('rc-orig-hud')) return; // halaman katalog/orig-hud tidak butuh DOM HUD
    // RC_SCENE diisi scene.js?v=20261225a; halaman katalog (?libs=...) tidak memuatnya.
    const nItem = (window.RC_SCENE || []).length;
    hud.innerHTML = `scene <b>${nItem}</b> item · subpath <b>${stats.subpaths}</b> · tri <b>${(stats.tris / 3).toLocaleString()}</b>
lib <b>${stats.tLib.toFixed(0)} ms</b> · pack <b>${stats.tParse.toFixed(0)} ms</b> · build <b>${stats.tScene.toFixed(0)} ms</b> · render <b>${stats.renderMs.toFixed(1)} ms</b> · fps <b>${stats.fps.toFixed(0)}</b>
kelas <b>${stats.classes}</b> · sprite <b>${stats.sprites}</b> · wasm <b>${stats.wasmKB.toFixed(1)} KB</b>
gulir zoom · seret pan`;
  };
  const loop = () => {
    tickAnim();
    if (dirty) { render(); dirty = false; }
    frames++; const now = performance.now(); acc += now - last; last = now;
    if (acc > 350) { stats.fps = frames * 1000 / acc; frames = 0; acc = 0; paintHud(); }
    requestAnimationFrame(loop);
  };
  paintHud();
  loop();
  window.__rcStats = stats;
  /* render sinkron sekali (dipakai panel foto: buffer WebGL masih valid di task
   * yang sama, jadi toDataURL tidak butuh preserveDrawingBuffer) */
  window.__rcRenderNow = () => { render(); };
  // debug: tri untuk satu baris scene (dipakai tools/perobj.cjs)
  window.__rc = wasm;
  // Daftar seluruh kelas terdaftar: "nama<TAB>id" per baris (nama ber-namespace
  // saat lebih dari satu library dimuat, mis. "indoor_asset:WhiteTable1x1").
  window.__rcClassList = () => {
    const p = wasm.exports.rc_class_list(), n = wasm.exports.rc_class_list_len();
    return new TextDecoder().decode(new Uint8Array(wasm.exports.memory.buffer, p, n));
  };
  // Ganti scene saat runtime (dipakai katalog untuk meletakkan kelas yang dipilih).
  window.__rcSetScene = (t) => {
    enc = new TextEncoder().encode(t);
    ptr = upload(enc);
    uploadScene(0);
    dirty = true;
  };
  window.__rcTris = (line) => {
    const e = new TextEncoder().encode(line);
    return wasm.exports.rc_build(upload(e), e.length) / 3;
  };
  // debug: bbox world [x0,y0,x1,y1] + tri untuk satu baris scene
  window.__rcBox = (line) => {
    const e = new TextEncoder().encode(line);
    const tri = wasm.exports.rc_build(upload(e), e.length) / 3;
    const n = wasm.exports.rc_vertex_len();
    const v = new Float32Array(wasm.exports.memory.buffer, wasm.exports.rc_verts(), n);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < n; i += 7) {
      if (v[i] < x0) x0 = v[i]; if (v[i] > x1) x1 = v[i];
      if (v[i + 1] < y0) y0 = v[i + 1]; if (v[i + 1] > y1) y1 = v[i + 1];
    }
    return [x0, y0, x1, y1, tri];
  };
  // Atlas tekstur avatar: render daftar baris scene (kelas avatar_asset) 1:1 pada
  // kotak `size`x`size` di kiri-bawah framebuffer, lalu baca balik RGBA.
  // World 1 unit = 1 px atlas, y=0 di ATAS (sumbu shape SWF), jadi baris hasil
  // readPixels dibalik supaya array yang keluar berurutan atas->bawah.
  // Nama kelas harus sudah terdaftar (assets/avatar_asset/library.json + pack).
  window.__rcAtlas = (lines, size = 256) => {
    const e = new TextEncoder().encode(lines);
    wasm.exports.rc_build(upload(e), e.length);
    const vlen = wasm.exports.rc_vertex_len();
    const verts = new Float32Array(wasm.exports.memory.buffer, wasm.exports.rc_verts(), vlen).slice();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    const dlen = wasm.exports.rc_draw_count();
    const d = new Uint32Array(wasm.exports.memory.buffer, wasm.exports.rc_draws(), dlen).slice();
    const bx = [];
    for (let i = 0; i < d.length; i += 3) {
      const s = d[i], c = d[i + 1];
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let v = s; v < s + c; v++) {
        const x = verts[v * 7], y = verts[v * 7 + 1];
        if (x < x0) x0 = x; if (y < y0) y0 = y;
        if (x > x1) x1 = x; if (y > y1) y1 = y;
      }
      bx.push([x0, y0, x1, y1, verts[s * 7 + 2], verts[s * 7 + 3], verts[s * 7 + 4]]);
    }
    const saveDl = dl, saveBoxes = boxes, savePacked = usePackedQuads;
    dl = d; boxes = bx; usePackedQuads = false;
    gl.viewport(0, 0, size, size);
    gl.clearColor(0, 0, 0, 0);
    gl.stencilMask(0xff);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.useProgram(P);
    gl.uniform4f(U_VIEW, 2 / size, -2 / size, -1, 1);
    drawPrims();
    const px = new Uint8Array(size * size * 4);
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // balik baris: readPixels mulai dari bawah framebuffer
    const row = size * 4, out = new Uint8Array(px.length);
    for (let y = 0; y < size; y++) out.set(px.subarray((size - 1 - y) * row, (size - y) * row), y * row);
    dl = saveDl; boxes = saveBoxes; usePackedQuads = savePacked;
    if (sceneVerts.length) { gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, sceneVerts, gl.DYNAMIC_DRAW); }
    gl.viewport(0, 0, cvs.width, cvs.height);
    dirty = true;
    return out;
  };
  // debug: bangun scene (atau teks scene lain) pada waktu animasi ms -> hash + jumlah subpath/tri
  window.__rcAt = (ms, atxt) => {
    let p = ptr, len = enc.length;
    if (atxt != null) {
      const e = new TextEncoder().encode(atxt);
      p = upload(e); len = e.length;
    }
    wasm.exports.rc_build_at(p, len, ms);
    const n = wasm.exports.rc_vertex_len();
    const v = new Float32Array(wasm.exports.memory.buffer, wasm.exports.rc_verts(), n);
    const d = wasm.exports.rc_draw_count();
    let h = 2166136261 >>> 0;
    for (let i = 0; i < n; i++) h = Math.imul(h ^ Math.round(v[i] * 64), 16777619) >>> 0;
    return { verts: n, subpaths: d / 3, tris: n / 21, hash: h };
  };
  window.__rcRate = rate;
  // ganti scene saat runtime (dipakai uji visual Cave/bitmap & halaman demo)
  let lastSceneStr = txt;
  window.__rcSetScene = (t) => {
    if (t === lastSceneStr) return;
    lastSceneStr = t;
    const e = new TextEncoder().encode(t);
    enc = e;
    ptr = upload(e);
    detectSceneAnim();
    const ms = (sceneHasAnim && animOn && curFrame >= 0) ? (curFrame / ANIM_HZ * 1000) : 0;
    uploadScene(ms);
    dirty = true;
  };
  // Hook uji visual (dipakai checker pattern/avatar): muat library + pack lain
  // tanpa mengubah PACKS default, lalu resolusi teksturnya.
  window.__rcAddLib = async (name) => {
    const lib = await (await fetch(`assets/${name}/library.json`)).text();
    const e = new TextEncoder().encode(sanitizeLibraryJson(name, lib));
    return addLibNs(name, e);
  };
  window.__rcAddPack = async (name) => {
    const txt = await (await fetch(`assets/${name}.pack.json`)).text();
    const e = new TextEncoder().encode(txt);
    return addPackNs(name, e);
  };
  window.__rcLoadTex = (name) => loadTextures(name);
}

let pans = null;
addEventListener('pointerdown', e => { pans = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; });
addEventListener('pointerup', () => { pans = null; });
addEventListener('pointermove', e => {
  if (!pans) return;
  // view.* dalam piksel device, event dalam piksel CSS
  const k = cvs.width / innerWidth;
  view.x = pans.vx + (e.clientX - pans.x) * k;
  view.y = pans.vy + (e.clientY - pans.y) * k;
  dirty = true;
});
cvs.addEventListener('wheel', e => {
  e.preventDefault();
  view.s = Math.max(0.1, Math.min(8, view.s * Math.exp(-e.deltaY * 0.0016)));
  dirty = true;
}, { passive: false });

resize();
main().catch(e => { hud.textContent = 'ERROR ' + e.message; console.error(e); });
