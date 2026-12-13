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
import re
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
        # library.json `bounds` = [xmin, ymin, xmax, ymax] (bukan urutan SWF
        # xmin,xmax,ymin,ymax). Diverifikasi lewat pack: shape 81 bounds
        # [24.7,47.5,103.75,59.75] -> pack w=79.05 h=12.25 = xmax-xmin.
        xmin, ymin, xmax, ymax = b[0], b[1], b[2], b[3]
        pts = [mat_apply(m, x, y) for x in (xmin, xmax) for y in (ymin, ymax)]
        return [min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)]
    if t == "text":
        b = ch.get("bounds")
        if b and len(b) >= 4:
            pts = [mat_apply(m, x, y) for x in (b[0], b[2]) for y in (b[1], b[3])]
            return [min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)]
        return None
    if t == "bitmap":
        b = ch.get("bounds")
        if b and len(b) >= 4:
            pts = [mat_apply(m, x, y) for x in (b[0], b[2]) for y in (b[1], b[3])]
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



def tree_types(chars, cid, depth=0, seen=None):
    """Kumpulan tipe karakter di pohon kelas: {'shape','bitmap','text'}.

    Dipakai untuk membedakan kelas TextField (punya node `text`, tanpa geometri)
    dari kelas yang benar-benar kosong (sprite tanpa display object sama sekali).
    """
    out = set()
    if depth > MAX_DEPTH:
        return out
    seen = seen or set()
    if cid in seen:
        return out
    ch = chars.get(str(cid))
    if not ch:
        return out
    t = ch.get("type")
    if t in ("shape", "bitmap", "text"):
        out.add(t)
        return out
    for f in ch.get("frames") or []:
        for op in f:
            if op.get("op") in ("place", "replace") and op.get("id") is not None:
                out |= tree_types(chars, op["id"], depth + 1, seen | {cid})
    return out


def is_text_only(chars, cid):
    """True bila pohon kelas berisi node TextField TANPA shape/bitmap.

    Kelas kosong (tanpa display object) bukan kelas teks: dulu fungsi ini
    mengembalikan True untuk sprite kosong, sehingga `ChallengeModeScene`
    terhitung sebagai text layer yang gagal tampil.
    """
    types = tree_types(chars, cid)
    return "text" in types and "shape" not in types and "bitmap" not in types


def frame_layers(frames, idx):
    """Display list kumulatif sampai frame `idx` (emulasi Spr di src/lib.rs)."""
    layers = {}
    for f in frames[: idx + 1]:
        for op in f:
            o = op.get("op")
            d = op.get("depth")
            if d is None:
                continue
            if o in ("place", "replace"):
                layers[d] = {"id": op.get("id"), "m": op.get("matrix") or [1, 0, 0, 1, 0, 0]}
            elif o == "remove":
                layers.pop(d, None)
            elif o == "move":
                if d in layers:
                    layers[d]["m"] = op.get("matrix") or [1, 0, 0, 1, 0, 0]
    return layers


def parse_text_html(h):
    """(string, face, size, color, bold, align) dari HTML TextField SWF."""
    if not h:
        return "", "", 12.0, "#000000", False, "left"
    face = (re.search(r'face="([^"]*)"', h) or [None, ""])[1]
    size_m = re.search(r'size="([0-9.]+)"', h)
    size = float(size_m.group(1)) if size_m else 12.0
    col_m = re.search(r'color="#([0-9a-fA-F]{6})"', h)
    color = "#" + col_m.group(1).lower() if col_m else "#000000"
    al_m = re.search(r'align="(left|center|right)"', h)
    align = al_m.group(1) if al_m else "left"
    bold = "<b>" in h
    body = re.sub(r"<[^>]+>", "", h)
    body = body.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&nbsp;", " ")
    return body.strip(), face, size, color, bold, align


