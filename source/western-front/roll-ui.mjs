import {rollCards,rollDefault,rollDeck,rollChoices,rollTrainingOffers,rollRankAxis} from './roll-catalog.mjs';
import {rollStart,rollKeep,rollAgain,rollSetCrew,rollPreview,rollCommit,rollBuy,rollBuyReason,rollMarch,rollTrainingInfo,rollTrain,rollSettle} from './roll-rules.mjs';
import {regions,missions} from './content.mjs';
import {rivalAt,rivalGoal,atFork} from './campaign.mjs';
import {blank,load,persist,decode,saveKey} from './save.mjs';
import {rollField,playRollField} from './roll-field.mjs';
import {readingPages} from './pages.mjs';
import {symbol} from './display.mjs';

const root=document.querySelector('#game'),sheet=document.querySelector('#dialog'),bodySheet=document.querySelector('#dialogBody'),notice=document.querySelector('#notice');
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ctl=(act,label,cls='',disabled=false,attrs='')=>'<button type="button" data-do="'+act+'" class="'+cls+'" '+(disabled?'disabled ':'')+attrs+'>'+label+'</button>';
const idx=i=>'data-n="'+i+'"',idAttr=id=>'data-id="'+id+'"',fmt=(n,u)=>n+' '+u+(n===1?'':'s');
const familyName={troop:'Troop',weapon:'Weapon',tactic:'Tactic'};
const familyIcon=f=>symbol(f==='weapon'?'equipment':f);
const badge=(f)=>'<span class="rdBadge '+f+'">'+familyIcon(f)+familyName[f]+'</span>';
const activePhase=r=>r&&['battle','shop'].includes(r.phase);
let initial;try{initial=load(localStorage);}catch{initial={data:blank(),raw:null,broken:true};}
let profile=initial.data,journal=initial.raw,view='home',lockedUI=false,drill=null,drillFrom='home',timer,receipt='',sheetName='',shopChoice=-1;
let conflict=false;
const runNow=()=>drill||profile.diceRun;
const kitNow=()=>profile.diceKit||rollDefault;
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
  bodySheet.innerHTML='<header class="rdSheetHead"><h2>'+safe(title)+'</h2>'+ctl('close','Close','small quiet')+'</header><div class="rdSheetBody">'+html+'</div>';
  sheetName=key;if(!sheet.open)sheet.showModal();fitSheet();
}
const roomHead=(title,sub)=>'<header class="rdRoomHead"><div><span class="rdKicker">'+safe(sub)+'</span><h1>'+safe(title)+'</h1></div>'+ctl('menu','Menu','quiet small')+'</header>';
function titleScreen(){
  const r=profile.diceRun,old=activePhase(profile.r);
  return '<section class="rdHome"><header><b>FOOTHOLD</b>'+ctl('menu','Menu','small quiet')+'</header><div class="rdHomeMain"><div><span class="rdKicker">Dice campaign · Western Europe</span><h1>Western<br>Front</h1><p>Roll your company. Keep the dice that work together. Take the position before time runs out.</p></div><div class="rdHomeActions">'+
    (activePhase(r)?ctl('resume','Continue '+safe(regions[r.sector].name),'primary')+'<small>Position '+(r.step+1)+' / 10 · '+r.troops+' troops · saved</small>':ctl('kit','Choose starting roster','primary'))+
    ctl('hq','Headquarters · '+profile.hq.marks+' merits','quiet')+ctl('practice','Practice a roll','quiet')+(old?'<a class="btn quiet" href="card-front.html">Resume card campaign</a>':'')+
    (r?.phase==='defeat'&&r.lastTurn?ctl('replay','Replay final roll','quiet'):'')+'</div></div></section>';
}
function kitScreen(){
  const k=kitNow(),s=regions[profile.sector];
  return roomHead('Starting roster',s.name+' · '+(profile.sector+1)+' of 5')+'<section class="rdKitChoices">'+Object.entries(rollChoices).map(([family,list])=>'<section class="rdChoiceGroup"><h2>'+familyIcon(family)+' '+({troop:'Lead troop',tactic:'Field tactic',weapon:'Issued weapon'}[family])+'</h2><div class="rdChoices">'+list.map(id=>{const c=rollCards[id],selected=k[family]===id;return ctl('pick','<strong>'+c.name+'</strong><span>'+c.line+'</span><small>'+(selected?'✓ Selected':'Choose')+'</small>','rdPick '+family+(selected?' selected':''),false,idAttr(id)+' aria-pressed="'+selected+'"');}).join('')+'</div></section>').join('')+'</section>'+
    '<footer class="rdRoomFoot"><span class="rdKitCount">10 faces · 5 troop / 3 tactic / 2 weapon</span>'+ctl('kitOdds','Roster odds','quiet small')+ctl('deploy','Deploy company','primary')+'</footer>';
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
  const loose=r.b.held.filter(v=>!v).length,weight=r.deck.filter(id=>rollCards[id].family==='troop').length/r.deck.length;
  if(!loose||!r.b.rollsLeft)return '';
  return Math.round(100*(1-(1-weight)**loose))+'% chance to roll at least one troop on '+fmt(loose,'loose die').replace('dies','dice')+'.';
}
function dieButton(r,f,i){
  const c=rollCards[f.id],b=r.b,held=b.held[i];
  const detail=explainFace(f)||(f.family==='weapon'?'No free troop':f.id==='colors'?'Needs 2 troop types':'Needs a troop');
  const label=held?'✓ Held':'Hold die';
  return ctl('keep',faceCube(f.id)+'<span class="rdDieTop">'+badge(c.family)+'<span class="rdDiePips" aria-hidden="true">'+('•'.repeat(i+1))+'</span></span><span class="rdDieName">'+c.name+'</span>'+
    '<span class="rdDieEffect">'+safe(detail)+'</span><span class="rdDieBottom"><span>'+label+'</span>'+(f.family==='weapon'?'<small>'+(f.crew?'Crewed':'Idle')+'</small>':r.rank[f.id]?'<small>Rank '+(1+r.rank[f.id])+'</small>':'')+'</span>',
    'rdDie '+c.family+(held?' held':'')+(!f.active?' idle':''),false,idx(i)+' aria-pressed="'+held+'" aria-label="'+safe(c.name+', '+familyName[c.family]+', '+detail+', '+(held?'held, tap to release':'tap to hold'))+'"');
}
function rdMeter(label,n,total,projected,unit){
  const v=unit==='hits'?total-n:n;
  return '<div class="rdMeter"><div><span>'+symbol(unit)+label+'</span><b>'+n+(unit==='ground'?' / '+total:'')+(projected!==n?'<i> → '+projected+'</i>':'')+'</b></div><span class="rdTrack"><i style="width:'+Math.round(100*v/Math.max(1,total))+'%"></i></span></div>';
}
function fieldScreen(r){
  const b=r.b,p=rollPreview(r),e=b.enemy,held=b.held.filter(Boolean).length,free=r.width-held;
  const next=p.win?'Capture this turn':p.defeat?p.defeat:p.losses?'Lose '+fmt(p.losses,'troop'):'Troops safe';
  const summary=p.strikeout?'No active faces':p.combos.length?p.combos[0].split(' · ')[0]:p.idle?fmt(p.idle,'idle weapon'):p.faces.some(f=>f.family==='troop')?'Company ready':'Support only';
  return '<header class="rdBattleHead"><div><span class="rdKicker">'+(drill?'Practice':safe(regions[r.sector].name))+' · '+(b.boss?'Boss':'Position '+(r.step+1)+' / 10')+'</span><h1>'+safe(b.name)+'</h1></div><div class="rdHeaderStat"><b>'+r.troops+'</b> troops</div><div class="rdHeaderStat">Turn <b>'+b.turn+'/'+b.limit+'</b></div>'+ctl('brief','Briefing','quiet small')+ctl(drill?'leave':'menu',drill?'Leave':'Menu','quiet small')+'</header>'+
    rollField(r,p)+'<div class="rdBoard">'+rdMeter('Defense to 0',b.def,b.defense,p.endDef,'hits')+rdMeter('Ground',b.ground,b.target,p.endGround,'ground')+'<div class="rdThreat"><b>Enemy threatens '+fmt(e.loss,'troop')+'</b><span>'+safe(e.name)+(e.retreat?' · −'+e.retreat+' ground':'')+(e.repair?' · +'+e.repair+' defense':'')+'</span></div></div>'+
    '<div class="rdTray"><div class="rdTrayHead"><strong>Roll '+b.rollNumber+' of '+r.rolls+'</strong><span>'+(b.rollsLeft?(held?held+' held · '+free+' loose':'Tap dice to hold'):'Final roll')+'</span><b>'+safe(summary)+'</b></div><div class="rdDiceGrid count'+r.width+'" style="--dice:'+r.width+'">'+p.faces.map((f,i)=>dieButton(r,f,i)).join('')+'</div></div>'+
    '<footer class="rdBattleFoot"><div class="rdForecast"><b>'+safe(next)+'</b><span>'+p.hits+' hits · '+p.ground+' ground · '+p.cover+' cover'+(p.supply?' · +'+p.supply+' supply':'')+'</span></div><div class="rdBattleButtons">'+ctl('plan',p.idle&&p.faces.some(f=>f.family==='weapon'&&f.crew)?'Set / crew':'Set details','quiet small')+
    ctl('reroll',b.rollsLeft?'Reroll '+free:'No rolls left','rdReroll',!b.rollsLeft||!free)+ctl('play','Play set','primary')+'</div></footer>';
}
function offerText(r,o){
  if(o.kind==='heal'||o.kind==='ration'){const n=o.kind==='heal'?5:2;return {name:o.kind==='heal'?'Replacements':'Field rations',tag:'Recovery',rule:'Recover up to '+n+' troops now.'};}
  const c=rollCards[o.id];
  if(o.kind==='rank')return {name:c.name,tag:'Upgrade',rule:'All copies gain +1 '+rollRankAxis[o.id]+' when this effect activates. Lasts this run.'};
  return {name:c.name,tag:c.rarity+' '+familyName[c.family].toLowerCase(),rule:c.rule};
}
function shopScreen(r){
  return roomHead('Field shop','Position '+r.won+' secured · +'+r.lastPay+' supply')+'<div class="rdStock">'+r.offers.map((o,i)=>{const d=offerText(r,o);
    return ctl('offer','<small>'+safe(d.tag)+'</small><strong>'+safe(d.name)+'</strong><span>'+(o.sold?'✓ Purchased':o.price+' supply')+'</span>','rdPick '+(rollCards[o.id]?.family||'')+(o.sold?' sold':''),false,idx(i));}).join('')+'</div>'+
    '<footer class="rdRoomFoot"><b>'+r.supply+' supply <small>· '+r.troops+'/'+r.max+' troops</small></b>'+ctl('roster','Roster '+r.deck.length+'/14','quiet small')+ctl('march',atFork(r)?'Choose route':'Next position','primary')+'</footer>';
}
function hqScreen(){
  const h=profile.hq;
  const tiles=rollTrainingOffers.filter(o=>!o.specialist).map(o=>{const t=rollTrainingInfo(profile,o.id);return ctl('training','<small>Permanent training</small><strong>'+t.name+'</strong><span>'+(t.price?t.price+' merits':'Trained')+'</span>','rdPick',false,idAttr(o.id));}).join('');
  return roomHead('Headquarters',h.runs+' operations · '+h.wins+' victories')+'<div class="rdHQGrid">'+tiles+
    ctl('faces','<small>Permanent training</small><strong>Train a face</strong><span>8 starter faces</span>','rdPick')+
    ctl('schools','<small>Shop unlocks</small><strong>Specialist schools</strong><span>Personnel &amp; vehicles</span>','rdPick')+
    ctl('regions','<small>Campaign map</small><strong>Operation</strong><span>'+safe(regions[profile.sector].name)+'</span>','rdPick')+'</div>'+
    '<footer class="rdRoomFoot"><b>'+h.marks+' merits</b>'+ctl('home','Title','quiet small')+ctl(activePhase(profile.diceRun)?'resume':'kit',activePhase(profile.diceRun)?'Resume operation':'Choose roster','primary')+'</footer>';
}
function endingScreen(r){
  const win=r.phase==='victory',h=profile.hq;
  return roomHead(drill?(r.report?.win?'Position taken':'Practice result'):win?'Operation won':r.reason||'Operation ended',safe(regions[r.sector].name)+' · '+(drill?'Practice':'Debrief'))+
    '<div class="rdEndBody"><span class="rdKicker">'+(win?'Region secured':safe(r.b.name))+'</span><h2>'+r.won+' / 10 positions</h2><p>'+(drill?'Practice leaves your campaign save intact.':'Earned '+r.score+' merits. Headquarters balance is '+h.marks+'.')+'</p>'+
    (r.report?'<p>'+r.report.hits+' hits · '+r.report.ground+' ground · '+r.report.cover+' cover · '+r.report.endTroops+' troops left</p>':'')+'</div>'+
    '<footer class="rdRoomFoot">'+(drill?ctl('leave','Leave practice','quiet')+ctl('practice','Practice again','primary'):ctl('hq','Headquarters','primary')+(r.lastTurn?ctl('replay','Replay final roll','quiet'):'')+ctl('kit','New operation','quiet'))+'</footer>';
}
function drawScreen(){
  const r=runNow();
  const stage=view==='run'&&r?(drill&&receipt==='finished'?'end':r.phase):view;
  const kind=stage==='home'?'titleLaunch':stage==='battle'?'arena':'warroom';
  root.className='diceGame '+kind+' rd-'+stage;
  const active=document.activeElement,focus=active?.dataset.do,number=active?.dataset.n;
  root.innerHTML=stage==='battle'?fieldScreen(r):stage==='shop'?shopScreen(r):stage==='kit'?kitScreen():stage==='hq'?hqScreen():['defeat','victory','end'].includes(stage)?endingScreen(r):titleScreen();
  if(focus&&!sheet.open)[...root.querySelectorAll('[data-do]')].find(el=>el.dataset.do===focus&&el.dataset.n===number)?.focus({preventScroll:true});
}
function animateRoll(changed){
  root.querySelectorAll('.rdDie').forEach((el,n)=>{if(!changed||changed[n])el.classList.add('rolling');});
}
function rosterSheet(deck,ranks={}){
  const counts={};for(const id of deck)counts[id]=(counts[id]||0)+1;
  openSheet('Roster odds','<p>Each loose die rolls independently from these '+deck.length+' entries. Held dice keep their face. The same face can appear several times.</p>'+
    Object.entries(counts).map(([id,n])=>{const c=rollCards[id];return '<div class="rdRule">'+badge(c.family)+' <b>'+c.name+'</b> · '+n+'/'+deck.length+' ('+Math.round(n/deck.length*100)+'%)'+(ranks[id]?' · rank '+(ranks[id]+1):'')+'<p>'+c.rule+'</p></div>';}).join(''),'roster');
}
function planSheet(r){
  const b=r.b,p=rollPreview(r),kept=b.held.filter(Boolean).length;
  const crewChoices=p.idle&&p.faces.some(f=>f.family==='weapon'&&f.crew)?'<p>Choose which weapon gets the first available troop.</p><div class="rdInline">'+p.faces.map((f,i)=>f.family==='weapon'?ctl('crew',(b.prefer===i?'✓ ':'')+f.name+' · die '+(i+1),'quiet small',false,idx(i)):'').join('')+'</div>':'';
  const sub=p.faces.map(f=>'<p>'+badge(f.family)+' <b>'+f.name+'</b> · '+safe(explainFace(f)||'No effect this roll')+'<br><small>'+safe(rollCards[f.id].rule)+'</small></p>').join('');
  openSheet('Your set',(crewOdds(r)?'<p>'+safe(crewOdds(r))+'</p>':'')+'<p><b>'+p.hits+' hits · '+p.ground+' ground · '+p.cover+' cover</b> '+(p.supply?'· '+p.supply+' supply':'')+'</p>'+
    (p.combos.length?p.combos.map(s=>'<p>'+safe(s)+'</p>').join(''):'<p>Pairs and triples score extra when the faces work. A troop, a crewed weapon and a working tactic add 2 ground and 1 cover.</p>')+crewChoices+
    (kept>0&&kept<r.width?ctl('heldPreview','Compare held dice only ('+kept+')','quiet'):'')+sub,'plan');
}
function offerSheet(r,i){
  const o=r.offers[i];if(!o)return;
  shopChoice=i;const c=offerText(r,o),reason=rollBuyReason(r,i),swaps=[...new Set(r.deck)].filter(id=>id!==o.id);
  const full=r.deck.length>=14,canSwap=o.kind==='face'&&!o.sold&&r.supply>=o.price&&swaps.length>0;
  openSheet(c.name,'<p><b>'+c.tag+' · '+o.price+' supply</b> · You have '+r.supply+'</p><p>'+safe(c.rule)+'</p>'+
    (o.kind==='face'?'<p>'+r.deck.length+'/14 roster slots. Adding a copy makes it more likely to roll.</p>':'')+
    ctl('buy',reason||(o.kind==='face'?'Add to roster':'Buy')+' · '+o.price+' supply','primary',!!reason,idx(i))+
    (canSwap?'<label class="rdSwap">'+(full?'Roster full. Replace one entry.':'Or replace one roster entry.')+'<select id="rdReplace">'+swaps.map(id=>'<option value="'+r.deck.indexOf(id)+'">'+rollCards[id].name+'</option>').join('')+'</select></label>'+ctl('swap','Swap · '+o.price+' supply','quiet',false,idx(i)):''));
}
function briefSheet(r){
  const b=r.b,e=b.enemy,o=rivalAt(r);
  openSheet(b.name,'<p><b>Win by turn '+b.limit+'.</b> Reduce defense to 0 or take '+b.target+' ground. Keep at least one troop alive.</p>'+
    '<p>'+safe(e.name)+' threatens '+fmt(e.loss,'troop')+'. One cover blocks one loss. A capture ends the battle before the enemy replies.</p>'+
    '<p><b>'+safe(b.terrain)+'</b> · '+safe(b.rule)+(b.boss?' '+safe(b.variant?.note):'')+'</p>'+
    (o?'<p>'+safe(o.name)+' · Get '+safe(rivalGoal(o))+' together by turn 2 to capture him for 2 supply. If he escapes, he '+safe(o.escape)+'.</p>':'')+
    (r.step>0&&!b.boss?'<p>Optional · '+safe(missions[r.route[r.step].mission].name)+'. '+safe(missions[r.route[r.step].mission].text.replace('deployed','in the set'))+'</p>':'')+
    ctl('roster','View roster odds','quiet')+ctl('last','Last turn','quiet',!r.report));
}
function trainingSheet(id){const t=rollTrainingInfo(profile,id);if(!t)return;
  openSheet(t.name,'<p>'+safe(t.rule)+'</p><p>'+profile.hq.marks+' merits available.</p>'+ctl('train',t.lock||'Train · '+t.price+' merits','primary',!!t.lock,idAttr(id)));
}
function showMenu(){
  const r=profile.diceRun;
  openSheet('Command menu',ctl('home','Title screen','quiet')+ctl('hq','Headquarters','quiet')+ctl('help','How to play','quiet')+ctl('backup','Copy or restore save','quiet')+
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
  const oldScene=root.querySelector('.rollField');const before=structuredClone(r);
  const submitted=r.b.slots.map((_,i)=>i).filter(i=>!onlyHeld||r.b.held[i]);
  const p=rollCommit(r,onlyHeld);if(!p)return;
  lockedUI=true;shut();root.querySelectorAll('[data-do]').forEach(btn=>btn.disabled=true);
  if(!drill){rollSettle(profile,r);persistGame();}
  try{
    if(!conflict)await playRollField(oldScene,before,p,beat=>{
      root.querySelectorAll('.rdDie').forEach((el,i)=>el.classList.toggle('acting',beat.kind==='face'&&i===submitted[beat.index]));
    });
  }finally{
    lockedUI=false;if(drill&&(p.win||p.defeat))receipt='finished';
    drawScreen();if(!conflict&&!p.win&&!p.defeat)animateRoll();if(!conflict)notify(p.win?'Position taken · '+(drill?'practice complete':'+'+r.lastPay+' supply'):p.defeat?p.defeat:'Enemy replied · '+p.losses+' lost. New roll.');conflict=false;
  }
}
function practice(replay=false){
  if(!drill)drillFrom=view;
  drill=replay&&profile.diceRun?.lastTurn?structuredClone(profile.diceRun.lastTurn):rollStart(profile.hq,0,newSeed(),kitNow(),profile.diceTraining);
  receipt='';go('run');if(!replay)animateRoll();
}
async function onAction(event){
  const el=event.target.closest('[data-do]');if(!el||el.disabled||lockedUI)return;
  const a=el.dataset.do,i=Number(el.dataset.n),id=el.dataset.id,r=runNow();
  if(a==='close'){shut();return;}if(a==='menu'){showMenu();return;}
  if(a==='leave'){drill=null;receipt='';go(drillFrom);return;}
  if(a==='home'||a==='hq'){drill=null;go(a);return;}
  if(a==='resume'){drill=null;go('run');return;}
  if(a==='kit'){if(activePhase(profile.diceRun)){go('run');return;}drill=null;go('kit');return;}
  if(a==='pick'){const family=rollCards[id]?.family;if(!rollChoices[family]?.includes(id))return;profile.diceKit={...kitNow(),[family]:id};persistGame();drawScreen();return;}
  if(a==='kitOdds'){rosterSheet(rollDeck(kitNow()),profile.diceTraining?.faces);return;}
  if(a==='deploy'){if(!activePhase(profile.diceRun)){profile.diceRun=rollStart(profile.hq,profile.sector,newSeed(),kitNow(),profile.diceTraining);persistGame();}go('run');animateRoll();return;}
  if(a==='practice'||a==='replay'){practice(a==='replay');return;}
  if(a==='help'){openSheet('How to play','<p>Four dice roll from your roster. Tap the faces you want to hold, then reroll the loose ones once. You can play the first roll immediately.</p><p>One troop can operate one weapon. Smoke and supply work even alone. Make active pairs or combine a troop, weapon and tactic for a bonus.</p><p>Hits reduce defense, ground advances the flag, and cover protects your troops. Either 0 defense or the ground target wins. Supply lasts one run. Merits pay for permanent training.</p>'+ctl('practice','Try a practice roll','primary'));return;}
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
  if(!r)return;
  if(a==='roster'){rosterSheet(r.deck,r.rank);return;}if(a==='brief'){briefSheet(r);return;}
  if(a==='last'&&r.report){const p=r.report;openSheet('Last turn',p.faces.map(f=>'<p><b>'+safe(rollCards[f.id].name)+'</b> · '+safe(explainFace(f)||'No effect')+'</p>').join('')+p.combos.map(s=>'<p>'+safe(s)+'</p>').join('')+'<p>'+p.losses+' troops lost · '+p.endTroops+' left.</p>');return;}
  if(a==='keep'&&rollKeep(r,i)){saveCurrent();drawScreen();return;}
  if(a==='reroll'){const changed=r.b.held.map(k=>!k);if(rollAgain(r)){saveCurrent();drawScreen();animateRoll(changed);notify('Rolled '+fmt(changed.filter(Boolean).length,'die').replace('dies','dice'));}return;}
  if(a==='crew'&&rollSetCrew(r,i)){saveCurrent();drawScreen();planSheet(r);return;}
  if(a==='plan'){planSheet(r);return;}
  if(a==='heldPreview'){const kept=r.b.slots.map((_,n)=>n).filter(n=>r.b.held[n]);const p=rollPreview(r,kept.map(n=>r.b.slots[n]),kept.indexOf(r.b.prefer));openSheet('Play held dice only','<p>'+p.hits+' hits · '+p.ground+' ground · '+p.cover+' cover · '+p.supply+' supply.</p><p>'+(p.win?'Position taken':p.defeat||p.losses+' troops lost')+'</p>'+ctl('heldPlay','Play '+kept.length+' held','primary')+ctl('plan','Back to full set','quiet'));return;}
  if(a==='play'||a==='heldPlay'){await submit(a==='heldPlay');return;}
  if(a==='offer'){offerSheet(r,i);return;}
  if((a==='swap'||a==='buy')&&r.phase==='shop'&&shopChoice===i){
    const n=a==='swap'?Number(document.querySelector('#rdReplace').value):undefined;
    if(rollBuy(r,i,n)){const o=r.offers[i];saveCurrent();shut();drawScreen();notify(offerText(r,o).name+' · '+o.price+' supply spent');}return;
  }
  if(a==='march'&&atFork(r)){openSheet('Choose the next position','<p>Both roads rejoin at position seven.</p>'+ctl('path','Field hospital · recover up to 5 troops','quiet',false,idAttr('hospital'))+ctl('path','Guarded depot · harder fight, weapon upgrade','quiet',false,idAttr('depot')));return;}
  if((a==='march'||a==='path')&&rollMarch(r,a==='path'?id:undefined)){saveCurrent();shut();drawScreen();animateRoll();notify('Position '+(r.step+1)+' · opening roll');}
}
document.addEventListener('click',onAction);
sheet.addEventListener('click',e=>{if(e.target===sheet)shut();});
window.addEventListener('resize',fitSheet);
document.fonts?.ready.then(fitSheet);
window.addEventListener('storage',e=>{if(e.key!==saveKey)return;const current=load(localStorage);profile=current.data;journal=current.raw;if(drill)return;shut();view='home';if(lockedUI)conflict=true;else drawScreen();notify('Campaign updated in another tab');});
sheet.classList.add('rdModal');
drawScreen();
if(initial.recovered||initial.broken)notify(initial.recovered?'Recovered the previous autosave':'Save unavailable · restore a backup from Menu');
