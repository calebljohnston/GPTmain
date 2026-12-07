// A better pattern only merits a battle hint if it changes the actual enemy line.
// Suggested faces are possibilities on one loose die, never predictions of RNG.
import {handFaces,handNumberSlots,handIsMixed,handCanRoll,handNearPattern,handPattern,handRoll} from './hand-dice.mjs';
import {handPoints,handToPoints,handToUnits} from './hand-points.mjs';
import {handPreview} from './hand-combat.mjs';
import {bagRolledMark} from './hand-bag.mjs';

function handHintEffect(option){
  const parts=[];
  if(option.capture)parts.push('capture');
  if(option.hpGain)parts.push('+'+handPoints(option.hpGain)+' damage to troops');
  if(option.armorGain)parts.push('break '+handPoints(option.armorGain)+' more armor');
  if(option.replyDiceRemoved)parts.push(option.replyDiceRemoved+' fewer reply '+(option.replyDiceRemoved===1?'die':'dice'));
  return parts.join(' · ');
}
function handHintIsBetter(plan,best){
  if(!best)return true;
  // Prefer a possible capture, then the chances of eliminating an enemy's
  // return fire. Use damage and armor actually removed to break ties.
  if(plan.capture!==best.capture)return plan.capture;
  const effect=option=>[option.replyDiceRemoved*option.faces.length,
    (handToPoints(option.hpGain)+handToPoints(option.armorGain))*option.faces.length,option.hpGain,option.faces.length,option.multiplier];
  const a=effect(plan),b=effect(best);
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]>b[i];
  return false;
}
export function handTacticalHint(run,preview){
  if(!handCanRoll(run,'numbers'))return null;
  if(!run.dice[0].face){
    const hint=handNearPattern(run);
    return hint?{...hint,effect:'',compact:'Die '+(hint.slot-2)+' → '+hint.faces.join('/')+' · '+hint.name+' ×'+hint.multiplier}:null;
  }
  if(!run.dice[3].face)return null;
  const before=preview||handPreview(run);
  const mixed=handIsMixed(run);
  if(!before.ready||before.win||before.dud||(!mixed&&before.pattern.key==='five'))return null;
  const dice=run.dice.slice(),draft={...run,dice,rollsUsed:run.rollsUsed+1};
  let best=null;
  for(let slot=3;slot<dice.length;slot++){
    const source=run.dice[slot];
    if(source.held)continue;
    const options=new Map();
    for(let value=1;value<=6;value++){
      const face='pip'+value;
      if(source.face===face)continue;
      dice[slot]={...source,face};
      const pattern=handPattern(draft);
      const stronger=pattern.multiplier>before.pattern.multiplier;
      if(!stronger&&!mixed)continue;
      const next=handPreview(draft);
      const newLinks=mixed?(next.specials||[]).filter(s=>s.link?.active&&!before.specials?.[s.slot]?.link?.active):[];
      const betterFind=(next.boonPoints||0)>(before.boonPoints||0);
      const betterFace=bagRolledMark(draft,slot)&&!bagRolledMark(run,slot);
      if(!stronger&&!newLinks.length&&!betterFind&&!betterFace)continue;
      if(mixed&&(next.cover-(next.quickCover||0)<before.cover-(before.quickCover||0)||next.endGround<before.endGround||next.heal<before.heal))continue;
      const hpGain=handToUnits(handToPoints(next.damage)-handToPoints(before.damage));
      const armorGain=handToUnits(handToPoints(next.armorSpent)-handToPoints(before.armorSpent));
      const replyDiceRemoved=before.pressure.dice-next.pressure.dice;
      if(hpGain<0||armorGain<0||replyDiceRemoved<0||(!hpGain&&!armorGain&&!replyDiceRemoved))continue;
      const key=[pattern.key,hpGain,armorGain,replyDiceRemoved,next.pressure.maxLoss,...newLinks.map(s=>s.slot)].join('/');
      const plan=options.get(key)||{key:pattern.key,name:pattern.name,multiplier:pattern.multiplier,
        slot,faces:[],hpGain,armorGain,replyDiceRemoved,capture:next.win,maxLoss:next.pressure.maxLoss,linked:newLinks.map(s=>handFaces[s.face].name)};
      plan.faces.push(value);
      options.set(key,plan);
    }
    dice[slot]=source;
    for(const plan of options.values())if(handHintIsBetter(plan,best))best=plan;
  }
  if(!best)return null;
  const keep=handNumberSlots.slice(0,dice.length-3).filter(i=>i!==best.slot);
  const effect=handHintEffect(best),die=best.slot-2;
  const short=[];
  if(best.capture)short.push('Capture');
  else{
    if(best.hpGain)short.push('−'+handPoints(best.hpGain)+' HP');
    if(best.armorGain)short.push('−'+handPoints(best.armorGain)+' armor');
    if(best.replyDiceRemoved)short.push('−'+best.replyDiceRemoved+' reply '+(best.replyDiceRemoved===1?'die':'dice'));
  }
  const compact='Die '+die+' → '+best.faces.join('/')+' · '+short.join(' · ');
  const gains=[];
  if(best.hpGain)gains.push('deal '+handPoints(best.hpGain)+' more damage to troops');
  if(best.armorGain)gains.push('break '+handPoints(best.armorGain)+' more armor');
  if(best.capture)gains.push('capture the position before the reply');
  else if(best.replyDiceRemoved)gains.push('remove '+best.replyDiceRemoved+' reply '+(best.replyDiceRemoved===1?'die':'dice'));
  const text='Hold the other '+(keep.length===5?'five':'four')+' numbers. On die '+die+', '+best.faces.join(' or ')+' makes '+
    best.name+' ×'+best.multiplier+(best.linked.length?' and activates '+best.linked.join(' and '):'')+'. That would '+gains.join(' and ')+'.';
  const categoryFaces=[];
  if(run.quickFire){
    const source=dice[best.slot];
    for(let face=1;face<=6;face++){
      dice[best.slot]={...source,face:'pip'+face};
      if(handPattern(draft).key===best.key)categoryFaces.push(face);
    }
    dice[best.slot]=source;
  }
  return {...best,keep,effect,compact,text,categoryFaces};
}

export function handOpeningChase(run){
  if(!run?.quickFire||!run.issuedOpening||run.step!==0||run.turn!==1||run.rollsUsed!==1||run.dice.some(die=>die.held))return null;
  const hint=handTacticalHint(run);
  if(!hint)return null;
  const prior=run.dice.map(die=>die.held);
  for(const slot of hint.keep)run.dice[slot].held=true;
  const rolled=handRoll(run,'numbers');
  run.dice.forEach((die,i)=>{die.held=prior[i];});
  return rolled?hint:null;
}

// The River interrupt is a deliberately reversible success: another throw can
// improve the shot, but it can also put the enemy reply back into the hand.
// Name that stake where the player chooses between attacking and rerolling.
export function handEncounterGuidance(run,preview){
  return run?.bridgeGuns&&run.step===2&&run.turn===2&&preview?.bridgeInterrupted?
    'Attack is safe; reroll risks fire.':'';
}
