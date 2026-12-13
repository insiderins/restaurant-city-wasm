#!/usr/bin/env python3
"""swf_writer.py — penulis SWF biner (FWS) minimal, tanpa dependensi.

Cakupan tag: FileAttributes, SetBackgroundColor, DefineShape3, DefineSprite,
PlaceObject2, ShowFrame, End, ExportAssets, DefineBitsJPEG2, DefineBitsLossless2.

Semua bit-field SWF (RECT, MATRIX, CXFORM, shape records) ditulis MSB-first
sesuai spesifikasi SWF, dan di-align ke byte sebelum field berikutnya.
"""
from __future__ import annotations

import struct
import zlib

TWIPS = 20.0  # 1 px = 20 twips


# ---------------------------------------------------------------- bit helpers
def signed_bits(v: int) -> int:
    """Jumlah bit minimum agar `v` masuk sebagai nilai bertanda."""
    v = int(v)
    b = 1
    while not (-(1 << (b - 1)) <= v <= (1 << (b - 1)) - 1):
        b += 1
    return b


class BitWriter:
    """Packer bit MSB-first (urutan bit SWF)."""

    def __init__(self) -> None:
        self.buf = bytearray()
        self.cur = 0
        self.n = 0

    def bit(self, v: int) -> None:
        self.cur = (self.cur << 1) | (int(v) & 1)
        self.n += 1
        if self.n == 8:
            self.buf.append(self.cur)
            self.cur = 0
            self.n = 0

    def bits(self, value: int, count: int, signed: bool = False) -> None:
        if count <= 0:
            return
        value = int(value)
        if signed and value < 0:
            value += 1 << count
        for i in range(count - 1, -1, -1):
            self.bit((value >> i) & 1)

    def ub(self, value: int, count: int) -> None:
        self.bits(value, count, False)

    def sb(self, value: int, count: int) -> None:
        self.bits(value, count, True)

    def align(self) -> None:
        while self.n:
            self.bit(0)

    def getvalue(self) -> bytes:
        self.align()
        return bytes(self.buf)


# ------------------------------------------------------------- struktural SWF
def write_rect(w: BitWriter, xmin: float, xmax: float, ymin: float, ymax: float) -> None:
    """RECT dalam twips (input px)."""
    vals = [int(round(v * TWIPS)) for v in (xmin, xmax, ymin, ymax)]
    nbits = max(signed_bits(v) for v in vals)
    w.ub(nbits, 5)
    for v in vals:
        w.sb(v, nbits)


def _fixed16(v: float) -> int:
    """TWIPS fixed 16.16 untuk matrix (input px)."""
    return int(round(float(v) * TWIPS * 65536.0))


def write_matrix(w: BitWriter, a: float, b: float, c: float, d: float,
                 tx: float, ty: float) -> None:
    """MATRIX: scale (a,d), rotasi/skew (b,c), translasi (tx,ty) dalam px."""
    has_scale = abs(a - 1.0) > 1e-6 or abs(d - 1.0) > 1e-6
    w.bit(1 if has_scale else 0)
    if has_scale:
        sx, sy = _fixed16(a), _fixed16(d)
        nb = max(signed_bits(sx), signed_bits(sy))
        w.ub(nb, 5)
        w.sb(sx, nb)
        w.sb(sy, nb)
    has_rot = abs(b) > 1e-6 or abs(c) > 1e-6
    w.bit(1 if has_rot else 0)
    if has_rot:
        r0, r1 = _fixed16(b), _fixed16(c)
        nb = max(signed_bits(r0), signed_bits(r1))
        w.ub(nb, 5)
        w.sb(r0, nb)
        w.sb(r1, nb)
    itx = int(round(tx * TWIPS))
    ity = int(round(ty * TWIPS))
    nb = max(1, signed_bits(itx), signed_bits(ity))
    w.ub(nb, 5)
    w.sb(itx, nb)
    w.sb(ity, nb)


def write_cxform(w: BitWriter, cx) -> None:
    """CXFORMWITHALPHA dari [mR,mG,mB,mA, aR,aG,aB,aA] (mult 0..n, add -255..255)."""
    mult = cx[:4]
    add = cx[4:8]
    has_add = any(abs(v) > 1e-9 for v in add)
    add_ints = [int(round(v)) for v in add]
    has_add = has_add or any(add_ints)
    has_mult = any(abs(v - 1.0) > 1e-9 for v in mult)
    mult_ints = [int(round(v * 256)) for v in mult]
    has_mult = has_mult or any(v != 256 for v in mult_ints)
    nb = 1
    for v in mult_ints:
        nb = max(nb, signed_bits(v))
    for v in add_ints:
        nb = max(nb, signed_bits(v))
    w.ub(1 if has_add else 0, 1)
    w.ub(1 if has_mult else 0, 1)
    w.ub(nb, 4)
    if has_mult:
        for v in mult_ints:
            w.sb(v, nb)
    if has_add:
        for v in add_ints:
            w.sb(v, nb)


def tag(code: int, body: bytes) -> bytes:
    if len(body) < 0x3F:
        return struct.pack("<H", (code << 6) | len(body)) + body
    return struct.pack("<HI", (code << 6) | 0x3F, len(body)) + body


