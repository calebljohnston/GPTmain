import {companies,viableCompany,holdOdds,openingPairOdds,nextDifferentSide,turnDie} from './companies.mjs';
import {lastRollReview,rescueReplay} from './after-action.mjs';
import {operationMapScreen,mapFrontier} from './operation-map.mjs';
import {fieldGear,gearOpeningChance} from './field-gear.mjs';
import {faceCounts,cubeModel,sideChange,kitTile} from './die-workshop.mjs';
import {freshHQ} from './rules.mjs';
import {depotOffer,shopOdds} from './depot-offers.mjs';
import {depotScreen} from './depot-view.mjs';
import {rollCards,rollDefault,rollDeck,rollChoices,rollTrainingOffers,rollRankAxis,rollLinks,recipeFits,dieBases,dieFaces,issuedDice,damageTerm,baseSides,numberIds} from './roll-catalog.mjs';
import {barrageTurn,barragePractice,startMixedCompany,startFieldCompany,previewTurn,fitNumber,depotWeapon,damageLine,rollStart,rollScouting,rollSetIndices,rollSelected,rollKeep,rollAgain,rollSetCrew,rollPreview,rollCommit,rollBuy,rollBuyReason,rollRestock,rollRestockReason,rollMarch,rollTrainingInfo,rollTrain,rollSettle} from './roll-rules.mjs';
import {regions,missions} from './content.mjs';
import {rivalAt,rivalGoal,atFork} from './campaign.mjs';
import {blank,load,persist,decode,saveKey,restartCampaign} from './save.mjs';
import {mountFieldMeters} from './field-meters.mjs';
import {markFieldRunner} from './field-direct.mjs';
import {positionForecast} from './order-forecast.mjs';
import {mountTurnTally} from './turn-tally.mjs';
import {rollField,playRollField,enterFieldRoll} from './roll-field.mjs';
import {readingPages} from './pages.mjs';
import {lessonSeed,lessonGuide,lessonRecap,startDecision,decisionChoices,decisionGuide,decisionRecap} from './lesson.mjs';
import {symbol} from './display.mjs';

