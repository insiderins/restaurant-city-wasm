#!/usr/bin/env python3
"""Ekstrak timeline popup angka asli Restaurant City dari library.json.

Bukti: `CoinsAdded` (cid 766) BUKAN ikon koin, melainkan sprite 20 frame yang
menganimasikan skala + posisi + alpha anak `mc_content` (cid 765) yang berisi
teks `tf_amount` (cid 764) — contoh teks "+2" warna #ffd600, font
"Fontdinerdotcom Huggable" 18px, drop shadow #7c5613.

Keluaran: www/assets/game_asset/anim-float.json
  { "frameRate": 25, "classes": { "CoinsAdded": {"cid":766, "frames":[{"m":[a,b,c,d,tx,ty],"alpha":1}, ...], "text": {...}}, ... } }

Pemakaian: python3 tools/extract-float-anim.py
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIB = os.path.join(ROOT, 'www/assets/game_asset/library.json')
OUT = os.path.join(ROOT, 'www/assets/game_asset/anim-float.json')
TARGETS = {'CoinsAdded': 766, 'CoinsSubtractAsset': 769, 'GourmetPointAdded': 1929}


def text_style(chars, cid, seen=None):
    """Telusuri sprite sampai ketemu karakter bertipe text; ambil gaya teksnya."""
    seen = seen or set()
    if cid in seen or cid not in chars:
        return None
    seen.add(cid)
    c = chars[cid]
    if c.get('type') == 'text':
        html = c.get('text', '')
        color = re.search(r'color="(#[0-9a-fA-F]{6})"', html)
        return {
            'font': c.get('font'),
            'size': c.get('size'),
            'color': color.group(1) if color else c.get('color'),
            'align': c.get('align'),
            'bounds': c.get('bounds'),
        }
    for frame in c.get('frames') or []:
        for op in frame:
            for key in ('filters',):
                pass
            child = op.get('id')
            if child is None:
                continue
            hit = text_style(chars, str(child), seen)
            if hit:
                # drop shadow dari filter anak (bila ada)
                for f in op.get('filters') or []:
                    if f.get('type') == 'dropShadow':
                        hit['shadow'] = {
                            'color': f.get('color'), 'alpha': f.get('alpha'),
                            'blur': f.get('blurX'), 'distance': f.get('distance'),
                            'angle': f.get('angle'),
                        }
                return hit
    return None


def timeline(chars, cid):
    c = chars[str(cid)]
    out, alpha = [], 1.0
    for frame in c['frames']:
        mat, a = [1, 0, 0, 1, 0, 0], alpha
        for op in frame:
            if op.get('matrix'):
                mat = [round(v, 5) for v in op['matrix']]
            cx = op.get('cx')
            if cx and len(cx) >= 4:
                a = round(cx[3], 4)
        alpha = a
        out.append({'m': mat, 'alpha': a})
    return out


def main():
    lib = json.load(open(LIB))
    chars, classes = lib['characters'], lib['classes']
    res = {'frameRate': lib.get('frameRate', 25), 'classes': {}}
    for name, cid in TARGETS.items():
        if str(cid) not in chars:
            print('skip', name, cid, 'missing', file=sys.stderr)
            continue
        res['classes'][name] = {
            'cid': cid,
            'totalFrames': chars[str(cid)]['totalFrames'],
            'frames': timeline(chars, cid),
            'text': text_style(chars, str(cid)),
        }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump(res, f, indent=1)
        f.write('\n')
    print('tulis', OUT)
    for k, v in res['classes'].items():
        print(f"  {k}: {v['totalFrames']} frame, text={v['text']}")


if __name__ == '__main__':
    main()
