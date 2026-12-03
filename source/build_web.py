"""Build the GitHub branch entry, campaign client, and its local artwork."""
from pathlib import Path
import re
import sys
import shutil

root = Path(__file__).resolve().parent
src = root / 'dist'
out = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root / 'web-release'
out.mkdir(parents=True, exist_ok=True)
names = ['content','engine','expedition','cards','storage','icons','front','plays','frontview','views','board','companycrew','companyroute','company','companysave','companyhand','crossingview','companyui','dicecontent','dicegame','dicesave','diceorders','diceui','app']
modules = ['"use strict";']
for name in names:
    code = (src/'js'/f'{name}.mjs').read_text()
    code = re.sub(r"import \{([^}]+)\} from '\./(\w+)\.mjs';",
                  lambda match:'const {'+match[1].replace(' as ',': ')+'} = module_'+match[2]+';', code)
    exports = re.findall(r'^export (?:const|function) (\w+)',code,re.M)
    code = re.sub(r'^export ', '',code,flags=re.M)
    modules.append('const module_'+name+' = (()=>{\n'+code+'\nreturn {'+', '.join(exports)+'};\n})();')
html = (src/'index.html').read_text()
html = re.sub(r'<link rel="stylesheet"[^>]+><link rel="preload"[^>]+><script[^>]+></script>',
              lambda _:'<style>'+(src/'style.css').read_text()+'</style>',html)
(out/'game.html').write_text(html.replace('</body>','<script>'+'\n'.join(modules)+'</script></body>'))
for entry in ['index.html','play.html']:
    shutil.copyfile(root/'launcher.html',out/entry)
for file in ['style.css','field-notes.html','roguelike-research.html','foothold-source.zip']:
    if (src/file).exists():
        shutil.copyfile(src/file,out/file)
for folder in ['art','fonts']:
    shutil.copytree(src/folder,out/folder,dirs_exist_ok=True)

# Preserve the last dice campaign as a same-origin entry for earlier saves.
from subprocess import run
shutil.copyfile(out/'game.html',out/'raven-ridge.html')
run([sys.executable, str(root/'western-front'/'build.py'), str(out)], check=True)
