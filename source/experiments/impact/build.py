"""Bundle the isolated dice experiment with the existing symbol-scoring rules."""
import re
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
front = here.parents[1] / 'western-front'
inputs = [front / (n + '.mjs') for n in ['content', 'campaign', 'rules', 'roll-catalog', 'mixed-dice', 'companies', 'field-gear', 'roll-rules']]
modules = []
for path in [*inputs, here / 'rules.mjs', here / 'ui.mjs']:
    module = re.sub(r'^import [^\n]+;\s*$', '', path.read_text(), flags=re.M)
    modules.append(re.sub('^export ', '', module, flags=re.M))
modules.insert(len(inputs), '{')
modules.append('}')
Path(sys.argv[1]).write_text((here/'table.html').read_text().replace('/* LAB_MODULE */','\n'.join(modules)))