def collect_texts(chars, cid, m, frame, out, depth=0, seen=None):
    """Telusuri pohon kelas dan kumpulkan TextField beserta posisi dunia-nya.

    Kelas textOnly tidak punya geometri, jadi satu-satunya cara menampilkannya
    di remake adalah menggambar string aslinya dengan font asli (text layer).
    """
    if depth > MAX_DEPTH:
        return
    seen = seen or set()
    if cid in seen:
        return
    ch = chars.get(str(cid))
    if not ch:
        return
    t = ch.get("type")
    if t == "text":
        body, face, size, color, bold, align = parse_text_html(ch.get("text"))
        if not body:
            return
        b = ch.get("bounds") or [0, 0, 0, 0]
        pts = [mat_apply(m, x, y) for x in (b[0], b[2]) for y in (b[1], b[3])]
        out.append({
            "s": body,
            "x": min(p[0] for p in pts),
            "y": min(p[1] for p in pts),
            "w": max(p[0] for p in pts) - min(p[0] for p in pts),
            "h": max(p[1] for p in pts) - min(p[1] for p in pts),
            "face": face,
            "size": round(size * (abs(m[0]) or 1.0), 2),
            "color": color,
            "bold": bold,
            "align": align,
        })
        return
    frames = ch.get("frames") or []
    if not frames:
        return
    idx = min(frame, len(frames) - 1)
    # display list kumulatif sampai frame terpilih
    layers = {}
    for i in range(idx + 1):
        for op in frames[i]:
            d = op.get("depth")
            if op.get("op") in ("place", "replace"):
                cm = op.get("matrix") or [1, 0, 0, 1, 0, 0]
                layers[d] = {"id": op.get("id"), "m": mat_mul(m, cm)}
            elif op.get("op") == "remove":
                layers.pop(d, None)
    seen.add(cid)
    for d in sorted(layers):
        ly = layers[d]
        if ly.get("id") is not None:
            collect_texts(chars, ly["id"], ly["m"], frame, out, depth + 1, seen)


def bbox_layers(chars, layers, m):
    out = None
    for d in sorted(layers):
        ly = layers[d]
        if ly.get("id") is None:
            continue
        sub = bbox_of(chars, ly["id"], mat_mul(m, ly["m"]))
        if not sub:
            continue
        out = sub if out is None else [min(out[0], sub[0]), min(out[1], sub[1]),
                                      max(out[2], sub[2]), max(out[3], sub[3])]
    return out


def pick_frame(chars, ch):
    """(frame, bbox) = frame PERTAMA yang punya isi; (0, None) bila tak ada.

    Kelas overlay punya frame 0 kosong dan kontennya di frame 1..N, jadi bbox
    frame 0 saja membuat 0 piksel walau asetnya ada. Frame pertama dipilih
    (bukan yang terluas) supaya kelas normal tetap dirender di frame 0 —
    frame berisi teks saja tidak menghasilkan satu triangle pun di wasm.
    """
    frames = ch.get("frames") or []
    if not frames:
        return 0, None
    ident = [1, 0, 0, 1, 0, 0]
    for i in range(len(frames)):
        bb = bbox_layers(chars, frame_layers(frames, i), ident)
        if bb and (bb[2] - bb[0]) > 0 and (bb[3] - bb[1]) > 0:
            return i, bb
    return 0, None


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
        # sprite: frame 0 bisa kosong (kelas overlay) -> pakai frame berisi
        # terluas dan render frame itu lewat field ke-6 grammar scene.
        frame = 0
        if ch.get("type") not in ("shape", "text", "bitmap"):
            fi, fb = pick_frame(chars, ch)
            if fb:
                frame, bb = fi, fb
        w, h = real_size(bb)
        # teks dinamis: simpan string+font+posisi relatif bbox kelas
        texts = []
        text_only = is_text_only(chars, cid)
        if text_only:
            raw = []
            collect_texts(chars, cid, [1, 0, 0, 1, 0, 0], frame, raw)
            ox, oy = (bb[0], bb[1]) if bb else (0, 0)
            for t0 in raw:
                texts.append({
                    "s": t0["s"],
                    "x": round(t0["x"] - ox, 2),
                    "y": round(t0["y"] - oy, 2),
                    "w": round(t0["w"], 2),
                    "h": round(t0["h"], 2),
                    "face": t0["face"],
                    "size": t0["size"],
                    "color": t0["color"],
                    "bold": t0["bold"],
                    "align": t0["align"],
                })
        rows.append({
            "name": name,
            "kind": ch.get("type", "?"),
            "x": round(bb[0], 1) if bb else 0,
            "y": round(bb[1], 1) if bb else 0,
            "w": w,
            "h": h,
            "frames": int(ch.get("totalFrames") or 1),
            "frame": frame,
            "textOnly": text_only,
            # TextField tanpa string awal (diisi ActionScript saat runtime):
            # tidak ada yang bisa dirender statis, tapi bukan kegagalan render.
            "textEmpty": text_only and not texts,
            "texts": texts,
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
