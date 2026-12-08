"""Build the dice edition and the previous card campaign for the same-origin launcher."""
from pathlib import Path
from shutil import copyfile
import re
import sys

src = Path(__file__).resolve().parent
out = Path(sys.argv[1]) if len(sys.argv) > 1 else src.parent / 'dist'
out.mkdir(parents=True, exist_ok=True)
common = ['content', 'campaign', 'rules', 'roll-catalog', 'mixed-dice', 'companies', 'field-gear', 'field-order', 'roll-rules', 'roll-save', 'save', 'display', 'pages']
base_styles = ['front', 'battlefield', 'phone']

def bundle(scripts, styles, version, template='screen.html'):
    code = []
    for name in scripts:
        source = (src / (name + '.mjs')).read_text()
        source = re.sub(r'^import\s+(?:[\w*\s,]+|\{[^}]+\})\s+from\s+[^;]+;[ \t]*$', '', source, flags=re.M)
        code.append(re.sub(r'^export ', '', source, flags=re.M))
    html = re.sub(r'data-foothold-build="[^"]+"', 'data-foothold-build="'+version+'"',
                  (src / template).read_text(), count=1)
    css = '\n'.join((src / (name + '.css')).read_text() for name in styles)
    return html.replace('<!--STYLE-->', '<style>'+css+'</style>').replace('<!--SCRIPT-->', '<script type="module">'+'\n'.join(code)+'</script>')

dice = bundle(common + ['field-atmosphere', 'field-direct', 'roll-field', 'depot-offers', 'depot-view', 'die-workshop', 'operation-map', 'after-action', 'lesson', 'order-forecast', 'turn-tally', 'field-meters', 'roll-ui'], base_styles + ['roll-field', 'field-atmosphere', 'roll', 'depot', 'die-workshop', 'operation-map', 'lesson', 'arcade-field', 'depth-stage', 'field-direct', 'company-table'], 'western-front-field-orders-20')
classic = bundle(common + ['review', 'battlefield', 'ui'], base_styles, 'western-front-cards-9')
triads = bundle(
    ['triad-rules', 'triad-readout', 'triad-save', 'triad-dice', 'triad-field', 'triad-ui'],
    ['front', 'roll-field', 'arcade-field', 'depth-stage', 'triad-field', 'triad-dice', 'triad-ui'],
    'western-front-triads-22',
)
# Older bookmarked practice encounters belong to the previous ruleset.
redirect = "<script>if (['#position','#combo','#barrage'].includes(location.hash)) location.replace('field-company.html' + location.hash);</script>"
(out/'triads.html').write_text(triads.replace('</head>',redirect + '</head>'))
hands = bundle(
    ['triad-rules', 'triad-save', 'triad-dice', 'hand-shop', 'hand-bag', 'hand-supply', 'hand-dice', 'hand-points', 'hand-links', 'hand-scorecard', 'hand-combat', 'hand-sequence', 'hand-hint', 'hand-hq', 'hand-record', 'hand-save', 'hand-effects', 'hand-field', 'hand-face-guide', 'hand-ui'],
    ['front', 'roll-field', 'arcade-field', 'depth-stage', 'triad-field', 'triad-dice', 'triad-ui', 'hand-field', 'hand-ui', 'hand-table', 'hand-stage', 'hand-effects', 'hand-shop', 'hand-scorecard', 'hand-hq', 'hand-face-guide', 'hand-company', 'hand-supply-ui', 'hand-clarity'],
    'western-front-supply-21',
)
breakthrough = bundle(
    ['triad-rules', 'triad-dice', 'hand-scorecard', 'wave-model', 'wave-field', 'wave-ui'],
    ['wave-field', 'wave-ui'],
    'western-front-breakthrough-2', 'wave-screen.html',
)
frontline = bundle(
    ['frontline-signatures', 'frontline-model', 'frontline-ui'], ['frontline', 'frontline-impact'],
    'western-front-frontline-2', 'frontline-screen.html',
)
legacy = redirect.replace('</script>', "else if (location.hash === '#triads') location.replace('triads.html#triads');</script>")
(out/'art').mkdir(exist_ok=True)
for terrain in ('beach','pasture','crossing','depot','ridge','battery','defense'):
    asset = 'sidefront-' + terrain + '.webp'
    copyfile(src/asset, out/'art'/asset)
for asset in ('view-map.webp', 'view-pieces.webp', 'combat-cels.webp', 'supply-pistols.webp', 'wave-valley.webp'):
    copyfile(src/asset, out/'art'/asset)
(out/'scorecard.html').write_text(hands.replace('</head>', legacy + '</head>'))

# Keep the current campaign self-contained for commit-addressed iPhone bookmarks.
field_src = src / 'field'
field = (field_src / 'field.html').read_text()
for stylesheet in ('field.css', 'field-setup.css', 'field-items.css', 'field-squad.css', 'field-rewards.css', 'field-campaign.css', 'field-battle.css'):
    tag = f'<link rel="stylesheet" href="{stylesheet}">'
    field = field.replace(tag, '<style>' + (field_src / stylesheet).read_text() + '</style>')
def field_script(match):
    return '<script>' + (field_src / match[1]).read_text() + '</script>'
field = re.sub(r'<script src="(field-[a-z]+\.js)"></script>', field_script, field)
(out/'game.html').write_text(field.replace('</head>', legacy + '</head>'))
(out/'breakthrough.html').write_text(breakthrough)
(out/'frontline.html').write_text(frontline)
for asset in ('field-company.webp', 'field-cover.webp', 'field-encounters.webp', 'frontline-dressing.webp', 'field-items.webp', 'field-landing.webp', 'campaign-regions.webp', 'miniatures.webp', 'pasture.webp', 'kit.webp', 'field-roster.webp'):
    original = src.parents[1] / 'art' / asset
    target = out / 'art' / asset
    if original.resolve() != target.resolve():
        copyfile(original, target)
loadouts = src.parents[1] / 'art' / 'field-loadouts.webp'
if loadouts.resolve() != (out/'art'/'field-loadouts.webp').resolve():
    copyfile(loadouts, out/'art'/'field-loadouts.webp')
# The previous six-position game stays playable across future combat changes.
copyfile(src/'archives'/'older.html', out/'older.html')
# Existing links to the trial enter the same game and save as the launcher.
(out/'supply.html').write_text(
    '<!doctype html><html lang="en"><meta charset="utf-8">'
    '<title>Foothold · Western Front</title>'
    '<script>location.replace("game.html" + location.search + location.hash)</script>'
    '<a href="game.html">Open Foothold</a></html>\n'
)
(out/'field-company.html').write_text(dice)
(out/'card-front.html').write_text(classic)
if '--phone-check' in sys.argv[2:]:
    for name, game in [('phone-client',classic),('roll-client',dice)]:
        (out/(name+'.html')).write_text(game.replace('foothold.western-front.v1','foothold.qa.western-front'))
    for file in ['phone-check.html','roll-check.html']:
        copyfile(src/file,out/file)
    (out/'source').mkdir(exist_ok=True)
    for name in common+['playtest']:
        copyfile(src/(name+'.mjs'),out/'source'/(name+'.mjs'))
