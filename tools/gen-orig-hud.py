#!/usr/bin/env python3
"""Extract the original RoomUi HUD layout (game_asset char 2511) into
www/assets/orig-hud-layout.json so the remake can place real sprites at the
exact SWF coordinates instead of hand-written CSS chrome.

Run: python3 tools/gen-orig-hud.py
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
LIB = ROOT / 'www/assets/game_asset/library.json'
OUT = ROOT / 'www/assets/orig-hud-layout.json'

# tombol -> aksi panel remake (diisi di www/orig-hud.js)
def main():
    lib = json.loads(LIB.read_text())
    chars = lib['characters']
    room_ui = chars['2511']['frames'][0]
    items = []
    for e in room_ui:
        if e.get('op') != 'place':
            continue
        m = e.get('matrix') or [1, 0, 0, 1, 0, 0]
        items.append({
            'name': e.get('name'),
            'id': e.get('id'),
            'x': round(m[4], 2),
            'y': round(m[5], 2),
            'sx': round(m[0], 4),
            'sy': round(m[3], 4),
            'depth': e.get('depth'),
        })
    doc = {
        'source': 'game_asset.library.json characters.2511 (RoomUi) frame 0',
        'stage': [760, 600],
        'items': items,
    }
    OUT.write_text(json.dumps(doc, indent=1))
    print(f'wrote {OUT} ({len(items)} items)')

if __name__ == '__main__':
    main()
