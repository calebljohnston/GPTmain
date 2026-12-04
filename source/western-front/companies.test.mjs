import test from 'node:test';
import assert from 'node:assert/strict';
import {companies,openingPairOdds,holdOdds,nextDifferentSide,viableCompany,turnDie} from './companies.mjs';
import {startFieldCompany,startMixedCompany,rollPreview,rollCommit,rollKeep,rollAgain,rollMarch,previewTurn} from './roll-rules.mjs';
import {blank,decode} from './save.mjs';
const start=(c='infantry')=>startFieldCompany(blank().hq,0,1018237009,{},c);
test('Companies offer a valid starting route, reject impossible rosters, and preserve earlier runs',()=>{
  for(const [id,c] of Object.entries(companies)){
    assert(viableCompany(c.bases.slice(0,4)));
    const run=start(id);assert.equal(run.company,id);assert.equal(run.deck.length,24);
    assert.equal(decode(JSON.stringify({...blank(),diceRun:run})).diceRun.company,id);
  }
  assert.throws(()=>startFieldCompany(blank().hq,0,2,{},'patrol',['signals','signals','numbers','signals']));
  const old=startMixedCompany(blank().hq,0,2);assert(!turnDie(old,0));assert(decode(JSON.stringify({...blank(),diceRun:old})));
});
test('Each specialty rewards a different commit decision and its displayed payoff is real',()=>{
  const r=start(),faces=['rifle','scout','m1','carbine'];
  assert.equal(rollPreview(r,faces).specialty.hits,4);
  assert.equal(rollPreview(r,['rifle','scout','m1','smoke']).specialty.hits,1);
  assert.equal(rollPreview(r,['rifle','m1','mark','pip4']).specialty,undefined);
  assert.equal(rollPreview(start('patrol'),['scout','pip3','pip4','m1']).specialty.ground,3);
  assert.equal(rollPreview(start('patrol'),['scout','pip4','pip4','m1']).specialty.ground,5);
  const aid=start('aid');aid.troops-=4;
  assert.equal(rollPreview(aid,['sapper','pip3','pip6','smoke']).specialty.heal,1);
  assert.equal(rollPreview(aid,['medic','smoke','pip3','pip6']).specialty.heal,2);
  aid.b.rollNumber=2;assert.equal(rollPreview(aid,['sapper','smoke','pip3','pip6']).specialty,undefined);
});
test('A paid turn preserves RNG, charges once per position, and survives closing the game',()=>{
  const r=start(),initial=structuredClone(r),p=previewTurn(r,0);
  assert(p);assert.deepEqual(r,initial);
  const next=nextDifferentSide(r,0);assert(turnDie(r,0));r.b.power=p.impact?.key||'high';
  assert.equal(r.b.slots[0],next.id);assert.equal(r.b.sides[0],next.side);assert(r.b.held[0]);
  assert.equal(r.rng,initial.rng);assert.equal(r.supply,initial.supply-2);assert(!turnDie(r,1));
  const saved=decode(JSON.stringify({...blank(),diceRun:r})).diceRun;
  assert(saved.b.turned);assert.deepEqual(rollPreview(saved),p);assert(!turnDie(saved,2));
  rollAgain(saved);assert.equal(saved.b.slots[0],next.id);assert(!turnDie(saved,2));
  const before=structuredClone(saved);saved.b.def=1;rollCommit(saved);
  if(saved.phase==='shop'){assert(rollMarch(saved));assert(!saved.b.turned);}
  before.supply=1;delete before.b.turned;assert(!turnDie(before,2));
});
test('Pair odds reflect the printed faces and the remaining loose dice',()=>{
  const r=start(),deck=r.deck;
  let pair=0;
  for(let i=0;i<1296;i++){
    let n=i;const pips=[];
    for(let j=0;j<4;j++){const id=deck[6*j+n%6];n=Math.floor(n/6);if(id.startsWith('pip'))pips.push(id);}
    if(pips.length!==new Set(pips).size)pair++;
  }
  assert.equal(openingPairOdds(deck),Math.round(100*pair/1296));
  rollKeep(r,0);assert.equal(holdOdds(r),'42% for another 4');
  const before=openingPairOdds(deck);const after=deck.slice();after[17]='pip4';assert(openingPairOdds(after)>before);
});
