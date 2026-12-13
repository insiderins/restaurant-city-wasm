#!/usr/bin/env python3
"""gen-preloader-svg.py — ekstrak layar loading asli (preloader_asset.swf) jadi SVG.

Sumber: original/imported-assets/_swflib_preloader_asset.swf_shapes.pack.json.bin
Format : {cid: {w,h,g:[a,b,c,d,tx,ty], p:[[path,fill,...]]}}

Untuk setiap shape yang dipakai PreloadingScene, script ini menulis SVG dengan
viewBox terpusat pada origin SWF (0,0), sehingga penempatan di CSS cukup memakai
matriks PlaceObject asli ([s,0,0,s,tx,ty]).

Output: www/preloader/*.svg
Jalankan: python3 tools/gen-preloader-svg.py
"""
import json, re, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PACK = ROOT / "original/imported-assets/_swflib_preloader_asset.swf_shapes.pack.json.bin"
OUT = ROOT / "www/preloader"

# cid -> nama file keluaran (lihat PreloadingScene di library.json preloader)
SHAPES = {
    "14": "logo.svg",              # wordmark playfish (state loading)
    "23": "logo-complete.svg",     # wordmark playfish varian (state complete)
    "16": "word-loading.svg",      # teks "loading"
    "25": "word-initializing.svg", # teks "Initializing..."
    "11": "wave.svg",              # 1 tile gelombang 1000.2x125.6
    "7": "banner.svg",             # placeholder banner 500x150 #d0d0d0
}

NUM = re.compile(r"-?\d+(?:\.\d+)?")


def bbox(paths):
    xs, ys = [], []
    for it in paths:
        n = [float(v) for v in NUM.findall(it[0])]
        xs += n[0::2]
        ys += n[1::2]
    return min(xs), min(ys), max(xs), max(ys)


def main():
    pack = json.loads(PACK.read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    meta = {}
    for cid, name in SHAPES.items():
        s = pack[cid]
        x0, y0, x1, y1 = bbox(s["p"])
        w, h = x1 - x0, y1 - y0
        # geser gambar supaya origin SWF (0,0) = titik tengah shape
        ox, oy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
        body = "".join(
            f'<path d="{it[0]}" fill="{it[1]}" fill-rule="evenodd"/>' for it in s["p"]
        )
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:.2f}" height="{h:.2f}" '
            f'viewBox="{x0 - ox:.2f} {y0 - oy:.2f} {w:.2f} {h:.2f}" '
            f'shape-rendering="geometricPrecision">'
            f'<g transform="translate({-ox:.3f} {-oy:.3f})">{body}</g></svg>\n'
        )
        (OUT / name).write_text(svg)
        meta[name] = {"cid": int(cid), "w": round(w, 2), "h": round(h, 2),
                      "fills": sorted({it[1] for it in s["p"]})}
        print(f"{name:26s} cid {cid:>3s} {w:7.2f} x {h:6.2f}")


if __name__ == "__main__":
    main()