def pstr(s: str) -> bytes:
    raw = s.encode("utf-8")
    return raw + b"\x00"


# --------------------------------------------------------------- fill styles
def _fill_array(styles) -> bytes:
    """FillStyleArray (DefineShape3). Satu bit-stream kontinu: item gradient
    memakai MATRIX bit-packed, jadi tidak boleh ada padding di antaranya."""
    n = len(styles)
    w = BitWriter()
    if n >= 0xFF:
        w.ub(0xFF, 8)
        w.ub(n, 16)
    else:
        w.ub(n, 8)
    for fill in styles:
        if fill["kind"] == "solid":
            r, g, b, a = fill["rgba"]
            w.ub(0x00, 8)
            for v in (r, g, b, a):
                w.ub(v, 8)
        else:
            w.ub(0x12 if fill["kind"] == "radial" else 0x10, 8)
            write_matrix(w, *fill["matrix"])
            # MATRIX di dalam FILLSTYLE diakhiri padding ke batas byte (SWF spec §2.2).
            # Tanpa ini header gradient (Spread/Interp/NumGradients) terbaca bergeser
            # dan FillStyleArray membaca jumlah entri sampah.
            w.align()
            stops = fill["stops"]
            w.ub(((fill.get("spread") or 0) << 6) | (len(stops) & 0x0F), 8)
            for ratio, rgba in stops:
                w.ub(max(0, min(255, int(round(ratio * 255)))), 8)
                for v in rgba:
                    w.ub(v, 8)
    return w.getvalue()


def gradient_fill(spec: dict) -> dict:
    """Ubah definisi gradient pack jadi fill style (matrix + stops)."""
    stops = []
    for st in spec.get("s") or []:
        ratio, col, alpha = st[0], st[1], (st[2] if len(st) > 2 else 1.0)
        stops.append((float(ratio), _hex_rgba(col, alpha)))
    if len(stops) < 2:
        stops = [(0.0, (128, 128, 128, 255)), (1.0, (128, 128, 128, 255))]
    spread = {"pad": 0, "reflect": 1, "repeat": 2}.get(spec.get("sp"), 0)
    return {"kind": "radial" if spec.get("t") == "r" else "linear",
            "matrix": spec.get("m") or [1, 0, 0, 1, 0, 0],
            "stops": stops, "spread": spread}


def _line_array(styles) -> bytes:
    n = len(styles)
    if n >= 0xFF:
        return b"\xff" + struct.pack("<H", n)
    return bytes([n])


def _fill_bits(n: int) -> int:
    return max(1, n.bit_length())


# --------------------------------------------------------- path (SVG subset)
def parse_path(d: str):
    """Ubah string path pack ("M.. Q.. L..") jadi list perintah absolut.

    Hasil: [("M", x, y), ("L", x, y), ("Q", cx, cy, x, y), ("Z",)]
    Semua koordinat px, absolut.
    """
    import re

    toks = re.findall(r"[MLQCZmlqcz]|-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?", d)
    out = []
    cmd = None
    nums: list[float] = []
    cx = cy = 0.0
    sx = sy = 0.0

    def flush(c: str, vals: list[float]):
        nonlocal cx, cy, sx, sy
        i = 0
        while i < len(vals):
            if c == "M":
                x, y = vals[i], vals[i + 1]
                i += 2
                out.append(("M", x, y))
                sx, sy = x, y
                cx, cy = x, y
                c = "L"  # subpath berlanjut sebagai garis
            elif c == "L":
                x, y = vals[i], vals[i + 1]
                i += 2
                out.append(("L", x, y))
                cx, cy = x, y
            elif c == "Q":
                qx, qy, x, y = vals[i], vals[i + 1], vals[i + 2], vals[i + 3]
                i += 4
                out.append(("Q", qx, qy, x, y))
                cx, cy = x, y
            elif c == "C":
                # Kubik (SVG hasil ekspor font): ratakan jadi potongan garis.
                # Pack RC memakai Q, tapi SVG `<defs>` glyph FFDec memakai C.
                x0, y0 = cx, cy
                c1x, c1y, c2x, c2y, x, y = vals[i:i + 6]
                i += 6
                for k in range(1, 7):
                    t = k / 6.0
                    mt = 1.0 - t
                    px = (mt ** 3 * x0 + 3 * mt * mt * t * c1x
                          + 3 * mt * t * t * c2x + t ** 3 * x)
                    py = (mt ** 3 * y0 + 3 * mt * mt * t * c1y
                          + 3 * mt * t * t * c2y + t ** 3 * y)
                    out.append(("L", px, py))
                cx, cy = x, y
            else:
                break

    for t in toks:
        if t.isalpha():
            if cmd is not None and nums:
                flush(cmd, nums)
            nums = []
            cmd = t.upper()
            if cmd == "Z":
                out.append(("Z",))
                cx, cy = sx, sy
                cmd = None
        else:
            nums.append(float(t))
    if cmd is not None and nums:
        flush(cmd, nums)
    return out


