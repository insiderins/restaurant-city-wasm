#!/usr/bin/env python3
"""build-swf.py — bangun ulang file .swf dari artefak dekomposisi server.

Sumber:
  library.json  (simbol + timeline: shape/sprite/bitmap/font/text/sound, root, exports)
  *.pack.json   (geometri shape: {charId: {w,h,g,p:[[path,fill,alpha], ...]}})
  media/        (bitmap jpg/png untuk tag DefineBits*)

Output: build/swf/<lib>.swf (tidak terkompresi, FWS), lalu opsional diverifikasi
round-trip dengan tools/swf-dissect/swfdump.

Contoh:
    python3 tools/swf-rebuild/build-swf.py --lib perk_asset
    python3 tools/swf-rebuild/build-swf.py --all --check
"""
from __future__ import annotations

import argparse
import json
import struct
import subprocess
import sys
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))

import swf_writer as W  # noqa: E402

CAPTURE = ROOT / "original" / "bundle-capture"
ASSETS = ROOT / "www" / "assets"
LIBS = ["perk_asset", "ingredient_asset", "avatar_asset", "outdoor_asset",
        "indoor_asset", "game_asset"]


def find_library(lib: str) -> Path | None:
    """Library capture lebih lengkap (ada width/height/root/backgroundColor)."""
    hits = sorted(CAPTURE.glob(f"_swflib_{lib}.swf_library.json.bin_*"))
    hits = [h for h in hits if h.stat().st_size > 64]
    if hits:
        return hits[0]
    p = ASSETS / lib / "library.json"
    return p if p.is_file() else None


def load_bitmap(path: Path) -> tuple[str, bytes | tuple[int, int, bytes]]:
    raw = path.read_bytes()
    if raw[:2] == b"\xff\xd8":
        return "jpeg", raw
    if raw[:8] == b"\x89PNG\r\n\x1a\n":
        return "png", _decode_png(raw)
    raise ValueError(f"format bitmap tidak dikenal: {path.name} {raw[:4]!r}")


def _decode_png(raw: bytes) -> tuple[int, int, bytes]:
    pos = 8
    w = h = bitdepth = colortype = 0
    idat = bytearray()
    while pos < len(raw):
        ln = struct.unpack(">I", raw[pos:pos + 4])[0]
        typ = raw[pos + 4:pos + 8]
        data = raw[pos + 8:pos + 8 + ln]
        pos += 12 + ln
        if typ == b"IHDR":
            w, h, bitdepth, colortype = struct.unpack(">IIBB", data[:10])
        elif typ == b"IDAT":
            idat += data
        elif typ == b"IEND":
            break
    if bitdepth != 8 or colortype not in (2, 6):
        raise ValueError(f"PNG tidak didukung: depth={bitdepth} color={colortype}")
    ch = 4 if colortype == 6 else 3
    buf = zlib.decompress(bytes(idat))
    stride = w * ch
    out = bytearray(w * h * 4)
    prev = bytearray(stride)
    src = 0
    for y in range(h):
        ft = buf[src]
        src += 1
        line = bytearray(buf[src:src + stride])
        src += stride
        if ft == 1:
            for i in range(ch, stride):
                line[i] = (line[i] + line[i - ch]) & 0xFF
        elif ft == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif ft == 3:
            for i in range(stride):
                left = line[i - ch] if i >= ch else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ft == 4:
            for i in range(stride):
                a = line[i - ch] if i >= ch else 0
                b = prev[i]
                c = prev[i - ch] if i >= ch else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 0xFF
        prev = line
        for x in range(w):
            o = (y * w + x) * 4
            if ch == 4:
                out[o:o + 4] = line[x * 4:x * 4 + 4]
            else:
                out[o:o + 3] = line[x * 3:x * 3 + 3]
                out[o + 3] = 255
    return w, h, bytes(out)


def find_media(lib_dir: Path, src: str) -> Path | None:
    for cand in (lib_dir / src, lib_dir / "media" / Path(src).name,
                 lib_dir / Path(src).name):
        if cand.is_file() and cand.stat().st_size > 64:
            return cand
    return None


