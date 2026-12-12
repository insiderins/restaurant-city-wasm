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
const DATA = { mesh: 'data/avatar-mesh.json', items: 'data/avatar-items.json' };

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
    for (let i = 0; i < n; i++) {
      const v = g.v[i];
      const rx = v[0] * ca - v[1] * sa;   // yaw mengelilingi sumbu Z (tinggi)
      P[i * 3] = cx + (rx - e.cx) * k;
      P[i * 3 + 1] = baseY - (v[2] - e.z0) * k;
      P[i * 3 + 2] = v[2];
    }
    const out = { P, idx: g.i, n };
    this.cache.set(key, out);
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
    ctx.save();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    const tris = [];
    for (const name of meshes) {
      const pr = this.project(name, view);
      if (!pr) continue;
      const mat = this.mesh.meshes[name].mat;
      const col = colors[name] || colors[mat] || '#8aa';
      for (let t = 0; t < pr.idx.length; t += 3) tris.push([this.triDepth(pr, t), pr, t, col]);
    }
    tris.sort((a, b) => a[0] - b[0]);   // painter: jauh dulu
    for (const [, pr, t, col] of tris) {
      const i = pr.idx;
      ctx.beginPath();
      ctx.moveTo(pr.P[i[t] * 3], pr.P[i[t] * 3 + 1]);
      ctx.lineTo(pr.P[i[t + 1] * 3], pr.P[i[t + 1] * 3 + 1]);
      ctx.lineTo(pr.P[i[t + 2] * 3], pr.P[i[t + 2] * 3 + 1]);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
    }
    ctx.restore();
  }
}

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
