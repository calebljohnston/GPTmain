import {handPoints,handToPoints,handToUnits,handPointEquation,handPointFormula} from './hand-points.mjs';
import {handSpecialSlots,handNumberSlots,handAllSlots,handRollLimit,handIsMixed,handFaces,handSidesFor,handHold,handRoll,handCanRoll,handPattern,handRecipes} from './hand-dice.mjs';
import {handNew,handPreview,handAttack,handAdvance,handTarget,handRewards,handRewardPreview,handPositions,handFaceRule,handPipDivisor,handRegroup,handSpecialties,handCanSpecialize,handSpecialize} from './hand-combat.mjs';
import {handFaceLinks} from './hand-links.mjs';
import {handTacticalHint} from './hand-hint.mjs';
import {handField,handAttackField,handFieldReceipt,handReceiptOutcome} from './hand-field.mjs';
import {tdNormals,tdUpright,tdStamp} from './triad-dice.mjs';
import {handLoad,handStore,handExport,handImport,handHasPrevious} from './hand-save.mjs';
import {handBeginRecord,handRecordDebrief,handRecordTitle} from './hand-record.mjs';

const huRoot=document.querySelector('#game'),huDialog=document.querySelector('#dialog'),huBody=document.querySelector('#dialogBody'),huNotice=document.querySelector('#notice');
const huInitial=handLoad();
let huRun=huInitial.run,huToken=huInitial.token,huScreen='home',huSelected=0,huBusy=false,huReward='',huRestore=null,huNoticeTimer;
const huEsc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const huBtn=(key,html,cls='',attrs='')=>'<button type="button" data-do="'+key+'" class="'+cls+'" '+attrs+'>'+html+'</button>';
const huName=(n,one,many)=>n+' '+(n===1?one:many);
const huLiving=enemies=>enemies.filter(e=>e.hp>0);
const huFinished=r=>r&&['victory','defeat'].includes(r.phase);
const huGroups={action:handSpecialSlots,numbers:handNumberSlots,both:handAllSlots};
const huFamilies={person:'Soldier',weapon:'Weapon',tactic:'Action',number:'Number',special:'Special'};

