import {turnDie} from './companies.mjs';
import {dieFaces,rollCards} from './roll-catalog.mjs';
import {barrageTurn,rollPreview,rollSetCrew} from './roll-rules.mjs';

const outcomeOf = p => p.win ? 2 : p.defeat ? 0 : 1;

function battleCopy(r){
  // Only these arrays change while comparing choices. Campaign RNG is never drawn.
  return {...r,b:{...r.b,slots:[...r.b.slots],sides:[...(r.b.sides||[])],held:[...r.b.held]}};
}

function betterRescue(play, best){
  if(!play)return false;
  if(!best || play.outcome!==best.outcome)return !best || play.outcome>best.outcome;
  if(play.changes!==best.changes)return play.changes<best.changes;
  return play.cost<best.cost;
}

function bestPlay(r){
  const current=bestTargetPlay(r);
  if(!barrageTurn(r) || current?.outcome===2 && current.changes===0)return current;
  const aim=!r.b.aimBattery;
  const alternate=bestTargetPlay({...r,b:{...r.b,aimBattery:aim}});
  if(alternate){alternate.changes++;alternate.targetChanged=true;alternate.aim=aim;}
  return betterRescue(alternate,current)?alternate:current;
}

function bestTargetPlay(r){
  const b=r.b, standard=rollPreview(r);
  const crewChoices=[b.prefer];
  if(standard.idle && standard.faces.some(f=>f.crew)){
    standard.faces.forEach((face,i)=>{
      if(face.family==='weapon' && i!==b.prefer)crewChoices.push(i);
    });
  }
  let best=null;
  for(const crew of crewChoices){
    const normal=crew===b.prefer?standard:rollPreview(r,b.slots,crew,b.power);
    const selectedPower=normal.impact?.key||'high';
    const powers=new Set([selectedPower,...(normal.choices||[]).map(c=>c.key)]);
    for(const power of powers){
      const selected=power===selectedPower?normal:rollPreview(r,b.slots,crew,power);
      // A new crew/number assignment can change both the eligible actor and
      // the available orders. Evaluate the exact hand for each alternative.
      const selectedOrder=selected.order?.key||null;
      const orders=new Set([selectedOrder,null,...(selected.orders||[]).map(o=>o.key)]);
      for(const order of orders){
        const p=order===selectedOrder?selected:rollPreview(r,b.slots,crew,power,order);
        const outcome=outcomeOf(p);
        if(!outcome)continue;
        const crewChanged=crew!==b.prefer,powerChanged=power!==selectedPower,orderChanged=order!==selectedOrder;
        const play={crew,power,order,p,outcome,crewChanged,powerChanged,orderChanged,
          changes:Number(crewChanged)+Number(powerChanged)+Number(orderChanged),cost:p.order?.cost||0};
        if(betterRescue(play,best))best=play;
      }
    }
  }
  return best;
}

function fixedPlays(r){
  let best=null;
  for(let turn=-1;turn<r.width;turn++){
    const copy=battleCopy(r);
    // turnDie debits this fork before the order search and clears its old order.
    if(turn>=0 && !turnDie(copy,turn))continue;
    const play=bestPlay(copy);
    if(!play)continue;
    play.turn=turn;
    if(turn>=0){play.changes++;play.cost+=2;}
    if(betterRescue(play,best))best=play;
    if(best.outcome===2 && best.changes===0)break;
  }
  if(!best)return null;
  const {p,turn,crew,power,order}=best;
  const directions=[];
  if(turn>=0)directions.push('Turn die '+(turn+1)+' to '+p.faces[turn].name+' for 2 supply.');
  if(best.crewChanged)directions.push('Crew '+p.faces[crew].name+' on die '+(crew+1)+'.');
  if(best.powerChanged)directions.push('Choose '+p.impact.name+'.');
  if(best.targetChanged)directions.push(best.aim?'Aim at the battery.':'Aim at the position.');
  if(best.orderChanged)directions.push(p.order?'Choose '+p.order.name+' for '+p.order.cost+' supply.':'Cancel the selected field order.');
  directions.push('Play all '+r.width+' dice.');
  const result=p.win
    ? p.endDef===0?'Defense falls to 0 before the enemy replies.':'Ground reaches '+r.b.target+' before the enemy replies.'
    : p.endTroops+' '+(p.endTroops===1?'troop survives':'troops survive')+' to roll again next turn.';
  return {kind:p.win?'capture':'survive',title:p.win?'A capture was on the table':'A play kept the company alive',
    text:directions.join(' ')+' '+result,choice:{turn,crew,power,order,...(best.targetChanged?{aim:best.aim}:{})},outcome:best.outcome};
}

