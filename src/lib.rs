//! rc_lite — inti geometri Restaurant City untuk WebGL2.
//! Tanpa dependensi: parser JSON mini, flattener path (M/L/Q/C), tessellasi fan.
//! Semua koordinat tetap dalam ruang shape asli; transform dikerjakan shader.

use std::collections::{HashMap, HashSet};

#[derive(Clone)]
struct Sub {
    pts: Vec<f32>, // x,y pasangan
    rgb: [f32; 3],
    /// Fill bitmap (`@PatternID_*` di pack): tekstur asli + matriks pattern.
    /// Sebelumnya fill ini jatuh ke `hex_rgb("@PatternID…")` = hitam solid,
    /// jadi 20 shape bertekstur (16 game_asset + 4 avatar) tampil sebagai blok.
    pat: Option<Pat>,
}

/// Definisi fill bitmap satu shape (SVG `pattern`: viewBox + transform + src).
#[derive(Clone)]
struct Pat {
    /// id karakter bitmap di library.json (mis. "580" -> images/580.jpg).
    bmp: String,
    /// Matriks pattern -> ruang shape lokal.
    m: [f32; 6],
    /// Ukuran satu tile pattern (lebar/tinggi) untuk normalisasi UV.
    tw: f32,
    th: f32,
}

struct Shape {
    w: f32,
    h: f32,
    g: [f32; 6],
    subs: Vec<Sub>,
}

/// Karakter bitmap asli (DefineBits/JPEG) di dalam library: digambar sebagai
/// quad tekstur 0..w, 0..h. Sebelumnya karakter ini dibuang diam-diam sehingga
/// sprite UI/Cave yang isinya bitmap tampil kosong.
struct Bmp {
    src: String,
    w: f32,
    h: f32,
    tex: u32, // 1-based; 0 = tidak ada tekstur (fill solid)
}

static mut SHAPES: Option<HashMap<String, Shape>> = None;
static mut IDS: String = String::new();
/// Vertex: x,y,r,g,b,u,v (u = -1 -> solid fill, tekstur diabaikan shader).
static mut VERTS: Vec<f32> = Vec::new();
/// Draw: start,count,tex (stride 3). tex = 0 -> solid.
static mut DRAWS: Vec<u32> = Vec::new();
/// Penanda draw stencil fill bitmap di `DRAWS[..+2]`:
/// `PAT_MARK` = fan stencil, `PAT_MARK | tex` = quad bbox bertekstur.
const PAT_MARK: u32 = 0x8000_0000;
static mut BITMAPS: Option<HashMap<String, Bmp>> = None;
/// Daftar tekstur: "idx\tid\tsrc\n" — host JS memakainya untuk memuat gambar.
static mut TEXS: Vec<String> = Vec::new();
static mut TEX_DUMP: String = String::new();
static mut TEX_DIRTY: bool = true;

/// Satu layer aktif pada satu frame sprite (library.json).
struct Op {
    id: String,
    m: [f32; 6],
}

/// Sprite = displayList kumulatif per frame (seperti `displayList()` di
/// remake/src/assets.js): frame N = state layer setelah op frame 0..N.
/// Frame tanpa perubahan berbagi alokasi yang sama (Rc), jadi murah.
struct Spr {
    frames: Vec<std::rc::Rc<Vec<Op>>>,
}

static mut SPRITES: Option<HashMap<String, Spr>> = None;
static mut CLASSES: Option<HashMap<String, String>> = None;
/// frameRate library (fps) untuk memilih frame dari jam animasi.
static mut RATE: f32 = 25.0;
/// Kelas yang TERBUKTI animasi (punya framescript di library asli). Sprite
/// 2..8 frame di data asli mayoritas varian bentuk/arah, jadi hanya kelas di
/// set ini yang diberi frame dari jam animasi walau jumlah frame-nya kecil.
static mut ANIM: Option<HashSet<String>> = None;

fn anims() -> &'static mut HashSet<String> {
    unsafe {
        if ANIM.is_none() {
            ANIM = Some(HashSet::new());
        }
        ANIM.as_mut().unwrap()
    }
}

fn sprites() -> &'static mut HashMap<String, Spr> {
    unsafe {
        if SPRITES.is_none() {
            SPRITES = Some(HashMap::new());
        }
        SPRITES.as_mut().unwrap()
    }
}

fn classes() -> &'static mut HashMap<String, String> {
    unsafe {
        if CLASSES.is_none() {
            CLASSES = Some(HashMap::new());
        }
        CLASSES.as_mut().unwrap()
    }
}

fn shapes() -> &'static mut HashMap<String, Shape> {
    unsafe {
        if SHAPES.is_none() {
            SHAPES = Some(HashMap::new());
        }
        SHAPES.as_mut().unwrap()
    }
}

fn bitmaps() -> &'static mut HashMap<String, Bmp> {
    unsafe {
        if BITMAPS.is_none() {
            BITMAPS = Some(HashMap::new());
        }
        BITMAPS.as_mut().unwrap()
    }
}

#[no_mangle]
pub extern "C" fn rc_tex_list() -> *const u8 {
    fill_tex_dump();
    unsafe { TEX_DUMP.as_ptr() }
}

#[no_mangle]
pub extern "C" fn rc_tex_list_len() -> u32 {
    fill_tex_dump();
    unsafe { TEX_DUMP.len() as u32 }
}

fn fill_tex_dump() {
    unsafe {
        if !TEX_DIRTY {
            return;
        }
        TEX_DUMP.clear();
        for (i, line) in TEXS.iter().enumerate() {
            TEX_DUMP.push_str(&format!("{}\t{}\n", i + 1, line));
        }
        TEX_DIRTY = false;
    }
}

// ---------- memori untuk JS ----------

