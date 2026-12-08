"""Play a fresh campaign through the first fort at phone sizes.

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
from late_layout import assert_late_layout

RUN_KEY = 'foothold.field-bag.run.v1'
META_KEY = 'foothold.field-bag.meta.v1'


def wait_for_scene(page):
    page.wait_for_function("""() => {
        const game=document.querySelector('#game');
        return game && !game.matches('[aria-busy="true"]') &&
          !document.querySelector('button[data-act="commit"]')?.textContent.includes('Resolving');
    }""")


def buttons(page, action):
    return page.locator(f'button[data-act="{action}"]:visible:not(:disabled)')


def press(page, action, value=None):
    wait_for_scene(page)
    selector = f'button[data-act="{action}"]' + (f'[data-id="{value}"]' if value else '')
    scope=page.locator('dialog[open]') if page.locator('dialog[open]').count() else page
    control=scope.locator(selector + ':visible:not(:disabled)').first
    if control.evaluate("b=>b.classList.contains('primary')"):
        # Allow time to read a newly offered action before intentionally confirming.
        page.wait_for_timeout(450)
    control.tap(timeout=5000)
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
    assert_late_layout(page,stage)
    directory=os.environ.get('FOOTHOLD_SHOTS')
    if directory:
        Path(directory).mkdir(parents=True,exist_ok=True)
        scale=f"{page.viewport_size['width']}x{page.viewport_size['height']}"
        page.screenshot(path=str(Path(directory)/f'{stage}-{scale}.png'))


def battle_action(run):
    if run['battleStep']=='ready':
        return 'roll-gear'
    if run['battleStep']=='gear':
        return 'roll-attack'
    if run['battleStep']=='result':
        return {'continue':'roll-gear','secured':'claim-position','defeat':'end-battle'}[run['battleOutcome']]
    return 'commit'


def confirm_event(page,id):
    assert not buttons(page,'confirm-event').count()
    press(page,'event',id)
    assert json.loads(raw_run(page))['phase'] in ('camp','route')


def collect_reward(page,choices):
    assert len(choices)==2
    assert not buttons(page,'take-reward').count()
    before=json.loads(raw_run(page))
    press(page,'reward',choices[0])
    claimed=json.loads(raw_run(page))
    assert claimed['phase']==('camp' if before['step'] in (3,6) else 'route')
    assert not buttons(page,'reward').count()
    return claimed


def resume(page):
    before=raw_run(page)
    page.reload(wait_until='networkidle')
    press(page,'continue')
    assert raw_run(page)==before


def try_defensive_reroll(page, s):
    if s['battleStep']!='aim':
        return False
    forecast=page.evaluate('run=>FieldEngine.preview(run)',s)
    patrol=forecast.get('patrolReply')
    if patrol:
        assert patrol['detail'] in page.locator('#mapNote').inner_text()
        marked=page.locator('.fight-tile.watched button,.fight-tile.answering button')
        assert set(marked.evaluate_all('rows=>rows.map(row=>row.dataset.id)'))==set(patrol['dice'])
    if not s['orders']:
        return False
    weapon=next(d['value'] for d in s['kitRoll'] if d['type']=='weapon')
    bell=max(s['enemy']['dice']) if s['route']['fort'] else None
    target=s['squad'][forecast['targetIndex']]
    danger=forecast['hurt']>=target['hp']+(forecast['heal'] if forecast['targetIndex']==s['actor'] else 0)
    bell_ringing=bell and all(d['value']!=bell for d in s['hand'])
    if not (danger or forecast['hurt']>=3 or bell_ringing):
        return False
    # Keep low blocking faces, weapon matches, and the die silencing the bell.
    # Changing one weak attack die leaves the exposed enemy dice unchanged.
    weak=[d for d in s['hand'] if d['value']>2 and d['value'] not in (bell,weapon)]
    if not weak:
        return False
    press(page,'select-reroll',min(weak,key=lambda die:die['value'])['id'])
    press(page,'reroll')
    return True


def progress_to_fort(page):
    """Reach a shop and boss from the deployed run, using touch controls only."""
    seen_shops=[]
    found_boss=False
    recruited=False
    for _ in range(90):
        s=json.loads(raw_run(page));phase=s['phase']
        if s['sector']>=2 and phase=='route':break
        if phase=='route':
            # Prefer accessible quiet stops and smaller enemy groups.
            route=min(s['routes'],key=lambda r:(r['objective'] is None or r['objective']['kind']!='event',r['risk']))
            if s['depth']==2:
                assert s['squad'][0]['tactic']=='t-field-notes'
                assert len([d for d in s['bag'] if d['type']=='tactic'])==1
            if buttons(page,'route').count():
                press(page,'route',route['id'])
            if route['fort']:
                found_boss=True;screenshot(page,'fort-approach')
            press(page,'enter')
        elif phase=='event':
            free=[c for c in s['objective']['choices'] if not c.get('cost') and c['id'] in ids(page,'event')]
            supplies=max(free,key=lambda c:c.get('reward',0))
            confirm_event(page,supplies['id'])
        elif phase=='battle':
            if s['route']['fort'] and s['battleStep']=='aim' and s['turn']==1:
                screenshot(page,'fort')
            if try_defensive_reroll(page,s):
                continue
            press(page,battle_action(s))
        elif phase=='camp':
            choices=ids(page,'reward')
            claimed=collect_reward(page,choices)
            if claimed['phase']=='route':
                continue
            should_shop=s['step'] in (3,6)
            assert bool(buttons(page,'camp-shop').count())==should_shop
            if should_shop:
                seen_shops.append(s['depth'])
                press(page,'camp-shop');screenshot(page,'shop')
                recruit=next((o for o in s['offers'] if o['kind']=='recruit' and o['cost']<=s['coins']),None)
                if recruit and not recruited:
                    press(page,'buy',recruit['id'])
                    assert len(json.loads(raw_run(page))['squad'])==2
                    recruited=True
                press(page,'close')
                if s['step']==3:
                    if recruited:
                        first=json.loads(raw_run(page))
                        press(page,'squad')
                        page.locator('dialog[open] [data-act=member][data-value="1"]').tap()
                        screenshot(page,'recruit')
                        press(page,'skill')
                        levels=first['squad'][1]['skill']['levels']
                        face=next(i for i,v in enumerate(levels,1) if not v)
                        page.locator(f'[data-act=skill-face][data-value="{face}"]').tap()
                        press(page,'train-skill')
                        trained=json.loads(raw_run(page))
                        assert trained['squad'][1]['skill']['levels'][face-1]==1
                        assert trained['squad'][0]['skill']==first['squad'][0]['skill']
                        press(page,'squad-back')
                        shown=page.locator('dialog[open] [data-gear-slot]').evaluate_all('(rows)=>rows.map(e=>e.dataset.gearSlot)')
                        assert set(shown)=={'weapon','supply','tactic'}
                        assignable=page.evaluate('run=>run.bag.filter(d=>FieldEngine.canOutfit(run,1,d.id)).map(d=>d.type)',trained)
                        assert set(ids(page,'slot'))==set(assignable)
                        press(page,'close')
                    press(page,'camp-shop')
                    if buttons(page,'rest').count():press(page,'rest')
                    press(page,'close')
                    before=raw_run(page);page.reload(wait_until='networkidle');press(page,'continue')
                    assert before==raw_run(page)
            press(page,'leave')
        else:
            raise AssertionError(f"Campaign ended before fort at depth {s['depth']}")
    else:raise AssertionError("Campaign never reached the next sector")
    assert found_boss and recruited and seen_shops==[3,6], (found_boss,recruited,seen_shops)
    assert s['depth']==6 and s['sector']==2, (s['depth'],s['sector'])
    screenshot(page,'next-sector')
    print(json.dumps({'phone':list(page.viewport_size.values()),'fortCleared':True,'shops':seen_shops,'squadHP':[u['hp'] for u in s['squad']],'nextSector':s['sector']}),flush=True)


def verify_returning_landing(page):
    for depth,slot,source in [(1,'gear','g-dressing'),(2,'tactic','t-field-notes')]:
        before=json.loads(raw_run(page))
        if depth==2:
            quiet=next(r for r in before['routes'] if r['objective'] and r['objective']['kind']=='event')
            press(page,'route',quiet['id'])
        press(page,'enter-gear' if depth==1 else 'enter')
        at=json.loads(raw_run(page))
        if at['phase']=='event':
            free=next(c for c in at['objective']['choices'] if not c.get('cost') and c['id'] in ids(page,'event'))
            confirm_event(page,free['id'])
        else:
            for _ in range(30):
                here=json.loads(raw_run(page))
                if here['phase']!='battle':break
                if here['battleStep']=='aim':assert here['skillRolls']==[0]
                press(page,battle_action(here))
        earned=ids(page,'reward')
        assert not earned
        if depth==1:
            press(page,'salvage-weapon')
        run=json.loads(raw_run(page))
        assert run['phase']=='route' and run['depth']==depth
        assert run['squad'][0][slot]==source and len(run['bag'])==6+depth


def check_alternate_gear(page):
    # Fund the inventory in a test shop; every die is bought and rolled by the game.
    # Seed 1 will draw the purchased Carbine and Radio instead of the default outfit.
    page.evaluate("""(key)=>{
        const e=FieldEngine,c=FieldCatalog;
        const run=e.newRun(1,{best:36,legacyBest:0},'char-lane','w-garand',{basicLanding:false});
        const shop=structuredClone(run);
        shop.phase='camp';shop.step=3;shop.coins=50;
        for(const id of ['w-carbine','g-radio']){
            shop.offers.push({id,kind:'die',source:id,cost:4,name:c.byId[id].name});
            if(!e.act(shop,{type:'buy',id}))throw Error('Could not buy '+id);
        }
        run.bag=shop.bag;run.coins=shop.coins;run.serial=shop.serial;
        const fight=run.routes.find(r=>r.objective?.kind!=='event');
        if(!e.act(run,{type:'enter',id:fight.id}) || !e.validate(run))throw Error('Invalid test encounter');
        localStorage.setItem(key,JSON.stringify(run));
    }""",RUN_KEY)
    page.reload(wait_until='networkidle');press(page,'continue');press(page,'roll-gear')
    drawn=json.loads(raw_run(page))
    assert drawn['squad'][0]['weapon']=='w-garand' and drawn['squad'][0]['gear']=='g-dressing'
    assert [d['source'] for d in drawn['kitRoll']]==['w-carbine','g-radio','t-field-notes']
    assert not drawn['hand'] and not drawn['enemy']['dice']
    assert in_view(page,'roll-attack') and not buttons(page,'commit').count()
    names=page.evaluate('ds=>ds.map(d=>FieldCatalog.byId[d.source].name)',drawn['kitRoll'])
    for die,name in zip(drawn['kitRoll'],names):
        card=page.locator(f'.gear-reveal-card[data-gear-source="{die["source"]}"]')
        label=page.evaluate('id=>FieldCatalog.statLabel(id)',die['source'])
        assert name in card.inner_text() and label.lower() in card.inner_text().lower(),(name,label,card.inner_text())
        assert str(die['value'])==card.locator('.rolled-face b').inner_text()
    screenshot(page,'drawn-equipment')
    resume(page)
    press(page,'issue','weapon')
    rerolled=json.loads(raw_run(page))
    assert rerolled['orders']==drawn['orders']-1 and not rerolled['hand']
    assert rerolled['kitRoll'][1:]==drawn['kitRoll'][1:]
    change=page.locator('.gear-change').inner_text()
    assert str(drawn['kitRoll'][0]['value']) in change and str(rerolled['kitRoll'][0]['value']) in change
    screenshot(page,'gear-reroll')
    press(page,'roll-attack')
    aimed=json.loads(raw_run(page));assert aimed['kitRoll']==rerolled['kitRoll']
    names=page.evaluate('ds=>ds.map(d=>FieldCatalog.byId[d.source].name)',aimed['kitRoll'])
    assert aimed['squad'][0]==drawn['squad'][0]
    for die,name in zip(aimed['kitRoll'],names):
        active=page.locator(f'main [data-gear-source="{die["source"]}"]')
        assert active.is_visible() and name in active.inner_text(),(die['source'],page.locator('#tray').inner_text())
    press(page,'select-reroll',aimed['hand'][0]['id']);press(page,'reroll')
    assert json.loads(raw_run(page))['kitRoll']==aimed['kitRoll']
    shot=buttons(page,'commit').inner_text()
    press(page,'commit')
    last=json.loads(raw_run(page))['last']
    assert last['turn']==aimed['turn']
    damage=str(last['enemyBefore']-last['enemyAfter'])+' damage'
    assert damage in shot and damage in page.locator('.your-shot').inner_text()
    assert names[0] in page.locator('.your-shot').inner_text()


def play(context, width, height, url):
    page=context.new_page()
    if width==844:
        cdp=context.new_cdp_session(page)
        cdp.send('Emulation.setSafeAreaInsetsOverride', {'insets':{'left':47,'right':47,'top':0,'bottom':21}})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('response',lambda r: errors.append(f'HTTP {r.status}: {r.url}') if r.status>=400 else None)
    # This campaign reaches a shop with enough supply to recruit and train.
    page.add_init_script('Math.random = () => (1990678687 + 0.25) / 0xffffffff;')
    page.goto(url,wait_until='networkidle')
    press(page,'new')
    opening=ids(page,'choose-soldier')
    assert len(opening)==2, ('No genuine soldier decision on fresh start',opening)
    assert raw_run(page) is None
    original,chosen=opening[0],opening[1]
    weapons=ids(page,'choose-weapon')
    assert len(weapons)==2 and not buttons(page,'deploy').count()
    for weapon in weapons:
        label=page.evaluate('id=>FieldCatalog.statLabel(id)',weapon)
        card=page.locator(f'[data-act="choose-weapon"][data-id="{weapon}"]')
        assert label.lower() in card.inner_text().lower(),(label,card.inner_text())
    assert not page.locator('#bringEarnedGear').count()
    chosen_weapon=next(w for w in weapons if w!='w-garand')
    # Test reversing the nominal order. Both groups stay on screen until Deploy.
    press(page,'choose-weapon',weapons[0]);assert not buttons(page,'deploy').count()
    press(page,'choose-soldier',original);press(page,'choose-weapon',chosen_weapon)
    press(page,'choose-soldier',chosen)
    for action,selected in [('choose-soldier',chosen),('choose-weapon',chosen_weapon)]:
        assert len(ids(page,action))==2
        assert page.locator(f'button[data-act="{action}"][aria-pressed="true"]').get_attribute('data-id')==selected
    assert raw_run(page) is None and in_view(page,'deploy')
    names=page.evaluate('ids=>ids.map(id=>FieldCatalog.byId[id].kind==="character"?FieldCatalog.byId[id].role:FieldCatalog.byId[id].name)',[chosen,chosen_weapon])
    review=page.locator('dialog[open]').inner_text()
    assert all(name in review for name in names), ('Confirmed selections not named in review',names,review)
    press(page,'close');assert raw_run(page) is None
    assert page.locator('#game').get_attribute('data-phase')=='title'
    press(page,'new');press(page,'choose-soldier',chosen);press(page,'choose-weapon',chosen_weapon);press(page,'deploy')
    run=json.loads(raw_run(page))
    assert run['phase']=='route' and len(run['squad'])==1 and len(run['bag'])==6
    assert (run['squad'][0]['id'],run['squad'][0]['weapon'])==(chosen,chosen_weapon)
    weapon_dice=[d for d in run['bag'] if d['type']=='weapon']
    assert len(weapon_dice)==1 and weapon_dice[0]['source']==chosen_weapon
    signature=page.evaluate('id=>FieldCatalog.byId[id].pip',chosen_weapon)
    assert weapon_dice[0]['levels'][signature-1]==1 and sum(weapon_dice[0]['levels'])==1
    assert len(run['routes'])==1 and run['routes'][0]['name']=='Beach Road'
    assert set(d['type'] for d in run['bag'])=={'weapon','field'}
    assert not buttons(page,'bag').count() and not buttons(page,'squad').count()
    initial=raw_run(page)
    for stage in ('soldier','weapon','review'):
        press(page,'menu');press(page,'new');
        if stage!='soldier':press(page,'choose-soldier',original)
        if stage=='review':press(page,'choose-weapon',weapons[0])
        press(page,'close')
        assert raw_run(page)==initial, f'Cancel from {stage} changed saved run'
    page.reload(wait_until='networkidle');press(page,'continue');assert raw_run(page)==initial
    assert in_view(page,'enter-gear')
    screenshot(page,'landing')
    press(page,'enter-gear')
    assert not page.locator('.terrain-handoff').count(), 'Reduced motion should move directly to the encounter'
    gear=json.loads(raw_run(page))
    assert gear['battleStep']=='aim' and len(gear['hand'])==5 and gear['enemy']['dice']
    assert [d['id'] for d in gear['kitRoll']]==[weapon_dice[0]['id']]
    assert names[1] in page.locator('main').inner_text()
    assert in_view(page,'commit') and not buttons(page,'roll-attack').count()
    resume(page)
    pre=json.loads(raw_run(page));assert pre['battleStep']=='aim' and len(pre['hand'])==5
    assert pre['kitRoll']==gear['kitRoll'] and all(d['type']=='field' for d in pre['hand'])
    if chosen_weapon!='w-garand':assert 'garand' not in page.locator('main').inner_text().lower()
    page.wait_for_timeout(1500)
    screenshot(page,'opening')
    assert not buttons(page,'loadout').count() and not buttons(page,'squad').count()
    assert not any(d['type'] in ('supply','tactic') for d in pre['kitRoll'])
    assert pre['skillRolls']==[0]
    forecast=page.evaluate('key=>FieldEngine.preview(JSON.parse(localStorage.getItem(key)))',RUN_KEY)
    tray=page.locator('main').inner_text()
    assert str(min(forecast['attack'],pre['enemy']['hp'])) in buttons(page,'commit').first.inner_text(), ('Attack missing from action',forecast,tray)
    target=pre['squad'][pre['enemy']['target']]
    heal=forecast['heal'] if pre['enemy']['target']==pre['actor'] else 0
    hp_after=max(0,min(target['maxHp'],target['hp']+heal)-forecast['hurt'])
    expected=[f"{pre['enemy']['hp']} → {max(0,pre['enemy']['hp']-forecast['attack'])}",f"{target['hp']} → {hp_after}"]
    assert all(value in tray for value in expected), ('Visible projected health disagrees',expected,tray)
    assert in_view(page,'commit') and not buttons(page,'reroll').count()
    selected=pre['hand'][0]
    press(page,'select-reroll',selected['id'])
    assert in_view(page,'reroll') and not buttons(page,'commit').count()
    assert json.loads(raw_run(page))==pre, 'Selecting dice consumed a roll or acted for the player'
    press(page,'clear-rerolls')
    assert in_view(page,'commit') and not buttons(page,'reroll').count()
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
    assert not buttons(page,'reroll').count()
    shown=page.evaluate('key=>FieldEngine.preview(JSON.parse(localStorage.getItem(key)))',RUN_KEY)
    tile=page.locator(f'.fight-tile:has([data-id="{selected["id"]}"]) small')
    new_die=next(d for d in rolled['hand'] if d['id']==selected['id'])
    assert tile.inner_text()==f"{selected['value']} → {new_die['value']}"
    before_damage=min(pre['enemy']['hp'],forecast['attack'])
    after_damage=min(rolled['enemy']['hp'],shown['attack'])
    if before_damage!=after_damage:
        assert f'Damage {before_damage} → {after_damage}' in page.locator('.fight-tray-foot').inner_text()
    assert in_view(page,'commit')
    press(page,'commit');after=json.loads(raw_run(page))
    assert page.locator('#game').get_attribute('data-phase')==after['phase']
    assert page.locator('#game').get_attribute('aria-busy')!='true'
    for k in ('attack','hurt','incoming','targetName'):
        assert after['last'][k]==shown[k], ('Forecast and result differ',k)
    assert after['battleStep']=='result' and after['hand']==rolled['hand'] and after['turn']==rolled['turn']
    # The exchange receipt persists across idle time and reload. No additional roll,
    # capture credit, or battle loss may happen until the corresponding player action.
    screenshot(page,'exchange')
    receipt=page.locator('.fight-vitals').inner_text()
    for key in ('enemy','target'):
        assert f"{after['last'][key+'Before']} → {after['last'][key+'After']}" in receipt,receipt
    recorded=raw_run(page);page.wait_for_timeout(1300)
    assert raw_run(page)==recorded
    assert not buttons(page,'commit').count()
    resume(page)
    assert in_view(page,battle_action(after))
    for _ in range(24):
        here=json.loads(raw_run(page))
        if here['phase']!='battle':break
        if here['battleOutcome']=='secured':
            page.wait_for_timeout(450)
            box=buttons(page,'claim-position').first.bounding_box()
            x,y=box['x']+box['width']/2,box['y']+box['height']/2
            page.touchscreen.tap(x,y)
            page.touchscreen.tap(x,y)
            page.evaluate('(key)=>navigator.locks?.request(key,()=>true)',RUN_KEY)
        elif not try_defensive_reroll(page,here):
            press(page,battle_action(here))
    arrived=json.loads(raw_run(page))
    assert arrived['phase']=='camp' and arrived['depth']==1, 'Opening battle should lead to secured ground'
    screenshot(page,'camp')
    choices=ids(page,'reward')
    assert not choices and not buttons(page,'camp-shop').count()
    before=raw_run(page)
    page.reload(wait_until='networkidle');press(page,'continue')
    assert raw_run(page)==before and ids(page,'reward')==choices
    press(page,'salvage-weapon')
    issued=json.loads(raw_run(page))
    assert issued['squad'][0]['gear']=='g-dressing' and issued['squad'][0]['tactic'] is None
    assert len(issued['bag'])==7 and issued['squad'][0]['worn']['supply']==issued['bag'][-1]['id']
    assert issued['phase']=='route' and not buttons(page,'leave').count()
    resume(page)
    second=json.loads(raw_run(page))
    assert len(second['routes'])==2 and not buttons(page,'enter').count()
    old=raw_run(page)
    for route in second['routes']:
        press(page,'route',route['id'])
        assert raw_run(page)==old and buttons(page,'enter').count()==1
    progress_to_fort(page)
    live=raw_run(page)
    press(page,'menu');press(page,'new');press(page,'choose-soldier',original);press(page,'choose-weapon',weapons[0])
    assert raw_run(page)==live
    assert page.locator('details.starting-equipment').count()==1
    assert not page.locator('#bringEarnedGear').is_checked()
    press(page,'deploy');replacement=json.loads(raw_run(page))
    assert replacement['phase']=='route' and replacement['depth']==0
    assert replacement['squad'][0]['id']==original and replacement['squad'][0]['weapon']==weapons[0]
    assert [d['source'] for d in replacement['bag'] if d['type']=='weapon']==[weapons[0]]
    assert replacement['meta']['best']>=after['meta']['best']
    assert len(replacement['bag'])==6 and replacement['squad'][0]['gear'] is None
    if width==844:
        verify_returning_landing(page)
        # Model an existing player's earned milestones, then exercise every page in the live UI.
        page.evaluate('''([runKey,metaKey])=>{const r=JSON.parse(localStorage.getItem(runKey));r.meta.best=12;localStorage.setItem(runKey,JSON.stringify(r));localStorage.setItem(metaKey,JSON.stringify(r.meta));}''',[RUN_KEY,META_KEY])
        page.reload(wait_until='networkidle');press(page,'new')
        for action,catalog_group in [('choose-soldier','characters'),('choose-weapon','weapons')]:
            catalog_ids=page.evaluate('''([group,key])=>{const meta=JSON.parse(localStorage.getItem(key));return (group==='characters'?FieldEngine.availableCharacters(meta):FieldEngine.availableWeapons(meta)).map(x=>x.id)}''',[catalog_group,META_KEY])
            assert len(ids(page,action))==2
            group='soldier' if catalog_group=='characters' else 'weapon'
            press(page,'setup-expand',group)
            seen=[];n=0
            while True:
                seen.extend(ids(page,action));n+=1
                more=page.locator(f'button[data-act="setup-page"][data-id="{group}"][data-value="{n}"]:visible:not(:disabled)')
                if not more.count():break
                more.tap()
            assert len(seen)==len(set(seen)) and set(seen)==set(catalog_ids), ('Unavailable items in setup',action,n,seen)
            press(page,action,seen[-1])
        page.locator('details.starting-equipment summary').tap()
        page.locator('#bringEarnedGear').check()
        # Changing weapon leaves the equipment preference intact.
        press(page,'choose-weapon',ids(page,'choose-weapon')[0])
        assert page.locator('#bringEarnedGear').is_checked()
        press(page,'deploy')
        carried=json.loads(raw_run(page))
        assert len(carried['bag'])==8
        assert carried['squad'][0]['gear']=='g-dressing' and carried['squad'][0]['tactic']=='t-field-notes'
        press(page,'enter-gear')
        gear=json.loads(raw_run(page)); assert not gear['hand']
        assert {d['type'] for d in gear['kitRoll']}=={'weapon','supply','tactic'}
        press(page,'roll-attack')
        at=json.loads(raw_run(page))
        assert at['skillRolls'][0]>0
    check_alternate_gear(page)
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
                context=browser.new_context(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,device_scale_factor=2,reduced_motion='reduce')
                play(context,width,height,url);context.close()
            browser.close()
    finally: server.shutdown()


if __name__=='__main__': run()
