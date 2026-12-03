import {pushInfo,pushRoll} from './campaign.mjs';
import {plans,preview,setPlan} from './rules.mjs';

export function openReview(before){
  const run=structuredClone(before);
  setPlan(run,[]);
  return run;
}
export function reviewOutcome(before,plan=before.b.plan,risk=!!before.b.push){
  const odds=risk?pushInfo(before,plan):null;
  const roll=odds?pushRoll(before):null;
  const result=preview(before,plan,odds?(roll<=odds.odds?1:-1):0);
  return {...result,chance:odds?{...odds,roll,success:roll<=odds.odds}:null};
}
// A debrief can use the recorded roll. Live forecasts still show both possibilities.
export function escapePlan(before){
  let best=null;
  function consider(plan,risk){
    const p=reviewOutcome(before,plan,risk);
    if(p.defeat)return;
    // Prefer taking the position, then a steady play, then keeping more troops.
    const score=[Number(p.win),Number(!risk),p.endTroops,-plan.length];
    const difference=best?score.findIndex((v,i)=>v!==best.score[i]):-1;
    if(!best||(difference>=0&&score[difference]>best.score[difference]))best={plan:[...plan],risk,score,result:p};
  }
  for(const plan of plans(before)){
    consider(plan,false);
    if(pushInfo(before,plan))consider(plan,true);
  }
  return best;
}
