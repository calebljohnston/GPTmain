import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,decode} from './save.mjs';
import {issuedDice,dieFaces,dieBases,recipeFits} from './roll-catalog.mjs';
import {startCompany,rollStart,rollPreview,rollKeep,rollAgain,rollCommit,rollBuy,rollMarch,damageLine,depotWeapon} from './roll-rules.mjs';
import {sideChange} from './die-workshop.mjs';

const make=(seed=18,training={},bases)=>startCompany(blank().hq,0,seed,training,bases);
function restore(run){
  const profile=blank();profile.diceRun=run;
  return decode(JSON.stringify(profile))?.diceRun;
}
function lesson(){
  const r=make();
  assert.deepEqual(r.b.slots,['rifle','m1','scout','scout']);
  rollKeep(r,0);rollKeep(r,1);rollAgain(r);
  assert.deepEqual(r.b.slots,['rifle','m1','mark','scout']);
  return r;
}
test('every die lands on one of its own six physical sides and held sides survive resume',()=>{
  const seen=issuedDice.map(()=>new Set());
  const bases=['support','works','arms','line','signals'];
  for(let seed=1;seed<=120;seed++){
    const r=make(Math.imul(seed,0x9e3779b1)>>>0,{slot:1,reroll:1},bases);rollKeep(r,1);rollKeep(r,3);
    const resumed=restore(r),before=[...r.b.sides];rollAgain(r);rollAgain(resumed);
    assert.deepEqual(r.b,resumed.b);assert.equal(r.b.sides[1],before[1]);assert.equal(r.b.sides[3],before[3]);
    r.b.sides.forEach((side,i)=>{seen[i].add(side);assert.equal(r.b.slots[i],dieBases[bases[i]].faces[side]);});
  }
  assert.ok(seen.every(set=>set.size===6));
});
test('stored symbols must match the numbered sides of the same die',()=>{
  const r=make();r.b.slots[0]='mark';assert.ok(r.deck.includes('mark'));assert.equal(restore(r),undefined);
  assert.throws(()=>make(11,{},['line']));
});
test('guided reroll deals 11 ×1.5 = 16, captures and records the same preview',()=>{
  const r=lesson(),p=rollPreview(r);assert.equal(damageLine(p),'11 ×1.5 → 16 damage');
  assert.equal(p.endDef,0);assert.equal(p.losses,0);assert.equal(rollCommit(r).hits,p.hits);
  assert.equal(r.phase,'shop');assert.deepEqual(restore(r).report.damage,p.damage);
});
test('active flat set damage precedes both multipliers and boss protection',()=>{
  const r=make();let p=rollPreview(r,['rifle','m1','mark','rifle']);assert.equal(damageLine(p),'(13 + 1) ×1.5 → 21 damage');
  r.sector=4;r.b.boss=true;r.b.turn=1;
  p=rollPreview(r,['rifle','scout','m1','mark','colors']);
  assert.deepEqual(p.damage,{base:17,flat:0,called:1.5,colors:1.25,blocked:3});assert.equal(p.hits,28);
  assert.equal(rollPreview(r,['m1','m1','mark','colors']).hits,0);
});
test('refitting one face charges once, preserves the other 23 sides and reloads',()=>{
  const r=lesson();rollCommit(r);r.supply=12;
  const offer=r.offers[2],before=[...r.deck],i=6+dieFaces(r,1).findIndex(id=>id!==offer.id);
  assert.equal(rollBuy(r,2),false);assert.equal(rollBuy(r,2,-1),false);assert.equal(r.supply,12);
  assert.match(sideChange(r,i,offer.id),/\/6 → \d\/6/);
  assert.ok(rollBuy(r,2,i));assert.equal(rollBuy(r,2,i),false);before[i]=offer.id;
  const saved=restore(r);assert.deepEqual(saved.deck,before);assert.equal(saved.supply,12-offer.price);
  assert.ok(rollMarch(saved));assert.ok(restore(saved));
});
test('named combinations need three distinct dice and depot bonuses use carried weapons',()=>{
  const r=make(12,{},Array(4).fill('signals'));assert.equal(depotWeapon(r),null);
  r.deck[0]='rifle';r.deck[1]='m1';
  assert.equal(recipeFits(r,['rifle','m1','mark']),false);r.deck[12]='m1';
  assert.equal(recipeFits(r,['rifle','m1','mark']),true);assert.equal(depotWeapon(r),'m1');
});
test('pooled-roster backups keep their own roll and combo rules',()=>{
  const r=rollStart(blank().hq,0,18);const old=restore(r);assert.equal(old.deck.length,10);
  const p=rollPreview(old,['rifle','m1','mark','scout']);assert.equal(p.hits,13);assert.equal(p.damage,undefined);
  rollAgain(r);rollAgain(old);assert.deepEqual(r.b,old.b);
});
