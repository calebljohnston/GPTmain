import {freshHQ} from './rules.mjs';
import {dieFaces} from './roll-catalog.mjs';
import {startFieldCompany,rollPreview,previewTurn} from './roll-rules.mjs';

// Fixed sides make the teaching turn replayable. The forecast and enemy reply use campaign rules.
export const lessonSeed=1018237009;

export function lessonGuide(r,p){
  const b=r.b;
  if(b.rollsLeft){
    const number=b.slots.indexOf('pip4'),troop=b.slots.indexOf('scout');
    const extra=b.held.findIndex((held,i)=>held&&i!==number&&i!==troop);
    if(extra>=0)return {step:1,key:'release',action:'keep',die:extra,cue:'Release die '+(extra+1),detail:'Tap a held die again to let it reroll.'};
    if(number>=0&&!b.held[number])return {step:1,key:'hold-number',action:'keep',die:number,cue:'Hold the 4',detail:'Keep a number to give a second 4 a chance to match.'};
    if(troop>=0&&!b.held[troop])return {step:1,key:'hold-troop',action:'keep',die:troop,cue:'Hold Scouts',detail:'Scouts gain 2 ground and can carry one weapon.'};
    return {step:2,key:'reroll',action:'reroll',cue:'Reroll the loose dice',detail:'Your 4 and Scouts stay. Only the other dice change.'};
  }
  if(p.win)return {step:4,key:'capture',action:'play',cue:'Capture the exit',detail:'You meet the target. The enemy loses its reply.'};
  if(b.slots.includes('scout')&&b.slots.filter(id=>id==='pip4').length===2&&p.choices?.some(o=>o.key==='carbine'))return {step:3,key:'choose-effect',action:'impact',cue:'Choose a number effect',detail:'Two 4s let you double one symbol. Look for 8 ground.'};
  if(p.choices?.length>1)return {step:3,key:'explore-effect',action:'impact',cue:'Compare number effects',detail:'Preview each choice. Play when you like the result.'};
  return {step:4,key:'resolve',action:'play',cue:'Play and see the reply',detail:'This roll missed the pair. The forecast shows the cost.'};
}

export function lessonRecap(p){
  const troops=p.losses===1?'1 troop':p.losses+' troops';
  if(p.win&&p.impact?.key==='carbine'){
    const scout=p.faces.find(f=>f.id==='scout'),carbine=p.faces.find(f=>f.id==='carbine');
    if(scout&&carbine&&p.ground===scout.ground+2*carbine.ground)return {
      title:'You captured the exit',
      equation:'Scouts '+scout.ground+' + carbine '+carbine.ground+' ×2 = '+p.ground+' ground',
      detail:'Scouts carried the carbine. Your pair doubled the carbine’s ground, so the enemy had no chance to answer.'
    };
  }
  if(p.win)return {title:'You captured the exit',equation:p.hits+' damage · '+p.ground+' ground',detail:'Taking the position ends the fight immediately. Your company avoids the enemy reply.'};
  return {title:'The enemy got a turn',equation:p.endGround+' / '+p.target+' ground · '+p.endDef+' defense left',detail:(p.losses?'The reply cost you '+troops+'.':'Cover protected your company.')+' Try again. Hold the 4 and Scouts, then look for a pair to double the carbine.'};
}

export function startDecision(rng){
  const r=startFieldCompany(freshHQ(),0,9);
  // Repeat the opening hand while keeping future throws independent across retries.
  r.rng=(rng>>>0)||1;
  return r;
}

export function decisionChoices(r){
  const opening=rollPreview(r),paid=previewTurn(r,1);
  const sides=dieFaces(r,1).map(id=>{
    const slots=[...r.b.slots];slots[1]=id;
    return rollPreview(r,slots);
  });
  return {opening,paid,target:r.b.target,winFaces:sides.filter(p=>p.win).length,
    sameFaces:sides.filter(p=>!p.win&&p.ground===opening.ground&&!p.losses).length,
    lossFaces:sides.filter(p=>p.losses>0).length};
}

export function decisionGuide(r,p){
  if(p.win)return {decision:true,key:'decision-capture',action:'play',cue:'Capture the exit',detail:'Your roll takes the position before the enemy can reply.'};
  if(r.b.rollsLeft&&!r.b.turned&&r.b.slots[1]==='m1'&&r.b.held.every((held,i)=>held===(i!==1))){
    return {decision:true,key:'decision-reroll',action:'reroll',cue:'Reroll the Garand?',detail:'Three dice stay. One of six Garand faces is a carbine.'};
  }
  if(r.b.rollNumber>1||r.b.turned)return {decision:true,key:'decision-resolve',action:'play',cue:'Read the forecast',detail:p.losses?'Playing now costs '+p.losses+(p.losses===1?' troop.':' troops.')+' Compare with the safe opening.':'This roll keeps your company safe. Check your ground.'};
  return {decision:true,key:'decision-open',cue:'Keep, risk or spend',detail:'Play safe, reroll for a combo, or spend supply to turn a die.'};
}

export function decisionRecap(r,before){
  const p=r.report,paid=!!before.b.turned,rerolled=before.b.rollNumber>1;
  const title=p.win?'You captured the exit':p.losses?'Your cover fell short':'You kept everyone safe';
  const spent=paid?'Spent 2 supply. ':'Kept all 3 starting supply. ';
  const link=p.links.find(l=>l.name==='Covered advance');
  const method=paid&&rerolled?'You rerolled and paid to turn a die.':paid?'You paid for a known face.':rerolled?'You took the reroll.':'You played the opening roll.';
  const equation=p.endGround+'/'+p.target+' ground · '+p.hits+' damage · '+p.losses+' lost';
  const balance=p.win?'Capture paid '+r.lastPay+' supply. You would reach the shop with '+r.supply+'.':'You would enter turn two with '+r.supply+' supply.';
  const comparison=paid||rerolled?'The opening guaranteed 5 ground and zero losses.':'A one-die reroll could capture or lose a troop. Paying 2 supply guaranteed the capture.';
  return {title,equation,detail:method+' '+(link?link.name+' earned '+p.ground+' ground. ':'')+spent+balance,comparison};
}
