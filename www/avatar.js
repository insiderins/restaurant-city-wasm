// Avatar composer — model 3D COLLADA asli (bukan tumpukan shape 2D).
//
// Recon 2026-12-11 (lihat docs/AVATAR.md):
//  - avatar.bin  = database item: <item object="shirt01, armleft, armright" texture="Shirt">
//                  -> item = sekumpulan MESH, plus nama tekstur.
//  - model.bin   = COLLADA 3D: 37 mesh + 36 skin + skeleton Bip01.
//  - engine      = rakit satu bitmap 0..256 dari item (sortItemsByPriority), lalu
//                  render mesh dengan UV channel 1; warna kulit/rambut = uniform.
//  - 326 shape 2D di avatar_asset.swf = isi tekstur / ikon toko (iconName), BUKAN badan.
//
// Jadi jalur render: mesh (pos+uv+index) -> proyeksi -> tekstur digambar runtime.
// Bind shape matrix + bind pose dipakai supaya tiap mesh duduk di ruang avatar.

export const AVATAR_SPACE = 256;   // getBase() menggambar quad 0,0,256,256
const BASE = new URL('.', import.meta.url).href;
const DATA = { mesh: BASE + 'assets/avatar/avatar-mesh.json', items: BASE + 'assets/avatar/avatar-items.json' };

export class AvatarComposer {
  static async load(base = '') {
    const [mesh, items] = await Promise.all([
      fetch(base + DATA.mesh).then(r => r.json()),
      fetch(base + DATA.items).then(r => r.json()).catch(() => null),
    ]);
    return new AvatarComposer(mesh, items);
  }

  constructor(mesh, items) {
    this.mesh = mesh;
    this.items = items;
    this.cache = new Map();    // projected geometry per view
    this.texCache = new Map();
  }

