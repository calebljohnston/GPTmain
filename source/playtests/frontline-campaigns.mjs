// Usage: node source/playtests/frontline-campaigns.mjs [seeds per doctrine and policy] [standard|veteran]
// Evaluates the public model. Counterfactuals require strictly better outcomes
// in both directions so cosmetic differences and ties are never called reversals.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {boons,choose,commit,doctrines,newRun,order,positionFor,positions,preview,roll,undo,valid} from '../western-front/frontline-model.mjs';

const seeds=Number(process.argv[2]??20);
assert(Number.isSafeInteger(seeds)&&seeds>=1&&seeds<=10000);
const mode=process.argv[3]??'standard';
assert(['standard','veteran'].includes(mode),'Use standard or veteran');
const create=(seed,company)=>newRun(seed,company,mode==='veteran');
const signatureIds=boons.filter(b=>b.signature).map(b=>b.id);
const keys=['fire','guard','maneuver'];
const policies=['highest','rotation',...(mode==='veteran'?['avoidMark']:[]),'greedy','planner'];
const clock=performance.now();
const seedOf=index=>Math.imul(index+1,2654435761)>>>0;
const round=n=>Number(n.toFixed(2));
const stat=(obj,key,inc=1)=>{obj[key]=(obj[key]||0)+inc;};
function value(run,p){
  const win=p.enemyAfter===0;
  const died=p.hpAfter===0;
  return Math.min(run.enemyHp,p.damage) + (win?8:0) - (died?80:0)
    +(p.hpAfter-run.hp)*(run.hp<=run.maxHp/3?2.4:1.65) + (win?0:(Number(p.nextCarry)||0)*0.85)
    + (Number(p.nextCommand)||0)*1.25 + (p.bellInterrupted?3:0);
}
function current(run){
  const p=preview(run);
  return {q:value(run,p),orders:run.orders.map(o=>({...o})),outcome:[p.damage,run.hp-p.hpAfter,p.nextCarry,p.nextCommand],intent:p.intent.name};
}
function best(run,depth=3,record=null,lowest=1){
  let winner=null;
  function walk(){
    if(run.orders.length>0){
      const scored=current(run);
      if(record)record(scored);
      if(!winner||scored.q>winner.q||scored.q===winner.q&&scored.orders.length>winner.orders.length)winner=scored;
    }
    if(run.orders.length>=depth)return;
    for(const key of keys){
      if(run.orders.some(o=>o.key===key))continue;
      const seen=new Set();
      for(let i=0;i<run.dice.length;i++){
        if(run.dice[i]<lowest||run.orders.some(o=>o.index===i)||seen.has(run.dice[i]))continue;
        seen.add(run.dice[i]);
        if(!order(run,key,i))continue;
        walk();
        assert(undo(run));
      }
    }
  }
  walk();return winner;
}
function apply(run,plan){
  for(const o of plan.slice(run.orders.length))assert(order(run,o.key,o.index));
}
function high(run,alternate,avoid){
  const indices=run.dice.map((_,i)=>i).sort((a,b)=>run.dice[b]-run.dice[a]);
  if(avoid){
    const mark=preview(run).intent.marked;
    const safe=indices.filter(i=>run.dice[i]!==mark);
    if(safe.length)indices.splice(0,indices.length,...safe);
  }
  // Same value assignment either way: highest to Fire, next to Guard.
  // Rotation simply flips their order on alternate hands, ignoring intent.
  const slots=alternate&&run.turn%2===0?[1,0,2]:[0,1,2];
  for(const i of slots)if(indices[i]!==undefined&&!order(run,keys[i],indices[i]))break;
}
function takeTurn(run,policy){
  assert(roll(run));
  if(['highest','rotation','avoidMark'].includes(policy)){high(run,policy!=='highest',policy==='avoidMark');return false;}
  if(policy==='greedy'){
    while(run.orders.length<3){
      const next=best(run,run.orders.length+1);
      if(next.orders.length===run.orders.length)break;
      apply(run,next.orders);
    }
    return false;
  }
  checkLow(run);
  let plan=best(run);
  // Risk one reroll only when a weak unused die leaves a low-value link.
  // Keep a useful first order on the table and run the same search afterward.
  const weakHand=plan.orders.length>=2&&plan.orders.some(o=>run.dice[o.index]<=2)&&plan.q<10;
  if(plan.outcome[0]<run.enemyHp&&weakHand){
    apply(run,plan.orders.slice(0,1));
    assert(roll(run));plan=best(run);
  }
  apply(run,plan.orders);return run.rolls===2;
}
function receipt(run,plan){
  const alternate=structuredClone(run);
  alternate.orders=[];
  for(const o of plan)assert(order(alternate,o.key,o.index));
  return current(alternate);
}
function describe(run,plan){
  return plan.map(o=>o.key+' '+run.dice[o.index]).join(' → ');
}
function compare(a,b){
  const [bestA,bestB]=[best(a),best(b)];
  const lossA=bestA.q-receipt(a,bestB.orders).q;
  const lossB=bestB.q-receipt(b,bestA.orders).q;
  if(Math.min(lossA,lossB)<0.5)return null;
  const show=(r,choice,other)=>({doctrine:r.doctrine,intent:choice.intent,plan:describe(r,choice.orders),
    outcome:choice.outcome,otherPlanOutcome:receipt(r,other.orders).outcome});
  return {dice:a.dice,loss:[round(lossA),round(lossB)],a:show(a,bestA,bestB),b:show(b,bestB,bestA)};
}
// Probe three real actions on a fixed opening roll: stand, reroll all, or lock
// the best current opening order then reroll. Use independent hypothetical
// future rolls, not the campaign's actual hidden reroll. This estimates values
// of these three policies, not every possible pinned order or a global optimum.
function rerollChecks(){
  const counts={},examples={},simulatedThrows=48;
  for(let i=0;i<18;i++){
    const r=create(seedOf(i),doctrines[i%doctrines.length].id);
    assert(roll(r));const stand=best(r);
    const outcomes={stand:stand.q,all:0,pin:0};
    for(let n=0;n<simulatedThrows;n++){
      for(const policy of ['all','pin']){
        const fork=structuredClone(r);fork.rng=seedOf(30000+97*i+n);
        if(policy==='pin')apply(fork,stand.orders.slice(0,1));
        assert(roll(fork));outcomes[policy]+=best(fork).q/simulatedThrows;
      }
    }
    const ranking=Object.keys(outcomes).sort((a,b)=>outcomes[b]-outcomes[a]);
    const chosen=ranking[0];stat(counts,chosen);
    if(!examples[chosen]||examples[chosen].margin<outcomes[chosen]-outcomes[ranking[1]]){
      examples[chosen]={dice:r.dice,doctrine:r.doctrine,margin:round(outcomes[chosen]-outcomes[ranking[1]]),
        choices:Object.fromEntries(Object.entries(outcomes).map(([key,v])=>[key,round(v)])),hold:describe(r,stand.orders.slice(0,1))};
    }
  }
  return {hands:18,simulatedThrows,counts,examples};
}
function forkChecks(){
  const results={frontiers:[],intent:{tested:0,strictReversals:0,examples:[]},doctrine:{tested:0,strictReversals:0,examples:[]}};
  function check(key,a,b){
    const row=results[key];row.tested++;
    const reversal=compare(a,b);
    if(reversal){
      row.strictReversals++;
      if(row.examples.length<2)row.examples.push(reversal);
    }
  }
  for(let i=0;i<Math.min(60,Math.max(12,seeds));i++){
    const a=create(seedOf(i),doctrines[i%doctrines.length].id);
    assert(roll(a));
    if(i<12){
      const distinct=new Map();
      best(a,3,option=>{
        const key=option.outcome.join('/');
        const value=distinct.get(key)||{point:option.outcome,opening:new Set()};
        value.opening.add(option.orders[0].key);distinct.set(key,value);
      });
      const dominates=(a,b)=>a[0]>=b[0]&&a[1]<=b[1]&&a[2]>=b[2]&&a[3]>=b[3]&&a.some((n,k)=>n!==b[k]);
      const all=[...distinct.values()];
      const frontier=all.filter(x=>!all.some(y=>dominates(y.point,x.point)));
      results.frontiers.push({dice:a.dice,doctrine:a.doctrine,distinctOutcomes:all.length,
        efficientOutcomes:frontier.length,efficientOpenings:[...new Set(frontier.flatMap(x=>[...x.opening]))]});
    }
    const b=structuredClone(a);
    b.doctrine=doctrines[(i+1)%doctrines.length].id;
    check('doctrine',a,b);
    const c=structuredClone(a);c.turn++;
    if(preview(a).intent.name!==preview(c).intent.name)check('intent',a,c);
  }
  return results;
}
const rewardForks={tested:0,strictReversals:0,examples:[]};
function compareReward(run){
  const offerIds=run.offers.filter(id=>id!=='rest');
  if(offerIds.length<2)return;
  const variants=offerIds.slice(0,2).map(id=>{
    const clone=structuredClone(run);
    assert(choose(clone,id));assert(roll(clone));return clone;
  });
  // Reward choices may eventually consume their own randomness. Holding the
  // roll constant isolates the effect of the chosen build in that case.
  variants[1].dice=[...variants[0].dice];
  variants[1]={...structuredClone(variants[0]),kit:[...variants[1].kit]};
  assert.equal(preview(variants[1]).intent.name,preview(variants[0]).intent.name);
  const fork=compare(...variants);rewardForks.tested++;
  if(fork){
    rewardForks.strictReversals++;
    if(rewardForks.examples.length<2)rewardForks.examples.push({choices:offerIds.slice(0,2),...fork});
  }
}
// Take both real offers at a fork. In the second comparison the room changes
// but the boon does not, in the third the boon changes but the room does not.
// Evaluate the first hand and the entire ensuing fight under the same policy.
const branchTrials={};
function throughRoom(r){
  let turns=0;
  while(r.phase==='battle'){
    assert(turns++<100);
    takeTurn(r,'greedy');
    assert(commit(r));
  }
  return {cleared:r.phase==='reward'||r.phase==='victory',hp:r.hp,turns};
}
function compareBranches(run){
  if(run.stage!==1&&run.stage!==2)return;
  const ids=run.offers.filter(id=>id!=='rest').slice(0,2);
  const [left,right]=ids.map(id=>{const r=structuredClone(run);assert(choose(r,id));return r;});
  const leftRoom=positionFor(left).name,rightRoom=positionFor(right).name;
  if(leftRoom===rightRoom)return;
  const row=branchTrials[rightRoom]??={
    leftRoom,rightRoom,tested:0,leftAhead:0,rightAhead:0,tied:0,leftOnlyClear:0,rightOnlyClear:0,
    changedHandWithOnlyRoom:0,changedHandWithOnlyBoon:0,
    roomAndBoonPreferDifferentSides:0,examples:{}
  };
  const rightRoomOnly={...structuredClone(right),kit:[...left.kit]};
  const rightBoonOnly={...structuredClone(left),kit:[...right.kit]};
  const entries=[left,right,rightRoomOnly,rightBoonOnly];
  // All variants start at the same decision with the same upcoming rolls.
  entries.forEach(r=>{r.rng=left.rng;assert(valid(r));});
  const opening=entries.map(r=>{const copy=structuredClone(r);assert(roll(copy));return copy;});
  assert(opening.every(r=>r.dice.join()===opening[0].dice.join()));
  const rFlip=compare(opening[0],opening[2]),bFlip=compare(opening[0],opening[3]);
  row.changedHandWithOnlyRoom+=Number(!!rFlip);row.changedHandWithOnlyBoon+=Number(!!bFlip);
  const [a,b,roomOnly,boonOnly]=entries.map(throughRoom);
  const worth=x=>(x.cleared?100:0)+x.hp-0.5*x.turns;
  const delta=worth(b)-worth(a),winner=delta===0?'tied':delta>0?'rightAhead':'leftAhead';
  row.tested++;row[winner]++;
  if(a.cleared&&!b.cleared)row.leftOnlyClear++;
  if(b.cleared&&!a.cleared)row.rightOnlyClear++;
  if((worth(roomOnly)-worth(a))*(worth(boonOnly)-worth(a))<0)row.roomAndBoonPreferDifferentSides++;
  if(!row.examples[winner])row.examples[winner]={seed:run.seed,company:run.doctrine,leftItem:ids[0],rightItem:ids[1],hpBefore:run.hp,a,b};
}
const lowDice={tested:0,byDoctrine:{},strictlyFavored:0,examples:[]};
function checkLow(run){
  if((lowDice.byDoctrine[run.doctrine]||0)>=80||run.dice.filter(n=>n>2).length<3||!run.dice.some(n=>n<=2))return;
  const any=best(run),high=best(run,3,null,3);
  lowDice.tested++;stat(lowDice.byDoctrine,run.doctrine);
  if(any.q-high.q<0.5)return;
  lowDice.strictlyFavored++;
  if(lowDice.examples.length<3)lowDice.examples.push({dice:run.dice,doctrine:run.doctrine,intent:preview(run).intent.name,kit:run.kit.slice(),chosen:describe(run,any.orders),highOnly:describe(run,high.orders),gain:round(any.q-high.q)});
}
const signatures=Object.fromEntries(signatureIds.map(id=>[id,{offered:0,collected:0,hands:0,activated:0}]));
const rows=[],stats={firstOrders:{},orderSequences:{},links:{},rewards:{},roomEntries:{},roomClears:{},bell:{charging:0,interrupted:0}};
let saves=0,hands=0;
for(const doctrine of doctrines){
  for(const policy of policies){
    let turns=0,victories=0,rerolls=0,finalHp=0;
    const lossesByStage={};
    for(let i=0;i<seeds;i++){
      let r=create(seedOf(i),doctrine.id);
      let hand=0;
      while(!['victory','defeat'].includes(r.phase)){
        assert(hand<180,'campaign reached 180 hands');
        if(r.phase==='reward'){
          if(policy==='planner'&&i<6)compareReward(r);
          if(policy==='planner'&&i<30)compareBranches(r);
          for(const id of r.offers)if(signatures[id])signatures[id].offered++;
          // Same deterministic reward policy across agents, including rest.
          const selected=r.hp<=r.maxHp/2&&r.offers.includes('rest')?'rest':r.offers[i%r.offers.filter(o=>o!=='rest').length];
          assert(choose(r,selected));stat(stats.roomEntries,positionFor(r).name);stat(stats.rewards,selected);if(signatures[selected])signatures[selected].collected++;
        }else{
          assert.equal(r.phase,'battle');
          if(takeTurn(r,policy))rerolls++;
          const p=preview(r);
          for(const id of signatureIds.filter(id=>r.kit.includes(id))){
            signatures[id].hands++;
            if([...p.procs,...p.steps.flatMap(s=>s.procs)].some(proc=>proc.id===id))signatures[id].activated++;
          }
          if(policy==='planner'){
            if(p.intent.name==='Close the gates'&&p.enemyAfter>0){
              stats.bell.charging++;
              if(p.bellInterrupted)stats.bell.interrupted++;
            }
            stat(stats.firstOrders,r.orders[0].key);
            for(const step of p.steps)if(step.link)stat(stats.links,step.link);
            stat(stats.orderSequences,r.orders.map(o=>o.key).join(' → '));
          }
          const room=positionFor(r).name;
          assert(commit(r));hand++;hands++;
          if(r.phase==='reward'||r.phase==='victory')stat(stats.roomClears,room);
        }
        r=JSON.parse(JSON.stringify(r));assert(valid(r),'round-trip save invalid');saves++;
      }
      turns+=hand;
      if(r.phase==='victory')victories++;else stat(lossesByStage,r.stage+1);
      finalHp+=r.hp;
    }
    rows.push({doctrine:doctrine.id,policy,campaigns:seeds,wins:victories,
      handsPerRun:round(turns/seeds),meanFinalHp:round(finalHp/seeds),rerolls,lossesByStage});
  }
}
console.log(JSON.stringify({mode,seeds,positions:positions.length,ordinaryBoons:boons.filter(b=>b.id!=='rest'&&!b.signature).length,signatureCount:signatureIds.length,campaigns:rows.length*seeds,hands,roundTripSaves:saves,
  outcomeFields:['enemy damage','net health lost','banked attack','command'],results:rows,decisionForks:forkChecks(),rerollChecks:rerollChecks(),lowDice,rewardForks,branchTrials,signatures,...stats,elapsedSeconds:round((performance.now()-clock)/1000)},null,2));