function rerollChance(r){
  if(!r.b.rollsLeft || !r.bases)return null;
  let best=null;
  for(let i=0;i<r.width;i++){
    const copy=battleCopy(r);
    copy.b.rollNumber++;copy.b.rollsLeft--;copy.b.power='high';delete copy.b.order;
    if(copy.b.prefer===i)copy.b.prefer=null;
    const faces=dieFaces(copy,i);
    if(faces.length!==6)continue;
    const wins=[],lives=[],paidWins=[],paidLives=[];
    for(const id of faces){
      copy.b.slots[i]=id;
      const play=bestPlay(copy);
      if(play){
        lives.push(id);if(play.cost)paidLives.push(id);
        if(play.p.win){wins.push(id);if(play.cost)paidWins.push(id);}
      }
    }
    if(!lives.length)continue;
    if(!best || wins.length>best.wins.length || wins.length===best.wins.length&&lives.length>best.lives.length)best={i,wins,lives,paidWins,paidLives};
  }
  if(!best)return null;
  const faces=best.wins.length?best.wins:best.lives,goal=best.wins.length?'capture':'survive this turn';
  const names=[...new Set(faces)].map(id=>rollCards[id].name).join(', ');
  const paid=best.wins.length?best.paidWins:best.paidLives;
  const guidance=paid.length?' A 1-supply field order makes '+[...new Set(paid)].map(id=>rollCards[id].name).join(' or ')+' work.':'';
  return {kind:'chance',title:'One die could change the outcome',text:'Hold the other dice and reroll die '+(best.i+1)+'. '+faces.length+' of its 6 sides let you '+goal+' ('+names+'). Check the crew and number effect after rolling.'+guidance,die:best.i,favorable:faces.length,goal};
}

export function lastRollReview(ended){
  const r=ended?.lastTurn;
  if(ended?.phase!=='defeat'||!ended.report||r?.phase!=='battle'||!r.b?.slots?.length)return null;
  const fixed=fixedPlays(r);
  if(fixed)return fixed;
  const chance=rerollChance(r);
  if(chance)return chance;
  const p=ended.report;
  const damageNeeded=Math.max(0,p.beforeDef-p.hits),groundNeeded=Math.max(0,r.b.target-p.beforeGround-p.ground);
  const close='To capture before the reply, you needed '+damageNeeded+' more damage or '+groundNeeded+' more ground.';
  let lesson=r.b.rollsLeft?(r.bases?'Changing just one die for free still fell short. Try rerolling several together.':'Try holding one useful face and rerolling the others.'):'The final reroll was spent.';
  // Show a savings tip only if those funds really buy all of the changes
  // on this hand. A paid turn plus an order needs three supply.
  const maxSpend=r.company&&!r.b.turned?3:r.mixed?1:0;
  for(let wallet=r.supply+1;wallet<=maxSpend;wallet++){
    const funded=fixedPlays({...r,supply:wallet});
    if(!funded)continue;
    const {turn,order}=funded.choice,actions=[];
    const next=battleCopy({...r,supply:wallet});
    if(turn>=0){
      turnDie(next,turn);
      actions.push('turning die '+(turn+1)+' to '+rollCards[next.b.slots[turn]].name);
    }
    if(order){
      const selected=rollPreview(next,next.b.slots,funded.choice.crew,funded.choice.power,order).order;
      if(selected)actions.push('choosing '+selected.name);
    }
    if(!actions.length)continue;
    lesson='You had '+r.supply+' supply. Saving '+wallet+' would have opened a '+(funded.kind==='capture'?'capture':'way to survive')+' by '+actions.join(' and ')+'.';
    break;
  }
  return {kind:'position',title:'Where the position held',text:close+' '+lesson};
}

// Practice receives a detached copy. Nothing is spent or earned on the saved campaign.
export function rescueReplay(ended,review=lastRollReview(ended)){
  if(!review?.choice || !['capture','survive'].includes(review.kind)||ended?.phase!=='defeat'||!ended.lastTurn)return null;
  const r=structuredClone(ended.lastTurn),{turn,crew,power,order}=review.choice;
  if(r.phase!=='battle'||!Array.isArray(r.b?.slots)||!r.b.slots.length||r.b.slots.some(id=>!Object.hasOwn(rollCards,id)))return null;
  if(!Number.isInteger(turn)||turn< -1||turn>=r.width)return null;
  if(turn>=0 && !turnDie(r,turn))return null;
  if(crew!=null && !rollSetCrew(r,crew))return null;
  if(order===null)delete r.b.order;
  else if(order!==undefined)r.b.order=order;
  r.b.power=power;
  if(review.choice.aim!==undefined)r.b.aimBattery=review.choice.aim;
  const forecast=rollPreview(r);
  if((forecast.impact?.key||'high')!==power || order!=null && forecast.order?.key!==order)return null;
  return (review.kind==='capture'?forecast.win:!forecast.win&&!forecast.defeat)?r:null;
}
