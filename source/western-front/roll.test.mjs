import test from 'node:test';
import assert from 'node:assert/strict';
import {freshHQ,start} from './rules.mjs';
import {blank,valid,decode,persist,load,saveKey} from './save.mjs';
import {rollCards,rollDeck,rollTrainingOffers} from './roll-catalog.mjs';
import {rollStart,rollSetCrew,rollKeep,rollAgain,rollPreview,rollCommit,rollBuyReason,rollBuy,rollMarch,rollTrain,rollSettle} from './roll-rules.mjs';

const kit={troop:'rifle',tactic:'mark',weapon:'m1'};
const begin=(seed=91234,training={})=>rollStart(freshHQ(),0,seed,kit,training);
function fingerprint(value){return JSON.stringify(value);}
function getShop(){
  const r=begin();
  r.b.def=1;r.b.slots=['rifle','m1','mark','rifle'];
  const result=rollCommit(r);
  assert.ok(result.win);
  assert.equal(r.phase,'shop');
  return r;
}

test('all 18 starter choices have different ten-face rosters with five troop entries',()=>{
  const rosters=new Set();
  for(const troop of ['rifle','scout','sapper']){
    for(const tactic of ['mark','smoke','cache']){
      for(const weapon of ['m1','carbine']){
        const deck=rollDeck({troop,tactic,weapon});
        assert.equal(deck.length,10);
        assert.equal(deck.filter(id=>rollCards[id].family==='troop').length,5);
        assert.ok([troop,tactic,weapon].every(id=>deck.includes(id)));
        assert.ok(new Set(deck).size>=6);
        rosters.add([...deck].sort().join('/'));
      }
    }
  }
  assert.equal(rosters.size,18);
});
test('new turns start with four unlocked faces and one remaining reroll',()=>{
  for(const seed of [1,81,17482,0xffffffff]){
    const r=begin(seed);
    assert.equal(r.b.slots.length,4);
    assert.deepEqual(r.b.held,[false,false,false,false]);
    assert.equal(r.b.rollsLeft,1);
    assert.ok(r.b.slots.every(id=>r.deck.includes(id)));
    assert.deepEqual(begin(seed).b.slots,r.b.slots);
  }
});
test('keeping and unkeeping is reversible; rendering a forecast never advances the dice',()=>{
  const r=begin(),before=fingerprint(r);
  assert.ok(rollKeep(r,1));rollPreview(r);assert.ok(rollKeep(r,1));
  assert.equal(fingerprint(r),before);
  for(const index of [-1,4,2.5])assert.equal(rollKeep(r,index),false);
  assert.equal(fingerprint(r),before);
});
test('the reroll touches only free slots, exact kept state and next roll survive serializing',()=>{
  const r=begin();rollKeep(r,0);rollKeep(r,2);
  const faces=[...r.b.slots],restored=JSON.parse(fingerprint(r));
  assert.ok(rollAgain(r));assert.ok(rollAgain(restored));assert.deepEqual(restored,r);
  assert.equal(r.b.slots[0],faces[0]);assert.equal(r.b.slots[2],faces[2]);
  assert.equal(r.b.rollsLeft,0);assert.equal(r.b.turn,1);
  const after=fingerprint(r);
  assert.equal(rollAgain(r),false);assert.equal(fingerprint(r),after);
});
test('keeping every die never spends a roll; a fresh turn refreshes rolls and releases all holds',()=>{
  const r=begin();
  for(const i of [0,1,2,3])rollKeep(r,i);
  const before=fingerprint(r);
  assert.equal(rollAgain(r),false);assert.equal(fingerprint(r),before);
  r.b.defense=r.b.def=100;r.b.target=100;
  rollCommit(r);
  assert.equal(r.phase,'battle');assert.equal(r.b.turn,2);assert.equal(r.b.rollsLeft,1);
  assert.deepEqual(r.b.held,[false,false,false,false]);
});
test('personless weapons can strike out; a supply tactic still pays in the same shop currency',()=>{
  const r=begin();r.b.defense=r.b.def=100;r.b.target=100;
  const unsupported=rollPreview(r,['m1','m1','m1','m1']);
  assert.equal(unsupported.hits,0);assert.equal(unsupported.ground,0);
  const crewed=rollPreview(r,['rifle','m1','mark','cache']);
  assert.ok(crewed.hits>unsupported.hits);assert.ok(crewed.combos.length);
  r.b.slots=['cache','cache','m1','mark'];
  const predicted=rollPreview(r),money=r.supply;
  assert.ok(predicted.supply>0);
  const actual=rollCommit(r);
  assert.equal(actual.supply,predicted.supply);assert.equal(r.supply,money+predicted.supply);
  assert.equal(r.troops,actual.endTroops);
});
test('keeping is optional when committing; kept-only submission excludes every unkept slot',()=>{
  const r=begin();r.b.slots=['rifle','cache','m1','scout'];
  const group=structuredClone(r);
  const predicted=rollPreview(r);
  assert.deepEqual(rollCommit(group).faces.map(f=>f.id),predicted.faces.map(f=>f.id));
  rollKeep(r,0);rollKeep(r,2);
  const selected=rollCommit(r,true);
  assert.deepEqual(selected.faces.map(f=>f.id),['rifle','m1']);
});
test('an offered face uses only supply and cannot be purchased again; the next roll uses the updated roster',()=>{
  const r=getShop();r.supply=40;
  assert.ok(r.offers.length>=8&&r.offers.length<=12);
  const index=r.offers.findIndex(o=>o.kind==='face');
  assert.ok(index>=0);const offer=r.offers[index];
  const money=r.supply,length=r.deck.length,copies=r.deck.filter(id=>id===offer.id).length;
  assert.ok(rollBuy(r,index));assert.equal(r.supply,money-offer.price);
  assert.equal(r.deck.length,length+1);
  assert.equal(r.deck.filter(id=>id===offer.id).length,copies+1);
  const after=fingerprint(r);assert.equal(rollBuy(r,index),false);assert.equal(fingerprint(r),after);
  assert.ok(rollMarch(r));assert.equal(r.step,1);assert.equal(r.b.turn,1);
  for(const id of r.b.slots)assert.ok(r.deck.includes(id));
});
test('an unaffordable shop purchase leaves stock, dice weights, ranks and supply unchanged',()=>{
  const r=getShop();r.supply=0;const index=r.offers.findIndex(o=>o.price>0);
  const before=fingerprint(r);assert.ok(rollBuyReason(r,index));assert.equal(rollBuy(r,index),false);
  assert.equal(fingerprint(r),before);
});
test('permanent die and reroll upgrades change every fresh turn independently',()=>{
  for(const training of [{reroll:1},{slot:1},{reroll:1,slot:1}]){
    const r=begin(5687,training),size=4+(training.slot||0),extra=1+(training.reroll||0);
    assert.equal(r.b.slots.length,size);assert.equal(r.b.rollsLeft,extra);
    r.b.defense=r.b.def=100;r.b.target=100;
    for(let k=0;k<extra;k++)assert.ok(rollAgain(r));
    assert.equal(rollAgain(r),false);rollCommit(r);
    assert.equal(r.phase,'battle');assert.equal(r.b.slots.length,size);assert.equal(r.b.rollsLeft,extra);
  }
});

