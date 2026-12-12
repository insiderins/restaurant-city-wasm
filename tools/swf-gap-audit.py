#!/usr/bin/env python3
"""Audit gap rekonstruksi SWF dari artefak hasil capture server.

Masukan: tree aset hasil capture (<root>/<library>/library.json + shapes/*.json + media/*).
Keluaran: tabel cakupan per library + referensi yang tidak bisa di-resolve.

Dipakai untuk menjawab: "kalau kita mau bangun ulang file .swf dari artefak ini,
bagian mana yang utuh, bagian mana yang hilang?"

Pemakaian:
    python3 tools/swf-gap-audit.py --root /Users/promac/Projects/rc-recon/remake/assets
    python3 tools/swf-gap-audit.py --root ... --markdown docs/SWF-GAP.md
"""
from __future__ import annotations

import argparse
import collections
import json
import os
import sys

# Field timeline yang HANYA dimiliki tag SWF tertentu. Kehadirannya di artefak
# berarti tag itu bisa dibangun ulang; ketiadaannya berarti gap struktural.
TIMELINE_FIELDS = ("matrix",)


def load_json(path):
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def shape_ids(shapes_dir):
    """Union seluruh pack shapes/N.json -> set id shape."""
    ids = set()
    entries = 0
    if not os.path.isdir(shapes_dir):
        return ids, entries
    for name in sorted(os.listdir(shapes_dir)):
        if not name.endswith(".json"):
            continue
        pack = load_json(os.path.join(shapes_dir, name))
        if not isinstance(pack, dict):
            continue
        entries += len(pack)
        ids |= {str(k) for k in pack.keys()}
    return ids, entries


def audit_library(lib_dir):
    lib = os.path.basename(lib_dir)
    library = load_json(os.path.join(lib_dir, "library.json"))
    chars = library.get("characters") or {}
    root = library.get("root") or {}
    media = set(os.listdir(os.path.join(lib_dir, "media"))) if os.path.isdir(os.path.join(lib_dir, "media")) else set()
    sids, pack_entries = shape_ids(os.path.join(lib_dir, "shapes"))

    types = collections.Counter()
    ops = collections.Counter()
    frames_total = 0
    animated = []
    unresolved = collections.Counter()
    unresolved_examples = collections.defaultdict(list)

    def basename(ref: str) -> str:
        return os.path.basename(ref.replace("\\", "/"))

    def mark(kind: str, ref: str):
        unresolved[kind] += 1
        if len(unresolved_examples[kind]) < 3:
            unresolved_examples[kind].append(ref)

    def walk_frames(frames):
        refs = set()
        for frame in frames or []:
            if not isinstance(frame, list):
                continue
            for op in frame:
                if not isinstance(op, dict):
                    continue
                ops[op.get("op", "?")] += 1
                if "id" in op:
                    refs.add(str(op["id"]))
        return refs

    sprite_refs = set()

    for cid, entry in chars.items():
        ctype = entry.get("type", "?")
        types[ctype] += 1
        if ctype == "shape":
            if str(cid) not in sids:
                mark("shape", f"id {cid}")
        elif ctype == "sprite":
            refs = walk_frames(entry.get("frames"))
            sprite_refs |= refs
            n = len(entry.get("frames") or [])
            frames_total += n
            if n > 1:
                animated.append(n)
        elif ctype == "bitmap":
            if basename(entry.get("src", "")) not in media:
                mark("bitmap", entry.get("src", ""))
        elif ctype == "font":
            if basename(entry.get("file", "")) not in media:
                mark("font", entry.get("file", ""))
        elif ctype in ("text", "statictext"):
            ref = entry.get("svg") or ""
            if ref and basename(ref) not in media:
                mark("text", ref)
        if "frames" in entry and ctype != "sprite":
            walk_frames(entry.get("frames"))

    # Referensi silang dari sprite/root ke karakter lain.
    root_refs = walk_frames(root.get("frames"))
    missing_children = sorted({r for r in (sprite_refs | root_refs) if r not in chars})

    return {
        "library": lib,
        "swf": library.get("swf"),
        "swf_version": library.get("swfVersion"),
        "frame_rate": library.get("frameRate"),
        "classes": len(library.get("classes") or {}),
        "names": len(library.get("exports") or {}),
        "characters": len(chars),
        "types": dict(types),
        "shape_pack_entries": pack_entries,
        "shape_pack_ids": len(sids),
        "sprites": types.get("sprite", 0),
        "animated_sprites": len(animated),
        "max_frames": max(animated) if animated else 0,
        "frames_total": frames_total,
        "ops": dict(ops),
        "root_frames": root.get("totalFrames"),
        "root_labels": len(root.get("labels") or []),
        "media": len(media),
        "unresolved": dict(unresolved),
        "unresolved_examples": {k: v for k, v in unresolved_examples.items()},
        "missing_children": missing_children[:10],
        "missing_children_count": len(missing_children),
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True, help="folder berisi <library>/library.json")
    ap.add_argument("--markdown", help="tulis laporan markdown ke path ini")
    args = ap.parse_args()

    libs = [
        d
        for d in sorted(os.listdir(args.root))
        if os.path.isfile(os.path.join(args.root, d, "library.json"))
        and d in ("game_asset", "indoor_asset", "outdoor_asset", "avatar_asset",
                  "ingredient_asset", "perk_asset", "sound_asset", "preloader_asset")
    ]
    results = [audit_library(os.path.join(args.root, d)) for d in libs]

    lines = []
    lines.append("| Library | chars | shape | sprite (anim) | frame | ops | unresolved |")
    lines.append("|---|---|---|---|---|---|---|")
    for r in results:
        t = r["types"]
        unres = sum(r["unresolved"].values())
        lines.append(
            "| {lib} | {c} | {sh} | {sp} ({an}) | {fr} | {ops} | {u} |".format(
                lib=r["library"],
                c=r["characters"],
                sh=t.get("shape", 0),
                sp=r["sprites"],
                an=r["animated_sprites"],
                fr=r["frames_total"],
                ops="+".join(f"{k}:{v}" for k, v in sorted(r["ops"].items())) or "-",
                u=unres if unres else "0",
            )
        )
    text = "\n".join(lines)
    print(text)
    for r in results:
        if r["unresolved"]:
            print(f"  ! {r['library']}: {r['unresolved']} -> {r['unresolved_examples']}")
        if r["missing_children_count"]:
            print(f"  ! {r['library']}: child id hilang {r['missing_children_count']} contoh {r['missing_children']}")

    if args.markdown:
        out = [text, ""]
        out.append(json.dumps(results, indent=2))
        with open(args.markdown, "w", encoding="utf-8") as fh:
            fh.write("\n".join(out) + "\n")
        print(f"-> {args.markdown}")

    total_missing = sum(sum(r["unresolved"].values()) + r["missing_children_count"] for r in results)
    return 0 if total_missing == 0 else 2


if __name__ == "__main__":
    sys.exit(main())
