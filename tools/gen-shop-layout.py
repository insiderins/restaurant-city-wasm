#!/usr/bin/env python3
"""Ekstrak tata letak panel shop asli (ItemChooserScene / ItemChooserScene2).

Sumber: www/assets/game_asset/library.json (hasil unpack SWF) + www/assets/catalog.json.
Output: www/assets/shop-layout.json

Yang diambil per instans di dalam scene:
  name  - nama instance di SWF (mc_tabShop, mc_item0, ...)
  cls   - nama kelas yang bisa diinstansiasi wasm (None kalau karakter tidak diekspor)
  tx,ty - translasi matriks asli
  bbox  - [x0,y0,w,h] bbox kelas dari katalog (relatif ke origin kelas)

Pemakaian:
  python3 tools/gen-shop-layout.py            # tulis www/assets/shop-layout.json
  python3 tools/gen-shop-layout.py --check    # gagal (exit 1) kalau ada kelas hilang wajib
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIB = ROOT / 'www/assets/game_asset/library.json'
CAT = ROOT / 'www/assets/catalog.json'
OUT = ROOT / 'www/assets/shop-layout.json'

# scene yang dipakai: ItemChooserScene = tab shop/inventory (10 slot),
# ItemChooserScene2 = varian "own" dengan 12 slot + mc_removeAll
SCENES = {'shop': 2098, 'own': 2099}

# kelas yang WAJIB ada supaya panel bisa dibangun; kalau hilang, layout dianggap rusak
REQUIRED = ['ItemChoosePanel', 'ButtonShopItems', 'ButtonInventory',
            'ButtonNewItems', 'ButtonCashItems', 'ItemButton', 'Arrow', 'ArrowRight']


def main() -> int:
    lib = json.loads(LIB.read_text())
    cat = json.loads(CAT.read_text())
    ga = {c['name']: c for c in cat['libs']['game_asset']['classes']}
    inv = {str(v): k for k, v in lib['classes'].items()}
    chars = lib['characters']

    out = {'source': str(LIB.name), 'frameRate': lib['frameRate'], 'scenes': {}}
    for key, cid in SCENES.items():
        ch = chars.get(str(cid))
        if not ch:
            print(f'scene {key} (cid {cid}) tidak ada', file=sys.stderr)
            return 1
        inst = []
        for o in ch['frames'][0]:
            cls = inv.get(str(o.get('id')))
            cid = o.get('id')
            b = ga.get(cls) if cls else None
            # key = nama kelas kalau diekspor, kalau tidak pakai id mentah
            # ber-namespace. Resolver wasm (rc_build_at) memakai key apa adanya
            # saat tidak ada di peta kelas, jadi "game_asset:2081" tetap render
            # selama sprite-nya ikut ter-parse dari characters.
            rkey = cls or ('game_asset:%s' % cid)
            child = chars.get(str(cid)) or {}
            states = child.get('totalFrames') or 1
            labels = [l.get('name') for l in child.get('labels', [])]
            rows = {'name': o.get('name'), 'cls': cls, 'cid': cid, 'key': rkey,
                    'states': states, 'stateLabels': labels,
                    'depth': o.get('depth'), 'tx': o['matrix'][4], 'ty': o['matrix'][5]}
            if b:
                rows['bbox'] = [b['x'], b['y'], b['w'], b['h']]
                rows['frames'] = b['frames']
            inst.append(rows)
        xs, ys = [], []
        for r in inst:
            if 'bbox' not in r:
                continue
            x0, y0, w, h = r['bbox']
            xs += [r['tx'] + x0, r['tx'] + x0 + w]
            ys += [r['ty'] + y0, r['ty'] + y0 + h]
        missing = [r['name'] for r in inst if 'bbox' not in r]
        raw = [r['name'] for r in inst if not r['cls'] and r.get('cid')]
        out['scenes'][key] = {
            'cid': cid,
            'bounds': [min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)],
            'instances': inst,
            'noClass': missing,
            'rawKey': raw,
        }
        print(f"{key}: {len(inst)} instans, bbox {out['scenes'][key]['bounds']}, "
              f"{len(missing)} tanpa kelas: {', '.join(n for n in missing if n)}")

    have = {r['cls'] for r in out['scenes']['shop']['instances'] if r.get('cls')}
    lost = [n for n in REQUIRED if n not in have]
    if '--check' in sys.argv and lost:
        print('kelas wajib hilang: ' + ', '.join(lost), file=sys.stderr)
        return 1

    OUT.write_text(json.dumps(out, indent=1) + '\n')
    print('tulis', OUT.relative_to(ROOT))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