def _hex_rgba(s: str, alpha: float = 1.0):
    s = (s or "#000000").lstrip("#")
    if len(s) == 8:
        r, g, b, a = (int(s[i:i + 2], 16) for i in (0, 2, 4, 6))
        return r, g, b, a
    if len(s) == 3:
        s = "".join(c * 2 for c in s)
    r, g, b = (int(s[i:i + 2], 16) for i in (0, 2, 4))
    return r, g, b, int(round(max(0.0, min(1.0, alpha)) * 255))


def define_shape3(shape_id: int, bounds, items, gradients=None) -> bytes:
    """DefineShape3 dari item pack: [[path, "#rrggbb"|"@gradientN", alpha], ...].

    `gradients` = dict nama -> spec gradient (field `d` di pack).
    """
    gradients = gradients or {}
    fills = []
    paths = []
    stats = {"solid": 0, "gradient": 0, "pattern_fallback": 0}
    for it in items:
        d = it[0]
        alpha = 1.0
        if len(it) > 2 and isinstance(it[2], (int, float)):
            alpha = float(it[2])
        paint = str(it[1])
        if paint.startswith("#"):
            fill = {"kind": "solid", "rgba": _hex_rgba(paint, alpha)}
            stats["solid"] += 1
        elif paint.startswith("@") and paint[1:] in gradients:
            fill = gradient_fill(gradients[paint[1:]])
            stats["gradient"] += 1
        else:
            # @PatternID_* (bitmap fill): data bitmap tidak ikut pack → abu-abu
            fill = {"kind": "solid", "rgba": (128, 128, 128,
                                              int(round(alpha * 255)))}
            stats["pattern_fallback"] += 1
        if fill not in fills:
            fills.append(fill)
        paths.append((d, fills.index(fill) + 1))
    if stats["pattern_fallback"]:
        stats["warn_pattern"] = True

    body = bytearray()
    body += struct.pack("<H", shape_id)
    bw = BitWriter()
    write_rect(bw, bounds[0], bounds[2], bounds[1], bounds[3])
    body += bw.getvalue()
    body += _fill_array(fills)
    body += _line_array([])
    nfill = _fill_bits(len(fills))
    body += bytes([(nfill << 4) | 0])

    rw = BitWriter()
    for d, fidx in paths:
        cmds = parse_path(d)
        if not cmds or cmds[0][0] != "M":
            continue
        cur_x = cmds[0][1]
        cur_y = cmds[0][2]
        start_x, start_y = cur_x, cur_y
        # non-edge record: MoveTo + FillStyle1
        rw.ub(0, 1)  # TypeFlag
        rw.ub(0, 1)  # StateNewStyles
        rw.ub(0, 1)  # StateLineStyle
        rw.ub(1, 1)  # StateFillStyle1
        rw.ub(0, 1)  # StateFillStyle0
        rw.ub(1, 1)  # StateMoveTo
        tx = int(round(cur_x * TWIPS))
        ty = int(round(cur_y * TWIPS))
        nb = max(1, signed_bits(tx), signed_bits(ty))
        rw.ub(nb, 5)
        rw.sb(tx, nb)
        rw.sb(ty, nb)
        rw.ub(fidx, nfill)

        prev_x, prev_y = cur_x, cur_y
        for c in cmds[1:]:
            if c[0] == "L":
                nx, ny = c[1], c[2]
                dx = int(round((nx - prev_x) * TWIPS))
                dy = int(round((ny - prev_y) * TWIPS))
                nbits = max(2, signed_bits(dx), signed_bits(dy))
                if nbits > 17:
                    nbits = 17
                rw.ub(1, 1)  # TypeFlag (edge)
                rw.ub(1, 1)  # StraightFlag
                rw.ub(nbits - 2, 4)
                rw.ub(1, 1)  # GeneralLineFlag
                rw.sb(dx, nbits)
                rw.sb(dy, nbits)
                prev_x, prev_y = nx, ny
            elif c[0] == "Q":
                qx, qy, ax, ay = c[1], c[2], c[3], c[4]
                dq_x = int(round((qx - prev_x) * TWIPS))
                dq_y = int(round((qy - prev_y) * TWIPS))
                da_x = int(round((ax - prev_x) * TWIPS))
                da_y = int(round((ay - prev_y) * TWIPS))
                nbits = max(signed_bits(dq_x), signed_bits(dq_y),
                            signed_bits(da_x), signed_bits(da_y), 2)
                if nbits > 17:
                    nbits = 17
                rw.ub(1, 1)  # TypeFlag
                rw.ub(0, 1)  # StraightFlag = 0 → kurva kuadratik
                rw.ub(nbits - 2, 4)
                for v in (dq_x, dq_y, da_x, da_y):
                    rw.sb(v, nbits)
                prev_x, prev_y = ax, ay
            elif c[0] == "M":
                # subpath baru dalam path yang sama
                rw.ub(0, 1)
                rw.ub(0, 1)
                rw.ub(0, 1)
                rw.ub(0, 1)
                rw.ub(0, 1)
                rw.ub(1, 1)
                tx = int(round(c[1] * TWIPS))
                ty = int(round(c[2] * TWIPS))
                nb = max(1, signed_bits(tx), signed_bits(ty))
                rw.ub(nb, 5)
                rw.sb(tx, nb)
                rw.sb(ty, nb)
                prev_x, prev_y = c[1], c[2]
                start_x, start_y = c[1], c[2]
            elif c[0] == "Z":
                dx = int(round((start_x - prev_x) * TWIPS))
                dy = int(round((start_y - prev_y) * TWIPS))
                if dx or dy:
                    nbits = max(2, signed_bits(dx), signed_bits(dy))
                    nbits = min(nbits, 17)
                    rw.ub(1, 1)
                    rw.ub(1, 1)
                    rw.ub(nbits - 2, 4)
                    rw.ub(1, 1)
                    rw.sb(dx, nbits)
                    rw.sb(dy, nbits)
                prev_x, prev_y = start_x, start_y
    # end of shape
    rw.ub(0, 1)  # non-edge
    rw.ub(0, 1)
    rw.ub(0, 1)
    rw.ub(0, 1)
    rw.ub(0, 1)
    rw.ub(0, 1)  # EndShapeRecord
    body += rw.getvalue()
    define_shape3.last_stats = stats
    return bytes(body)


