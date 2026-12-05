import {handPoints,handToPoints,handToUnits,handPointEquation,handPointFormula} from './hand-points.mjs';
import {handNumberSlots,handFaces,handSidesFor,handHold,handRoll,handCanRoll,handPattern,handRecipes} from './hand-dice.mjs';
import {handNew,handPreview,handAttack,handAdvance,handTarget,handRewards,handRewardPreview,handPositions,handFaceRule,handPipDivisor,handRegroup,handSpecialties,handCanSpecialize,handSpecialize} from './hand-combat.mjs';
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
const huGroups={action:[0,1,2],numbers:handNumberSlots};
const huFamilies={person:'Soldier',weapon:'Weapon',tactic:'Action',number:'Number'};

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
    '<span class="triOverline">Western Front</span><h1>FOOTHOLD</h1><p>Build your squad with three action dice. Roll six number dice. Your best five power the attack.</p></div><div class="triTitleActions">'+
    (active?'<small>'+huEsc(huRun.position.name)+' · '+huName(huRun.troops,'troop','troops')+'</small>'+huBtn('huContinue','Continue operation','triPrimary'):huBtn('huStart','Start operation','triPrimary'))+
    handRecordTitle(huRun)+huBtn('huHelp','How to play','triQuiet')+(handHasPrevious()?'<a class="triLink" data-do="huLegacy" href="triads.html">Continue earlier campaign</a>':'')+'</div></div></section>';
}
function huNav(run){
  const position=(run.step+1)+' / '+handPositions.length;
  return '<header class="huNav triNav"><div class="huPosition"><h1>'+huEsc(run.position.name)+'</h1>'+
    huBtn('huKit','<span>'+position+' · <u>Company kit</u> ›</span>','huKitOpen','aria-haspopup="dialog" aria-label="'+huEsc('Company kit for '+run.position.name+', position '+(run.step+1)+' of '+handPositions.length)+'"')+'</div>'+
    '<span class="huTurn">Turn '+run.turn+'<small>Throw '+run.rollsUsed+' / 5</small></span>'+huBtn('huMenu','Menu','triQuiet')+'</header>';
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
  const moves=[p.person==='scout'?'Scout +1':'',p.weapon==='carbine'?'Carbine +1':'',
    p.tactic==='advance'?'Advance +2':p.tactic==='flank'?'Flank +1':''].filter(Boolean);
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
  return '<div class="huStatus"><div><small>Company health</small><strong><span data-hu-troops>'+run.troops+'</span> troops</strong></div>'+
    '<div><small>Enemy line</small><strong><span data-hu-enemies>'+living.length+'</span> alive</strong></div>'+
    '<div><small>Enemy armor</small><strong data-hu-armor>'+handPoints(run.armor)+'</strong></div>'+
    huGroundReadout(run,preview)+'</div>';
}
function huPatternModel(run,preview){
  const pattern=preview.pattern,near=pattern&&!preview.win?handTacticalHint(run,preview):null;
  return {pattern,near,fieldSixMode:preview.fieldSixMode};
}
const huSixCues={pending:'Six or Aim',aim:'Aim',number:'Scoring six'};
function huSixExplanation(mode,pattern){
  if(mode==='number')return 'The six improves your set to '+pattern.name+' ×'+pattern.multiplier+' and counts in your five.';
  if(mode==='aim')return 'Your number dice already make the best set. The action six gives you Aim to choose an enemy.';
  return 'Roll your numbers. The six joins a stronger set or gives you Aim.';
}
function huDie(run,index,model,rolling){
  const pattern=model.pattern;
  const die=run.dice[index],kind=die.kind,sides=handSidesFor(run,index),id=die.face;
  const face=id?handFaces[id]:null,side=face?sides.indexOf(id):-1,up=Math.max(0,side),matching=!!pattern&&pattern.slots.includes(index);
  const spare=kind==='number'&&!!pattern&&!pattern.numberSlots.includes(index);
  const label=face?(face.short||face.name):kind==='number'?'Die '+(index-2):huFamilies[kind];
  const support=face&&kind!=='number'?(face.kind==='number'?huSixCues[model.fieldSixMode]:handFaceRule[id]?.cue||''):'';
  const live=!!face&&run.phase==='battle',focused=live&&huSelected===index;
  const state=!face?'Awaiting your roll':run.rollsUsed===5?'Tap for details':die.held?'Held. Tap to release':'Tap to hold';
  const accessible=[huFamilies[kind]+' die '+(index<3?index+1:index-2),face?.name,support,spare?'Spare die':'',matching?'Scores in '+pattern.name:'',state].filter(Boolean).join('. ');
  const panels=sides.map((symbol,n)=>'<i class="tdFace'+(n===up?' tdUp':'')+'" style="--td-normal:'+tdNormals[n]+'">'+tdStamp(symbol,kind,!face)+'</i>').join('');
  const classes='tdDie td-'+kind+(face?'':' tdPending')+(die.held?' tdHeld':'')+(focused?' tdFocused':'')+(rolling&&face?' tdRolling':'')+(support?' tdScored':'');
  const attrs='data-n="'+index+'" data-hu-match="'+matching+'" data-hu-counted="'+Boolean(pattern?.numberSlots?.includes(index))+'" aria-label="'+huEsc(accessible)+'"'+
    (live?'':' disabled')+(live&&run.rollsUsed<5?' aria-pressed="'+die.held+'"':'')+(focused?' aria-current="true" aria-describedby="huDiceInfo"':'')+
    ' style="--td-delay:'+(index%5)*24+'ms;--td-lean:'+[-3,3,-2,2,-2,1,-3,2,-1][index]+'deg"';
  const dock='<span class="tdDock" aria-hidden="true"><span class="tdShadow"></span><span class="tdThrow"><span class="tdPose"><span class="tdCore" style="--td-up:'+tdUpright[up]+'">'+panels+'</span></span></span>'+
    (die.held?'<span class="tdHoldMark">✓</span>':'')+'</span>';
  return huBtn('huHold',dock+'<span class="tdLabel"><span class="tdCaption">'+huEsc(label)+(spare?' · spare':'')+'</span>'+(support?'<span class="tdCue">'+huEsc(support)+'</span>':'')+'</span>',classes,attrs);
}
function huNumberTitle(model){
  const pattern=model.pattern;
  if(!pattern)return huBtn('huPattern','<strong>Number hand</strong><small>Roll six · score five</small>','huPattern');
  const near=model.near;
  return huBtn('huPattern','<strong>'+huEsc(pattern.name)+' <b>×'+pattern.multiplier+'</b></strong><small>'+huEsc(pattern.values.join(' + '))+' = '+pattern.sum+'</small>'+
    (near?'<small class="huNear" title="'+huEsc(near.text)+'">'+huEsc(near.compact)+'</small>':''),'huPattern','aria-label="'+huEsc(pattern.name+', times '+pattern.multiplier+'. '+(near?near.text:'See all combinations.'))+'"');
}
function huHand(run,mode,model,rolling){
  const action=mode==='action',key=action?'huRollAction':'huRollNumbers',slots=huGroups[mode],has=action?run.dice[0].face:run.dice[3].face;
  const title=action?'<div class="huHandTitle"><strong>Action hand</strong><small>Soldier · weapon · action</small></div>':huNumberTitle(model);
  const held=slots.filter(n=>run.dice[n]?.held).length;
  const text=action?'Roll action':'Roll numbers';
  const mustUseOther=run.rollsUsed===4&&!run.dice[action?3:0].face;
  const detail=!action&&run.dice.length===8?'Adds 6th die':mustUseOther?(action?'Need numbers':'Need actions'):has?(held===slots.length?'All held':(slots.length-held)+' loose'):(slots.length+' dice');
  return '<section class="huHand '+(action?'huActionHand':'huNumberHand')+'"><header>'+title+
    huBtn(key,'<b>'+text+'</b><small>'+detail+'</small>','huRollOne',handCanRoll(run,mode)?'':'disabled')+'</header>'+
    '<div class="tdRack huRack '+(action?'huActionsRack':'huNumbersRack')+'" aria-label="'+(action?'Three action dice':'Six number dice')+'">'+
    slots.filter(n=>run.dice[n]).map(n=>huDie(run,n,model,rolling.includes(n))).join('')+'</div></section>';
}
function huTable(run,p,model,rolling){
  const held=run.dice.filter(d=>d.held).length;
  const detail=held?'Clears '+held+' held':'All 9 dice';
  return '<section class="huTable">'+huHand(run,'action',model,rolling)+huHand(run,'numbers',model,rolling)+
    '<footer class="huRollFooter">'+huBtn('huRollBoth','<b>Roll both</b><small>'+detail+'</small>','huRollBoth',handCanRoll(run,'both')?'':'disabled')+
    huBtn('huAttack',p.win?(run.step===handPositions.length-1?'Win operation':'Secure position'):'Attack','triPrimary',p.ready?'':'disabled')+'</footer></section>';
}
function huFaceInfo(run,p,model){
  const die=run.dice[huSelected],face=die?.face&&handFaces[die.face];
  if(!face){
    const opening=run.step===0&&run.turn===1?'Each soldier on your side is one troop. Keep at least one alive.':'Roll either hand, or roll both together.';
    return '<div class="huOpening"><b>Form your attack</b><span>'+opening+'</span></div>';
  }
  const number=face.kind==='number',pattern=model.pattern;
  let rule;
  if(number){
    if(huSelected===2&&die.face==='pip6')rule=huSixExplanation(p.fieldSixMode,pattern);
    else if(!pattern)rule='Roll the number hand to form a set.';
    else if(!pattern.numberSlots.includes(huSelected))rule='Spare die. Only the best five count toward the pattern and damage.';
    else rule=(pattern.slots.includes(huSelected)?'Matches '+pattern.name+'. ':'')+face.value+' of the '+pattern.sum+' pips in this attack.';
  }else rule=handFaceRule[die.face]?.description||'';
  const title=number&&huSelected===2?'Action six':number?'Number '+face.value:face.name;
  const state=run.rollsUsed>=5?'Final throw':die.held?'Held for this hand':'Loose · tap die to hold';
  return huBtn('huFaceDetails','<span><b>'+huEsc(title)+'</b><small>'+huEsc(state)+'</small></span><span>'+huEsc(rule)+'</span>','huDiceInfo','id="huDiceInfo" data-n="'+huSelected+'"');
}
function huForecast(run,p){
  const surge=p.surge&&!p.win?'Surge · hits on '+p.pressure.hitAt+'+':'';
  if(!p.ready){
    if(!run.rollsUsed&&handCanSpecialize(run))return huBtn('huSpecialty','<span><strong>Choose company specialty</strong><small>'+huEsc(surge||huName(p.pressure.dice,'enemy reply die','enemy reply dice'))+'</small></span><b aria-hidden="true">›</b>','huForecast huSpecialtyPrompt','aria-haspopup="dialog"');
    const pending=!run.dice[0].face&&!run.dice[3].face?'Roll your first hand':!run.dice[0].face?'Roll the action hand':'Roll the number hand';
    return '<div class="huForecast huMissing"><span><strong>'+pending+'</strong><small>'+huLiving(run.enemies).length+' enemy reply dice</small></span><b>'+(surge||run.rollsUsed+' / 5 throws')+'</b></div>';
  }
  const chance=p.pressure;
  const reply=p.win?(run.step===handPositions.length-1?'Wins operation':'Secures position'):chance.dice+' reply '+(chance.dice===1?'die':'dice');
  const equation=handPointEquation(p);
  const effect=handPoints(p.armorSpent)+' to armor · '+handPoints(p.damage)+' to troops';
  const bonus=p.directBonus?'Hunter +'+handPoints(p.directBonus)+' damage':p.retreatPrevented?'Support saves '+p.retreatPrevented+' ground':'';
  const trigger=bonus?'<small class="huTriggered" data-hu-trigger="'+huEsc(p.specialty)+'">'+huEsc(bonus)+'</small>':'';
  return '<div class="huForecastRow">'+huBtn('huDetails','<span><strong>'+huEsc(effect)+'</strong><small class="huEquation">'+huEsc(equation)+'</small></span>'+
    '<b>'+huEsc(reply)+trigger+'<small>'+huEsc(p.win?'No enemy reply':surge||'How it adds up ›')+'</small></b>','huForecast huAttackForecast','data-hu-win="'+p.win+'" aria-label="'+huEsc('Attack spends '+handPoints(p.armorSpent)+' armor and removes '+handPoints(p.damage)+' enemy hit points. '+handPointFormula(p)+'. '+(bonus?bonus+'. ':'')+reply+'. '+(p.win?'No enemy reply. ':surge?surge+'. ':'')+'See breakdown.')+'"')+
    (p.canFocus?huBtn('huAim','<b>Aim</b><small>#'+(run.enemies.findIndex(e=>e.id===p.targetId)+1)+'</small>','huAim'):'')+'</div>';

}
function huReceiptButton(report){
  const result=handReceiptOutcome(report);
  const reply=report.enemyDice.length?huName(report.enemyDice.length,'enemy reply die','enemy reply dice')+', '+huName(report.losses,'troop lost','troops lost'):'No enemy reply';
  return huBtn('huLast',handFieldReceipt(report),'huReceipt','aria-label="'+huEsc('Last attack. '+result.attack+'. '+reply+'. View details.')+'"');
}
function huBoard(run,p,model){
  const last=run.report&&!run.rollsUsed;
  return '<section class="huBoard">'+huStatus(run,p)+'<div class="huFieldHost">'+handField(run,p)+'</div>'+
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
  const names={'Command':'Starting attack','Rifle drill':'Rifleman with '+handFaces[p.weapon].name,'Scout carbine':'Scout + Carbine',
    'Wounded line':'Veteran vs wounded line','Rifle range':'Service rifle on good ground',
    'Mortar range':p.person==='spotter'?'Spotter with mortar':'Mortar on good ground',
    'Steady fire':'Support gun with '+p.pattern.name};
  const terms=p.baseTerms.map(t=>huEsc(names[t.name]||t.name)+' +'+handPoints(t.value)).join(' · ');
  const wasted=handToUnits(handToPoints(p.rolledDamage)+handToPoints(p.directBonus||0)-handToPoints(p.armorSpent)-handToPoints(p.damage));
  return '<ol class="huMath"><li><b>Build the attack · '+handPoints(p.base)+' base</b><span>'+terms+'</span></li>'+
    '<li><b>Add the five dice · +'+handPoints(p.numberBonus)+'</b><span>'+p.pattern.values.join(' + ')+' = '+p.pattern.sum+' dots. Every '+p.pipDivisor+' dots add '+handPoints(1)+' base damage.</span></li>'+
    '<li><b>Multiply for '+huEsc(p.pattern.name)+' · ×'+p.multiplier+'</b><span>'+huEsc(handPointFormula(p))+'.</span></li>'+
    '<li><b>Apply the hit · '+handPoints(p.damage)+' troop damage</b><span>'+handPoints(p.armorSpent)+' damage absorbed by shared armor ('+handPoints(p.beforeArmor)+' → '+handPoints(p.endArmor)+'). '+
    (p.pierced?handPoints(p.pierced)+' damage bypasses armor. ':'')+(p.directBonus?'Hunter adds '+handPoints(p.directBonus)+' direct damage, included in the troop total. ':'')+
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
  const coverSources=[p.goodGround?'good ground +1':'',p.tactic==='smoke'?'Smoke +2':'',p.tactic==='rally'?'Rally +1':'',
    run.turn<=3&&run.upgrades.scout?'Forward scouts +'+run.upgrades.scout:''].filter(Boolean);
  const coverLine=coverSources.length?' Cover blocks up to '+huName(p.cover,'hit','hits')+' ('+coverSources.join(', ')+').':' You have no cover this hand.';
  const losses=chance.minLoss===chance.maxLoss?String(chance.minLoss):chance.minLoss+'–'+chance.maxLoss;
  huSheet('Attack breakdown',huAttackMath(p)+
    '<h3>Enemy reply</h3><p>'+(p.win?'You clear the last enemy before it can reply.':huName(chance.dice,'surviving enemy rolls one die','surviving enemies roll one die each')+'. Each roll of '+chance.hitAt+(chance.hitAt<6?' or higher':'')+' scores a hit. Each unblocked hit costs one troop.'+coverLine+' Possible troop losses this hand · '+losses+'.')+'</p>'+
    (p.heal?'<p>You recover '+huName(p.heal,'troop','troops')+' before the reply.</p>':'')+
    (p.retreatPrevented?huSpecialtyEffect(p):'')+huBtn('huGround','Ground '+p.beforeGround+' → '+p.attackGround+' for this shot · Why?','triQuiet')+
    huTargetOptions(run,p)+huBtn('huPattern','Number combinations','triQuiet'),'breakdown');
}
function huFaceDetails(){
  const run=huRun,die=run.dice[huSelected],f=handFaces[die.face];
  if(!f)return;
  const p=handPreview(run);
  const six=huSelected===2&&p.fieldSixMode;
  const options=handSidesFor(run,huSelected).map(id=>handFaces[id].short||handFaces[id].name);
  const description=six?huSixExplanation(p.fieldSixMode,p.pattern):f.kind==='number'?'The five scoring dice determine the multiplier. Every '+handPipDivisor+' counted pips add '+handPoints(1)+' base damage.':handFaceRule[die.face]?.description||'';
  huSheet(six?'Action six':f.name,'<p>'+huEsc(description)+'</p>'+
    '<p><b>Six faces</b> · '+huEsc(options.join(' · '))+'</p>'+(p.ready?'<p><b>'+huEsc(handPointFormula(p))+'</b></p>':'')+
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
  ['rifleman','rifle',useAdvance?'advance':'precision','pip2','pip2','pip4','pip5','pip6','pip1'].forEach((face,i)=>{demo.dice[i].face=face;});
  const p=handPreview(demo);
  const choices=[['precision','Called shot'],['advance','Advance']].map(([id,label])=>
    huBtn('huExample',label,'triChoice','data-id="'+id+'" aria-pressed="'+((id==='advance')===useAdvance)+'"')).join('');
  huSheet('Try Advance','<p>Practice hand at Normandy. You have 1 ground, a Rifleman, a Service rifle and a Pair. Switch the action to compare the same six numbers.</p>'+
    '<div class="huDemoChoices">'+choices+'</div><p aria-live="polite"><b>Ground '+p.beforeGround+' → '+p.attackGround+' · '+p.cover+' cover</b><br>'+
    (p.goodGround?'Advance reaches good ground at 3. Your rifle gains '+handPoints(1)+' base damage, and cover can block one hit.':'Called shot lets you aim. At 1 ground, your rifle has no ground bonus and you have no cover.')+'</p>'+
    huAttackMath(p),'example');
  huBody.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
}
function huHelp(){
  huSheet('How to play','<p><b>Roll your two hands.</b> The action hand gives you a soldier, weapon and action. The six number dice score as the strongest five-die set. Ties use the higher five-die total. You have five throws total per attack. Roll either hand by itself to leave the other hand untouched.</p>'+
    '<p><b>Hold the faces you want.</b> Tap a rolled die to keep or release it. Roll both clears every hold and rerolls all nine dice.</p>'+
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
    put('troops',b.troops);put('ground',b.ground);put('armor',handPoints(b.armor));if(b.enemies)put('enemies',huLiving(b.enemies).length);
  };
  try{if(run===huRun)await handAttackField(field,report,beat);}
  finally{huBusy=false;huSelected=0;huReward='';huRender();}
}
function huRollGroup(mode){
  const run=huRun,slots=mode==='both'?run.dice.map((_,i)=>i):huGroups[mode];
  const changed=slots.filter(n=>mode==='both'||!run.dice[n]?.held);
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
    huSelected=n;if(run.rollsUsed<5&&handHold(run,n))huPersist();huRender();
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
