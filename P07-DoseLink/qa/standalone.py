"""Bundle all local assets and scripts into a single offline HTML document."""
from pathlib import Path
from base64 import b64encode
import re

root = Path(__file__).resolve().parents[1]
def source(name):
    return (root / name).read_text(encoding='utf-8')

def image_uri(name):
    return 'data:image/svg+xml;base64,' + b64encode((root/name).read_bytes()).decode('ascii')

doc = source('index.html')
doc = doc.replace('href="mark.svg"', 'href="'+image_uri('mark.svg')+'"')
doc = re.sub(r'\s*<link rel="manifest"[^>]*>', '', doc)
for name in ['icons.css','app.css']:
    css = re.sub(r'url\("(assets/[^"]+)"\)', lambda m:'url("'+image_uri(m[1])+'")',source(name))
    doc = doc.replace('<link rel="stylesheet" href="'+name+'">','<style>\n'+css+'\n</style>')
for name in ['data/store.js','app.js']:
    doc = doc.replace('<script src="'+name+'"></script>', '<script>\n'+source(name)+'\n</script>')
(root / 'DoseLink.html').write_text(doc, encoding='utf-8')
