import { PREFIX, loadGame, pack } from '../dist/js/storage.mjs';
import { newCampaign, friends, ready } from '../dist/js/engine.mjs';
import { choosePlay } from './deck-policy.mjs';
import { cardPreview } from '../dist/js/cards.mjs';

const frame=document.querySelector('iframe'), result=document.querySelector('#result');
const doc=()=>frame.contentDocument, q=selector=>doc().querySelector(selector);
const read=()=>loadGame(localStorage).state, tick=()=>new Promise(r=>setTimeout(r,15));
const check=(condition,message)=>{if(!condition)throw Error(message);};
const log=msg=>result.textContent+='\n'+msg;
async function until(fn,msg){for(let i=0;i<330;i++){if(fn())return;await tick();}throw Error('Timed out · '+msg+' · '+(q('#toast')?.textContent||''));}
const click=selector=>{const el=q(selector);check(el&&!el.disabled,'Missing '+selector);el.click();};
const act=k=>click('[data-action="'+k+'"]');
async function commit(fn){const rev=loadGame(localStorage).revision;fn();await until(()=>loadGame(localStorage).revision>rev,'save after order');await until(()=>!q('#app').inert,'animation');}
async function reload(){const done=new Promise(r=>frame.addEventListener('load',r,{once:true}));frame.contentWindow.location.reload();await done;await until(()=>q('[data-action=startGame]'),'title');}
async function sizes(title=false){
  for(const [w,h] of [[320,568],[375,667],[390,730],[430,820],[844,390]]){
    frame.style.width=w+'px';frame.style.height=h+'px';await tick();await tick();
    const els=title?['.titleLaunch','.titleLinks']:['#battleboard','.crewbar','.cardHand','.arenaActions'];
    for(const selector of els){const box=q(selector).getBoundingClientRect();check(box.width>20&&box.top>=-1&&box.bottom<=h+1&&box.left>=-1&&box.right<=w+1,selector+' outside '+w+'×'+h);}
    check(doc().documentElement.scrollHeight<=h+1&&doc().documentElement.scrollWidth<=w+1,'Scroll at '+w+'×'+h);
  }
  frame.style.width='390px';frame.style.height='730px';await tick();
}
async function fight(){
  for(let n=0;n<150 && read().battle;n++){
    const m=choosePlay(read());
    if(!m){await commit(()=>act('endAsk'));continue;}
    if(q('[data-unit="'+m.actor+'"]').getAttribute('aria-pressed')!=='true')click('[data-unit="'+m.actor+'"]');
    if(q('[data-card="'+m.key+'"]').getAttribute('aria-pressed')!=='true')click('[data-card="'+m.key+'"]');
    await commit(()=>click('[data-tile="'+m.p+'"]'));
  }
  check(!read().battle,'Battle did not resolve');
  await until(()=>q('dialog[open]'),'result');
}
async function speed(which){
  act('intel');act('settings');
  for(let i=0;i<3&&!q('[data-action=speed]').textContent.includes(which);i++)act('speed');
  act('close');
}
async function takeReward(){
  const pick=q('dialog[open] [data-kit],dialog[open] [data-wavepick]');
  if(pick)await commit(()=>pick.click());else act('returnMap');
}
async function run(){
 document.querySelector('#run').disabled=true;result.textContent='Running…';
 const keys=Object.keys(localStorage).filter(k=>k.startsWith('foothold.')), backup=new Map(keys.map(k=>[k,localStorage.getItem(k)]));
 try{
  keys.forEach(k=>localStorage.removeItem(k));
  localStorage.setItem(PREFIX+'seed','1944');localStorage.setItem('foothold.preferences',JSON.stringify({speed:'Normal',quick:true,guide:true,grid:true}));
  await reload();await sizes(true);
  check(q('.titleLaunch').textContent.includes('New campaign'),'Fresh menu');act('fieldGuide');check(q('dialog details'),'Manual');act('close');
  await commit(()=>act('startGame'));await sizes();
  log('PASS fresh title, direct first patrol, five portrait/landscape viewport checks.');
  const from=read(),actor=friends(from.battle)[0].id,spot=Array.from({length:64},(_,p)=>p).find(p=>cardPreview(from,actor,'person-bell',p).ok);
  act('intel');act('control');click('[data-card="person-bell"]');click('[data-tile="'+spot+'"]');
  check(q('[data-action=confirm]')&&pack(read())===pack(from),'Free card inspection');act('cancel');
  act('intel');act('control');click('[data-card="person-bell"]');click('[data-tile="'+spot+'"]');
  await until(()=>!q('#playback').hidden,'recruit animation');
  const saved=pack(read());await reload();check(q('.titleLaunch').textContent.includes('Continue campaign'),'Resume menu');act('startGame');
  check(pack(read())===saved && friends(read().battle).length===2,'Saved troop duplication');await commit(()=>act('undo'));check(friends(read().battle).length===1,'Undo deployment');
  const actorBefore=read();
  click('[data-card="smoke"]');await sizes();await commit(()=>act('keep'));await reload();act('startGame');
  check(read().battle.cards.kept==='smoke' && q('[data-card="smoke"] .handTag')?.textContent==='Kept','Kept card failed to resume');
  click('[data-card="smoke"]');await commit(()=>act('keep'));check(pack(read())===pack(actorBefore),'Keep changed AP, deck or Undo');
  await speed('Instant');click('[data-card="person-bell"]');await commit(()=>click('[data-tile="'+spot+'"]'));
  click('[data-card="smoke"]');const unspent=pack(read());click('[data-unit="mercer"]');
  check(q('[data-card="smoke"]').getAttribute('aria-pressed')==='true'&&pack(read())===unspent,'Changing actors dropped the card or spent AP');
  await commit(()=>act('undo'));await speed('Normal');
  log('PASS Keep, reload, release, armed card after crew switch, and five viewport sizes with Keep selected.');
  const u=friends(read().battle)[0];click('[data-card="smoke"]');click('[data-tile="'+u.p+'"]');
  await until(()=>!q('#playback').hidden,'smoke playback');const smoke=pack(read());frame.contentWindow.dispatchEvent(new Event('pagehide'));await until(()=>q('#playback').hidden,'pause');check(pack(read())===smoke,'Pagehide replay');await commit(()=>act('undo'));
  await speed('Instant');log('PASS deploy, cancel, resume mid-animation, Undo, smoke and simulated backgrounding.');
  for(const [i,id] of ['road','depot','road','battery'].entries()){
    if(i){click('[data-loc="'+id+'"]');await commit(()=>act('quickDispatch'));}
    await fight();check(read().report.result==='win','Lost '+id);log('PASS '+id+' secured on turn '+read().report.turn+'.');await takeReward();
  }
  check(read().won,'Battery milestone');await reload();act('startGame');check(q('[data-action=waveDialog]'),'Missing column');
  for(let i=0;i<10&&!read().run.ended;i++){
    act('waveDialog');await commit(()=>act('waveStart'));await fight();log('Column '+(i+1)+' · '+read().report.title);
    if(!read().run.ended)await takeReward();
  }
  const ended=read();check(ended.run.ended&&ended.gear.length===0,'Expected defeated run');check(ended.career.bestWave>0,'No reserve columns survived');
  act('nextRunDialog');await commit(()=>click('[data-restart="snap"]'));const reboot=read();
  check(reboot.run.number===2&&reboot.gear.join()==='snap'&&reboot.career.bestWave===ended.career.bestWave,'Recovery changed HQ or retained field gear');
  if(reboot.won){act('waveDialog');await commit(()=>act('waveStart'));}else{const location=!reboot.sites.road.held?'road':'battery';click('[data-loc="'+location+'"]');await commit(()=>act('quickDispatch'));}
  act('intel');act('retreatAsk');await commit(()=>act('retreat'));check(read().run.ended&&read().report.result==='retreat','Withdrawal did not end push');
  log('PASS real column loss, fresh deck, persistent HQ, next deployment and voluntary withdrawal.');
  log('ALL BROWSER CHECKS PASSED');
 }catch(e){log('FAIL '+e.message);}finally{
   for(const key of Object.keys(localStorage).filter(k=>k.startsWith('foothold.')))localStorage.removeItem(key);
   for(const [key,value] of backup)localStorage.setItem(key,value);
   document.querySelector('#run').disabled=false;
 }
}
document.querySelector('#run').addEventListener('click',run);
