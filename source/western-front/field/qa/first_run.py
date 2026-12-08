"""Check real deployment choices and the first exchange at phone sizes.

From the release checkout, run `python source/western-front/field/qa/first_run.py`.
FOOTHOLD_CHROME can point to a system Chromium. FOOTHOLD_ENTRY defaults to field.html
(source). Set it to game.html to run the same checks on the bundled release.
"""
import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

RUN_KEY = 'foothold.field-bag.run.v1'
META_KEY = 'foothold.field-bag.meta.v1'


def buttons(page, action):
    return page.locator(f'button[data-act="{action}"]:visible:not(:disabled)')


def press(page, action, value=None):
    selector = f'button[data-act="{action}"]' + (f'[data-id="{value}"]' if value else '')
    page.locator(selector + ':visible:not(:disabled)').first.tap(timeout=4000)
    page.evaluate('(key) => navigator.locks?.request(key, () => true)', RUN_KEY)


def raw_run(page):
    return page.evaluate('key => localStorage.getItem(key)', RUN_KEY)


def ids(page, action):
    return buttons(page,action).evaluate_all('(buttons)=>buttons.map(b=>b.dataset.id)')


def in_view(page, action):
    control=page.locator(f'button[data-act="{action}"]:visible').first
    return control.evaluate("""button=>{
        const r=button.getBoundingClientRect();
        const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        return r.x>=0 && r.y>=0 && r.right<=innerWidth && r.bottom<=innerHeight && button.contains(top);
    }""")


def screenshot(page, stage):
    directory=os.environ.get('FOOTHOLD_SHOTS')
    if directory:
        Path(directory).mkdir(parents=True,exist_ok=True)
        scale=f"{page.viewport_size['width']}x{page.viewport_size['height']}"
        page.screenshot(path=str(Path(directory)/f'{stage}-{scale}.png'))