#[no_mangle]
pub extern "C" fn rc_alloc(len: usize) -> *mut u8 {
    let mut v: Vec<u8> = Vec::with_capacity(len);
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

#[no_mangle]
pub extern "C" fn rc_reset() {
    unsafe {
        shapes().clear();
        sprites().clear();
        classes().clear();
        bitmaps().clear();
        TEXS.clear();
        TEX_DUMP.clear();
        TEX_DIRTY = true;
        IDS.clear();
        VERTS.clear();
        DRAWS.clear();
    }
}

#[no_mangle]
pub extern "C" fn rc_shape_count() -> u32 {
    unsafe { shapes().len() as u32 }
}

#[no_mangle]
pub extern "C" fn rc_vertex_len() -> u32 {
    unsafe { VERTS.len() as u32 }
}

/// frameRate library (fps) — JS memakainya untuk memilih frame dari jam animasi.
#[no_mangle]
pub extern "C" fn rc_rate() -> f32 {
    unsafe { RATE }
}

#[no_mangle]
pub extern "C" fn rc_verts() -> *const f32 {
    unsafe { VERTS.as_ptr() }
}

#[no_mangle]
pub extern "C" fn rc_draw_count() -> u32 {
    unsafe { DRAWS.len() as u32 }
}

#[no_mangle]
pub extern "C" fn rc_draws() -> *const u32 {
    unsafe { DRAWS.as_ptr() }
}

// ---------- parser JSON mini ----------

enum J {
    Num(f64),
    Str(String),
    Arr(Vec<J>),
    Obj(Vec<(String, J)>),
    Lit,
}

struct P<'a> {
    b: &'a [u8],
    i: usize,
}

impl<'a> P<'a> {
    fn ws(&mut self) {
        while self.i < self.b.len() && matches!(self.b[self.i], b' ' | b'\t' | b'\n' | b'\r') {
            self.i += 1;
        }
    }
    fn peek(&mut self) -> Option<u8> {
        self.ws();
        self.b.get(self.i).copied()
    }
    fn eat(&mut self, c: u8) -> bool {
        self.ws();
        if self.b.get(self.i) == Some(&c) {
            self.i += 1;
            true
        } else {
            false
        }
    }
    fn string(&mut self) -> String {
        self.eat(b'"');
        let mut s = Vec::new();
        while let Some(&c) = self.b.get(self.i) {
            self.i += 1;
            match c {
                b'"' => break,
                b'\\' => {
                    if let Some(&e) = self.b.get(self.i) {
                        self.i += 1;
                        match e {
                            b'n' => s.push(b'\n'),
                            b't' => s.push(b'\t'),
                            b'r' => s.push(b'\r'),
                            b'u' => {
                                // cukup untuk escape umum; simpan placeholder
                                self.i += 4;
                                s.push(b'?');
                            }
                            other => s.push(other),
                        }
                    }
                }
                other => s.push(other),
            }
        }
        String::from_utf8_lossy(&s).into_owned()
    }
    fn number(&mut self) -> f64 {
        self.ws();
        let start = self.i;
        while let Some(&c) = self.b.get(self.i) {
            if c.is_ascii_digit() || matches!(c, b'-' | b'+' | b'.' | b'e' | b'E') {
                self.i += 1;
            } else {
                break;
            }
        }
        std::str::from_utf8(&self.b[start..self.i])
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(0.0)
    }
    fn value(&mut self) -> J {
        match self.peek() {
            Some(b'{') => {
                self.i += 1;
                let mut o = Vec::new();
                loop {
                    match self.peek() {
                        Some(b'}') => {
                            self.i += 1;
                            break;
                        }
                        None => break,
                        _ => {}
                    }
                    let k = self.string();
                    self.eat(b':');
                    let v = self.value();
                    o.push((k, v));
                    if !self.eat(b',') {
                        self.eat(b'}');
                        break;
                    }
                }
                J::Obj(o)
            }
            Some(b'[') => {
                self.i += 1;
                let mut a = Vec::new();
                loop {
                    match self.peek() {
                        Some(b']') => {
                            self.i += 1;
                            break;
                        }
                        None => break,
                        _ => {}
                    }
                    a.push(self.value());
                    if !self.eat(b',') {
                        self.eat(b']');
                        break;
                    }
                }
                J::Arr(a)
            }
            Some(b'"') => J::Str(self.string()),
            Some(b't') => {
                self.i += 4;
                J::Lit
            }
            Some(b'f') => {
                self.i += 5;
                J::Lit
            }
            Some(b'n') => {
                self.i += 4;
                J::Lit
            }
            _ => J::Num(self.number()),
        }
    }
}

// ---------- flatten path ----------

fn hex_rgb(s: &str) -> [f32; 3] {
    let h = s.trim_start_matches('#');
    let v = |a: usize| -> f32 {
        u8::from_str_radix(h.get(a..a + 2).unwrap_or("00"), 16).unwrap_or(0) as f32 / 255.0
    };
    [v(0), v(2), v(4)]
}

struct Fl {
    pts: Vec<f32>,
    cx: f32,
    cy: f32,
    sx: f32,
    sy: f32,
}

impl Fl {
    fn push(&mut self, x: f32, y: f32) {
        self.pts.push(x);
        self.pts.push(y);
    }
    fn quad(&mut self, x0: f32, y0: f32, cx: f32, cy: f32, x1: f32, y1: f32, steps: usize) {
        for k in 1..=steps {
            let t = k as f32 / steps as f32;
            let u = 1.0 - t;
            self.push(
                u * u * x0 + 2.0 * u * t * cx + t * t * x1,
                u * u * y0 + 2.0 * u * t * cy + t * t * y1,
            );
        }
    }
    fn cubic(&mut self, x0: f32, y0: f32, c1x: f32, c1y: f32, c2x: f32, c2y: f32, x1: f32, y1: f32, steps: usize) {
        for k in 1..=steps {
            let t = k as f32 / steps as f32;
            let u = 1.0 - t;
            let (a, b, c, d) = (u * u * u, 3.0 * u * u * t, 3.0 * u * t * t, t * t * t);
            self.push(a * x0 + b * c1x + c * c2x + d * x1, a * y0 + b * c1y + c * c2y + d * y1);
        }
    }
}

