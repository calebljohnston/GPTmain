import {handFaces} from './hand-dice.mjs';
import {handPoints} from './hand-points.mjs';
import {handReplyDice} from './hand-combat.mjs';
import {handFieldShot} from './hand-effects.mjs';

// The six rows and seven kit columns match the illustrated, single-body loadout atlas.
const hfRoles=['rifle','scout','engineer','medic','operator','officer'];
const hfKits=['none','rifle','carbine','marksman','automatic','bazooka','mortar'];
const hfMuzzles=[
  [null,[93,34],[90,32],[93,33],[93,34],[92,32],[62,55]],
  [null,[93,36],[87,34],[91,36],[91,36],[89,34],[59,63]],
  [null,[93,34],[91,32],[93,34],[93,34],[93,32],[62,58]],
  [null,[93,36],[91,34],[93,36],[93,36],[93,34],[60,59]],
  [null,[93,38],[86,36],[91,37],[93,36],[88,36],[60,61]],
  [null,[93,36],[89,34],[93,35],[93,34],[91,34],[63,56]]
];
const hfTerrains=['beach','pasture','crossing','depot','ridge','battery'];
const hfAlliesX={beach:24,pasture:27,crossing:21,depot:26,ridge:24,battery:22};
const hfEscape=value=>String(value??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const hfNumber=(value,ceiling=100000)=>Math.min(ceiling,Math.max(0,Number(value)||0));
const hfAdvance=ground=>Math.min(12,hfNumber(ground)*1.5);
// Both friendly sprite sheets use 96px cells and the same standing height.
// Keep every member, including the active soldier, on one perspective scale.
const hfTroopScale=depth=>1.02-1.33*depth;
function hfPlace(x,z,scale,layer){
  return '--rf-x:'+x+'%;--rf-z:'+z+';--rf-perspective:'+scale+';--rf-layer:'+layer;
}
function hfSoldiers(model){
  if(!model?.specials)return [{person:model?.person,weapon:model?.weapon,slots:[0,1]}];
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
function hfUniform(count,id,soldier,place,focusedIds){
  const {person,weapon}=soldier||{};
  const role=person?handFaces[person]?.art:'scout';
  const row=Math.max(0,hfRoles.indexOf(role));
  const kit=person&&hfKits.includes(weapon)?weapon:'none';
  const col=hfKits.indexOf(kit),muzzle=hfMuzzles[row][col];
  const style=place+
    ';--tf-kit-x:'+(col*100/6)+'%;--tf-person-y:'+row*20+'%'+
    (muzzle?';--tf-mx:'+muzzle[0]/96*100+'%;--tf-my:'+muzzle[1]/96*100+'%':'');
  const focus=soldier?.slots.some(slot=>focusedIds.includes(slot));
  return '<div class="rfActor rfFriend '+(id===0?'hfLead':'hfWing')+(focus?' tfFocused':'')+'" data-role="'+hfRoles[row]+'"'+
    (muzzle?' data-weapon="'+kit+'"':'')+' data-company-troop="'+id+'"'+(count>id?'':' hidden')+' style="'+style+'">'+
    '<i class="rfShadow"></i><i class="rfCast tfLoadout"></i><i class="tfFocusMark"></i><span class="rfFigure">'+
    '<i class="tfPerson tfLoadout" data-kit="'+kit+'"></i>'+(muzzle?'<i class="tfMuzzle"></i>':'')+'<i class="tfTarget"></i></span></div>';
}
// The front section represents company strength in thirds. The fixed seats
// keep the same soldier in place when the player inspects or holds a die.
const hfFriendlySeats=[[30,.12],[13,.10],[21,.23]];
const hfEnemySeats=[[69,.12],[88,.10],[79,.23]];
function hfSeats(strength,maximum){
  return Math.min(3,Math.ceil(3*strength/Math.max(1,maximum)));
}
function hfCompany(run,preview,terrain,focusedIds){
  const showingLast=run.rollsUsed===0&&run.report;
  const soldiers=hfSoldiers(showingLast?run.report:preview);
  const count=hfSeats(run.troops,run.maxTroops);
  return hfFriendlySeats.map(([x,z],i)=>{
    const place=hfPlace(x+(hfAlliesX[terrain]-24)*.25,z,hfTroopScale(z),i===2?2:4);
    return hfUniform(count,i,soldiers[i]||{person:['scout','rifleman','engineer'][i],slots:[]},place,showingLast?[]:focusedIds);
  }).join('');
}
function hfEnemy(count){
  return hfEnemySeats.map(([x,z],i)=>{
    const heavy=i===2;
    const place=hfPlace(x,z,hfTroopScale(z),heavy?2:4)+';--rf-row-soldier:'+(heavy?100:87.5)+
      '%;--hf-post:'+([14.286,85.714,0][i])+'%;--tf-mx:1%;--tf-my:35%';
    return '<div class="rfActor rfFoe hfEnemy" data-enemy-seat="'+i+'" aria-hidden="true"'+(count>i?'':' hidden')+' style="'+place+'">'+
      '<i class="rfShadow"></i><i class="rfCast rfSoldier"></i><span class="rfFigure"><i class="tfPerson rfSoldier"></i>'+
      '<i class="tfMuzzle"></i><i class="tfTarget"></i></span></div>';
  }).join('');
}
function hfPaintFormation(world,attribute,strength,maximum){
  const count=hfSeats(strength,maximum);
  for(const actor of world.querySelectorAll('['+attribute+']')){
    actor.hidden=Number(actor.getAttribute(attribute))>=count;
  }
}
function hfWear(armor,max){return Math.min(2,Math.max(0,Math.floor(3*(1-armor/Math.max(1,max)))));}
function hfProtection(armor,max,terrain){
  const kind=['beach','depot','battery'].includes(terrain)?'bags':'wall';
  return '<div class="hfArmor" data-armor="'+hfNumber(armor)+'" data-max="'+hfNumber(max)+'" data-wear="'+hfWear(armor,max)+'" data-kind="'+kind+'"'+(armor?'':' hidden')+'>'+
    '<i class="hfArmorArt"></i><i class="tfIntercept"></i></div>';
}
export function handField(run,preview,focusedIds=[]){
  const terrain=hfTerrains.includes(run.position?.art)?run.position.art:'beach';
  const accessible=hfEscape(run.position?.name||'Battlefield')+'. '+run.troops+' company troops. '+run.enemyHP+' enemy health. '+handPoints(run.armor)+' shared armor.';
  return '<section class="handField triField rollField" data-beat="planning" aria-label="Battlefield">'+
    '<div class="rfWorld rfTerrain-'+terrain+'" data-capacity="'+run.maxTroops+'" aria-label="'+accessible+'" role="img" style="--rf-advance:'+hfAdvance(run.ground)+'%">'+
    '<div class="rfSkyPlane"><i class="rfPanorama"></i></div><div class="rfFarPlane"><i class="rfPanorama"></i></div>'+
    '<i class="rfAtmosphere"></i><div class="rfMidDress"><i></i></div><div class="rfNearPlane"><i class="rfPanorama"></i></div>'+
    hfCompany(run,preview,terrain,focusedIds)+hfEnemy(hfSeats(run.enemyHP,run.maxEnemyHP))+
    hfProtection(run.armor,run.maxArmor,terrain)+'<i class="tfScreen"></i><div class="rfNearDress"><i></i></div>'+
    '<div class="rfFieldLight"></div><div class="tfFx"></div></div><output class="hfAnnounce" hidden></output>'+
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
  const defeated=Math.max(0,handReplyDice(report.beforeEnemyHP)-report.remainingEnemies);
  const attack=[];
  if(report.dud)attack.push('No soldier · no shot');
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
  const pool=handReplyDice(report.afterEnemyHP)===dice.length?report.afterEnemyHP+' HP → ':'';
  return '<div class="hfReceipt"><div class="hfReceiptCaption hfAttackSummary" data-hp="'+report.damage+'" data-armor="'+report.armorSpent+'" data-defeated="'+defeated+'"><b>Your attack</b><span>'+attack+'</span></div>'+
    '<div class="hfReceiptCaption"><b>Enemy reply</b><span>'+(dice.length?pool+dice.length+' '+(dice.length===1?'die':'dice')+' · '+rule:'Enemy line cleared before it could reply')+'</span></div>'+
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
}
export async function handAttackField(root,report,onBeat){
  const field=root?.matches('.handField')?root:root?.querySelector('.handField');
  if(!field||!report)return;
  const world=field.querySelector('.rfWorld'),skip=field.querySelector('[data-hf-skip]');
  const lead=world.querySelector('.hfLead'),tray=field.querySelector('.hfReturnRoll');
  hfPlaying.get(field)?.();
  let stopped=false,wake=()=>{};
  const stop=()=>{stopped=true;wake();};
  const delay=duration=>stopped||!field.isConnected?Promise.resolve():new Promise(resolve=>{
    const end=()=>{clearTimeout(timer);wake=()=>{};resolve();};
    const timer=setTimeout(end,duration);wake=end;
  });
  hfPlaying.set(field,stop);skip.addEventListener('click',stop);skip.hidden=false;field.classList.add('hfPlaying');
  if(field.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches)stopped=true;
  let troops=report.beforeTroops,armor=report.beforeArmor,ground=report.beforeGround||0;
  let enemyHP=report.beforeEnemyHP;
  const maxTroops=Number(world.dataset.capacity);
  const tick=step=>{
    field.dataset.beat=step;
    onBeat?.({step,troops,armor,ground,enemyHP});
  };
  try{
    tick('start');world.dataset.tactic=report.tactic||'';
    if(!stopped){
      const target=report.damage?world.querySelector('.hfEnemy:not([hidden])'):world.querySelector('.hfArmor');
      if(report.rolledDamage||report.directBonus){
        const tone=report.damage?(report.pierced?'pierce':'hit'):'armor';
        lead?.setAttribute('data-effect',report.weapon?'firing':'support');
        target?.setAttribute('data-effect',tone==='armor'?'block':'hit');
        handFieldShot(world,{from:lead,to:target,tone,weapon:report.weapon});
      }
      hfCall(field,handReceiptOutcome(report).attack,report.damage?'hit':'block');
      ground=report.attackGround;world.style.setProperty('--rf-advance',hfAdvance(ground)+'%');
      await delay(230);
      if(!stopped){
        enemyHP=report.afterEnemyHP;armor=report.endArmor;troops+=report.heal;
        hfPaintArmor(world,armor);
        hfPaintFormation(world,'data-enemy-seat',enemyHP,report.maxEnemyHP);
        hfPaintFormation(world,'data-company-troop',troops,maxTroops);
        tick('strike');await delay(680);hfClear(world);
      }
    }
    if(!stopped&&report.enemyDice.length){
      const dice=report.enemyDice;
      hfCall(field,'Enemy rolls '+dice.length+' '+(dice.length===1?'die':'dice')+' · hits on '+report.pressure.hitAt+'+','reply');
      tray.hidden=false;tray.innerHTML='<div class="hfReplyDice">'+dice.map(hfDie).join('')+'</div>';
      tick('enemy-roll');await delay(1050);
      if(!stopped){
        troops=report.endTroops;ground=report.endGround;
        world.style.setProperty('--rf-advance',hfAdvance(ground)+'%');
        hfPaintFormation(world,'data-company-troop',troops,maxTroops);
        hfCall(field,hfReplyMath(report),'reply');
        tick('reply');await delay(920);
      }
    }else if(!stopped&&report.win){
      hfCall(field,'Enemy line cleared','ground');world.classList.add('tfBreakthrough');await delay(420);
    }
  }finally{
    skip.removeEventListener('click',stop);
    if(hfPlaying.get(field)===stop){
      hfPlaying.delete(field);hfClear(world);
      enemyHP=report.afterEnemyHP;hfPaintFormation(world,'data-enemy-seat',enemyHP,report.maxEnemyHP);
      armor=report.endArmor;hfPaintArmor(world,armor);troops=report.endTroops;
      hfPaintFormation(world,'data-company-troop',troops,maxTroops);ground=report.endGround??ground;
      world.style.setProperty('--rf-advance',hfAdvance(ground)+'%');delete world.dataset.tactic;
      tray.hidden=true;skip.hidden=true;field.classList.remove('hfPlaying');hfCall(field,'','');tick('settled');
    }
  }
}