function huTell(text){
  clearTimeout(huNoticeTimer);huNotice.textContent=text;huNotice.classList.add('triOn');
  huNoticeTimer=setTimeout(()=>huNotice.classList.remove('triOn'),2400);
}
function huClose(){
  if(huDialog.open)huDialog.close();
}
function huSheet(title,content,key=''){
  huDialog.dataset.sheet=key;huBody.innerHTML='<header class="triSheetHeader"><h2>'+huEsc(title)+'</h2>'+huBtn('huClose','Done','triQuiet')+'</header><div class="triScroll">'+content+'</div>';
  if(!huDialog.open)huDialog.showModal();
  huBody.querySelector('.triScroll').scrollTop=0;
}
function huPersist(){
  try{huToken=handStore(huRun,huToken);return true;}
  catch(error){
    if(error.code==='conflict'){
      const saved=handLoad();huRun=saved.run;huToken=saved.token;huClose();huScreen='home';huRender();huTell('Another tab updated your operation. Continue to reopen it.');
    }else huTell('Autosave unavailable. Copy a backup from Menu.');
    return false;
  }
}
function huNew(){
  huRun=handBeginRecord(handNew(crypto.getRandomValues(new Uint32Array(1))[0]),huRun);huReward='';huSelected=0;huScreen='run';
  huClose();huPersist();huRender();
}
function huHome(){
  const active=huRun&&!huFinished(huRun);
  return '<section class="triTitle"><header><b>Foothold</b>'+huBtn('huMenu','Menu','triQuiet')+'</header><div class="triTitleContent"><div>'+
    '<span class="triOverline">Western Front</span><h1>FOOTHOLD</h1><p>Roll three mixed special dice to field your squad. Your best five of six number dice multiply its attack.</p></div><div class="triTitleActions">'+
    (active?'<small>'+huEsc(huRun.position.name)+' · '+huName(huRun.troops,'troop','troops')+'</small>'+huBtn('huContinue','Continue operation','triPrimary'):huBtn('huStart','Start operation','triPrimary'))+
    handRecordTitle(huRun)+huBtn('huHelp','How to play','triQuiet')+(handHasPrevious()?'<a class="triLink" data-do="huLegacy" href="triads.html">Continue earlier campaign</a>':'')+'</div></div></section>';
}
function huNav(run){
  const position=(run.step+1)+' / '+handPositions.length;
  const rollLimit=handRollLimit(run);
  const specialtyReady=handCanSpecialize(run);
  const rollMarks='<i class="huRollMarks" aria-hidden="true">'+Array.from({length:rollLimit},(_,i)=>'<i'+(i<run.rollsUsed?' class="used"':'')+'></i>').join('')+'</i>';
  return '<header class="huNav triNav"><div class="huPosition"><h1>'+huEsc(run.position.name)+'</h1>'+
    huBtn('huKit','<span>'+position+' · <u>'+(specialtyReady?'Kit · Specialty ready':'Company kit')+'</u> ›</span>',specialtyReady?'huKitOpen huKitReady':'huKitOpen','aria-haspopup="dialog" aria-label="'+huEsc((specialtyReady?'Company kit, specialty ready for ':'Company kit for ')+run.position.name+', position '+(run.step+1)+' of '+handPositions.length)+'"')+'</div>'+
    '<span class="huTurn">Turn '+run.turn+'<small>Throw '+run.rollsUsed+' / '+rollLimit+'</small>'+rollMarks+'</span>'+huBtn('huMenu','Menu','triQuiet')+'</header>';
}
function huGroundReadout(run,p){
  const moving=p.groundGain>0;
  const value=moving?run.ground+' → '+p.attackGround:String(run.ground);
  const hint=p.goodGround?'Good ground':'Good at '+run.position.range;
  return huBtn('huGround','<small>Ground ›</small><strong data-hu-ground>'+value+'</strong><small>'+hint+'</small>',
    'huGroundStat','aria-haspopup="dialog" aria-label="Ground '+value+'. '+hint+'. Explain ground and advancing."');
}
function huGroundGuide(run,p){
  const threshold=run.position.range;
  const faces=p.activeFaces||[p.person,p.weapon,p.tactic];
  const moves=[faces.includes('scout')?'Scout +1':'',faces.includes('carbine')?'Carbine +1':'',
    faces.includes('advance')?'Advance +2':'',faces.includes('flank')?'Flank +1':'',p.linkGround?'Combo links +'+p.linkGround:''].filter(Boolean);
  const movement=moves.length?moves.join(' · ')+'. On this shot you move from '+p.beforeGround+' to '+p.attackGround+' ground.':
    (run.dice[0].face?'Your rolled faces add no ground.':'Advance adds 2 ground before you fire. Scout, Carbine and Flank each add 1.');
  const footing=p.goodGround?'This ground gives you 1 cover, enough to block one enemy hit.':
    'You need '+(threshold-p.attackGround)+' more ground to gain 1 cover.';
  const retreat=p.win?'This shot clears the position before the enemy can reply.':p.retreatPrevented?
    'Support holds your ground at '+p.endGround+' through this surge.':p.retreat?
    'After this shot, the enemy surge pushes you back '+p.retreat+' to '+p.endGround+'.':
    'An enemy surge can push you back up to 2 ground after you fire.';
  return '<p>Ground measures how far your company has moved forward at this position. It ranges from 0 to 6. You capture the position by defeating every enemy.</p>'+
    '<h3>'+huEsc(run.position.name)+' · good ground at '+threshold+'</h3><p>'+movement+' '+footing+'</p>'+
    '<p>On good ground, a Service rifle or Field mortar gains '+handPoints(1)+' base damage. Flank sends the whole shot past armor. A Spotter already gives the mortar its bonus at any ground.</p>'+
    '<p>Every '+run.position.surgeEvery+' hands, the enemy surges. '+retreat+' Ground carries into the next hand here. At the next position you start at your Forward scouts rank, or 0 without scouts.</p>';
}
function huStatus(run,preview){
  const living=huLiving(run.enemies);
  const meter=(stat,value,max)=>'<i class="huMeter" data-hu-meter="'+stat+'" aria-hidden="true"><i style="width:'+Math.min(100,value/Math.max(1,max)*100)+'%"></i></i>';
  return '<div class="huStatus"><div><small>Company health</small><strong><span data-hu-troops>'+run.troops+'</span> troops</strong>'+meter('troops',run.troops,run.maxTroops)+'</div>'+
    '<div><small>Enemy line</small><strong><span data-hu-enemies>'+living.length+'</span> alive</strong>'+meter('enemies',living.length,run.enemies.length)+'</div>'+
    '<div><small>Enemy armor</small><strong data-hu-armor>'+handPoints(run.armor)+'</strong>'+meter('armor',run.armor,run.maxArmor)+'</div>'+
    huGroundReadout(run,preview)+'</div>';
}
function huPatternModel(run,preview){
  const pattern=preview.pattern,near=pattern&&!preview.win?handTacticalHint(run,preview):null;
  return {pattern,near,fieldSixMode:preview.fieldSixMode,specials:preview.specials||[],dud:preview.dud};
}
const huSixCues={pending:'Six or Aim',aim:'Aim',number:'Scoring six'};
function huSixExplanation(mode,pattern){
  if(mode==='number')return 'The six improves your set to '+pattern.name+' ×'+pattern.multiplier+' and counts in your five.';
  if(mode==='aim')return 'Your number dice already make the best set. The action six gives you Aim to choose an enemy.';
  return 'Roll your numbers. The six joins a stronger set or gives you Aim.';
}
const huLetters=['A','B','C'];
function huLinkExplanation(special,pattern){
  const link=special?.link;
  if(!link)return '';
  if(!special.active)return special.rule+'. '+link.label+' can grant '+link.effect+' once this face is active.';
  return link.active?link.label+' link active · '+link.effect+'.':
    'Score '+link.label+' to trigger '+link.effect+'.'+(pattern?' Current set is '+pattern.name+'.':'');
}
function huConnections(model){
  const active=model.specials.filter(s=>s.link?.active);
  const named=active.map(s=>handFaces[s.face].short);
  return {active,names:named.join(' + ')};
}
function huDie(run,index,model,rolling){
  const pattern=model.pattern;
  const die=run.dice[index],kind=die.kind,sides=handSidesFor(run,index),id=die.face;
  const face=handFaces[id],side=face?sides.indexOf(id):-1,up=Math.max(0,side);
  const special=model.specials.find(s=>s.slot===index),mixed=kind==='special';
  const matching=!!pattern&&pattern.slots.includes(index),spare=kind==='number'&&!!pattern&&!pattern.numberSlots.includes(index);
  const joined=!!special?.link?.active||(matching&&huConnections(model).active.length>0);
  const label=face?(face.short||face.name):kind==='number'?'Die '+(index-2):huFamilies[kind];
  const valueCue=face?.kind==='number'?huSixCues[model.fieldSixMode]:handFaceRule[id]?.cue;
  let support=!face||kind==='number'?'':valueCue||'';
  if(mixed&&face){
    if(special&&!special.active)support=special.rule;
    else if(special?.link?.active)support='◆ '+special.link.effect;
    else if(special?.partner!=null)support='↔ '+handFaces[run.dice[special.partner].face].short;
  }
  const live=!!face&&run.phase==='battle',focused=live&&huSelected===index,more=run.rollsUsed<handRollLimit(run);
  const gesture=more?(die.held?'Tap to release':'Tap to hold'):'Tap for details';
  const state=face?(die.held?'Held. ':'')+gesture:'Awaiting your roll';
  const accessible=[...new Set([huFamilies[kind]+' die '+(index<3?index+1:index-2),face?.name,special?.rule,support,spare?'Spare die':'',matching?'Scores in '+pattern.name:'',joined?'Active combo link':'',state].filter(Boolean))].join('. ');
  const panels=sides.map((symbol,n)=>{
    const role=handFaces[symbol].kind;
    const stamp=mixed&&!face?'<span class="huUnknown">?</span>':tdStamp(symbol,role,!face);
    return '<i class="tdFace huSide-'+role+(n===up?' tdUp':'')+'" style="--td-normal:'+tdNormals[n]+'">'+stamp+'</i>';
  }).join('');
  const classes='tdDie td-'+(mixed&&face?face.kind:kind)+(mixed?' huMixedDie':'')+(face?'':' tdPending')+(die.held?' tdHeld':'')+(focused?' tdFocused':'')+(rolling&&face?' tdRolling':'')+(support?' tdScored':'');
  const attrs='data-n="'+index+'" data-hu-match="'+matching+'" data-hu-linked="'+joined+'" data-hu-counted="'+Boolean(pattern?.numberSlots?.includes(index))+'" aria-label="'+huEsc(accessible)+'"'+
    (live?'':' disabled')+(live&&more?' aria-pressed="'+die.held+'"':'')+(focused?' aria-current="true" aria-describedby="huDiceInfo"':'')+
    ' style="--td-delay:'+(index%5)*24+'ms;--td-lean:'+[-3,3,-2,2,-2,1,-3,2,-1][index]+'deg"';
  const pairing=special?.partner!=null?[index,special.partner].sort((a,b)=>a-b).map(i=>huLetters[i]).join('↔'):'';
  const badge=[joined?'◆':matching?'×':'',pairing||(!joined&&mixed&&face?huLetters[index]:'')].filter(Boolean).join(' ');
  const dock='<span class="tdDock" aria-hidden="true"><span class="tdShadow"></span><span class="tdThrow"><span class="tdPose"><span class="tdCore" style="--td-up:'+tdUpright[up]+'">'+panels+'</span></span></span>'+
    (badge?'<span class="huDieMark">'+badge+'</span>':'')+(die.held?'<span class="tdHoldMark">✓</span>':'')+'</span>';
  return huBtn('huHold',dock+'<span class="tdLabel"><span class="tdCaption">'+huEsc(label)+(spare?' · spare':'')+'</span>'+(support?'<span class="tdCue">'+huEsc(support)+'</span>':'')+'</span>',classes,attrs);
}
function huNumberTitle(model){
  const pattern=model.pattern;
  if(!pattern)return huBtn('huPattern','<strong>Number hand</strong><small>Roll six · score five</small>','huPattern');
  const near=model.near,links=huConnections(model);
  const bonus=Math.floor(pattern.sum/handPipDivisor);
  const pipText=pattern.sum+' pips · '+(bonus?'+'+handPoints(bonus)+(model.dud?' with a soldier':' base damage'):(handPipDivisor-pattern.sum)+' short of +'+handPoints(1));
  return huBtn('huPattern','<strong>'+huEsc(pattern.name)+' <b>×'+pattern.multiplier+'</b></strong><small>'+huEsc(pipText)+'</small>'+
    (links.active.length?'<small class="huLinkNames">◆ '+huEsc(links.names)+'</small>':near?'<small class="huNear" title="'+huEsc(near.text)+'">'+huEsc(near.compact)+'</small>':''),'huPattern','aria-label="'+huEsc(pattern.name+', times '+pattern.multiplier+'. '+pipText+'. '+(links.active.length?'Linked to '+links.names+'. ':'')+(near?near.text:'See all combinations.'))+'"');
}
function huHand(run,mode,model,rolling){
  const action=mode==='action',key=action?'huRollAction':'huRollNumbers',slots=huGroups[mode],has=action?run.dice[0].face:run.dice[3].face;
  const mixed=handIsMixed(run),limit=handRollLimit(run);
  const linked=huConnections(model).active;
  const guide=!mixed?'Soldier · weapon · action':!has?'Any die can roll any role':model.dud?'No soldier · no shot':
    linked.length?'◆ '+huName(linked.length,'combo link active','combo links active'):'Tap to see face links';
  const title=action?huBtn('huLinks','<strong>'+(mixed?'Special dice':'Action hand')+'</strong><small>'+guide+' ›</small>','huHandTitle','aria-haspopup="dialog"'):huNumberTitle(model);
  const held=slots.filter(n=>run.dice[n]?.held).length;
  const text=action?(mixed?'Roll specials':'Roll action'):'Roll numbers';
  const mustUseOther=run.rollsUsed===limit-1&&!run.dice[action?3:0].face;
  const detail=run.rollsUsed===limit?'Throws spent':!action&&run.dice.length===8?'Adds 6th die':mustUseOther?(action?'Need numbers':'Need specials'):has?(held===slots.length?'All held':(slots.length-held)+' loose'):(slots.length+' dice');
  return '<section class="huHand '+(action?'huActionHand':'huNumberHand')+'"><header>'+title+
    huBtn(key,'<b>'+text+'</b><small>'+detail+'</small>','huRollOne',handCanRoll(run,mode)?'':'disabled')+'</header>'+
    '<div class="tdRack huRack '+(action?'huActionsRack':'huNumbersRack')+'" aria-label="'+(action?(mixed?'Three mixed special dice':'Three action dice'):'Six number dice')+'">'+
    slots.filter(n=>run.dice[n]).map(n=>huDie(run,n,model,rolling.includes(n))).join('')+'</div></section>';
}
function huTable(run,p,model,rolling){
  const held=run.dice.filter(d=>d.held).length;
  const loose=huGroups.both.length-held;
  const detail=run.rollsUsed>=handRollLimit(run)?'Throws spent':held?loose+' loose · '+held+' held':'All '+loose+' dice';
  return '<section class="huTable">'+huHand(run,'action',model,rolling)+huHand(run,'numbers',model,rolling)+
    '<footer class="huRollFooter">'+huBtn('huRollBoth','<b>Roll both</b><small>'+detail+'</small>','huRollBoth',handCanRoll(run,'both')?'':'disabled')+
    huBtn('huAttack',p.win?(run.step===handPositions.length-1?'Win operation':'Secure position'):p.ready&&p.dud?'End hand':'Attack','triPrimary',p.ready?'':'disabled')+'</footer></section>';
}
function huFaceInfo(run,p,model){
  const die=run.dice[huSelected],face=die?.face&&handFaces[die.face];
  if(!face){
    const opening=run.step===0&&run.turn===1?'Roll both. Hold dice in either row and reroll the rest. Each friendly figure is one troop.':'Hold dice in either row. Roll one row or throw both together.';
    return '<div class="huOpening"><b>Form your attack</b><span>'+opening+'</span></div>';
  }
  const number=face.kind==='number',pattern=model.pattern;
  let rule;
  if(number){
    if(huSelected===2&&die.face==='pip6')rule=p.dud&&p.fieldSixMode==='aim'?'Aim needs a soldier.':huSixExplanation(p.fieldSixMode,pattern);
    else if(!pattern)rule='Roll the number hand to form a set.';
    else if(!pattern.numberSlots.includes(huSelected))rule='Spare die. Only the best five count toward the pattern and damage.';
    else{
      const match=pattern.slots.includes(huSelected),links=huConnections(model);
      rule=(match?'Matches '+pattern.name+'. ':'')+face.value+' of '+pattern.sum+' counted pips.'+(match&&links.active.length?' ◆ Activates '+links.names+'.':'');
    }
  }else{
    const special=model.specials.find(s=>s.slot===huSelected);
    if(!special)rule=handFaceRule[die.face]?.description||'';
    else{
      const base=special.active&&['person','weapon'].includes(special.kind)?' · +10 base':'';
      rule=(special.active?special.rule+base+'. ':'')+huLinkExplanation(special,pattern);
    }
  }
  const title=number&&huSelected===2?(handIsMixed(run)?'Special six':'Action six'):number?'Number '+face.value:face.name;
  const state=run.rollsUsed>=handRollLimit(run)?(die.held?'Held · final throw':'Final throw'):die.held?'Held on every roll':'Loose · tap die to hold';
  return huBtn('huFaceDetails','<span><b>'+huEsc(title)+'</b><small>'+huEsc(state)+'</small></span><span>'+huEsc(rule)+'</span>','huDiceInfo','id="huDiceInfo" data-n="'+huSelected+'"');
}
function huForecast(run,p){
  const surge=p.surge&&!p.win?'Surge · hits on '+p.pressure.hitAt+'+':'';
  if(!p.ready){
    if(!run.rollsUsed&&handCanSpecialize(run))return huBtn('huSpecialty','<span><strong>Choose company specialty</strong><small>'+huEsc(surge||huName(p.pressure.dice,'enemy reply die','enemy reply dice'))+'</small></span><b aria-hidden="true">›</b>','huForecast huSpecialtyPrompt','aria-haspopup="dialog"');
    const pending=!run.dice[0].face&&!run.dice[3].face?'Roll your first hand':!run.dice[0].face?(handIsMixed(run)?'Roll the special dice':'Roll the action hand'):'Roll the number hand';
    return '<div class="huForecast huMissing"><span><strong>'+pending+'</strong><small>'+huLiving(run.enemies).length+' enemy reply dice</small></span><b>'+(surge||run.rollsUsed+' / '+handRollLimit(run)+' throws')+'</b></div>';
  }
  const chance=p.pressure;
  const reply=p.win?(run.step===handPositions.length-1?'Wins operation':'Secures position'):chance.dice+' reply '+(chance.dice===1?'die':'dice');
  const utility=[p.groundGain?'+'+p.groundGain+' ground':'',p.cover?p.cover+' cover':'',p.heal?'recover '+p.heal:''].filter(Boolean).join(' · ');
  const retry=run.rollsUsed===handRollLimit(run)?'End hand for the enemy reply':handCanRoll(run,'action')?'Reroll specials for a soldier':'Release a special die to reroll';
  const equation=p.dud?(utility?utility+' · ':'')+retry:handPointEquation(p);
  const effect=p.dud?'No soldier · 0 damage':(p.armorSpent?'−':'')+handPoints(p.armorSpent)+' armor · '+(p.damage?'−':'')+handPoints(p.damage)+' enemy HP';
  const bonus=p.directBonus?'Hunter +'+handPoints(p.directBonus)+' damage':p.retreatPrevented?'Support saves '+p.retreatPrevented+' ground':'';
  const trigger=bonus?'<small class="huTriggered" data-hu-trigger="'+huEsc(p.specialty)+'">'+huEsc(bonus)+'</small>':'';
  return '<div class="huForecastRow">'+huBtn('huDetails','<span><strong>'+huEsc(effect)+'</strong><small class="huEquation">'+huEsc(equation)+'</small></span>'+
    '<b>'+huEsc(reply)+trigger+'<small>'+huEsc(p.win?'No enemy reply':surge||'How it adds up ›')+'</small></b>','huForecast huAttackForecast','data-hu-win="'+p.win+'" aria-label="'+huEsc((p.dud?effect+'. '+equation:'Attack spends '+handPoints(p.armorSpent)+' armor and removes '+handPoints(p.damage)+' enemy hit points. '+handPointFormula(p))+'. '+(bonus?bonus+'. ':'')+reply+'. '+(p.win?'No enemy reply. ':surge?surge+'. ':'')+'See breakdown.')+'"')+
    (p.canFocus?huBtn('huAim','<b>Aim</b><small>#'+(run.enemies.findIndex(e=>e.id===p.targetId)+1)+'</small>','huAim'):'')+'</div>';

}
function huReceiptButton(report){
  const result=handReceiptOutcome(report);
  const reply=report.enemyDice.length?huName(report.enemyDice.length,'enemy reply die','enemy reply dice')+', '+huName(report.losses,'troop lost','troops lost'):'No enemy reply';
  return huBtn('huLast',handFieldReceipt(report),'huReceipt','aria-label="'+huEsc('Last attack. '+result.attack+'. '+reply+'. View details.')+'"');
}
function huBoard(run,p,model){
  const last=run.report&&!run.rollsUsed;
  return '<section class="huBoard">'+huStatus(run,p)+'<div class="huFieldHost">'+handField(run,p,[huSelected])+'</div>'+
    (last?huReceiptButton(run.report):huFaceInfo(run,p,model))+
    huForecast(run,p)+'</section>';
}
function huOwnedEffect(run,reward){
  const rank=Number(run.upgrades[reward.id]);
  switch(reward.id){
    case 'recruit':return 'Troop capacity is '+run.maxTroops+'.';
    case 'training':return '+'+handPoints(rank)+' base damage on attack 1 and every fourth attack at each position.';
    case 'scout':return 'Start each position with '+rank+' ground. Gain '+rank+' cover on its first three attacks.';
    default:return reward.description;
  }
}
function huKit(){
  const run=huRun,owned=handRewards.filter(r=>run.upgrades[r.id]);
  const specialty=handSpecialties.find(s=>s.id===run.specialty);
  const section=specialty?'<section class="huKitSpecialty" data-hu-specialty="'+specialty.id+'"><h3>'+huEsc(specialty.name)+'</h3><p>'+huEsc(specialty.description)+'</p></section>':handCanSpecialize(run)?huBtn('huSpecialty','Choose company specialty','triPrimary','aria-haspopup="dialog"'):run.phase==='battle'?'<p>Choose a company specialty after your fifth attack.</p>':'';
  const rows=owned.map(r=>'<div data-upgrade="'+r.id+'"><dt>'+huEsc(r.name)+'<small>'+(r.once?'Fitted':'Rank '+run.upgrades[r.id])+'</small></dt><dd>'+huEsc(huOwnedEffect(run,r))+'</dd></div>').join('');
  const preview=run.step===0&&run.phase==='battle'?'<section class="huKitPreview"><h3>First reward</h3><p>Secure '+huEsc(run.position.name)+' to choose one upgrade. Every choice regroups up to '+handRegroup+' troops.</p><dl>'+handRewards.map(r=>'<div><dt>'+huEsc(r.name)+'</dt><dd>'+huEsc(r.description)+'</dd></div>').join('')+'</dl></section>':'';
  huSheet('Company kit','<section class="huKitOwned"><h3>'+huEsc(run.position.name)+'</h3><p>'+run.troops+' / '+run.maxTroops+' troops'+(owned.length||specialty?'':' · Standard issue')+'</p>'+(rows?'<dl>'+rows+'</dl>':'')+'</section>'+section+preview,'kit');
}
function huSpecialty(){
  huSheet('Choose company specialty','<p>Choose one for this operation. It takes effect immediately and lasts until the operation ends.</p><div class="huSpecialtyChoices">'+handSpecialties.map(s=>huBtn('huSpecialize','<b>'+huEsc(s.name)+'</b><span>'+huEsc(s.description)+'</span>','triChoice','data-id="'+s.id+'"')).join('')+'</div>','specialty');
}
function huSpecialtyEffect(p){
  if(p.directBonus)return '<p class="huSpecialtyEffect"><b>Hunter section</b> deals '+handPoints(p.directBonus)+' direct damage to enemy '+(p.targetId+1)+' before the normal attack. This damage is included in enemy HP lost.</p>';
  if(p.retreatPrevented)return '<p class="huSpecialtyEffect"><b>Support section</b> saves '+p.retreatPrevented+' ground during the surge. The company finishes with '+p.endGround+' ground.</p>';
  return '';
}
function huRewardChoice(run,reward){
  const next=handRewardPreview(run,reward.id);
  if(!next)return '';
  return huBtn('huReward','<b>'+huEsc(reward.name)+'</b><span>'+huEsc(reward.description)+'</span>'+
    '<span class="huTroopAfter">Troops '+run.troops+' → '+next.troops+' / '+next.maxTroops+'</span>','triChoice','data-id="'+reward.id+'" aria-pressed="'+(huReward===reward.id)+'"');
}
function huAfter(run){
  const reward=run.phase==='reward',victory=run.phase==='victory';
  return huNav(run)+'<section class="triAfter huAfter"><div><span class="triOverline">'+(reward?'Position secured':victory?'Operation complete':'Operation ended')+'</span><h2>'+huEsc(reward?run.position.name:victory?'Front secured':'Company overrun')+'</h2>'+
    '<p>'+huName(run.troops,'company troop','company troops')+' remaining.'+(reward?' Every reward restores '+handRegroup+' troops, up to capacity.':'')+'</p>'+
    (reward?'':handRecordDebrief(run))+(run.report?huReceiptButton(run.report):'')+'</div>'+
    (reward?'<div class="triRewards"><h3>Choose a reward</h3>'+handRewards.map(r=>huRewardChoice(run,r)).join('')+'</div>':'')+
    '<footer>'+(reward?huBtn('huAdvance','Next position','triPrimary',huReward?'':'disabled'):huBtn('huHome','Return to title','triPrimary'))+'</footer></section>';
}
function huRender(rolling=[]){
  const active=huScreen==='run'&&huRun,battle=active&&huRun.phase==='battle';
  huRoot.className='triRoot huRoot '+(battle?'arena huBattle':active?'warroom triDebrief':'titleLaunch triHome');
  if(!active){huRoot.innerHTML=huHome();return;}
  if(!battle){huRoot.innerHTML=huAfter(huRun);return;}
  const p=handPreview(huRun),model=huPatternModel(huRun,p);
  if(!huRun.dice[huSelected].face){
    const first=huRun.dice.findIndex(d=>d.face);
    huSelected=first<0?0:first;
  }
  huRoot.innerHTML=huNav(huRun)+huBoard(huRun,p,model)+huTable(huRun,p,model,rolling);
}
function huTargetLabel(run,id){
  return 'Enemy '+(run.enemies.findIndex(e=>String(e.id)===String(id))+1);
}
function huTargetOptions(run,p){
  if(!p.canFocus)return '<p>Hits scatter across the enemy line. A Spotter, Scoped rifle or Called shot lets you choose a target.</p>';
  return '<section class="huTargets"><h3>Choose a target</h3><div>'+huLiving(run.enemies).map(e=>huBtn('huTarget','<b>'+huEsc(huTargetLabel(run,e.id))+'</b><small>'+handPoints(e.hp)+' / '+handPoints(e.maxHp)+' HP</small>','triChoice','data-id="'+huEsc(e.id)+'" aria-pressed="'+(String(p.targetId)===String(e.id))+'"')).join('')+'</div></section>';
}
function huAttackMath(p){
  if(p.dud)return '<p><b>No soldier · 0 attack damage.</b> Your '+huEsc(p.pattern.name)+' scores ×'+p.pattern.multiplier+', but you need a soldier to use its damage. An active ground, cover or recovery effect still applies.</p>';
  const equipped=p.specials?.find(s=>s.face==='rifleman');
  const rifle=equipped?.partner!=null?p.specials[equipped.partner].face:p.weapon;
  const names={'Command':'Starting attack','Rifle drill':'Rifleman with '+(handFaces[rifle]?.name||'rifle'),'Scout carbine':'Scout + Carbine',
    'Wounded line':'Veteran vs wounded line','Rifle range':'Service rifle on good ground',
    'Mortar range':'Field mortar on good ground or carried by a Spotter',
    'Steady fire':'Support gun with '+p.pattern.name};
  const terms=p.baseTerms.map(t=>huEsc(names[t.name]||t.name)+' +'+handPoints(t.value)).join(' · ');
  const wasted=handToUnits(handToPoints(p.rolledDamage)+handToPoints(p.directBonus||0)-handToPoints(p.armorSpent)-handToPoints(p.damage));
  return '<ol class="huMath"><li><b>Build the attack · '+handPoints(p.base)+' base</b><span>'+terms+'</span></li>'+
    '<li><b>Add the five dice · +'+handPoints(p.numberBonus)+'</b><span>'+p.pattern.values.join(' + ')+' = '+p.pattern.sum+' dots. Every '+p.pipDivisor+' dots add '+handPoints(1)+' base damage.</span></li>'+
    '<li><b>Multiply for '+huEsc(p.pattern.name)+' · ×'+p.multiplier+'</b><span>'+huEsc(handPointFormula(p))+'.</span></li>'+
    '<li><b>Apply the hit · '+handPoints(p.damage)+' enemy HP lost</b><span>'+handPoints(p.armorSpent)+' damage absorbed by shared armor ('+handPoints(p.beforeArmor)+' → '+handPoints(p.endArmor)+'). '+
    (p.pierced?handPoints(p.pierced)+' damage bypasses armor. ':'')+(p.directBonus?'Hunter adds '+handPoints(p.directBonus)+' direct damage, included in enemy HP lost. ':'')+
    (wasted>0?handPoints(wasted)+' excess damage after the last enemy falls.':'')+'</span></li></ol>';
}
function huReceiptDetail(report){
  if(!report)return;
  const totalHP=enemies=>handToUnits(enemies.reduce((n,e)=>n+handToPoints(e.hp),0));
  huSheet('Last attack',handFieldReceipt(report)+huAttackMath(report)+(report.retreatPrevented?huSpecialtyEffect(report):'')+
    '<p>Enemy HP '+handPoints(totalHP(report.beforeEnemies))+' → '+handPoints(totalHP(report.afterEnemies))+'. Armor '+handPoints(report.beforeArmor)+' → '+handPoints(report.endArmor)+'. '+huName(report.remainingEnemies,'enemy remains','enemies remain')+'.</p>');
}
function huPatterns(){
  const run=huRun&&huScreen==='run'&&huRun.phase==='battle'?huRun:null;
  const {pattern,near}=run?huPatternModel(run,handPreview(run)):{};
  huSheet('Number combinations',(pattern?'<p><b>'+huEsc(pattern.name)+' ×'+pattern.multiplier+'</b> · '+huEsc(pattern.values.join(' + '))+' = '+pattern.sum+' pips.</p>':'')+
    (near?'<p class="huNearDetail"><b>One die away</b> · '+huEsc(near.text)+'</p>':'')+
    '<p>A Pair turns 20 damage into 25 (20 × 1.25). When a combo gives a fraction of a point, round down once. For example, 37.5 deals 37.</p>'+
    '<div class="huRecipeList">'+handRecipes.map(r=>'<div><b>'+huEsc(r.name)+'</b><strong>×'+r.multiplier+'</strong><span>'+huEsc(r.rule)+'</span></div>').join('')+'</div>');
}
function huDetails(){
  const run=huRun,p=handPreview(run);
  const chance=p.pressure;
  const faces=p.activeFaces||[p.person,p.weapon,p.tactic];
  const coverSources=[p.goodGround?'good ground +1':'',faces.includes('smoke')?'Smoke +2':'',faces.includes('rally')?'Rally +1':'',p.linkCover?'combo links +'+p.linkCover:'',
    run.turn<=3&&run.upgrades.scout?'Forward scouts +'+run.upgrades.scout:''].filter(Boolean);
  const coverLine=coverSources.length?' Cover blocks up to '+huName(p.cover,'hit','hits')+' ('+coverSources.join(', ')+').':' You have no cover this hand.';
  const losses=chance.minLoss===chance.maxLoss?String(chance.minLoss):chance.minLoss+'–'+chance.maxLoss;
  huSheet('Attack breakdown',huAttackMath(p)+
    '<h3>Enemy reply</h3><p>'+(p.win?'You clear the last enemy before it can reply.':huName(chance.dice,'surviving enemy rolls one die','surviving enemies roll one die each')+'. Each roll of '+chance.hitAt+(chance.hitAt<6?' or higher':'')+' scores a hit. Each unblocked hit costs one troop.'+coverLine+' Possible troop losses this hand · '+losses+'.')+'</p>'+
    (p.heal?'<p>You recover '+huName(p.heal,'troop','troops')+' before the reply.</p>':'')+
    (p.retreatPrevented?huSpecialtyEffect(p):'')+huBtn('huGround','Ground '+p.beforeGround+' → '+p.attackGround+' for this shot · Why?','triQuiet')+
    huTargetOptions(run,p)+huBtn('huPattern','Number combinations','triQuiet'),'breakdown');
}
function huLinks(){
  const run=huRun,p=handPreview(run);
  if(!handIsMixed(run)){huSheet('Action hand','<p>This saved hand has one soldier die, one weapon die and one action die. The next hand uses three mixed special dice.</p>');return;}
  const fielded=(p.specials||[]).filter(s=>s.face);
  const rows=fielded.map(s=>{
    const link=huLinkExplanation(s,p.pattern);
    return '<li><b>'+huLetters[s.slot]+' · '+huEsc(handFaces[s.face].name)+'</b> <small>'+huEsc(s.rule)+'</small>'+
      (link?'<span>'+huEsc(link)+'</span>':'')+'</li>';
  }).join('');
  const sides=huGroupsForHelp(run);
  huSheet('Special dice and links','<p>Each soldier contributes 10 base damage. Each soldier can carry one weapon for 10 more. Actions can support the whole squad. Without a soldier you can still gain ground, cover or recovery.</p>'+
    (rows?'<ul class="huLinksList">'+rows+'</ul>':'')+
    '<p>A ◆ marks a face and the numbers that activate its bonus. The bonus requires the exact combination you score. Base damage bonuses join the attack before the multiplier.</p>'+sides,'links');
}
function huGroupsForHelp(run){
  return huGroups.action.map(i=>'<details class="huSideList"><summary>Die '+huLetters[i]+' · six faces</summary><dl>'+
    handSidesFor(run,i).map(id=>{
      const f=handFaces[id],link=handFaceLinks[id];
      return '<div><dt>'+huEsc(f.name)+'</dt><dd>'+huEsc(link?link.label+' → '+link.effect:'Scores as a six or grants Aim')+'</dd></div>';
    }).join('')+'</dl></details>').join('');
}
function huFaceDetails(){
  const run=huRun,die=run.dice[huSelected],f=handFaces[die.face];
  if(!f)return;
  const p=handPreview(run),special=p.specials?.find(s=>s.slot===huSelected);
  const six=huSelected===2&&p.fieldSixMode;
  const options=handSidesFor(run,huSelected).map(id=>handFaces[id].short||handFaces[id].name);
  const description=six?(special&&!special.active?special.rule+'.':huSixExplanation(p.fieldSixMode,p.pattern)):f.kind==='number'?'The five scoring dice determine the multiplier. Every '+handPipDivisor+' counted pips add '+handPoints(1)+' base damage to a soldier’s attack.':handFaceRule[die.face]?.description||'';
  const link=huLinkExplanation(special,p.pattern);
  const attack=special?.active&&['person','weapon'].includes(special.kind)?' Adds 10 base damage.':'';
  const role=special?.active||!link?special?.rule+'.':'';
  huSheet(six?'Special six':f.name,'<p>'+huEsc(description)+'</p>'+
    (special?'<p><b>'+huEsc(role)+'</b>'+attack+' '+huEsc(link)+'</p>':'')+
    '<p><b>Six equally likely faces</b> · '+huEsc(options.join(' · '))+'</p>'+(p.ready?'<p><b>'+huEsc(handPointFormula(p))+'</b></p>':'')+
    (f.kind==='number'?huBtn('huPattern','See number combinations','triQuiet'):p.ready?huBtn('huDetails','See attack breakdown','triQuiet'):''));
}
function huMenu(){
  const active=huRun&&!huFinished(huRun);
  huSheet('Command menu','<div class="triMenuList">'+huBtn('huHelp','How to play','triQuiet')+(huScreen==='run'?huBtn('huHome','Return to title','triQuiet'):'')+
    (active?huBtn('huRestart','Start a new operation','triQuiet'):'')+(huRun?.report?huBtn('huLast','Last attack and enemy dice','triQuiet'):'')+
    huBtn('huBackup','Copy or restore a save','triQuiet')+'<a class="triLink" data-do="huLegacy" href="triads.html">Earlier dice campaigns</a></div>');
}
function huAdvanceExample(useAdvance){
  // The example goes through the live forecast without touching the player's operation.
  const demo=handNew(1);
  demo.ground=1;demo.armor=2;demo.rollsUsed=1;
  [useAdvance?'advance':'rally','rifle','engineer','pip2','pip2','pip4','pip5','pip6','pip1'].forEach((face,i)=>{demo.dice[i].face=face;});
  const p=handPreview(demo);
  const choices=[['rally','Rally'],['advance','Advance']].map(([id,label])=>
    huBtn('huExample',label,'triChoice','data-id="'+id+'" aria-pressed="'+((id==='advance')===useAdvance)+'"')).join('');
  huSheet('Try Advance','<p>Practice hand at Normandy. You have 1 ground and an Engineer carrying a Service rifle. Your Pair activates the rifle’s +10 base damage link. Switch the action to compare the same six numbers.</p>'+
    '<div class="huDemoChoices">'+choices+'</div><p aria-live="polite"><b>Ground '+p.beforeGround+' → '+p.attackGround+' · '+p.cover+' cover</b><br>'+
    (p.goodGround?'Advance reaches good ground at 3. Your rifle gains another '+handPoints(1)+' base damage, and cover can block one hit.':'Rally gives 1 cover. You stay at 1 ground, below the rifle’s range bonus.')+'</p>'+
    huAttackMath(p),'example');
  huBody.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
}
function huHelp(){
  const legacy=huRun&&!huFinished(huRun)&&!handIsMixed(huRun);
  const start=legacy?'This saved hand has five throws and dedicated soldier, weapon and action dice. After this hand, you get three throws and three mixed special dice.':
    'You have three throws per hand. Roll either set on its own, or roll both. Each special die mixes soldiers, weapons and actions.';
  huSheet('How to play','<p><b>Roll your two hands.</b> '+start+' Your best five of six number dice score. Ties use the higher five-die total.</p>'+
    '<p><b>Build a squad.</b> A soldier attacks for 10 base damage. One weapon can join each soldier for 10 more. Actions support the squad. A hand without a soldier can still use ground, cover and recovery.</p>'+
    '<p><b>Look for ◆ links.</b> A face can trigger an extra effect when its exact number combination scores. Tap a special die to inspect its link. The diamond appears on both ends of an active link.</p>'+
    '<p><b>Hold the faces you want.</b> Tap any rolled special or number die to hold it. Tap it again to release it. Roll both spends one throw and rerolls every loose die across the two rows. Roll specials or Roll numbers to reroll loose dice in just that row.</p>'+
    '<p><b>Choose when to attack.</b> Tap the attack forecast to see how your soldier, weapon and action build damage. A total of '+handPipDivisor+' or more dots on your five scoring dice adds '+handPoints(1)+' base damage, then your number combination multiplies the total. Each enemy left alive rolls one reply die, even if wounded. Only clearing the enemy troops takes the position.</p><p><b>Advance for good ground.</b> Advance moves you forward 2 before the shot. At Normandy, 3 ground gives 1 cover and improves rifle and mortar damage. Tap Ground on any battlefield to see its threshold and this hand’s movement.</p>'+huBtn('huExample','Try Advance with example dice','triQuiet')+huBtn('huPattern','See number combinations','triQuiet'));
}
function huBackup(){
  huSheet('Save backup','<label for="huBackupText">Copy your save or paste a backup to restore.</label><textarea id="huBackupText" spellcheck="false"></textarea><div class="triTargets">'+(huRun?huBtn('huCopy','Copy save','triQuiet'):'')+huBtn('huSaveRead','Restore save','triQuiet')+'</div>');
  huBody.querySelector('textarea').value=huRun?handExport(huRun):'';
}
async function huSubmit(){
  if(huBusy||huRun?.phase!=='battle')return;
  const run=huRun,field=huRoot.querySelector('.huFieldHost'),report=handAttack(run);
  if(!report)return;
  huBusy=true;huRoot.querySelectorAll('button[data-do]').forEach(b=>b.disabled=true);huPersist();huClose();
  const beat=b=>{
    if(!field?.isConnected)return;
    const put=(key,value)=>{const el=huRoot.querySelector('[data-hu-'+key+']');if(el&&value!=null)el.textContent=String(value);};
    for(const [key,value,max] of [['troops',b.troops,run.maxTroops],['enemies',huLiving(b.enemies).length,run.enemies.length],['armor',b.armor,run.maxArmor]]){
      const fill=huRoot.querySelector('[data-hu-meter="'+key+'"] > i');
      if(fill)fill.style.width=(value/Math.max(1,max)*100)+'%';
    }
    put('troops',b.troops);put('ground',b.ground);put('armor',handPoints(b.armor));if(b.enemies)put('enemies',huLiving(b.enemies).length);
  };
  try{if(run===huRun)await handAttackField(field,report,beat);}
  finally{huBusy=false;huSelected=0;huReward='';huRender();}
}
function huRollGroup(mode){
  const run=huRun,slots=huGroups[mode];
  const changed=slots.filter(n=>!run.dice[n]?.held);
  if(!handRoll(run,mode))return;
  if(!slots.includes(huSelected)||!run.dice[huSelected].face)huSelected=changed[0];
  if(!huPersist()&&huScreen==='home')return;
  huRender(changed);
}
async function huClick(event){
  const el=event.target.closest('[data-do]');if(!el||el.disabled||huBusy)return;
  const act=el.dataset.do,n=Number(el.dataset.n),run=huRun;
  if(act==='huClose'){huClose();return;}
  if(act==='huMenu'){huMenu();return;}
  if(act==='huHome'){huClose();huScreen='home';huRender();return;}
  if(act==='huExample'){huAdvanceExample(el.dataset.id==='advance');return;}
  if(act==='huHelp'){huHelp();return;}
  if(act==='huLast'){huReceiptDetail(run?.report);return;}
  if(act==='huPattern'){huPatterns();return;}
  if(act==='huBackup'){huBackup();return;}
  if(act==='huStart'){if(!run||huFinished(run))huNew();return;}
  if(act==='huContinue'){huClose();huScreen='run';huRender();return;}
  if(act==='huRestart'){huSheet('Start a new operation?','<p>This replaces your current two-hand campaign. Copy a backup from Menu to keep it.</p>'+huBtn('huReplace','Start new operation','triPrimary'));return;}
  if(act==='huReplace'){huNew();return;}
  if(act==='huCopy'){
    const box=huBody.querySelector('textarea');box.value=handExport(run);
    try{await navigator.clipboard.writeText(box.value);huTell('Save copied.');}catch{box.focus();box.select();huTell('Save selected. Tap Copy.');}return;
  }
  if(act==='huSaveRead'){
    huRestore=handImport(huBody.querySelector('textarea').value);if(!huRestore){huTell('This save could not be read.');return;}
    huSheet('Restore this operation?','<p>'+huEsc(huRestore.position.name)+' · '+huName(huRestore.troops,'company troop','company troops')+' remaining.</p>'+huBtn('huRestore','Restore operation','triPrimary'));return;
  }
  if(act==='huRestore'&&huRestore){huRun=huRestore;huRestore=null;huReward='';huSelected=0;huScreen='run';huClose();huPersist();huRender();return;}
  if(!run||huScreen!=='run')return;
  if(act==='huGround'&&run.phase==='battle'){huSheet('Ground and advancing',huGroundGuide(run,handPreview(run))+huBtn('huExample','Try Advance with example dice','triQuiet'),'ground');return;}
  if(act==='huKit'){huKit();return;}
  if(act==='huLinks'&&run.phase==='battle'){huLinks();return;}
  if(act==='huSpecialty'&&handCanSpecialize(run)){huSpecialty();return;}
  if(act==='huSpecialize'&&handSpecialize(run,el.dataset.id)){
    huClose();huPersist();huRender();
    if(huScreen==='run'){huTell(handSpecialties.find(s=>s.id===run.specialty).name+' joined the company.');huRoot.querySelector('[data-do=huKit]')?.focus({preventScroll:true});}
    return;
  }
  if(act==='huReward'&&run.phase==='reward'){huReward=el.dataset.id;huRender();return;}
  if(act==='huAdvance'&&handAdvance(run,huReward)){huReward='';huSelected=0;huPersist();huRender();return;}
  if(run.phase!=='battle')return;
  if(act==='huRollAction'||act==='huRollNumbers'||act==='huRollBoth'){huRollGroup(act==='huRollBoth'?'both':act==='huRollAction'?'action':'numbers');return;}
  if(act==='huHold'&&Number.isInteger(n)&&run.dice[n]?.face){
    huSelected=n;if(run.rollsUsed<handRollLimit(run)&&handHold(run,n))huPersist();huRender();
    huRoot.querySelector('[data-do="huHold"][data-n="'+n+'"]')?.focus({preventScroll:true});return;
  }
  if(act==='huTarget'){
    const enemy=run.enemies.find(e=>String(e.id)===el.dataset.id&&e.hp>0);if(!enemy||!handTarget(run,enemy.id))return;
    const opened=huDialog.open,fromDetails=huDialog.dataset.sheet==='breakdown';huPersist();huRender();if(opened&&huScreen==='run'){if(fromDetails)huDetails();else huClose();huTell('Aiming at '+huTargetLabel(run,enemy.id));}return;
  }
  if(act==='huAim'){const p=handPreview(run);if(p.canFocus)huSheet('Aim this attack',huTargetOptions(run,p));return;}
  if(act==='huFaceDetails'){huFaceDetails();return;}
  if(act==='huDetails'&&handPreview(run).ready){huDetails();return;}
  if(act==='huAttack'){await huSubmit();}
}
huDialog.className='triDialog huDialog';
document.addEventListener('click',huClick);
huDialog.addEventListener('click',e=>{if(e.target===huDialog)huClose();});
window.addEventListener('storage',()=>{
  const next=handLoad();if(next.token===huToken)return;
  huRun=next.run;huToken=next.token;huScreen='home';huClose();huRender();huTell('Your latest operation is ready.');
});
if(location.hash==='#hands'){if(huRun){huScreen='run';huRender();}else huNew();}else huRender();
if(huInitial.broken||huInitial.recovered)huTell(huInitial.recovered?'Recovered the previous autosave.':'Save unavailable. Restore a backup from Menu.');
