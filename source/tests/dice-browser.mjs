import {newExpedition} from '../dist/js/dicegame.mjs';
import {SITES} from '../dist/js/dicecontent.mjs';
import {RUN_PREFIX,runIds,readRun,backup,restore} from '../dist/js/dicesave.mjs';
import {battleAction} from './dice-policy.mjs';
const frame=document.querySelector('iframe'),result=document.querySelector('#result'),page=frame.getAttribute('src');
const doc=()=>frame.contentDocument,q=sel=>doc().querySelector(sel),find=k=>q('[data-dx="'+k+'"]');
const sleep=()=>new Promise(r=>setTimeout(r,10));
const assert=(ok,why)=>{if(!ok)throw Error(why);};
const log=t=>result.textContent+='\n'+t;
const keys=()=>Object.keys(localStorage).filter(k=>k.startsWith(RUN_PREFIX));
async function until(predicate,why){for(let i=0;i<300;i++){if(predicate())return;await sleep();}throw Error(why+' · '+(q('.dxWarn')?.textContent||''));}
async function show(){const ready=new Promise(r=>frame.addEventListener('load',r,{once:true}));frame.src=page;await ready;}
const click=k=>{const b=find(k);assert(b&&!b.disabled,'Unavailable '+k+' · '+doc().body.innerText.slice(0,220));b.click();};
const row=()=>readRun(localStorage,Number(localStorage.getItem(RUN_PREFIX+'active')));
async function changed(fn){
 const prev=row()?.rev||0;fn();await until(()=>row()?.rev>prev,'Journal failed to advance');
 await until(()=>!q('dialog[open]'),'Action left a dialog');
}
async function size(w,h){frame.style.width=w+'px';frame.style.height=h+'px';await sleep();}
function layout(){
 const width=frame.clientWidth;
 assert(doc().documentElement.scrollWidth<=width+1,'Page overflows at '+width);
 for(const b of doc().querySelectorAll('main button,header button')){
  const box=b.getBoundingClientRect();assert(box.width>=37&&box.height>=43.9&&box.left>=-1&&box.right<=width+1,'Bad target '+b.textContent+' at '+width+' ('+JSON.stringify(box.toJSON())+')');
 }
}
async function duelAction(s,style){
 const [a,arg,ids,j]=battleAction(s,style);
 if(a==='attack'){
   arg.forEach(i=>click('own-'+i));
   await changed(()=>{click('enemy-'+ids);if(q('dialog[open] [data-dx^=accept]'))click('accept-'+ids);});
 }else if(a==='gear'){
   if(ids.length&&['rifle','scout','glass','riflekit','turn','signal'].includes(arg))click('own-'+ids[0]);
   await changed(()=>{click('use-'+arg);if(arg==='wait')click('enemy-'+j);});
 }else if(a==='job'){arg.forEach(i=>click('own-'+i));await changed(()=>click('cashJob'));}
 else await changed(()=>{click('nextRoll');if(q('dialog[open] [data-dx=roll]'))click('roll');});
}
async function exercise(){
 const prev=Object.fromEntries(keys().map(k=>[k,localStorage.getItem(k)]));result.textContent='Playing…';
 try{
  keys().forEach(k=>localStorage.removeItem(k));await show();await until(()=>find('new'),'Title missing');click('new');await until(()=>find('site-hill'),'New expedition failed');
  for(const [w,h] of [[320,568],[390,760],[844,390]]){await size(w,h);layout();}
  await changed(()=>click('site-hill'));await size(390,760);layout();
  await changed(()=>click('size-4'));assert(row().s.plan.kit.length===1,'Fourth troop must displace gear');
  click('kit-jeep');assert(q('dialog[open]'),'Full pack has no swap');await changed(()=>click('swap-glass'));
  await changed(()=>click('size-3'));await changed(()=>click('job'));await changed(()=>click('deploy'));layout();
  const saved=JSON.stringify(row().s);await show();click('resume');assert(JSON.stringify(row().s)===saved,'Dice changed on reload');
  click('company');click('copy');assert(restore(q('textarea').value).rng===row().s.rng,'Copy save failed');click('close');
  click('retreat');click('close');assert(JSON.stringify(row().s)===saved,'Cancel advanced the day');log('Packing, gear swaps, side mission, reload, copy and cancel passed.');
  const rare=newExpedition(17);rare.day=3;rare.taken=['hill','depot'];rare.sites=['ridge','station'];rare.find='colors';
  click('menu');click('runs');click('paste');q('textarea').value=backup(rare);click('import');await until(()=>find('site-station'),'Detour card missing');
  await size(320,568);layout();assert(find('site-station').innerText.includes('Twin stars'),'Reward hidden on route');
  await changed(()=>click('site-station'));await changed(()=>click('job'));await changed(()=>click('deploy'));
  const fixture=row().s;fixture.battle.mine=[3,3,6];fixture.battle.enemy=[3];fixture.battle.left=1;
  click('menu');click('runs');click('paste');q('textarea').value=backup(fixture);const prevSlot=runIds(localStorage).length;click('import');await until(()=>runIds(localStorage).length>prevSlot,'Legend fixture import');
  click('cashJob');click('own-0');await changed(()=>click('own-1'));assert(row().s.battle.jobDone,'Pair side mission not accepted');
  click('own-2');await changed(()=>click('enemy-0'));assert(row().s.perks.includes('stars'),'Legendary reward missing');layout();log('Legendary detour, pair selection, reward and 320px layout passed.');
  const endings=new Set();let total=0;
  for(const [seed,style] of [[3,'standard'],[7922,'standard'],[15841,'rush'],[23760,'standard'],[88112,'compact']]){
   click('menu');click('runs');click('paste');q('textarea').value=backup(newExpedition(seed));const count=runIds(localStorage).length;click('import');await until(()=>runIds(localStorage).length===count+1,'New save slot missing');
   for(let step=0;step<400;step++){
    const s=row().s;
    if(s.phase==='end'){endings.add(s.ending);log('Seed '+seed+' · '+s.ending+' · '+s.taken.length+' grounds · '+s.perks.length+' permanent cards');break;}
    if(s.phase==='orders'){const k=s.sites.includes('ridge')?'ridge':s.sites.reduce((a,b)=>SITES[a].enemies<=SITES[b].enemies?a:b);await changed(()=>click('site-'+k));}
    else if(s.phase==='pack'){if(style==='compact')await changed(()=>click('size-'+Math.min(2,s.troops)));if(style==='standard'&&s.supplies>0)await changed(()=>click('job'));await changed(()=>click('deploy'));}
    else if(s.phase==='battle'){await duelAction(s,style);total++;}
    else{if(!s.shop.bought&&s.supplies>=2)await changed(()=>click(s.troops<6?'buy-troops':s.supplies>=5&&s.shop.perk?'buy-perk':'buy-pool'));await changed(()=>click('day'));}
    if(step%6===0){await size(step%12?390:320,step%12?760:568);layout();}
   }
   assert(row().s.phase==='end','Expedition never ended');
  }
  assert(endings.has('victory')&&endings.size>=2,'Both a victory and a defeat must be reached');
  click('menu');click('legacy');await until(()=>q('.ccHome'),'Earlier company menu missing');clickLegacy();
  log(total+' combat actions passed through the real game controls.');log('PASS');
 }catch(e){log('FAIL · '+e.message);console.error(e);}
 finally{keys().forEach(k=>localStorage.removeItem(k));for(const [k,v] of Object.entries(prev))localStorage.setItem(k,v);await show();}
}
function clickLegacy(){const back=q('[data-command=dice]');assert(back,'No way back from earlier campaign');back.click();}
document.querySelector('#run').onclick=async e=>{e.target.disabled=true;await exercise();document.querySelector('#run').disabled=false;};
