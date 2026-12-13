#!/usr/bin/env python3
"""verify-geometry.py — buktikan SWF hasil build benar-benar memuat geometri pack.

Membaca ulang build/swf/<lib>.swf dengan parser independen (tidak memakai
swf_writer), mengekstrak tiap DefineShape3 jadi daftar edge absolut, lalu
membandingkannya dengan path di www/assets/<lib>.pack.json (toleransi twips).

Contoh:
    python3 tools/swf-rebuild/verify-geometry.py --all
"""
from __future__ import annotations

import argparse
import json
import struct
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))

import swf_writer as W  # untuk parse_path (teks path -> perintah)

TWIPS = 20.0
LIBS = ["perk_asset", "ingredient_asset", "avatar_asset", "outdoor_asset",
        "indoor_asset", "game_asset"]


class Bits:
    def __init__(self, d: bytes, byte: int = 0, bit: int = 0) -> None:
        self.d = d
        self.byte = byte
        self.bit = bit

    def u(self, n: int) -> int:
        v = 0
        for _ in range(n):
            v = (v << 1) | ((self.d[self.byte] >> (7 - self.bit)) & 1)
            self.bit += 1
            if self.bit == 8:
                self.bit = 0
                self.byte += 1
        return v

    def sd(self, n: int) -> int:
        v = self.u(n)
        if n and v & (1 << (n - 1)):
            v -= 1 << n
        return v

    def align(self) -> None:
        if self.bit:
            self.bit = 0
            self.byte += 1


def iter_tags(data: bytes):
    p = 8
    nbits = data[p] >> 3
    p += (5 + 4 * nbits + 7) // 8
    p += 4  # frame rate + frame count
    while p + 2 <= len(data):
        h = struct.unpack("<H", data[p:p + 2])[0]
        code, ln = h >> 6, h & 0x3F
        p += 2
        if ln == 0x3F:
            ln = struct.unpack("<I", data[p:p + 4])[0]
            p += 4
        body = data[p:p + ln]
        if code == 0:
            return
        yield code, body
        p += ln


def read_shape(body: bytes):
    """Kembalikan (count_fills, [edge absolut], n_gradients)."""
    shape_id = struct.unpack("<H", body[:2])[0]
    nb = body[2] >> 3
    r = Bits(body, 2 + (5 + 4 * nb + 7) // 8)
    cnt = r.u(8)
    if cnt == 0xFF:
        cnt = r.u(16)
    gradients = 0
    for _ in range(cnt):
        t = r.u(8)
        if t == 0:
            for _ in range(4):
                r.u(8)
        elif t in (0x10, 0x12):
            gradients += 1
            if r.u(1):
                m = r.u(5)
                r.sd(m), r.sd(m)
            if r.u(1):
                m = r.u(5)
                r.sd(m), r.sd(m)
            m = r.u(5)
            r.sd(m), r.sd(m)
            r.align()  # MATRIX dalam FILLSTYLE berakhir di batas byte
            g = r.u(8)
            for _ in range(g & 0xF):
                r.u(8)
                for _ in range(4):
                    r.u(8)
        else:
            raise ValueError(f"fill type tak dikenal {t:#x} di shape {shape_id}")
    r.align()
    lc = body[r.byte]
    r.byte += 1
    if lc == 0xFF:
        lc = struct.unpack("<H", body[r.byte:r.byte + 2])[0]
        r.byte += 2
    r.byte += lc * 6
    nbits = body[r.byte]
    r.byte += 1
    fb, lb = nbits >> 4, nbits & 0xF

    edges = []
    cx = cy = 0
    while True:
        if r.u(1) == 0:
            f5 = r.u(5)
            if f5 & 1:
                m = r.u(5)
                cx, cy = r.sd(m), r.sd(m)
            if f5 & 8:
                r.u(lb)
            if f5 & 4:
                r.u(fb)
            if f5 & 2:
                r.u(fb)
            if f5 == 0:
                break
            if not edges or edges[-1][0] != "M":
                edges.append(("M", cx, cy))
        else:
            straight = r.u(1)
            w = r.u(4) + 2
            if straight:
                if r.u(1):
                    cx += r.sd(w)
                    cy += r.sd(w)
                else:
                    if r.u(1):
                        cx += r.sd(w)
                    else:
                        cy += r.sd(w)
                edges.append(("L", cx, cy))
            else:
                qx, qy = cx + r.sd(w), cy + r.sd(w)
                cx += r.sd(w)
                cy += r.sd(w)
                edges.append(("Q", qx, qy, cx, cy))
    return shape_id, cnt, gradients, edges


def expected_edges(paths):
    out = []
    for p in paths:
        for c in W.parse_path(p[0]):
            out.append(c)
    return out


def compare(lib: str, swf: Path) -> tuple[int, int, list[str]]:
    pack_path = ROOT / "www" / "assets" / f"{lib}.pack.json"
    pack = json.loads(pack_path.read_text()) if pack_path.is_file() else {}
    data = swf.read_bytes()
    checked = 0
    bad: list[str] = []
    fills = 0
    grads = 0
    for code, body in iter_tags(data):
        if code != 32:
            continue
        sid, cnt, ng, edges = read_shape(body)
        key = str(sid)
        if key not in pack:
            bad.append(f"shape {sid} tidak ada di pack")
            continue
        want = expected_edges(pack[key]["p"])
        wt = [e for e in want if e[0] in "MLQ"]
        if len(wt) != len(edges):
            bad.append(f"shape {sid}: edge {len(edges)} != pack {len(wt)}")
            continue
        for a, b in zip(wt, edges):
            if a[0] != b[0]:
                bad.append(f"shape {sid}: tipe edge {b[0]} != {a[0]}")
                break
            tol = 1.0
            if a[0] in "ML":
                if abs(a[1] - b[1] / TWIPS) > tol or abs(a[2] - b[2] / TWIPS) > tol:
                    bad.append(f"shape {sid}: {a[0]} {b[1:]} != {a[1:]}")
                    break
            else:
                d = [abs(a[i] - b[i] / TWIPS) for i in range(1, 5)]
                if max(d) > tol:
                    bad.append(f"shape {sid}: Q {b[1:]} != {a[1:]}")
                    break
        checked += 1
        fills += cnt
        grads += ng
    return checked, len(bad), fills, grads, bad


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--lib", action="append", default=[])
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--out", default=str(ROOT / "build" / "swf"))
    args = ap.parse_args()
    libs = args.lib or (LIBS if args.all else ["perk_asset"])
    failed = 0
    for lib in libs:
        swf = Path(args.out) / f"{lib}.swf"
        if not swf.is_file():
            print(f"{lib:16s} SWF belum dibangun")
            failed += 1
            continue
        checked, nbad, fills, grads, bad = compare(lib, swf)
        status = "OK" if nbad == 0 else f"{nbad} BEDA"
        print(f"{lib:16s} shapes_geometri={checked:5d} fills={fills:4d} grad={grads:3d} {status}")
        for b in bad[:5]:
            print("   ! " + b)
        failed += nbad
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
