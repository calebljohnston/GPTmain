import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldGear,fieldGearOffer,gearOpeningChance} from './field-gear.mjs';
import {startFieldCompany,startMixedCompany,rollBuy,rollCommit,rollMarch,rollPreview,rollRestock} from './roll-rules.mjs';
import {depotOffer} from './depot-offers.mjs';
import {depotScreen} from './depot-view.mjs';
import {blank,decode} from './save.mjs';
const company=(seed=3)=>startFieldCompany(blank().hq,0,seed);
function reachShop(r){
  // Force the position to end without changing the actual die faces in the deck.
  r.b.def=1;r.b.slots=['rifle','m1','mark','scout'];rollCommit(r);
  assert.equal(r.phase,'shop');
}
function firstGearShop(r){
  for(let stop=1;stop<=4;stop++){
    reachShop(r);if(stop===4)return;
    assert(!r.offers.some(o=>o.kind==='gear'));assert(rollMarch(r));
  }
}
const saved=r=>decode(JSON.stringify({...blank(),diceRun:r}))?.diceRun;
test('equipment appears on alternating stops, occupies one paid slot, and survives closing the game',()=>{
  const r=company();firstGearShop(r);
  const o=r.offers[3],before=structuredClone(r);
  assert.deepEqual(o,{kind:'gear',id:'rangefinder',price:6});
  assert.match(depotOffer(r,3).rule,/one equipment slot.*% of opening rolls/);
  const poor=structuredClone(r);poor.supply=5;assert(!rollBuy(poor,3));assert.equal(poor.supply,5);
  assert(!rollBuy(r,3,0));assert(rollBuy(r,3));assert(!rollBuy(r,3));
  assert.equal(r.fieldGear,'rangefinder');assert.deepEqual(r.deck,before.deck);assert.equal(r.supply,before.supply-6);
  assert.deepEqual(saved(r),r);assert(!saved({...r,fieldGear:'bogus'}));
  assert(!saved({...r,offers:[...r.offers.slice(0,3),{kind:'gear',id:'bogus',price:4}]}));
  assert(rollRestock(r));assert.deepEqual(r.offers[3],{...o,sold:true});
  assert(rollMarch(r));assert.equal(saved(r).fieldGear,'rangefinder');reachShop(r);assert(rollMarch(r,'depot'));reachShop(r);
  assert.equal(r.offers[3].id,'compass');assert.match(depotOffer(r,3).rule,/replaces Rangefinder/);assert(rollBuy(r,3));
  assert.equal(r.fieldGear,'compass');assert(!rollPreview(r,['rifle','m1','mark','pip4']).gear);
  assert(!company().fieldGear);
});
test('each bonus changes actual combat and uses only the dice that are played',()=>{
  const r=company();r.fieldGear='rangefinder';r.b.slots=['rifle','m1','mark','pip4'];r.b.def=26;
  const without=rollPreview({...r,fieldGear:undefined});const called=rollPreview(r);
  assert.equal(without.hits,22);assert.equal(called.hits,27);assert(!without.win);assert(called.win);
  assert.equal(called.damage.flat-without.damage.flat,3);assert.equal(called.gear,'rangefinder');
  for(const slots of [['m1','pip4','smoke'],['m1','rifle','pip3','pip4'],['m1','rifle','mark']])assert(!rollPreview(r,slots).gear);
  assert.equal(rollCommit(r).gear,'rangefinder');assert.equal(r.report.hits,27);
  const march=company();march.fieldGear='compass';march.b.slots=['rifle','pip3','smoke','pip4'];march.b.ground=march.b.target-4;
  assert(!rollPreview({...march,fieldGear:undefined}).win);assert(rollPreview(march).win);
  assert(!rollPreview(march,['rifle','pip4','smoke','pip4']).gear);
  march.b.held=[true,true,false,false];assert(!rollCommit(march,true).gear);
  const flags=company();flags.fieldGear='signalFlags';flags.b.enemy.loss=5;flags.b.def=19;
  for(const slots of [['rifle','rifle','mark','pip4'],['m1','smoke','pip3','pip4']])assert(!rollPreview(flags,slots).gear);
  const faces=['rifle','scout','cache','smoke'];const p=rollPreview(flags,faces),plain=rollPreview({...flags,fieldGear:undefined},faces);
  assert.equal(p.losses,plain.losses-2);assert(p.combos.includes('Signal flags · +2 cover'));
});
test('opening odds count individual printed sides, and unavailable equipment drops out of the shipment',()=>{
  const r=company();r.step=3;
  r.deck=[...Array(6).fill('rifle'),...Array(6).fill('m1'),...Array(3).fill('pip4'),...Array(3).fill('smoke'),...Array(6).fill('scout')];
  assert.equal(gearOpeningChance(r,'rangefinder'),50);assert.equal(gearOpeningChance(r,'compass'),0);assert.equal(gearOpeningChance(r,'signalFlags'),100);
  r.fieldGear='rangefinder';assert.equal(fieldGearOffer(r).id,'signalFlags');r.deck.fill('rifle');assert.equal(fieldGearOffer(r),null);
  const legacy=startMixedCompany(blank().hq,0,3);legacy.step=3;assert.equal(fieldGearOffer(legacy),null);
  const shown=new Set();for(let seed=0;seed<9;seed++){const sample=company(seed);sample.step=3;shown.add(fieldGearOffer(sample).id);}
  assert.equal(shown.size,Object.keys(fieldGear).length);
});
test('restock exchanges an unsold field item for a face and leaves the next battlefield roll intact',()=>{
  const r=company();firstGearShop(r);const twin=structuredClone(r);
  r.offers[2].sold=true;const markup=depotScreen(r,r.offers.map((_,i)=>depotOffer(r,i)));
  assert.match(markup,/Replace unsold rotating stock/);assert.match(markup,/Rangefinder/);
  assert(rollRestock(r));assert.equal(r.offers[3].kind,'face');assert(r.offers[2].sold);assert(!rollRestock(r));
  assert(rollMarch(r));assert(rollMarch(twin));assert.equal(r.rng,twin.rng);assert.deepEqual(r.b.slots,twin.b.slots);
});
test('forecasting never spends equipment; one qualifying play spends it until the next position',()=>{
  const r=company(1);r.fieldGear='compass';r.b.sides=[3,5,1,5];
  const opening=r.b.sides.map((side,i)=>r.deck[i*6+side]);r.b.slots=opening;
  const forecast=rollPreview(r);assert.equal(forecast.gear,'compass');assert(!r.b.gearUsed);
  assert.equal(rollCommit(r).gear,'compass');assert.equal(r.phase,'battle');assert(r.b.gearUsed);
  assert.equal(rollPreview(r,opening).ground,forecast.ground-3);assert(!rollPreview(r,opening).gear);
  assert.deepEqual(saved(r),r);assert(!saved({...r,b:{...r.b,gearUsed:false}}));
  reachShop(r);assert(rollMarch(r));assert(!r.b.gearUsed);assert.equal(rollPreview(r,opening).gear,'compass');
});
