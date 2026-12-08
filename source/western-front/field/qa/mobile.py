"""Touch/viewport audit of a locally served Foothold build (QA only).

Set FOOTHOLD_CHROME to a local Chromium binary, optionally FOOTHOLD_URL.
Playwright is a development dependency only; no browser libraries ship in the game.
"""
import json
import os
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

CHROME = os.environ.get('FOOTHOLD_CHROME')
URL = os.environ.get('FOOTHOLD_URL')
SCREENS = [(844, 390), (667,375), (390,844)]

def controls(page):
    return page.evaluate("""() => Array.from(document.querySelectorAll('button,[role=button]')).filter(e=>e.checkVisibility?.() && e.getBoundingClientRect().width>0 && e.getBoundingClientRect().height>0).map(e=>({name:e.getAttribute('aria-label') || e.innerText,action:e.dataset.act || e.dataset.action || '', disabled:e.disabled, box:[e.getBoundingClientRect().x,e.getBoundingClientRect().y,e.getBoundingClientRect().width,e.getBoundingClientRect().height].map(Math.round)}))""")

def dimensions(page):
    return page.evaluate('''() => ({w:innerWidth,h:innerHeight,scrollW:document.scrollingElement.scrollWidth,scrollH:document.scrollingElement.scrollHeight,canvas:Array.from(document.querySelectorAll('canvas')).map(e=>[e.width,e.height,Math.round(e.getBoundingClientRect().width),Math.round(e.getBoundingClientRect().height)])})''')