# ------------------------------------------------------------ place object
def place2(depth: int, char_id: int | None, matrix, cx=None, ratio=None,
           name: str | None = None, clip_depth: int | None = None,
           move: bool = False) -> bytes:
    flags = 0
    if clip_depth is not None:
        flags |= 0x40
    if name is not None:
        flags |= 0x20
    if ratio is not None:
        flags |= 0x10
    if cx is not None:
        flags |= 0x08
    if matrix is not None:
        flags |= 0x04
    if char_id is not None:
        flags |= 0x02
    if move:
        flags |= 0x01

    body = bytearray([flags])
    body += struct.pack("<H", depth)
    if char_id is not None:
        body += struct.pack("<H", char_id)
    if matrix is not None:
        bw = BitWriter()
        write_matrix(bw, *matrix)
        body += bw.getvalue()
    if cx is not None:
        bw = BitWriter()
        write_cxform(bw, cx)
        body += bw.getvalue()
    if ratio is not None:
        body += struct.pack("<H", int(ratio))
    if name is not None:
        body += pstr(name)
    if clip_depth is not None:
        body += struct.pack("<H", clip_depth)
    return tag(26, bytes(body))


def remove2(depth: int, char_id: int | None = None) -> bytes:
    # RemoveObject2 (28) = hanya Depth; char_id diterima demi kompatibilitas caller.
    return tag(28, struct.pack("<H", depth))


# ------------------------------------------------------------------ bitmap
def define_bits_jpeg2(char_id: int, data: bytes) -> bytes:
    return tag(21, struct.pack("<H", char_id) + data)


def define_bits_lossless2(char_id: int, rgba: bytes, w: int, h: int) -> bytes:
    """rgba = piksel lurus (non-premultiplied) RGBA, panjang w*h*4."""
    prem = bytearray(len(rgba))
    for i in range(0, len(rgba), 4):
        a = rgba[i + 3]
        if a == 255:
            prem[i:i + 4] = rgba[i:i + 4]
        elif a == 0:
            prem[i:i + 4] = b"\x00\x00\x00\x00"
        else:
            prem[i] = (rgba[i] * a + 127) // 255
            prem[i + 1] = (rgba[i + 1] * a + 127) // 255
            prem[i + 2] = (rgba[i + 2] * a + 127) // 255
            prem[i + 3] = a
    body = struct.pack("<HBHH", char_id, 5, w, h) + zlib.compress(bytes(prem), 9)
    return tag(36, body)


# ------------------------------------------------------------------- misc
def file_header(version: int, width: float, height: float, fps: float,
                frame_count: int, tail: bytes) -> bytes:
    bw = BitWriter()
    write_rect(bw, 0.0, width, 0.0, height)
    rect_b = bw.getvalue()
    rst = struct.pack("<H", max(0, min(65535, int(round(fps * 256.0)))))
    body = rect_b + rst + struct.pack("<H", frame_count) + tail
    total = 8 + len(body)
    return b"FWS" + bytes([version]) + struct.pack("<I", total) + body


# ---------------------------------------------------------------- font & teks
EM_TWIPS = 20480.0  # 1024 unit em -> 20480 twips (DefineFont3)


def _contour_to_twips(contour, scale: float):
    """(x, y, on_curve) satuan font -> twips SWF (y dibalik)."""
    return [(x * scale, -y * scale, on) for (x, y, on) in contour]