def build(lib: str, verbose: bool = True) -> tuple[bytes, dict]:
    lib_path = find_library(lib)
    if lib_path is None:
        raise SystemExit(f"library untuk {lib} tidak ditemukan")
    library = json.loads(lib_path.read_text(encoding="utf-8"))
    chars: dict[str, dict] = library["characters"]
    lib_dir = ASSETS / lib
    pack_path = ASSETS / f"{lib}.pack.json"
    pack = json.loads(pack_path.read_text()) if pack_path.is_file() else {}

    width = library.get("width") or 550
    height = library.get("height") or 400
    fps = library.get("frameRate") or 24
    version = max(10, int(library.get("swfVersion") or 10))

    stats = {"shape": 0, "sprite": 0, "bitmap": 0, "skipped": {}}
    warns: list[str] = []
    tags_head: list[bytes] = []   # define tags non-sprite
    tags_sprite: dict[int, bytes] = {}

    # ---- 1. tag definisi untuk shape/bitmap/font/text/sound
    for cid_s, ch in sorted(chars.items(), key=lambda kv: int(kv[0])):
        cid = int(cid_s)
        t = ch.get("type")
        if t == "shape":
            item = pack.get(cid_s)
            if not item or not item.get("p"):
                stats["skipped"]["shape"] = stats["skipped"].get("shape", 0) + 1
                continue
            body = W.define_shape3(cid, ch["bounds"], item["p"], item.get("d"))
            gs = getattr(W.define_shape3, "last_stats", {}) or {}
            stats["grad"] = stats.get("grad", 0) + gs.get("gradient", 0)
            stats["pat"] = stats.get("pat", 0) + gs.get("pattern_fallback", 0)
            tags_head.append(W.tag(32, body))
            stats["shape"] += 1
        elif t == "bitmap":
            mp = find_media(lib_dir, ch.get("src", ""))
            if mp is None:
                stats["skipped"]["bitmap"] = stats["skipped"].get("bitmap", 0) + 1
                warns.append(f"bitmap {cid} {ch.get('src')} tidak ada di media/")
                continue
            kind, payload = load_bitmap(mp)
            if kind == "jpeg":
                tags_head.append(W.define_bits_jpeg2(cid, payload))
            else:
                bw, bh, rgba = payload
                tags_head.append(W.define_bits_lossless2(cid, rgba, bw, bh))
            stats["bitmap"] += 1
        elif t == "sprite":
            pass  # ditangani setelah dependensi urut
        else:
            stats["skipped"][t] = stats["skipped"].get(t, 0) + 1

    # ---- 2. sprite: urutkan topologis supaya anak didefinisikan lebih dulu
    def deps(cid: int) -> set[int]:
        out = set()
        for frame in chars[str(cid)].get("frames") or []:
            for op in frame:
                if op.get("op") in ("place", "replace") and op.get("id"):
                    out.add(int(op["id"]))
        return out

    order: list[int] = []
    state: dict[int, int] = {}

    def visit(cid: int):
        if state.get(cid) == 2:
            return
        if state.get(cid) == 1:  # siklus: hentikan, SWF membolehkan ref maju
            return
        state[cid] = 1
        for d in sorted(deps(cid)):
            if d in sprite_ids and d != cid:
                visit(d)
        state[cid] = 2
        order.append(cid)

    sprite_ids = {int(k) for k, v in chars.items() if v.get("type") == "sprite"}
    for sid in sorted(sprite_ids):
        visit(sid)

    for sid in order:
        ch = chars[str(sid)]
        frames = ch.get("frames") or [[]]
        if not frames:
            frames = [[]]
        ctl = bytearray()
        for frame in frames:
            for op in frame:
                kind = op.get("op")
                depth = int(op.get("depth", 1))
                matrix = op.get("matrix")
                if matrix is None:
                    matrix = [1, 0, 0, 1, 0.0, 0.0]
                if kind == "place":
                    ctl += W.place2(depth, int(op["id"]), matrix,
                                    cx=op.get("cx"), ratio=op.get("ratio"),
                                    name=op.get("name"),
                                    clip_depth=op.get("clipDepth"))
                elif kind == "replace":
                    ctl += W.place2(depth, int(op["id"]), matrix,
                                    cx=op.get("cx"), ratio=op.get("ratio"),
                                    name=op.get("name"),
                                    clip_depth=op.get("clipDepth"), move=True)
                elif kind == "move":
                    ctl += W.place2(depth, None, matrix, cx=op.get("cx"),
                                    ratio=op.get("ratio"), name=op.get("name"),
                                    clip_depth=op.get("clipDepth"), move=True)
                elif kind == "remove":
                    ctl += W.remove2(depth, op.get("id"))
            ctl += W.tag(1, b"")  # ShowFrame
        ctl += W.tag(0, b"")      # End of sprite
        tags_sprite[sid] = W.tag(39, struct.pack("<HH", sid, len(frames)) + bytes(ctl))
        stats["sprite"] += 1

    # ---- 3. root timeline (level 0)
    root = library.get("root") or {}
    root_frames = root.get("frames") or [[]]
    if not root_frames:
        root_frames = [[]]
    root_ctl = bytearray()
    for frame in root_frames:
        for op in frame:
            matrix = op.get("matrix") or [1, 0, 0, 1, 0.0, 0.0]
            if op.get("op") == "place":
                root_ctl += W.place2(int(op.get("depth", 1)), int(op["id"]), matrix,
                                     cx=op.get("cx"), name=op.get("name"))
            elif op.get("op") == "replace":
                root_ctl += W.place2(int(op.get("depth", 1)), int(op["id"]), matrix,
                                     cx=op.get("cx"), name=op.get("name"), move=True)
            elif op.get("op") == "remove":
                root_ctl += W.remove2(int(op.get("depth", 1)), op.get("id"))
        root_ctl += W.tag(1, b"")

    # ---- 4. exports + background
    tail = bytearray()
    exports = library.get("exports") or {}
    if exports:
        ids = sorted({int(v) for v in exports.values()})
        tail += W.tag(56, struct.pack("<H", len(ids)) + b"".join(
            struct.pack("<H", i) + W.pstr(next(k for k, v in exports.items() if int(v) == i))
            for i in ids))

    bg = library.get("backgroundColor")
    if isinstance(bg, int):
        tail += W.tag(9, bytes([(bg >> 16) & 0xFF, (bg >> 8) & 0xFF, bg & 0xFF]))
    elif isinstance(bg, str) and bg.startswith("#"):
        h = bg.lstrip("#")
        tail += W.tag(9, bytes(int(h[i:i + 2], 16) for i in (0, 2, 4)))

    tail += b"".join(tags_head)
    tail += b"".join(tags_sprite[i] for i in sorted(tags_sprite))
    tail += bytes(root_ctl)
    tail += W.tag(0, b"")

    data = W.file_header(version, float(width), float(height), float(fps),
                         len(root_frames), bytes(tail))
    stats["frames"] = len(root_frames)
    stats["size"] = len(data)
    stats["library"] = str(lib_path.relative_to(ROOT)) if lib_path.is_relative_to(ROOT) else str(lib_path)
    if verbose:
        sk = ", ".join(f"{k}={v}" for k, v in stats["skipped"].items()) or "—"
        print(f"{lib:16s} {stats['size']:9,d} B  shapes={stats['shape']:5d} "
              f"sprites={stats['sprite']:5d} bitmap={stats['bitmap']:3d} "
              f"grad={stats.get('grad', 0):4d} pattern~={stats.get('pat', 0):3d} skipped: {sk}")
        for w_ in warns[:5]:
            print("   ! " + w_)
    return data, stats


