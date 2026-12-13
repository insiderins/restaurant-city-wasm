#!/usr/bin/env python3
"""Ekstrak tabel ikon resep EKSPLISIT dari SWF asli Restaurant City.

Sumber kebenaran: `_recipe.bin` (zlib + XML `recipe.xsd`) yang dikirim server
`_play`, berisi 112 <item> dengan atribut className = kelas sprite ikon
(FoodItem2, FoodItem58, ...). Sebelumnya remake memakai MODEL TURUNAN (hash
nama → FoodItem0..92 + Soup3..6) karena game_asset.swf tidak menyimpan nama
hidangan. Tabel ini menghapus turunan itu: setiap resep punya ikon resmi.

Pemakaian:
    python3 tools/extract-recipe-icons.py            # tulis www/recipe-icons-explicit.js
    python3 tools/extract-recipe-icons.py --check    # hanya verifikasi, exit 1 kalau beda

Verifikasi yang dilakukan skrip ini (gagal = exit 1):
  1. semua className ada di library game_asset.swf (classes/exports),
  2. tidak ada nama resep ganda,
  3. keluaran deterministik (urut nama).
"""
import argparse
import json
import os
import sys
import zlib
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RECIPE_BIN = os.path.join(ROOT, "original", "bundle-capture", "_recipe.bin")
LIB_JSON = os.path.join(
    ROOT, "original", "bundle-capture",
    "_swflib_game_asset.swf_library.json.bin_v_8ec1532b0a",
)
OUT_JS = os.path.join(ROOT, "www", "recipe-icons-explicit.js")
OUT_JSON = os.path.join(ROOT, "www", "assets", "recipe-icons.json")


def load_recipes():
    raw = open(RECIPE_BIN, "rb").read()
    root = ET.fromstring(zlib.decompress(raw))
    items = []
    for group in root.findall("group"):
        for it in group.findall("item"):
            items.append({
                "name": it.get("name"),
                "cls": it.get("className"),
                "group": group.get("name"),
                "cost": int(it.get("cost") or 0),
                "id": it.get("id"),
                "ings": [s.strip() for s in (it.get("ingredients") or "").split(",") if s.strip()],
            })
    return items


def load_classes():
    lib = json.load(open(LIB_JSON))
    names = set(lib.get("classes") or {})
    # exports kadang memuat kelas tanpa entry classes
    names |= set(lib.get("exports") or {})
    return names


def build():
    items = load_recipes()
    classes = load_classes()

    # 1. validasi kelas
    missing = sorted({i["cls"] for i in items if i["cls"] not in classes})
    if missing:
        sys.exit("FATAL: className tidak ada di game_asset library: %s" % missing)

    # 2. nama ganda
    names = [i["name"] for i in items]
    dup = sorted({n for n in names if names.count(n) > 1})
    if dup:
        sys.exit("FATAL: nama resep ganda: %s" % dup)

    # 3. deterministik
    items.sort(key=lambda i: i["name"].lower())
    table = {i["name"]: i["cls"] for i in items}
    meta = {i["name"]: {"g": i["group"], "c": i["cost"], "id": i["id"], "ings": i["ings"]} for i in items}
    return items, table, meta


def render_js(items, table, meta):
    meta_js = {n: meta[n] for n in sorted(meta)}
    return (
        "/* recipe-icons-explicit.js — DIGENERATE oleh tools/extract-recipe-icons.py\n"
        " * Sumber: original/bundle-capture/_recipe.bin (zlib XML recipe.xsd, 112 item)\n"
        " * JANGAN edit tangan; jalankan ulang generatornya.\n"
        " */\n"
        "window.RC_RECIPE_ICON_TABLE = {\n"
        "  source: '_recipe.bin',\n"
        "  count: %d,\n"
        "  icons: %s,\n"
        "  meta: %s\n"
        "};\n"
    ) % (
        len(items),
        json.dumps(table, ensure_ascii=False, sort_keys=True, separators=(",", ":")),
        json.dumps(meta_js, ensure_ascii=False, sort_keys=True, separators=(",", ":")),
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()

    items, table, meta = build()
    body = render_js(items, table, meta)

    if args.check:
        cur = open(OUT_JS, encoding="utf-8").read() if os.path.exists(OUT_JS) else ""
        if cur != body:
            print("BEDA: %s perlu digenerate ulang" % os.path.relpath(OUT_JS, ROOT))
            sys.exit(1)
        print("OK: %d resep, tabel ikon eksplisit sinkron" % len(items))
        return

    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write(body)
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    json.dump(
        {"source": "_recipe.bin", "count": len(items),
         "icons": table, "meta": meta},
        open(OUT_JSON, "w", encoding="utf-8"), ensure_ascii=False, indent=1, sort_keys=True,
    )
    print("tulis %s: %d resep, %d kelas unik" % (
        os.path.relpath(OUT_JS, ROOT), len(items), len(set(table.values()))))


if __name__ == "__main__":
    main()
