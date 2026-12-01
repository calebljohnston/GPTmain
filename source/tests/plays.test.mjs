import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from './deck-policy.mjs';
import { fightPlays } from './play-policy.mjs';
import { startFront, frontCard, endFront, enemyReply, playFront } from '../dist/js/front.mjs';
import { choices, playChoice } from '../dist/js/plays.mjs';
import { dispatchCards, withdrawRun } from '../dist/js/cards.mjs';
import { enemies, friends, chooseFind, enlist } from '../dist/js/engine.mjs';
import { pack, unpack } from '../dist/js/storage.mjs';
import { nextLegend } from '../dist/js/content.mjs';

function make(gear=[],site='road'){
  const s=fresh(1944,'boots');s.gear.push(...gear);
  if(site==='battery')s.sites.road.held=true;
  dispatchCards(s,site);startFront(s);return s;
}
test('the preview is pure, the three opening choices differ, and a pair spends both exact cards atomically',()=>{
  const s=make(),before=pack(s),offers=choices(s);
  assert.equal(pack(s),before);assert.deepEqual(offers.map(p=>p.name),['Ambush','Smoke run','Outflank']);
  for(const p of offers){
    const t=unpack(before).state,b=t.battle,orders=b.front.orders;
    const result=playChoice(t,p.key);
    assert.deepEqual(result,p.events);assert.equal(b.front.ground,p.ground);
    assert.equal(b.front.orders,orders-p.cost);assert.deepEqual(unpack(pack(t)).state,t);
  }
});
test('a mark can buy damage or ground; sneak spends its screen and turns critical overkill into ground',()=>{
  const s=make(),b=s.battle,target=enemies(b)[0];target.markedBy='bell';b.front.screen=true;
  b.cards.hand=['volley','rush'];const shot=frontCard(s,'volley','mercer',target.id);
  assert.equal(shot.damage,10);assert.equal(shot.math,'(3+2) ×2 = 10');assert.equal(shot.breach,2);
  assert.ok(choices(s,'mercer',target.id).some(p=>p.name==='Break through'));
  playChoice(s,'volley','mercer',target.id);assert.equal(b.front.screen,false);assert.equal(b.front.ground,2);
});
test('low-health Redline stacks its flat point with Mark and both multipliers; healing removes one multiplier',()=>{
  const s=make(['signalchain','redline']),b=s.battle,a=friends(b)[0],t=enemies(b)[0];
  a.hp=2;t.markedBy='mercer';b.front.screen=true;b.cards.hand=['volley'];const p=frontCard(s,'volley',a.id,t.id);
  assert.equal(p.math,'(3+2+1) ×4 = 24');a.hp=3;assert.equal(frontCard(s,'volley',a.id,t.id).damage,12);
});
test('Ironclad plates last until spent; blocked hits charge a capped shot and plating is bounded per hand',()=>{
  const s=make(['counterpunch','ironclad']),b=s.battle,t=enemies(b)[0];assert.equal(b.front.plates,2);
  const predicted=enemyReply(s);endFront(s);assert.equal(b.front.plates,2-predicted.reduce((n,e)=>n+e.plate,0));
  b.front.counter=3;b.front.orders=4;b.cards.hand=['brace','volley'];playFront(s,'brace');
  const plate=b.front.plates;b.cards.hand.push('brace');playFront(s,'brace');assert.equal(b.front.plates,plate);
  const shot=frontCard(s,'volley','mercer',t.id);assert.ok(shot.critical.includes('Ironclad'));assert.equal(shot.damage,12);
});
test('a Double Time hand has no enemy reply, persists through reload and cannot grant a second bonus hand',()=>{
  const s=make(['flyingcolumn','doubletime']),b=s.battle;b.front.screen=true;
  playChoice(s,'rush');assert.ok(b.front.encore);assert.deepEqual(enemyReply(s),[]);
  const copy=unpack(pack(s)).state;assert.deepEqual(endFront(copy),[]);
  assert.equal(copy.battle.turn,2);assert.ok(copy.battle.front.encoreSpent);assert.ok(!copy.battle.front.encore);
  copy.battle.front.screen=true;copy.battle.cards.hand=['rush'];assert.ok(!frontCard(copy,'rush').encore);
});
test('Shaw only earns a triage order from actual healing, once per hand',()=>{
  const s=fresh();enlist(s,'shaw');dispatchCards(s,'road');startFront(s);const b=s.battle;
  const shaw=b.cards.reserves.find(x=>x.id==='shaw');b.cards.hand=['person-shaw','dressing','dressing'];
  const mercer=friends(b)[0];mercer.hp=2;playFront(s,'person-shaw');assert.equal(mercer.hp,4);assert.equal(b.front.orders,3);
  assert.equal(frontCard(s,'dressing',shaw.id).triage,undefined);playFront(s,'dressing',shaw.id);assert.equal(mercer.hp,5);
  assert.equal(frontCard(s,'dressing',shaw.id).heal,0);
});
test('the second capture offers a paid doctrine level; insufficient funds and repeat claims cannot spend supplies',()=>{
 const s=make();fightPlays(s,'ground');const first=s.sites.road.award.choices[0];chooseFind(s,'road',first);
 dispatchCards(s,'depot');startFront(s);fightPlays(s,'ground');const legend=nextLegend(s);
 assert.ok(s.sites.depot.award.choices.includes(legend));assert.ok(s.sites.depot.award.choices.some(k=>k!==legend));
 const poor=unpack(pack(s)).state;poor.supply=0;const snap=pack(poor);assert.throws(()=>chooseFind(poor,'depot',legend));assert.equal(pack(poor),snap);
 const bank=s.supply;chooseFind(s,'depot',legend);assert.equal(s.supply,bank-2);assert.throws(()=>chooseFind(s,'depot',legend));
 dispatchCards(s,'road');startFront(s);withdrawRun(s);assert.deepEqual(s.gear,[]);assert.ok(s.career.flags.includes('depot'));
});
test('radio armor wears down on a hit, survives backup and withdrawal, and older active bosses retain their armor rule',()=>{
 const s=make([],'battery'),b=s.battle,t=b.units.find(u=>u.id===b.front.caller);
 b.cards.hand=['volley'];playFront(s,'volley','mercer',t.id);assert.equal(s.sites.battery.radioArmor,6);
 assert.equal(unpack(pack(s)).state.sites.battery.radioArmor,6);withdrawRun(s);assert.equal(s.sites.battery.radioArmor,6);
 const old=make([],'battery');delete old.sites.battery.radioArmor;delete old.sites.battery.radioCrew;
 old.battle.cards.hand=['volley'];assert.equal(frontCard(old,'volley','mercer',old.battle.front.caller).armor,2);
});
