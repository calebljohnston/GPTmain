"""Exercise the real release launcher/iframe handshake locally, with a mock GitHub ref."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
import json, os
from playwright.sync_api import sync_playwright

release='1'*40
prefix='/calebljohnston/GPTmain/'
stage=Path(__file__).resolve().parents[1]
root=next(r for r in [stage.parent/'project',*stage.parents] if (r/'play.html').is_file() and (r/'art').is_dir())
class Handler(SimpleHTTPRequestHandler):
    def translate_path(self,url):
        path=urlsplit(url).path.lstrip('/')
        for ref in [release,'foothold-iron-vale-v1']:
            start=(prefix+ref+'/').lstrip('/')
            if path.startswith(start): path=path[len(start):];break
        return str(root/path)
    def log_message(self,*args): pass

with sync_playwright() as pw:
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(executable_path=os.environ.get('FOOTHOLD_CHROME'),args=['--no-sandbox'])
    for failed in [False,True]:
        context=browser.new_context(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
        tab=context.new_page();errors=[];tab.on('pageerror',lambda e:errors.append(str(e)))
        tab.route('**/api.github.com/**',lambda r:r.fulfill(status=404 if failed else 200,json={'object':{'sha':release}},headers={'access-control-allow-origin':'*'}))
        tab.goto(f'http://127.0.0.1:{server.server_port}{prefix}foothold-iron-vale-v1/play.html')
        tab.locator('iframe#game:visible').wait_for(timeout=8000)
        f=tab.frame_locator('iframe#game');f.locator('[data-act="new"]').tap()
        for action in ('choose-soldier','choose-weapon','deploy'):
            f.locator(f'[data-act="{action}"]:visible').first.tap()
        f.locator('#game[data-phase="route"]').wait_for()
        assert f.locator('#game').get_attribute('data-phase')=='route'
        f.locator('[data-act="enter"]').tap()
        f.locator('#game[data-phase="battle"]').wait_for()
        assert f.locator('button[data-act="select-reroll"]').count()==0
        arrival=f.locator('[data-act="roll-gear"]');arrival.wait_for(state='visible')
        tab.wait_for_timeout(450)
        arrival.tap()
        attack=f.locator('[data-act="roll-attack"]');attack.wait_for(state='visible')
        assert f.locator('button[data-act="select-reroll"]').count()==0
        tab.wait_for_timeout(450);attack.tap()
        f.locator('#game[data-exchange="aim"]').wait_for(state='visible')
        assert f.locator('button[data-act="select-reroll"]').count()==5
        assert not errors,errors
        print(json.dumps({'lookup':'unavailable' if failed else 'success','frame':tab.locator('iframe').get_attribute('src'),'phase':'battle','errors':errors}))
        context.close()
    browser.close()