def run():
    stage=Path(__file__).resolve().parents[1]
    roots=[stage.parent/'project',*stage.parents]
    release_root=next((root for root in roots if (root/'game.html').is_file() and (root/'art').is_dir()),stage)
    class Local(SimpleHTTPRequestHandler):
        def translate_path(self,path):
            rel=urlsplit(path).path.lstrip('/')
            candidate=stage / rel
            return str(candidate if candidate.is_file() else release_root / rel)
        def log_message(self,*args): pass
    server=ThreadingHTTPServer(('127.0.0.1',0), Local)
    Thread(target=server.serve_forever,daemon=True).start()
    entry=os.environ.get('FOOTHOLD_ENTRY','field.html')
    url=URL or f'http://127.0.0.1:{server.server_port}/{entry}'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        for w,h in SCREENS:
            context = browser.new_context(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True)
            page = context.new_page()
            if w == 844:
                cdp = context.new_cdp_session(page)
                cdp.send('Emulation.setSafeAreaInsetsOverride', {'insets': {'left':47,'right':47,'bottom':21,'top':0}})
            errors = []; failed = []
            page.on('pageerror',lambda error: errors.append(str(error)))
            page.on('console',lambda m: errors.append(m.text) if m.type=='error' and 'favicon' not in m.text and 'Failed to load resource' not in m.text else None)
            page.on('response',lambda response: failed.append((response.status,response.url)) if response.status >=400 else None)
            context.grant_permissions(['clipboard-read','clipboard-write'])
            page.add_init_script('Math.random = () => 0.463491;')
            page.goto(url, wait_until='networkidle')
            out = os.environ.get('FOOTHOLD_SHOTS')
            if out: Path(out).mkdir(parents=True,exist_ok=True)
            def snap(stage):
                data = {'viewport':[w,h], 'stage':stage,'dimensions':dimensions(page),'controls':controls(page),'errors':list(errors),'http':list(failed)}
                assert data['dimensions']['scrollW']==w and data['dimensions']['scrollH']==h, data['dimensions']
                print(json.dumps({'viewport':[w,h],'stage':stage,'visibleControls':len(data['controls']),'errors':len(errors),'httpFailures':len(failed)}),flush=True)
                if out: page.screenshot(path=str(Path(out)/f'{stage}-{w}.png'))
                return data
            def available(action):
                return page.locator(f'[data-act="{action}"]:visible:not(:disabled)')
            def tap(action,idx=0):
                nodes=available(action)
                if nodes.count()<=idx: return False
                control=nodes.nth(idx)
                if control.evaluate("b=>b.classList.contains('primary')"):page.wait_for_timeout(450)
                control.tap(timeout=2000)
                page.evaluate("navigator.locks ? navigator.locks.request('foothold.field-bag.run.v1',()=>true) : true")
                return True
            snap('home')
            assert tap('new')
            snap('new')
            assert tap('choose-soldier') and tap('choose-weapon') and tap('deploy')
            assert available('enter').count()==1 and not available('route').count()
            snap('route')
            assert tap('enter')
            page.locator('#game[data-phase="battle"]').wait_for()
            def run_state():
                return page.evaluate("JSON.parse(localStorage.getItem('foothold.field-bag.run.v1'))")
            arrival=run_state()
            assert arrival['battleStep']=='ready' and not arrival['hand']
            snap('arrival')
            page.wait_for_timeout(1400)
            assert run_state()==arrival, 'Animation rolled for the player'
            def double_tap_here(action):
                box=available(action).first.bounding_box()
                x,y=box['x']+box['width']/2,box['y']+box['height']/2
                page.touchscreen.tap(x,y)
                page.touchscreen.tap(x,y)
                page.evaluate("navigator.locks?.request('foothold.field-bag.run.v1',()=>true)")
            double_tap_here('roll-gear')
            gear=run_state()
            assert gear['battleStep']=='gear' and not gear['hand'] and not gear['enemy']['dice']
            assert [d['source'] for d in gear['kitRoll']]==[arrival['squad'][0]['weapon']]
            assert not available('select-reroll').count() and not available('commit').count()
            snap('gear')
            page.wait_for_timeout(450)
            double_tap_here('roll-attack')
            assert run_state()['kitRoll']==gear['kitRoll']
            assert run_state()['battleStep']=='aim' and run_state()['turn']==1
            assert not page.locator('[data-act=select-reroll][aria-pressed=true]').count()
            snap('battle')
            assert tap('menu') and tap('guide')
            assert not available('guide-tab').filter(has_text='Tactics').count()
            for category in ['characters','weapons']:
                page.locator(f'button[data-act="guide-tab"][data-id="{category}"]').tap()
                assert page.locator('article.catalog-item').count()==2
                if category=='weapons':
                    for card in page.locator('article.catalog-item').all():
                        name=card.locator('.mug-info>b').inner_text()
                        label=page.evaluate('name=>FieldCatalog.statLabel(FieldCatalog.weapons.find(w=>w.name===name).id)',name)
                        assert label.lower() in card.inner_text().lower(),(name,label,card.inner_text())
            assert tap('close')
            assert tap('select-reroll') and tap('reroll')
            snap('rerolled')
            aimed=run_state()
            page.evaluate('''() => {
                window.shotLabels = new Set();
                const paint = CanvasRenderingContext2D.prototype.fillText;
                CanvasRenderingContext2D.prototype.fillText = function(label,...args) {
                    if (this.canvas.id === 'terrain') window.shotLabels.add(String(label));
                    return paint.call(this,label,...args);
                };
            }''')
            # A real second tap lands on the same screen coordinate, including
            # any control that may have replaced the first after the shot.
            page.wait_for_timeout(450)
            double_tap_here('commit')
            page.wait_for_function("()=>!document.querySelector('#game').matches('[aria-busy=true]')")
            committed=run_state()
            assert committed['battleStep']=='result' and committed['phase']=='battle'
            assert committed['turn']==aimed['turn'] and committed['hand']==aimed['hand']
            assert not available('commit').count()
            page.wait_for_timeout(1400)
            assert run_state()==committed
            snap('exchange')
            last=committed['last']
            if committed['battleOutcome']=='continue' and last.get('lineAfter') and last['lineBefore']['index']!=last['lineAfter']['index']:
                labels=page.evaluate('Array.from(window.shotLabels)')
                assert 'Roadblock crew' in labels and 'Position clear' not in labels,labels

            # Resume a real previous-release save mid-roll. Its Sten and old three-lane
            # battlefield are absent from a new player's opening.
            previous=json.loads((Path(__file__).with_name('previous-opening.json')).read_text())
            write_stored="""([run,meta])=>{
                localStorage.setItem('foothold.field-bag.run.v1',JSON.stringify(run));
                localStorage.setItem('foothold.field-bag.meta.v1',JSON.stringify(meta));
            }"""
            page.evaluate(write_stored,[previous,previous['meta']])
            page.reload(wait_until='networkidle')
            assert tap('continue')
            assert page.locator('#game').get_attribute('data-phase')=='battle'
            assert available('select-reroll').count()==5
            assert tap('select-reroll') and tap('reroll')
            migrated=page.evaluate("JSON.parse(localStorage.getItem('foothold.field-bag.run.v1'))")
            assert migrated['meta']['legacyOpening'] and migrated['squad']==previous['squad']
            assert migrated['bag']==previous['bag'] and migrated['routes']==previous['routes']
            assert migrated['kitRoll']==previous['kitRoll'] and migrated['enemy']==previous['enemy']
            assert migrated['rerolls']==previous['rerolls']+1
            assert tap('menu') and tap('save-panel') and tap('copy')
            backup=page.evaluate('navigator.clipboard.readText()')
            assert json.loads(backup)['run']==migrated
            page.locator('#pasteSave').fill('incomplete'); assert tap('import')
            assert 'could not' in page.locator('#saveInfo').inner_text()
            page.evaluate("localStorage.setItem('foothold.field-bag.meta.v1', JSON.stringify({best:9}))")
            page.locator('#pasteSave').fill(backup); assert tap('import') and tap('restore')
            assert page.evaluate("JSON.parse(localStorage.getItem('foothold.field-bag.meta.v1')).best")==9
            page.reload(wait_until='networkidle'); assert tap('continue')
            assert page.locator('#game').get_attribute('data-phase')=='battle'
            if w==844:
                second=context.new_page();second.goto(url,wait_until='networkidle');second.locator('[data-act="continue"]').tap()
                assert tap('select-reroll') and tap('reroll')
                expected=page.locator('[data-act=commit]').inner_text()
                second.wait_for_function("v=>document.querySelector('[data-act=commit]').innerText===v",arg=expected)
                second.close()
            assert tap('loadout')
            if not tap('equip'):assert tap('close')
            for _ in range(24):
                at=run_state()
                if at['phase']!='battle':break
                if at['battleStep']=='aim':assert tap('commit')
                elif at.get('battleOutcome')=='secured':assert tap('claim-position')
                elif at['battleStep']=='gear':assert tap('roll-attack')
                else:assert tap('roll-gear')
                page.wait_for_function("()=>!document.querySelector('#game').matches('[aria-busy=true]')")
            snap('resolved')
            assert available('reward').count()==2 and tap('reward') and tap('take-reward')
            assert tap('leave')
            snap('next-route')
            assert not errors, errors
            assert not failed, failed
            context.close()
        browser.close()

if __name__=='__main__': run()