def play(context, width, height, url):
    page=context.new_page()
    if width==844:
        cdp=context.new_cdp_session(page)
        cdp.send('Emulation.setSafeAreaInsetsOverride', {'insets':{'left':47,'right':47,'top':0,'bottom':21}})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('response',lambda r: errors.append(f'HTTP {r.status}: {r.url}') if r.status>=400 else None)
    page.add_init_script('Math.random = () => 0.463491;')
    page.goto(url,wait_until='networkidle')
    press(page,'new')
    opening=ids(page,'choose-soldier')
    assert len(opening)>=2, ('No genuine soldier decision on fresh start',opening)
    assert raw_run(page) is None
    original,chosen=opening[0],opening[1]
    press(page,'choose-soldier',original)
    weapons=ids(page,'choose-weapon')
    assert len(weapons)>=2,('No genuine weapon decision',weapons)
    press(page,'choose-weapon',weapons[0])
    assert in_view(page,'deploy'), 'Deployment button starts outside the phone viewport'
    assert raw_run(page) is None
    press(page,'setup-back');press(page,'setup-back');press(page,'choose-soldier',chosen)
    revised_weapons=ids(page,'choose-weapon');chosen_weapon=next(w for w in revised_weapons if w!='w-garand')
    press(page,'choose-weapon',chosen_weapon)
    names=page.evaluate('ids=>ids.map(id=>FieldCatalog.byId[id].name)',[chosen,chosen_weapon])
    review=page.locator('dialog[open]').inner_text()
    assert all(name in review for name in names), ('Confirmed selections not named in review',names,review)
    press(page,'close');assert raw_run(page) is None
    assert page.locator('#game').get_attribute('data-phase')=='title'
    press(page,'new');press(page,'choose-soldier',chosen);press(page,'choose-weapon',chosen_weapon);press(page,'deploy')
    run=json.loads(raw_run(page))
    assert run['phase']=='route' and len(run['squad'])==1 and len(run['bag'])==8
    assert (run['squad'][0]['id'],run['squad'][0]['weapon'])==(chosen,chosen_weapon)
    weapon_dice=[d for d in run['bag'] if d['type']=='weapon']
    assert len(weapon_dice)==1 and weapon_dice[0]['source']==chosen_weapon
    signature=page.evaluate('id=>FieldCatalog.byId[id].pip',chosen_weapon)
    assert weapon_dice[0]['levels'][signature-1]==1 and sum(weapon_dice[0]['levels'])==1
    initial=raw_run(page)
    for stage in ('soldier','weapon','review'):
        press(page,'menu');press(page,'new');
        if stage!='soldier':press(page,'choose-soldier',original)
        if stage=='review':press(page,'choose-weapon',weapons[0])
        press(page,'close')
        assert raw_run(page)==initial, f'Cancel from {stage} changed saved run'
    page.reload(wait_until='networkidle');press(page,'continue');assert raw_run(page)==initial
    assert all(name in page.locator('#mapNote').inner_text() for name in names)
    assert 'roll' in buttons(page,'enter').first.inner_text().lower()
    press(page,'enter')
    pre=json.loads(raw_run(page));assert pre['phase']=='battle' and len(pre['hand'])==5
    assert not any(d['source']=='w-garand' for d in pre['hand'])
    if chosen_weapon!='w-garand':assert 'garand' not in page.locator('main').inner_text().lower()
    page.wait_for_timeout(1500)
    screenshot(page,'opening')
    if width==844:
        press(page,'squad')
        assert page.locator('.doll-figure:visible').count()==1 and page.locator('.gear-slot:visible').count()==3
        page.locator('dialog[open] button[data-act=slot][data-id=supply]').tap()
        number_roll=pre['hand']
        press(page,'equip',next(d['id'] for d in pre['kitRoll'] if d['type']=='supply'))
        pre=json.loads(raw_run(page))
        assert pre['squad'][0]['gear'] and pre['hand']==number_roll
        page.wait_for_timeout(1400)
        screenshot(page,'equipped')
    forecast=page.evaluate('key=>FieldEngine.preview(JSON.parse(localStorage.getItem(key)))',RUN_KEY)
    tray=page.locator('#orders').inner_text()
    assert str(forecast['attack']) in buttons(page,'commit').first.inner_text(), ('Attack missing from action',forecast,tray)
    target=pre['squad'][pre['enemy']['target']]
    heal=forecast['heal'] if pre['enemy']['target']==pre['actor'] else 0
    hp_after=max(0,min(target['maxHp'],target['hp']+heal)-forecast['hurt'])
    expected=[f"{pre['enemy']['hp']} → {max(0,pre['enemy']['hp']-forecast['attack'])}",f"{target['hp']} → {hp_after}"]
    assert all(value in tray for value in expected), ('Visible projected health disagrees',expected,tray)
    assert in_view(page,'reroll') and in_view(page,'commit'), 'Both combat decisions must be on screen'
    selected=pre['hand'][0]
    reroll=page.locator('button[data-act="reroll"]:visible').first
    assert reroll.is_disabled(), 'The first tap must choose which die to reroll'
    press(page,'select-reroll',selected['id'])
    assert reroll.is_enabled()
    press(page,'select-reroll',selected['id'])
    assert reroll.is_disabled(), 'Deselecting should cancel the pending reroll'
    press(page,'select-reroll',selected['id'])
    screenshot(page,'selected')
    press(page,'reroll')
    rolled=json.loads(raw_run(page))
    for prior,live in zip(pre['hand'],rolled['hand']):
        assert live['id']==prior['id']
        if live['id']!=selected['id']:
            assert live['kept'] and live['value']==prior['value'], 'Unselected die changed'
    assert rolled['kitRoll']==pre['kitRoll'] and rolled['enemy']['dice']==pre['enemy']['dice']
    assert all(d['type']=='field' for d in rolled['hand'])
    assert rolled['orders']==pre['orders']-1 and rolled['rerolls']==pre['rerolls']+1
    assert reroll.is_disabled()
    shown=page.evaluate('key=>FieldEngine.preview(JSON.parse(localStorage.getItem(key)))',RUN_KEY)
    assert in_view(page,'commit')
    press(page,'commit');after=json.loads(raw_run(page))
    for k in ('attack','hurt','incoming','targetName'):
        assert after['last'][k]==shown[k], ('Forecast and result differ',k)
    # Start a different kit from a live run; only the final button may replace it.
    page.wait_for_timeout(1100)
    for _ in range(12):
        if json.loads(raw_run(page))['phase']!='battle':break
        press(page,'commit')
        page.wait_for_timeout(1100)
    arrived=json.loads(raw_run(page))
    assert arrived['phase']=='camp' and arrived['depth']==1, 'Opening battle should lead to secured ground'
    screenshot(page,'camp')
    assert in_view(page,'leave')
    bench=buttons(page,'inspect-face')
    assert bench.count()==6
    die_id=bench.first.get_attribute('data-id')
    face=int(bench.first.get_attribute('data-value'))
    before_face=next(d for d in arrived['bag'] if d['id']==die_id)['levels'][face-1]
    bench.first.tap()
    press(page,'upgrade')
    upgraded=json.loads(raw_run(page))
    assert upgraded['coins']<arrived['coins']
    assert next(d for d in upgraded['bag'] if d['id']==die_id)['levels'][face-1]==before_face+1
    press(page,'close')
    press(page,'leave')
    assert json.loads(raw_run(page))['phase']=='route'
    live=raw_run(page)
    press(page,'menu');press(page,'new');press(page,'choose-soldier',original);press(page,'choose-weapon',weapons[0])
    assert raw_run(page)==live
    press(page,'deploy');replacement=json.loads(raw_run(page))
    assert replacement['phase']=='route' and replacement['depth']==0
    assert replacement['squad'][0]['id']==original and replacement['squad'][0]['weapon']==weapons[0]
    assert [d['source'] for d in replacement['bag'] if d['type']=='weapon']==[weapons[0]]
    assert replacement['meta']['best']>=after['meta']['best']
    if width==844:
        # Model an existing player's earned milestones, then exercise every page in the live UI.
        page.evaluate('''([runKey,metaKey])=>{const r=JSON.parse(localStorage.getItem(runKey));r.meta.best=12;localStorage.setItem(runKey,JSON.stringify(r));localStorage.setItem(metaKey,JSON.stringify(r.meta));}''',[RUN_KEY,META_KEY])
        page.reload(wait_until='networkidle');press(page,'new')
        for action,catalog_group in [('choose-soldier','characters'),('choose-weapon','weapons')]:
            catalog_ids=page.evaluate('group=>FieldCatalog[group].filter(e=>e.unlock<=12).map(e=>e.id)',catalog_group)
            seen=[];n=0
            while True:
                seen.extend(ids(page,action));n+=1
                more=page.locator(f'button[data-act="setup-page"][data-value="{n}"]:visible:not(:disabled)')
                if not more.count():break
                more.tap()
            assert len(seen)==len(set(seen)) and set(seen)==set(catalog_ids), ('Unavailable items in setup',action,n,seen)
            press(page,action,seen[-1])
        press(page,'deploy')
    assert not errors,errors
    print(json.dumps({'phone':[width,height],'selected':names,'signature':signature,'openingSoldiers':len(opening),'openingWeapons':len(weapons),'deployedDice':len(run['bag']),'cancelFrom':3,'restoredPhase':pre['phase'],'rerolledPip':selected['value'],'afterCommit':after['phase'],'errors':errors}),flush=True)


def run():
    source=Path(__file__).resolve().parents[1]
    release=next(p for p in source.parents if (p/'game.html').is_file() and (p/'art').is_dir())
    class Build(SimpleHTTPRequestHandler):
        def translate_path(self,path):
            local=urlsplit(path).path.lstrip('/')
            candidate=source/local
            return str(candidate if candidate.is_file() else release/local)
        def log_message(self,*args): pass
    server=ThreadingHTTPServer(('127.0.0.1',0),Build)
    Thread(target=server.serve_forever,daemon=True).start()
    entry=os.environ.get('FOOTHOLD_ENTRY','field.html')
    url=f'http://127.0.0.1:{server.server_port}/{entry}'
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('FOOTHOLD_CHROME'),args=['--no-sandbox'])
            for width,height in [(844,390),(667,375),(390,844)]:
                context=browser.new_context(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,device_scale_factor=2)
                play(context,width,height,url);context.close()
            browser.close()
    finally: server.shutdown()


if __name__=='__main__': run()
