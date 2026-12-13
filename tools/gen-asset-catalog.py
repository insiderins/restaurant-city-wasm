#!/usr/bin/env python3
"""Generate www/assets/catalog.json dari library.json tiap library asli.

Keluaran: daftar kelas (nama, bbox world, jumlah frame, tag) untuk SEMUA library
yang punya library.json. Dipakai halaman katalog (www/catalog.html) supaya
katalog tidak dihardcode, dan dipakai tools/asset-coverage.cjs untuk menghitung
cakupan pemakaian aset.

Pemakaian:
    python3 tools/gen-asset-catalog.py --root /Users/promac/Projects/rc-recon/remake/assets
    python3 tools/gen-asset-catalog.py --root ... --out www/assets/catalog.json

bboox dihitung dengan menelusuri frame 0 (rekursif ke sprite anak), memakai
matriks SWF [a,b,c,d,tx,ty] -> (a*x + c*y + tx, b*x + d*y + ty). Batas kedalaman
diberi supaya sprite rekursif tidak menggantung.
"""
from __future__ import annotations

import argparse
import json
import os
import sys

MAX_DEPTH = 12

# Tag kasar dari nama kelas. Ini bukan semantik asli SWF (tidak ada di artefak),
# hanya kelompok untuk filter UI katalog — bukan klaim perilaku.
TAGS = [
    ("anim", ("Anim", "Animation")),
    ("avatar", ("Avatar", "Hair", "Shirt", "Pants", "Shoes", "Hat", "Face", "Eye")),
    ("food", ("Food", "Dish", "Ingredient", "Bread", "Meat", "Fruit", "Veggie", "Soup", "Pizza", "Burger", "Cake", "Ice", "Coffee", "Tea", "Juice", "Sushi", "Salad", "Pasta", "Rice", "Fish", "Cheese", "Egg", "Milk", "Butter", "Flour", "Sugar")),
    ("nature", ("Tree", "Plant", "Flower", "Bush", "Grass", "Palm", "Cactus", "Rock", "Stone", "Pond", "Fountain", "Bush", "Leaf", "Bamboo", "Vine")),
    ("wall", ("Wall", "Window", "Door", "Arch", "Roof", "Fence", "Gate")),
    ("floor", ("Floor", "Tile", "Carpet", "Rug")),
    ("light", ("Lamp", "Light", "Chandelier", "Lantern", "Candle")),
    ("table", ("Table", "Chair", "Sofa", "Bench", "Stool", "Desk", "Seat", "Counter", "Bar")),
    ("kitchen", ("Stove", "Oven", "Fridge", "Sink", "Kitchen", "Pot", "Pan", "Grill", "Microwave")),
    ("fx", ("Fx", "FX", "Smoke", "Sparkle", "Star", "Bubble", "Flame", "Fire", "Water")),
    ("ui", ("Panel", "Button", "Icon", "Bar", "Frame", "Board", "Sign", "Menu", "Window", "Popup", "Hud")),
]


def tag_of(name: str) -> str:
    for tag, keys in TAGS:
        for k in keys:
            if k in name:
                return tag
    return "other"


def mat_apply(m, x, y):
    a, b, c, d, tx, ty = m
    return a * x + c * y + tx, b * x + d * y + ty


def mat_mul(m, n):
    """m lalu n (n diterapkan lebih dulu, seperti di SWF)."""
    a1, b1, c1, d1, x1, y1 = m
    a2, b2, c2, d2, x2, y2 = n
    return (
        a1 * a2 + c1 * b2,
        b1 * a2 + d1 * b2,
        a1 * c2 + c1 * d2,
        b1 * c2 + d1 * d2,
        a1 * x2 + c1 * y2 + x1,
        b1 * x2 + d1 * y2 + y1,
    )


