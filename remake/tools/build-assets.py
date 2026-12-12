from pathlib import Path
import json
from collections import Counter
from urllib.parse import urlsplit, unquote
import shutil
ROOT=Path(__file__).resolve().parents[1]
CAP=ROOT.parent/'capture'
IMPORTED=ROOT.parent/'imported-assets'
OUT=ROOT/'assets'
OUT.mkdir(parents=True,exist_ok=True)
def dump(path,data):
    content=json.dumps(data,separators=(',',':'),ensure_ascii=False).encode('utf-8')
    if path.is_file() and path.read_bytes()==content:
        return
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_suffix(path.suffix+'.tmp')
    tmp.write_bytes(content)
    tmp.replace(path)
manifest={'libraries':{},'missingMedia':[],'gameData':{},'missingGameData':[]}
source_manifest=json.loads((CAP/'manifest.json').read_text())
# imported-assets/manifest.json = hasil tools/fetch-missing-assets.cjs (byte asli,
# menggantikan placeholder '<<binary N>>' dari capture-session.cjs).
imported_manifest_path=IMPORTED/'manifest.json'
if imported_manifest_path.is_file():
    source_manifest={**source_manifest,**json.loads(imported_manifest_path.read_text())}
by_path={}
for k,v in source_manifest.items():
    if Path(k).name==k and k not in ('.','..'):
        by_path.setdefault(unquote(urlsplit(v['url']).path),[]).append(k)
def resolve_asset(path):
    for directory in (IMPORTED,CAP):
        for key in by_path.get(path,[]):
            p=directory/key
            if p.is_file() and p.stat().st_size>0:
                with p.open('rb') as f:
                    if not f.read(8).startswith(b'<<binary'):
                        return p
    return None
for file in sorted(CAP.glob('_swflib_*.swf_library.json.bin*')):
    lib=file.name.split('.swf_')[0].removeprefix('_swflib_')
    data=json.loads(file.read_text()); chars=data['characters']; folder=OUT/lib
    import sys
    previous_path=OUT/'manifest.json'
    previous=json.loads(previous_path.read_text()).get('libraries',{}).get(lib,{}) if previous_path.exists() else {}
    existing=list((folder/'shapes').glob('*.json'))
    packs=list(CAP.glob('_swflib_'+lib+'.swf_shapes.pack.json.bin*'))
    if '--full' not in sys.argv and previous and len(existing)==previous.get('chunks',-1) and all(p.stat().st_size>0 for p in existing) and (not packs or (existing and min(p.stat().st_mtime for p in existing)>=max(p.stat().st_mtime for p in packs))):
        shapes=range(previous['shapes'])
        chunks=range(previous['chunks'])
    else:
        shapes=json.loads(packs[0].read_text()) if packs else {}
        chunks={}
        for key,shape in shapes.items(): chunks.setdefault(str(int(key)//128),{})[key]=shape
        for key,chunk in chunks.items(): dump(folder/'shapes'/f'{key}.json',chunk)
    media={}
    for key,c in chars.items():
        src=c.get('src') or c.get('file') or (c.get('svg') if c.get('type')=='statictext' else None)
        if not src: continue
        valid=resolve_asset('/swflib/'+lib+'.swf/'+unquote(src))
        if valid:
            dest=folder/'media'/Path(src).name; dest.parent.mkdir(parents=True,exist_ok=True); dest.write_bytes(valid.read_bytes()); media[key]='media/'+dest.name
        else: manifest['missingMedia'].append({'library':lib,'id':key,'path':src})
    dump(folder/'library.json',{'characters':chars,'classes':data['classes'],'exports':data['exports'],'frameRate':data['frameRate'],'media':media})
    manifest['libraries'][lib]={'classes':data['classes'],'frames':{n:chars.get(str(i),{}).get('totalFrames',1) for n,i in data['classes'].items()},'characters':len(chars),'shapes':len(shapes),'chunks':len(chunks),'types':dict(Counter(c.get('type') for c in chars.values())),'frameRate':data['frameRate']}
for name in ['model','avatar','ingredient','recipe','restaurant','front','perk','quiz','challenge','appointment','lang_en','lang_fr']:
    source=resolve_asset('/'+name+'.bin')
    if source is None:
        raw=ROOT/'data'/'gamedata'/(name+'.raw')
        if raw.is_file() and raw.stat().st_size>0:
            manifest['gameData'][name]={'path':'data/gamedata/'+raw.name,'bytes':raw.stat().st_size,'source':'gamedata/raw'}
            continue
        manifest['missingGameData'].append(name)
        continue
    dest=OUT/'data'/(name+'.bin')
    dest.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(source,dest)
    manifest['gameData'][name]={'path':'data/'+dest.name,'bytes':dest.stat().st_size}
dump(OUT/'manifest.json',manifest)
print('Missing game data:',manifest['missingGameData'])
print('Asset libraries:',len(manifest['libraries']))
print('Classes:',sum(len(v['classes']) for v in manifest['libraries'].values()))
print('Vector shapes:',sum(v['shapes'] for v in manifest['libraries'].values()))
print('Missing media references:',len(manifest['missingMedia']))
print('Asset bytes:',sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file()))