fn flatten(d: &str) -> Vec<Vec<f32>> {
    let mut out: Vec<Vec<f32>> = Vec::new();
    let mut f = Fl { pts: Vec::new(), cx: 0.0, cy: 0.0, sx: 0.0, sy: 0.0 };
    let mut toks: Vec<String> = Vec::new();
    let mut cur = String::new();
    for ch in d.chars() {
        if ch.is_ascii_alphabetic() {
            if !cur.is_empty() {
                toks.push(cur.clone());
                cur.clear();
            }
            toks.push(ch.to_string());
        } else if ch == ',' || ch == ' ' {
            if !cur.is_empty() {
                toks.push(cur.clone());
                cur.clear();
            }
        } else {
            cur.push(ch);
        }
    }
    if !cur.is_empty() {
        toks.push(cur);
    }

    let mut cmd = 'M';
    let mut k = 0usize;
    let mut num = |k: &mut usize| -> f32 {
        let v = toks.get(*k).and_then(|s| s.parse::<f32>().ok()).unwrap_or(0.0);
        *k += 1;
        v
    };
    while k < toks.len() {
        if toks[k].len() == 1 && toks[k].chars().next().unwrap().is_ascii_alphabetic() {
            cmd = toks[k].chars().next().unwrap();
            k += 1;
        }
        let rel = cmd.is_ascii_lowercase();
        let (bx, by) = (f.cx, f.cy);
        match cmd.to_ascii_uppercase() {
            'M' => {
                let (x, y) = (num(&mut k), num(&mut k));
                let (nx, ny) = if rel { (bx + x, by + y) } else { (x, y) };
                if f.pts.len() >= 6 {
                    out.push(std::mem::take(&mut f.pts));
                }
                f.sx = nx;
                f.sy = ny;
                f.cx = nx;
                f.cy = ny;
                f.push(nx, ny);
                cmd = if rel { 'l' } else { 'L' };
            }
            'L' => {
                let (x, y) = (num(&mut k), num(&mut k));
                let (nx, ny) = if rel { (bx + x, by + y) } else { (x, y) };
                f.push(nx, ny);
                f.cx = nx;
                f.cy = ny;
            }
            'H' => {
                let x = num(&mut k);
                let nx = if rel { bx + x } else { x };
                f.push(nx, f.cy);
                f.cx = nx;
            }
            'V' => {
                let y = num(&mut k);
                let ny = if rel { by + y } else { y };
                f.push(f.cx, ny);
                f.cy = ny;
            }
            'Q' => {
                let (cx, cy, x, y) = (num(&mut k), num(&mut k), num(&mut k), num(&mut k));
                let (acx, acy, ax, ay) = if rel { (bx + cx, by + cy, bx + x, by + y) } else { (cx, cy, x, y) };
                f.quad(f.cx, f.cy, acx, acy, ax, ay, 8);
                f.cx = ax;
                f.cy = ay;
            }
            'C' => {
                let (c1x, c1y, c2x, c2y, x, y) = (
                    num(&mut k),
                    num(&mut k),
                    num(&mut k),
                    num(&mut k),
                    num(&mut k),
                    num(&mut k),
                );
                let (a1, a2, a3, a4, ax, ay) = if rel {
                    (bx + c1x, by + c1y, bx + c2x, by + c2y, bx + x, by + y)
                } else {
                    (c1x, c1y, c2x, c2y, x, y)
                };
                f.cubic(f.cx, f.cy, a1, a2, a3, a4, ax, ay, 10);
                f.cx = ax;
                f.cy = ay;
            }
            'Z' => {
                if f.pts.len() >= 6 {
                    out.push(std::mem::take(&mut f.pts));
                }
                f.cx = f.sx;
                f.cy = f.sy;
                f.push(f.sx, f.sy);
                cmd = 'M';
            }
            _ => {}
        }
    }
    if f.pts.len() >= 6 {
        out.push(f.pts);
    }
    out.retain(|p| p.len() >= 6);
    out
}

// ---------- muat pack ----------

/// Muat satu pack shapes (`{id:{w,h,g,p:[[path,fill,...],...]}}`).
/// Prefix id dengan namespace pack/library supaya id mentah yang sama di pack
/// berbeda (mis. avatar_asset 411 vs indoor_asset 411) tidak saling menimpa.
fn ns_key(ns: &str, id: &str) -> String {
    if ns.is_empty() {
        return id.to_string();
    }
    let mut s = String::with_capacity(ns.len() + 1 + id.len());
    s.push_str(ns);
    s.push(':');
    s.push_str(id);
    s
}

#[no_mangle]
pub extern "C" fn rc_add_pack(ptr: *const u8, len: usize) -> u32 {
    add_pack("", ptr, len)
}

/// Sama seperti `rc_add_pack`, tapi id shape/pattern diberi namespace `ns`
/// (biasanya nama pack, mis. "indoor_asset"). Wajib dipakai bila lebih dari
/// satu pack dimuat dalam satu sesi.
#[no_mangle]
pub extern "C" fn rc_add_pack_ns(
    ns_ptr: *const u8,
    ns_len: usize,
    ptr: *const u8,
    len: usize,
) -> u32 {
    let ns = unsafe { std::str::from_utf8(std::slice::from_raw_parts(ns_ptr, ns_len)).unwrap_or("") };
    add_pack(ns, ptr, len)
}