  // --- matriks -------------------------------------------------------------
  // multiply column-major 4x4 (format COLLADA)
  static mul(a, b) {
    const o = new Array(16).fill(0);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
      }
    return o;
  }
  static apply(m, x, y, z) {
    return [
      m[0] * x + m[1] * y + m[2] * z + m[3],
      m[4] * x + m[5] * y + m[6] * z + m[7],
      m[8] * x + m[9] * y + m[10] * z + m[11],
    ];
  }

  // --- proyeksi -----------------------------------------------------------
  // Avatar RC tampil isometrik; sumbu COLLADA Z-up, kamera depan-atas.
  // Mesh avatar sudah berada di ruang akhir (bind pose identitas untuk badan/kepala):
  //   Z = tinggi (pants01 z 11..1413, face0 z 3143..5380)
  //   X = kiri/kanan, Y = kedalaman
  // Node skeleton memakai nama Bone1..13 yang TIDAK ada di COLLADA, jadi skinning
  // tidak bisa direkonstruksi dari file ini; untungnya bind_shape_matrix + bind pose
  // mesh badan/kepala = identitas, jadi posisi mentah sudah benar.
  // Bbox hanya dari mesh inti; mesh mentah SUDAH berada di ruang avatar bersama
  // (pants01 z 11..1413, shirt01 z 1209..3420, face0 z 3143..5380),
  // jadi cukup satu transform global, bukan per-mesh.
  extent() {
    if (this._ext) return this._ext;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const n of CORE) {
      const g = this.mesh.meshes[n];
      if (!g) continue;
      for (const v of g.v) {
        if (v[0] < x0) x0 = v[0]; if (v[2] < z0) z0 = v[2];
        if (v[0] > x1) x1 = v[0]; if (v[2] > z1) z1 = v[2];
      }
    }
    this._ext = { x0, z0, x1, z1, w: x1 - x0, h: z1 - z0, cx: (x0 + x1) / 2 };
    return this._ext;
  }

  project(meshName, view = {}) {
    const yaw = view.yaw ?? 0, fit = view.fit ?? 220, cx = view.cx ?? 128, cy = view.cy ?? 128;
    const key = meshName + '|' + yaw.toFixed(3) + '|' + fit;
    if (this.cache.has(key)) return this.cache.get(key);
    const g = this.mesh.meshes[meshName];
    if (!g) return null;
    const e = this.extent();
    const k = fit / Math.max(e.h || 1, 1);
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const baseY = cy + (e.h / 2) * k;
    const n = g.v.length;
    const P = new Float32Array(n * 3);
    // UV: v[6] = u, v[7] = v; ruang atlas 256x256 dengan v=0 di BAWAH
    // (sumbu shape SWF y ke bawah), jadi baris atlas = (1 - v) * 256.
    const UV = new Float32Array(n * 2);
    const off = MESH_OFFSET[meshName];
    for (let i = 0; i < n; i++) {
      const v = g.v[i];
      const vx = v[0] + (off ? off.x : 0);
      const vy = v[1] + (off ? off.y : 0);
      const vz = v[2] + (off ? off.z : 0);
      const rx = vx * ca - vy * sa;   // yaw mengelilingi sumbu Z (tinggi)
      const ry = vx * sa + vy * ca;   // kedalaman kamera (-Y = depan, +Y = belakang)
      P[i * 3] = cx + (rx - e.cx) * k;
      P[i * 3 + 1] = baseY - (vz - e.z0) * k;
      P[i * 3 + 2] = -ry + vz * 0.35;
      UV[i * 2] = v[6] * ATLAS;
      UV[i * 2 + 1] = (1 - v[7]) * ATLAS;
    }
    const out = { P, UV, idx: g.i, n };
    this.cache.set(key, out);
    return out;
  }

  // Proyeksi berpose: non-indexed per segitiga supaya kaki kiri/kanan bisa digerakkan
  // sendiri (pants01 dibelah dari tanda x centroid; tak ada segitiga yang melintang).
  // pose = { legL, legR, armL, armR } dalam radian, positif = ayun maju ke arah kamera.
  // Sumbu ayun = X; pivot pinggul z=1413, pivot bahu z=3200 (terukur dari mesh).
  // Normal vertex ikut diputar -> shade Lambert per segitiga (S).
  projectPosed(meshName, view = {}, pose = null) {
    const yaw = view.yaw ?? 0, fit = view.fit ?? 220, cx = view.cx ?? 128, cy = view.cy ?? 128;
    const key = 'P|' + meshName + '|' + yaw.toFixed(3) + '|' + fit;
    if (!pose && this.cache.has(key)) return this.cache.get(key);
    const g = this.mesh.meshes[meshName];
    if (!g) return null;
    const e = this.extent();
    const k = fit / Math.max(e.h || 1, 1);
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const baseY = cy + (e.h / 2) * k;
    const nt = g.i.length / 3, n = nt * 3;
    const P = new Float32Array(n * 3), UV = new Float32Array(n * 2);
    const S = new Float32Array(nt), idx = new Uint32Array(n);
    const HIP = 1413, SHO = 3200, NECK = 3550;
    const isHeadMesh = meshName === 'face0' || meshName.startsWith('hair') || meshName.startsWith('hat');
    for (let t = 0; t < nt; t++) {
      const va = g.v[g.i[t * 3]], vb = g.v[g.i[t * 3 + 1]], vc = g.v[g.i[t * 3 + 2]];
      let ang = 0, pz = HIP;
      if (pose) {
        if (meshName === 'pants01') ang = ((va[0] + vb[0] + vc[0]) >= 0 ? pose.legL : pose.legR) || 0;
        else if (meshName === 'armleft') { ang = (pose.armL || 0) + (pose.torsoLean || 0) * 0.5; pz = SHO; }
        else if (meshName === 'armright') { ang = (pose.armR || 0) + (pose.torsoLean || 0) * 0.5; pz = SHO; }
        else if (isHeadMesh && (pose.headPitch || pose.torsoLean)) { ang = (pose.headPitch || 0) + (pose.torsoLean || 0) * 0.6; pz = NECK; }
        else if (meshName === 'shirt01' && pose.torsoLean) { ang = pose.torsoLean; pz = HIP; }
        else if (meshName === 'dress') ang = ((pose.legL || 0) - (pose.legR || 0)) * 0.12 + (pose.torsoLean || 0) * 0.35;
      }
      const cs = Math.cos(ang), sn = Math.sin(ang);
      let nx = 0, ny = 0, nz = 0;
      const off = MESH_OFFSET[meshName];
      for (let j = 0; j < 3; j++) {
        const v = j === 0 ? va : j === 1 ? vb : vc;
        const vx = v[0] + (off ? off.x : 0);
        const vy = v[1] + (off ? off.y : 0);
        const vz = v[2] + (off ? off.z : 0);
        const dz = vz - pz;
        const y1 = vy * cs + dz * sn;          // + = maju (arah -Y, ke kamera)
        const z1 = pz - vy * sn + dz * cs;
        const rx = vx * ca - y1 * sa;
        const ry = vx * sa + y1 * ca;
        const o = t * 3 + j;
        P[o * 3] = cx + (rx - e.cx) * k;
        P[o * 3 + 1] = baseY - (z1 - e.z0) * k;
        P[o * 3 + 2] = -ry + z1 * 0.35;
        UV[o * 2] = v[6] * ATLAS;
        UV[o * 2 + 1] = (1 - v[7]) * ATLAS;
        idx[o] = o;
        const ny1 = v[4] * cs + v[5] * sn, nz1 = -v[4] * sn + v[5] * cs;
        nx += v[3] * ca - ny1 * sa;
        ny += v[3] * sa + ny1 * ca;
        nz += nz1;
      }
      const len = Math.hypot(nx, ny, nz) || 1;
      const d = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / len;
      S[t] = Math.min(1.1, 0.64 + 0.5 * Math.max(0, d));
    }
    const out = { P, UV, idx, n, S };
    if (!pose) this.cache.set(key, out);
    return out;
  }

  // depth = rata-rata Z tri, supaya urutan gambar konsisten
  triDepth(pr, t) {
    const i = pr.idx;
    return (pr.P[i[t] * 3 + 2] + pr.P[i[t + 1] * 3 + 2] + pr.P[i[t + 2] * 3 + 2]) / 3;
  }

  render(ctx, meshes, opt = {}) {
    const view = { yaw: opt.yaw ?? 0, fit: opt.fit ?? 220, cx: opt.cx, cy: opt.cy };
    const colors = opt.colors || {};
    const atlas = opt.atlas || this.atlas || null;
    const meshAtlases = opt.meshAtlases || null;
    const base = ctx.getTransform();   // skala kanvas sprite (mis. 128/256) harus dipertahankan
    const texSet = opt.texMeshes || null;
    ctx.save();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    const tris = [];
    for (const name of meshes) {
      const pr = this.projectPosed(name, view, opt.pose || null);
      if (!pr) continue;
      const mat = this.mesh.meshes[name].mat;
      const col = colors[name] || colors[mat] || '#8aa';
      const mAtlas = (meshAtlases && meshAtlases[name]) || atlas;
      const useTex = mAtlas && (!texSet || texSet.has(name)) ? mAtlas : null;
      for (let t = 0; t < pr.idx.length; t += 3) tris.push([this.triDepth(pr, t), pr, t, col, useTex, pr.S[t / 3]]);
    }
    tris.sort((a, b) => a[0] - b[0]);   // painter: jauh dulu
    // Tekstur: tempel atlas ke tiap triangle lewat peta affine UV->layar.
    // Triangle digelembungkan ~0,35 px dari centroid supaya tidak ada celah
    // rambut (antialias clip) antar-triangle yang berbagi tepi.
    const texTri = (pr, t, texImg) => {
      const i = pr.idx;
      const ia = i[t], ib = i[t + 1], ic = i[t + 2];
      const ax = pr.P[ia * 3], ay = pr.P[ia * 3 + 1];
      const bx = pr.P[ib * 3], by = pr.P[ib * 3 + 1];
      const dx = pr.P[ic * 3], dy = pr.P[ic * 3 + 1];
      const au = pr.UV[ia * 2], av = pr.UV[ia * 2 + 1];
      const bu = pr.UV[ib * 2], bv = pr.UV[ib * 2 + 1];
      const du = pr.UV[ic * 2], dv = pr.UV[ic * 2 + 1];
      const det = (bu - au) * (dv - av) - (du - au) * (bv - av);
      if (!det) return;
      const m11 = ((bx - ax) * (dv - av) - (dx - ax) * (bv - av)) / det;
      const m21 = ((dx - ax) * (bu - au) - (bx - ax) * (du - au)) / det;
      const m12 = ((by - ay) * (dv - av) - (dy - ay) * (bv - av)) / det;
      const m22 = ((dy - ay) * (bu - au) - (by - ay) * (du - au)) / det;
      const tx = ax - m11 * au - m21 * av, ty = ay - m12 * au - m22 * av;
      const gx = (ax + bx + dx) / 3, gy = (ay + by + dy) / 3;
      const grow = (x, y) => [gx + (x - gx) * 1.02, gy + (y - gy) * 1.02];
      const [pax, pay] = grow(ax, ay), [pbx, pby] = grow(bx, by), [pdx, pdy] = grow(dx, dy);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pax, pay); ctx.lineTo(pbx, pby); ctx.lineTo(pdx, pdy);
      ctx.closePath();
      ctx.clip();
      ctx.setTransform(base);
      ctx.transform(m11, m12, m21, m22, tx, ty);
      ctx.drawImage(texImg, 0, 0);
      ctx.restore();
    };
    // Pass 1: isi solid (siluet tubuh/pakaian) supaya mesh tetap utuh.
    for (const [, pr, t, col, , sh] of tris) {
      const i = pr.idx;
      ctx.beginPath();
      ctx.moveTo(pr.P[i[t] * 3], pr.P[i[t] * 3 + 1]);
      ctx.lineTo(pr.P[i[t + 1] * 3], pr.P[i[t + 1] * 3 + 1]);
      ctx.lineTo(pr.P[i[t + 2] * 3], pr.P[i[t + 2] * 3 + 1]);
      ctx.closePath();
      ctx.fillStyle = shade(col, sh);
      ctx.fill();
    }
    // Pass 2: overlay tekstur item (kerah, logo, pola) di atas warna solid —
    // pola engine asli: siluet diisi `textureColour`, lalu bitmap item ditimpa.
    if (atlas) {
      ctx.globalCompositeOperation = 'source-over';
      for (const [, pr, t, , useTex] of tris) if (useTex) texTri(pr, t, useTex);
      // Pass 3: subtle directional shading over textured tris so faces/clothes keep 3D volume
      for (const [, pr, t, , useTex, sh] of tris) {
        if (!useTex || Math.abs(sh - 1) < 0.08) continue;
        const i = pr.idx;
        ctx.beginPath();
        ctx.moveTo(pr.P[i[t] * 3], pr.P[i[t] * 3 + 1]);
        ctx.lineTo(pr.P[i[t + 1] * 3], pr.P[i[t + 1] * 3 + 1]);
        ctx.lineTo(pr.P[i[t + 2] * 3], pr.P[i[t + 2] * 3 + 1]);
        ctx.closePath();
        if (sh < 1) {
          ctx.fillStyle = 'rgba(20,16,24,' + Math.min(0.22, (1 - sh) * 0.45).toFixed(3) + ')';
        } else {
          ctx.fillStyle = 'rgba(255,252,240,' + Math.min(0.10, (sh - 1) * 0.5).toFixed(3) + ')';
        }
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

const ATLAS = 256;
// cahaya dari kiri-atas-depan (kamera melihat ke +Y, jadi depan = -Y)
const LIGHT = (() => { const v = [-0.4, -0.6, 0.7]; const l = Math.hypot(v[0], v[1], v[2]); return v.map(x => x / l); })();
function shade(col, s) {
  if (s === 1) return col;
  const m = /^#([0-9a-f]{6})$/i.exec(col);
  if (!m) return col;
  const num = parseInt(m[1], 16);
  const f = x => Math.max(0, Math.min(255, Math.round(x * s)));
  return 'rgb(' + f(num >> 16) + ',' + f((num >> 8) & 255) + ',' + f(num & 255) + ')';
}
const MESH_OFFSET = {
  // tray/brush/repair diekspor di origin lokal (sekitar z=0 / kaki), bukan ruang tangan.
  // Angkat ke tinggi tangan/dada depan agar waiter & cleaner tidak menyeret properti di lantai.
  tray: { x: -850, y: -780, z: 2150 },
  brush: { x: 0, y: -620, z: 1650 },
  repair: { x: 0, y: -560, z: 1850 },
  // 6 topi ini diekspor dekat origin lokal, bukan ruang kepala (face0/hair01: X~0, Y~-250, crown Z~5900-6200).
  hat01: { x: 788, y: -251, z: 7756 },   // Z:[5950, 8784], center (0, -250)
  hat02: { x: 0, y: -250, z: 5504 },     // Z:[6050, 8504], center (0, -250)
  hat03: { x: 0, y: -250, z: 6100 },     // Z:[6100, 8163], center (0, -250)
  hat07: { x: -124, y: -402, z: 9513 },  // Z:[5900, 9259], center (0, -250) (UV rusak; tidak dirotasi)
  hat09: { x: 0, y: -260, z: 6100 },     // Z:[6100, 8681], center (0, -250)
  hat10: { x: 719, y: 346, z: 6346 },    // Z:[6150, 6935], center (0, -250)
};
const CORE = ['face0', 'pants01', 'shirt01', 'dress', 'armleft', 'armright', 'hair01'];

// --- preset: item -> daftar mesh (sesuai object= di avatar.bin) ------------
export const DEFAULT_AVATAR = {
  meshes: ['face0', 'hair01', 'shirt01', 'pants01', 'armleft', 'armright'],
  skin: '#f6d0a6', hair: '#764a2f',
};
export const CHEF_AVATAR = {
  meshes: ['face0', 'hair07', 'shirt01', 'pants01', 'armleft', 'armright', 'hat04'],
  skin: '#f6d0a6', hair: '#3b2a1a',
};
export const WAITER_AVATAR = {
  meshes: ['face0', 'hair02', 'shirt01', 'pants01', 'armleft', 'armright'],
  skin: '#e8b98d', hair: '#2b1d12',
};

export const MESH_GROUPS = {
  face: ['face0'],
  hair: ['hair01', 'hair02', 'hair03', 'hair04', 'hair05', 'hair06', 'hair07', 'hair08', 'hair09', 'hair10', 'hair13', 'hair14', 'hair15', 'hair17', 'hair18'],
  shirt: ['shirt01'],
  pants: ['pants01'],
  skirt: ['dress'],
  arms: ['armleft', 'armright'],
  hat: ['hat01', 'hat02', 'hat03', 'hat04', 'hat05', 'hat06', 'hat07', 'hat08', 'hat09', 'hat10'],
  held: ['tray', 'bucket', 'brush'],
};
