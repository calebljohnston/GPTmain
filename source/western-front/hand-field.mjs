import {handFaces} from './hand-dice.mjs';
import {handPoints} from './hand-points.mjs';
import {handReplySize} from './hand-combat.mjs';
import {handFieldShot,handRetireFigure} from './hand-effects.mjs';
import {handVolleySequence} from './hand-sequence.mjs';

// The six rows and seven kit columns match the illustrated, single-body loadout atlas.
const hfRoles=['rifle','scout','engineer','medic','operator','officer'];
const hfKits=['none','rifle','carbine','marksman','automatic','bazooka','mortar'];
// Barrel endpoints in the 96px illustrated cels, by role and equipped kit.
const hfMuzzles=[
  [null,[93,34],[90,32],[93,33],[93,34],[92,32],[62,55]],
  [null,[93,36],[87,34],[91,36],[91,36],[89,34],[59,63]],
  [null,[93,34],[91,32],[93,34],[93,34],[93,32],[62,58]],
  [null,[93,36],[91,34],[93,36],[93,36],[93,34],[60,59]],
  [null,[93,38],[86,36],[91,37],[93,36],[88,36],[60,61]],
  [null,[93,36],[89,34],[93,35],[93,34],[91,34],[63,56]]
];
const hfPistolMuzzles=[[91,25],[88,28],[90,27],[89,28],[88,30],[89,28]];
const hfTerrains=['beach','pasture','crossing','depot','ridge','battery'];
export const handViewNames=Object.freeze({side:'Front line',map:'Terrain board',scope:'Field glasses'});
function hfView(view){return Object.hasOwn(handViewNames,view)?view:'side';}
export function handViewControl(view='side'){
  const current=hfView(view),keys=Object.keys(handViewNames);
  const next=keys[(keys.indexOf(current)+1)%keys.length];
  const label='Change battlefield view. Current '+handViewNames[current]+'. Next '+handViewNames[next]+'.';
  return '<button type="button" class="hfViewSwitch" data-do="huView" data-view="'+current+'" aria-label="'+label+'" title="'+label+'">'+
    '<i aria-hidden="true"></i><span>'+handViewNames[current]+'</span><span aria-hidden="true">›</span></button>';
}
const hfDefenses={beach:'sandbags',pasture:'berm',crossing:'sandbags',depot:'fort',ridge:'berm',battery:'fort'};
const hfEscape=value=>String(value??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const hfNumber=(value,ceiling=100000)=>Math.min(ceiling,Math.max(0,Number(value)||0));
const hfAdvance=ground=>Math.min(6,hfNumber(ground))*2.5;
const hfCompanyBand=maxTroops=>Math.max(maxTroops<24?2:4,Math.ceil(maxTroops/8));
const hfCount=(strength,band)=>Math.ceil(Math.max(0,strength)/band);
const hfEnemyBand=200;
const hfSquadCount=(strength,band,rolled)=>strength>0?Math.max(hfCount(strength,band),rolled):0;
// Offsets in sprite widths keep the silhouette of the front specialists clear.
// Board ranks are measured from the left and bottom edges of the see-through grid.
const hfBoardRanks=[[33,47],[25,63],[24,33],[17,48],[17,77],[16,18],[9,63],[8,33]];
const hfBoardMuzzles=[89,90,80,96,91,92,72];
const hfSquadOffsets=[0,.61,1.18,1.57,1.99,2.36,2.8,3.2];
function hfSoldiers(model){
  if(!model?.specials)return model?.person?[{person:model.person,weapon:model.weapon,slots:[0,1,2]}]:[];
  const tactics=model.specials.filter(s=>s.active&&s.kind==='tactic').map(s=>s.slot);
  const soldiers=model.specials.filter(s=>s.active&&s.kind==='person').map(soldier=>{
    const equipment=model.specials.find(s=>s.slot===soldier.partner&&s.active&&s.kind==='weapon');
    const slots=[soldier.slot,...tactics];
    if(equipment)slots.push(equipment.slot);
    return {person:soldier.face,weapon:equipment?.face,slots};
  });
  // Put the visibly equipped member in front so the muzzle used for the
  // volley belongs to a matching loadout, even when the weapon rolled first.
  return soldiers.sort((a,b)=>Number(!!b.weapon)-Number(!!a.weapon));
}
// Membership runs from the front to the rear. A casualty band removes the
// last member in line without moving any of the survivors.
const hfReserveRoles=['rifle','operator','engineer','rifle','medic','rifle','scout','operator'];
function hfUniform(id,count,soldier,focusedIds,issue){
  const {person,weapon,slots=[]}=soldier||{};
  const role=person?handFaces[person]?.art:hfReserveRoles[id];
  const row=Math.max(0,hfRoles.indexOf(role));
  const paintedKit=weapon==='burstRifle'?'automatic':weapon;
  const equipped=person&&weapon&&(hfKits.includes(paintedKit)||paintedKit==='pistol');
  const kit=equipped?paintedKit:issue;
  const col=Math.max(0,hfKits.indexOf(kit));
  const muzzle=kit==='pistol'?hfPistolMuzzles[row]:hfMuzzles[row][col];
  const board=hfBoardRanks[id%hfBoardRanks.length];
  const style='--hf-map-x:'+board[0]+'%;--hf-map-y:'+board[1]+'%;--hf-map-row:'+row*100/9+'%;--hf-map-mx:'+(kit==='pistol'?76:hfBoardMuzzles[col])/96*100+'%;--hf-offset:'+hfSquadOffsets[id]+';--tf-kit-x:'+(col*100/6)+'%;--tf-person-y:'+row*20+'%'+
    (muzzle?';--tf-mx:'+muzzle[0]/96*100+'%;--tf-my:'+muzzle[1]/96*100+'%':'');
  const focus=slots.some(slot=>focusedIds.includes(slot));
  return '<div class="rfActor rfFriend '+(id===0?'hfLead':'hfWing')+(person?' hfSpecialist':'')+(focus?' tfFocused':'')+'" data-role="'+hfRoles[row]+'"'+
    ' data-weapon="'+(equipped?weapon:issue==='pistol'?'pistol':'standard')+'"'+' data-hf-slots="'+slots.join(' ')+'" data-company-troop="'+id+'"'+(count>id?'':' hidden')+' style="'+style+'">'+
    '<i class="rfShadow"></i><i class="tfFocusMark"></i><span class="rfFigure">'+
    '<i class="tfPerson tfLoadout" data-kit="'+kit+'"></i>'+(muzzle?'<i class="tfMuzzle"></i>':'')+'<i class="tfTarget"></i></span></div>';
}
function hfCompany(run,soldiers,focusedIds,band){
  const count=hfSquadCount(run.troops,band,soldiers.length);
  const max=Math.max(soldiers.length,hfCount(run.maxTroops,band));
  return Array.from({length:max},(_,i)=>hfUniform(i,count,soldiers[i],focusedIds,run.supplyRun?'pistol':'rifle')).join('');
}
function hfEnemy(health,maxHealth,skirmish,band){
  const count=hfCount(health,band),max=Math.min(8,hfCount(maxHealth,band));
  return Array.from({length:max},(_,seat)=>{
    // In patrols the exposed front member is removed first. Survivors keep
    // their physical posts and the next visible member becomes the target.
    const i=skirmish?max-seat-1:seat;
    const x=71+seat*Math.min(8,24/Math.max(1,max-1)),heavy=i%3===2;
    const file=Math.floor(seat/3),rank=seat%3;
    const boardX=Math.min(96,72+file*10+(rank?4:0));
    const style='--hf-map-x:'+boardX+'%;--hf-map-y:'+([47,71,23][rank])+'%;--rf-x:'+x+'%;--rf-row-soldier:'+(heavy?100:87.5)+'%;--hf-post:'+([14.286,0,85.714,42.857][i%4])+'%;--tf-mx:1%;--tf-my:35%';
    return '<div class="rfActor rfFoe hfEnemy" data-enemy-seat="'+i+'" aria-hidden="true"'+(count>i?'':' hidden')+(count>i&&i===(skirmish?Math.min(max,count)-1:0)?' data-exposed':'')+' style="'+style+'">'+
      '<i class="rfShadow"></i><span class="rfFigure"><i class="tfPerson rfSoldier"></i><i class="tfMuzzle"></i><i class="tfTarget"></i></span></div>';
  }).join('');
}
function hfPaintFormation(world,attribute,strength,maximum,animate){
  const company=attribute==='data-company-troop';
  const band=Number(world.dataset.enemyBand)||hfEnemyBand;
  const count=company?hfSquadCount(strength,hfCompanyBand(maximum),Number(world.dataset.specialists)||0):hfCount(strength,band);
  let exposed=false;
  for(const actor of world.querySelectorAll('['+attribute+']')){
    const hidden=Number(actor.getAttribute(attribute))>=count;
    if(animate&&hidden&&!actor.hidden)handRetireFigure(world,actor);
    actor.hidden=hidden;
    if(!company){
      if(!hidden&&!exposed){actor.setAttribute('data-exposed','');exposed=true;}
      else actor.removeAttribute('data-exposed');
    }
  }
}
function hfWear(armor,max){return Math.min(2,Math.max(0,Math.floor(3*(1-armor/Math.max(1,max)))));}
function hfProtection(armor,max,terrain){
  return '<div class="hfArmor" data-armor="'+hfNumber(armor)+'" data-max="'+hfNumber(max)+'" data-wear="'+hfWear(armor,max)+'" data-kind="'+hfDefenses[terrain]+'"'+(armor?'':' hidden')+'>'+
    '<i class="hfArmorArt"></i><i class="tfIntercept"></i></div>';
}
export function handField(run,preview,focusedIds=[],view='side'){
  const terrain=hfTerrains.includes(run.position?.art)?run.position.art:'beach',band=hfCompanyBand(run.maxTroops);
  const enemyBand=run.skirmish?handReplySize(true,run):hfEnemyBand;
  const previous=run.rollsUsed===0&&run.report;
  const soldiers=hfSoldiers(previous||preview);
  const sceneScale=Math.min(9.6,60/hfCount(run.maxTroops,band));
  const name=hfEscape(run.position?.name||'Battlefield');
  const accessible=name+'. '+run.troops+' company troops. '+run.enemyHP+' enemy health. '+handPoints(run.armor)+' shared armor.';
  return '<section class="handField triField rollField" data-beat="planning" data-view="'+hfView(view)+'" aria-label="Battlefield">'+
    '<div class="rfWorld rfTerrain-'+terrain+'" data-enemy-band="'+enemyBand+'" data-battle-name="'+name+'" data-capacity="'+run.maxTroops+'" data-specialists="'+soldiers.length+'" aria-label="'+accessible+'" role="img" style="--rf-advance:'+hfAdvance(run.ground)+'%;--hf-cell-width:'+sceneScale+'cqw">'+
    '<div class="hfSideTrack"><div class="hfScenery"></div>'+
    hfCompany(run,soldiers,previous?[]:focusedIds,band)+hfEnemy(run.enemyHP,run.maxEnemyHP,run.skirmish,enemyBand)+hfProtection(run.armor,run.maxArmor,terrain)+'<i class="hfSmoke" aria-hidden="true"></i><i class="hxGuidon" aria-hidden="true"></i></div>'+
    '<div class="tfFx"></div></div><output class="hfAnnounce" hidden></output>'+
    '<div class="hfReturnRoll" hidden></div><button type="button" class="tfSkip" data-hf-skip hidden aria-label="Skip attack animation">Skip</button></section>';
}
const hfPips=[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
function hfDie(die){
  const value=hfNumber(die.value,6),id=hfNumber(die.id);
  const label='Die '+(id+1)+' rolled '+value+', '+(die.hit?'hit':'miss');
  const pips=(hfPips[value]||[]).map(p=>'<i style="grid-area:'+(Math.floor(p/3)+1)+' / '+(p%3+1)+'"></i>').join('');
  return '<span class="hfReplyDie" data-enemy-id="'+id+'" data-roll="'+value+'" data-hit="'+Boolean(die.hit)+'" title="'+label+
    '" role="img" aria-label="'+label+'"><span aria-hidden="true">'+pips+'</span></span>';
}
function hfLossText(losses){
  return losses?'Lost '+losses+' '+(losses===1?'troop':'troops'):'No troops lost';
}
export function handReceiptOutcome(report){
  const defeated=Math.max(0,Math.ceil(report.beforeEnemyHP/(report.replySize||handReplySize(report.pattern?.classic)))-report.remainingEnemies);
  const attack=[];
  if(report.dud&&report.cardStrike?.damagePoints)attack.push('Support volley · '+(report.damage?'−':'')+handPoints(report.damage)+' enemy HP');
  else if(report.dud)attack.push('No soldier · no shot');
  else if(report.specials&&!report.damage&&report.armorSpent)attack.push('Armor stopped the shot');
  else attack.push((report.damage?'−':'')+handPoints(report.damage)+' enemy HP');
  if(report.dud&&report.groundGain)attack.push('+'+report.groundGain+' ground');
  if(report.heal)attack.push('+'+report.heal+' '+(report.heal===1?'troop':'troops')+' recovered');
  if(report.armorSpent)attack.push('−'+handPoints(report.armorSpent)+' armor'+(report.endArmor===0?' (broken)':''));

  return {attack:attack.join(' · '),defeated};
}
function hfReplyMath(report){
  const hits=report.enemyHits,blocked=report.blockedHits,losses=report.losses;
  const unblocked=hits-blocked;
  const result=unblocked>losses?unblocked+' through · '+hfLossText(losses)+' (all remaining)':losses+' '+(losses===1?'troop lost':'troops lost');
  return hits+' '+(hits===1?'hit':'hits')+' − '+blocked+' blocked = '+result;
}
export function handFieldReceipt(report){
  if(!Array.isArray(report?.enemyDice))return '';
  const dice=report.enemyDice;
  const {attack,defeated}=handReceiptOutcome(report);
  const threshold=report.pressure.hitAt;
  const rule=threshold===6?'Only 6 hits':threshold+'–6 hit';
  const pool=Math.ceil(report.afterEnemyHP/(report.replySize||handReplySize(report.pattern?.classic)))===dice.length?report.afterEnemyHP+' HP → ':'';
  const noReply=report.bridgeInterrupted?'Bridge guns silenced · No reply this turn · '+report.afterEnemyHP+' enemy health remains':'Enemy line cleared before it could reply';
  return '<div class="hfReceipt"><div class="hfReceiptCaption hfAttackSummary" data-hp="'+report.damage+'" data-armor="'+report.armorSpent+'" data-defeated="'+defeated+'"><b>Your attack</b><span>'+attack+'</span></div>'+
    '<div class="hfReceiptCaption"><b>Enemy reply</b><span>'+(dice.length?pool+dice.length+' '+(dice.length===1?'die':'dice')+' · '+rule:noReply)+'</span></div>'+
    (dice.length?'<div class="hfReplyDice" aria-label="Enemy dice. '+rule+'">'+dice.map(hfDie).join('')+'</div>'+
      '<div class="hfReplyMath">'+hfReplyMath(report)+'</div>':'')+'</div>';
}
const hfPlaying=new WeakMap();
function hfPaintArmor(world,armor){
  const obstacle=world.querySelector('.hfArmor');if(!obstacle)return;
  obstacle.hidden=!armor;obstacle.dataset.armor=String(armor);
  obstacle.dataset.wear=String(hfWear(armor,Number(obstacle.dataset.max)));
}
function hfCall(field,caption,tone){
  const node=field.querySelector('.hfAnnounce');
  node.hidden=!caption;node.textContent=caption;node.dataset.tone=tone;
}
function hfClear(world){
  for(const actor of world.querySelectorAll('[data-effect]'))actor.removeAttribute('data-effect');
  world.querySelector('.tfFx').replaceChildren();
  delete world.dataset.tactic;delete world.dataset.volley;
}
// Wait in units of normal playback time. A live speed change consumes only
// the unspent part of the current beat, so changing speed never repeats it.
function hfBeatClock(field,getSpeed){
  let finish=()=>{};
  function wait(ms){
    return new Promise(resolve=>{
      let remaining=ms,timer,since,speed;
      const arm=()=>{
        speed=Math.min(3,Math.max(1,Number(getSpeed())||1));
        since=performance.now();
        timer=setTimeout(done,remaining/speed);
      };
      const reschedule=()=>{
        clearTimeout(timer);
        remaining=Math.max(0,remaining-(performance.now()-since)*speed);
        arm();
      };
      function done(){
        clearTimeout(timer);
        field.removeEventListener('handplaybackspeed',reschedule);
        finish=()=>{};
        resolve();
      }
      finish=done;
      field.addEventListener('handplaybackspeed',reschedule);
      arm();
    });
  }
  return {wait,interrupt:()=>finish()};
}

function hfSource(world,slots){
  for(const slot of slots){
    if(slot>2)continue;
    const soldier=world.querySelector('[data-hf-slots~="'+slot+'"]:not([hidden])');
    if(soldier)return soldier;
  }
  return null;
}

function hfStageBeat(world,beat,report,projection,speed,path,equationHost){
  const {kind,slots}=beat;
  const lead=world.querySelector('.hfLead:not([hidden])');
  const enemy=world.querySelector('.hfEnemy:not([hidden])');
  const actor=hfSource(world,slots)||lead;
  if(kind==='multiply'||kind==='card-volley'){
    const equation=world.ownerDocument.createElement('div');
    equation.className='hxEquation';
    if(kind==='card-volley'){
      equation.innerHTML='<small>13 boxes filed · Support volley</small><div><b>'+report.cardStrike.score+' pts</b><b>÷ 2</b><strong>→ '+report.cardStrike.damagePoints+'</strong></div>';
    }else{
      const exact=beat.basePoints*report.multiplier===beat.attackPoints;
      equation.innerHTML='<small>'+hfEscape(report.pattern.name)+'</small><div><b>'+beat.basePoints+'</b><b>× '+report.multiplier+'</b><strong>'+(exact?'= ':'→ ')+beat.attackPoints+'</strong></div>';
    }
    (equationHost||world.querySelector('.tfFx')).append(equation);
  }else if(beat.target==='ground'&&beat.ground>projection.ground){
    actor?.setAttribute('data-effect','advance');
  }else if(beat.cover>projection.cover){
    actor?.setAttribute('data-effect','cover');
    if(report.specials?.some(s=>s.face==='smoke'&&s.active&&slots.includes(s.slot))||(!report.specials&&report.tactic==='smoke'&&slots.includes(2)))world.dataset.tactic='smoke';
  }else if(beat.troops>projection.troops){
    actor?.setAttribute('data-effect','heal');
  }else if(kind==='special'||kind==='link'){
    hfSource(world,slots)?.setAttribute('data-effect',kind==='special'?'ready':'selected');
  }else if(kind==='shot'){
    const againstArmor=beat.absorbed>0;
    const target=againstArmor?world.querySelector('.hfArmor'):enemy;
    const squad=[...world.querySelectorAll('.hfSpecialist:not([hidden])')];
    const shooter=beat.cardStrike?null:squad[beat.shotIndex%squad.length]||world.querySelector('.rfFriend[data-weapon]:not([hidden])')||lead;
    shooter?.setAttribute('data-effect','firing');
    const tone=againstArmor?'armor':beat.pierce?'pierce':beat.hpLoss?'hit':'miss';
    const flight=handFieldShot(world,{from:shooter,to:target,weapon:beat.cardStrike?'support':shooter?.dataset.weapon||'standard',tone,
      impactPoint:(!target||target.hidden)?path.lastImpact:null,rememberImpact:point=>{path.lastImpact=point;},
      packet:beat.points,shattered:againstArmor&&beat.armor===0,cleared:beat.hpLoss>0&&beat.enemyHP===0,
      label:beat.hpLoss||againstArmor?'−'+(beat.absorbed+beat.hpLoss):'Excess',speed});
    return {flight,target,effect:againstArmor?'block':'hit'};
  }else if(kind==='enemy-roll'){
    enemy?.setAttribute('data-effect','ready');
  }else if(kind==='interrupt'){
    enemy?.setAttribute('data-effect','cover');
  }else if(kind==='block'||(kind==='reply'&&(report.losses||(!report.enemyHits&&report.enemyDice.length)))){
    const blocked=kind==='block',miss=!blocked&&!report.losses;
    const band=hfCompanyBand(Number(world.dataset.capacity));
    const rollCount=Number(world.dataset.specialists)||0;
    const visible=hfSquadCount(projection.troops,band,rollCount);
    const lost=hfSquadCount(beat.troops??projection.troops,band,rollCount)<visible;
    const receiving=(lost&&world.querySelector('[data-company-troop="'+(visible-1)+'"]:not([hidden])'))||world.querySelector('.rfFriend:not([hidden])');
    enemy?.setAttribute('data-effect','firing');
    const flight=handFieldShot(world,{from:enemy,to:receiving,weapon:'reply',tone:blocked?'cover':miss?'miss':'reply',
      label:blocked?report.blockedHits+' blocked':miss?'Miss':'−'+report.losses+(report.losses===1?' troop':' troops'),speed});
    return {flight,target:receiving,effect:blocked?'cover':miss?'brace':'loss'};
  }else if(kind==='capture'){
    world.classList.add('tfBreakthrough');
  }
}
function hfPaintState(world,state,report,maxTroops,animate=false){
  world.setAttribute('aria-label',(world.dataset.battleName||'Battlefield')+'. '+state.troops+' company troops. '+state.enemyHP+' enemy health. '+handPoints(state.armor)+' shared armor.');
  hfPaintArmor(world,state.armor);
  hfPaintFormation(world,'data-enemy-seat',state.enemyHP,report.maxEnemyHP,animate);
  hfPaintFormation(world,'data-company-troop',state.troops,maxTroops,animate);
  world.style.setProperty('--rf-advance',hfAdvance(state.ground)+'%');
}

export async function handAttackField(root,report,onBeat,{getSpeed=()=>1,signal,onImpact,equationHost,replyTray}={}){
  const field=root?.matches('.handField')?root:root?.querySelector('.handField');
  if(!field||!report)return;
  const world=field.querySelector('.rfWorld'),skip=field.querySelector('[data-hf-skip]');
  const tray=replyTray||field.querySelector('.hfReturnRoll'),doc=field.ownerDocument;
  const beats=handVolleySequence(report),total=beats.length,maxTroops=Number(world.dataset.capacity);
  const state={cover:0,troops:report.beforeTroops,armor:report.beforeArmor,ground:report.beforeGround,enemyHP:report.beforeEnemyHP};
  const clock=hfBeatClock(field,getSpeed),path={lastImpact:null};
  let launchSpeed=getSpeed();
  const setSceneSpeed=()=>{
    const speed=getSpeed();
    world.style.setProperty('--hf-speed',String(speed));
    const animations=world.querySelector('.tfFx').getAnimations?.({subtree:true})||[];
    for(const animation of animations){
      if(animation.effect?.target?.matches('.hxCel > i,.hxCasing,.hxProjectile,.hxDamage')){
        animation.playbackRate=speed/launchSpeed;
      }
    }
  };
  let stopped=false,index=-1;
  const stop=()=>{stopped=true;clock.interrupt();};
  const onVisibility=()=>{if(doc.hidden)stop();};
  const tick=(step,beat=null)=>{field.dataset.beat=step;onBeat?.({step,...state,beat,index,total});};

  hfPlaying.get(field)?.();
  hfPlaying.set(field,stop);
  field.addEventListener('handplaybackspeed',setSceneSpeed);setSceneSpeed();
  skip.addEventListener('click',stop);skip.hidden=Boolean(signal);
  signal?.addEventListener('abort',stop,{once:true});
  doc.addEventListener?.('visibilitychange',onVisibility);
  field.classList.add('hfPlaying');world.classList.remove('tfBreakthrough');
  try{
    hfClear(world);hfPaintState(world,state,report,maxTroops);
    tray.hidden=true;hfCall(field,'','');
    tick('start');
    if(signal?.aborted||doc.hidden)stop();
    for(index=0;index<total;index++){
      if(stopped||!field.isConnected)break;
      const beat=beats[index];
      hfClear(world);
      launchSpeed=getSpeed();
      equationHost?.replaceChildren();
      const impact=hfStageBeat(world,beat,report,state,launchSpeed,path,equationHost);
      const flight=impact?.flight||0;
      const apply=()=>{
        impact?.target?.setAttribute('data-effect',impact.effect);
        for(const key of Object.keys(state))if(beat[key]!=null)state[key]=beat[key];
        hfPaintState(world,state,report,maxTroops,!!impact);
      };
      if(!flight)apply();
      // The main game provides a stable caption and controls below the scene.
      // Keep standalone battlefield previews readable using their own caption.
      if(!signal)hfCall(field,beat.detail?beat.title+' · '+beat.detail:beat.title,beat.target);
      const showsDice=beat.kind==='enemy-roll'||beat.kind==='block'||beat.kind==='reply';
      if(showsDice&&tray.hidden)tray.innerHTML='<div class="hfReplyDice">'+report.enemyDice.map(hfDie).join('')+'</div>';
      tray.hidden=!showsDice;
      tick(beat.kind,beat);
      if(flight&&!stopped){
        // Keep the previous strength and defense visible until the round arrives.
        // The clock and both CSS animations share the same speed change.
        await clock.wait(flight);
        if(stopped||!field.isConnected)break;
        apply();
        onImpact?.({...state,step:beat.kind,beat:null,index,total});
      }
      const holdAfterImpact=report.quickCover!==undefined&&beat.kind==='shot'?110:0;
      if(!stopped)await clock.wait(Math.max(holdAfterImpact,beat.ms-flight));
    }
  }finally{
    clock.interrupt();
    field.removeEventListener('handplaybackspeed',setSceneSpeed);
    skip.removeEventListener('click',stop);
    signal?.removeEventListener('abort',stop);
    doc.removeEventListener?.('visibilitychange',onVisibility);
    if(hfPlaying.get(field)===stop){
      hfPlaying.delete(field);hfClear(world);equationHost?.replaceChildren();
      Object.assign(state,{cover:report.cover,enemyHP:report.afterEnemyHP,armor:report.endArmor,troops:report.endTroops,ground:report.endGround});
      hfPaintState(world,state,report,maxTroops);
      tray.hidden=true;skip.hidden=true;field.classList.remove('hfPlaying');hfCall(field,'','');
      index=total;tick('settled');
    }
  }
}
