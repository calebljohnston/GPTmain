import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,decode} from './save.mjs';
import {startFieldCompany,rollCommit,rollSettle} from './roll-rules.mjs';
import {lastRollReview,rescueReplay} from './after-action.mjs';

function losingSet(faces,{supply=0,def=99,target=99,ground=0,loss=0,repair=0,retreat=0,turn=3,rollsLeft=0,heldOnly=false,order}={}){
  const r=startFieldCompany(blank().hq,0,1018237009,{},'infantry');
  Object.assign(r,{supply,troops:1});
  const sides=faces.map((id,i)=>r.deck.slice(i*6,i*6+6).indexOf(id));
  assert(sides.every(i=>i>=0),'fixture uses physical die faces');
  Object.assign(r.b,{def,defense:def,target,ground,turn,limit:3,rollsLeft,slots:faces,sides});
  Object.assign(r.b.enemy,{loss,repair,retreat});
  if(order)r.b.order=order;
  if(heldOnly)r.b.held=r.b.held.map((_,i)=>i===0);
  assert(rollCommit(r,heldOnly).defeat);
  return r;
}

test('a different pair effect captures on the exact saved roll',()=>{
  const r=losingSet(['pip4','carbine','pip4','scout'],{target:8});
  const saved=structuredClone(r),review=lastRollReview(r),practice=rescueReplay(r,review);
  assert.equal(review.kind,'capture');
  assert.equal(review.choice.power,'carbine');
  assert.match(review.text,/Choose Pair/);
  assert.equal(rollCommit(practice).route,'Ground taken');
  assert.deepEqual(saved,r);
});

test('a paid turn spends only the practice company’s supply and honors the original budget',()=>{
  const r=losingSet(['rifle','pip3','mark','pip4'],{supply:2,def:13});
  const review=lastRollReview(r);
  assert.equal(review.choice.turn,1);
  assert.match(review.text,/Turn die 2 to M1 Garand for 2 supply/);
  const practice=rescueReplay(r,review);
  assert.equal(practice.supply,0);assert.equal(r.lastTurn.supply,2);
  assert(rollCommit(practice).win);
  r.lastTurn.supply=1;
  assert.equal(rescueReplay(r,review),null);
  const missed=lastRollReview(r);assert.equal(missed.kind,'position');
  assert.match(missed.text,/You had 1 supply. Saving 2 would have opened a capture/);
});

test('assigning the only troop to the carbine captures ground',()=>{
  const r=losingSet(['rifle','m1','pip4','carbine'],{target:2});
  const review=lastRollReview(r);
  assert.equal(review.choice.crew,3);assert.match(review.text,/Crew M1 carbine on die 4/);
  assert(rollCommit(rescueReplay(r)).win);
});

test('extra cover can buy another turn without promising to capture',()=>{
  const r=losingSet(['pip4','pip4','smoke','pip6'],{loss:3,turn:1});
  const review=lastRollReview(r);
  assert.equal(review.kind,'survive');
  const practice=rescueReplay(r);
  assert.equal(rollCommit(practice).endTroops,1);
  assert.equal(practice.phase,'battle');assert.equal(practice.b.turn,2);
});

test('the favorable face count includes repeated sides and ignores future RNG',()=>{
  const r=losingSet(['pip2','pip3','pip5','pip6'],{def:5,rollsLeft:1});
  const saved=structuredClone(r),review=lastRollReview(r);
  assert.equal(review.kind,'chance');assert.equal(review.die,0);assert.equal(review.favorable,3);
  assert.match(review.text,/3 of its 6 sides/);
  assert.deepEqual(r,saved);r.lastTurn.rng^=0x7fffffff;
  assert.deepEqual(lastRollReview(r),review);assert.equal(rescueReplay(r),null);
});

test('when the player submitted only the held die, the original full set is a real alternative',()=>{
  const r=losingSet(['rifle','m1','mark','pip4'],{heldOnly:true,def:14});
  const review=lastRollReview(r);
  assert.equal(review.kind,'capture');assert.equal(review.choice.turn,-1);
  assert.match(review.text,/^Play all 4 dice/);assert(rollCommit(rescueReplay(r)).win);
});

test('no options left reports actual remaining ground and defense',()=>{
  const r=losingSet(['pip2','pip3','pip5','pip6']);
  const review=lastRollReview(r);
  assert.equal(review.kind,'position');assert.match(review.text,/99 more damage or 99 more ground/);
  assert.equal(rescueReplay(r),null);
  assert.equal(lastRollReview({...r,lastTurn:null}),null);
  assert.equal(lastRollReview({...r,phase:'retired'}),null);
});

test('the capture deficit is measured before the enemy repairs and pushes back',()=>{
  const r=losingSet(['rifle','pip3','mark','pip4'],{def:12,target:10,ground:4,repair:2,retreat:2});
  assert.equal(r.report.endDef,6);assert.equal(r.report.endGround,2);
  const review=lastRollReview(r);
  assert.equal(review.kind,'position');assert.match(review.text,/4 more damage or 6 more ground/);
});

test('a funded order from an actual saved loss captures without spending the campaign wallet',()=>{
  const profile=blank();
  const r=startFieldCompany(profile.hq,0,3);
  while(r.phase==='battle')rollCommit(r);
  assert.equal(r.phase,'defeat');
  rollSettle(profile,r);profile.diceRun=r;
  const restored=decode(JSON.stringify(profile)).diceRun;
  const unchanged=JSON.stringify(restored);
  const review=lastRollReview(restored),practice=rescueReplay(restored,review);
  assert.equal(review.kind,'capture');assert.equal(review.choice.order,'push');
  assert.match(review.text,/Choose Push forward for 1 supply/);
  assert.equal(practice.supply,3);
  const result=rollCommit(practice);assert.equal(result.route,'Ground taken');
  assert.equal(practice.supply,3-1+practice.lastPay);
  assert.equal(JSON.stringify(restored),unchanged);
  restored.lastTurn.supply=0;
  assert.equal(rescueReplay(restored,review),null);
});

test('turning a die and then spending an order requires three actual supply',()=>{
  const r=losingSet(['rifle','m1','smoke','sapper'],{supply:3,def:40,target:6});
  const plan=lastRollReview(r);assert.equal(plan.choice.order,'push');assert.equal(plan.choice.turn,1);
  const practice=rescueReplay(r,plan);assert.equal(practice.supply,1);
  assert(rollCommit(practice).win);assert.equal(practice.supply,practice.lastPay);
  r.lastTurn.supply=2;
  assert.equal(rescueReplay(r,plan),null);
  const review=lastRollReview(r);assert.equal(review.kind,'position');
  assert.match(review.text,/Saving 3 .*turning die 2 .* and choosing Push forward/);
});

test('canceling an existing order can rescue a company, and an invalid injected order is rejected',()=>{
  const r=losingSet(['scout','carbine','mark','sapper'],{supply:1,def:99,target:99,loss:3,turn:1,order:'push'});
  const review=lastRollReview(r);
  assert.equal(review.kind,'survive');assert.equal(review.choice.order,null);
  assert.match(review.text,/Cancel the selected field order/);
  const practice=rescueReplay(r,review);
  assert.equal(practice.b.order,undefined);
  const report=rollCommit(practice);assert.equal(report.losses,0);assert.equal(practice.supply,1);
  const bad={...review,choice:{...review.choice,order:'nonsense'}};
  assert.equal(rescueReplay(r,bad),null);
});