fn add_pack(ns: &str, ptr: *const u8, len: usize) -> u32 {
    let buf = unsafe { std::slice::from_raw_parts(ptr, len) };
    let mut p = P { b: buf, i: 0 };
    let root = p.value();
    let mut added = 0u32;
    if let J::Obj(items) = root {
        let map = shapes();
        for (id, v) in items {
            let mut w = 0.0;
            let mut h = 0.0;
            let mut g = [1.0, 0.0, 0.0, 1.0, 0.0, 0.0];
            let mut subs: Vec<Sub> = Vec::new();
            if let J::Obj(fields) = v {
                // Pass 1: definisi fill bitmap (`d:{PatternID_x:{t:"p",m,src,bmp,w,h}}`).
                // Harus dibaca sebelum `p` karena kunci `d` datang setelahnya di JSON.
                let mut defs: HashMap<String, Pat> = HashMap::new();
                for (fk, fv) in &fields {
                    if fk != "d" {
                        continue;
                    }
                    if let J::Obj(dobj) = fv {
                        for (pk, pv) in dobj {
                            if let J::Obj(pf) = pv {
                                let mut bmp = String::new();
                                let mut m = [1.0, 0.0, 0.0, 1.0, 0.0, 0.0];
                                let mut tw = 0.0f32;
                                let mut th = 0.0f32;
                                for (k2, v2) in pf {
                                    match k2.as_str() {
                                        "bmp" => {
                                            if let J::Num(n) = v2 {
                                                bmp = format!("{}", *n as i64);
                                            }
                                        }
                                        "m" => {
                                            if let J::Arr(a) = v2 {
                                                for (i, e) in a.iter().enumerate().take(6) {
                                                    if let J::Num(n) = e {
                                                        m[i] = *n as f32
                                                    }
                                                }
                                            }
                                        }
                                        "w" => tw = jnum(v2).unwrap_or(0.0),
                                        "h" => th = jnum(v2).unwrap_or(0.0),
                                        // cadangan: turunkan id bitmap dari nama berkas
                                        "src" if bmp.is_empty() => {
                                            if let J::Str(s) = v2 {
                                                let f = s.rsplit('/').next().unwrap_or(s);
                                                bmp = f.split('.').next().unwrap_or("").to_string();
                                            }
                                        }
                                        _ => {}
                                    }
                                }
                                if !bmp.is_empty() && tw > 0.0 && th > 0.0 {
                                    defs.insert(
                                        pk.clone(),
                                        Pat { bmp: ns_key(ns, &bmp), m, tw, th },
                                    );
                                }
                            }
                        }
                    }
                }
                for (fk, fv) in fields {
                    match fk.as_str() {
                        "w" => {
                            if let J::Num(n) = fv {
                                w = n as f32
                            }
                        }
                        "h" => {
                            if let J::Num(n) = fv {
                                h = n as f32
                            }
                        }
                        "g" => {
                            if let J::Arr(a) = fv {
                                for (i, e) in a.iter().enumerate().take(6) {
                                    if let J::Num(n) = e {
                                        g[i] = *n as f32
                                    }
                                }
                            }
                        }
                        "p" => {
                            if let J::Arr(a) = fv {
                                for e in a {
                                    if let J::Arr(seg) = e {
                                        let d = match seg.first() {
                                            Some(J::Str(s)) => s.clone(),
                                            _ => continue,
                                        };
                                        // Fill bisa warna hex atau `@PatternID_*` (bitmap).
                                        let (rgb, pat) = match seg.get(1) {
                                            Some(J::Str(s)) if s.starts_with('@') => {
                                                match defs.get(&s[1..]) {
                                                    Some(pt) => ([1.0, 1.0, 1.0], Some(pt.clone())),
                                                    None => ([0.5, 0.5, 0.5], None),
                                                }
                                            }
                                            Some(J::Str(s)) => (hex_rgb(s), None),
                                            _ => ([0.5, 0.5, 0.5], None),
                                        };
                                        for poly in flatten(&d) {
                                            subs.push(Sub { pts: poly, rgb, pat: pat.clone() });
                                        }
                                    }
                                }
                            }
                        }
                        _ => {}
                    }
                }
            }
            if !subs.is_empty() {
                let key = ns_key(ns, &id);
                if let Some(old) = map.insert(key.clone(), Shape { w, h, g, subs }) {
                    let _ = old;
                } else {
                    added += 1;
                }
                unsafe {
                    IDS.push_str(&key);
                    IDS.push('\t');
                    IDS.push_str(&format!("{:.2}\t{:.2}\n", w, h));
                }
            }
        }
    }
    let _ = added;
    unsafe { shapes().len() as u32 }
}

/// Metadata semua shape: `id\tw\th` per baris.
#[no_mangle]
pub extern "C" fn rc_ids_len() -> u32 {
    unsafe { IDS.len() as u32 }
}

#[no_mangle]
pub extern "C" fn rc_ids() -> *const u8 {
    unsafe { IDS.as_ptr() }
}