def _contour_edges(pts):
    """Kontur -> (titik_awal, edge absolut) dalam twips.

    Edge: ("L", x, y) atau ("Q", cx, cy, ax, ay), koordinat absolut.
    """
    n = len(pts)
    if n < 2:
        return None, []
    idx = None
    for i, p in enumerate(pts):
        if p[2]:
            idx = i
            break
    if idx is None:
        # semua titik off-curve: sisipkan titik tengah sebagai on-curve
        new = []
        for i in range(n):
            ax, ay = pts[i][0], pts[i][1]
            bx, by = pts[(i + 1) % n][0], pts[(i + 1) % n][1]
            new.append((ax, ay, 0))
            new.append(((ax + bx) / 2.0, (ay + by) / 2.0, 1))
        pts = new
        idx = 0
    ordered = list(pts[idx:]) + list(pts[:idx])
    start = (ordered[0][0], ordered[0][1])
    edges = []
    cur = start
    i = 1
    while i < len(ordered):
        p = ordered[i]
        if p[2]:
            edges.append(("L", p[0], p[1]))
            cur = (p[0], p[1])
            i += 1
            continue
        if i + 1 < len(ordered):
            nxt = ordered[i + 1]
            if nxt[2]:
                ax, ay = nxt[0], nxt[1]
                i += 2
            else:
                ax = (p[0] + nxt[0]) / 2.0
                ay = (p[1] + nxt[1]) / 2.0
                i += 1
        else:
            ax, ay = start
            i += 1
        edges.append(("Q", p[0], p[1], ax, ay))
        cur = (ax, ay)
    if abs(cur[0] - start[0]) > 1e-9 or abs(cur[1] - start[1]) > 1e-9:
        edges.append(("L", start[0], start[1]))
    return start, edges


def glyph_shape(contours) -> bytes:
    """Glyph DefineFont3: bukan SHAPEWITHSTYLE.

    Ruffle (`read_define_font_2`) TIDAK membaca FillStyleArray/LineStyleArray
    untuk glyph. Ia melakukan `read_u8()` lalu memecah byte itu menjadi
    `num_fill_bits = b >> 4` dan `num_line_bits = b & 0xF`, lalu langsung
    membaca shape record. Header 7 byte (array fill/line) membuat seluruh
    bitstream desync: hasil parse jadi sampah yang kadang membentuk blob kecil
    (terlihat seperti "glyph kotak tampil") dan biasanya tidak menggambar apa
    pun. Glyph tidak punya style array sama sekali; pemain memakai satu style
    default, sehingga indeks fill yang valid hanyalah 0.
    """
    w = BitWriter()
    w.ub(1, 4)  # NumFillBits (1 bit cukup untuk indeks 0/1)
    w.ub(0, 4)  # NumLineBits
    first = True
    for cont in contours:
        start, edges = _contour_edges(cont)
        if not edges:
            continue
        w.ub(0, 1)  # TypeFlag = non-edge
        w.ub(0, 1)  # StateNewStyles
        w.ub(0, 1)  # StateLineStyle
        # FillStyle hanya ditulis sekali: setelah record pertama, SWFREtools
        # mengosongkan numFillBits (bug Shape3Parser) sehingga bit tambahan
        # membuat stream desync. Sesuai spec, fill tetap berlaku sampai diubah.
        w.ub(1 if first else 0, 1)  # StateFillStyle1
        w.ub(1 if first else 0, 1)  # StateFillStyle0
        w.ub(1, 1)  # StateMoveTo
        sx, sy = int(round(start[0])), int(round(start[1]))
        nb = max(1, min(31, max(signed_bits(sx), signed_bits(sy))))
        sx = max(-(1 << (nb - 1)), min((1 << (nb - 1)) - 1, sx))
        sy = max(-(1 << (nb - 1)), min((1 << (nb - 1)) - 1, sy))
        w.ub(nb, 5)
        w.sb(sx, nb)
        w.sb(sy, nb)
        if first:
            # Indeks fill di SWF 1-based: 0 = tanpa fill. Ruffle membangun
            # ulang glyph lewat `swf_glyph_to_shape`, yang menyuntik tepat satu
            # FillStyle::Color putih, jadi indeks yang terisi adalah 1.
            w.ub(1, 1)  # FillStyle0 = 1
            w.ub(1, 1)  # FillStyle1 = 1
            first = False
        px, py = sx, sy
        for e in edges:
            if e[0] == "L":
                ex, ey = int(round(e[1])), int(round(e[2]))
                dx, dy = ex - px, ey - py
                n = max(2, min(17, max(signed_bits(dx), signed_bits(dy))))
                dx = max(-(1 << (n - 1)), min((1 << (n - 1)) - 1, dx))
                dy = max(-(1 << (n - 1)), min((1 << (n - 1)) - 1, dy))
                w.ub(1, 1)
                w.ub(1, 1)  # StraightFlag
                w.ub(n - 2, 4)
                w.ub(1, 1)  # GeneralLineFlag
                w.sb(dx, n)
                w.sb(dy, n)
                px, py = ex, ey
            else:
                qx, qy = int(round(e[1])), int(round(e[2]))
                ax, ay = int(round(e[3])), int(round(e[4]))
                n = max(2, min(17, max(signed_bits(qx - px), signed_bits(qy - py),
                                       signed_bits(ax - px), signed_bits(ay - py))))
                lim = (1 << (n - 1)) - 1
                qx, qy, ax, ay = (max(-lim - 1, min(lim, v))
                                  for v in (qx, qy, ax, ay))
                w.ub(1, 1)
                w.ub(0, 1)  # StraightFlag = kurva
                w.ub(n - 2, 4)
                w.sb(qx - px, n)
                w.sb(qy - py, n)
                w.sb(ax - px, n)
                w.sb(ay - py, n)
                px, py = ax, ay
    w.ub(0, 1)
    w.ub(0, 1)
    w.ub(0, 1)
    w.ub(0, 1)
    w.ub(0, 1)
    w.ub(0, 1)  # EndShapeRecord
    return w.getvalue()


