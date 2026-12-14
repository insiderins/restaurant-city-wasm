#!/usr/bin/env python3
"""Ekstrak katalog & harga toko dari `_restaurant.bin` asli.

`original/bundle-capture/_restaurant.bin` = zlib(deflate) dari
`restaurant.xsd` XML (root `<database>`, 17 `<group>`, tiap item punya
`id/className/name/cost/cash/unlockLevel/type/hash`).

Output: `www/assets/cash-catalog.json`

  { "generatedBy": "tools/gen-cash-catalog.py",
    "source": "original/bundle-capture/_restaurant.bin",
    "total": 640,
    "byCurrency": {"coin": 610, "cash": 23, "other": 7},
    "groups": [ { "buttonName": "Decor", "name": "Decoration",
                  "type": "decorItem", "items": [ {...} ] } ] }

Jalankan: python3 tools/gen-cash-catalog.py
"""
import json
import pathlib
import zlib
from xml.etree import ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'original/bundle-capture/_restaurant.bin'
OUT = ROOT / 'www/assets/cash-catalog.json'

INT_FIELDS = ('cost', 'cash', 'unlockLevel', 'id')


def load_xml() -> ET.Element:
    raw = SRC.read_bytes()
    text = zlib.decompress(raw).decode('utf-8-sig')
    return ET.fromstring(text)


def build() -> dict:
    root = load_xml()
    groups = []
    by_currency = {'coin': 0, 'cash': 0, 'other': 0}
    total = 0

    for group in root:
        items = []
        for node in group:
            rec = {'tag': node.tag}
            for key, value in node.attrib.items():
                if key in INT_FIELDS:
                    try:
                        rec[key] = int(value)
                        continue
                    except ValueError:
                        pass
                rec[key] = value
            # harga: `cost` = koin, `cash` = Playfish cash; selain itu gratis/event
            if rec.get('cash'):
                rec['currency'] = 'cash'
            elif rec.get('cost'):
                rec['currency'] = 'coin'
            else:
                rec['currency'] = 'other'
            by_currency[rec['currency']] += 1
            total += 1
            items.append(rec)
        groups.append({
            'buttonName': group.attrib.get('buttonName', ''),
            'name': group.attrib.get('name', ''),
            'type': group.attrib.get('type', ''),
            'items': items,
        })

    return {
        'generatedBy': 'tools/gen-cash-catalog.py',
        'source': 'original/bundle-capture/_restaurant.bin',
        'total': total,
        'byCurrency': by_currency,
        'groups': groups,
    }


def main() -> None:
    data = build()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    counts = {g['buttonName'] or g['name']: len(g['items']) for g in data['groups']}
    print(f'{OUT.relative_to(ROOT)}: {data["total"]} item · {data["byCurrency"]}')
    print('grup:', counts)


if __name__ == '__main__':
    main()