def check_with_swfdump(path: Path, data: bytes, stats: dict) -> bool:
    tool = ROOT / "tools" / "swf-dissect" / "swfdump"
    if not tool.is_file():
        print("  (swfdump tidak ada, lewati verifikasi)")
        return True
    try:
        out = subprocess.run([str(tool), "--json", str(path)],
                             capture_output=True, text=True, timeout=300)
    except Exception as exc:  # noqa: BLE001
        print(f"  ! swfdump gagal dijalankan: {exc}")
        return False
    if out.returncode != 0:
        print(f"  ! swfdump exit {out.returncode}: {out.stderr.strip()[:300]}")
        return False
    try:
        dump = json.loads(out.stdout)
    except json.JSONDecodeError:
        print("  ! output swfdump bukan JSON:", out.stdout[:200])
        return False
    flat = list(dump.get("tags") or [])

    def walk(tags):
        for t in tags:
            yield t
            for c in t.get("children") or []:
                yield from walk([c])

    allt = list(walk(flat))
    nshape = sum(1 for t in allt if t.get("code") == 32)
    nsprite = sum(1 for t in allt if t.get("code") == 39)
    nbitmap = sum(1 for t in allt if t.get("code") in (21, 35, 36, 20))
    ok = (nshape == stats["shape"] and nsprite == stats["sprite"]
          and nbitmap == stats["bitmap"])
    print(f"  swfdump: shapes={nshape}/{stats['shape']} sprites={nsprite}/{stats['sprite']} "
          f"bitmaps={nbitmap}/{stats['bitmap']} frames={dump.get('frames')} "
          f"{'OK' if ok else 'MISMATCH'}")
    return ok


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--lib", action="append", default=[])
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--out", default=str(ROOT / "build" / "swf"))
    ap.add_argument("--check", action="store_true", help="verifikasi round-trip via swfdump")
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args()

    libs = args.lib or (LIBS if args.all else ["perk_asset"])
    outdir = Path(args.out)
    outdir.mkdir(parents=True, exist_ok=True)
    bad = 0
    for lib in libs:
        data, stats = build(lib, verbose=not args.quiet)
        p = outdir / f"{lib}.swf"
        p.write_bytes(data)
        if args.check and not check_with_swfdump(p, data, stats):
            bad += 1
        elif args.check:
            print(f"  -> {p.relative_to(ROOT)}")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