def define_font3(font_id: int, name: str, font: "object", codes,
                 bold: bool = False, italic: bool = False) -> bytes:
    """DefineFont3 dari objek ttf.TTF. `codes` = daftar codepoint yang dipakai."""
    scale = EM_TWIPS / float(font.units_per_em)
    pairs = [(c, font.cmap[c]) for c in codes if c in font.cmap]
    seen = set()
    uniq = []
    for c, g in pairs:
        if g in seen:
            continue
        seen.add(g)
        uniq.append((c, g))
    uniq.sort(key=lambda p: p[0])

    shapes = []
    advances = []
    bounds = []
    for _code, gid in uniq:
        contours = [[tuple(p) for p in _contour_to_twips(cont, scale)]
                    for cont in font.glyph_contours(gid)]
        shapes.append(glyph_shape(contours))
        advances.append(int(round(font.advances[gid] * scale)))
        xs = [p[0] for cont in contours for p in cont]
        ys = [p[1] for cont in contours for p in cont]
        bounds.append((min(xs), max(xs), min(ys), max(ys)) if xs else (0, 0, 0, 0))

    name_b = name.encode("latin-1", "replace")[:255]
    flags = 0x80  # HasLayout
    flags |= 0x08  # WideOffsets (UI32)
    flags |= 0x04  # WideCodes (UI16)
    if italic:
        flags |= 0x02
    if bold:
        flags |= 0x01

    head = bytearray()
    head += struct.pack("<H", font_id)
    head += bytes([flags])
    head += bytes([0])          # LanguageCode
    head += bytes([len(name_b)]) + name_b
    head += struct.pack("<H", len(uniq))

    # Offset dihitung dari awal field OffsetTable (4*N + 4 untuk WideOffsets),
    # bukan dari 0 — Flash/Ruffle melakukan seek memakai nilai ini.
    off = 4 * len(uniq) + 4
    offsets = []
    for sh in shapes:
        offsets.append(off)
        off += len(sh)
    code_table_offset = off

    body = bytearray()
    for o in offsets:
        body += struct.pack("<I", o)
    body += struct.pack("<I", code_table_offset)
    for sh in shapes:
        body += sh
    for code, _gid in uniq:
        body += struct.pack("<H", code)
    # FontLayout di spec: ascent UI16, descent UI16, leading SI16. Descent
    # disimpan sebagai magnitudo positif (TTF memakai nilai negatif).
    body += struct.pack("<HHh", abs(int(round(font.ascent * scale))),
                        abs(int(round(font.descent * scale))),
                        int(round(font.leading * scale)))
    for a in advances:
        body += struct.pack("<H", max(0, min(65535, a)))
    bw = BitWriter()
    for b in bounds:
        write_rect(bw, b[0], b[1], b[2], b[3])
        body += bw.getvalue()
        bw = BitWriter()
    body += struct.pack("<H", 0)  # KerningCount
    return bytes(head) + bytes(body)


ALIGN_CODE = {"left": 0, "right": 1, "center": 2, "justify": 3}


def _flatten_contour(contour, steps: int = 4):
    """Kontur TrueType (on/off curve) -> poligon titik (x, y)."""
    if not contour:
        return []
    pts = [(p[0], p[1], p[2]) for p in contour]
    # mulai dari titik on-curve; TrueType boleh mulai dari off-curve
    start = next((i for i, p in enumerate(pts) if p[2]), None)
    if start is None:
        return [(p[0], p[1]) for p in pts]
    pts = pts[start:] + pts[:start]
    out = [(pts[0][0], pts[0][1])]
    i = 1
    cx = cy = None
    while i <= len(pts):
        x, y, on = pts[i % len(pts)]
        if on:
            if cx is None:
                out.append((x, y))
            else:
                sx, sy = out[-1]
                for s in range(1, steps + 1):
                    t = s / float(steps)
                    mt = 1.0 - t
                    out.append((mt * mt * sx + 2 * mt * t * cx + t * t * x,
                                mt * mt * sy + 2 * mt * t * cy + t * t * y))
                cx = cy = None
        else:
            if cx is not None:
                # dua kontrol berurutan: titik tengah implisit on-curve
                mx, my = (cx + x) / 2.0, (cy + y) / 2.0
                sx, sy = out[-1]
                for s in range(1, steps + 1):
                    t = s / float(steps)
                    mt = 1.0 - t
                    out.append((mt * mt * sx + 2 * mt * t * cx + t * t * mx,
                                mt * mt * sy + 2 * mt * t * cy + t * t * my))
                out.append((mx, my))
            cx, cy = x, y
        i += 1
    return out


