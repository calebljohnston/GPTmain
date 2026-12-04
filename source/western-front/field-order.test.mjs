import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldOrdersFor} from './field-order.mjs';
import {freshHQ} from './rules.mjs';
import {rollRunOK} from './roll-save.mjs';
import {blank,decode} from './save.mjs';
import {positionForecast} from './order-forecast.mjs';
import {rollCommit,rollKeep,rollMarch,rollPreview,rollSetIndices,startFieldCompany,startMixedCompany,startCompany} from './roll-rules.mjs';

const hq=freshHQ();
const mixed=()=>startMixedCompany(hq,0,227);
const field=()=>startFieldCompany(hq,0,47);
const options=(r,ids)=>fieldOrdersFor(r,rollPreview(r,ids).faces);

test('an existing mixed company can redirect a scout or engineer, preserving the saved dice',()=>{
  const run=mixed(),before=structuredClone(run);
  const choices=options(run,['scout','sapper','mark','pip5']);
  assert.deepEqual(choices.map(({key,ground,cover,actor,source,members})=>({key,ground,cover,actor,source,members})),[
    {key:'push',ground:1,cover:-2,actor:1,source:1,members:[1]},
    {key:'cover',ground:-2,cover:1,actor:0,source:0,members:[0]}
  ]);
  assert.deepEqual(run,before);
  assert.equal(rollPreview(run,run.b.slots,null,'high','something else').order,undefined);
});

test('a terrain order needs a real troop and one real die to cover its cost',()=>{
  const r=field();
  for(const ids of [
    ['smoke','cache','pip5','pip5'], // supplies alone have no team to redirect
    ['rifle','m1','mark','pip5'], // team bonuses do not produce an order
    ['radio','radio','pip2','pip2'], // two small effects cannot pay together
  ])assert.deepEqual(options(r,ids),[]);
  const old=startCompany(hq,0,1);
  assert.deepEqual(options(old,['scout','sapper','smoke','pip5']),[]);
});

test('a weapon order uses its actual crew, and an idle weapon cannot pay',()=>{
  const r=field(),slots=['rifle','m1','medic','bridge'];
  // Second active weapon belongs to the second troop.
  const [order]=options(r,slots);
  assert.equal(order.key,'cover');assert.deepEqual(order.members,[2,3]);
  assert.equal(order.actor,2);assert.equal(order.source,3);
  assert.deepEqual(options(r,['rifle','m1','bridge','pip5']),[]);
});

test('held subsets independently determine what the committed team can do',()=>{
  const r=field(),all=['scout','sapper','m1','mark'];
  r.b.order='push';
  assert.equal(rollPreview(r,all).order.key,'push');
  const kept=['scout','m1','mark'];
  assert.equal(rollPreview(r,kept).order,undefined);
  assert.deepEqual(rollPreview(r,kept,null,'high','cover').order.members,[0]);
  // The selected order does not turn completed damage combos into free ground.
  assert.ok(options(r,all).every(o=>o.ground+o.cover===-1 && o.hits===undefined));
});

test('only existing supply can pay for an order, and preview never spends it',()=>{
  const r=field();
  const ids=['scout','sapper','cache','pip5'];
  r.supply=1;
  const faces=rollPreview(r,ids).faces;
  r.b.order='cover';
  assert.equal(rollPreview(r,ids).order.cost,1);
  assert.equal(r.supply,1);
  r.supply=0;
  assert.deepEqual(fieldOrdersFor(r,faces),[]);
  assert.equal(rollPreview(r,ids).order,undefined);
});

test('seed 54 orders change the committed ground and losses once, preserving earned damage',()=>{
  for(const [key,ground,loss,cover] of [['push',3,3,0],['cover',0,0,3]]){
    const r=startFieldCompany(hq,0,54);
    assert.deepEqual(r.b.slots,['rifle','carbine','pip4','sapper']);
    const normal=rollPreview(r);
    assert.deepEqual([normal.hits,normal.ground,normal.losses],[10,2,1]);
    r.b.order=key;
    const preview=rollPreview(r);
    assert.deepEqual(preview.damage,normal.damage);
    assert.deepEqual([preview.ground,preview.losses,preview.cover],[ground,loss,cover]);
    assert.equal(r.supply,3);
    const report=rollCommit(r);
    assert.deepEqual(report,preview);
    assert.equal(r.supply,2);
    assert.equal(r.b.order,undefined);
    assert.equal(rollRunOK(r),true);
  }
});

test('spending an order can capture before retaliation; an ineligible held play spends nothing',()=>{
  const r=startFieldCompany(hq,0,163);
  rollCommit(r);
  assert.equal(r.b.ground,4);
  const normal=rollPreview(r);assert.equal(normal.endGround,7);assert.equal(normal.losses,1);
  r.b.order='push';
  let p=rollCommit(r);
  assert.equal(p.win,true);assert.equal(p.endGround,8);assert.equal(p.losses,0);
  assert.equal(r.supply,3-1+r.lastPay);assert.equal(r.phase,'shop');
  assert.equal(rollRunOK(r),true);

  const held=startFieldCompany(hq,0,54);
  held.b.order='push';rollKeep(held,0);
  p=rollCommit(held,true);
  assert.equal(p.order,undefined);assert.equal(held.supply,3);
});

test('order forecasts include the escort replacements and a saved order pays once on resume',()=>{
  const r=startFieldCompany(hq,0,2);
  while(r.phase==='battle')rollCommit(r);
  assert(rollMarch(r));
  const profile={...blank(),diceRun:r};
  const forecast=positionForecast(r,rollSetIndices(r));
  assert.equal(forecast.side,'escort');
  assert.equal(forecast.endTroops,19);
  const push=forecast.fieldChoices.find(o=>o.key==='push');
  assert.match(push.outcome,/Miss 2 replacements/);
  assert.equal(push.endTroops,15);
  for(const option of forecast.fieldChoices){
    r.b.order=option.key;
    const resumed=decode(JSON.stringify(profile)).diceRun;
    const wallet=resumed.supply;
    const p=rollCommit(resumed);
    assert.equal(p.endTroops,option.endTroops);
    assert.equal(resumed.troops,option.endTroops);
    assert.equal(resumed.b.ground,option.endGround);
    assert.equal(resumed.supply,wallet-1);
    assert.equal(r.b.turn,1);
    assert.equal(resumed.b.turn,2);
    assert.equal(rollRunOK(resumed),true);
  }
});

test('a last-turn position is offered only when it can change the outcome',()=>{
  const r=startFieldCompany(hq,0,54);
  r.b.turn=r.b.limit;
  const indices=rollSetIndices(r);
  const preview=positionForecast(r,indices);
  assert.equal(preview.defeat,'Time ran out');
  assert.equal(preview.orders.length,2);
  assert.deepEqual(preview.fieldChoices,[]);
  // A previously selected order can still be removed after a targeting change.
  r.b.order='cover';
  const saved=positionForecast(r,indices);
  assert.deepEqual(saved.fieldChoices.map(o=>o.key),['cover']);
  assert.match(saved.fieldChoices[0].outcome,/Time ran out/);
  delete r.b.order;
  r.b.ground=r.b.target-3;
  const [capture]=positionForecast(r,indices).fieldChoices;
  assert.equal(capture.key,'push');
  assert.match(capture.outcome,/Capture now/);
});