/// Susun scene. Format: `id;x;y;scale` per baris (id = key pack).
#[no_mangle]
pub extern "C" fn rc_scene(ptr: *const u8, len: usize) -> u32 {
    let txt = unsafe { std::str::from_utf8(std::slice::from_raw_parts(ptr, len)).unwrap_or("") };
    unsafe {
        VERTS.clear();
        DRAWS.clear();
    }
    let map = shapes();
    let mut quads = 0u32;
    for line in txt.lines() {
        let mut it = line.split(';');
        let id = match it.next() {
            Some(s) if !s.is_empty() => s,
            _ => continue,
        };
        let sh = match map.get(id) {
            Some(s) => s,
            None => continue,
        };
        let x: f32 = it.next().and_then(|s| s.trim().parse().ok()).unwrap_or(0.0);
        let y: f32 = it.next().and_then(|s| s.trim().parse().ok()).unwrap_or(0.0);
        let s: f32 = it.next().and_then(|s| s.trim().parse().ok()).unwrap_or(1.0);
        // g = [a,b,c,d,tx,ty]
        let (a, b, c, d, tx, ty) = (sh.g[0], sh.g[1], sh.g[2], sh.g[3], sh.g[4], sh.g[5]);
        unsafe {
            for sub in &sh.subs {
                let n = sub.pts.len() / 2;
                if n < 3 {
                    continue;
                }
                let px = |i: usize| -> (f32, f32) {
                    let x0 = sub.pts[2 * i];
                    let y0 = sub.pts[2 * i + 1];
                    (x + s * (a * x0 + c * y0 + tx), y + s * (b * x0 + d * y0 + ty))
                };
                let start = (VERTS.len() / 5) as u32;
                let (ox, oy) = px(0);
                for i in 1..n - 1 {
                    let (x1, y1) = px(i);
                    let (x2, y2) = px(i + 1);
                    for v in [
                        [ox, oy, sub.rgb[0], sub.rgb[1], sub.rgb[2]],
                        [x1, y1, sub.rgb[0], sub.rgb[1], sub.rgb[2]],
                        [x2, y2, sub.rgb[0], sub.rgb[1], sub.rgb[2]],
                    ] {
                        VERTS.extend_from_slice(&v);
                    }
                }
                let count = (VERTS.len() / 5) as u32 - start;
                DRAWS.push(start);
                DRAWS.push(count);
                quads += count;
            }
        }
    }
    quads
}

// ---------- library.json: grafik sprite ----------

fn mat_mul(a: &[f32; 6], b: &[f32; 6]) -> [f32; 6] {
    // a * b, keduanya [a,b,c,d,tx,ty] gaya SWF (column-major-ish)
    [
        a[0] * b[0] + a[2] * b[1],
        a[1] * b[0] + a[3] * b[1],
        a[0] * b[2] + a[2] * b[3],
        a[1] * b[2] + a[3] * b[3],
        a[0] * b[4] + a[2] * b[5] + a[4],
        a[1] * b[4] + a[3] * b[5] + a[5],
    ]
}

/// Invers matriks affine SWF `[a,b,c,d,tx,ty]` (x' = ax+cy+tx, y' = bx+dy+ty).
fn mat_inv(m: &[f32; 6]) -> [f32; 6] {
    let det = m[0] * m[3] - m[1] * m[2];
    if det.abs() < 1e-9 {
        return [1.0, 0.0, 0.0, 1.0, 0.0, 0.0];
    }
    let (ia, ib, ic, id) = (m[3] / det, -m[1] / det, -m[2] / det, m[0] / det);
    [
        ia,
        ib,
        ic,
        id,
        -(ia * m[4] + ic * m[5]),
        -(ib * m[4] + id * m[5]),
    ]
}

fn jnum(v: &J) -> Option<f32> {
    if let J::Num(n) = v {
        Some(*n as f32)
    } else {
        None
    }
}

fn jstr(v: &J) -> Option<&str> {
    if let J::Str(s) = v {
        Some(s.as_str())
    } else {
        None
    }
}


/// Debug: "subs|pts0,pts1,..." untuk satu id shape.
#[no_mangle]
pub extern "C" fn rc_shape_debug(ptr: *const u8, len: usize) -> u32 {
    let id = unsafe { std::str::from_utf8(std::slice::from_raw_parts(ptr, len)).unwrap_or("") };
    let mut buf = unsafe { DBG.as_mut_ptr() };
    unsafe {
        DBG.clear();
        if let Some(sh) = shapes().get(id) {
            let _ = buf;
            let lens: Vec<String> = sh.subs.iter().map(|s| (s.pts.len() / 2).to_string()).collect();
            DBG.push_str(&format!("{}|{}", sh.subs.len(), lens.join(",")));
        } else {
            DBG.push_str("none");
        }
        DBG.len() as u32
    }
}

#[no_mangle]
pub extern "C" fn rc_shape_debug_ptr() -> *const u8 {
    unsafe { DBG.as_ptr() }
}

pub static mut DBG: String = String::new();

/// Muat library.json: `characters` (shape/sprite) + `classes` (nama -> id).
#[no_mangle]
pub extern "C" fn rc_add_library(ptr: *const u8, len: usize) -> u32 {
    add_library("", ptr, len)
}

/// Sama seperti `rc_add_library`, tapi id karakter/kelas diberi namespace `ns`
/// (harus sama dengan namespace pack pasangannya, mis. "indoor_asset").
#[no_mangle]
pub extern "C" fn rc_add_library_ns(
    ns_ptr: *const u8,
    ns_len: usize,
    ptr: *const u8,
    len: usize,
) -> u32 {
    let ns = unsafe { std::str::from_utf8(std::slice::from_raw_parts(ns_ptr, ns_len)).unwrap_or("") };
    add_library(ns, ptr, len)
}