def text_shape(txt, font, size_px: float, color: str = "#000000",
               line_height: float | None = None, x0: float = 0.0,
               baseline: float = 0.0):
    """Teks -> item DefineShape3 (outline glyph, satuan piksel).

    Ruffle 0.8 tidak menggambar DefineEditText ber-`useOutlines` dengan font
    hasil writer ini (glyph terparse tapi tanpa ink), sementara DefineShape3
    terbukti render. Untuk artefak arsip/verifikasi, teks jadi vektor lebih
    aman dan tidak butuh DefineFont3 sama sekali.

    Return `(items, bounds, advance_px)`.
    """
    scale = float(size_px) / float(font.units_per_em)
    lh = float(line_height) if line_height else float(size_px) * 1.2
    items: list[list] = []
    xmin = ymin = float("inf")
    xmax = ymax = float("-inf")
    widest = 0.0
    lines = txt.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    for li, line in enumerate(lines):
        pen = 0.0
        base = baseline + li * lh
        for ch in line:
            gid = font.cmap.get(ord(ch))
            if gid is None:
                continue
            for contour in font.glyph_contours(gid):
                poly = _flatten_contour(contour)
                if len(poly) < 3:
                    continue
                parts = []
                for i, (px, py) in enumerate(poly):
                    X = x0 + pen + px * scale
                    Y = base - py * scale
                    parts.append(("M" if i == 0 else "L")
                                 + " %.2f %.2f" % (X, Y))
                    if X < xmin:
                        xmin = X
                    if X > xmax:
                        xmax = X
                    if Y < ymin:
                        ymin = Y
                    if Y > ymax:
                        ymax = Y
                parts.append("Z")
                items.append([" ".join(parts), color])
            pen += font.advances[gid] * scale
        widest = max(widest, pen)
    if not items:
        return [], [0, 0, max(1.0, widest), max(1.0, float(size_px))], widest
    return items, [xmin, ymin, max(xmax, xmin + 1), max(ymax, ymin + 1)], widest


def define_edit_text(cid: int, bounds, spec: dict, font_ids: dict) -> bytes:
    """DefineEditText dari entri `text` di library.json."""
    import re

    html = bool(spec.get("html"))
    raw = spec.get("text") or ""
    plain = re.sub(r"<[^>]+>", "", raw)
    plain = (plain.replace("&amp;", "&").replace("&lt;", "<")
             .replace("&gt;", ">").replace("&quot;", '"').replace("&#39;", "'"))

    font_id = None
    fid = spec.get("fontId")
    if fid in font_ids:
        font_id = font_ids[fid]
    elif spec.get("font") in font_ids:
        font_id = font_ids[spec["font"]]

    w, _h = bounds[2] - bounds[0], bounds[3] - bounds[1]
    text_w = max(0.0, w)

    has_text = 1
    word_wrap = 1 if spec.get("wordWrap") else 0
    multiline = 1 if spec.get("multiline") else 0
    password = 1 if spec.get("password") else 0
    readonly = 1 if spec.get("readOnly", True) else 0
    has_color = 1
    has_max = 1 if (spec.get("maxChars") or 0) > 0 else 0
    has_font = 1 if font_id is not None else 0
    has_class = 0
    auto_size = 0
    has_layout = 1
    no_select = 1 if not spec.get("selectable") else 0
    border = 1 if spec.get("border") else 0
    was_static = 0
    is_html = 1 if html else 0
    use_outlines = 1 if (spec.get("embedFonts") and has_font) else 0

    bits = BitWriter()
    for v in (has_text, word_wrap, multiline, password, readonly, has_color,
              has_max, has_font, has_class, auto_size, has_layout, no_select,
              border, was_static, is_html, use_outlines):
        bits.ub(v, 1)

    body = bytearray()
    body += struct.pack("<H", cid)
    br = BitWriter()
    write_rect(br, bounds[0], bounds[2], bounds[1], bounds[3])
    body += br.getvalue()
    body += bits.getvalue()
    if has_font:
        body += struct.pack("<H", font_id)
        body += struct.pack("<H", int(round((spec.get("size") or 12.0) * TWIPS)))
    rgba = _hex_rgba(spec.get("color") or "#000000", spec.get("alpha", 1.0))
    body += bytes(rgba)
    if has_max:
        body += struct.pack("<H", int(spec["maxChars"]))
    body += bytes([ALIGN_CODE.get(spec.get("align") or "left", 0)])
    body += struct.pack("<HHH", int(round((spec.get("leftMargin") or 0) * TWIPS)),
                        int(round((spec.get("rightMargin") or 0) * TWIPS)),
                        int(round((spec.get("indent") or 0) * TWIPS)))
    body += struct.pack("<h", int(round((spec.get("leading") or 0) * TWIPS)))
    body += pstr("")  # VariableName
    if has_text:
        body += pstr(plain if not is_html else raw)
    del text_w
    return bytes(body)


