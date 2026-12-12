#!/usr/bin/env python3
"""Rakit ulang `*.pack.json` game rc-lite dari hasil ekstraksi SWF terbaru.

Latar: `rc-recon/remake/tools/build-assets.py` hanya memecah shapes SWF menjadi
chunk `assets/<lib>/shapes/<n>.json` (maks 128 shape per chunk) plus
`library.json`; ia TIDAK menulis satu file pack. Loader game
(`www/app.js:139` -> `rc_add_pack`) justru mengharapkan satu file
`assets/<lib>.pack.json` berisi map datar:

    {"<charId>": {"w": <lebar>, "h": <tinggi>, "g": [a,b,c,d,tx,ty],
                  "p": [["<path SVG>", <fill>], ...]}, ...}

Skrip ini menjembatani keduanya: gabungkan semua chunk `shapes/*.json` milik
satu library menjadi satu map, urutkan key secara numerik (urutan ini yang
dipakai pack lama, sehingga output byte-identik bila geometri tidak berubah),
lalu tulis JSON kompak (separator `,`/`:` + UTF-8, tanpa escape non-ASCII)
persis seperti format pack yang sudah ada.

Contoh pakai:

    # regenerate 6 pack ke www/assets/ (backup dulu!)
    python3 tools/pack-from-shapes.py \
        --src /Users/promac/Projects/rc-recon/remake/assets \
        --out www/assets

    # cek saja tanpa menulis (dry-run)
    python3 tools/pack-from-shapes.py --dry-run

Cek hasil: `shasum -a256 www/assets/*.pack.json`. Bila isi shapes tidak
berubah, hash sama dengan pack sebelumnya. Jangan jalankan saat server dev
sedang memuat pack; tulisan bersifat atomik (tmp + replace) jadi aman.
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import sys
from pathlib import Path

LIBS = [
    "avatar_asset",
    "game_asset",
    "indoor_asset",
    "ingredient_asset",
    "outdoor_asset",
    "perk_asset",
]


def build_pack(src: Path, lib: str) -> dict:
    """Gabungkan chunk shapes milik `lib`, urut numerik berdasarkan charId."""
    chunk_paths = sorted(
        glob.glob(str(src / lib / "shapes" / "*.json")),
        key=lambda p: int(Path(p).stem),
    )
    if not chunk_paths:
        raise SystemExit(f"tidak ada chunk shapes untuk library {lib!r} di {src}")
    pack: dict = {}
    for path in chunk_paths:
        with open(path, encoding="utf-8") as fh:
            pack.update(json.load(fh))
    # key charId selalu string angka; urutkan numerik agar sama dengan pack lama
    return {k: pack[k] for k in sorted(pack, key=int)}


def dump(path: Path, data: dict, dry_run: bool) -> tuple[bool, int]:
    """Tulis JSON kompak secara atomik. Return (berubah?, ukuran byte)."""
    payload = json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    old = path.read_bytes() if path.is_file() else None
    changed = old != payload
    if changed and not dry_run:
        tmp = path.with_suffix(path.suffix + ".tmp")
        tmp.write_bytes(payload)
        tmp.replace(path)
    return changed, len(payload)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument(
        "--src",
        default="/Users/promac/Projects/rc-recon/remake/assets",
        help="folder assets hasil build-assets.py (berisi <lib>/shapes/*.json)",
    )
    ap.add_argument(
        "--out",
        default=str(Path(__file__).resolve().parents[1] / "www" / "assets"),
        help="folder tujuan file <lib>.pack.json",
    )
    ap.add_argument("--libs", default=",".join(LIBS), help="library yang diregenerasi, pisahkan koma")
    ap.add_argument("--dry-run", action="store_true", help="hitung saja, jangan tulis file")
    args = ap.parse_args()

    src, out = Path(args.src), Path(args.out)
    if not src.is_dir():
        raise SystemExit(f"source tidak ditemukan: {src}")
    out.mkdir(parents=True, exist_ok=True)

    total = 0
    for lib in [s.strip() for s in args.libs.split(",") if s.strip()]:
        pack = build_pack(src, lib)
        changed, size = dump(out / f"{lib}.pack.json", pack, args.dry_run)
        total += size
        mark = "DITULIS" if changed and not args.dry_run else ("BEDA" if changed else "identik")
        print(f"{lib:16s} shapes={len(pack):5d} bytes={size:9d} {mark}")
    print(f"total {total} byte{' (dry-run)' if args.dry_run else ''}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
