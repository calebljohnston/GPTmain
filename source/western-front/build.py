"""Bundle the portable game for the existing same-origin iPhone launcher."""
from pathlib import Path
import re
import sys
src = Path(__file__).resolve().parent
out = Path(sys.argv[1]) if len(sys.argv)>1 else src.parent / 'dist'
out.mkdir(parents=True, exist_ok=True)
code = []
for file in ('content.mjs','campaign.mjs','rules.mjs','save.mjs','display.mjs','review.mjs','battlefield.mjs','pages.mjs','ui.mjs'):
    text = (src / file).read_text()
    text = re.sub(r"^import .*?;\s*$", "", text, flags=re.M)
    text = re.sub(r"^export ", "", text, flags=re.M)
    code.append(text)
html = (src/'screen.html').read_text().replace('<!--STYLE-->', '<style>'+(src/'front.css').read_text()+'\n'+(src/'battlefield.css').read_text()+'\n'+(src/'phone.css').read_text()+'</style>')
html = html.replace('<!--SCRIPT-->', '<script type="module">'+'\n'.join(code)+'</script>')
(out/'game.html').write_text(html)
if '--phone-check' in sys.argv[2:]:
    from shutil import copyfile
    # Use a separate save namespace so test campaigns cannot touch a player's progress.
    (out/'phone-client.html').write_text(html.replace('foothold.western-front.v1','foothold.qa.western-front'))
    copyfile(src/'phone-check.html',out/'phone-check.html')
    (out/'source').mkdir(exist_ok=True)
    for name in ('content.mjs','campaign.mjs','rules.mjs','save.mjs','playtest.mjs'):
        copyfile(src/name,out/'source'/name)
