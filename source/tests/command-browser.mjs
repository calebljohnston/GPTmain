import { PREFIX, activeCampaign, savedCampaigns, loadGame, restoreGame, notesBackup, pack } from '../dist/js/storage.mjs';
import { newCampaign, friends, chooseFind, ready, regroup } from '../dist/js/engine.mjs';
import { dispatchCards } from '../dist/js/cards.mjs';
import { startFront } from '../dist/js/front.mjs';
import { fresh } from './deck-policy.mjs';
import { pickPlay, fightPlays } from './play-policy.mjs';
import { fightHand } from './hand-policy.mjs';
const frame=document.querySelector('iframe'), result=document.querySelector('#result'),doc=()=>frame.contentDocument;
const q=key=>doc().querySelector(key),read=()=>loadGame(localStorage).state;
const wait=()=>new Promise(resolve=>setTimeout(resolve,12));
function assert(ok,msg){if(!ok)throw Error(msg);}
async function until(f,why){for(let n=0;n<500;n++){if(f())return;await wait();}throw Error(why+' · '+q('#toast')?.textContent);}
const click=key=>{const e=q(key);assert(e&&!e.disabled,'Unavailable '+key);e.click();};
const act=key=>click('[data-action="'+key+'"]');
async function commit(fn){const r=loadGame(localStorage).revision;fn();await until(()=>loadGame(localStorage).revision>r,'No commit');await until(()=>!q('#app').inert,'Playback');}
async function reload(){const loaded=new Promise(r=>frame.addEventListener('load',r,{once:true}));frame.contentWindow.location.reload();await loaded;await until(()=>q('.titleLaunch'),'Title');}
async function setup(seed){
  restoreGame(localStorage,newCampaign(seed));localStorage.setItem('foothold.preferences',JSON.stringify({speed:'Instant',guide:true}));
  await reload();await commit(()=>act('startGame'));
}
async function sizes(){
 for(const [w,h] of [[320,568],[375,667],[390,730],[430,820],[844,390]]){
  frame.style.width=w+'px';frame.style.height=h+'px';await wait();await wait();
  for(const sel of ['.frontHand','#battleboard','.frontCrew','.arenaActions']){
   const rect=q(sel).getBoundingClientRect();
   assert(rect.width>20&&rect.top>=-1&&rect.left>=-1&&rect.right<=w+1&&rect.bottom<=h+1,sel+' clipped at '+w+'×'+h);
  }
  for(const button of doc().querySelectorAll('.playCard,.arenaActions button')){
    const r=button.getBoundingClientRect();assert(r.width>=44&&r.height>=44,'Small touch control '+button.textContent);
  }
  const board=q('#battleboard').getBoundingClientRect().width;
  if(w<=h)assert(board>=w*.86,'Small field '+Math.round(board)+' at '+w+'×'+h);
  assert(doc().documentElement.scrollHeight<=h+1&&doc().documentElement.scrollWidth<=w+1,'Scrolling at '+w+'×'+h);
 }
 frame.style.width='390px';frame.style.height='730px';
}
async function fight(style){
 let taps=0;
 for(let n=0;n<150&&read().battle;n++){
  const actor=q('.frontCrew [aria-pressed="true"]')?.dataset.unit;
  const pick=pickPlay(read(),style,actor);
  await commit(()=>pick?click('[data-front="'+pick.key+'"]'):act('frontEnd'));taps++;
 }
 assert(!read().battle,'Battle stalled');await until(()=>q('dialog[open]'),'Battle result');return taps;
}
async function draft(){const e=q('dialog[open] [data-kit],dialog[open] [data-wavepick]');if(e)await commit(()=>e.click());else act('returnMap');}
async function notesCheck(){
 const saved=read(),raw=pack(saved);act('intel');act('settings');act('copySave');
 await until(()=>q('#saveText')||q('#toast').textContent.includes('copied'),'Copy result');
 const copied=q('#saveText')?.value||notesBackup(saved);
 const channel=q('#saveText')?'selected-text fallback':'clipboard write acknowledged';
 act('close');act('intel');act('settings');act('pasteSave');q('#saveText').value='truncated';
 act('reviewSave');assert(q('#pasteError').textContent&&pack(read())===raw,'Invalid backup changed campaign');
 q('#saveText').value=copied;act('reviewSave');assert(q('[data-action=importConfirm]')&&pack(read())===raw,'Preview changed campaign');
 act('settings');act('pasteSave');q('#saveText').value='Campaign note\n'+copied+'\nIron Vale';act('reviewSave');await commit(()=>act('importConfirm'));
 assert(pack(read())===raw,'Backup round trip changed battle');return channel;
}
async function saveSlotCheck(){
  await setup(1944);await fight('ground');await draft();
  click('[data-loc="depot"]');await commit(()=>act('quickDispatch'));
  await commit(()=>q('.playCard').click());const old=pack(read()),oldId=activeCampaign(localStorage);
  assert(read().career.flags.includes('road')&&read().battle.id==='depot'&&read().undo,'Old save must have progress and Undo');
  act('intel');act('mainMenu');
  for(const [w,h] of [[320,568],[375,667],[844,390]]){
    frame.style.width=w+'px';frame.style.height=h+'px';await wait();await wait();
    for(const key of ['startGame','newAsk','campaignSaves']){
      const r=q('[data-action="'+key+'"]').getBoundingClientRect();
      assert(r.height>=44&&r.left>=0&&r.right<=w+1&&r.top>=0&&r.bottom<=h+1,'Campaign button clipped at '+w+'×'+h);
    }
  }
  frame.style.width='390px';frame.style.height='730px';
  act('newAsk');act('close');assert(pack(read())===old,'Cancel changed old save');
  act('newAsk');q('#campaignName').value='Second patrol';q('#newseed').value='1944';act('new');
  await until(()=>activeCampaign(localStorage)!==oldId&&q('.playHand'),'Fresh campaign');
  const newer=activeCampaign(localStorage),fresh=read();
  assert(fresh.battle.id==='road'&&fresh.battle.turn===1&&fresh.run.number===1&&fresh.career.flags.length===0&&!fresh.sites.road.held&&fresh.roster.length===1,'Fresh campaign inherited progress');
  await commit(()=>click('[data-front="person-bell"]'));const latest=pack(read());
  assert(pack(loadGame(localStorage,1944,oldId).state)===old,'Creating a new campaign changed the original');
  await reload();assert(q('.titleLaunch').textContent.includes('Second patrol'),'Latest campaign on title');
  act('startGame');assert(pack(read())===latest,'Continue changed hand');
  act('intel');act('mainMenu');act('campaignSaves');
  assert(q('[data-open-campaign="'+oldId+'"]').textContent.includes('Bellamy Depot'),'Original campaign unavailable');
  click('[data-open-campaign="'+oldId+'"]');await until(()=>activeCampaign(localStorage)===oldId&&q('.playHand'),'Resume original');
  assert(pack(read())===old,'Original battle or undo changed');
  await reload();act('startGame');assert(pack(read())===old,'Original failed to persist after reopen');
  act('intel');act('settings');act('pasteSave');q('#saveText').value=notesBackup(read());act('reviewSave');act('importSeparate');
  await until(()=>activeCampaign(localStorage)!==oldId&&q('.playHand'),'Import as separate');
  assert(activeCampaign(localStorage)!==newer&&pack(read())===old,'Imported copy incorrect');
  assert(pack(loadGame(localStorage,1944,newer).state)===latest,'Separate restore changed second campaign');
  assert(savedCampaigns(localStorage).some(c=>c.id===oldId&&!c.error),'Original missing after paste');
}
document.querySelector('#practice').onclick=()=>setup(1944);
document.querySelector('#battery').onclick=async()=>{
 const s=fresh(1944,'boots');
 for(const id of ['road','depot','road']){
   if(!ready(s).length)regroup(s);
   dispatchCards(s,id);startFront(s);
   if(fightPlays(s,'chain')!=='win')throw Error('Training route failed');
   const a=s.sites[id].award;
   if(a&&!a.chosen)chooseFind(s,id,a.choices.includes('counterpunch')?'counterpunch':a.choices[0]);
 }
 dispatchCards(s,'battery');startFront(s);restoreGame(localStorage,s);
 localStorage.setItem('foothold.preferences',JSON.stringify({speed:'Instant',guide:true}));
 await reload();act('startGame');
};
document.querySelector('#run').onclick=async()=>{
 const buttons=[...document.querySelectorAll('aside button')];buttons.forEach(e=>e.disabled=true);result.textContent='Running…';
 const keys=Object.keys(localStorage).filter(k=>k.startsWith('foothold.')),copy=new Map(keys.map(k=>[k,localStorage.getItem(k)]));
 try{
  await setup(1944);await sizes();
  assert(q('[data-front="person-bell"]').textContent.includes('Ambush'),'Missing two-card opener');
  const opening=pack(read());
  localStorage.setItem('foothold.preferences',JSON.stringify({speed:'Normal',guide:true}));
  await reload();act('startGame');
  const rev=loadGame(localStorage).revision;
  click('[data-front="person-bell"]');
  await until(()=>loadGame(localStorage).revision>rev&&!q('#playback').hidden,'Paired playback');
  const paired=pack(read());await reload();act('startGame');assert(pack(read())===paired,'Interrupted combo was applied twice');
  await commit(()=>act('undo'));assert(pack(read())===opening,'Undo failed to return both cards and orders');
  localStorage.setItem('foothold.preferences',JSON.stringify({speed:'Instant',guide:true}));
  await reload();act('startGame');
  await commit(()=>click('[data-front="person-bell"]'));const before=pack(read());
  await reload();act('startGame');assert(pack(read())===before,'Reload duplicated personnel');
  const r=await notesCheck();result.textContent+='\nPASS five viewports, interrupted pair playback, full pair undo, troop and hand reload, Copy Save ('+r+'), corrupt backup, preview, cancel and restore.';
  let battles=0,taps=0,won=0;
  for(let seed=1944;seed<1950;seed++){
   await setup(seed);let effort=0,count=0;
   for(const [i,id] of ['road',seed%2?'ridge':'depot','road','battery'].entries()){
    if(i){click('[data-loc="'+id+'"]');await commit(()=>act('quickDispatch'));}
    if(id==='battery' && seed===1944){assert(q('.armedSalvo'),'Missing Greywatch warning');await sizes();}
    effort+=await fight(seed%2?'ground':'chain');count++;
    if(read().run.ended)break;await draft();
   }
   won+=Number(read().won);battles+=count;taps+=effort;
   result.textContent+='\n'+seed+' · '+count+' fights, '+effort+' battle taps · '+read().report.title;
  }
  result.textContent+='\nTOTAL '+battles+' fights, '+taps+' battle taps, '+won+' Greywatch wins.';
  if(read().won){
   for(let i=0;i<12&&!read().run.ended;i++){act('waveDialog');if(q('[data-action=restCompany]'))await commit(()=>act('restCompany'));await commit(()=>act('waveStart'));await fight('chain');if(!read().run.ended)await draft();}
   const ended=read();assert(ended.run.ended,'Expected a failed column');
   act('nextRunDialog');await commit(()=>click('[data-restart="snap"]'));
   assert(read().run.number===2 && read().career.bestWave===ended.career.bestWave && read().gear.length===1,'Recovery failed');
   result.textContent+='\nPASS beyond Greywatch, column loss and new deck with earned HQ.';
  }
  for(const [base,upgrade] of [['flyingcolumn','doubletime'],['signalchain','redline'],['counterpunch','ironclad']]){
    await setup(1944);
    await commit(()=>click('[data-front="smoke"]'));
    await fight('ground');
    await commit(()=>click('dialog[open] [data-kit="'+base+'"]'));
    click('[data-loc="depot"]');await commit(()=>act('quickDispatch'));await fight('ground');
    const wallet=read().supply;
    await commit(()=>click('dialog[open] [data-kit="'+upgrade+'"]'));
    assert(read().supply===wallet-2&&read().gear.includes(upgrade),'Legendary purchase '+upgrade);
    await reload();act('startGame');assert(read().gear.includes(upgrade),'Lost upgrade '+upgrade);
    click('[data-loc="road"]');await commit(()=>act('quickDispatch'));
    if(upgrade==='doubletime'){
      await commit(()=>click('[data-front="smoke"]'));assert(read().battle.front.encore,'Missing repeat hand');
      const hp=read().battle.units.filter(u=>u.side==='ally').map(u=>u.hp);
      assert(q('[data-action="frontEnd"]').textContent.includes('bonus hand'),'No bonus hand label');
      await commit(()=>act('frontEnd'));
      assert(JSON.stringify(hp)===JSON.stringify(read().battle.units.filter(u=>u.side==='ally').map(u=>u.hp)),'Bonus hand took damage');
    }
  }
  result.textContent+='\nPASS three earned legendary purchases, paid balances, reloads, deployments and the Double Time bonus hand.';
  await saveSlotCheck();result.textContent+='\nPASS fresh day-one campaign, three title sizes, original depot hand and Undo, reload, alternate save and separate Notes import.';
  result.textContent+='\nALL COMMAND CHECKS PASSED';
 }catch(e){result.textContent+='\nFAIL '+e.stack;}finally{
  for(const k of Object.keys(localStorage).filter(k=>k.startsWith('foothold.')))localStorage.removeItem(k);
  for(const [k,v] of copy)localStorage.setItem(k,v);
  buttons.forEach(e=>e.disabled=false);
 }
};
