import argparse,base64,json,re
from pathlib import Path
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[1]
CAP=ROOT.parent/'capture'
OUT=ROOT.parent/'imported-assets'
HOST='restaurantcity.fbgamesweb.com'
STATIC=re.compile(r'^/(?:swflib/[A-Za-z0-9_]+[.]swf/(?:images|sounds|fonts|texts)/[^/]+|(?:model|avatar|ingredient|recipe|restaurant|front|perk|quiz|challenge|appointment|lang_[a-z]+)[.]bin)$')
def allowed(url):
    u=urlsplit(url)
    return u.scheme=='https' and u.hostname==HOST and STATIC.fullmatch(u.path) is not None

def valid(path,data):
    if not data or data.startswith(b'<<binary') or len(data)>32*1024*1024:return False
    suffix=Path(urlsplit(path).path).suffix.lower()
    if suffix=='.png':return data.startswith(bytes.fromhex('89504e470d0a1a0a'))
    if suffix in ('.jpg','.jpeg'):return data.startswith(bytes.fromhex('ffd8ff'))
    if suffix=='.mp3':return data.startswith(b'ID3') or (len(data)>2 and data[0]==255 and data[1]&224==224)
    if suffix=='.ttf':return data[:4] in (bytes.fromhex('00010000'),b'OTTO',b'true')
    if suffix=='.svg':return b'<svg' in data[:2048]
    return suffix=='.bin' and len(data)>16 and not data.lstrip().lower().startswith((b'<!doctype',b'<html'))

def main():
    parser=argparse.ArgumentParser(description='Import authorized static assets from a local HAR only. No network requests.')
    parser.add_argument('har',nargs='?');parser.add_argument('--inventory',action='store_true');args=parser.parse_args()
    manifest=json.loads((CAP/'manifest.json').read_text()); expected={v['url']:k for k,v in manifest.items() if allowed(v['url']) and isinstance(k,str) and Path(k).name==k and k not in ('.','..')}
    if args.inventory:
        missing=[k for k in expected.values() if not (OUT/k).exists() and (not (CAP/k).exists() or (CAP/k).read_bytes().startswith(b'<<binary'))];print('Expected static assets:',len(expected));print('Missing:',len(missing));print(chr(10).join(sorted(missing)));return
    if not args.har:parser.error('provide local HAR or --inventory')
    har=json.loads(Path(args.har).read_text());OUT.mkdir(mode=0o700,exist_ok=True);count=0;skipped=0
    for e in har['log']['entries']:
        req=e.get('request',{});res=e.get('response',{});url=req.get('url','');key=expected.get(url)
        if not key or req.get('method')!='GET' or res.get('status')!=200:continue
        c=res.get('content',{});text=c.get('text')
        if not isinstance(text,str):skipped+=1;continue
        try:
            if c.get('encoding')=='base64':data=base64.b64decode(text,validate=True)
            elif urlsplit(url).path.endswith('.svg'):data=text.encode()
            else:skipped+=1;continue
        except ValueError:skipped+=1;continue
        if not valid(url,data):skipped+=1;continue
        dest=OUT/key
        if dest.exists() and dest.read_bytes()!=data:skipped+=1;continue
        if not dest.exists():dest.write_bytes(data);dest.chmod(0o600);count+=1
    print('Imported:',count,'Skipped invalid or conflicting:',skipped)
    print('Local asset directory:',OUT)
if __name__=='__main__':main()
