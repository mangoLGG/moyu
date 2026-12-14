"""Regenerate the service worker and optional portable, standalone HTML from dist/."""
from pathlib import Path
from base64 import b64encode
import re, json, hashlib, sys
root=Path(__file__).resolve().parent.parent / 'dist'
def read(f): return (root/f).read_text(encoding='utf-8')
def data(f,mime): return 'data:'+mime+';base64,'+b64encode((root/f).read_bytes()).decode()
assets=sorted(str(f.relative_to(root)) for f in root.rglob('*') if f.is_file() and f.name not in ('sw.js','licenses.txt'))
worker=(root.parent/'src/sw-body.js').read_bytes()
page=read('index.html')
versions=dict(re.findall(r'(?:src|href)="([^"?]+)(\?v=[0-9.]+)"',page))
assert set(versions).issubset(set(assets))
aliases={name+version:name for name,version in versions.items()}
version=hashlib.sha256(worker+b''.join((root/f).read_bytes() for f in assets)).hexdigest()[:12]
(root/'sw.js').write_text('const CACHE="moyu-'+version+'"\nconst RESOURCES='+json.dumps(assets)+'\nconst ALIASES='+json.dumps(aliases)+'\n'+worker.decode(),encoding='utf-8')
if len(sys.argv)<2: sys.exit()
for alias,name in aliases.items(): page=page.replace('"'+alias+'"','"'+name+'"')
page=re.sub(r'\s*<link rel="(manifest|apple-touch-icon)"[^>]+>', '', page)
page=page.replace('assets/mark.svg',data('assets/mark.svg','image/svg+xml'))
math=re.sub(r'url\((fonts/[^)]+)\)',lambda m:'url('+data('vendor/'+m[1],'font/woff2')+')',read('vendor/math.css'))
page=page.replace('<link rel="stylesheet" href="vendor/math.css">','<style>'+math+'</style>')
page=page.replace('<link rel="stylesheet" href="style.css">','<style>'+read('style.css')+'</style>')
sources=re.findall(r'<script defer src="([^"]+)"></script>',page)
page=re.sub(r'\s*<script defer[^>]+></script>','',page)
before="window.MoyuStandalone=true;window.MoyuCover='"+data('assets/lake.webp','image/webp')+"';"
scripts='\n'.join('<script>'+v.replace('</script','<\\/script')+'</script>' for v in [before]+[read(f) for f in sources])
page=page.replace('</body>',scripts+'\n</body>')
page=page.replace('</html>','<!--\n'+read('vendor/licenses.txt').replace('--','—')+'\n-->\n</html>')
Path(sys.argv[1]).write_text(page,encoding='utf-8')
