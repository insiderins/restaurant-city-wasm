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
            stops = fill["stops"]
            w.ub(((fill.get("spread") or 0) << 6) | (len(stops) - 1), 8)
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
                i += 6  # tidak dipakai pack ini; abaikan supaya tidak salah gambar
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
