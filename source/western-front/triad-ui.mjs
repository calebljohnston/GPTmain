import {triNew,triRoll,triHold,triAssign,triAttack,triAdvance,triPreview,triFaces,triRewards,triPositions,triComboRules} from './triad-rules.mjs';
import {triLoad,triStore,triExport,triImport,triLegacyAvailable} from './triad-save.mjs';
import {triadDie} from './triad-dice.mjs';
import {triadField,triadAttack,triadFocus} from './triad-field.mjs';
import {triDieReadout,triRouteReadout} from './triad-readout.mjs';

const triRoot=document.querySelector('#game'),triDialog=document.querySelector('#dialog'),triBody=document.querySelector('#dialogBody'),triNotice=document.querySelector('#notice');
const triSnapshot=triLoad();
let triRun=triSnapshot.run,triToken=triSnapshot.token,triView='home',triSheet='',triSlot=3,triFocus=0,triRewardId='',triAnimation=false,triNoticeTimer,triRollingTimer,triRestore=null;
const triEsc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const triButton=(action,label,cls='',attributes='')=>'<button type="button" data-do="'+action+'" class="'+cls+'" '+attributes+'>'+label+'</button>';
const triFace=(run,n)=>triFaces[run.dice[n].face];
const triCrewName=(run,n)=>(triFace(run,n)?.short||triFace(run,n)?.name||'Soldier')+' '+(n+1);
const triDieName=(run,n)=>triFace(run,n)?.short||triFace(run,n)?.name||'Unrolled';
const triEnd=run=>run&&['victory','defeat'].includes(run.phase);
const triQty=(n,noun)=>n+' '+noun+(n===1?'':'s');

