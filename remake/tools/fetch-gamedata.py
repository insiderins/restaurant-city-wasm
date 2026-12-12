#!/usr/bin/env python3
"""Fetch + inflate Restaurant City gameData payloads and rebuild avatar meshes.

Kenapa ada: file `.bin` di `capture/` adalah placeholder `<<binary N>>`
(bug capture-session.cjs yang men-string-kan body biner), jadi datanya hilang
walaupun ukuran asli tercatat di manifest.json. Skrip ini mengambil ulang dari
server dengan header browser, meng-inflate zlib, lalu mengekstrak COLLADA
`model.raw` menjadi `data/avatar-mesh.json` (vertex+uv+index) dan
`data/avatar-items.json` (database item).

Pemakaian:
    python3 tools/fetch-gamedata.py            # ambil ulang semua payload
    python3 tools/fetch-gamedata.py --no-net   # hanya rebuild dari data lokal
"""
import json
import os
import re
import sys
import urllib.request
import zlib
import xml.etree.ElementTree as ET

BASE = 'https://restaurantcity.fbgamesweb.com/'
VER = '?v=8ec1532b0a'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GD = os.path.join(ROOT, 'data', 'gamedata')
DATA = os.path.join(ROOT, 'data')

# nama -> query string (recipe/lang tidak ber-versi di resconfig.xml)
FILES = {
    'model': VER, 'avatar': VER, 'front': '', 'restaurant': '', 'recipe': '',
    'ingredient': VER, 'perk': VER, 'lang_en': '', 'lang_fr': '',
}


def fetch(name, qs):
    req = urllib.request.Request(BASE + name + '.bin' + qs, headers={
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
                      'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Referer': BASE, 'Accept': '*/*',
    })
    raw = urllib.request.urlopen(req, timeout=30).read()
    out = os.path.join(GD, name + '.raw')
    with open(out, 'wb') as f:
        f.write(zlib.decompress(raw))
    return out


def parse_meshes(model_xml):
    """COLLADA -> {meshes:{name:{v:[...],i:[...],mat}}, }. UV punya offset sendiri."""
    s = open(model_xml, encoding='utf-8', errors='replace').read()

    def farray(gid, suffix):
        m = re.search(r'<float_array id="%s-array"[^>]*>(.*?)</float_array>' % (gid + suffix), s, re.S)
        return [float(x) for x in m.group(1).split()] if m else None

    meshes = {}
    for gm in re.finditer(r'<geometry id="([^"]+)-mesh".*?</geometry>', s, re.S):
        gid, blk = gm.group(1), gm.group(0)
        pos, nrm, uv = farray(gid, '-mesh-positions'), farray(gid, '-mesh-normals'), farray(gid, '-mesh-map-channel1')
        tri = re.search(r'<triangles[^>]*material="([^"]+)"[^>]*>(.*?)</triangles>', blk, re.S)
        if not tri:
            continue
        mat, body = tri.group(1), tri.group(2)
        offs = {}
        for tag in re.findall(r'<input[^>]*>', body):
            sem = re.search(r'semantic="([^"]+)"', tag).group(1)
            off = re.search(r'offset="(\d+)"', tag)
            offs[sem] = int(off.group(1)) if off else 0
        idx = [int(x) for x in re.search(r'<p>(.*?)</p>', body, re.S).group(1).split()]
        stride = max(offs.values()) + 1
        verts, vmap, out_idx = [], {}, []
        for t in range(0, len(idx), stride):
            key = tuple(idx[t + offs[k]] for k in offs)
            if key not in vmap:
                vmap[key] = len(verts)
                pi = idx[t + offs.get('VERTEX', 0)]
                ni = idx[t + offs.get('NORMAL', offs.get('VERTEX', 0))]
                ti = idx[t + offs.get('TEXCOORD', offs.get('VERTEX', 0))]
                verts.append([round(pos[pi * 3], 2), round(pos[pi * 3 + 1], 2), round(pos[pi * 3 + 2], 2),
                              round(nrm[ni * 3], 4) if nrm else 0,
                              round(nrm[ni * 3 + 1], 4) if nrm else 0,
                              round(nrm[ni * 3 + 2], 4) if nrm else 0,
                              round(uv[ti * 3], 5) if uv else 0,
                              round(uv[ti * 3 + 1], 5) if uv else 0])
            out_idx.append(vmap[key])
        meshes[gid] = {'v': verts, 'i': out_idx, 'mat': mat}

    return {'meshes': meshes}


def parse_items(avatar_xml):
    root = ET.parse(avatar_xml).getroot()
    groups = []
    for g in root.findall('group'):
        items = []
        for it in g.findall('item'):
            items.append({
                'id': int(it.get('id')), 'name': it.get('name'),
                'cost': int(it.get('cost', -1)), 'object': it.get('object') or '',
                'texture': it.get('texture'), 'icon': it.get('iconName'),
                'invisible': it.get('invisible') == 'true', 'hideGroup': it.get('hideGroup'),
            })
        groups.append({'name': g.get('name'), 'parent': g.get('parent'), 'items': items})
    return {'source': 'avatar.bin', 'groups': groups}


def main():
    os.makedirs(GD, exist_ok=True)
    if '--no-net' not in sys.argv:
        for name, qs in FILES.items():
            print('fetch', name, fetch(name, qs))

    mesh = parse_meshes(os.path.join(GD, 'model.raw'))
    with open(os.path.join(DATA, 'avatar-mesh.json'), 'w') as f:
        json.dump(mesh, f, separators=(',', ':'))
    items = parse_items(os.path.join(GD, 'avatar.raw'))
    with open(os.path.join(DATA, 'avatar-items.json'), 'w') as f:
        json.dump(items, f, indent=0)

    print('meshes %d, groups %d, items %d' % (
        len(mesh['meshes']), len(items['groups']),
        sum(len(g['items']) for g in items['groups'])))


if __name__ == '__main__':
    main()