def bbox_of(chars, cid, m, depth=0, seen=None):
    """Kembalikan [x0,y0,x1,y1] atau None."""
    if depth > MAX_DEPTH:
        return None
    seen = seen or set()
    key = (cid, depth)
    if cid in seen:
        return None
    ch = chars.get(str(cid))
    if not ch:
        return None
    t = ch.get("type")
    if t == "shape":
        b = ch.get("bounds")
        if not b or len(b) < 4:
            return None
        # SWF bounds: xmin,xmax,ymin,ymax
        xmin, xmax, ymin, ymax = b[0], b[1], b[2], b[3]
        pts = [mat_apply(m, x, y) for x in (xmin, xmax) for y in (ymin, ymax)]
        return [min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)]
    if t == "text":
        b = ch.get("bounds")
        if b and len(b) >= 4:
            pts = [mat_apply(m, x, y) for x in (b[0], b[1]) for y in (b[2], b[3])]
            return [min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)]
        return None
    if t == "bitmap":
        b = ch.get("bounds")
        if b and len(b) >= 4:
            pts = [mat_apply(m, x, y) for x in (b[0], b[1]) for y in (b[2], b[3])]
            return [min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)]
        return None
    frames = ch.get("frames") or []
    if not frames:
        return None
    out = None
    seen.add(cid)
    for op in frames[0]:
        if op.get("op") not in ("place", "replace"):
            continue
        child = op.get("id")
        if child is None:
            continue
        cm = op.get("matrix") or [1, 0, 0, 1, 0, 0]
        sub = bbox_of(chars, child, mat_mul(m, cm), depth + 1, seen)
        if not sub:
            continue
        out = sub if out is None else [min(out[0], sub[0]), min(out[1], sub[1]), max(out[2], sub[2]), max(out[3], sub[3])]
    seen.discard(cid)
    return out


def real_size(bbox):
    if not bbox:
        return 0, 0
    return round(bbox[2] - bbox[0], 1), round(bbox[3] - bbox[1], 1)


def build_lib(lib_dir):
    path = os.path.join(lib_dir, "library.json")
    if not os.path.isfile(path):
        return None
    with open(path, "r", encoding="utf-8") as fh:
        lib = json.load(fh)
    chars = lib.get("characters") or {}
    classes = lib.get("classes") or {}
    rows = []
    for name in sorted(classes):
        cid = classes[name]
        ch = chars.get(str(cid)) or {}
        bb = bbox_of(chars, cid, [1, 0, 0, 1, 0, 0])
        w, h = real_size(bb)
        rows.append({
            "name": name,
            "kind": ch.get("type", "?"),
            "x": round(bb[0], 1) if bb else 0,
            "y": round(bb[1], 1) if bb else 0,
            "w": w,
            "h": h,
            "frames": int(ch.get("totalFrames") or 1),
            "tag": tag_of(name),
        })
    return {
        "swf": lib.get("swf"),
        "file": os.path.basename(lib_dir),
        "classes": rows,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default="/Users/promac/Projects/rc-recon/remake/assets")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "www", "assets", "catalog.json"))
    args = ap.parse_args()

    libs = {}
    total = 0
    for name in sorted(os.listdir(args.root)):
        d = os.path.join(args.root, name)
        if not os.path.isdir(d):
            continue
        got = build_lib(d)
        if not got or not got["classes"]:
            continue
        # Library audio murni tidak punya geometri; bukan bagian cakupan render.
        if all(r["kind"] == "sound" for r in got["classes"]):
            continue
        libs[name] = got
        total += len(got["classes"])

    out = {"generatedBy": "tools/gen-asset-catalog.py", "total": total, "libs": libs}
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(out, fh, separators=(",", ":"), ensure_ascii=False)

    for name, got in libs.items():
        zero = sum(1 for r in got["classes"] if not r["w"] or not r["h"])
        print(f"{name:20s} classes={len(got['classes']):5d} bbox_kosong={zero:4d} swf={got['swf']}")
    print(f"TOTAL kelas={total} -> {os.path.abspath(args.out)} "
          f"({os.path.getsize(args.out) / 1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
