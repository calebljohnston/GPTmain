import {turnDie} from './companies.mjs';
import {dieFaces,rollCards} from './roll-catalog.mjs';
import {barrageTurn,rollPreview,rollSetCrew} from './roll-rules.mjs';

const outcomeOf = p => p.win ? 2 : p.defeat ? 0 : 1;

function battleCopy(r){
  // Only these arrays change while comparing choices. Campaign RNG is never drawn.
  return {...r,b:{...r.b,slots:[...r.b.slots],sides:[...(r.b.sides||[])],held:[...r.b.held]}};
}

function bestPlay(r){
  const current=bestTargetPlay(r);
  if(!barrageTurn(r)||current?.outcome===2)return current;
  const alternate=bestTargetPlay({...r,b:{...r.b,aimBattery:!r.b.aimBattery}});
  if(alternate&&(!current||alternate.outcome>current.outcome))return {...alternate,targetChanged:true};
  return current;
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
    const powers=[normal.impact?.key||'high',...(normal.choices||[]).map(c=>c.key)];
    for(const power of new Set(powers)){
      const p=power===(normal.impact?.key||'high')?normal:rollPreview(r,b.slots,crew,power);
      const outcome=outcomeOf(p);
      if(!outcome)continue;
      const changes=Number(crew!==b.prefer)+Number(power!==(normal.impact?.key||'high'));
      if(!best || outcome>best.outcome || outcome===best.outcome&&changes<best.changes){
        best={crew,power,changes,outcome,p,crewChanged:crew!==b.prefer,powerChanged:power!==(normal.impact?.key||'high')};
      }
    }
  }
  return best;
}

function fixedPlays(r){
  let best=null;
  for(let turn=-1;turn<r.width;turn++){
    const copy=battleCopy(r);
    if(turn>=0 && !turnDie(copy,turn))continue;
    const play=bestPlay(copy);
    if(!play || best && play.outcome<=best.outcome)continue;
    const directions=[];
    if(turn>=0)directions.push('Turn die '+(turn+1)+' to '+rollCards[copy.b.slots[turn]].name+' for 2 supply.');
    if(play.crewChanged)directions.push('Crew '+rollCards[copy.b.slots[play.crew]].name+' on die '+(play.crew+1)+'.');
    if(play.powerChanged)directions.push('Choose '+play.p.impact.name+'.');
    if(play.targetChanged)directions.push(play.p.interrupted?'Aim at the battery.':'Aim at the position.');
    directions.push('Play all '+r.width+' dice.');
    const result=play.p.win
      ? play.p.endDef===0?'Defense falls to 0 before the enemy replies.':'Ground reaches '+r.b.target+' before the enemy replies.'
      : play.p.endTroops+' '+(play.p.endTroops===1?'troop survives':'troops survive')+' to roll again next turn.';
    best={kind:play.p.win?'capture':'survive',title:play.p.win?'A capture was on the table':'A play kept the company alive',
      text:directions.join(' ')+' '+result,choice:{turn,crew:play.crew,power:play.power,...(play.targetChanged?{aim:!!play.p.interrupted}:{})},outcome:play.outcome};
    if(play.p.win)break; // Already prefer a free play to spending supply.
  }
  return best;
}

function rerollChance(r){
  if(!r.b.rollsLeft || !r.bases)return null;
  let best=null;
  for(let i=0;i<r.width;i++){
    const copy=battleCopy(r);
    copy.b.rollNumber++;copy.b.rollsLeft--;copy.b.power='high';
    if(copy.b.prefer===i)copy.b.prefer=null;
    const faces=dieFaces(copy,i);
    if(faces.length!==6)continue;
    const wins=[],lives=[];
    for(const id of faces){
      copy.b.slots[i]=id;
      const play=bestPlay(copy);
      if(play){lives.push(id);if(play.p.win)wins.push(id);}
    }
    if(!lives.length)continue;
    if(!best || wins.length>best.wins.length || wins.length===best.wins.length&&lives.length>best.lives.length)best={i,wins,lives};
  }
  if(!best)return null;
  const faces=best.wins.length?best.wins:best.lives,goal=best.wins.length?'capture':'survive this turn';
  const names=[...new Set(faces)].map(id=>rollCards[id].name).join(', ');
  return {kind:'chance',title:'One die could change the outcome',text:'Hold the other dice and reroll die '+(best.i+1)+'. '+faces.length+' of its 6 sides let you '+goal+' ('+names+'). Check the crew and number effect after rolling.',die:best.i,favorable:faces.length,goal};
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
  if(r.company && !r.b.turned && r.supply<2){
    const funded=fixedPlays({...r,supply:2});
    if(funded?.choice.turn>=0){
      const next=battleCopy({...r,supply:2});
      turnDie(next,funded.choice.turn);
      const name=rollCards[next.b.slots[funded.choice.turn]].name;
      lesson='You had '+r.supply+' supply. Saving 2 would have opened a '+(funded.kind==='capture'?'capture':'way to survive')+' by turning die '+(funded.choice.turn+1)+' to '+name+'.';
    }
  }
  return {kind:'position',title:'Where the position held',text:close+' '+lesson};
}

// Practice receives a detached copy. Nothing is spent or earned on the saved campaign.
export function rescueReplay(ended,review=lastRollReview(ended)){
  if(!review?.choice || !['capture','survive'].includes(review.kind)||ended?.phase!=='defeat'||!ended.lastTurn)return null;
  const r=structuredClone(ended.lastTurn),{turn,crew,power}=review.choice;
  if(turn>=0 && !turnDie(r,turn))return null;
  if(Number.isInteger(crew)&&!rollSetCrew(r,crew))return null;
  r.b.power=power;
  if(review.choice.aim!==undefined)r.b.aimBattery=review.choice.aim;
  const forecast=rollPreview(r);
  return (review.kind==='capture'?forecast.win:!forecast.win&&!forecast.defeat)?r:null;
}