test('each person can operate one weapon and changing the assignment changes the forecast without rerolling',()=>{
  const r=begin();r.b.slots=['rifle','m1','carbine','cache'];
  const counts=[...r.b.slots],remaining=r.b.rollsLeft;
  rollSetCrew(r,1);const rifle=rollPreview(r);
  rollSetCrew(r,2);const carbine=rollPreview(r);
  assert.ok(rifle.hits>carbine.hits);assert.ok(carbine.ground>rifle.ground);
  assert.equal(carbine.faces.filter(f=>f.family==='weapon'&&f.crew).length,1);
  assert.deepEqual(r.b.slots,counts);assert.equal(r.b.rollsLeft,remaining);
});
test('HQ training requires its merits and milestones, charges once, and applies on deployment',()=>{
  const h=freshHQ(),profile={hq:h,diceTraining:{}};
  h.marks=100;
  assert.equal(rollTrain(profile,'slot'),false);assert.equal(h.marks,100);
  h.runs=8;h.best=9;
  assert.equal(rollTrain(profile,'slot'),false);h.wins=1;
  for(const id of ['reroll','slot']){
    const cost=rollTrainingOffers.find(item=>item.id===id).prices[0],before=h.marks;
    assert.ok(rollTrain(profile,id));assert.equal(h.marks,before-cost);
    const after=fingerprint(profile);
    assert.equal(rollTrain(profile,id),false);assert.equal(fingerprint(profile),after);
  }
  const r=rollStart(h,0,123,kit,profile.diceTraining);
  assert.equal(r.b.slots.length,5);assert.equal(r.b.rollsLeft,2);
});
test('a full roster can swap faces without changing its size, allowing a crewless weight choice',()=>{
  const r=getShop();r.supply=80;
  const index=r.offers.findIndex(o=>o.kind==='face'),offer=r.offers[index];
  while(r.deck.length<14)r.deck.push('scout');
  const removed=r.deck.findIndex(id=>id!==offer.id),before=[...r.deck];
  assert.ok(rollBuyReason(r,index));assert.equal(rollBuy(r,index),false);
  assert.equal(rollBuy(r,index,r.deck.length),false);assert.deepEqual(r.deck,before);
  assert.ok(rollBuy(r,index,removed));before[removed]=offer.id;
  assert.deepEqual(r.deck,before);assert.equal(r.supply,80-offer.price);
});
test('four idle weapons cannot score a four-of-a-kind, and spending zero held slots is safe',()=>{
  const r=begin();r.b.slots.fill('m1');const snap=fingerprint(r);
  const p=rollPreview(r);
  assert.ok(p.strikeout);assert.equal(p.combos.length,0);
  assert.equal(rollCommit(r,true),null);assert.equal(fingerprint(r),snap);
  r.b.slots.fill('rifle');
  assert.ok(rollPreview(r).combos.some(x=>x.includes('Four of a kind')));
});
function memoryStore(){
  const entries=new Map();
  return {getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value)};
}
test('saved dice, held slots, crew choice and shop survive the actual Western Front journal',()=>{
  const store=memoryStore(),profile=blank(),oldRun=start(profile.hq,0,912,'scout');
  profile.r=oldRun;profile.diceTraining={faces:{scout:1}};profile.diceKit={...kit};
  const before=structuredClone(oldRun);
  const r=profile.diceRun=rollStart(profile.hq,0,35,kit,profile.diceTraining);
  r.b.slots=['rifle','m1','scout','m1'];rollSetCrew(r,1);rollKeep(r,1);rollKeep(r,3);
  const initial=persist(store,profile,null),restored=load(store);
  assert.ok(valid(profile));assert.equal(restored.raw,initial);assert.deepEqual(restored.data,profile);
  const resumed=restored.data.diceRun;
  assert.ok(rollAgain(r));assert.ok(rollAgain(resumed));assert.deepEqual(r,resumed);
  r.b.slots=['rifle','m1','rifle','mark'];r.b.def=1;
  rollCommit(r);assert.equal(r.phase,'shop');r.supply+=9;
  const shopBytes=persist(store,profile,initial);
  const shop=decode(store.getItem(saveKey));assert.deepEqual(shop,profile);
  const idx=shop.diceRun.offers.findIndex(o=>o.kind==='face');
  assert.ok(rollBuy(shop.diceRun,idx));persist(store,shop,shopBytes);
  assert.ok(load(store).data.diceRun.offers[idx].sold);assert.deepEqual(load(store).data.r,before);
});
test('defeat banks merits once, keeps an exact replayable last roll and recovers from a bad current journal',()=>{
  const store=memoryStore(),profile=blank(),r=profile.diceRun=begin();
  r.b.slots=['m1','m1','m1','m1'];r.b.turn=r.b.limit;rollKeep(r,2);
  const liveRaw=persist(store,profile,null),state=structuredClone(r);
  const outcome=rollCommit(r);
  assert.ok(outcome.strikeout);assert.ok(outcome.defeat);assert.equal(r.phase,'defeat');
  assert.ok(rollSettle(profile,r));assert.equal(rollSettle(profile,r),false);
  const terminalRaw=persist(store,profile,liveRaw);
  const resumed=decode(terminalRaw);
  assert.deepEqual(resumed,profile);assert.deepEqual(resumed.diceRun.lastTurn,state);
  const replay=structuredClone(resumed.diceRun.lastTurn);assert.deepEqual(rollCommit(replay),outcome);
  assert.equal(profile.hq.runs,1);assert.equal(store.getItem(saveKey+'.previous'),liveRaw);
  store.setItem(saveKey,'unreadable');const recovered=load(store);
  assert.ok(recovered.recovered);assert.deepEqual(recovered.data.diceRun,state);
});
test('invalid roll state is rejected at import before it can break a saved run',()=>{
  const profile=blank();profile.diceRun=begin();assert.ok(valid(profile));
  for(const alter of [
    r=>{r.b.slots[0]='unknown'},r=>{r.b.held.pop()},r=>{r.b.held[0]=1},
    r=>{r.b.rollsLeft++},r=>{r.b.prefer=40},r=>{r.b.slots.push('rifle')}
  ]){
    const bad=structuredClone(profile);alter(bad.diceRun);assert.equal(decode(fingerprint(bad)),null);
  }
});
test('all ten positions, the route choice and victory unlock persist through a full operation',()=>{
  const store=memoryStore();let profile=blank(),raw=null;
  profile.diceRun=begin();
  for(let step=0;step<10;step++){
    const r=profile.diceRun;r.b.def=1;r.b.slots.fill('rifle');
    assert.ok(rollCommit(r).win);
    if(step===9){
      assert.equal(r.phase,'victory');assert.ok(rollSettle(profile,r));
      assert.deepEqual(profile.hq.cleared,[0]);assert.equal(profile.hq.wins,1);
    }else{
      raw=persist(store,profile,raw);profile=load(store).data;
      assert.equal(profile.diceRun.phase,'shop');
      if(step===4)assert.equal(rollMarch(profile.diceRun),false);
      assert.ok(rollMarch(profile.diceRun,step===4?'depot':undefined));
    }
    raw=persist(store,profile,raw);assert.ok(valid(profile));profile=load(store).data;
  }
  assert.equal(profile.diceRun.won,10);assert.equal(profile.hq.best,10);
  assert.ok(rollStart(profile.hq,1,24,kit));
});