# ---------------------------------------------------------------- sound
def _mp3_info(data: bytes):
    """(sample_count, rate_idx, stereo) dari frame MP3."""
    RATES = {44100: 3, 48000: 3, 32000: 2, 22050: 2, 24000: 2, 16000: 1,
             11025: 1, 12000: 1, 8000: 0}
    i = 0
    if data[:3] == b"ID3":
        size = ((data[6] & 0x7F) << 21) | ((data[7] & 0x7F) << 14) | \
               ((data[8] & 0x7F) << 7) | (data[9] & 0x7F)
        i = 10 + size
    rate = 44100
    stereo = 1
    samples = 0
    frames = 0
    while i + 4 <= len(data):
        if data[i] != 0xFF or (data[i + 1] & 0xE0) != 0xE0:
            i += 1
            continue
        h = data[i:i + 4]
        ver = (h[1] >> 3) & 3
        lsf = (h[1] >> 1) & 1
        brate = (h[2] >> 4) & 0xF
        srate = (h[2] >> 2) & 3
        pad = (h[2] >> 1) & 1
        ch = (h[3] >> 6) & 3
        if srate == 3 or brate in (0, 15) or ver == 1:
            i += 1
            continue
        base = [44100, 48000, 32000][srate]
        rate = base // (2 if ver == 2 else (4 if ver == 0 else 1))
        stereo = 0 if ch == 3 else 1
        kbps = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224,
                256, 320, 0][brate]
        if kbps == 0:
            i += 1
            continue
        if lsf:
            samples += 576
            flen = int(72 * 1000 * kbps / rate) + pad
        else:
            samples += 1152
            flen = int(144 * 1000 * kbps / rate) + pad
        frames += 1
        i += max(24, flen)
    return samples, RATES.get(rate, 3), stereo


def define_sound(sound_id: int, mp3: bytes) -> bytes:
    """DefineSound (tag 14) format MP3."""
    samples, rate_idx, stereo = _mp3_info(mp3)
    flags = (2 << 4) | (rate_idx << 2) | (1 << 1) | stereo
    return (struct.pack("<H", sound_id) + bytes([flags]) +
            struct.pack("<I", samples) + mp3)


# ---------------------------------------------------------------- PlaceObject3
BLEND_CODE = {"normal": 1, "layer": 2, "multiply": 3, "screen": 4, "lighten": 5,
              "darken": 6, "difference": 7, "add": 8, "subtract": 9,
              "invert": 10, "alpha": 11, "erase": 12, "overlay": 13,
              "hardlight": 14}


def _fixed(v: float) -> bytes:
    return struct.pack("<i", int(round(v * 65536.0)))


def filter_list(filters) -> tuple[bytes, int]:
    """FilterList untuk PlaceObject3. Kembalikan (bytes, jumlah tidak didukung)."""
    out = bytearray()
    used = 0
    unsupported = 0
    for f in filters or []:
        t = (f.get("type") or "").lower()
        if t != "dropshadow":
            unsupported += 1
            continue
        rgba = _hex_rgba(f.get("color") or "#000000", f.get("alpha", 1.0))
        out += bytes([0])  # FILTER_DROPSHADOW
        out += bytes(rgba)
        out += _fixed(f.get("blurX") or 0.0)
        out += _fixed(f.get("blurY") or 0.0)
        out += _fixed(f.get("angle") or 0.0)
        out += _fixed(f.get("distance") or 0.0)
        out += struct.pack("<h", int(round((f.get("strength") or 1.0) * 256.0)))
        bits = BitWriter()
        bits.ub(1 if f.get("inner") else 0, 1)
        bits.ub(1 if f.get("knockout") else 0, 1)
        bits.ub(1, 1)   # CompositeSource
        bits.ub(int(f.get("quality") or 1) & 0x1F, 5)
        out += bits.getvalue()
        used += 1
    if not used:
        return b"", unsupported
    return bytes([used]) + bytes(out), unsupported


def place3(depth: int, char_id: int | None, matrix, cx=None, ratio=None,
           name: str | None = None, clip_depth: int | None = None,
           move: bool = False, filters=None, blend: str | None = None) -> bytes:
    f1 = 0
    if clip_depth is not None:
        f1 |= 0x40
    if name is not None:
        f1 |= 0x20
    if ratio is not None:
        f1 |= 0x10
    if cx is not None:
        f1 |= 0x08
    if matrix is not None:
        f1 |= 0x04
    if char_id is not None:
        f1 |= 0x02
    if move:
        f1 |= 0x01

    flist, _unsup = filter_list(filters)
    blend_code = BLEND_CODE.get((blend or "").lower(), 0) if blend else 0
    f2 = 0
    if flist:
        f2 |= 0x01
    if blend_code:
        f2 |= 0x02

    body = bytearray([f1, f2])
    body += struct.pack("<H", depth)
    if char_id is not None:
        body += struct.pack("<H", char_id)
    if matrix is not None:
        bw = BitWriter()
        write_matrix(bw, *matrix)
        body += bw.getvalue()
    if cx is not None:
        bw = BitWriter()
        write_cxform(bw, cx)
        body += bw.getvalue()
    if ratio is not None:
        body += struct.pack("<H", int(ratio))
    if name is not None:
        body += pstr(name)
    if clip_depth is not None:
        body += struct.pack("<H", clip_depth)
    if flist:
        body += flist
    if blend_code:
        body += bytes([blend_code])
    return tag(70, bytes(body))