const root=document.querySelector('#game'),sheet=document.querySelector('#dialog'),bodySheet=document.querySelector('#dialogBody'),notice=document.querySelector('#notice');
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ctl=(act,label,cls='',disabled=false,attrs='')=>'<button type="button" data-do="'+act+'" class="'+cls+'" '+(disabled?'disabled ':'')+attrs+'>'+label+'</button>';
const idx=i=>'data-n="'+i+'"',idAttr=id=>'data-id="'+id+'"',fmt=(n,u)=>n+' '+u+(n===1?'':'s');
const familyName={troop:'Troop',weapon:'Weapon',tactic:'Tactic',number:'Number'};
const familyIcon=f=>symbol(f==='weapon'?'equipment':f==='number'?'draw':f);
const badge=(f)=>'<span class="rdBadge '+f+'">'+familyIcon(f)+familyName[f]+'</span>';
const activePhase=r=>r&&['battle','shop'].includes(r.phase);
let initial;try{initial=load(localStorage);}catch{initial={data:blank(),raw:null,broken:true};}
let profile=initial.data,journal=initial.raw,view='home',lockedUI=false,drill=null,drillFrom='home',timer,receipt='',sheetName='',shopChoice=-1,shelfPage=0;
let decisionBefore=null,positionBase=null,conflict=false,practiceReserve=4,practiceAgain='practice';
const fourDrill=()=>!!drill&&receipt==='four';
const runNow=()=>drill||profile.diceRun;
const chosenCompany=()=>profile.company||'infantry';
const baseKit=()=>profile.dieLoadout||companies[chosenCompany()].bases;
const activeKit=()=>baseKit().slice(0,profile.diceTraining?.slot?5:4);
let editingBase=0,mapReturn='run',mapPosition=0;
function carriedItem(r,p){
  const item=fieldGear[r.fieldGear];
  return item?'<p><b>'+safe(item.name)+(p.gear?' · active':r.b.gearUsed?' · used this position':' · ready')+'</b><br>'+safe(item.rule)+' Activates once per position.</p>':'';
}
function diceSheet(r){
  openSheet(r.mixed&&r.phase==='shop'?'Dice workshop':'Your dice',(r.company?'<p><b>'+openingPairOdds(r.deck)+'% chance of matching numbers</b> on a fresh roll.</p>':'')+(r.mixed&&r.phase==='shop'?ctl('numberRack','Fit a number · 2 supply','primary',r.supply<2)+'<p>Wallet '+r.supply+' supply. Replacing a symbol makes number combinations easier and that action rarer.</p>':'')+r.bases.map((id,i)=>'<p><b>Die '+(i+1)+' · '+dieBases[id].name+'</b><br>'+faceCounts(dieFaces(r,i))+'</p>').join('')+'<p>Each side has a 1 in 6 chance. Hold a die to keep its current side.</p>');
}
function persistGame(){
  try{journal=persist(localStorage,profile,journal);return true;}
  catch(e){
    const changed=e.message.includes('Another tab');
    if(changed){const current=load(localStorage);profile=current.data;journal=current.raw;drill=null;view='home';shut();conflict=true;}
    notify(changed?'Another tab updated your save. The latest campaign is open.':'Autosave unavailable. Use Menu to copy a backup.');return false;
  }
}
function saveCurrent(){if(!drill)persistGame();}
function notify(s){notice.textContent=s;notice.classList.remove('on');void notice.offsetWidth;notice.classList.add('on');clearTimeout(timer);timer=setTimeout(()=>notice.classList.remove('on'),2000);}
function shut(){sheetName='';if(sheet.open)sheet.close();}
function fitSheet(){
  if(sheet.open){const el=bodySheet.querySelector('.rdSheetBody');if(el)readingPages(el,Math.max(70,window.innerHeight-bodySheet.querySelector('.rdSheetHead').offsetHeight-48));}
}
function openSheet(title,html,key=''){
  bodySheet.innerHTML='<header class="rdSheetHead"><h2>'+safe(title)+'</h2>'+ctl('close','Close','small quiet')+'</header><div class="rdSheetBody">'+damageTerm(html)+'</div>';
  sheetName=key;if(!sheet.open)sheet.showModal();fitSheet();
}
const roomHead=(title,sub)=>'<header class="rdRoomHead"><div><span class="rdKicker">'+safe(sub)+'</span><h1>'+safe(title)+'</h1></div>'+ctl('menu','Menu','quiet small')+'</header>';
function lastRollButton(r){
  if(r?.phase!=='defeat'||!r.lastTurn)return '';
  return r.company&&r.reason!=='Company recalled'?ctl('reviewRoll','Review last roll','quiet'):ctl('replay','Replay final roll','quiet');
}
function titleScreen(){
  const r=profile.diceRun,old=activePhase(profile.r);
  return '<section class="rdHome"><header><b>FOOTHOLD</b>'+ctl('menu','Menu','small quiet')+'</header><div class="rdHomeMain"><div><span class="rdKicker">Dice campaign · Western Europe</span><h1>Western<br>Front</h1><p>Lead a company from the Normandy beaches. Roll your dice, keep the faces you need, and take ten positions before your troops run out.</p></div><div class="rdHomeActions">'+
    (activePhase(r)?ctl('resume','Continue '+safe(regions[r.sector].name),'primary')+'<small>Position '+(r.step+1)+' / 10 · '+r.troops+' troops · saved</small>':ctl('kit','Start a campaign','primary'))+
    ctl('hq','Headquarters · '+profile.hq.marks+' merits','quiet')+ctl('lesson','Learn to play · 1 turn','quiet')+(old?'<a class="btn quiet" href="card-front.html">Resume card campaign</a>':'')+
    lastRollButton(r)+'</div></div></section>';
}
function kitScreen(){
  const bases=activeKit();
  const ready=viableCompany(bases);
  const c=companies[chosenCompany()];
  const head='<header class="rdRoomHead kitHead"><div><span class="rdKicker">'+safe(regions[profile.sector].name)+' · Starting dice</span><h1>'+c.name+'</h1><p>'+c.rule+'</p></div>'+ctl('menu','Menu','quiet small')+'</header>';
  return head+'<section class="baseKit" style="--width:'+bases.length+'">'+bases.map(kitTile).join('')+'</section>'+
    '<footer class="rdRoomFoot">'+ctl('company','Choose company','quiet small')+ctl('kitOdds','Inspect sides','quiet small')+ctl(ready?'deploy':'company',ready?'Roll out':'Add troops','primary')+'</footer>';

}
function explainFace(f){
  return ['hits','ground','cover','supply','heal'].filter(k=>f[k]>0).map(k=>f[k]+' '+(k==='heal'?'healing':k==='hits'&&f[k]===1?'hit':k)).join(' · ');
}
function faceCube(id){
  const c=rollCards[id];
  const art=id==='m1'||id==='carbine'?'<i class="rfGun '+(id==='m1'?'longGun':'carbine')+'"></i>':'<i class="sprite '+c.art+' rdCubeArt"></i>';
  return '<span class="rdCube" aria-hidden="true">'+art+'</span>';
}
function crewOdds(r){
  if(r.bases){
    if(!r.b.rollsLeft||r.b.held.every(Boolean))return '';
    const miss=r.b.held.reduce((p,held,i)=>held?p:p*(1-dieFaces(r,i).filter(id=>rollCards[id].family==='troop').length/6),1);
    return Math.round(100*(1-miss))+'% chance to roll at least one troop on the loose dice.';
  }
  const loose=r.b.held.filter(v=>!v).length,weight=r.deck.filter(id=>rollCards[id].family==='troop').length/r.deck.length;
  if(!loose||!r.b.rollsLeft)return '';
  return Math.round(100*(1-(1-weight)**loose))+'% chance to roll at least one troop on '+fmt(loose,'loose die').replace('dies','dice')+'.';
}
function numberHint(r,f,p){
  const n=rollCards[f.id].pip;
  if(!p)return 'In reserve';
  const copies=p.faces.filter(x=>x.id===f.id).length;
  if(copies>=2&&p.choices?.some(o=>o.key!=='high'&&o.key!=='straight'))return copies>=3?'Triple · choose a symbol':'Pair · choose a symbol';
  if(p.choices?.some(o=>o.key==='straight'))return 'Straight available';
  const high=Math.max(...p.faces.map(x=>rollCards[x.id].pip||0));
  if(p.impact?.key!=='high')return 'Using '+(p.impact?.key==='straight'?'straight':'matching numbers');
  if(n<high)return r.b.rollsLeft?'Hold to chase a pair':'Higher number scores';
  return p.faces.some(x=>x.hits>0)?'Adds '+n+' damage':'Needs a damage symbol';
}
function dieButton(r,f,i,linked,reserve=false,p=null){
  const c=rollCards[f.id],b=r.b,held=b.held[i];
  const detail=reserve?'In reserve':(f.family==='number'?numberHint(r,f,p):explainFace(f))||(f.family==='weapon'?'No free troop':f.id==='colors'?'Needs 2 troop types':'Needs a troop');
  const inspect=(!!r.company||drill&&receipt==='lesson')&&!b.rollsLeft;
  const label=inspect?'Inspect face':held?'✓ Held':'Hold die';
  const cube=r.bases?cubeModel(dieFaces(r,i),b.sides[i],dieBases[r.bases[i]].color):faceCube(f.id);
  const stamp=r.bases?dieBases[r.bases[i]].name:'';
  return ctl(inspect?'inspectDie':'keep',cube+'<span class="rdDieTop">'+badge(c.family)+'<span class="rdDiePips" aria-hidden="true">'+(linked?'✦ '+stamp:stamp||('•'.repeat(i+1)))+'</span></span>'+(r.bases?'<span class="dieLegend">':'')+'<span class="rdDieName">'+c.name+'</span>'+
    '<span class="rdDieEffect">'+safe(detail)+'</span>'+(r.bases?'</span>':'')+'<span class="rdDieBottom"><span>'+label+'</span>'+(reserve?'':f.family==='weapon'?'<small>'+(f.crew?'Crewed':'Idle')+'</small>':r.rank[f.id]?'<small>Rank '+(1+r.rank[f.id])+'</small>':'')+'</span>',
    'rdDie '+(r.bases?'forged ':'')+c.family+(linked?' linked':'')+(p?.order?.members.includes(p.faces.indexOf(f))?' rdAssigned':'')+(held?' held':'')+(!f.active&&f.family!=='number'?' idle':''),false,idx(i)+' style="--roll-order:'+i+'" '+(inspect?'':'aria-pressed="'+held+'" ')+'aria-label="'+safe(c.name+', '+familyName[c.family]+', '+detail+(linked?', named combo':'')+', '+(inspect?'tap for face details':held?'held, tap to release':'tap to hold'))+'"');
}
function rdMeter(label,n,total,projected,unit){
  const raw=unit==='hits',v=raw?total-n:n,after=raw?total-projected:projected;
  return '<div class="rdMeter" data-axis="'+(raw?'defense':unit)+'"><div><span>'+symbol(unit)+label+'</span><b><em data-meter-current>'+n+'</em>'+(unit==='ground'?' / '+total:'')+(projected!==n?'<i> → '+projected+'</i>':'')+'</b></div><span class="rdTrack"><em style="width:'+Math.round(100*after/Math.max(1,total))+'%"></em><i style="width:'+Math.round(100*v/Math.max(1,total))+'%"></i></span></div>';
}
function fieldScreen(r,guide){
  const b=r.b,trial=fourDrill(),indices=rollSetIndices(r,false,trial?practiceReserve:null),p=positionForecast(r,indices),e=b.enemy,held=b.held.filter(Boolean).length,free=r.width-held;
  const hint=trial?'':holdOdds(r);
  const next=p.win?'Capture · no enemy reply':p.defeat?(p.defeat==='Time ran out'?'Last turn · position lost':'Company overrun'):p.losses?'Lose '+fmt(p.losses,'troop'):'Troops safe';
  const summary=p.damage?.called>1?'Called shot · ×1.5 damage':p.damage?.colors>1?'Company colors · ×1.25 damage':p.gear?fieldGear[p.gear].name+' · '+fieldGear[p.gear].bonus:p.specialty?p.specialty.name+' · '+p.specialty.text:p.impact&&!p.strikeout?p.impact.name:p.links.length?p.links[0].text:p.strikeout?'No active faces':p.combos.length?p.combos[0].split(' · ')[0]:p.idle?fmt(p.idle,'idle weapon'):p.faces.some(f=>f.family==='troop')?'Company ready':'Support only';
  const selected=p.fieldChoices.find(o=>o.key===p.order?.key);
  const wallet=p.fieldChoices.length?'<span class="positionWallet" aria-label="Supply balance">'+r.supply+' supply'+(selected?' → '+(r.supply-selected.cost):'')+'</span>':'';
  const hintLine=selected?p.faces[selected.actor].name+' · '+selected.outcome:summary;
  return '<header class="rdBattleHead"><div><span class="rdKicker">'+(drill?'Practice':safe(regions[r.sector].name))+' · '+(b.boss?'Boss':'Position '+(r.step+1)+' / 10')+'</span><h1>'+safe(b.name)+'</h1></div><div class="rdHeaderStat"><b data-troops-current>'+r.troops+'</b> troops</div><div class="rdHeaderStat">Turn <b>'+b.turn+'/'+b.limit+'</b></div>'+ctl(r.company?'orders':'brief',r.company&&!b.turned&&r.supply>=2?'Turn die · 2':r.company?'Field orders':guide?'Lesson goal':'Briefing','quiet small')+ctl(drill?'leave':'menu',drill?'Leave':'Menu','quiet small')+'</header>'+
    rollField(trial?{...r,b:{...b,held:indices.map(i=>b.held[i])}}:r,p)+'<div class="rdBoard">'+rdMeter('Break defense',b.def,b.defense,p.endDef,'hits')+rdMeter('Or take ground',b.ground,b.target,p.endGround,'ground')+(barrageTurn(r)?ctl('aimSheet','<b>'+ (p.interrupted?'Barrage interrupted':'Barrage incoming')+'</b><span>Choose target ▸</span>','rdThreat aimTarget'):'<div class="rdThreat"><b>Enemy threatens '+fmt(e.loss,'troop')+'</b><span>'+safe(e.name)+(e.retreat?' · −'+e.retreat+' ground':'')+(e.repair?' · +'+e.repair+' defense':'')+'</span></div>')+'</div>'+
    '<div class="rdTray"><div class="rdTrayHead">'+(guide?'<strong>'+(guide.decision?'Field decision':'Lesson '+guide.step+'/4')+'</strong><span class="lessonCue">'+safe(guide.cue)+'</span><b>Roll '+b.rollNumber+'/'+r.rolls+'</b>':'<strong>Roll '+b.rollNumber+' of '+r.rolls+'</strong><span>'+(b.rollsLeft?(hint||(held?held+' held · '+free+' loose':'Tap a die to keep it')):r.company?'Tap a die to inspect':'Final roll')+'</span>'+wallet+'<b>'+safe(hintLine)+'</b>')+'</div><div class="rdDiceGrid count'+r.width+'" style="--dice:'+r.width+'">'+b.slots.map((id,i)=>{
      const n=indices.indexOf(i);
      return n<0?dieButton(r,{...rollCards[id],id,active:false},i,false,true):dieButton(r,p.faces[n],i,p.links.some(l=>l.members.includes(n)),false,p);
    }).join('')+'</div></div>'+
    '<footer class="rdBattleFoot"><button type="button" data-do="forecast" class="rdForecast"><b>'+safe(next)+' ▸</b><span>'+p.hits+' damage · '+p.ground+' ground · '+p.cover+' cover'+(p.supply?' · +'+p.supply+' supply':'')+'</span></button><div class="rdBattleButtons">'+ctl(trial?'reserve':p.choices?.length>1?'impact':'plan',trial?'Choose four':p.choices?.length>1?'Choose effect':p.idle&&p.faces.some(f=>f.family==='weapon'&&f.crew)?'Set / crew':'Set details','quiet small')+
    ctl('reroll',b.rollsLeft?'Reroll '+free:'No rolls left','rdReroll',!b.rollsLeft||!free)+ctl('play',(trial?'Play four':p.win?'Capture':'Play dice')+(p.order?' · 1 supply':''),'primary')+'</div></footer>';
}
function companySheet(){
  openSheet('Choose your company','<p>Each specialty lasts the whole operation. Pick a company to equip its starting dice. You can then change individual dice.</p>'+
    Object.entries(companies).map(([id,c])=>ctl('chooseCompany','<i class="sprite '+c.art+'"></i><span><strong>'+c.name+'</strong><small>'+c.rule+'</small></span>','companyChoice',false,idAttr(id))).join(''));
}
function outcomeText(p){
  return p.win?'Capture now':p.defeat|| (p.losses?'Lose '+fmt(p.losses,'troop'):'Troops safe');
}
function ordersSheet(r){
  const c=companies[r.company],p=rollPreview(r);
  const status=r.b.turned?'Already used this position':r.supply<2?'Needs 2 supply':'Turn one die · 2 supply';
  openSheet('Field orders',ctl('turnList',status,'primary',!!r.b.turned||r.supply<2)+
    '<p>Turn one die to a known face and hold it. Once per position. You have <b>'+r.supply+' supply</b> for this and the shop.</p>'+
    (rivalAt(r)?'<p><b>'+safe(rivalAt(r).name)+'</b> · Roll '+safe(rivalGoal(rivalAt(r)))+' in the same turn by turn 2 for +2 supply.</p>':r.step>0&&!r.b.boss&&!r.b.sideDone?'<p><b>'+safe(missions[r.route[r.step].mission].name)+'</b> · '+safe(missions[r.route[r.step].mission].text.replace('deployed','in your roll'))+'</p>':'')+
    '<p><b>'+c.name+' · '+c.bonus+'</b><br>'+c.rule+(p.specialty?' Active now · '+safe(p.specialty.text)+'.':'')+'</p>'+
    carriedItem(r,p)+ctl('brief','Mission briefing','quiet')+ctl('roster','Inspect your dice','quiet'));
}
function turnSheet(r){
  const now=rollPreview(r);
  openSheet('Turn one die','<p>Current play · <b>'+now.hits+' damage · '+now.ground+' ground · '+outcomeText(now)+'</b></p>'+
    '<p>Tap a result to spend <b>2 supply</b> ('+r.supply+' → '+(r.supply-2)+'). Once per position. The new face stays held.</p>'+
    r.b.slots.map((id,i)=>{
      const next=nextDifferentSide(r,i),p=previewTurn(r,i);
      if(!p||!next)return '';
      return ctl('turnDie','Die '+(i+1)+' · '+rollCards[id].name+' → '+rollCards[next.id].name+'<br><small>'+p.hits+' damage · '+p.ground+' ground · '+p.cover+' cover · '+outcomeText(p)+(p.impact?.key&&p.impact.key!=='high'?' · '+safe(p.impact.name):'')+'</small>','quiet',false,idx(i));
    }).join('')+ctl('companyIntel','Mission &amp; company specialty','quiet'));
}
function refitOdds(r,index,id){
  if(!r.company)return '';
  const deck=r.deck.slice();deck[index]=id;
  const before=openingPairOdds(r.deck),after=openingPairOdds(deck);
  const pair=before===after?'':' Opening pair '+before+'% → '+after+'%.';
  if(!r.fieldGear)return pair;
  const pct=n=>n>0&&n<1?'under 1%':n>99&&n<100?'over 99%':Math.round(n)+'%';
  const oldChance=pct(gearOpeningChance(r,r.fieldGear)),newChance=pct(gearOpeningChance({...r,deck},r.fieldGear));
  const change=oldChance===newChance?newChance:oldChance+' → '+newChance;
  return pair+' '+fieldGear[r.fieldGear].name+' on opening roll: '+change+'.';
}
function shopScreen(r){
  return depotScreen(r,r.offers.map((_,i)=>depotOffer(r,i)),shelfPage);
}
function scoutingSheet(r){
  const positions=rollScouting(r);
  if(!positions.length)return;
  const pages=positions.map(p=>{
    const e=p.opening;
    const modifiers=[e.retreat?'take back '+e.retreat+' ground':'',e.repair?'repair up to '+e.repair+' defense':''].filter(Boolean);
    return '<h3>'+safe(p.name)+'</h3><p><b>First reply · '+safe(e.name)+'</b><br>'+e.loss+' troops at risk. Each cover prevents one loss.'+(modifiers.length?' The enemy will also '+modifiers.join(' and ')+'.':'')+'</p>'+
      '<p>Win in '+p.limit+' turns by breaking '+p.defense+' defense or taking '+p.target+' ground. A capture cancels the reply.</p>'+
      '<p><b>'+safe(p.boss?p.variant.name:p.terrain)+'</b> · '+safe(p.rule)+(p.boss?' '+safe(p.variant.note):'')+'</p>';
  });
  openSheet(positions.length===2?'Scout both routes':'Scout the next fight',ctl('operationMap','View operation map','quiet')+pages.join('')+ctl('close','Back to supplies','primary'));
}
function reserveSheet(r){
  openSheet('Choose one die to leave out',r.b.slots.map((id,i)=>{
    const p=rollSelected(r,rollSetIndices(r,false,i));
    const forecast=p.win?'Capture':p.defeat?p.defeat:p.losses+' lost';
    const extra=p.links.length?' · '+safe(p.links[0].name):'';
    return ctl('bench',(practiceReserve===i?'✓ ':'')+'Reserve die '+(i+1)+' · '+safe(rollCards[id].name)+'<br><small>Play '+p.hits+' damage · '+p.ground+' ground · '+p.cover+' cover · '+p.supply+' supply · '+forecast+extra+'</small>','quiet',false,idx(i));
  }).join('')+(rollSelected(r,rollSetIndices(r,false,practiceReserve)).choices?.length>1?ctl('impact','Choose number effect','primary'):''));
}
function linkGuide(recipe,r=runNow()){
  return recipe.ids.map(id=>rollCards[id].name).join(' + ')+'. '+(r?.bases&&recipe.key==='called'?'Multiply total damage by 1.5, then round down.':recipe.rule);
}
function nearLink(r,p){
  if(p.links.length||!r.b.rollsLeft||r.b.held.every(Boolean))return null;
  for(const recipe of rollLinks){
    const missing=recipe.ids.filter(id=>!p.faces.some(f=>f.id===id&&f.active));
    if(missing.length===1&&r.deck.includes(missing[0])){
      const compatible=p.faces.some((f,i)=>!r.b.held[i]&&(!r.bases||dieFaces(r,i).includes(missing[0]))&&(!recipe.ids.includes(f.id)||p.faces.some((g,j)=>j!==i&&f.id===g.id)));
      if(compatible)return {recipe,missing:missing[0]};
    }
  }
  return null;
}
function linkMath(l){
  const recipe=rollLinks.find(x=>x.key===l.key);
  return recipe.name+' · '+recipe.rule+' '+rollCards[recipe.source].name+' has '+l.base+' '+recipe.from+', earning +'+l.amount+' '+l.axis+'.';
}
function partnerNote(f,p){
  const has=id=>p.faces.some(x=>x.id===id&&x.active);
  if(f.id==='colors'&&p.damage&&f.active)return 'Two troop types activate ×1.25 damage after other bonuses.';
  if(f.id==='m1'&&f.crew&&has('rifle'))return 'Rifle section adds 1 damage to this weapon.';
  if(f.id==='scope'&&f.crew&&has('mark'))return 'Spotter call adds 3 of this ground.';
  if(f.id==='mark'&&f.active&&p.faces.some(x=>x.crew))return 'The crewed weapon adds 2 damage to this tactic.';
  if(f.id==='carbine'&&f.crew&&has('scout'))return 'Scouts add 1 of this ground.';
  if(f.id==='smoke'&&has('sapper'))return 'Engineers add 1 of this cover.';
  if(f.id==='cache'&&has('sapper'))return 'Engineers add the cover on this drop.';
  return '';
}
function setBonuses(p){
  return (p.links||[]).map(l=>'<p class="rdLinkNote"><b>✦ '+safe(l.name)+'</b><br>'+safe(p.damage&&l.key==='called'?damageLine(p)+' · modifiers round down.':linkMath(l).split(' · ')[1])+'</p>').join('')+
    p.combos.filter(s=>!(p.links||[]).some(l=>l.text===s)).map(s=>'<p>'+safe(s)+'</p>').join('');
}
function hqScreen(){
  const h=profile.hq;
  const tiles=rollTrainingOffers.filter(o=>!o.specialist).map(o=>{const t=rollTrainingInfo(profile,o.id);return ctl('training','<small>Permanent training</small><strong>'+t.name+'</strong><span>'+(t.price?t.price+' merits':'Trained')+'</span>','rdPick',false,idAttr(o.id));}).join('');
  return roomHead('Headquarters',h.runs+' operations · '+h.wins+' victories')+'<div class="rdHQGrid">'+tiles+
    ctl('faces','<small>Permanent training</small><strong>Train a face</strong><span>8 starter faces</span>','rdPick')+
    ctl('schools','<small>Shop unlocks</small><strong>Specialist schools</strong><span>Personnel &amp; vehicles</span>','rdPick')+
    ctl('regions','<small>Campaign map</small><strong>Operation</strong><span>'+safe(regions[profile.sector].name)+'</span>','rdPick')+'</div>'+
    '<footer class="rdRoomFoot"><b>'+h.marks+' merits</b>'+ctl('home','Title','quiet small')+ctl(activePhase(profile.diceRun)?'resume':'kit',activePhase(profile.diceRun)?'Resume operation':'Build dice','primary')+'</footer>';
}
function debriefDetail(r){
  if(!r.company)return '';
  const p=r.report;
  const places=Array.from({length:10},(_,i)=>'<i class="'+(i<r.won?'taken':'')+'"></i>').join('');
  const trail='<div class="routeStrip" aria-label="'+r.won+' of 10 positions captured">'+places+'</div>';
  if(r.phase!=='defeat'||!p||!r.lastTurn)return trail;
  const b=r.lastTurn.b;
  const close=p.endDef+' enemy defense left · '+Math.max(0,b.target-p.endGround)+' ground short';
  const reason=r.reason==='Time ran out'?'The turn limit ended the fight.':'The last enemy reply cost '+fmt(p.losses,'troop')+'.';
  return trail+'<p class="lossNote">'+safe(reason)+' '+safe(close)+'.</p>';
}
function endingScreen(r){
  const win=r.phase==='victory',h=profile.hq;
  if(drill&&practiceAgain==='positionDrill'&&positionBase&&r.report){
    const p=r.report,base=positionBase;
    const lost=p.losses?fmt(p.losses,'troop')+' lost':'All troops safe';
    const comparison=p.order?'Playing the same dice without an order would finish with '+base.endGround+'/'+base.target+' ground and '+fmt(base.endTroops,'troop')+'.':'Tap a position on the battlefield to see what changes before you play.';
    return roomHead('Your company','Practice · '+safe(r.b.name))+
      '<div class="rdEndBody lessonResult"><h2>'+safe(p.order?.name||'Played the roll')+'</h2><p class="lessonEquation">'+p.endGround+'/'+p.target+' ground · '+lost+'</p><p>'+damageLine(p)+' · '+p.cover+' cover · '+r.supply+' supply left</p><p>'+safe(comparison)+'</p></div>'+
      '<footer class="rdRoomFoot">'+ctl('leave','Leave practice','quiet')+ctl('positionDrill','Try the same roll','primary')+'</footer>';
  }
  if(drill&&practiceAgain==='tryRescue'&&r.report){
    const p=r.report;
    return roomHead('Alternate result','Practice · Final roll')+'<div class="rdEndBody lessonResult"><h2>'+safe(p.win?'Position captured':p.defeat||'Company survived')+'</h2><p class="lessonEquation">'+damageLine(p)+' · '+p.ground+' ground · '+p.cover+' cover</p><p>'+safe(p.win?'Your company took the position before the enemy could reply.':p.defeat?'This set still lost the fight.':fmt(p.endTroops,'troop')+' could take another turn.')+'</p><p>Your campaign ended with the original roll.</p></div><footer class="rdRoomFoot">'+ctl('leave','Leave practice','primary')+'</footer>';
  }
  if(drill&&['lesson','decision'].includes(practiceAgain)&&r.report){
    const decision=practiceAgain==='decision';
    const recap=decision?decisionRecap(r,decisionBefore):lessonRecap(r.report);
    return roomHead(decision?'Decision result':'First turn complete','Practice · Beach exit')+'<div class="rdEndBody lessonResult"><h2>'+safe(recap.title)+'</h2><p class="lessonEquation">'+safe(recap.equation)+'</p><p>'+safe(recap.detail)+'</p>'+(decision?'<p>'+safe(recap.comparison)+'</p>':r.report.win?'':ctl('lesson','Retry the guided roll','quiet small'))+'</div>'+
      '<footer class="rdRoomFoot">'+ctl('leave','Leave practice','quiet')+ctl('decision',decision?'Try another plan':'Try a field decision','quiet')+ctl('lessonCampaign',activePhase(profile.diceRun)?'Resume campaign':'Start campaign','primary')+'</footer>';
  }
  return roomHead(drill?(r.report?.win?'Position taken':'Practice result'):win?'Operation won':r.reason||'Operation ended',safe(regions[r.sector].name)+' · '+(drill?'Practice':'Debrief'))+
    '<div class="rdEndBody"><span class="rdKicker">'+(win?'Region secured':safe(r.b.name))+'</span><h2>'+r.won+' / 10 positions</h2>'+debriefDetail(r)+'<p>'+(drill?'Practice leaves your campaign save intact.':'Earned '+r.score+' merits. Headquarters balance is '+h.marks+'.')+'</p>'+
    (r.report?'<p><b>'+(r.report.impact?safe(r.report.impact.name)+' · ':r.report.damage?.called>1?'Called shot · ':'')+damageLine(r.report)+'</b> · '+r.report.ground+' ground · '+r.report.cover+' cover · '+r.report.endTroops+' troops left</p>':'')+'</div>'+
    '<footer class="rdRoomFoot">'+(drill?ctl('leave','Leave practice','quiet')+ctl(practiceAgain,'Practice again','primary'):ctl('hq','Headquarters','primary')+lastRollButton(r)+ctl('kit','New operation','quiet'))+'</footer>';
}
function drawScreen(){
  const r=runNow();
  const stage=view==='run'&&r?(drill&&receipt==='finished'?'end':r.phase):view;
  const kind=stage==='home'?'titleLaunch':stage==='battle'?'arena':'warroom';
  root.className='diceGame '+kind+' rd-'+stage;
  const active=document.activeElement,focus=active?.dataset.do,number=active?.dataset.n,choice=active?.dataset.id;
  const guide=stage==='battle'&&drill?(receipt==='lesson'?lessonGuide(r,rollPreview(r)):receipt==='decision'?decisionGuide(r,rollPreview(r)):null):null;
  if(guide)root.dataset.lessonStep=guide.key;else delete root.dataset.lessonStep;
  root.innerHTML=damageTerm(stage==='battle'?fieldScreen(r,guide):stage==='shop'?shopScreen(r):stage==='operationMap'&&r?operationMapScreen(r,mapPosition,mapReturn==='run'?(r.phase==='shop'?'Back to shop':'Back to battle'):'Back'):stage==='kit'?kitScreen():stage==='hq'?hqScreen():['defeat','victory','end'].includes(stage)?endingScreen(r):titleScreen());
  if(stage==='battle')markFieldRunner(root.querySelector('.rfWorld'));
  if(guide){
    const target=root.querySelector('[data-do="'+guide.action+'"]'+(guide.die===undefined?'':'[data-n="'+guide.die+'"]'));
    target?.setAttribute('data-lesson-target','');
    const caption=root.querySelector('.rfCaption');caption.classList.add('lessonCaption');
    caption.querySelector('strong').textContent='Field guide';
    caption.querySelector('span').textContent=guide.detail;
    caption.id='lessonHint';target?.setAttribute('aria-describedby',caption.id);
  }
  if(focus&&!sheet.open)[...root.querySelectorAll('[data-do]')].find(el=>el.dataset.do===focus&&el.dataset.n===number&&el.dataset.id===choice)?.focus({preventScroll:true});
}
function animateRoll(changed){
  const r=runNow(),field=root.querySelector('.rfWorld');
  const loose=[];
  root.querySelectorAll('.rdDie').forEach((el,n)=>{
    if(changed&&!changed[n])return;
    el.classList.add('rolling');loose.push(n);
    setTimeout(()=>el.classList.remove('rolling'),700+n*24);
  });
  if(!r?.bases||!field||!loose.length)return;
  enterFieldRoll(field,loose);
  const layer=document.createElement('div');layer.className='throwLayer';layer.setAttribute('aria-hidden','true');
  layer.innerHTML=loose.map((i,n)=>'<div class="throwDie" style="--order:'+n+';--offset:'+(n%2?-1:1)+'"><i class="throwShadow"></i>'+cubeModel(dieFaces(r,i),r.b.sides[i],dieBases[r.bases[i]].color)+'</div>').join('');
  field.append(layer);setTimeout(()=>layer.remove(),1050);
}
function signalHeldDie(run,slot){
  const indices=rollSetIndices(run,false,fourDrill()?practiceReserve:null);
  const index=indices.indexOf(slot),id=run.b.slots[slot],name=rollCards[id].name;
  const field=root.querySelector('.rfWorld'),caption=root.querySelector('.rfCaption:not(.lessonCaption)');
  if(!field||!caption||index<0)return;
  const item=field.querySelector('.rfFriend[data-face-index="'+index+'"]');
  const carrier=item?.getAttribute('data-carrier');
  const target=carrier==null?item:field.querySelector('.rfFriend[data-face-index="'+carrier+'"]');
  target?.classList.add('rfHoldCue');
  const held=run.b.held[slot];
  const [title,detail]=caption.children,previous=[title.textContent,detail.textContent];
  title.textContent=held?'Held · '+name:'Released · '+name;
  detail.textContent=held&&carrier!=null?rollCards[run.b.slots[indices[Number(carrier)]]].name+' carries this die.':held?'Stays on this face if you reroll.':'Can change on the next roll.';
  setTimeout(()=>{
    target?.classList.remove('rfHoldCue');
    if(caption.isConnected&&!lockedUI){title.textContent=previous[0];detail.textContent=previous[1];}
  },1300);
}
function rosterSheet(deck,ranks={}){
  const counts={};for(const id of deck)counts[id]=(counts[id]||0)+1;
  openSheet('Roster odds','<p>Each loose die rolls independently from these '+deck.length+' entries. Held dice keep their face. The same face can appear several times.</p>'+
    Object.entries(counts).map(([id,n])=>{const c=rollCards[id];return '<div class="rdRule">'+badge(c.family)+' <b>'+c.name+'</b> · '+n+'/'+deck.length+' ('+Math.round(n/deck.length*100)+'%)'+(ranks[id]?' · rank '+(ranks[id]+1):'')+'<p>'+c.rule+'</p></div>';}).join(''),'roster');
}
function impactSheet(r){
  const indices=rollSetIndices(r,false,fourDrill()?practiceReserve:null),slots=indices.map(i=>r.b.slots[i]);
  const preview=rollSelected(r,indices);
  const guided=!!drill&&receipt==='lesson',showExample=guided&&preview.choices.some(o=>o.key==='carbine');
  openSheet('Choose one number effect',(showExample?'<p><b>Goal · 8 ground.</b> Your Scouts carry the carbine. Which choice doubles its ground and prevents the enemy reply?</p>':'<p>Your symbols act in every option. Compare the projected damage, ground and troop losses.</p>')+
    (preview.choices||[]).map(option=>{
      const p=rollPreview(r,slots,indices.indexOf(r.b.prefer),option.key);
      const outcome=p.win?'Capture before enemy reply':p.defeat||(p.losses?fmt(p.losses,'troop')+' lost':'Troops safe');
      return ctl('power',(preview.impact.key===option.key?'✓ ':'')+safe(option.name)+'<br><small>'+p.hits+' damage · '+p.ground+' ground · '+p.cover+' cover · '+outcome+'</small>','quiet',false,idAttr(option.key)+(showExample&&option.key==='carbine'?' data-lesson-target':''));
    }).join('')+ctl('plan','See symbol and crew details','quiet'));
}
function planSheet(r){
  const b=r.b,p=rollPreview(r),kept=b.held.filter(Boolean).length;
  const crewChoices=p.idle&&p.faces.some(f=>f.family==='weapon'&&f.crew)?'<p>Choose which weapon gets the first available troop.</p><div class="rdInline">'+p.faces.map((f,i)=>f.family==='weapon'?ctl('crew',(b.prefer===i?'✓ ':'')+f.name+' · die '+(i+1),'quiet small',false,idx(i)):'').join('')+'</div>':'';
  const near=nearLink(r,p);
  const sub=p.faces.map(f=>'<p>'+badge(f.family)+' <b>'+f.name+'</b> · '+safe(f.family==='number'?numberHint(r,f,p):explainFace(f)||'No effect this roll')+'<br><small>'+safe(partnerNote(f,p)||rollCards[f.id].rule)+'</small></p>').join('');
  openSheet('Your set',carriedItem(r,p)+(r.company?'<p><b>'+companies[r.company].bonus+'</b> · '+(p.specialty?safe(p.specialty.text):companies[r.company].rule)+'</p>':'')+(p.choices?.length>1?ctl('impact','Choose number effect','primary'):'')+(crewOdds(r)?'<p>'+safe(crewOdds(r))+'</p>':'')+'<p><b>'+damageLine(p)+' · '+p.ground+' ground · '+p.cover+' cover</b> '+(p.supply?'· '+p.supply+' supply':'')+'</p>'+
    (p.combos.length?setBonuses(p):'<p>Pairs and triples score extra when the faces work. A troop, a crewed weapon and a working tactic add 2 ground and 1 cover.</p>')+(near?'<p><b>One face away · '+safe(near.recipe.name)+'</b><br>Look for '+safe(rollCards[near.missing].name)+'. '+safe(near.recipe.key==='called'&&r.bases?'Multiply total damage by 1.5.':near.recipe.rule)+'</p>':'')+crewChoices+
    (kept>0&&kept<r.width?ctl('heldPreview','Compare held dice only ('+kept+')','quiet'):'')+sub+ctl('linkBook','See all three combinations','quiet'),'plan');
}
function fitFaceSheet(r,i){
  const o=r.offers[i],c=depotOffer(r,i);
  const unavailable=o.sold||r.supply<o.price;
  openSheet(c.title,'<p>'+safe(c.rule)+'</p><p><b>'+o.price+' supply</b> · Wallet '+r.supply+(unavailable?'':' → '+(r.supply-o.price))+'</p>'+
    (unavailable?'<p>'+safe(c.reason)+'</p>':'<p>Choose the die to refit. You replace one of its six sides.</p>'+r.bases.map((id,n)=>ctl('fitDie','Die '+(n+1)+' · '+dieBases[id].name+'<br><small>'+faceCounts(dieFaces(r,n))+'</small>','quiet',dieFaces(r,n).every(face=>face===o.id),idx(n))).join('')));
}
function fitSideSheet(r,i,die){
  const o=r.offers[i];if(!o||o.kind!=='face'||!r.bases[die])return;
  const faces=dieFaces(r,die);
  openSheet('Refit die '+(die+1)+' · '+dieBases[r.bases[die]].name,'<p>Fit <b>'+rollCards[o.id].name+'</b> for '+o.price+' supply. Wallet '+r.supply+' → '+(r.supply-o.price)+'. Choose the side to replace.</p>'+
    [...new Set(faces)].filter(id=>id!==o.id).map(id=>{
      const index=die*6+faces.indexOf(id);
      const changed={...r,deck:r.deck.slice()};changed.deck[index]=o.id;
      const gained=rollLinks.find(l=>!recipeFits(r,l.ids)&&recipeFits(changed,l.ids));
      const lost=rollLinks.find(l=>recipeFits(r,l.ids)&&!recipeFits(changed,l.ids));
      const consequence=(gained?' Unlocks '+gained.name+'.':'')+(lost?' Loses '+lost.name+'.':'');
      return ctl('fitSide','Replace '+rollCards[id].name+' · '+o.price+' supply<br><small>'+sideChange(r,index,o.id)+refitOdds(r,index,o.id)+consequence+'</small>','quiet',!!rollBuyReason(r,i,index),idx(index));
    }).join('')+ctl('offer','Back to dice','quiet',false,idx(i)));
}
function offerSheet(r,i){
  const o=r.offers[i];if(!o)return;
  shopChoice=i;const c=depotOffer(r,i),reason=rollBuyReason(r,i),swaps=[...new Set(r.deck)].filter(id=>id!==o.id);
  const full=r.deck.length>=14,canSwap=o.kind==='face'&&!o.sold&&r.supply>=o.price&&swaps.length>0;
  const balance=o.sold?'Purchased · '+r.supply+' supply left':r.supply>=o.price?'Wallet '+r.supply+' → '+(r.supply-o.price)+' supply':'Wallet '+r.supply+' · need '+(o.price-r.supply)+' more';
  openSheet(c.title,'<p><b>'+safe(c.tag)+' · '+o.price+' supply</b><br>'+balance+'</p><p>'+safe(c.rule)+'</p>'+
    (o.kind==='face'&&!full&&!o.sold?'<p><b>Add a copy</b> · '+safe(shopOdds(r,o.id).text)+'</p>':'')+
    (c.rankLink?'<p class="rdLinkNote">✦ '+safe(c.rankLink)+'</p>':'')+
    (c.partner?'<p class="rdLinkNote"><b>✦ '+safe(c.partner.name)+'</b> · '+safe(linkGuide(c.partner))+'</p>':'')+
    ctl('buy',o.sold?'Purchased':reason||(o.kind==='face'?'Add to roster':'Buy')+' · '+o.price+' supply','primary',!!reason,idx(i))+
    (canSwap?'<label class="rdSwap">'+(full?'Roster full. Swap one face.':'Or swap one face.')+'<select id="rdReplace">'+swaps.map(id=>'<option value="'+r.deck.indexOf(id)+'">'+rollCards[id].name+'</option>').join('')+'</select></label><p id="rdSwapOdds">'+safe(shopOdds(r,o.id,r.deck.indexOf(swaps[0])).text)+'</p>'+ctl('swap','Swap · '+o.price+' supply','quiet',false,idx(i)):''));

}
document.addEventListener('change',e=>{
  if(e.target.id!=='rdReplace')return;
  const r=runNow(),o=r?.offers?.[shopChoice],out=document.querySelector('#rdSwapOdds');
  if(o&&out){out.textContent=shopOdds(r,o.id,Number(e.target.value)).text;fitSheet();}
});
function briefSheet(r){
  const b=r.b,e=b.enemy,o=rivalAt(r);
  openSheet(b.name,'<p><b>Win by turn '+b.limit+'.</b> Reduce defense to 0 or take '+b.target+' ground. Keep at least one troop alive.</p>'+
    '<p>'+safe(e.name)+' threatens '+fmt(e.loss,'troop')+'. One cover blocks one loss. A capture ends the battle before the enemy replies.</p>'+
    '<p><b>'+safe(b.terrain)+'</b> · '+safe(b.rule)+(b.boss?' '+safe(b.variant?.note):'')+'</p>'+
    (o?'<p>'+safe(o.name)+' · Get '+safe(rivalGoal(o))+' together by turn 2 to capture him for 2 supply. If he escapes, he '+safe(o.escape)+'.</p>':'')+
    (r.step>0&&!b.boss?'<p>Optional · '+safe(missions[r.route[r.step].mission].name)+'. '+safe(missions[r.route[r.step].mission].text.replace('deployed','in the set'))+'</p>':'')+
    ctl('roster',r.bases?'Inspect die sides':'View roster odds','quiet')+ctl('last','Last turn','quiet',!r.report));
}
function trainingSheet(id){const t=rollTrainingInfo(profile,id);if(!t)return;
  openSheet(t.name,'<p>'+safe(t.rule)+'</p><p>'+profile.hq.marks+' merits available.</p>'+ctl('train',t.lock||'Train · '+t.price+' merits','primary',!!t.lock,idAttr(id)));
}
function showMenu(){
  const r=profile.diceRun;
  openSheet('Command menu',(activePhase(r)&&!drill?ctl('operationMap','Operation map','primary'):'')+ctl('restart','Restart from scratch','danger')+ctl('home','Title screen','quiet')+ctl('hq','Headquarters','quiet')+ctl('help','How to play','quiet')+ctl('positionDrill','Practice · choose your position','quiet')+ctl('comboDrill','Practice · Called shot ×1.5','quiet')+ctl('bossDrill','Practice · stop the barrage','quiet')+ctl('trial','Practice · roll five, play four','quiet')+ctl('backup','Copy or restore save','quiet')+(runNow()?.report?ctl('last','Last set and bonuses','quiet'):'')+
    (activePhase(r)?ctl('retire','End dice operation','quiet'):'')+'<a class="btn quiet" href="card-front.html">'+(activePhase(profile.r)?'Resume card campaign':'Earlier card campaign')+'</a>');
}
function backupSheet(){
  openSheet('Campaign backup','<p>Copy your campaign into Notes, or paste a backup here to restore it.</p><textarea id="rdBackup" aria-label="Campaign backup" spellcheck="false"></textarea>'+
    '<div class="rdInline">'+ctl('copy','Copy save','primary')+ctl('restore','Restore save','quiet')+'</div>');
  document.querySelector('#rdBackup').value=JSON.stringify(profile);
}
function newSeed(){const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0];}
function go(where){shut();view=where;drawScreen();}
async function submit(onlyHeld){
  const r=runNow();if(!r||r.phase!=='battle'||lockedUI)return;
  const oldScene=root.querySelector('.rollField');oldScene?.querySelector('.throwLayer')?.remove();const before=structuredClone(r);
  const reserve=fourDrill()?practiceReserve:null,submitted=rollSetIndices(r,onlyHeld,reserve);
  const p=rollCommit(r,onlyHeld,reserve);if(!p)return;
  if(drill&&receipt==='decision')decisionBefore=before;
  if(drill&&receipt==='position')positionBase=rollSelected(before,submitted,null);
  lockedUI=true;shut();root.querySelectorAll('[data-do]').forEach(btn=>btn.disabled=true);
  if(!drill){rollSettle(profile,r);persistGame();}
  try{
    root.classList.add('rdResolving');
    const updateScore=mountTurnTally(root.querySelector('.rdBattleFoot'),p);
    const updateMeters=mountFieldMeters(root,before,p);
    if(!conflict)await playRollField(oldScene,before,p,beat=>{
      updateMeters(beat,updateScore(beat));
      root.querySelectorAll('.rdDie').forEach((el,i)=>el.classList.toggle('acting',(beat.kind==='face'&&i===submitted[beat.index])||((beat.kind==='link'||beat.kind==='order')&&beat.members.some(n=>submitted[n]===i))));
    });
  }finally{
    lockedUI=false;const lessonDone=!!drill&&['lesson','decision','rescue','position'].includes(receipt);if(drill&&(p.win||p.defeat||lessonDone))receipt='finished';
    drawScreen();if(!conflict&&!p.win&&!p.defeat&&!lessonDone)animateRoll();if(!conflict&&!lessonDone)notify(p.win?'Position taken · '+(drill?'practice complete':'+'+r.lastPay+' supply'):p.defeat?p.defeat:'Enemy replied · '+p.losses+' lost. New roll.');conflict=false;
  }
}
function lessonGoal(){
  const guide=lessonGuide(drill,rollPreview(drill));
  openSheet('Take the beach exit','<p><b>Earn 8 ground or deal 15 damage.</b> Either captures the exit before the enemy can reply. If you fall short this turn, one troop is at risk.</p><p>You get two rolls. <b>'+safe(guide.cue)+'.</b> '+safe(guide.detail)+'</p>'+ctl('close','Try the turn','primary'));
}
function fieldDecision(){
  if(!drill)drillFrom=view;
  decisionBefore=null;practiceAgain='decision';receipt='decision';drill=startDecision(newSeed());go('run');animateRoll();
  const c=decisionChoices(drill);
  openSheet('What is the exit worth?','<p>You need <b>'+c.target+' ground</b>. Smoke covers all three threatened troops. You have <b>'+drill.supply+' supply</b> to take into the shop.</p>'+
    ctl('decisionKeep','Keep the opening roll<br><small>'+c.opening.hits+' damage · '+c.opening.ground+' ground · no losses.</small>','quiet')+
    ctl('decisionRisk','Hold three and risk the Garand<br><small>'+c.winFaces+'/6 capture · '+c.sameFaces+'/6 stay safe · '+c.lossFaces+'/6 lose one troop.</small>','quiet')+
    ctl('decisionOrder','Inspect a paid turn<br><small>2 supply turns the Garand into a carbine. Covered advance takes the exit.</small>','quiet'),'decision');
}
function practice(replay=false,lesson=false){
  if(!drill)drillFrom=view;
  drill=lesson?startMixedCompany(freshHQ(),0,lessonSeed):replay&&profile.diceRun?.lastTurn?structuredClone(profile.diceRun.lastTurn):startMixedCompany(profile.hq,0,newSeed(),profile.diceTraining,activeKit());
  practiceAgain=lesson?'lesson':replay?'replay':'practice';receipt=lesson?'lesson':'';go('run');if(!replay)animateRoll();
  if(lesson)lessonGoal();
}
function openPositionPractice(){
  if(!drill)drillFrom=view;
  positionBase=null;practiceAgain='positionDrill';receipt='position';drill=startFieldCompany(freshHQ(),0,54);go('run');animateRoll();
}
function practiceCalledShot(){
  if(!drill)drillFrom=view;
  practiceAgain='comboDrill';receipt='';drill=startFieldCompany(freshHQ(),0,1);go('run');animateRoll();
}
function practiceBarrage(){
  if(!drill)drillFrom=view;
  practiceAgain='bossDrill';receipt='';drill=barragePractice();go('run');animateRoll();
}
async function onAction(event){
  const el=event.target.closest('[data-do]');if(!el||el.disabled||lockedUI)return;
  const a=el.dataset.do,i=Number(el.dataset.n),id=el.dataset.id,r=runNow();
  if(a==='close'){shut();return;}if(a==='menu'){showMenu();return;}
  if(a==='operationMap'&&activePhase(r)&&!drill){mapReturn=view;mapPosition=mapFrontier(r);go('operationMap');return;}
  if(a==='mapPosition'&&view==='operationMap'&&Number.isInteger(i)&&i>=0&&i<10){mapPosition=i;drawScreen();return;}
  if(a==='mapBack'&&view==='operationMap'){go(mapReturn);return;}
  if(a==='reviewRoll'&&!drill&&r?.phase==='defeat'&&r.lastTurn){
    const review=lastRollReview(r);if(!review)return;
    openSheet(review.title,'<p>'+safe(review.text)+'</p>'+(review.choice?ctl('tryRescue','Practice this play','primary'):'')+ctl('replay','Replay original roll','quiet'));return;
  }
  if(a==='tryRescue'&&!drill&&r?.phase==='defeat'){
    const prepared=rescueReplay(r);if(prepared){drillFrom=view;drill=prepared;practiceAgain='tryRescue';receipt='rescue';go('run');notify('Practice · play the dice to see the outcome');}return;
  }
  if(a==='restart'){
    openSheet('Restart from scratch?','<p>Erase this device’s Western Front campaign, merits, training, unlocks and run history. You’ll choose four starting dice for Normandy.</p>'+ctl('close','Keep my campaign','quiet')+ctl('freshStart','Erase progress &amp; start fresh','danger'));return;
  }
  if(a==='freshStart'){
    try{const fresh=restartCampaign(localStorage,journal);profile=fresh.data;journal=fresh.raw;}
    catch(e){if(e.message.includes('Another tab')){const current=load(localStorage);profile=current.data;journal=current.raw;drill=null;go('home');}
      notify(e.message.includes('Another tab')?'Save changed in another tab. Review before restarting.':'Could not save the fresh campaign.');return;}
    drill=null;receipt='';shopChoice=-1;shelfPage=0;editingBase=0;practiceReserve=4;go('kit');notify('Fresh campaign · Normandy');return;
  }
  if(a==='lessonCampaign'&&drill&&['lesson','decision'].includes(practiceAgain)){drill=null;receipt='';go(activePhase(profile.diceRun)?'run':'kit');return;}
  if(a==='leave'){drill=null;receipt='';go(drillFrom);return;}
  if(a==='home'||a==='hq'){drill=null;go(a);return;}
  if(a==='resume'){drill=null;go('run');return;}
  if(a==='kit'){if(activePhase(profile.diceRun)){go('run');return;}drill=null;go('kit');return;}
  if(a==='company'&&view==='kit'){companySheet();return;}
  if(a==='chooseCompany'&&view==='kit'&&Object.hasOwn(companies,id)){
    profile.company=id;profile.dieLoadout=[...companies[id].bases];if(!persistGame()){shut();drawScreen();return;}
    shut();drawScreen();notify(companies[id].name+' ready');return;
  }
  if(a==='baseSlot'&&i>=0&&i<activeKit().length){editingBase=i;
    openSheet('Choose base · die '+(i+1),Object.entries(dieBases).map(([key,base])=>ctl('basePick','<b>'+base.name+(baseKit()[i]===key?' ✓':'')+'</b><br><small>'+faceCounts(baseSides(key,true))+'</small>','quiet',key==='numbers'&&activeKit().some((v,n)=>v==='numbers'&&n!==i),idAttr(key))).join(''));return;}
  if(a==='basePick'&&Object.hasOwn(dieBases,id)&&!(id==='numbers'&&activeKit().some((v,n)=>v==='numbers'&&n!==editingBase))){profile.dieLoadout=[...baseKit()];profile.dieLoadout[editingBase]=id;persistGame();shut();drawScreen();notify('Die '+(editingBase+1)+' · '+dieBases[id].name);return;}
  if(a==='kitOdds'){const bases=activeKit();diceSheet({bases,deck:bases.flatMap(id=>baseSides(id,true))});return;}
  if(a==='deploy'){if(!activePhase(profile.diceRun)){if(!viableCompany(activeKit())){companySheet();return;}profile.diceRun=startFieldCompany(profile.hq,profile.sector,newSeed(),profile.diceTraining,chosenCompany(),activeKit());if(!persistGame()){drawScreen();return;}}go('run');animateRoll();return;}
  if(a==='trial'){
    if(!drill)drillFrom=view;
    practiceAgain='trial';practiceReserve=4;receipt='four';drill=startMixedCompany(freshHQ(),0,newSeed(),{slot:1},baseKit());go('run');
    openSheet('Roll five, play four','<p>Four dice score. The fifth starts in reserve. Tap <b>Choose four</b> to compare outcomes and switch the reserve die. Hold and reroll as usual. This practice fight uses a separate roster.</p>'+ctl('close','Start practice','primary'));return;
  }
  if(a==='decision'){fieldDecision();return;}
  if(drill&&receipt==='decision'&&sheetName==='decision'){
    if(a==='decisionOrder'){turnSheet(r);return;}
    if(a==='decisionKeep'){shut();notify('Opening kept · tap Play dice to resolve');return;}
    if(a==='decisionRisk'){
      r.b.held.forEach((held,n)=>{if(held!==(n!==1))rollKeep(r,n);});
      shut();drawScreen();notify('Three held · tap Reroll 1 to risk the Garand');return;
    }
  }
  if(a==='practice'||a==='replay'||a==='lesson'){practice(a==='replay',a==='lesson');return;}
  if(a==='help'){
    openSheet('How to play','<p><b>Win the position.</b> Break all enemy defense with damage or fill the ground meter. Capture before the turn limit and the enemy gets no reply.</p>'+
      '<p><b>Choose a position.</b> When your roll allows it, tap a battlefield sign to preview a different move. The order costs 1 supply when you play. Tap the sign again to cancel.</p>'+
      '<p><b>Keep what works.</b> Tap dice to hold them, then reroll the others once. A troop crews one weapon. Smoke and supplies can work alone.</p>'+
      '<p><b>Choose your number effect.</b> Your highest number adds damage to an attack. Matching numbers double or triple a symbol. Three consecutive numbers double symbol ground and cover.</p>'+
      '<p><b>Read the reply.</b> Each cover saves one threatened troop. Spend supply during this run. Spend earned merits at headquarters between runs.</p>'+
      ctl('lesson','Play the guided roll','primary')+ctl('decision','Try a field decision','quiet')+ctl('linkBook','Symbol combinations','quiet'));return;}
  if(a==='backup'){backupSheet();return;}
  if(a==='copy'){const box=document.querySelector('#rdBackup');try{await navigator.clipboard.writeText(box.value);notify('Campaign copied');}catch{box.focus();box.select();notify('Save selected · use Copy');}return;}
  if(a==='restore'){const restored=decode(document.querySelector('#rdBackup').value);if(!restored){notify('This backup could not be read');return;}
    openSheet('Restore this save?','<p>Replace this device’s campaign with the backup containing '+restored.hq.marks+' merits and '+restored.hq.runs+' completed runs?</p>'+ctl('close','Keep current save','quiet')+'<button id="rdConfirm" class="primary">Restore campaign</button>');
    document.querySelector('#rdConfirm').onclick=()=>{profile=restored;persistGame();drill=null;go('home');notify('Campaign restored');};return;}
  if(a==='retire'){openSheet('End this operation?','<p>Bank earned merits and dismiss the run roster and supply.</p>'+ctl('close','Keep playing','quiet')+ctl('end','End operation','danger'));return;}
  if(a==='end'&&activePhase(profile.diceRun)){const live=profile.diceRun;live.phase='defeat';live.reason='Company recalled';rollSettle(profile,live);persistGame();go('run');return;}
  if(a==='schools'){openSheet('Specialist schools',rollTrainingOffers.filter(o=>o.specialist).map(o=>ctl('training',o.name+' · '+(profile.hq.ranks[o.id]?'Trained':o.prices[0]+' merits'),'quiet',false,idAttr(o.id))).join(''));return;}
  if(a==='faces'){openSheet('Train a starter face',Object.values(rollChoices).flat().map(k=>ctl('training',rollCards[k].name+' · '+(profile.diceTraining?.faces?.[k]?'Trained':'8 merits'),'quiet',false,idAttr(k))).join(''));return;}
  if(a==='training'){trainingSheet(id);return;}
  if(a==='train'&&rollTrain(profile,id)){persistGame();shut();drawScreen();notify('Permanent training purchased');return;}
  if(a==='regions'){openSheet('Choose operation',regions.map((reg,n)=>ctl('sector',reg.name+(n===profile.sector?' · Selected':n&&!profile.hq.cleared.includes(n-1)?' · Locked':''),'quiet',!!(n&&!profile.hq.cleared.includes(n-1))||activePhase(profile.diceRun),idx(n))).join(''));return;}
  if(a==='sector'&&regions[i]&&(!i||profile.hq.cleared.includes(i-1))&&!activePhase(profile.diceRun)){profile.sector=i;persistGame();shut();drawScreen();return;}
  if(a==='positionDrill'){openPositionPractice();return;}
  if(a==='comboDrill'){practiceCalledShot();return;}
  if(a==='bossDrill'){practiceBarrage();return;}
  if(!r)return;
  if(a==='orders'&&r.company&&r.phase==='battle'){
    if(!r.b.turned&&r.supply>=2)turnSheet(r);else ordersSheet(r);return;
  }
  if(a==='companyIntel'&&r.company&&r.phase==='battle'){ordersSheet(r);return;}
  if(a==='inspectDie'&&(r.company||drill&&receipt==='lesson')&&r.phase==='battle'&&Number.isInteger(i)&&r.b.slots[i]){
    const p=rollPreview(r),f=p.faces[i],c=rollCards[f.id];
    openSheet(c.name,'<p>'+badge(c.family)+' <b>'+safe(f.family==='number'?numberHint(r,f,p):explainFace(f)||'Inactive this turn')+'</b></p>'+
      '<p>'+safe(partnerNote(f,p)||c.rule)+'</p><p>Die '+(i+1)+' · '+faceCounts(dieFaces(r,i))+'</p>'+(r.company?ctl('orders','Field orders','quiet'):''));return;
  }
  if(a==='turnList'&&r.company&&r.phase==='battle'&&!r.b.turned&&r.supply>=2){turnSheet(r);return;}
  if(a==='turnDie'&&r.company&&r.phase==='battle'){
    const p=previewTurn(r,i);
    if(p&&turnDie(r,i)){r.b.power=p.impact?.key||'high';saveCurrent();shut();drawScreen();animateRoll(r.b.slots.map((_,n)=>n===i));notify(rollCards[r.b.slots[i]].name+' held · '+r.supply+' supply left');}return;
  }
  if(a==='scouting'&&r.phase==='shop'){scoutingSheet(r);return;}
  if(a==='reserve'&&fourDrill()){reserveSheet(r);return;}
  if(a==='bench'&&fourDrill()&&rollSetIndices(r,false,i).length===4){practiceReserve=i;shut();drawScreen();notify(rollCards[r.b.slots[i]].name+' in reserve');return;}
  if(a==='roster'){if(r.bases)diceSheet(r);else rosterSheet(r.deck,r.rank);return;}if(a==='brief'){if(drill&&receipt==='lesson')lessonGoal();else briefSheet(r);return;}
  if(a==='last'&&r.report){const p=r.report;openSheet('Last turn','<p><b>'+damageLine(p)+'</b></p>'+p.faces.map(f=>'<p><b>'+safe(rollCards[f.id].name)+'</b> · '+safe(explainFace(f)||'No effect')+' '+safe(partnerNote(f,p))+'</p>').join('')+setBonuses(p)+'<p>'+p.losses+' troops lost · '+p.endTroops+' left.</p>');return;}
  if(a==='aimSheet'&&barrageTurn(r)){
    const forecast=aim=>rollPreview({...r,b:{...r.b,aimBattery:aim}});
    const direct=forecast(false),interrupt=forecast(true);
    const result=p=>p.hits+' damage · '+p.ground+' ground · '+outcomeText(p);
    openSheet('Choose your target','<p>The barrage threatens <b>3 extra troops</b> this turn. Divert 4 damage to stop it. The ordinary enemy reply still happens unless you capture.</p>'+
      ctl('aimLine','Attack the position<br><small>'+safe(result(direct))+'</small>','quiet')+
      ctl('aimGuns','Interrupt the barrage<br><small>'+safe(interrupt.interrupted?result(interrupt):'Roll at least 4 damage to interrupt')+'</small>','quiet',!interrupt.interrupted));
    return;
  }
  if((a==='aimLine'||a==='aimGuns')&&barrageTurn(r)){
    r.b.aimBattery=a==='aimGuns';saveCurrent();shut();drawScreen();notify(r.b.aimBattery?'Battery targeted · play dice to confirm':'Position targeted');return;
  }
  if(a==='keep'&&rollKeep(r,i)){saveCurrent();drawScreen();signalHeldDie(r,i);return;}
  if(a==='reroll'){const changed=r.b.held.map(k=>!k);if(rollAgain(r)){saveCurrent();drawScreen();animateRoll(changed);if(drill&&receipt==='lesson'&&rollPreview(r).choices?.length>1){notify('Choose effect to compare outcomes');return;}notify('Rolled '+fmt(changed.filter(Boolean).length,'die').replace('dies','dice'));}return;}
  if(a==='crew'&&rollSetCrew(r,i)){saveCurrent();drawScreen();planSheet(r);return;}
  if(a==='impact'&&r.phase==='battle'){impactSheet(r);return;}
  if(a==='power'&&r.phase==='battle'){
    const p=rollSelected(r,rollSetIndices(r,false,fourDrill()?practiceReserve:null));
    const pick=p.choices?.find(o=>o.key===id);
    if(pick){r.b.power=pick.key;saveCurrent();shut();drawScreen();notify(pick.name);}return;
  }
  if(a==='fieldOrder'&&r.phase==='battle'){
    const indices=rollSetIndices(r,false,fourDrill()?practiceReserve:null);
    const options=positionForecast(r,indices).fieldChoices;
    const choice=options.find(o=>o.key===id);
    if(!choice)return;
    if(r.b.order===id)delete r.b.order;else r.b.order=id;
    saveCurrent();shut();drawScreen();
    return;
  }
  if(a==='forecast'&&r.phase==='battle'){
    const p=positionForecast(r,rollSetIndices(r,false,fourDrill()?practiceReserve:null));
    const struck=Math.max(0,p.beforeDef-p.hits),advanced=Math.min(p.target,p.beforeGround+p.ground);
    const blocked=Math.min(p.cover,p.enemy.loss);
    openSheet('If you play now','<p><b>Your dice deal '+p.hits+' damage.</b> '+damageLine(p)+'. Enemy defense goes from '+p.beforeDef+' to '+struck+'.</p>'+
      '<p><b>You gain '+(advanced-p.beforeGround)+' ground.</b> You reach '+advanced+' of '+p.target+' needed.</p>'+
      (p.win?'<p><b>Position captured.</b> The enemy gets no reply.</p>':
        '<p><b>'+safe(p.enemy.name)+'</b> threatens '+fmt(p.enemy.loss,'troop')+'. Cover protects '+blocked+'.'+(p.heal?' You recover '+fmt(p.heal,'troop')+' before the reply.':'')+' You finish with '+fmt(p.endTroops,'troop')+'.</p>'+
        (p.repair?'<p>Enemy repairs restore '+p.repair+' defense.</p>':'')+
        (p.retreat?'<p>The enemy takes back '+p.retreat+' ground.</p>':'')+
        (p.defeat?'<p><b>'+safe(p.defeat)+'. The operation ends.</b></p>':''))+
      p.fieldChoices.map(o=>ctl('fieldOrder',(o.key===p.order?.key?'Cancel ':'')+safe(o.name)+' · '+o.cost+' supply<br><small>'+safe(o.detail)+' '+safe(o.outcome)+'</small>','quiet',false,idAttr(o.key))).join('')+
      ctl('close','Back to my dice','primary'));return;
  }
  if(a==='plan'){planSheet(r);return;}
  if(a==='heldPreview'){
    const kept=rollSetIndices(r,true,fourDrill()?practiceReserve:null),p=rollSelected(r,kept);
    const order=p.order?'<p>'+safe(p.order.name)+' costs '+p.order.cost+' supply.</p>':'';
    openSheet('Play held dice only','<p>'+p.hits+' damage · '+p.ground+' ground · '+p.cover+' cover · '+p.supply+' supply.</p><p>'+safe(outcomeText(p))+'</p>'+order+
      ctl('heldPlay','Play '+kept.length+' held','primary',!kept.length)+ctl('plan','Back to full set','quiet'));return;
  }
  if(a==='play'||a==='heldPlay'){await submit(a==='heldPlay');return;}
  if(a==='linkBook'){openSheet('Named combinations','<p>Play all three faces together. The weapon needs a free troop. Each named bonus scores once per set, on top of the normal effects.</p>'+rollLinks.map(l=>'<p><b>'+safe(l.name)+'</b><br>'+safe(linkGuide(l))+'</p>').join(''));return;}
  if(a==='shelfPrev'||a==='shelfNext'){shelfPage=Math.max(0,Math.min(Math.ceil(r.offers.length/4)-1,shelfPage+(a==='shelfNext'?1:-1)));drawScreen();return;}
  if(a==='restock'&&r.phase==='shop'){
    const reason=rollRestockReason(r);if(reason){notify(reason);return;}
    const num=r.offers.slice(2).filter(o=>!o.sold).length;
    openSheet('Restock the counter?','<p>Replace '+num+' unsold '+(num===1?'offer':'offers')+' on the recruit and equipment shelves. Recovery, training and purchases stay put. Once per visit.</p><p>Wallet '+r.supply+' → '+(r.supply-1)+' supply.</p>'+ctl('restockBuy','Restock · 1 supply','primary'));return;
  }
  if(a==='restockBuy'&&rollRestock(r)){saveCurrent();shut();drawScreen();notify('New shipment · 1 supply spent');return;}
  if(a==='offer'){
    if(r.bases&&r.offers?.[i]?.kind==='face'){shopChoice=i;fitFaceSheet(r,i);}else offerSheet(r,i);
    return;
  }
  if(a==='numberRack'&&r.mixed&&r.phase==='shop'){
    openSheet('Fit a number','<p>Choose a number to put on one side. A pair doubles one symbol. Three consecutive numbers double symbol ground and cover.</p>'+numberIds.map(key=>ctl('numberDie',rollCards[key].name,'quiet',false,idAttr(key))).join(''));return;
  }
  if(a==='numberDie'&&r.mixed&&r.phase==='shop'&&numberIds.includes(id)){
    openSheet('Choose a die for '+rollCards[id].name,r.bases.map((base,n)=>ctl('numberSide','Die '+(n+1)+' · '+dieBases[base].name+'<br><small>'+faceCounts(dieFaces(r,n))+'</small>','quiet',dieFaces(r,n).every(f=>f===id),idx(n)+' '+idAttr(id))).join(''));return;
  }
  if(a==='numberSide'&&r.mixed&&r.phase==='shop'&&r.bases[i]&&numberIds.includes(id)){
    const faces=dieFaces(r,i);
    openSheet('Refit die '+(i+1),'<p>Wallet '+r.supply+' → '+(r.supply-2)+' supply. Pick the face to remove.</p>'+[...new Set(faces)].filter(f=>f!==id).map(f=>{
      const n=i*6+faces.indexOf(f);
      return ctl('fitPip','Replace '+rollCards[f].name+' · 2 supply<br><small>'+sideChange(r,n,id)+refitOdds(r,n,id)+'</small>','quiet',r.supply<2,idx(n)+' '+idAttr(id));
    }).join(''));return;
  }
  if(a==='fitPip'&&fitNumber(r,id,i)){saveCurrent();shut();drawScreen();notify('Die '+(1+Math.floor(i/6))+' · '+rollCards[id].name+' fitted');return;}
  if(a==='fitDie'&&r.bases&&r.phase==='shop'){fitSideSheet(r,shopChoice,i);return;}
  if(a==='fitSide'&&r.bases&&r.phase==='shop'&&rollBuy(r,shopChoice,i)){
    const slot=Math.floor(i/6);saveCurrent();shut();drawScreen();notify('Die '+(slot+1)+' · '+rollCards[r.deck[i]].name+' fitted');return;
  }
  if((a==='swap'||a==='buy')&&r.phase==='shop'&&shopChoice===i){
    const n=a==='swap'?Number(document.querySelector('#rdReplace').value):undefined;
    if(rollBuy(r,i,n)){const o=r.offers[i];saveCurrent();shut();drawScreen();notify((o.kind==='gear'?'Equipped ':'')+depotOffer(r,i).title+' · '+o.price+' supply spent');}return;
  }
  if(a==='march'&&atFork(r)){openSheet('Choose the next position','<p>Both roads rejoin at position seven.</p>'+ctl('path','Field hospital · recover up to 5 troops','quiet',false,idAttr('hospital'))+ctl('path','Guarded depot · harder fight, '+(!depotWeapon(r)||(r.rank[depotWeapon(r)]||0)>=3?'4 supply':'upgrade '+rollCards[depotWeapon(r)].name),'quiet',false,idAttr('depot')));return;}
  if((a==='march'||a==='path')&&rollMarch(r,a==='path'?id:undefined)){shelfPage=0;saveCurrent();shut();drawScreen();animateRoll();notify('Position '+(r.step+1)+' · opening roll');}
}
document.addEventListener('click',onAction);
sheet.addEventListener('click',e=>{if(e.target===sheet)shut();});
window.addEventListener('resize',fitSheet);
document.fonts?.ready.then(fitSheet);
window.addEventListener('storage',e=>{if(e.key!==saveKey)return;const current=load(localStorage);profile=current.data;journal=current.raw;if(drill)return;shut();view='home';if(lockedUI)conflict=true;else drawScreen();notify('Campaign updated in another tab');});
sheet.classList.add('rdModal');
if(window.location.hash==='#position')openPositionPractice();else if(window.location.hash==='#combo')practiceCalledShot();else if(window.location.hash==='#barrage')practiceBarrage();else drawScreen();
if(initial.recovered||initial.broken)notify(initial.recovered?'Recovered the previous autosave':'Save unavailable · restore a backup from Menu');