fn add_library(ns: &str, ptr: *const u8, len: usize) -> u32 {
    let buf = unsafe { std::slice::from_raw_parts(ptr, len) };
    let mut p = P { b: buf, i: 0 };
    let root = p.value();
    let mut n = 0u32;
    if let J::Obj(items) = root {
        for (k, v) in items {
            if k == "frameRate" {
                if let Some(r) = jnum(&v) {
                    unsafe {
                        RATE = r.max(1.0);
                    }
                }
            } else if k == "characters" {
                if let J::Obj(chars) = v {
                    let map = sprites();
                    for (id, cv) in chars {
                        if let J::Obj(fields) = cv {
                            let mut is_sprite = false;
                            let mut is_bitmap = false;
                            let mut bsrc = String::new();
                            let mut bw = 0.0f32;
                            let mut bh = 0.0f32;
                            let mut frames: Vec<std::rc::Rc<Vec<Op>>> = Vec::new();
                            for (fk, fv) in fields {
                                match fk.as_str() {
                                    "type" => {
                                        match jstr(&fv) {
                                            Some("sprite") => is_sprite = true,
                                            Some("bitmap") => is_bitmap = true,
                                            _ => {}
                                        }
                                    }
                                    "src" => bsrc = jstr(&fv).unwrap_or("").to_string(),
                                    "width" => bw = jnum(&fv).unwrap_or(0.0) as f32,
                                    "height" => bh = jnum(&fv).unwrap_or(0.0) as f32,
                                    "frames" => {
                                        if let J::Arr(flist) = fv {
                                            // state layer kumulatif: frame N = op frame 0..N
                                            let mut layers: Vec<(u32, Op)> = Vec::new();
                                            for fr in flist {
                                                let oplist = match fr {
                                                    J::Arr(o) => o,
                                                    _ => continue,
                                                };
                                                for ov in oplist {
                                                    if let J::Obj(ofields) = ov {
                                                        let mut oid = String::new();
                                                        let mut m = [1.0, 0.0, 0.0, 1.0, 0.0, 0.0];
                                                        let mut has_m = false;
                                                        let mut kind = String::new();
                                                        let mut depth = 0u32;
                                                        for (ok, ovv) in ofields {
                                                            match ok.as_str() {
                                                                "op" => kind = jstr(&ovv).unwrap_or("").to_string(),
                                                                "id" => {
                                                                    oid = match &ovv {
                                                                        J::Num(x) => format!("{}", *x as i64),
                                                                        J::Str(s) => s.clone(),
                                                                        _ => String::new(),
                                                                    }
                                                                }
                                                                "matrix" => {
                                                                    if let J::Arr(ma) = ovv {
                                                                        has_m = true;
                                                                        for (i, e) in ma.iter().enumerate().take(6) {
                                                                            if let Some(x) = jnum(e) {
                                                                                m[i] = x;
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                                "depth" => {
                                                                    if let Some(x) = jnum(&ovv) {
                                                                        depth = x as u32
                                                                    }
                                                                }
                                                                _ => {}
                                                            }
                                                        }
                                                        let slot = layers.iter().position(|(d, _)| *d == depth);
                                                        match kind.as_str() {
                                                            "remove" => {
                                                                if let Some(i) = slot {
                                                                    layers.remove(i);
                                                                }
                                                            }
                                                            "place" => {
                                                                if let Some(i) = slot {
                                                                    layers.remove(i);
                                                                }
                                                                if !oid.is_empty() {
                                                                    let id = ns_key(ns, &oid);
                                                                    layers.push((depth, Op { id, m }));
                                                                }
                                                            }
                                                            "move" | "replace" => {
                                                                if let Some(i) = slot {
                                                                    // place reset id; move/replace pertahankan id lama
                                                                    if kind == "replace" && !oid.is_empty() {
                                                                        layers[i].1.id = ns_key(ns, &oid);
                                                                    }
                                                                    if has_m {
                                                                        layers[i].1.m = m;
                                                                    }
                                                                }
                                                            }
                                                            _ => {}
                                                        }
                                                    }
                                                }
                                                layers.sort_by_key(|(d, _)| *d);
                                                let snap: Vec<Op> = layers
                                                    .iter()
                                                    .map(|(_, o)| Op { id: o.id.clone(), m: o.m })
                                                    .collect();
                                                let same = match frames.last() {
                                                    Some(prev) => {
                                                        prev.len() == snap.len()
                                                            && prev.iter().zip(snap.iter()).all(|(a, b)| {
                                                                a.id == b.id && a.m == b.m
                                                            })
                                                    }
                                                    None => false,
                                                };
                                                if same {
                                                    frames.push(std::rc::Rc::clone(frames.last().unwrap()));
                                                } else {
                                                    frames.push(std::rc::Rc::new(snap));
                                                }
                                            }
                                        }
                                    }
                                    _ => {}
                                }
                            }
                            if is_bitmap {
                                if !bsrc.is_empty() && bw > 0.0 && bh > 0.0 {
                                    let key = ns_key(ns, &id);
                                    let tex = unsafe {
                                        TEXS.push(format!("{}\t{}\t{}x{}", key, bsrc, bw, bh));
                                        TEX_DIRTY = true;
                                        TEXS.len() as u32
                                    };
                                    bitmaps().insert(
                                        key,
                                        Bmp { src: bsrc, w: bw, h: bh, tex },
                                    );
                                    n += 1;
                                }
                            } else if is_sprite && !frames.is_empty() {
                                map.insert(ns_key(ns, &id), Spr { frames });
                                n += 1;
                            }
                        }
                    }
                }
            } else if k == "classes" {
                if let J::Obj(cl) = v {
                    let cm = classes();
                    for (name, idv) in cl {
                        let id = match &idv {
                            J::Num(x) => format!("{}", *x as i64),
                            J::Str(s) => s.clone(),
                            _ => continue,
                        };
                        cm.insert(name, ns_key(ns, &id));
                    }
                }
            }
        }
    }
    n
}

#[no_mangle]
pub extern "C" fn rc_sprite_count() -> u32 {
    unsafe { sprites().len() as u32 }
}

#[no_mangle]
pub extern "C" fn rc_class_count() -> u32 {
    unsafe { classes().len() as u32 }
}

/// Cari id karakter dari nama kelas (mis. "WhiteTable1x1").
#[no_mangle]
pub extern "C" fn rc_class_id(ptr: *const u8, len: usize) -> u32 {
    let name = unsafe { std::str::from_utf8(std::slice::from_raw_parts(ptr, len)).unwrap_or("") };
    match classes().get(name) {
        // id bisa ber-namespace ("indoor_asset:411") — ambil bagian numeriknya.
        Some(id) => id.rsplit(':').next().unwrap_or("").parse().unwrap_or(0),
        None => 0,
    }
}

/// Nama kelas -> id, keduanya dipisah TAB per baris.
#[no_mangle]
pub extern "C" fn rc_class_list() -> *const u8 {
    unsafe {
        let mut s = String::new();
        for (k, v) in classes().iter() {
            s.push_str(k);
            s.push('\t');
            s.push_str(v);
            s.push('\n');
        }
        CLASS_DUMP = s;
        CLASS_DUMP.as_ptr()
    }
}

static mut CLASS_DUMP: String = String::new();

#[no_mangle]
pub extern "C" fn rc_class_list_len() -> u32 {
    unsafe { CLASS_DUMP.len() as u32 }
}

/// Emit satu karakter (shape atau sprite) dengan matriks induk pada frame animasi tertentu.
fn emit_char(id: &str, parent: &[f32; 6], out: &mut u32, depth: u32, frame: u32) {
    if depth > 12 {
        return;
    }
    let map = shapes();
    if let Some(sh) = map.get(id) {
        unsafe {
        let g = sh.g;
        let m = mat_mul(parent, &g);
        let mut tris: Vec<[f32; 5]> = Vec::new();
        tris.reserve(sh.subs.iter().map(|s| s.pts.len()).sum::<usize>());
        for sub in &sh.subs {
            let n = sub.pts.len() / 2;
            if n < 3 {
                continue;
            }
            let px = |i: usize| -> (f32, f32) {
                let x = sub.pts[2 * i];
                let y = sub.pts[2 * i + 1];
                (m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5])
            };
            let start = (VERTS.len() / 7) as u32;
            let (ox, oy) = px(0);
            let mut bx0 = ox;
            let mut by0 = oy;
            let mut bx1 = ox;
            let mut by1 = oy;
            for i in 1..n - 1 {
                let (x1, y1) = px(i);
                let (x2, y2) = px(i + 1);
                bx0 = bx0.min(x1).min(x2);
                by0 = by0.min(y1).min(y2);
                bx1 = bx1.max(x1).max(x2);
                by1 = by1.max(y1).max(y2);
                for v in [
                    [ox, oy, sub.rgb[0], sub.rgb[1], sub.rgb[2], -1.0, -1.0],
                    [x1, y1, sub.rgb[0], sub.rgb[1], sub.rgb[2], -1.0, -1.0],
                    [x2, y2, sub.rgb[0], sub.rgb[1], sub.rgb[2], -1.0, -1.0],
                ] {
                    VERTS.extend_from_slice(&v);
                }
            }
            let count = (VERTS.len() / 7) as u32 - start;
            // Fill bitmap: fan dipakai sebagai stencil even-odd (menangani path
            // cekung/berlubang), lalu quad bbox bertekstur mengisi area itu
            // dengan UV dari matriks pattern. Tanpa ini fill jatuh ke warna solid.
            let ptex = match &sub.pat {
                Some(pt) => bitmaps().get(&pt.bmp).map(|b| b.tex).filter(|t| *t > 0),
                None => None,
            };
            match (sub.pat.as_ref(), ptex) {
                (Some(pt), Some(tex)) => {
                    DRAWS.push(start);
                    DRAWS.push(count);
                    DRAWS.push(PAT_MARK);
                    // world -> pattern space = invers(m_matrix_sah * m_pattern)
                    let mp = mat_mul(&m, &pt.m);
                    let inv = mat_inv(&mp);
                    let uv = |x: f32, y: f32| -> (f32, f32) {
                        let qx = inv[0] * x + inv[2] * y + inv[4];
                        let qy = inv[1] * x + inv[3] * y + inv[5];
                        if pt.tw > 0.0 && pt.th > 0.0 {
                            (qx / pt.tw, qy / pt.th)
                        } else {
                            (qx, qy)
                        }
                    };
                    let corners = [
                        (bx0, by0),
                        (bx1, by0),
                        (bx0, by1),
                        (bx0, by1),
                        (bx1, by0),
                        (bx1, by1),
                    ];
                    let qs = (VERTS.len() / 7) as u32;
                    for (cx, cy) in corners {
                        let (u, v) = uv(cx, cy);
                        VERTS.extend_from_slice(&[cx, cy, 1.0, 1.0, 1.0, u, v]);
                    }
                    DRAWS.push(qs);
                    DRAWS.push(6);
                    DRAWS.push(PAT_MARK | tex);
                    *out += count + 6;
                }
                _ => {
                    DRAWS.push(start);
                    DRAWS.push(count);
                    DRAWS.push(0);
                    *out += count;
                }
            }
        }
        let _ = tris;
        }
        return;
    }
    // Karakter bitmap: quad 0..w / 0..h dengan UV penuh. Digambar langsung oleh
    // host (bukan lewat jalur stencil), karena isinya memang satu gambar.
    if let Some(b) = bitmaps().get(id) {
        let m = mat_mul(parent, &[1.0, 0.0, 0.0, 1.0, 0.0, 0.0]);
        let (w, h) = (b.w, b.h);
        let tex = b.tex;
        let p = |x: f32, y: f32| -> (f32, f32) {
            (m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5])
        };
        let (x0, y0) = p(0.0, 0.0);
        let (x1, y1) = p(w, 0.0);
        let (x2, y2) = p(0.0, h);
        let (x3, y3) = p(w, h);
        let start = unsafe { (VERTS.len() / 7) as u32 };
        unsafe {
            let quad: [[f32; 7]; 6] = [
                [x0, y0, 1.0, 1.0, 1.0, 0.0, 0.0],
                [x1, y1, 1.0, 1.0, 1.0, 1.0, 0.0],
                [x2, y2, 1.0, 1.0, 1.0, 0.0, 1.0],
                [x2, y2, 1.0, 1.0, 1.0, 0.0, 1.0],
                [x1, y1, 1.0, 1.0, 1.0, 1.0, 0.0],
                [x3, y3, 1.0, 1.0, 1.0, 1.0, 1.0],
            ];
            for v in quad {
                VERTS.extend_from_slice(&v);
            }
            DRAWS.push(start);
            DRAWS.push(6);
            DRAWS.push(tex);
        }
        *out += 6;
        return;
    }
    let sp = sprites();
    if let Some(s) = sp.get(id) {
        // frame sudah terurut depth; frame terakhir dipakai bila frame > jumlah frame
        if s.frames.is_empty() {
            return;
        }
        let fi = (frame as usize).min(s.frames.len() - 1);
        for op in s.frames[fi].iter() {
            let m = mat_mul(parent, &op.m);
            emit_char(&op.id, &m, out, depth + 1, frame);
        }
    }
}

/// Bangun scene dari daftar `nama_atau_id;x;y;scale;flipx[;frame]`.
/// Frame yang tak diberikan dipilih lewat `frame_ms` (jam animasi) memakai
/// `frameRate` library: frame = floor(ms/1000*rate) % jumlah frame sprite.
fn build(txt: &str, frame_ms: f64) -> u32 {
    unsafe {
        VERTS.clear();
        DRAWS.clear();
    }
    let mut tris = 0u32;
    for line in txt.lines() {
        if line.trim().is_empty() {
            continue;
        }
        let mut it = line.split(';');
        let key = it.next().unwrap_or("");
        if key.is_empty() {
            continue;
        }
        let x: f32 = it.next().and_then(|s| s.trim().parse().ok()).unwrap_or(0.0);
        let y: f32 = it.next().and_then(|s| s.trim().parse().ok()).unwrap_or(0.0);
        let sc: f32 = it.next().and_then(|s| s.trim().parse().ok()).unwrap_or(1.0);
        let flip: f32 = it.next().and_then(|s| s.trim().parse().ok()).unwrap_or(1.0);
        let forced: Option<f32> = it.next().and_then(|s| s.trim().parse().ok());
        let id = match classes().get(key) {
            Some(v) => v.clone(),
            None => {
                // Jaring pengaman: baris scene bisa memakai id mentah (mis. "411")
                // sementara kelas tersimpan ber-namespace ("indoor_asset:411").
                let suffix = format!(":{}", key);
                let mut hit: Option<String> = None;
                for v in classes().values() {
                    if v.ends_with(&suffix) {
                        hit = Some(v.clone());
                        break;
                    }
                }
                hit.unwrap_or_else(|| key.to_string())
            }
        };
        let frame = match forced {
            Some(f) => f.max(0.0) as u32,
            None => {
                let n = sprites().get(&id).map(|s| s.frames.len()).unwrap_or(1).max(1);
                // Animasi menurut jam hanya untuk sprite ber-frame banyak (pintu 36,
                // kompor 20) ATAU kelas yang punya framescript (tools/gen-anim-classes.py).
                // Sprite 2..8 frame lain adalah varian bentuk/arah (kursi 4 arah,
                // meja 2 varian); memilihnya dari jam membuat kursi berubah bentuk.
                let proven = anims().contains(&id) || anims().contains(key);
                if n >= 9 || proven {
                    let rate = unsafe { RATE } as f64;
                    ((frame_ms.max(0.0) / 1000.0 * rate) as u32) % n as u32
                } else {
                    0
                }
            }
        };
        let base = [sc * flip, 0.0, 0.0, sc, x, y];
        emit_char(&id, &base, &mut tris, 0, frame);
    }
    tris
}

/// Daftar kelas beranimasi terbukti, satu nama per baris (nama ternormalisasi
/// atau ber-namespace). Dipanggil app.js setelah library dimuat.
#[no_mangle]
pub extern "C" fn rc_set_anims(ptr: *const u8, len: usize) {
    let txt = unsafe { std::str::from_utf8(std::slice::from_raw_parts(ptr, len)).unwrap_or("") };
    let set = anims();
    set.clear();
    for line in txt.lines() {
        let t = line.trim();
        if !t.is_empty() {
            set.insert(t.to_string());
        }
    }
}

/// Scene statis (frame 0). Kompatibel dengan pemanggil lama.
#[no_mangle]
pub extern "C" fn rc_build(ptr: *const u8, len: usize) -> u32 {
    let txt = unsafe { std::str::from_utf8(std::slice::from_raw_parts(ptr, len)).unwrap_or("") };
    build(txt, 0.0)
}

/// Scene pada jam animasi `frame_ms` (ms sejak mulai). Teks scene sama, tanpa re-parse pack.
#[no_mangle]
pub extern "C" fn rc_build_at(ptr: *const u8, len: usize, frame_ms: f64) -> u32 {
    let txt = unsafe { std::str::from_utf8(std::slice::from_raw_parts(ptr, len)).unwrap_or("") };
    build(txt, frame_ms)
}

#[cfg(test)]
mod tests {
    #[test]
    fn flat_quad() {
        let r = super::flatten("M0.0 -76.6 L40.0 -96.6 40.0 20.3 0.0 40.3 0.0 -76.6");
        println!("subpaths {} lens {:?}", r.len(), r.iter().map(|p| p.len()).collect::<Vec<_>>());
        assert_eq!(r.len(), 1);
        assert_eq!(r[0].len() / 2, 5);
    }
}
