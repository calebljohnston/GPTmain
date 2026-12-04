"""Build the dice edition and the previous card campaign for the same-origin launcher."""
from pathlib import Path
from shutil import copyfile
import re
import sys

src = Path(__file__).resolve().parent
out = Path(sys.argv[1]) if len(sys.argv) > 1 else src.parent / 'dist'
out.mkdir(parents=True, exist_ok=True)
common = ['content', 'campaign', 'rules', 'roll-catalog', 'mixed-dice', 'companies', 'field-gear', 'roll-rules', 'roll-save', 'save', 'display', 'pages']
base_styles = ['front', 'battlefield', 'phone']

def bundle(scripts, styles, version):
    code = []
    for name in scripts:
        source = (src / (name + '.mjs')).read_text()
        source = re.sub(r'^import .*?;\s*$', '', source, flags=re.M)
        code.append(re.sub(r'^export ', '', source, flags=re.M))
    html = (src / 'screen.html').read_text().replace('data-foothold-build="western-front-9"', 'data-foothold-build="'+version+'"')
    css = '\n'.join((src / (name + '.css')).read_text() for name in styles)
    return html.replace('<!--STYLE-->', '<style>'+css+'</style>').replace('<!--SCRIPT-->', '<script type="module">'+'\n'.join(code)+'</script>')

dice = bundle(common + ['field-atmosphere', 'roll-field', 'depot-offers', 'depot-view', 'die-workshop', 'operation-map', 'after-action', 'lesson', 'turn-tally', 'roll-ui'], base_styles + ['roll-field', 'field-atmosphere', 'roll', 'depot', 'die-workshop', 'operation-map', 'lesson', 'arcade-field'], 'western-front-arcade-19')
classic = bundle(common + ['review', 'battlefield', 'ui'], base_styles, 'western-front-cards-9')
(out/'game.html').write_text(dice)
(out/'card-front.html').write_text(classic)
if '--phone-check' in sys.argv[2:]:
    for name, game in [('phone-client',classic),('roll-client',dice)]:
        (out/(name+'.html')).write_text(game.replace('foothold.western-front.v1','foothold.qa.western-front'))
    for file in ['phone-check.html','roll-check.html']:
        copyfile(src/file,out/file)
    (out/'source').mkdir(exist_ok=True)
    for name in common+['playtest']:
        copyfile(src/(name+'.mjs'),out/'source'/(name+'.mjs'))
