import {bagRoles,bagStarters,bagEntry,bagAttack,bagRolledMark,bagWorkshop,bagHand,bagFindTrigger} from './hand-bag.mjs';
import {handPoints,handToPoints,handToUnits,handPointFormula} from './hand-points.mjs';
import {handSpecialSlots,handNumberSlots,handAllSlots,handRollLimit,handIsMixed,handFaces,handSidesFor,handHold,handRoll,handOpeningRoll,handCanRoll,handPattern,handClassicRecipes,handRecipes} from './hand-dice.mjs';
import {handNewCompany,handBridgeAttack,handPositionCount,handNew,handPreview,handAttack,handAdvance,handRewards,handRewardPreview,handPositions,handFaceRule,handCoverTerms,handPierceTerms,handReplySize,handPipDivisor,handRegroup,handPromotionCapacity,handSpecialties,handCanSpecialize,handSpecialize} from './hand-combat.mjs';
import {handTacticalHint,handOpeningChase,handEncounterGuidance} from './hand-hint.mjs';
import {handField,handAttackField,handFieldReceipt,handReceiptOutcome,handViewControl,handViewNames} from './hand-field.mjs';
import {handGuideSides,handGuideFace} from './hand-face-guide.mjs';
import {tdNormals,tdUpright,tdStamp} from './triad-dice.mjs';
import {handSupplyMode,handLoad,handStore,handExport,handImport} from './hand-save.mjs';
import {handBeginRecord,handRecordDebrief,handRecordTitle} from './hand-record.mjs';

import {handShopBuy,handShopInventory,handShopView,handSupply} from './hand-shop.mjs';
import {handHQBuy,handHQEquip,handHQView,hqOrders} from './hand-hq.mjs';
import {supplyDraft,supplyChoose,supplyTrainFace,supplyOffers,supplyBuy,supplySwap,supplyCanSwap,supplyName,supplyBoonRule,supplyWeaponAttack,supplyWeaponRating,supplyDieWeaponRank} from './hand-supply.mjs';
import {handCardBoard,handCardChoose,handCardPreview,handCardSheet,handCardSummary} from './hand-scorecard.mjs';

const huRoot=document.querySelector('#game'),huDialog=document.querySelector('#dialog'),huBody=document.querySelector('#dialogBody'),huNotice=document.querySelector('#notice');
const huInitial=handLoad();
let huRun=huInitial.run,huToken=huInitial.token,huScreen='home',huSelected=0,huBusy=false,huReward='',huRestore=null,huNoticeTimer;
const huEsc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const huBtn=(key,html,cls='',attrs='')=>'<button type="button" data-do="'+key+'" class="'+cls+'" '+attrs+'>'+html+'</button>';
const huName=(n,one,many)=>n+' '+(n===1?one:many);
const huFinished=r=>r&&['victory','defeat'].includes(r.phase);
const huSpeedKey='foothold.western-front.playback-speed';
const huSpeeds=[1,2,3];
function huReadSpeed(){
  try{
    const speed=Number(window.localStorage.getItem(huSpeedKey));
    return huSpeeds.includes(speed)?speed:1;
  }catch{return 1;}
}
let huSpeed=huReadSpeed(),huPlayback=null;
const huViewKey='foothold.camera';
function huReadView(){
  try{
    const view=window.localStorage.getItem(huViewKey);
    if(Object.hasOwn(handViewNames,view))return view;
  }catch{}
  return 'side';
}
let huView=huReadView();
const huGroups={action:handSpecialSlots,numbers:handNumberSlots,both:handAllSlots};
const huFamilies={person:'Soldier',weapon:'Weapon',tactic:'Action',number:'Number',special:'Special'};