function triTell(message){
  clearTimeout(triNoticeTimer);triNotice.textContent=message;triNotice.classList.add('triOn');
  triNoticeTimer=setTimeout(()=>triNotice.classList.remove('triOn'),2600);
}
function triSave(){
  try{triToken=triStore(triRun,triToken);return true;}
  catch(e){
    if(e.code==='conflict'){
      const saved=triLoad();triRun=saved.run;triToken=saved.token;
      triCloseSheet();triView='home';triRender();triTell('Another tab saved. Your latest operation is ready to continue.');
    }else triTell('Autosave unavailable. Copy your save in Menu.');
    return false;
  }
}
function triCloseSheet(){
  if(triDialog.open)triDialog.close();
  triSheet='';
}
function triSheetBody(title,body,kind){
  const previous=triDialog.open?triDialog.querySelector('.triScroll')?.scrollTop||0:0;
  triSheet=kind;
  triBody.innerHTML='<header class="triSheetHeader"><h2>'+triEsc(title)+'</h2>'+triButton('triClose','Done','triQuiet')+'</header><div class="triScroll">'+body+'</div>';
  if(!triDialog.open)triDialog.showModal();
  if(kind==='assign')triDialog.querySelector('.triScroll').scrollTop=previous;
}
function triStartNew(){
  triRun=triNew(crypto.getRandomValues(new Uint32Array(1))[0]);
  triFocus=0;triRewardId='';triView='run';triCloseSheet();triSave();triRender();
}
function triNav(run){
  return '<header class="triNav"><div><small>Western Front · Position '+(run.step+1)+' / '+triPositions.length+'</small><h1>'+triEsc(run.position.name)+'</h1></div>'+
    '<span class="triTurn">Turn '+run.turn+'</span>'+triButton('triMenu','Menu','triQuiet')+'</header>';
}
function triHome(){
  const live=triRun&&!triEnd(triRun);
  return '<section class="triTitle"><header><b>Foothold</b>'+triButton('triMenu','Menu','triQuiet')+'</header><div class="triTitleContent"><div><span class="triOverline">Western Front</span><h1>FOOTHOLD</h1><p>Three soldiers. Five throws. Build an attack that can break the enemy company.</p></div><div class="triTitleActions">'+
    (live?'<small>'+triEsc(triRun.position.name)+' · '+triQty(triRun.troops,'troop')+' left</small>'+triButton('triContinue','Continue operation','triPrimary'):triButton('triStart','Start operation','triPrimary'))+
    triButton('triHelp','How to play','triQuiet')+(triLegacyAvailable()?'<a class="triLink" data-do="triLegacy" href="field-company.html">Continue earlier campaign</a>':'')+'</div></div></section>';
}
function triBar(label,value,max,side){
  return '<div class="triBar '+side+'"><div><span>'+label+'</span><strong>'+value+'</strong></div><i><b style="width:'+Math.min(100,Math.max(0,100*value/Math.max(1,max)))+'%"></b></i></div>';
}
function triTerrain(run,ground,projected=ground){
  const delta=projected===ground?'':' → '+projected;
  return 'Armor '+run.armor+' · Ground '+ground+delta;
}
function triForecast(run,p){
  const terrain=triTerrain(run,run.ground,p?.endGround??run.ground);
  if(!p?.ready)return '<div class="triOpening"><strong>'+triEsc(terrain)+'</strong><span>Incoming '+run.position.threat+'</span></div>';
  const result=p.win?'Position cleared':p.defeat?'Company overrun':p.losses?triQty(p.losses,'troop')+' at risk':'All troops safe';
  return triButton('triDetails','<span><strong>'+p.damage+' damage</strong><small>Full attack · '+triEsc(result)+'</small></span><b><span data-tri-terrain>'+triEsc(terrain)+'</span>Breakdown</b>','triForecast','aria-label="'+triEsc(p.damage+' damage. '+result+'. '+terrain+'. Show attack breakdown')+'"');
}
function triFocusState(run,index){
  if(run.rollsUsed>=5)return 'Final throw';
  return run.dice[index].held?'Held for next roll':'Loose · will reroll';
}
function triFocusPanel(run,p,readout){
  if(!readout)return '';
  const state=triFocusState(run,triFocus);
  const row=readout.rows.length===1?readout.rows[0]:null;
  let equation=row?row.formula+(row.applied<row.damage?' · '+row.applied+' dealt':''):readout.formula;
  if(triFocus===7&&['smoke','rally'].includes(p.tactic)){
    const reply=p.win?'Capture prevents the enemy reply':p.threat+' incoming − '+Math.min(p.cover,p.threat)+' cover = '+p.losses+' lost';
    equation=reply+(p.tactic==='rally'?' · '+p.heal+' healed':'');
  }else if(triFocus===7&&['advance','flank'].includes(p.tactic)){
    equation=readout.support+' '+readout.formula;
  }
  return triButton('triDieDetails','<span class="triReadoutHeading"><b>'+triEsc(readout.title)+'</b><small class="triReadoutState">'+triEsc(state)+'</small></span>'+
    '<span class="triReadoutSummary">'+triEsc(readout.summary)+'</span><span class="triReadoutFormula">'+triEsc(equation)+'</span>','triReadout','id="triSelection" data-slot="'+triFocus+'"');
}
function triBoard(run,p,readout){
  return '<section class="triBoard'+(p.ready?' triHasReadout':'')+'"><div class="triMeters">'+triBar('Your troops',run.troops,run.maxTroops,'ally')+triBar('Enemy troops',run.enemyTroops,run.maxEnemyTroops,'enemy')+'</div>'+
    '<div class="triFieldHost">'+triadField(run,p)+'</div>'+triFocusPanel(run,p,readout)+triForecast(run,p)+'</section>';
}
function triDieAssignment(run,index){
  if(!run.rollsUsed)return {};
  if(index<3)return {assignment:'#'+(index+1),assignmentLabel:'Soldier '+(index+1)};
  if(index===7)return {assignment:'Squad',assignmentLabel:'Shared squad tactic'};
  const target=run.assign[index];
  if(target==='unit')return {assignment:'Squad',assignmentLabel:'Number shared across the whole squad'};
  if(typeof target==='number')return {assignment:'→ #'+(target+1),assignmentLabel:'Carried by '+triCrewName(run,target)};
  const [kind,n]=target.split(':'),slot=Number(n),weapon=kind==='weapon',person=weapon?run.assign[slot]:slot;
  return {assignment:(weapon?'Gun #':'→ #')+(person+1),assignmentLabel:'Number assigned to '+(weapon?triDieName(run,slot)+' carried by ':'')+triCrewName(run,person)};
}
function triHandBonus(run,p){
  const hand=p.combo,hint=p.comboHint,canReroll=run.rollsUsed<5;
  if(hand){
    const boost='×'+hand.multiplier;
    const gain=hand.appliedBonus?'+'+hand.appliedBonus+' damage':p.win?'already lethal':'+0 after armor';
    const message=hand.name+' · '+gain;
    const next=hint&&canReroll?'<small class="triComboNext">Chase ×'+hint.multiplier+'</small>':'';
    return '<span class="triCombo" data-state="active"><b class="triComboFactor">'+boost+'</b><span>'+triEsc(message)+'</span>'+next+'</span>';
  }
  if(hint&&canReroll){
    const slot=hint.rollSlot;
    const die=slot<3?'soldier '+(slot+1):slot<5?'weapon '+(slot-2):'number '+(slot-4);
    const targets=hint.text.split(' for ').at(-1).replace(/\.$/,'').split(' or ');
    const advice=targets.length===1?'Roll '+targets[0]+' on '+die:'Reroll '+die;
    return '<span class="triCombo" data-state="near" title="'+triEsc(hint.text)+'"><b class="triComboFactor">'+triEsc(hint.name)+' ×'+hint.multiplier+'</b><span>'+triEsc(advice)+'</span></span>';
  }
  return '<span class="triCombo" data-state="none">'+(p.ready?(canReroll?'Match three people for ×1.75':'No set bonus'):'Pairs, runs and trios earn bonuses')+'</span>';
}
function triComboNotes(p){
  const h=p?.combo,near=p?.comboHint;
  const title=h?h.name+' ×'+h.multiplier:near?'One die from '+near.name:'Combination bonuses';
  const explanation=h?h.rule+' Counts on '+h.people.map(i=>p.soldiers[i].name+' #'+(i+1)).join(', ')+'. Adds '+h.bonus+' damage after armor'+(h.appliedBonus<h.bonus?' ('+h.appliedBonus+' reaches the enemy)':'')+'.':near?near.text:'The strongest matching set applies to this attack.';
  return '<section class="triComboHelp"><h3>'+triEsc(title)+'</h3><p>'+triEsc(explanation)+'</p>'+(h&&near?'<p><b>Next · '+triEsc(near.name)+' ×'+near.multiplier+'</b> '+triEsc(near.text)+'</p>':'')+'<details class="triRulesList"><summary>All dice combinations</summary>'+triComboRules.map(c=>'<p><b>'+triEsc(c.name)+' ×'+c.multiplier+'</b> · '+triEsc(c.rule)+'</p>').join('')+'<p>Only the strongest set applies. Its multiplier stacks with soldier and equipment effects before armor.</p></details></section>';
}
function triTray(run,p,rolling,readouts){
  const used=run.rollsUsed,hasLoose=run.dice.some(d=>!d.held),canThrow=used<5&&hasLoose;
  const roller=used===0?'Roll dice':used===5?'Throws used':hasLoose?'Reroll '+run.dice.filter(d=>!d.held).length:'All held';
  const order=[0,1,2,7,3,4,5,6];
  return '<section class="triTray"><div class="triTrayHead"><div><strong>Throw '+used+' / 5</strong>'+triHandBonus(run,p)+'</div>'+
    triButton('triAssign','Assign dice','triQuiet',used?'':'disabled')+'</div><div class="tdRack" aria-label="Your eight dice">'+
    order.map(n=>triadDie(run.dice[n],n,{rolling:rolling.includes(n),canHold:used>0&&used<5,inspect:used===5,focused:used>0&&n===triFocus,cue:readouts[n]?.badge,...triDieAssignment(run,n)})).join('')+'</div>'+
    '<footer class="triActions">'+triButton('triRoll',roller,used?'triSecondary':'triPrimary',canThrow?'':'disabled')+
    triButton('triAttack','Attack',used?'triPrimary':'triSecondary',p?.ready?'':'disabled')+'</footer></section>';
}
function triAfter(run){
  const p=run.report,won=run.phase!=='defeat',reward=run.phase==='reward';
  return triNav(run)+'<section class="triAfter"><div><span class="triOverline">'+(reward?'Position secured':won?'Operation complete':'Operation ended')+'</span><h2>'+triEsc(reward?run.position.name:won?'Front secured':'Company overrun')+'</h2>'+
    '<p>'+ (won?'Enemy troops cleared. ':'Your last attack dealt '+(p?.damage||0)+' damage. ')+triQty(run.troops,'troop')+' remaining.</p></div>'+
    (reward?'<div class="triRewards"><h3>Choose a reward</h3>'+triRewards.map(item=>triButton('triReward','<b>'+triEsc(item.name)+'</b><span>'+triEsc(item.description)+'</span>','triChoice','data-id="'+triEsc(item.id)+'" aria-pressed="'+(triRewardId===item.id)+'"')).join('')+'</div>':'')+
    '<footer>'+(reward?triButton('triAdvance','Next position','triPrimary',triRewardId?'':'disabled'):triButton('triHome','Return to title','triPrimary'))+'</footer></section>';
}
function triRender(rolling=[]){
  const battle=triView==='run'&&triRun?.phase==='battle',screen=triView==='run'&&triRun;
  triRoot.className='triRoot '+(battle?'arena triBattle':screen?'warroom triDebrief':'titleLaunch triHome');
  if(!screen){triRoot.innerHTML=triHome();return;}
  if(!battle){triRoot.innerHTML=triAfter(triRun);return;}
  const p=triPreview(triRun);
  const reads=p.ready?triRun.dice.map((die,index)=>triDieReadout(triRun,index,p)):[];
  triRoot.innerHTML=triNav(triRun)+triBoard(triRun,p,reads[triFocus])+triTray(triRun,p,rolling,reads);
  if(p.ready){
    triRoot.querySelector('[data-do="triadHold"][data-n="'+triFocus+'"]')?.setAttribute('aria-describedby','triSelection');
    if(p.combo){
      for(const slot of p.combo.slots){
        const die=triRoot.querySelector('[data-do="triadHold"][data-n="'+slot+'"]');
        if(die){die.classList.add('triComboDie');die.setAttribute('aria-label',die.getAttribute('aria-label')+'. '+p.combo.name+' ×'+p.combo.multiplier);}
      }
    }
    const people=reads[triFocus].rows.map(row=>row.index);
    triadFocus(triRoot.querySelector('.triFieldHost'),triFocus===7&&!people.length?[0,1,2]:people);
  }
}
function triTargetText(run,target){
  if(target==='unit')return 'Whole squad';
  if(typeof target==='number')return triCrewName(run,target);
  const [kind,index]=target.split(':');
  return kind==='person'?triCrewName(run,Number(index)):triDieName(run,Number(index))+' · '+triCrewName(run,run.assign[Number(index)]);
}
function triAssignment(){
  const run=triRun,p=triPreview(run),isWeapon=triSlot<5;
  const targets=isWeapon?[0,1,2]:['person:0','person:1','person:2','weapon:3','weapon:4','unit'];
  const targetOptions=targets.map(target=>{
    const comparison=triRouteReadout(run,triSlot,target,p),selected=run.assign[triSlot]===target;
    const next=comparison.forecast;
    const rows=comparison.rows.map(row=>{
      const changed=row.change!==0,amount=changed?row.before+' → '+row.damage:String(row.damage);
      return '<span class="triRouteRow"><strong>'+triEsc(row.name)+'</strong> '+amount+' damage'+
        '<small>'+triEsc(row.formula)+'</small></span>';
    }).join('');
    const outcome=next.win?'Position clears':next.losses?triQty(next.losses,'troop')+' lost':'Troops safe';
    const price=next.losses===p.losses?outcome:('Losses '+p.losses+' → '+next.losses);
    return triButton('triTarget','<b>'+triEsc(triTargetText(run,target))+(selected?' · Equipped':'')+'</b>'+
      '<span class="triRouteSummary">'+triEsc(comparison.summary)+' · '+triEsc(price)+'</span>'+
      '<span class="triRouteRows">'+rows+'</span>'+(!rows||next.endGround!==p.endGround||next.cover!==p.cover||next.heal!==p.heal?'<span class="triRouteSupport">'+triEsc(comparison.detail)+'</span>':''),'triChoice','data-target="'+target+'" aria-pressed="'+selected+'"');
  }).join('');
  triSheetBody('Assign your dice','<div class="triAssignmentPicker" aria-label="Choose a die">'+[3,4,5,6].map(n=>triButton('triPickSlot','<small>'+(n<5?'Weapon':'Number')+' '+(n<5?n-2:n-4)+'</small><b>'+triEsc(triDieName(run,n))+'</b>','triSlot','data-n="'+n+'" aria-pressed="'+(triSlot===n)+'"')).join('')+'</div>'+
    '<h3>'+triEsc(isWeapon?'Who carries '+triDieName(run,triSlot)+'?':'Where does '+triDieName(run,triSlot)+' apply?')+'</h3>'+
    '<p>'+(isWeapon?'One weapon per soldier. Choosing an armed soldier exchanges their weapons.':'Pick a soldier, boost a weapon, or share a smaller bonus across the squad.')+'</p><div class="triTargetGrid">'+targetOptions+'</div>'+
    '<p class="triAssignmentTotal">Current attack <b>'+p.damage+' damage</b> · '+triQty(p.endEnemyTroops,'enemy troop')+' left</p>','assign');
}
function triBreakdown(){
  const run=triRun,p=triPreview(run);
  const rows=p.soldiers.map(s=>'<li><div><b>'+triEsc(triCrewName(run,s.index))+'</b><small>'+triEsc(s.weapon?triFaces[s.weapon].name:'Unarmed')+'</small></div><span>'+triEsc(s.formula)+'</span><strong>'+s.damage+'</strong></li>').join('');
  triSheetBody('Attack breakdown','<p><b>'+triEsc(triFace(run,7).name)+'</b> · '+triEsc(triFace(run,7).description)+'</p><ul class="triMath">'+rows+'</ul>'+
    '<p>Ground <b>'+run.ground+' → '+p.endGround+'</b>. Weapon range activates at '+run.position.range+' ground. Enemy armor <b>'+run.armor+'</b> · '+p.blocked+' damage blocked.</p>'+
    '<p><b>'+p.damage+' damage</b> takes the enemy from '+run.enemyTroops+' to '+p.endEnemyTroops+' troops. '+(p.win?'Position captured.':('Incoming '+p.threat+' · '+p.cover+' cover · '+triQty(p.losses,'troop')+' lost.'))+'</p>'+
    triComboNotes(p)+
    '<details class="triRulesList"><summary>What these faces do</summary>'+[...new Set(run.dice.map(d=>d.face))].map(id=>'<p><b>'+triEsc(triFaces[id].name)+'</b> · '+triEsc(triFaces[id].description)+'</p>').join('')+'</details>'+
    triButton('triAssign','Change assignments','triQuiet'),'details');
}
function triInspect(index){
  const p=triPreview(triRun),f=triFace(triRun,index),read=triDieReadout(triRun,index,p);
  const rows=read.rows.map(row=>'<li><div><b>'+triEsc(row.name)+'</b></div><span>'+triEsc(row.formula)+'</span><strong>'+row.damage+'</strong></li>').join('');
  triSheetBody(read.title,'<p><b>'+triEsc(read.summary)+'</b></p><p>'+triEsc(f.description)+'</p>'+
    (rows?'<ul class="triMath">'+rows+'</ul>':'')+(read.support?'<p>'+triEsc(read.support)+'</p>':'')+
    (index>=3&&index<=6?triButton('triAssign','Change assignment','triQuiet'):triButton('triDetails','Full attack breakdown','triQuiet')),'inspect');
}
function triMenu(){
  const live=triRun&&!triEnd(triRun),inGame=triView==='run';
  triSheetBody('Command menu','<div class="triMenuList">'+triButton('triHelp','How to play','triQuiet')+
    (inGame?triButton('triHome','Return to title','triQuiet'):'')+(live?triButton('triRestart','Start a new operation','triQuiet'):'')+
    triButton('triBackup','Copy or restore a save','triQuiet')+'<a data-do="triLegacy" class="triLink" href="field-company.html">'+(triLegacyAvailable()?'Continue earlier campaign':'Earlier dice campaign')+'</a></div>','menu');
}
function triHelp(){
  triSheetBody('How to play','<p><b>Clear the enemy troops.</b> Every throw is yours to make. Roll once to reveal eight dice. Tap the faces you want to hold, then reroll the others up to four times.</p>'+
    '<p><b>Build your attack.</b> Assign the two weapons to different soldiers. Each number can help a soldier, boost a weapon, or give the whole squad a smaller bonus. The tactic applies across the squad.</p>'+
    '<p><b>Choose when to attack.</b> Check Breakdown to see each soldier’s damage after armor. Ground improves weapons at range. Clear the enemy troops to take the position before they can reply.</p>'+triComboNotes(null),'help');
}
function triBackup(){
  triSheetBody('Save backup','<label for="triBackupText">Copy your current save or paste one to restore.</label><textarea id="triBackupText" spellcheck="false"></textarea><div class="triTargets">'+(triRun?triButton('triCopy','Copy save','triQuiet'):'')+triButton('triRead','Restore save','triQuiet')+'</div>','backup');
  triBody.querySelector('textarea').value=triRun?triExport(triRun):'';
}
async function triSubmit(){
  if(triRun?.phase!=='battle'||!triRun.rollsUsed||triAnimation)return;
  const field=triRoot.querySelector('.triFieldHost'),r=triRun,assign=r.assign.slice();
  const report=triAttack(r);if(!report)return;
  triAnimation=true;triRoot.classList.add('triFiring');triRoot.querySelectorAll('[data-do]').forEach(el=>{if('disabled' in el)el.disabled=true;});
  triSave();triCloseSheet();
  const sync=beat=>{
    if(!field?.isConnected)return;
    for(const [side,value,max] of [['ally',beat.troops,r.maxTroops],['enemy',beat.enemyTroops,r.maxEnemyTroops]]){
      const meter=triRoot.querySelector('.triBar.'+side);
      meter.querySelector('strong').textContent=String(value);
      meter.querySelector('i>b').style.width=(100*value/max)+'%';
    }
    const terrain=triRoot.querySelector('[data-tri-terrain]');
    if(terrain)terrain.textContent=triTerrain(r,beat.ground);
    triRoot.querySelectorAll('.tdDie').forEach(el=>{
      const slot=Number(el.dataset.n),target=assign[slot],soldier=beat.soldierIndex;
      const personal=target==='person:'+soldier;
      const weapon=typeof target==='string'&&target.startsWith('weapon:')&&assign[Number(target.slice(7))]===soldier;
      el.classList.toggle('triActing',beat.step==='person'&&(slot===soldier||slot>=3&&slot<=4&&target===soldier||slot>=5&&slot<=6&&(personal||weapon||target==='unit')||slot===7));
    });
  };
  try{if(r===triRun)await triadAttack(field,report,sync);}
  finally{
    triAnimation=false;triFocus=0;triRewardId='';triRender();
    if(r===triRun&&r.phase==='battle'&&triView==='run')triTell((report.combo?report.combo.name+' ×'+report.combo.multiplier+' · ':'')+report.damage+' damage · '+triQty(report.losses,'troop')+' lost');
  }
}
async function triClick(event){
  const button=event.target.closest('[data-do]');if(!button||button.disabled||triAnimation)return;
  const action=button.dataset.do,index=Number(button.dataset.n),run=triRun;
  if(action==='triClose'){triCloseSheet();return;}
  if(action==='triMenu'){triMenu();return;}
  if(action==='triHelp'){triHelp();return;}
  if(action==='triStart'){if(run&&!triEnd(run)){triMenu();return;}triStartNew();return;}
  if(action==='triRestart'){triSheetBody('Start a new operation?','<p>This replaces the current operation. You can copy a save from the menu before starting over.</p>'+triButton('triReplace','Start new operation','triPrimary'),'restart');return;}
  if(action==='triReplace'){triStartNew();return;}
  if(action==='triContinue'){if(run){triCloseSheet();triView='run';triRender();}return;}
  if(action==='triHome'){triCloseSheet();triView='home';triRender();return;}
  if(action==='triBackup'){triBackup();return;}
  if(action==='triCopy'){
    const box=triBody.querySelector('textarea');box.value=triExport(run);
    try{await navigator.clipboard.writeText(box.value);triTell('Save copied');}catch{box.focus();box.select();triTell('Save selected. Tap Copy.');}return;
  }
  if(action==='triRead'){
    triRestore=triImport(triBody.querySelector('textarea').value);
    if(!triRestore){triTell('This save could not be read.');return;}
    triSheetBody('Restore this operation?','<p>'+triEsc(triRestore.position.name)+' · '+triQty(triRestore.troops,'troop')+' remaining.</p>'+triButton('triConfirmRestore','Restore operation','triPrimary'),'restore');return;
  }
  if(action==='triConfirmRestore'&&triRestore){triRun=triRestore;triRestore=null;triView='run';triCloseSheet();triSave();triRender();return;}
  if(!run||triView!=='run')return;
  if(action==='triReward'&&run.phase==='reward'){triRewardId=button.dataset.id;triRender();return;}
  if(action==='triAdvance'&&triAdvance(run,triRewardId)){triRewardId='';triSave();triRender();return;}
  if(run.phase!=='battle')return;
  if(action==='triRoll'){
    const changed=run.dice.flatMap((d,n)=>d.held?[]:[n]);
    if(triRoll(run)){triSave();triRender(changed);clearTimeout(triRollingTimer);triRollingTimer=setTimeout(()=>triRoot.querySelectorAll('.tdRolling').forEach(el=>el.classList.remove('tdRolling')),700);}return;
  }
  if(action==='triadHold'&&Number.isInteger(index)&&run.dice[index]){
    triFocus=index;
    if(run.rollsUsed<5&&triHold(run,index))triSave();
    triRender();
    triRoot.querySelector('[data-do="triadHold"][data-n="'+index+'"]')?.focus({preventScroll:true});return;
  }
  if(!run.rollsUsed)return;
  if(action==='triDieDetails'){triInspect(triFocus);return;}
  if(action==='triAssign'){triSlot=triFocus>=3&&triFocus<=6?triFocus:3;triAssignment();return;}
  if(action==='triPickSlot'&&index>=3&&index<=6){triSlot=index;triAssignment();return;}
  if(action==='triTarget'){
    const target=triSlot<5?Number(button.dataset.target):button.dataset.target;
    if(triAssign(run,triSlot,target)){triFocus=triSlot;triSave();if(triView==='run'){triRender();triAssignment();}}return;
  }
  if(action==='triDetails'){triBreakdown();return;}
  if(action==='triAttack'){await triSubmit();}
}
triDialog.className='triDialog';
document.addEventListener('click',triClick);
triDialog.addEventListener('click',e=>{if(e.target===triDialog)triCloseSheet();});
triDialog.addEventListener('close',()=>{if(!triDialog.open)triSheet='';});
window.addEventListener('storage',()=>{
  const next=triLoad();if(next.token===triToken)return;
  triToken=next.token;triRun=next.run;triView='home';triCloseSheet();triRender();triTell('Campaign updated in another tab.');
});
if(location.hash==='#triads'){if(triRun){triView='run';triRender();}else triStartNew();}else triRender();
if(triSnapshot.recovered||triSnapshot.broken)triTell(triSnapshot.recovered?'Recovered the previous autosave.':'Save unavailable. Open Menu to restore a backup.');
