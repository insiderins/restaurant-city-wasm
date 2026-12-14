#!/usr/bin/env python3
"""gen-anim-classes.py — daftar kelas yang TERBUKTI animasi (punya framescript).

Latar: `catalog.json` menandai 1104 kelas `frames>=2`, tapi mayoritas puluhan itu
varian bentuk/arah (kursi 4 arah, meja 2 varian, jendela 2 bentuk). Bukti
animasi yang sah adalah framescript dari SWF asli: simbol dengan aksi `stop`
pada frame tertentu. Skrip ini mengumpulkan simbol itu, memetakan namanya ke
character id lewat library.json asli, lalu menulis `www/assets/anim-classes.json`
yang dipakai dua pihak:

  1. wasm — `rc_set_anims(ids)` membuat build() memilih frame dari jam animasi
     walau sprite hanya 2..8 frame (kelas terbukti), bukan varian.
  2. tools/animcovercheck.cjs + panel Efek & Koleksi — mengukur & menampilkan
     setiap kelas terbukti sebagai instans yang beranimasi.

Pemakaian: python3 tools/gen-anim-classes.py
"""

import glob
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAP = os.path.join(ROOT, 'original', 'bundle-capture')
OUT = os.path.join(ROOT, 'www', 'assets', 'anim-classes.json')


def lib_path(lib, kind):
    pat = os.path.join(CAP, f'_swflib_{lib}.swf_{kind}.json.bin_v_*.bin')
    hits = [p for p in glob.glob(pat) if p.endswith('.bin')]
    if not hits:
        hits = glob.glob(os.path.join(CAP, f'_swflib_{lib}.swf_{kind}.json.bin_v_*'))
    return hits[0] if hits else None


def load_json(path):
    if not path:
        return None
    with open(path, 'rb') as f:
        return json.loads(f.read())


def main():
    libs = ['avatar_asset', 'game_asset', 'indoor_asset', 'ingredient_asset',
            'outdoor_asset', 'perk_asset']
    classes = {}
    by_lib = {}
    scripts_total = 0
    for lib in libs:
        fs = load_json(lib_path(lib, 'framescripts'))
        lj = load_json(lib_path(lib, 'library'))
        ids = {k: v for k, v in (lj or {}).get('classes', {}).items()}
        symbols = (fs or {}).get('symbols') or {}
        n = 0
        for key, sym in symbols.items():
            name = (sym.get('class') or key).split('.')[-1]
            scripts = sym.get('scripts') or []
            if not scripts:
                continue
            stops = sorted({int(s.get('frame') or 0) for s in scripts})
            # Kunci simbol di framescripts.adalah character id library asli
            # (mis. "1000" = indoor_asset_fla.DoubleGlassDoorAnim_846), jadi pakai
            # kunci itu dulu; fallback ke lookup nama bila kuncinya bukan id.
            known_ids = set(str(v) for v in ids.values())
            cid = int(key) if str(key) in known_ids else ids.get(name)
            if cid is None:
                continue                      # nama class tak ada di library: tidak bisa dirender
            frames = max(stops + [1])
            classes[str(cid)] = {
                'id': cid, 'name': name,
                # Nama kelas penuh di library.json (mis.
                # indoor_asset_fla.DoubleGlassDoorAnim_846). Sebagian simbol hanya
                # terdaftar dengan nama ini, jadi renderer harus punya keduanya.
                'full': sym.get('class') or name, 'lib': lib,
                'frames': frames, 'stops': stops,
            }
            n += 1
            scripts_total += len(scripts)
        by_lib[lib] = n

    # Kelas beranimasi yang terbukti TAPI sprite-nya bukan animasi murni (frames
    # kecil) tetap dicatat; wasm memakai set ini untuk memilih frame jam animasi.
    payload = {
        'generatedBy': 'tools/gen-anim-classes.py',
        'source': 'original/bundle-capture/_swflib_*.swf_framescripts.json.bin',
        'proof': 'simbol dengan aksi framescript (stop) + map class->id library.json',
        'total': len(classes),
        'scripts': scripts_total,
        'byLib': by_lib,
        'classes': classes,
        'names': sorted({c['name'] for c in classes.values()}),
        'ids': sorted(classes.keys(), key=lambda s: int(s)),
    }
    with open(OUT, 'w') as f:
        json.dump(payload, f, indent=1, sort_keys=True)
    print(f'{OUT}: {len(classes)} kelas / {scripts_total} aksi · {by_lib}')


if __name__ == '__main__':
    main()