function huTell(text){
  clearTimeout(huNoticeTimer);
  const sheetNotice=huDialog.open&&huBody.querySelector('.huSheetNotice');
  if(sheetNotice){
    huNotice.classList.remove('triOn');sheetNotice.textContent=text;return;
  }
  huNotice.textContent=text;huNotice.classList.add('triOn');
  huNoticeTimer=setTimeout(()=>huNotice.classList.remove('triOn'),2400);
}
function huClose(){
  if(huDialog.open)huDialog.close();
}
function huSheet(title,content,key='',closeLabel='Done'){
  huDialog.dataset.sheet=key;huBody.innerHTML='<header class="triSheetHeader"><h2>'+huEsc(title)+'</h2>'+huBtn('huClose',closeLabel,'triQuiet')+'<p class="huSheetNotice" role="status" aria-live="polite" aria-atomic="true"></p></header><div class="triScroll">'+content+'</div>';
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
function huSaveChange(change,id){
  const original=huRun;
  if(!original)return false;
  const draft=structuredClone(original);
  if(!change(draft,id))return false;
  huRun=draft;
  if(huPersist())return true;
  if(huRun===draft)huRun=original;
  return false;
}
function huOpenShop(){
  huSheet('Quartermaster',huRun.supplyRun?huSupplyShop(huRun):handShopView(huRun),'shop');huUpdateBench();
}
function huOpenHQ(){huSheet('Company headquarters',handHQView(huRun),'hq');}
function huShopButton(run,compact=false){
  if(!run?.skirmish||huFinished(run))return '';
  const wallet=handSupply(run)+' Supply';
  return huBtn('huShop',compact?'<b>Shop</b><small>'+wallet+'</small>':'Field shop · '+wallet,compact?'huWallet':'triQuiet','aria-label="Field shop, '+wallet+'" aria-haspopup="dialog"');
}
function huRefreshShop(id,headquarters=false){
  const selector=headquarters?'.hqPanel':'.hsDepot';
  const content=headquarters?handHQView(huRun):huRun.supplyRun?huSupplyShop(huRun):handShopView(huRun);
  if(!headquarters){
    const wallet=handSupply(huRun)+' Supply';
    for(const button of huRoot.querySelectorAll('[data-do="huShop"]')){
      const balance=button.querySelector('small');
      if(balance)balance.textContent=wallet;
      else button.textContent='Field shop · '+wallet;
      button.setAttribute('aria-label','Field shop, '+wallet);
    }
  }
  // Keep the actual opener and scroll containers in the document. Closing the
  // sheet can then return to the same control even on a long promotion screen.
  const hosts=huDialog.open?[huRoot,huBody]:[huRoot];
  for(const host of hosts){
    const panel=host.querySelector(selector);
    if(panel)panel.outerHTML=content;
  }
  huUpdateBench();
  const visible=huDialog.open?huBody:huRoot;
  const next=visible.querySelector(selector+' button[data-id="'+id+'"]');
  if(next){
    const target=next.disabled?next.closest('article'):next;
    if(next.disabled)target.tabIndex=-1;
    target.focus({preventScroll:true});
  }
}
let huPicks=[];
function huSelectStarter(){
  const rows=bagRoles.map((role,i)=>{
    const id=huPicks[i],label=['Soldier','Weapon','Tactic'][i];
    const choices=bagStarters(role).map(key=>huBtn('huPickStarter',huEsc(bagEntry(key)[0]),'huPick','data-id="'+key+'" data-n="'+i+'" aria-pressed="'+(key===id)+'"')).join('');
    return '<div class="huStarterRow">'+huSupplyStamp(id)+'<strong>'+label+'</strong><div class="huPickGroup" role="group" aria-label="'+label+'">'+choices+'</div><p aria-live="polite">'+huEsc(bagEntry(id)[1])+'</p></div>';
  }).join('');
  huSheet('Choose starting squad','<p>Pick one soldier, one weapon and one tactic. You can visit the shop before rolling.</p><div class="huStarterGrid">'+rows+'</div>'+huBtn('huDeploy','Deploy squad','triPrimary huDeploy'),'starter','Cancel');
}
function huNew(custom=false){
  huPicks=['scout','pistol','smoke'];
  if(handSupplyMode&&custom){huSelectStarter();return;}
  huDeploy(handSupplyMode);
}
function huDeploy(dealOpening=false){
  const firstDeployment=!huRun;
  const seed=crypto.getRandomValues(new Uint32Array(1))[0];
  huRun=handBeginRecord(handSupplyMode?handNewCompany(seed,huPicks):handNew(seed,true),huRun);
  if(dealOpening)handOpeningRoll(huRun,firstDeployment);
  huReward='';huSelected=0;huScreen='run';
  huClose();const saved=huPersist();huRender();
  if(!handSupplyMode&&firstDeployment&&saved&&!huWalkSeen())huWalk(0);
}
function huHome(){
  const active=huRun&&!huFinished(huRun),finished=huFinished(huRun);
  const primary=active?huBtn('huContinue','Continue campaign','triPrimary'):huBtn('huStart',finished?'New campaign':'Start campaign','triPrimary');
  const secondary=finished?huBtn('huContinue','Return to headquarters','triQuiet')+(handSupplyMode?huBtn('huCustom','Choose starting squad','triQuiet','aria-haspopup="dialog"'):''):
    !active&&handSupplyMode?huBtn('huCustom','Choose starting squad','triQuiet','aria-haspopup="dialog"'):'';
  const subtitle=active?huEsc(huRun.position.name)+' · '+huName(huRun.troops,'troop','troops'):'';
  return '<section class="triTitle"><header><b>Western Front</b>'+huBtn('huMenu','Menu','triQuiet')+'</header><div class="triTitleContent"><div>'+
    (handSupplyMode?'':'<span class="triOverline">Older version</span>')+'<h1>FOOTHOLD</h1>'+
    (handSupplyMode?'<p>Capture three positions before your squad runs out of troops.</p>':'')+'</div><div class="triTitleActions">'+
    (subtitle?'<small>'+subtitle+'</small>':'')+primary+secondary+handRecordTitle(huRun)+'</div></div></section>';
}
function huNav(run){
  const position=(run.step+1)+' / '+handPositionCount(run);
  const rollLimit=handRollLimit(run);
  const specialtyReady=handCanSpecialize(run);
  const rollMarks='<i class="huRollMarks" aria-hidden="true">'+Array.from({length:rollLimit},(_,i)=>'<i'+(i<run.rollsUsed?' class="used"':'')+'></i>').join('')+'</i>';
  return '<header class="huNav triNav"><div class="huPosition"><h1>'+huEsc(run.position.name)+'</h1>'+
    huBtn('huKit','<span>'+position+' · <u>'+(specialtyReady?'Kit · Specialty ready':'Company kit')+'</u> ›</span>',specialtyReady?'huKitOpen huKitReady':'huKitOpen','aria-haspopup="dialog" aria-label="'+huEsc((specialtyReady?'Company kit, specialty ready for ':'Company kit for ')+run.position.name+', position '+(run.step+1)+' of '+handPositionCount(run))+'"')+'</div>'+
    '<span class="huTurn">Turn '+run.turn+'<small>Throw '+run.rollsUsed+' / '+rollLimit+'</small>'+rollMarks+'</span>'+huShopButton(run,true)+huBtn('huMenu','Menu','triQuiet')+'</header>';
}
function huGroundReadout(run,p){
  const value=p.groundGain?run.ground+' → '+p.attackGround:String(run.ground);
  if(run.supplyRun)return '<span>Ground <b data-hu-ground>'+value+'</b></span>';
  return huBtn('huGround','Ground <span data-hu-ground>'+value+'</span> ›',
    'huGroundLink','aria-haspopup="dialog" aria-label="Ground '+value+'. Good ground at '+run.position.range+'. Explain ground."');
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
  return '<p>Ground measures how far your company has moved forward at this position. It ranges from 0 to 6. You capture the position when enemy health reaches zero.</p>'+
    '<h3>'+huEsc(run.position.name)+' · good ground at '+threshold+'</h3><p>'+movement+' '+footing+'</p>'+
    '<p>On good ground, a Service rifle or Field mortar gains '+handPoints(1)+' damage. Flank sends the whole shot past armor. A Spotter already gives the mortar its bonus at any ground.</p>'+
    '<p>Every '+run.position.surgeEvery+' hands, the enemy surges. '+retreat+' Ground carries into the next hand here. At the next position you start at your Forward scouts rank, or 0 without scouts.</p>';
}
function huHealthCard(key,label,value,max,caption){
  const meter='<span class="huMeter" role="meter" data-hu-meter="'+key+'" aria-label="'+label+'" aria-valuemin="0" aria-valuemax="'+max+'" aria-valuenow="'+value+'"><i style="width:'+100*value/max+'%"></i></span>';
  return '<div class="huHealthCard"><div class="huHealthValue"><span>'+label+'</span><strong><span data-hu-'+key+'>'+value+'</span><small> / '+max+'</small></strong></div>'+meter+'<div class="huHealthCaption">'+caption+'</div></div>';
}
function huStatus(run,preview){
  const justRegrouped=run.turn===1&&run.phase==='battle'&&run.regroupGain>0;
  const rank='<span>Rank '+(run.step+1)+(justRegrouped?' · +'+run.regroupGain+' regrouped':'')+'</span>';
  const compactLast=run.supplyRun&&run.report&&preview?huBtn('huLast','Last hand ›','hcCompactLast','aria-haspopup="dialog" aria-label="Last attack and enemy reply, '+huName(run.report.losses,'troop lost','troops lost')+'"'):'';
  const armor='<span>Armor <b data-hu-armor>'+handPoints(run.armor)+'</b></span>';
  return '<div class="huStatus huHealthBars">'+huHealthCard('troops','Your troops',run.troops,run.maxTroops,rank+compactLast+(preview?huGroundReadout(run,preview):''))+
    huHealthCard('enemy-hp','Enemy health',run.enemyHP,run.maxEnemyHP,armor)+'</div>';
}
function huPatternModel(run,preview){
  const pattern=preview.pattern,near=!run.supplyRun&&pattern&&!preview.win?handTacticalHint(run,preview):null;
  return {pattern,near,boonName:preview.boonName,boonPoints:preview.boonPoints,boonCover:preview.boonCover,fieldSixMode:preview.fieldSixMode,specials:preview.specials||[],baseTerms:preview.baseTerms,dud:preview.dud};
}
const huSixCues={pending:'Six or Aim',aim:'Aim',number:'Scoring six'};
const huLetters=['1','2','3'];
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
function huBaseForDie(model,slot){
  return model.baseTerms.filter(term=>term.slot===slot).reduce((total,term)=>total+term.value,0);
}
function huSpecialCue(special,model,run){
  if(run.supplyRun&&special.kind==='weapon'){
    if(special.active)return '+'+handPoints(huBaseForDie(model,special.slot))+' attack';
    const rank=supplyDieWeaponRank(run.supplyRun,special.slot,special.face);
    return (run.supplyRun.bag?bagAttack(special.face):supplyWeaponAttack(rank))+' atk if carried';
  }
  if(!special.active)return special.kind==='weapon'?'0 · '+special.rule:special.rule;
  if(special.kind==='number')return huSixCues[model.fieldSixMode];
  const base=huBaseForDie(model,special.slot);
  if(base)return '+'+handPoints(base)+' damage';
  if(special.face==='crossfire')return '+0 damage';
  return special.link?.active?special.link.effect:handFaceRule[special.face]?.cue||special.rule;
}
function huDie(run,index,model,rolling){
  const pattern=model.pattern;
  const die=run.dice[index],kind=die.kind,sides=handSidesFor(run,index),id=die.face;
  const face=handFaces[id],side=face?sides.indexOf(id):-1,up=Math.max(0,side);
  const special=model.specials.find(s=>s.slot===index),mixed=kind==='special';
  const matching=!!pattern&&pattern.slots.includes(index),spare=kind==='number'&&!!pattern&&!pattern.numberSlots.includes(index);
  const joined=!!special?.link?.active||(matching&&huConnections(model).active.length>0);
  const marked=bagRolledMark(run,index);
  const label=face?(face.short||face.name):kind==='number'?'Die '+(index-2):huFamilies[kind];
  const valueCue=face?.kind==='number'?huSixCues[model.fieldSixMode]:handFaceRule[id]?.cue;
  let support=!face||kind==='number'?'':valueCue||'';
  if(mixed&&special&&face)support=huSpecialCue(special,model,run);
  if(run.supplyRun?.bag&&id==='pistol'&&special?.active&&run.rollsUsed<3)support+=' · +2 Supply';
  if(marked&&kind==='number')support=model.dud?'+10 with soldier':'+10 attack';
  const canHold=!!face&&run.phase==='battle'&&run.rollsUsed<handRollLimit(run);
  const dieName=huFamilies[kind]+' die '+(index<3?index+1:index-2);
  const inspectOnly=Boolean(run.supplyRun&&!canHold);
  const cue=inspectOnly?'Tap to inspect':canHold?(die.held?'Held. Tap to release':'Tap to hold'):face?(die.held?'Held. ':'')+'Final throw. Holds locked':'Roll to reveal';
  const accessible=[dieName,face?.name,special?.rule,support,spare?'Spare die':'',matching?'Scores in '+pattern.name:'',joined?'Active combo link':'',cue].filter(Boolean).join('. ');
  const panels=sides.map((symbol,n)=>{
    if(run.supplyRun&&n!==up)return '';
    const role=handFaces[symbol].kind;
    const stamp=mixed&&!face?'<span class="huUnknown">?</span>':tdStamp(symbol,role,!face);
    return '<i class="tdFace huSide-'+role+(n===up?' tdUp':'')+'" style="--td-normal:'+tdNormals[n]+'">'+stamp+'</i>';
  }).join('');
  const classes='tdDie td-'+(mixed&&face?face.kind:kind)+(mixed?' huMixedDie':'')+(face?'':' tdPending')+(die.held?' tdHeld':'')+(rolling&&face?' tdRolling':'')+(support?' tdScored':'');
  const attrs='data-n="'+index+'" data-hu-match="'+matching+'" data-hu-linked="'+joined+'" data-hu-counted="'+Boolean(pattern?.numberSlots?.includes(index))+'" aria-label="'+huEsc(accessible)+'"'+
    (canHold?' aria-pressed="'+die.held+'"':inspectOnly?' aria-haspopup="dialog"':' disabled')+
    ' style="--td-delay:'+(index%5)*24+'ms;--td-lean:'+[-3,3,-2,2,-2,1,-3,2,-1][index]+'deg"';
  const badge=run.supplyRun?'':joined?'◆ Bonus':matching?'×':'';
  const dock='<span class="tdDock" aria-hidden="true"><span class="tdShadow"></span><span class="tdThrow"><span class="tdPose"><span class="tdCore" style="--td-up:'+tdUpright[up]+'">'+panels+'</span></span></span>'+
    (badge?'<span class="huDieMark">'+badge+'</span>':'')+'</span>';
  const heldTag=die.held?' <span class="huHeldTag" aria-hidden="true">✓ Held</span>':'';
  const caption='<span class="tdLabel"><span class="tdCaption">'+huEsc(label)+(marked?' ★':'')+(spare?' · spare':'')+heldTag+'</span>'+(support?'<span class="tdCue">'+huEsc(support)+'</span>':'')+'</span>';
  const primary=huBtn(inspectOnly?'huInspect':'huHold',dock+caption,classes,attrs);
  if(run.supplyRun)return '<div class="huDieCell">'+primary+'</div>';
  const info=huBtn('huInspect','Info','huDieInfoTab','data-n="'+index+'" aria-label="'+huEsc('Info for '+dieName+(face?', '+face.name:''))+'" aria-haspopup="dialog"');
  return '<div class="huDieCell">'+primary+info+'</div>';
}
function huNumberTitle(model,run){
  const pattern=model.pattern;
  if(!pattern)return huBtn('huPattern','<strong>Number dice</strong>','huPattern');
  const near=model.near,links=huConnections(model);
  if(run.supplyRun){
    const name=pattern.key==='chance'?'No combo':pattern.name;
    const extra=model.boonName?model.boonName+' +'+(model.boonPoints?model.boonPoints+' attack':model.boonCover+' cover'):
      links.active.length?links.active.map(s=>handFaces[s.face].short+' '+s.link.effect).join(' · '):
      run.quickFire&&handCanRoll(run,'numbers')?'See combos and reroll odds':'See number combinations';
    return huBtn('huPattern','<strong>'+huEsc(name)+' <b>×'+pattern.multiplier+'</b></strong><small>'+huEsc(extra)+'</small>','huPattern','aria-haspopup="dialog"');
  }
  const bonus=Math.floor(pattern.sum/handPipDivisor);
  const pipText=pattern.sum+' pips · '+(bonus?'+'+handPoints(bonus)+(model.dud?' with a soldier':' damage'):(handPipDivisor-pattern.sum)+' short of +'+handPoints(1));
  return huBtn('huPattern','<strong>'+huEsc(pattern.name)+' <b>×'+pattern.multiplier+'</b></strong><small>'+huEsc(pipText)+'</small>'+
    (model.boonName?'<small class="huLinkNames">◆ '+huEsc(model.boonName)+'</small>':links.active.length?'<small class="huLinkNames">◆ '+huEsc(links.active.map(s=>handFaces[s.face].short+' '+s.link.effect).join(' · '))+'</small>':near?'<small class="huNear" title="'+huEsc(near.text)+'">'+huEsc(near.compact)+'</small>':''),'huPattern','aria-label="'+huEsc(pattern.name+', times '+pattern.multiplier+'. '+pipText+'. '+(links.active.length?'Linked to '+links.names+'. ':'')+(near?near.text:'See all combinations.'))+'"');
}
function huHand(run,mode,model,rolling){
  const action=mode==='action',key=action?'huRollAction':'huRollNumbers',slots=huGroups[mode].filter(i=>!run.skirmish||i<run.dice.length),has=action?run.dice[0].face:run.dice[3].face;
  const mixed=handIsMixed(run),limit=handRollLimit(run);
  const linked=huConnections(model).active;
  const carrier=model.specials.find(s=>s.kind==='person'&&s.partner!=null);
  const pairing=carrier?handFaces[carrier.face].short+' carries '+handFaces[model.specials[carrier.partner].face].short:'';
  const guide=!mixed?'Soldier · weapon · action':!has?'':model.dud?'No soldier · 0 squad attack':
    pairing?pairing:linked.length?'◆ '+huName(linked.length,'combo link active','combo links active'):'';
  const title=action?huBtn('huLinks','<strong>'+(run.supplyRun?'Squad dice':mixed?'Special dice':'Action hand')+'</strong>'+(guide?'<small>'+huEsc(guide)+'</small>':''),'huHandTitle','aria-haspopup="dialog"'):huNumberTitle(model,run);
  const held=slots.filter(n=>run.dice[n]?.held).length;
  const text=run.supplyRun?(has?'Reroll ':'Roll ')+(action?'squad':'numbers'):action?(mixed?'Roll specials':'Roll action'):'Roll numbers';
  const mustUseOther=run.rollsUsed===limit-1&&!run.dice[action?3:0].face;
  const detail=run.rollsUsed===limit?'Throws spent':!action&&!run.skirmish&&run.dice.length===8?'Adds 6th die':mustUseOther?(action?'Need numbers':'Need specials'):has?(held===slots.length?'All held':(slots.length-held)+' loose'):(slots.length+' dice');
  return '<section class="huHand '+(action?'huActionHand':'huNumberHand')+'"><header>'+title+
    ((!run.supplyRun||run.rollsUsed>0)&&(!run.supplyRun||handCanRoll(run,mode))?huBtn(key,'<b>'+text+'</b>'+(run.supplyRun?'':'<small>'+detail+'</small>'),'huRollOne',handCanRoll(run,mode)?'':'disabled'):'')+'</header>'+
    '<div class="tdRack huRack '+(action?'huActionsRack':'huNumbersRack')+'" aria-label="'+(action?(mixed?'Three mixed special dice':'Three action dice'):run.skirmish?'Five number dice':'Six number dice')+'">'+
    slots.filter(n=>run.dice[n]).map(n=>huDie(run,n,model,rolling.includes(n))).join('')+'</div></section>';
}
function huAttackButton(run,p){
  if(!run.supplyRun){
    const action=p.win?(run.step===handPositionCount(run)-1?'Win operation':'Secure position'):p.ready&&p.dud?'End hand':'Attack';
    return huBtn('huAttack',action,'triPrimary',p.ready?'':'disabled');
  }
  const action=p.win?(run.step===handPositionCount(run)-1?'Win operation':'Take position'):p.cardStrike?.damagePoints?'Call support':p.ready&&p.dud?'End turn':'Attack';
  return huBtn('huAttack','<b>'+action+'</b>','triPrimary',p.ready?'':'disabled');
}
function huGuideDice(){
  const run=huRun;
  const row=(slots,title)=>'<h3>'+title+'</h3><div class="huGuidePick">'+slots.filter(i=>run.dice[i]).map(i=>{
    const die=run.dice[i],symbol=handFaces[die.face];
    return huBtn('huInspect','<b>Die '+(i<3?i+1:i-2)+'</b><small>'+huEsc(symbol?.name||'Six possible faces')+'</small>','triQuiet','data-n="'+i+'"');
  }).join('')+'</div>';
  huSheet('Inspect dice',row(handSpecialSlots,'Squad')+row(handNumberSlots,'Numbers'),'dice');
}
function huSupplyTable(run,p,model,rolling){
  const left=handRollLimit(run)-run.rollsUsed;
  const held=run.dice.filter(d=>d.held).length;
  const allHeld=held===run.dice.length;
  const issued=run.issuedOpening&&run.step===0&&run.turn===1&&run.rollsUsed===1;
  const keptNumbers=run.dice.slice(3).filter(d=>d.held).map(d=>d.face);
  const chasing=keptNumbers.length===4&&new Set(keptNumbers).size===4;
  const encounterGuidance=handEncounterGuidance(run,p);
  const guidance=encounterGuidance||(issued&&chasing?'Reroll numbers. A 1 or 6 makes a large straight.':
    issued&&!held?'Attack now for cover, or risk it for a stronger hand.':
    !run.rollsUsed?'Roll to see your squad and attack.':!p.ready?'Roll the missing row to attack.':
    !left?'Final throw. Your hand is ready.':allHeld?'All dice held. Tap one to release it.':
    !held?'Tap dice to hold them before a reroll.':huName(held,'die held','dice held')+' · tap again to release.');
  const reroll=run.rollsUsed?'Reroll loose dice':'Roll dice';
  const cost=p.quickCover>0&&(p.bridgeInterrupted||p.pressure.dice>=p.cover)?'−1 cover':null;
  const sub=run.rollsUsed&&left?(left===1?'1 reroll left':left+' rerolls left')+(cost?' · '+cost:''):'';
  const openingChase=issued&&!held?handTacticalHint(run,p):null;
  const chaseFaces=openingChase?.categoryFaces||[];
  const rollButton=openingChase&&chaseFaces.length?huBtn('huOpeningChase','<b>Try '+chaseFaces.join(' or ')+'</b><small>×'+openingChase.multiplier+' attack'+(cost?' · '+cost:'')+'</small>','huRollBoth','data-n="'+openingChase.slot+'" aria-label="Try '+chaseFaces.join(' or ')+' for '+huEsc(openingChase.name)+', times '+openingChase.multiplier+' attack'+(cost?', '+cost:'')+'"'):
    handCanRoll(run,'both')?huBtn('huRollBoth','<b>'+reroll+'</b>'+(sub?'<small>'+sub+'</small>':''),'huRollBoth'):'';
  const links=huBtn('huDiceGuide','Inspect dice','huDeskLink','aria-haspopup="dialog"')+huBtn('huScoreCard','Scorecard','huDeskLink','aria-haspopup="dialog"');
  return '<section class="huTable">'+huHand(run,'action',model,rolling)+huHand(run,'numbers',model,rolling)+
    '<div class="huDeskTools"><span>'+guidance+'</span><div>'+links+'</div></div>'+
    '<footer class="huRollFooter">'+rollButton+(p.ready?huAttackButton(run,p):'')+'</footer></section>';
}
function huTable(run,p,model,rolling){
  if(run.supplyRun)return huSupplyTable(run,p,model,rolling);
  const held=run.dice.filter(d=>d.held).length;
  const loose=(run.skirmish?run.dice.length:huGroups.both.length)-held;
  const detail=run.rollsUsed>=handRollLimit(run)?'Throws spent':held?loose+' loose · '+held+' held':'All '+loose+' dice';
  return '<section class="huTable">'+huHand(run,'action',model,rolling)+huHand(run,'numbers',model,rolling)+
    '<footer class="huRollFooter">'+huBtn('huRollBoth','<b>Roll both</b><small>'+detail+'</small>','huRollBoth',handCanRoll(run,'both')?'':'disabled')+
    (run.supplyRun?'':handCardSummary(run,model.pattern))+huAttackButton(run,p)+'</footer></section>';
}
function huSupplyForecast(run,p){
  const river=run.bridgeGuns&&run.step===2;
  const warning=river&&run.turn===1&&!p.win?'Turn 2 · '+handBridgeAttack+' attack stops return fire.':'';
  const note=warning?'<small class="huBridgeNote">'+warning+'</small>':'';
  const gunsReady=river&&run.turn===2&&!p.win;
  if(!p.ready){
    const goal=gunsReady?'Roll for '+handBridgeAttack+' attack to silence the guns this turn.':
      !run.rollsUsed?'Reduce enemy health to zero.':'Roll the missing dice to finish your hand.';
    return '<div class="huForecast huDecision"><span><small>Capture '+huEsc(run.position.name)+'</small><strong>'+goal+'</strong></span>'+note+'</div>';
  }
  const health=handToPoints(p.damage),armor=handToPoints(p.armorSpent),raw=handToPoints(p.rolledDamage);
  const attack=p.win?'Take this position':gunsReady?raw+' / '+handBridgeAttack+' attack':health?health+' damage':armor?armor+' armor stripped':'No damage';
  const damage=p.win?'Enemy health '+run.enemyHP+' → 0':gunsReady?health+' enemy HP lost · '+armor+' armor stripped':
    health&&armor?armor+' armor also stripped':health?'Enemy health '+run.enemyHP+' → '+p.afterEnemyHP:
    armor?'Enemy armor '+handPoints(p.beforeArmor)+' → '+handPoints(p.endArmor):
    p.dud?'A soldier is needed to attack.':'Your attack cannot reach the enemy.';
  const maxLoss=p.pressure.maxLoss;
  const probability=p.pressure.lossChance;
  const percent=Math.round(100*probability);
  const odds=percent===0?'Under 1%':percent===100&&probability<1?'Over 99%':percent+'%';
  const risk=p.bridgeInterrupted?'Guns silenced':maxLoss?(Number.isFinite(probability)?odds+' to lose troops':'Up to '+huName(maxLoss,'troop lost','troops lost')):'No losses';
  const defense=p.win?'Enemy defeated':p.bridgeInterrupted?'No reply this turn':
    gunsReady?(handBridgeAttack-raw)+' more attack stops the reply':
    maxLoss?'Up to '+huName(maxLoss,'troop','troops')+' · '+p.cover+' cover':'Cover stops every hit';
  return huBtn('huDetails','<span><small>'+(gunsReady?'Total before armor':'Attack now')+'</small><strong>'+attack+'</strong><small>'+damage+'</small></span>'+
    '<span><small>'+(gunsReady?'Bridge guns':'Enemy reply')+'</small><strong>'+risk+'</strong><small>'+defense+'</small></span>'+note,
    'huForecast huDecision','aria-haspopup="dialog" aria-label="'+huEsc(attack+'. '+damage+'. Enemy reply, '+risk+'. '+defense+'. '+warning+' See breakdown.')+'"');
}
function huForecast(run,p){
  if(run.supplyRun)return huSupplyForecast(run,p);
  const chance=p.pressure;
  const reply=huName(chance.dice,'die','dice')+' · hits on '+chance.hitAt+'+';
  if(!p.ready){
    if(!run.rollsUsed&&handCanSpecialize(run))return huBtn('huSpecialty','<span><strong>Choose company specialty</strong><small>Available for this operation</small></span><b aria-hidden="true">›</b>','huForecast huSpecialtyPrompt','aria-haspopup="dialog"');
    const pending=!run.rollsUsed?'Awaiting throw':!run.dice[0].face?'Roll special dice':'Roll number dice';
    return '<div class="huForecast huMissing"><span><strong>'+pending+'</strong></span><b>Enemy reply<small>'+reply+'</small></b></div>';
  }
  const rolled=handPoints(p.rolledDamage),damage=handPoints(p.damage),armor=handPoints(p.armorSpent);
  const support=p.cardStrike?.damagePoints||0;
  const noAttack=p.dud&&!support;
  const effect=noAttack?'No soldier · 0 damage':rolled+' attack'+(p.directBonus?' + '+handPoints(p.directBonus)+' Hunter':'');
  let equation;
  if(support)equation=(handToPoints(p.rolledDamage)-support)+' squad + '+support+' support volley';
  else if(noAttack)equation=run.rollsUsed>=handRollLimit(run)?(run.supplyRun?'File your score to resolve the reply.':'End hand to resolve the enemy reply.'):handCanRoll(run,'action')?'Reroll specials for a soldier.':'Release a special, then reroll it.';
  else equation='('+handPoints(p.base)+' squad + '+handPoints(p.numberBonus)+' dice bonus) × '+p.multiplier+(p.boonPoints?' + '+p.boonPoints+' boon':'');
  const split=noAttack?[p.groundGain?'+'+p.groundGain+' ground':'',p.heal?'Recover '+huName(p.heal,'troop','troops'):''].filter(Boolean).join(' · '):armor+' to armor · '+damage+' to health';
  return huBtn('huDetails','<span><strong>'+effect+'</strong><small class="huEquation">'+equation+'</small>'+(split?'<small class="huSplit">'+split+'</small>':'')+
    '</span><b><span>Enemy reply</span><small>'+(p.win?'None · position cleared':(p.surge?'Surge · ':'')+reply)+'</small>'+
    (!p.win?'<small>'+p.cover+' cover</small>':'')+'<small class="huSeeMath">See math ›</small></b>',
    'huForecast huAttackForecast','data-hu-win="'+p.win+'" aria-haspopup="dialog"');
}
function huScoreReceipt(report,detail=false){
  const filed=report.scorecard;
  if(!filed)return '';
  const award=report.supplyBreakdown;
  const extra=detail&&award?[award.scorecard&&award.scorecard+' from the card',award.crate&&'2 from the field crate',award.courier&&'1 from the Courier',award.salvage&&'2 from Salvage',award.quickDraw&&award.quickDraw+' from the Pistol',award.milestone&&award.milestone+' for half enemy health',award.capture&&award.capture+' for the capture'].filter(Boolean).join(' · '):'';
  return '<span class="huScoreReceipt">'+huEsc(filed.label)+' filed · '+filed.points+' pts'+(filed.bonus?' + 35 upper bonus':'')+
    (report.supplyEarned?' · +'+report.supplyEarned+' Supply':'')+(extra?' ('+extra+')':award?.quickDraw?' ('+award.quickDraw+' from Pistol)':'')+'</span>';
}
function huCardMilestone(run){
  const milestone=run.report?.scorecard?.milestone;
  if(!milestone)return '';
  const round=run.scorecard.pages+1;
  return '<p class="hcMilestone"><strong>Round '+round+' complete</strong> · '+milestone.score+' points called in '+milestone.damagePoints+' support damage.</p>';
}
function huReceiptButton(report){
  const result=handReceiptOutcome(report);
  const reply=report.enemyDice.length?huName(report.enemyDice.length,'enemy reply die','enemy reply dice')+', '+huName(report.losses,'troop lost','troops lost'):report.bridgeInterrupted?'Bridge guns silenced. No enemy reply':'No enemy reply';
  return huBtn('huLast',handFieldReceipt(report)+huScoreReceipt(report),'huReceipt','aria-label="'+huEsc('Last attack. '+result.attack+'. '+reply+'. View details.')+'"');
}
function huBoard(run,p){
  const last=run.report;
  let readout='';
  if(last&&!run.rollsUsed)readout=huReceiptButton(last);
  else if(last)readout=huBtn('huLast',(run.supplyRun?'<b>Last turn</b><small>'+handPoints(last.damage)+' damage'+(last.armorSpent?' · '+handPoints(last.armorSpent)+' armor':'')+' · ':'<b>Last reply ›</b><small>')+(last.bridgeInterrupted?'Guns silenced':huName(last.losses,'troop lost','troops lost'))+'</small>','huLastReply','aria-haspopup="dialog"');
  return '<section class="huBoard">'+huStatus(run,p)+'<div class="huFieldHost">'+handField(run,p,[huSelected],huView)+(run.supplyRun?'':handViewControl(huView))+'</div>'+readout+huForecast(run,p)+'</section>';
}
function huOwnedEffect(run,reward){
  const rank=Number(run.upgrades[reward.id]);
  switch(reward.id){
    case 'recruit':return 'Troop capacity is '+run.maxTroops+'.';
    case 'training':return '+'+handPoints(rank)+' damage on attack 1 and every fourth attack at each position.';
    case 'scout':return 'Start each position with '+rank+' ground. Gain '+rank+' cover on its first three attacks.';
    default:return reward.description;
  }
}
function huKit(){
  if(huRun.supplyRun){
    const ground=huRun.phase==='battle'?huBtn('huGround','Ground and cover','triQuiet huKitGround','aria-haspopup="dialog"'):'';
    huSheet('Company kit',huSupplyKit(huRun)+ground,'kit');return;
  }
  const run=huRun,owned=handRewards.filter(r=>run.upgrades[r.id]);
  const gear=handShopInventory(run),order=hqOrders.find(card=>card.id===run.hqCard);
  const specialty=handSpecialties.find(s=>s.id===run.specialty);
  const section=specialty?'<section class="huKitSpecialty" data-hu-specialty="'+specialty.id+'"><h3>'+huEsc(specialty.name)+'</h3><p>'+huEsc(run.skirmish?specialty.description.replace('a single Pair','Three of a kind'):specialty.description)+'</p></section>':handCanSpecialize(run)?huBtn('huSpecialty','Choose company specialty','triPrimary','aria-haspopup="dialog"'):run.phase==='battle'?'<p>Choose a company specialty after your fifth attack.</p>':'';
  const rows=owned.map(r=>'<div data-upgrade="'+r.id+'"><dt>'+huEsc(r.name)+'<small>'+(r.once?'Fitted':'Rank '+run.upgrades[r.id])+'</small></dt><dd>'+huEsc(huOwnedEffect(run,r))+'</dd></div>').join('');
  const equipment=gear.map(item=>'<div data-gear="'+item.id+'"><dt>'+huEsc(item.name)+'<small>'+huEsc(item.status)+'</small></dt><dd>'+huEsc(item.effect)+'</dd></div>').join('');
  const deployed=order?'<div data-order="'+order.id+'"><dt>'+huEsc(order.name)+'<small>Deployed order</small></dt><dd>'+huEsc(order.effect)+'</dd></div>':'';
  const preview=run.step===0&&run.phase==='battle'?'<section class="huKitPreview"><h3>First reward</h3><p>Secure '+huEsc(run.position.name)+' to reach rank '+(run.step+2)+', add '+handPromotionCapacity+' troop capacity, and choose one upgrade. Every choice regroups up to '+huName(run.skirmish?1:handRegroup,'troop','troops')+'.</p><dl>'+handRewards.map(r=>'<div><dt>'+huEsc(r.name)+'</dt><dd>'+huEsc(run.skirmish?r.description.replace('recover 9','recover 3'):r.description)+'</dd></div>').join('')+'</dl></section>':'';
  const contents=deployed+equipment+rows;
  huSheet('Company kit','<section class="huKitOwned"><h3>'+huEsc(run.position.name)+'</h3><p>'+run.troops+' / '+run.maxTroops+' troops · Company rank '+(run.step+1)+(contents||specialty?'':' · Standard issue')+'</p>'+(contents?'<dl>'+contents+'</dl>':'')+'</section>'+section+preview,'kit');
}
function huSpecialty(){
  huSheet('Choose company specialty','<p>Choose one for this operation. It takes effect immediately and lasts until the operation ends.</p><div class="huSpecialtyChoices">'+handSpecialties.map(s=>huBtn('huSpecialize','<b>'+huEsc(s.name)+'</b><span>'+huEsc(huRun?.skirmish?s.description.replace('a single Pair','Three of a kind'):s.description)+'</span>','triChoice','data-id="'+s.id+'"')).join('')+'</div>','specialty');
}
function huSpecialtyEffect(p){
  if(p.directBonus)return '<p class="huSpecialtyEffect"><b>Hunter section</b> deals '+handPoints(p.directBonus)+' direct damage to the enemy health pool before the normal attack. This damage is included in enemy HP lost.</p>';
  if(p.retreatPrevented)return '<p class="huSpecialtyEffect"><b>Support section</b> saves '+p.retreatPrevented+' ground during the surge. The company finishes with '+p.endGround+' ground.</p>';
  return '';
}
function huRewardChoice(run,reward){
  const next=handRewardPreview(run,reward.id);
  if(!next)return '';
  const art={recruit:['rifleman','person'],training:['rifle','weapon'],scout:['scout','person'],fieldSix:['pip6','number']}[reward.id];
  return huBtn('huReward','<i aria-hidden="true" class="huPromotionArt">'+tdStamp(...art,false)+'</i><b>'+huEsc(reward.name)+'</b><span>'+huEsc(run.skirmish?reward.description.replace('recover 9','recover 3'):reward.description)+'</span>'+
    '<span class="huTroopAfter">Troops '+run.troops+' → '+next.troops+' / '+next.maxTroops+' (+'+next.gain+')</span>','triChoice','data-id="'+reward.id+'" aria-pressed="'+(huReward===reward.id)+'"');
}
function huSupplyStamp(id){
  const art={sidearm:'pistol',carbineDrill:'carbine',trail:'scout',barricade:'sandbags',reinforce:'recruit',keep:huRun?.supplyRun?.weapon.id};
  const symbol=art[id]||id.split('~')[0].replace(/^(buy|focus)-/,'');
  const face=handFaces[symbol];
  const icon=face?tdStamp(symbol,face.kind,false):'<i class="hsBags"><i></i><i></i><i></i></i>';
  return '<i class="hsStamp huSupplyStamp" aria-hidden="true">'+icon+'</i>';
}
function huSupplyKit(run){
  const kit=run.supplyRun;
  if(kit.bag){
    const roster=kit.bag.items.map(item=>'<div class="huSupplyItem">'+huSupplyStamp(item.id)+'<div><strong>'+huEsc(bagEntry(item.id,kit.bag)[0])+'</strong><span>'+huEsc(bagEntry(item.id,kit.bag)[1])+'</span><small>'+ (item.trained?'4':'3')+' signature faces / 6</small></div></div>').join('');
    return '<section class="huSupplyKit"><h3>Company bag · '+(kit.bag.items.length+1)+' dice</h3><p>Each hand draws three dice. Holds and rerolls use those same three. This hand · '+bagHand(run).map(d=>huEsc(d.name)).join(' / ')+'</p>'+roster+'</section>';
  }
  const item=(weapon,location)=>'<div class="huSupplyItem">'+huSupplyStamp(weapon.id)+'<div><small>'+location+' · Rank '+weapon.rank+'</small><strong>'+huEsc(supplyName(weapon.id))+'</strong><span>'+huEsc(supplyWeaponRating(weapon.id,weapon.rank))+'</span></div></div>';
  return '<section class="huSupplyKit">'+item(kit.weapon,'Die I · 2 faces')+(kit.reserve?item(kit.reserve,'Reserve slot · packed'):'<p class="huPackEmpty">Reserve slot empty</p>')+
    (kit.reserve&&supplyCanSwap(run)?huBtn('huSupplySwap','Equip '+huEsc(supplyName(kit.reserve.id))+' · pack '+huEsc(supplyName(kit.weapon.id)),'triQuiet'):'')+
    (kit.crate==='carbine'?item({id:'carbine',rank:0},'Die II · 1 crate face'):kit.crate?'<p><b>Field crate</b> · '+huEsc(supplyName(kit.crate))+'</p>':'')+
    (kit.boon?'<div class="huSupplyBoon"><strong>◆ '+huEsc(supplyName(kit.boon))+'</strong><span>'+huEsc(supplyBoonRule(kit.boon))+'</span></div>':'')+'</section>';
}
let huWorkDie='n1',huWorkSide=5;
function huWorkbench(run){
  const dice=bagWorkshop(run),die=dice.find(d=>d.key===huWorkDie)||dice[0];
  const choices=dice.map(d=>huBtn('huPickDie',huEsc(d.name),'huPick','data-id="'+d.key+'" aria-pressed="'+(d===die)+'"')).join('');
  const faces=die.faces.map((_,i)=>huBtn('huPickSide','','huPick','data-n="'+i+'"')).join('');
  return '<div class="huFaceBench"><strong>Die</strong><div class="huBenchDice" role="group" aria-label="Choose a die">'+choices+'</div><strong>Face</strong><div class="huBenchSides" role="group" aria-label="Choose a face">'+faces+'</div><p></p>'+huBtn('huTrainFace','','triQuiet')+'</div>';
}
function huUpdateBench(){
  const bench=huBody.querySelector('.huFaceBench');
  if(!bench||!huRun?.supplyRun?.bag)return;
  const dice=bagWorkshop(huRun),die=dice.find(d=>d.key===huWorkDie)||dice[0];
  huWorkDie=die.key;
  const marks=huRun.supplyRun.bag.marks||{};
  for(const b of bench.querySelectorAll('[data-do=huPickDie]'))b.setAttribute('aria-pressed',b.dataset.id===die.key);
  for(const b of bench.querySelectorAll('[data-do=huPickSide]')){
    const i=Number(b.dataset.n),name=handFaces[die.faces[i]].name;
    const label=(/^n[1-5]$/.test(die.key)?'':(i+1)+' · ')+name+(marks[die.key+'-'+i]?' ★':'');
    b.textContent=label;b.setAttribute('aria-pressed',i===huWorkSide);
  }
  const key=die.key+'-'+huWorkSide,face=handFaces[die.faces[huWorkSide]].name;
  bench.querySelector('p').textContent=die.name+' · '+face+' gives +10 attack before multiplication when active with a soldier.';
  const buy=bench.querySelector('[data-do=huTrainFace]');
  buy.dataset.id=key;buy.textContent=marks[key]?'Already trained':'Train face · 4 Supply';
  buy.disabled=!!marks[key]||handSupply(huRun)<4||!(huRun.phase==='reward'||(huRun.phase==='battle'&&huRun.turn===1&&!huRun.rollsUsed));
}
function huSupplyShop(run){
  const items=supplyOffers(run),wallet=handSupply(run);
  const offers=items.map(item=>{
    const symbol=item.id==='train'?run.supplyRun.weapon.id:item.id;
    const price=item.cost+' Supply';
    const replacesReserve=item.id.startsWith('buy-')&&run.supplyRun.reserve;
    const action=huBtn(replacesReserve?'huSupplyReview':'huSupplyBuy',huEsc(price),'triQuiet','data-id="'+huEsc(item.id)+'" aria-label="'+huEsc(item.name+', '+price)+'"'+(item.enabled?'':' disabled'));
    return '<article class="hsItem">'+huSupplyStamp(symbol)+'<div class="hsText"><h4>'+huEsc(item.name)+'</h4><p>'+huEsc(item.detail)+'</p>'+action+'</div></article>';
  }).join('');
  return '<section class="hsDepot huSupplyShop"><header><h3>Field shop</h3><b>'+wallet+' Supply</b></header>'+
    (run.phase==='battle'&&(run.turn!==1||run.rollsUsed)?'<p>Trading resumes when you secure this position.</p>':'')+(run.supplyRun.bag?'<details class="huBench"><summary>Train one die face</summary>'+huWorkbench(run)+'</details>':'')+'<div class="hsGrid">'+offers+'</div></section>';
}
function huSupplyDraft(run,draft){
  if(draft.kind==='bag'){
    const ids=[...new Set(draft.options.map(o=>o.id.split('~')[0]))];
    const choices=ids.map(id=>{
      const variants=draft.options.filter(o=>o.id.split('~')[0]===id);
      const item=bagEntry(id,run.supplyRun.bag);
      const buttons=variants.map(o=>{
        const old=o.id.split('~')[1];
        const label=old?'Replace '+bagEntry(old)[0]+(run.supplyRun.bag.items.find(x=>x.id===old)?.trained?' (trained)':''):item?'Take '+item[0]:'Take 2 Supply';
        return huBtn('huSupplyChoose','<span>'+huEsc(label)+'</span>'+(o.hint?'<small class="huRewardHint">'+huEsc(o.hint)+'</small>':''),'triQuiet huRewardAction','data-id="'+huEsc(o.id)+'"');
      }).join('');
      return '<article class="huRewardPick">'+huSupplyStamp(id)+'<div><b>'+huEsc(item?item[0]:'Keep your dice')+'</b><p>'+huEsc(item?item[1]:'Gain 2 Supply to spend in the shop.')+(run.step===0&&run.supplyRun.bag.edition>=2&&item?' Starts in your next hand.':'')+'</p>'+buttons+'</div></article>';
    }).join('');
    const next=handPositions[run.step+1];
    return huNav(run)+'<section class="triAfter huSupplyStop"><div><small>'+huEsc(run.position.name)+' secured</small><h2>Choose a reward</h2><p>Your pick takes you to '+huEsc(next.name)+'.</p>'+huCardMilestone(run)+'</div><div class="huSupplyChoices">'+choices+'</div></section>';
  }
  const optionButtons=draft.options.map(o=>huBtn('huSupplyChoose',huSupplyStamp(o.id)+'<b>'+huEsc(o.name)+'</b><span>'+huEsc(o.detail)+'</span>',
    'huSupplyChoice','data-id="'+huEsc(o.id)+'"')).join('');
  return huNav(run)+'<section class="triAfter huSupplyStop"><div><small>'+huEsc(run.position.name)+(run.phase==='reward'?' secured':'')+'</small><h2>'+huEsc(draft.title)+'</h2>'+
    (draft.detail?'<p>'+huEsc(draft.detail)+'</p>':'')+huCardMilestone(run)+'</div><div class="huSupplyChoices">'+optionButtons+'</div></section>';
}
function huSupplyDebrief(run){
  const preview=handRewardPreview(run,'recruit'),next=handPositions[run.step+1];
  return huNav(run)+'<section class="triAfter huSupplyStop"><div><small>Position secured</small><h2>'+huEsc(run.position.name)+'</h2><p>Your troops '+run.troops+' → '+preview.troops+' / '+preview.maxTroops+' after regrouping.</p></div>'+
    huCardMilestone(run)+huSupplyKit(run)+'<footer>'+huShopButton(run)+huBtn('huSupplyAdvance','Advance to '+huEsc(next.name),'triPrimary')+'</footer></section>';
}
function huFocusSupply(){
  huRoot.querySelector('[data-do=huSupplyChoose], [data-do=huSupplyAdvance], [data-do=huRollBoth]')?.focus({preventScroll:true});
}

function huAfter(run){
  const reward=run.phase==='reward',victory=run.phase==='victory';
  if(!reward){
    return '<header class="triNav huEndNav"><h1>Company headquarters</h1>'+huBtn('huMenu','Menu','triQuiet')+'</header>'+
      '<section class="triAfter huAfter huHQAfter"><div class="huDebriefLead"><span class="triOverline">'+(victory?'Operation complete':'Operation ended')+'</span>'+
      '<h2>'+huEsc(victory?'Front secured':'Company overrun')+'</h2><p>'+huEsc(run.position.name)+' · '+(run.step+Number(victory))+' of '+handPositionCount(run)+' positions secured</p></div>'+
      huCardMilestone(run)+(run.supplyRun?handCardBoard(run,null):'')+handHQView(run)+'<footer>'+huBtn('huStart','Deploy next company','triPrimary')+(run.supplyRun?huBtn('huCustom','Choose starting squad','triQuiet'):'')+'</footer>'+
      '<details class="huOperationReview"><summary>Operation record and final attack</summary>'+handRecordDebrief(run)+(run.report?huReceiptButton(run.report):'')+
      (run.supplyRun?'':handCardSummary(run,null))+'</details></section>';
  }
  return huNav(run)+'<section class="triAfter huAfter"><div><span class="triOverline">Position secured</span><h2>'+huEsc(run.position.name)+'</h2>'+
    huStatus(run,null)+'<p>Promotion to rank '+(run.step+2)+' adds '+handPromotionCapacity+' troop capacity. Your company also recovers up to '+huName(run.skirmish?1:handRegroup,'troop','troops')+'.</p>'+
    (run.report?huReceiptButton(run.report):'')+'</div>'+
    '<div class="triRewards"><h3>Choose a free promotion</h3>'+handRewards.map(r=>huRewardChoice(run,r)).join('')+'</div>'+
    '<footer class="huRewardFooter">'+huShopButton(run)+huBtn('huAdvance','Next position','triPrimary',huReward?'':'disabled')+'</footer></section>';
}
function huRender(rolling=[]){
  const active=huScreen==='run'&&huRun,draft=active&&huRun.supplyRun?supplyDraft(huRun):null;
  const battle=active&&!draft&&huRun.phase==='battle';
  huRoot.className='triRoot huRoot '+(battle?'arena huBattle'+(huRun.supplyRun?' huCardBattle':''):active?'warroom triDebrief':'titleLaunch triHome');
  if(!active){huRoot.innerHTML=huHome();return;}
  if(draft){huRoot.innerHTML=huSupplyDraft(huRun,draft);return;}
  if(!battle){huRoot.innerHTML=huRun.supplyRun&&huRun.phase==='reward'?huSupplyDebrief(huRun):huAfter(huRun);return;}
  const p=handPreview(huRun),model=huPatternModel(huRun,p);
  if(!huRun.dice[huSelected].face){
    const first=huRun.dice.findIndex(d=>d.face);
    huSelected=first<0?0:first;
  }
  huRoot.innerHTML=huNav(huRun)+huBoard(huRun,p)+huTable(huRun,p,model,rolling);
}
function huAttackMath(p){
  const support=p.cardStrike?.damagePoints||0;
  if(p.dud&&!support)return '<p><b>No soldier · 0 attack damage.</b> '+huEsc(p.pattern.name)+' multiplies 0 by '+p.pattern.multiplier+'. A soldier supplies the first 10 damage and can carry one weapon. Your ground, cover and recovery effects still apply.</p>';
  const equipped=p.specials?.find(s=>s.face==='rifleman');
  const rifle=equipped?.partner!=null?p.specials[equipped.partner].face:p.weapon;
  const names={'Command':'Starting attack','Rifle drill':'Rifleman with '+(handFaces[rifle]?.name||'rifle'),'Scout carbine':'Scout + Carbine',
    'Wounded line':'Veteran vs wounded line','Rifle range':'Service rifle on good ground',
    'Mortar range':'Field mortar on good ground or carried by a Spotter',
    'Steady fire':'Support gun with '+p.pattern.name};
  const terms=p.baseTerms.map(t=>huEsc(names[t.name]||t.name)+' +'+handPoints(t.value)).join(' · ');
  const squadAttack=handToUnits(handToPoints(p.rolledDamage)-support);
  const bypass=handPierceTerms(p,p.goodGround,squadAttack);
  if(p.directBonus)bypass.push({name:'Hunter',value:p.directBonus});
  const bypassCap=bypass.reduce((sum,t)=>sum+handToPoints(t.value),0);
  const bypassSources=bypass.map(t=>huEsc(t.name)+' '+handPoints(t.value)).join(' + ');
  const penetration=p.pierced?' '+handPoints(p.pierced)+' bypassed armor ('+bypassSources+
    (bypassCap>handToPoints(p.pierced)?' capacity, limited by the shot or remaining health':'')+'). ':'';
  const trigger=p.boonName?bagFindTrigger(p.supplyKit?.bag,p.activeFaces||[],p.pattern.values):'';
  const boon=p.boonName?'<li><b>◆ '+huEsc(p.boonName)+'</b><span>'+huEsc((trigger?trigger+'. ':'')+supplyBoonRule(p.supplyKit?.boon||huRun.supplyRun?.boon||p.boonName,p.supplyKit?.bag||huRun.supplyRun?.bag))+'</span></li>':'';
  const volley=p.cardStrike?'<li><b>Complete the scorecard · +'+support+' attack</b><span>'+p.cardStrike.score+
    ' points on this card. Each 2 points add 1 support damage. After the squad attacks, the volley deals '+p.cardArmorPoints+' to armor and '+p.cardHealthPoints+' to health.</span></li>':'';
  const wasted=handToUnits(handToPoints(p.rolledDamage)+handToPoints(p.directBonus||0)-handToPoints(p.armorSpent)-handToPoints(p.damage));
  return '<ol class="huMath"><li><b>Build the attack · '+handPoints(p.base)+' damage before dice</b><span>'+(p.dud?'No soldier was rolled. The scorecard can still call in support.':terms)+'</span></li>'+
    '<li><b>Add the five dice · +'+handPoints(p.numberBonus)+'</b><span>'+p.pattern.values.join(' + ')+' = '+p.pattern.sum+' dots. Every '+p.pipDivisor+' dots add '+handPoints(1)+' damage.</span></li>'+
    '<li><b>Multiply for '+huEsc(p.pattern.name)+' · ×'+p.multiplier+'</b><span>'+huEsc(p.boonPoints?p.formula:handPointFormula(p))+'.</span></li>'+boon+volley+
    '<li><b>Apply the hit · '+handPoints(p.damage)+' enemy HP lost</b><span>'+handPoints(p.armorSpent)+' damage absorbed by shared armor ('+handPoints(p.beforeArmor)+' → '+handPoints(p.endArmor)+'). '+
    penetration+(p.directBonus?'Hunter adds '+handPoints(p.directBonus)+' direct damage, included in enemy HP lost. ':'')+
    (wasted>0?handPoints(wasted)+' excess damage after enemy health reaches zero.':'')+'</span></li></ol>';
}
function huBridgeDetail(p){
  if(!huRun.bridgeGuns||p.step!==2||p.turn!==2||p.win)return '';
  const support=p.cardStrike?.damagePoints;
  const score=handPoints(p.rolledDamage)+' total attack before armor'+(support?', including '+support+' from support':'');
  return '<p><b>Bridge guns</b> · '+score+'. '+(p.bridgeInterrupted?
    'The attack reached '+handBridgeAttack+' and silenced the guns for this turn.':
    'The guns need '+handBridgeAttack+' attack to silence. The enemy can reply this turn.')+'</p>';
}
function huReceiptDetail(report){
  if(!report)return;
  huSheet('Last attack',handFieldReceipt(report)+huScoreReceipt(report,true)+huAttackMath(report)+huBridgeDetail(report)+(report.retreatPrevented?huSpecialtyEffect(report):'')+
    '<p>Enemy health '+report.beforeEnemyHP+' → '+report.afterEnemyHP+'. Armor '+handPoints(report.beforeArmor)+' → '+handPoints(report.endArmor)+'. Your troops '+report.beforeTroops+' → '+report.endTroops+'.</p>');
}
function huPatterns(){
  const run=huRun&&huScreen==='run'&&huRun.phase==='battle'?huRun:null;
  const preview=run?handPreview(run):null;
  const pattern=preview?.pattern,near=pattern?handTacticalHint(run,preview):null;
  const chase=run?.quickFire&&near?huBtn('huChase','Reroll just die '+(near.slot-2),'triPrimary','data-n="'+near.slot+'"'):'';
  const odds=chase?' '+near.faces.length+' in 6 for that exact result.'+
    (near.categoryFaces.length>near.faces.length?' Any '+near.name.toLowerCase()+': '+near.categoryFaces.length+' in 6 ('+near.categoryFaces.join(' or ')+').':'')+
    ' The other dice stay put.':'';
  huSheet('Number combinations',(pattern?'<p><b>'+huEsc(pattern.name)+' ×'+pattern.multiplier+'</b> · '+huEsc(pattern.values.join(' + '))+' = '+pattern.sum+' pips.</p>':'')+
    (near?'<p class="huNearDetail"><b>One die away</b> · '+huEsc(near.text+odds)+'</p>'+chase:'')+
    '<p>Three of a kind turns 20 damage into 35 (20 × 1.75). When a combo gives a fraction of a point, round down once. For example, 37.5 deals 37.</p>'+
    '<div class="huRecipeList">'+(run?.skirmish||!run?handClassicRecipes:handRecipes).map(r=>'<div><b>'+huEsc(r.name)+'</b><strong>×'+r.multiplier+'</strong><span>'+huEsc(r.rule)+'</span></div>').join('')+'</div>');
}
function huDetails(){
  const run=huRun,p=handPreview(run);
  const chance=p.pressure;
  const coverSources=handCoverTerms(p,p.goodGround,run.turn<=3?run.upgrades.scout:0).map(t=>t.name+' +'+t.value);
  const coverLine=coverSources.length?' Cover blocks up to '+huName(p.cover,'hit','hits')+' ('+huEsc(coverSources.join(', '))+').':' You have no cover this hand.';
  const losses=chance.minLoss===chance.maxLoss?String(chance.minLoss):chance.minLoss+'–'+chance.maxLoss;
  huSheet('Attack breakdown',huAttackMath(p)+huBridgeDetail(p)+
    '<h3>Enemy reply</h3><p>'+(p.win?'Enemy health reaches zero before the reply.':p.bridgeInterrupted?p.afterEnemyHP+' enemy health remains. The silenced guns roll no reply dice.':p.afterEnemyHP+' enemy health remains after your shot. Every '+handReplySize(p.pattern?.classic,run)+' health, rounded up, supplies one die, so the enemy rolls '+huName(chance.dice,'die','dice')+'. Each '+chance.hitAt+' or higher costs one troop before cover.'+coverLine+' Possible losses this hand · '+losses+'.')+'</p>'+
    (p.heal?'<p>You recover '+huName(p.heal,'troop','troops')+' before the reply.</p>':'')+
    (p.retreatPrevented?huSpecialtyEffect(p):'')+huBtn('huGround','Ground '+p.beforeGround+' → '+p.attackGround+' for this shot · Why?','triQuiet')+
    huBtn('huPattern','Number combinations','triQuiet'),'breakdown');
}
function huLinks(){
  const run=huRun,p=handPreview(run);
  if(!handIsMixed(run)){huSheet('Action hand','<p>This saved hand has one soldier die, one weapon die and one action die. The next hand uses three mixed special dice.</p>');return;}
  const fielded=(p.specials||[]).filter(s=>s.face);
  const rows=fielded.map(s=>{
    const link=huLinkExplanation(s,p.pattern);
    return '<li><b>'+huEsc(handFaces[s.face].name)+'</b> <small>'+huEsc(s.rule)+'</small>'+
      (link?'<span>'+huEsc(link)+'</span>':'')+'</li>';
  }).join('');
  const sides=huGroupsForHelp(run);
  huSheet('Special dice and links','<p>Each soldier contributes 10 damage. Each soldier can carry one weapon. Its face shows the attack it adds. Actions can support the whole squad. Without a soldier you can still gain ground, cover or recovery.</p>'+
    (rows?'<ul class="huLinksList">'+rows+'</ul>':'')+
    '<p>A ◆ marks a face and the numbers that activate its bonus. The bonus requires the exact combination you score. Damage bonuses join the attack before the multiplier.</p>'+sides,'links');
}
function huFaceStamp(id){
  return '<span aria-hidden="true" class="huGuideStamp huGuide-'+handFaces[id].kind+'">'+tdStamp(id,handFaces[id].kind,false)+'</span>';
}
function huFaceSide(run,slot,side,viewing){
  const f=handFaces[side.id],name=slot===2&&side.id==='pip6'?'Field six':f.short;
  const caption=run.supplyRun&&f.kind==='weapon'?(run.supplyRun.bag?bagAttack(side.id):supplyWeaponAttack(supplyDieWeaponRank(run.supplyRun,slot,side.id)))+' atk carried':!side.equipped?'Alternative':run.dice[slot].face===side.id?'Rolled':'';
  return huBtn('huInspectSide',huFaceStamp(side.id)+'<span>'+huEsc(name)+'</span>'+(caption?'<small>'+caption+'</small>':''),
    'huGuideSide','data-n="'+slot+'" data-id="'+side.id+'" aria-label="'+huEsc(name+(caption?', '+caption:''))+'" aria-pressed="'+(viewing===side.id)+'"');
}
function huGroupsForHelp(run){
  return huGroups.action.map(i=>'<details class="huSideList"><summary>Die '+huLetters[i]+' · six faces</summary><div class="huGuideSides">'+
    handGuideSides(run,i).map(side=>huFaceSide(run,i,side,'')).join('')+'</div></details>').join('');
}
function huFaceDetails(slot=huSelected,id=null){
  const run=huRun,die=run?.dice?.[slot];
  if(!die)return;
  const faces=handGuideSides(run,slot),p=handPreview(run);
  const g=handGuideFace(run,slot,id||die.face||faces[0].id,p);
  if(!g)return;
  const kind=slot<3?huFamilies[die.kind]+' die '+(slot+1):'Number die '+(slot-2);
  const level=g.level?'<p class="huGuideLevel"><b>'+huEsc(g.level.rank?'Field level '+g.level.rank:'Available in the field shop')+'</b> '+huEsc(g.level.rule)+'</p>':'';
  const link=g.combo?'<section class="huGuideLink"><h3>◆ Face bonus · '+huEsc(g.combo.name)+' <small>×'+g.combo.multiplier+'</small></h3><p>'+huEsc(g.combo.rule)+' When this face is active and that combination scores, gain <strong>'+huEsc(g.combo.effect)+'</strong>.</p></section>':'';
  const card=g.card?'<p class="huGuideCard">'+huEsc(g.card)+'</p>'+huBtn('huScoreCard','Open scorecard','triQuiet'):'';
  const combinations=g.combinations.length?'<details class="huGuideCombos"><summary>Number combinations and linked faces</summary><div class="huRecipeList">'+
    g.combinations.map(r=>'<div><b>'+huEsc(r.name)+'</b><strong>×'+r.multiplier+'</strong><span>'+huEsc(r.rule)+(r.key==='chance'?'':' Example · '+r.sample)+
      (r.partners.length?'<br>Links · '+huEsc(r.partners.join(', ')):'')+'</span></div>').join('')+'</div></details>':'';
  const current=g.current&&g.thisHand?'<p class="huGuideThis"><b>This hand</b> '+huEsc(g.thisHand)+'</p>':'';
  const equipped=faces.filter(f=>f.equipped),alternates=faces.filter(f=>!f.equipped);
  const choices='<section class="huGuideOptions"><h3>Faces on this die</h3><div class="huGuideSides">'+equipped.map(side=>huFaceSide(run,slot,side,g.id)).join('')+'</div></section>'+
    (alternates.length?'<section class="huGuideOptions"><h3>Replacement face</h3><div class="huGuideSides">'+alternates.map(side=>huFaceSide(run,slot,side,g.id)).join('')+'</div></section>':'');
  huSheet(g.title,'<div class="huFaceGuide"><div class="huGuideHero">'+huFaceStamp(g.id)+'<div><b>'+huEsc(g.role)+'</b><small>'+huEsc(kind)+(g.current?' · rolled':g.side.equipped?' · possible face':' · outside this die')+'</small></div></div>'+
    (!g.side.equipped?'<p class="huGuideLock">'+huEsc(g.side.reason)+'</p>':'')+
    '<p>'+huEsc(g.detail.join(' '))+'</p>'+link+current+level+card+combinations+choices+'</div>','face');
}
function huMenu(){
  const active=huRun&&!huFinished(huRun);
  if(handSupplyMode){
    const battle=huScreen==='run'&&huRun?.phase==='battle';
    const view=battle?huBtn('huView','Battlefield view · '+huEsc(handViewNames[huView]),'triQuiet'):'';
    const home=huScreen==='run'?huBtn('huHome','Return to title','triQuiet'):'';
    const recent=huRun?.report?huBtn('huLast','Last turn','triQuiet'):'';
    huSheet('Command menu','<div class="triMenuList">'+view+recent+huBtn('huWalk','How to play','triQuiet')+
      huBtn('huHelp','Full rules','triQuiet')+(huRun?huBtn('huHQ','Headquarters','triQuiet'):'')+huBtn('huBackup','Copy or restore a save','triQuiet')+
      home+(active?huBtn('huRestart','Restart campaign','triQuiet'):'')+huBtn('huOtherGames','Other campaigns','triQuiet')+'</div>','menu');
    return;
  }
  const main='<a class="triLink" href="game.html">Main game</a>';
  const alternate='<a class="triLink" href="frontline.html">Frontline Dice</a><a class="triLink" href="breakthrough.html">Alternate · Breakthrough</a>';
  const earlier=huBtn('huHome','Older version','triQuiet','aria-current="page"');
  huSheet('Command menu','<div class="triMenuList">'+main+alternate+earlier+huBtn('huWalk','Replay walkthrough','triQuiet')+huBtn('huHelp','Game rules','triQuiet')+
    (huRun?huBtn('huHQ','Headquarters · permanent orders','triQuiet'):'')+(huScreen==='run'?huShopButton(huRun):'')+
    (huRun?.skirmish?huBtn('huScoreCard','Yahtzee scorecard','triQuiet'):'')+
    (active?huBtn('huRestart','Start a new operation','triQuiet'):'')+(huRun?.report?huBtn('huLast','Last attack and enemy dice','triQuiet'):'')+
    huBtn('huBackup','Copy or restore a save','triQuiet')+'</div>');
}
function huAdvanceExample(useAdvance){
  // The example goes through the live forecast without touching the player's operation.
  const demo=handNew(1,true);
  demo.ground=1;demo.armor=2;demo.rollsUsed=1;
  [useAdvance?'advance':'rally','rifle','engineer','pip2','pip2','pip2','pip5','pip6'].forEach((face,i)=>{demo.dice[i].face=face;});
  const p=handPreview(demo);
  const choices=[['rally','Rally'],['advance','Advance']].map(([id,label])=>
    huBtn('huExample',label,'triChoice','data-id="'+id+'" aria-pressed="'+((id==='advance')===useAdvance)+'"')).join('');
  huSheet('Try Advance','<p>Practice hand at Normandy. You have 1 ground and an Engineer carrying a Service rifle. Three twos activate the rifle’s +10 damage link. Switch the action to compare the same five numbers.</p>'+
    '<div class="huDemoChoices">'+choices+'</div><p aria-live="polite"><b>Ground '+p.beforeGround+' → '+p.attackGround+' · '+p.cover+' cover</b><br>'+
    (p.goodGround?'Advance reaches good ground at 3. Your rifle gains another '+handPoints(1)+' damage, and cover can block one hit.':'Rally gives 1 cover. You stay at 1 ground, below the rifle’s range bonus.')+'</p>'+
    huAttackMath(p),'example');
  huBody.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
}
const huWalkKey='foothold.walkthrough.v1';
const huWalkSteps=[
  ['Take the position','Reduce enemy health to zero and keep your troops alive. Your squad dice show who is fighting. Each soldier can carry one weapon.'],
  ['Keep a useful roll','Tap a die to hold it. Reroll loose dice to change both rows, or reroll only the squad or numbers. Inspect dice shows the abilities on each face.'],
  ['Read your attack','The number combination multiplies your attack. A ◆ Bonus marks a matching face that adds an effect. Armor absorbs damage first. The forecast shows how much reaches enemy health.'],
  ['Score your hand',handSupplyMode?'Attack automatically files a score. Tap Scorecard before attacking to choose a different box. Filling all 13 calls in support fire.':'Tap an open box to choose your score. Attack files it. Every 15 points earns 1 Supply. Filling the 13th box calls in support fire worth half the card’s points.']
];
let huWalkStep=0;
function huWalkSeen(){
  try{return window.localStorage.getItem(huWalkKey)==='1';}catch{return false;}
}
function huWalk(index){
  huWalkStep=index;
  try{window.localStorage.setItem(huWalkKey,'1');}catch{/* A restricted store can still show the guide. */}
  const [title,copy]=huWalkSteps[index],last=index===huWalkSteps.length-1;
  const examples=[
    ['Soldier','+','Weapon'],['✓ Held','↻','Loose dice'],
    ['20 damage','× 1.75','35 attack'],handSupplyMode?['160 card pts','÷ 2','80 support']:['Full house','→','25 points']
  ];
  huSheet(title,'<section class="huWalk"><small>Walkthrough · '+(index+1)+' of '+huWalkSteps.length+'</small><div class="huWalkExample">'+
    examples[index].map(value=>'<b>'+value+'</b>').join('')+'</div><p>'+copy+'</p><footer>'+
    (index?huBtn('huWalkBack','Back','triQuiet'):'')+huBtn(last?'huClose':'huWalkNext',last?'Done':'Next','triPrimary')+'</footer></section>','walk','Skip');
  huBody.querySelector('.huWalk .triPrimary')?.focus({preventScroll:true});
}
function huHelp(){
  const legacy=huRun&&!huFinished(huRun)&&!handIsMixed(huRun);
  const start=legacy?'This saved hand has five throws and dedicated soldier, weapon and action dice. After this hand, you get three throws and three mixed special dice.':
    'You have three throws per hand. Roll either set on its own, or roll both. Each special die mixes soldiers, weapons and actions.';
  const supplyRules=handSupplyMode&&(!huRun||huRun.supplyRun?.bag)?'<p><b>Company bag.</b> Choose a soldier, weapon and tactic. Each hand draws three different dice from your bag. Rerolls keep the same dice. Pick up whole dice in requisitions, or take Supply. Specializing an item increases its signature face from three sides to four.</p>':handSupplyMode?'<p><b>Build your kit.</b> Start with Recruits and Pistols. Halfway through the first enemy’s health, a crate lets you choose a new face or Sandbags. Clear the position to pick a boon for one face and number combination. The next position opens the armory. Training stays with a packed weapon. Open Company kit between positions or before the first throw to switch it back in.</p>':'';
  const cardRules=handSupplyMode?'Tap an open box on the scorecard to choose where your next attack scores. A full house can earn 25 in its own box or count toward an upper box. After all 13 are filled, your company calls in a support volley worth half that card’s score, rounded down. An upper score of 63 earns 35 bonus points, which count toward the volley. If enemies remain, your next hand starts a fresh card.':'Tap an open scorecard box to choose your score for this attack. A full house can score 25 in its own box or go toward an upper box.';
  huSheet('How to play','<p><b>Roll your two hands.</b> '+start+' All five dice score in new battles. A pair or two pairs score as Chance.</p>'+supplyRules+
    '<p><b>Build a squad.</b> A soldier attacks for 10 damage. One weapon can join each soldier and add its displayed attack. Actions support the squad. A hand without a soldier can still use ground, cover and recovery.</p>'+
    '<p><b>Look for ◆ links.</b> A face can trigger an extra effect when its exact number combination scores. Tap Inspect dice and choose a squad die to see its possible links. A highlighted face marks an active link.</p>'+
    '<p><b>Hold the faces you want.</b> After a throw, tap a die or its name to hold it. A checkmark and Held label mark dice that stay on the table. Tap the same die to release it. Inspect dice shows each die’s six faces and combinations, even before the first throw and after the last. Reroll loose dice spends one throw and rerolls every loose die across the two rows. Use the reroll on either row to change just the loose dice in that row.</p>'+
    '<p><b>File a score.</b> '+cardRules+' Every 15 card points earns 1 Supply. '+(huRun?.supplyRun?'When you file box 13, every 2 points on that card add 1 support damage to the attack. A new round begins if positions remain. ':'')+'Spend Supply at the Field shop before the first throw at a position or after a win. Finish an operation to earn merits for permanent orders at Headquarters.</p>'+
    '<p><b>Choose when to attack.</b> Tap the attack forecast to see how your soldier, weapon and action build damage. A total of '+handPipDivisor+' or more dots on your five scoring dice adds '+handPoints(1)+' damage, then your number combination multiplies the total. Armor absorbs damage first. The rest reduces one shared enemy health bar. Every '+handReplySize(huRun?.skirmish??true,huRun)+' enemy health, rounded up, supplies a reply die. A die at or above the shown threshold scores one hit. Each hit costs one of your troops unless cover blocks it. Bring enemy health to zero to take the position. During playback, Speed changes how long each effect stays on screen. Skip to result takes you to the completed roll.</p><p><b>Advance for good ground.</b> Advance moves you forward 2 before the shot. At Normandy, 3 ground gives 1 cover and improves rifle and mortar damage. Tap Ground on any battlefield to see its threshold and this hand’s movement.</p>'+huBtn('huExample','Try Advance with example dice','triQuiet')+huBtn('huPattern','See number combinations','triQuiet'));
}
function huBackup(){
  huSheet('Save backup','<label for="huBackupText">Copy your save or paste a backup to restore.</label><textarea id="huBackupText" spellcheck="false"></textarea><div class="triTargets">'+(huRun?huBtn('huCopy','Copy save','triQuiet'):'')+huBtn('huSaveRead','Restore save','triQuiet')+'</div>');
  huBody.querySelector('textarea').value=huRun?handExport(huRun):'';
}
function huSpeedLabel(){
  const next=huSpeeds[(huSpeeds.indexOf(huSpeed)+1)%huSpeeds.length];
  return '<b>Speed '+huSpeed+'×</b><small>Tap for '+next+'×</small>';
}
function huChangeSpeed(el){
  huSpeed=huSpeeds[(huSpeeds.indexOf(huSpeed)+1)%huSpeeds.length];
  try{window.localStorage.setItem(huSpeedKey,String(huSpeed));}catch{/* Keep the selection for this session. */}
  el.innerHTML=huSpeedLabel();
  huRoot.querySelector('.handField')?.dispatchEvent(new Event('handplaybackspeed'));
}

function huStartPlayback(field){
  const focusWasInGame=huRoot.contains(document.activeElement);
  huRoot.classList.add('huPlayback');
  const card=huRoot.querySelector('.hcBoard');
  if(card&&huRun.report.scorecard)card.outerHTML=handCardBoard(huRun,null,huRun.report.scorecard);
  huRoot.querySelectorAll('button[data-do]').forEach(button=>button.disabled=true);
  for(const die of huRoot.querySelectorAll('.tdRolling,.tdFocused')){
    die.classList.remove('tdRolling','tdFocused');
    die.removeAttribute('aria-current');die.removeAttribute('aria-describedby');
  }
  while(field.nextElementSibling)field.nextElementSibling.remove();
  field.insertAdjacentHTML('afterend','<section class="huPlayReadout" aria-label="Attack sequence">'+
    '<div class="huPlayStep" role="status" aria-live="polite" aria-atomic="true"><small data-hu-count></small>'+
    '<strong data-hu-step-title></strong><span data-hu-step-detail></span>'+(huRun.supplyRun?'<div class="huPlayEquation"></div>':'')+'</div>'+
    '<div class="huPlayScore"><span data-hu-score-name>Damage</span><strong data-hu-score>0</strong>'+(huRun.supplyRun?'<div class="huPlayDice" hidden></div>':'')+'</div></section>');
  huRoot.querySelector('.huRollFooter').innerHTML=huBtn('huSpeed',huSpeedLabel(),'huSpeed')+
    huBtn('huSkip','Skip to result','huSkip');
  if(focusWasInGame)huRoot.querySelector('[data-do=huSpeed]').focus({preventScroll:true});
}

const huCueTargets={
  ground:'[data-hu-ground]',armor:'[data-hu-armor]',troops:'[data-hu-troops]',
  'enemy-hp':'[data-hu-enemy-hp]',multiplier:'.huPattern strong b',base:'.huPlayScore',cover:'.huPlayScore'
};
function huShowBeat(sample,run,report){
  const put=(key,value)=>{
    const el=huRoot.querySelector('[data-hu-'+key+']');
    if(el&&value!=null)el.textContent=String(value);
  };
  for(const [key,value,max] of [['troops',sample.troops,run.maxTroops],['enemy-hp',sample.enemyHP,run.maxEnemyHP]]){
    if(value==null)continue;
    const meter=huRoot.querySelector('[data-hu-meter="'+key+'"]');
    if(meter){
      meter.setAttribute('aria-valuenow',String(value));
      meter.firstElementChild.style.width=100*value/max+'%';
    }
    put(key,value);
  }
  put('ground',sample.ground);
  if(sample.armor!=null)put('armor',handPoints(sample.armor));
  const beat=sample.beat;
  if(!beat)return;
  put('count','Step '+(sample.index+1)+' / '+sample.total);
  put('step-title',beat.title);
  put('step-detail',beat.detail);
  if(beat.kind==='shot'){
    put('score-name',beat.cardStrike?'Support':'Shot power');put('score',beat.points);
  }else if(beat.kind==='block'){
    put('score-name','Blocked');put('score',report.blockedHits);
  }else if(beat.target==='cover'&&beat.cover!=null){
    put('score-name','Cover');put('score',beat.cover);
  }else if(beat.kind==='enemy-roll'||beat.kind==='reply'){
    put('score-name',beat.kind==='enemy-roll'?'Hits':'Lost');
    put('score',beat.kind==='enemy-roll'?report.enemyHits:report.losses);
  }else if(beat.attackPoints!=null||beat.basePoints!=null){
    put('score-name',beat.attackPoints!=null?'Attack':'Damage');
    put('score',beat.attackPoints??beat.basePoints);
  }
  for(const previous of huRoot.querySelectorAll('[data-hu-cue]'))delete previous.dataset.huCue;
  const selector=beat.kind==='card-volley'?'.hcMark[data-recent="true"]':huCueTargets[beat.target];
  const target=selector?huRoot.querySelector(selector):null;
  if(target)target.dataset.huCue='result';
  const group=beat.kind==='multiply'||beat.kind==='numbers';
  for(const [order,slot] of beat.slots.entries()){
    const die=huRoot.querySelector('.huRack .tdDie[data-n="'+slot+'"]');
    if(die)die.dataset.huCue=group||order===0?'source':'linked';
  }
}

async function huSubmit(){
  if(huBusy||huRun?.phase!=='battle')return;
  const run=huRun,field=huRoot.querySelector('.huFieldHost'),report=handAttack(run);
  if(!report)return;
  huBusy=true;
  // Opening a new hand has no cost or shop choice within a battle. Save its roll with the attack.
  if(run.supplyRun?.bag&&run.phase==='battle'&&!supplyDraft(run))handRoll(run,'both');
  huPersist();huClose();
  const controller=new AbortController();
  huPlayback=controller;
  try{
    if(run!==huRun||!field?.isConnected)return;
    huStartPlayback(field);
    if(document.hidden)controller.abort();
    const show=sample=>{if(field.isConnected)huShowBeat(sample,run,report);};
    await handAttackField(field,report,show,{getSpeed:()=>huSpeed,signal:controller.signal,onImpact:show,
      equationHost:huRoot.querySelector('.huPlayEquation'),replyTray:huRoot.querySelector('.huPlayDice')});
  }finally{
    const focusWasOnPlayback=huRoot.contains(document.activeElement);
    huPlayback=null;huBusy=false;huSelected=0;huReward='';huRender();
    if(focusWasOnPlayback)huRoot.querySelector('[data-do=huRollBoth]:enabled,[data-do=huSupplyChoose]:enabled,[data-do=huSupplyAdvance]:enabled,[data-do=huReward]:enabled,[data-do=huHQBuy]:enabled,[data-do=huStart]:enabled')?.focus({preventScroll:true});
  }
}
function huRollGroup(mode){
  const run=huRun,slots=huGroups[mode].filter(i=>!run.skirmish||i<run.dice.length);
  const changed=slots.filter(n=>!run.dice[n]?.held);
  if(!handRoll(run,mode))return;
  if(!slots.includes(huSelected)||!run.dice[huSelected].face)huSelected=changed[0];
  if(!huPersist()&&huScreen==='home')return;
  huRender(changed);
}
async function huClick(event){
  const el=event.target.closest('[data-do]');if(!el||el.disabled)return;
  if(huBusy){
    if(el.dataset.do==='huSpeed')huChangeSpeed(el);
    if(el.dataset.do==='huSkip')huPlayback?.abort();
    return;
  }
  const act=el.dataset.do,n=Number(el.dataset.n),run=huRun;
  if(act==='huPickStarter'){
    const id=el.dataset.id,row=el.closest('.huStarterRow');
    if(!row||!bagStarters(bagRoles[n]).includes(id))return;
    huPicks[n]=id;
    for(const b of row.querySelectorAll('.huPick'))b.setAttribute('aria-pressed',b===el);
    row.querySelector('.huSupplyStamp').outerHTML=huSupplyStamp(id);
    row.querySelector('p').textContent=bagEntry(id)[1];return;
  }
  if(act==='huPickDie'||act==='huPickSide'){
    if(act==='huPickDie')huWorkDie=el.dataset.id;else huWorkSide=n;
    huUpdateBench();return;
  }
  if(act==='huDeploy'&&huDialog.open&&huDialog.dataset.sheet==='starter'){huDeploy();return;}
  if(act==='huClose'){huClose();return;}
  if(act==='huWalk'){huWalk(0);return;}
  if(act==='huWalkNext'&&huWalkStep<huWalkSteps.length-1){huWalk(huWalkStep+1);return;}
  if(act==='huWalkBack'&&huWalkStep>0){huWalk(huWalkStep-1);return;}
  if(act==='huMenu'){huMenu();return;}
  if(act==='huOtherGames'){
    huSheet('Other campaigns','<div class="triMenuList"><a class="triLink" href="frontline.html">Frontline Dice</a><a class="triLink" href="breakthrough.html">Breakthrough</a><a class="triLink" href="older.html">Earlier campaign</a>'+huBtn('huMenu','Back to menu','triQuiet')+'</div>');
    return;
  }
  if(act==='huDiceGuide'&&run?.phase==='battle'){huGuideDice();return;}
  if(act==='huHQ'){huOpenHQ();return;}
  if(act==='huShop'&&run?.skirmish&&!huFinished(run)){huOpenShop();return;}
  if(act==='huTrainFace'&&huSaveChange(supplyTrainFace,el.dataset.id)){
    const scroller=huBody.querySelector('.triScroll'),top=scroller.scrollTop;
    huRefreshShop('');huBody.querySelector('.huBench').open=true;
    scroller.scrollTop=top;huBody.querySelector('[data-do=huPickSide][aria-pressed=true]').focus({preventScroll:true});huTell('Face trained · +10 attack when active.');return;
  }
  if(act==='huSupplyReview'&&run?.supplyRun){
    const offer=supplyOffers(run).find(item=>item.id===el.dataset.id&&item.enabled);
    if(!offer)return;
    const reserve=run.supplyRun.reserve;
    huSheet('Replace reserved weapon?', '<p>'+huEsc(offer.detail)+'</p>'+
      huBtn('huShop','Keep '+huEsc(supplyName(reserve.id)),'triQuiet')+
      huBtn('huSupplyBuy',huEsc(offer.name)+' · '+offer.cost+' Supply','triPrimary','data-id="'+offer.id+'"'),'trade');
    return;
  }
  if(act==='huSupplyBuy'&&run?.supplyRun&&huSaveChange(supplyBuy,el.dataset.id)){
    const scroll=huRoot.querySelector('.triAfter')?.scrollTop||0;
    if(huDialog.dataset.sheet==='trade'){huClose();huRender();huOpenShop();}
    else{
      huRender();huRefreshShop(el.dataset.id);
    }
    const debrief=huRoot.querySelector('.triAfter');if(debrief)debrief.scrollTop=scroll;
    huTell('Purchase added to your company.');return;
  }
  if(act==='huSupplySwap'&&run?.supplyRun&&huSaveChange(supplySwap)){
    const kitOpen=huDialog.open;
    const scroll=huRoot.querySelector('.triAfter')?.scrollTop||0;
    huRender();
    if(kitOpen)huKit();
    const debrief=huRoot.querySelector('.triAfter');if(debrief)debrief.scrollTop=scroll;
    const host=kitOpen?huBody:huRoot;host.querySelector('[data-do=huSupplySwap]')?.focus({preventScroll:true});
    huTell(supplyName(huRun.supplyRun.weapon.id)+' equipped on die I.');return;
  }
  if(act==='huSupplyChoose'&&run?.supplyRun&&huSaveChange((draft,id)=>{
    if(!supplyChoose(draft,id))return false;
    return draft.supplyRun.bag&&draft.phase==='reward'?handAdvance(draft,'recruit',true):true;
  },el.dataset.id)){
    huSelected=0;huRender();huFocusSupply();return;
  }
  if(act==='huSupplyAdvance'&&run?.supplyRun&&!supplyDraft(run)&&huSaveChange(draft=>handAdvance(draft,'recruit',true))){
    huSelected=0;huRender();huRoot.classList.add('huPatrolArrives');huFocusSupply();return;
  }
  if(act==='huBuyGear'&&!run?.supplyRun&&huSaveChange(handShopBuy,el.dataset.id)){
    huRefreshShop(el.dataset.id);huTell('Purchase added to your field kit.');return;
  }
  if(act==='huHQBuy'||act==='huHQEquip'){
    if(huSaveChange(act==='huHQBuy'?handHQBuy:handHQEquip,el.dataset.id)){
      huRefreshShop(el.dataset.id,true);huTell('Order equipped for your next operation.');
    }
    return;
  }
  if(act==='huScoreCard'&&run?.skirmish){
    huSheet('Yahtzee scorecard',handCardSheet(run,run.phase==='battle'?huPatternModel(run,handPreview(run)).pattern:null),'scorecard');return;
  }
  if(act==='huScorePick'&&run?.phase==='battle'){
    const pattern=huPatternModel(run,handPreview(run)).pattern;
    if(huSaveChange((draft,id)=>handCardChoose(draft,id,pattern),el.dataset.id)){
      const onBoard=!!el.closest('.hcBoard');
      huClose();
      const board=huRoot.querySelector('.hcBoard'),attack=huRoot.querySelector('[data-do=huAttack]');
      if(board&&attack){
        const preview=handPreview(huRun);
        for(const box of board.querySelectorAll('.hcMark')){
          box.setAttribute('aria-pressed',String(box.dataset.id===el.dataset.id));
        }
        attack.outerHTML=huAttackButton(huRun,preview);
      }else huRender();
      const target=onBoard?'.hcMark[aria-pressed="true"]':'[data-do=huScoreCard]';
      huRoot.querySelector(target)?.focus({preventScroll:true});
    }
    return;
  }
  if(act==='huView'&&run?.phase==='battle'){
    const views=Object.keys(handViewNames);
    huView=views[(views.indexOf(huView)+1)%views.length];
    try{window.localStorage.setItem(huViewKey,huView);}catch{}
    const menu=huDialog.open&&huDialog.dataset.sheet==='menu';
    if(menu)huClose();
    huRender();huRoot.querySelector(menu?'[data-do=huMenu]':'[data-do=huView]')?.focus({preventScroll:true});return;
  }
  if(act==='huHome'){huClose();huScreen='home';huRender();return;}
  if(act==='huExample'){huAdvanceExample(el.dataset.id==='advance');return;}
  if(act==='huHelp'){huHelp();return;}
  if(act==='huLast'){huReceiptDetail(run?.report);return;}
  if(act==='huOpeningChase'){
    const hint=handTacticalHint(run);
    if(!hint||hint.slot!==Number(el.dataset.n))return;
    if(huSaveChange(draft=>!!handOpeningChase(draft))){
      huSelected=hint.slot;huRender([hint.slot]);huTell('Rerolled die '+(hint.slot-2)+'.');
    }
    return;
  }
  if(act==='huChase'&&run?.quickFire&&huDialog.open){
    const hint=handTacticalHint(run);
    if(!hint||hint.slot!==Number(el.dataset.n))return;
    if(huSaveChange(draft=>{
      // Keep all existing locks exactly as the player set them for following throws.
      const prior=draft.dice.map(die=>die.held);
      for(const slot of hint.keep)draft.dice[slot].held=true;
      const rolled=handRoll(draft,'numbers');
      draft.dice.forEach((die,i)=>{die.held=prior[i];});
      return rolled;
    })){
      huClose();huSelected=hint.slot;huRender([hint.slot]);
      huTell('Rerolled die '+(hint.slot-2)+'.');
    }
    return;
  }
  if(act==='huPattern'){huPatterns();return;}
  if(act==='huBackup'){huBackup();return;}
  if(act==='huStart'){if(!run||huFinished(run))huNew();return;}
  if(act==='huCustom'&&handSupplyMode&&(!run||huFinished(run))){huNew(true);return;}
  if(act==='huContinue'){huClose();huScreen='run';huRender();return;}
  if(act==='huRestart'){
    huSheet('Replace current campaign?','<p>Your current position and squad will be replaced. You can copy your save from Menu first.</p>'+
      huBtn('huReplace','Start new campaign','triPrimary')+(handSupplyMode?huBtn('huReplaceCustom','Choose starting squad','triQuiet'):''),'restart','Cancel');return;
  }
  if((act==='huReplace'||act==='huReplaceCustom')&&huDialog.open&&huDialog.dataset.sheet==='restart'){
    huNew(act==='huReplaceCustom');return;
  }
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
  if(act==='huReward'&&run.phase==='reward'){
    huReward=el.dataset.id;
    for(const choice of huRoot.querySelectorAll('[data-do="huReward"]')){
      choice.setAttribute('aria-pressed',String(choice.dataset.id===huReward));
    }
    huRoot.querySelector('[data-do="huAdvance"]').disabled=false;
    return;
  }
  if(act==='huAdvance'&&!run.supplyRun&&handAdvance(run,huReward,true)){huReward='';huSelected=0;huPersist();huRender();huRoot.classList.add('huPatrolArrives');return;}
  if(run.phase!=='battle')return;
  if(act==='huRollAction'||act==='huRollNumbers'||act==='huRollBoth'){huRollGroup(act==='huRollBoth'?'both':act==='huRollAction'?'action':'numbers');return;}
  if((act==='huInspect'||act==='huInspectSide')&&Number.isInteger(n)&&run.dice[n]){
    huFaceDetails(n,el.dataset.id);
    if(act==='huInspectSide')huBody.querySelector('.huGuideSide[aria-pressed="true"]')?.focus({preventScroll:true});
    return;
  }
  if(act==='huHold'&&handHold(run,n)){
    if(!huPersist()&&huScreen==='home')return;
    const p=handPreview(run),model=huPatternModel(run,p);
    const scroll=huRoot.scrollTop;
    huRoot.querySelector('.huTable').outerHTML=huTable(run,p,model,[]);
    huRoot.querySelector('[data-do="huHold"][data-n="'+n+'"]')?.focus({preventScroll:true});
    huRoot.scrollTop=scroll;
    return;
  }
  if(act==='huDetails'&&handPreview(run).ready){huDetails();return;}
  if(act==='huAttack'){await huSubmit();}
}
huDialog.className='triDialog huDialog';
document.addEventListener('click',huClick);
huDialog.addEventListener('click',e=>{if(e.target===huDialog)huClose();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)huPlayback?.abort();});
window.addEventListener('pagehide',()=>huPlayback?.abort());
window.addEventListener('storage',event=>{
  if(event.key===huSpeedKey){
    huSpeed=huReadSpeed();
    const button=huRoot.querySelector('[data-do="huSpeed"]');
    if(button){
      button.innerHTML=huSpeedLabel();
      huRoot.querySelector('.handField')?.dispatchEvent(new Event('handplaybackspeed'));
    }
    return;
  }
  const next=handLoad();if(next.token===huToken)return;
  huPlayback?.abort();huRun=next.run;huToken=next.token;huScreen='home';huClose();huRender();huTell('Your latest operation is ready.');
});
if(location.hash==='#hands'){if(huRun){huScreen='run';huRender();}else huNew();}else huRender();
if(huInitial.broken||huInitial.recovered)huTell(huInitial.recovered?'Recovered the previous autosave.':'Save unavailable. Restore a backup from Menu.');
