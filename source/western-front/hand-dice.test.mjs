import {legacyDice} from '../tests/legacy-hand.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {handInit,handHold,handReset,handRandom,handSidesFor,handRoll,handOpeningRoll,handCanRoll,
  handReady,handPattern,handNearPattern,handDiceValid,handFaces} from './hand-dice.mjs';
import {handNewSupply,handCampaignValid} from './hand-combat.mjs';

test('the issued opening uses real sides and spends one ordinary throw',()=>{
  for(let seed=0;seed<24;seed++){
    const run=handNewSupply(seed,['scout','pistol','smoke']);
    const ordinary=structuredClone(run);
    handRoll(ordinary,'both');
    assert(handOpeningRoll(run,true));
    assert.equal(run.rng,ordinary.rng);
    assert.equal(run.rollsUsed,1);
    assert.deepEqual(run.dice.map(d=>d.face),['scout','pistol','smoke','pip2','pip2','pip3','pip4','pip5']);
    for(const [i,die] of run.dice.slice(0,3).entries())assert.equal(handSidesFor(run,i)[die.side],die.face);
    assert(handCampaignValid(run));
    const after=structuredClone(run);
    assert.equal(handOpeningRoll(run,true),false);
    assert.deepEqual(run,after);
  }
});

test('repeat and custom companies keep their naturally rolled first hand',()=>{
  for(const [picks,issued] of [[['scout','pistol','smoke'],false],[['medic','carbine','advance'],true]]){
    const run=handNewSupply(35,picks);
    const ordinary=structuredClone(run);
    handRoll(ordinary,'both');
    assert(handOpeningRoll(run,issued));
    assert.deepEqual(run,ordinary);
  }
});

function numeric(values,extra=false){
  const r=handInit(42);r.upgrades={fieldSix:extra};
  if(values.length===5)legacyDice(r);
  handRoll(r,'both');
  r.dice[2].face=extra?'pip6':values.length===5?'smoke':'precision';
  if(values.length===5)r.dice.pop(); // A held hand from the previous edition.
  values.forEach((v,i)=>{r.dice[3+i].face='pip'+v;});
  return r;
}
test('either hand can open; the second group remains blank and the first set is preserved',()=>{
  for(const group of ['action','numbers']){
    const r=handInit(65),copy=structuredClone(r);
    assert(handDiceValid(r));assert(!handReady(r));assert.equal(handPattern(r),null);
    assert.equal(handHold(r,3),false);assert.equal(handRoll(r,'invalid'),false);assert.deepEqual(r,copy);
    assert(handRoll(r,group));assert.equal(r.rollsUsed,1);assert(!handReady(r));assert(handDiceValid(r));
    const shown=r.dice.map((d,i)=>d.face===null?null:i).filter(i=>i!==null);
    assert.deepEqual(shown,group==='action'?[0,1,2]:[3,4,5,6,7,8]);
    const snap=JSON.parse(JSON.stringify(r));const other=group==='action'?'numbers':'action';
    assert(handRoll(r,other));assert(handReady(r));assert.equal(r.rollsUsed,2);
    assert.deepEqual(shown.map(i=>r.dice[i]),shown.map(i=>snap.dice[i]));
    assert(handRoll(snap,other));assert.deepEqual(snap,r);
  }
});
test('every roll keeps held and out-of-group dice and draws once per loose requested die',()=>{
  const opening=handInit(1);
  assert(handRoll(opening,'both'));
  const slots={action:[0,1,2],numbers:[3,4,5,6,7,8],both:[0,1,2,3,4,5,6,7,8]};
  for(const [group,indices] of Object.entries(slots)){
    for(let mask=0;mask<512;mask++){
      const run=structuredClone(opening);
      for(let i=0;i<run.dice.length;i++)if(mask&(1<<i))assert(handHold(run,i));
      const expected=structuredClone(run);
      const loose=indices.filter(i=>!expected.dice[i].held);
      for(const i of loose){
        const sides=handSidesFor(expected,i);
        expected.dice[i].face=sides[Math.floor(handRandom(expected)*sides.length)];
      }
      if(loose.length)expected.rollsUsed++;
      assert.equal(handCanRoll(run,group),loose.length>0);
      assert.equal(handRoll(run,group),loose.length>0);
      assert.deepEqual(run,expected);
    }
  }
});
test('the last throw cannot strand an unopened group and an exhausted budget consumes nothing',()=>{
  for(const group of ['action','numbers']){
    const r=handInit(60);
    for(let i=0;i<2;i++)assert(handRoll(r,group));
    assert(handDiceValid(r));const before=JSON.stringify(r);
    assert(!handCanRoll(r,group));assert(!handRoll(r,group));assert.equal(JSON.stringify(r),before);
    assert(handCanRoll(r,'both'));const other=group==='action'?'numbers':'action';
    assert(handRoll(r,other));assert(handReady(r));assert.equal(r.rollsUsed,3);assert(handDiceValid(r));
    const exhausted=JSON.stringify(r);
    assert(!handRoll(r,'both'));assert(!handHold(r,0));assert.equal(JSON.stringify(r),exhausted);
  }
});
test('seeded rerolls resume exactly and a fresh turn spends no RNG or hidden throw',()=>{
  const r={...handInit(33),phase:'battle',troops:17,upgrades:{fieldSix:true}};
  handRoll(r,'numbers');handHold(r,4);const restored=JSON.parse(JSON.stringify(r));
  handRoll(r,'action');handRoll(restored,'action');assert.deepEqual(r,restored);
  const rng=r.rng;handReset(r);assert.equal(r.rng,rng);assert.equal(r.troops,17);
  assert.equal(r.rollsUsed,0);assert(r.dice.every(d=>!d.held&&d.face===null));assert(handDiceValid(r));
  r.phase='reward';assert(!handRoll(r,'both'));assert(!handCanRoll(r,'action'));assert(!handHold(r,0));
});
test('each of the 7,776 ordinary physical number outcomes lands in its exact strongest category',()=>{
  const r=numeric([1,1,1,1,1]),counts={};
  for(let id=0;id<6**5;id++){
    for(let i=0;i<5;i++)r.dice[3+i].face='pip'+(1+Math.floor(id/(6**i))%6);
    const p=handPattern(r);
    counts[p.key]=(counts[p.key]||0)+1;
    assert.equal(p.sum,p.values.reduce((a,b)=>a+b));
    assert.equal(p.matchedSum,p.slots.reduce((sum,i)=>sum+handFaces[r.dice[i].face].value,0));
    assert.deepEqual(p.numberSlots,[3,4,5,6,7]);assert(!p.usedAction);
  }
  assert.deepEqual(counts,{five:6,largeStraight:240,quads:150,fullHouse:300,smallStraight:960,triple:1200,twoPair:1800,pair:2880,chance:240});
});
test('a straight ignores physical order and duplicate faces while each other pattern highlights its actual slots',()=>{
  for(const [nums,key,slots] of [
    [[3,5,3,4,2],'smallStraight',[3,4,6,7]],[[2,1,5,4,3],'largeStraight',[3,4,5,6,7]],
    [[1,3,5,1,3],'twoPair',[3,4,6,7]],[[1,3,1,1,3],'fullHouse',[3,4,5,6,7]],
    [[6,1,6,6,6],'quads',[3,5,6,7]],[[3,3,3,3,3],'five',[3,4,5,6,7]]
  ]){
    const p=handPattern(numeric(nums));assert.equal(p.key,key);assert.deepEqual(p.slots,slots);
  }
});
test('a field six displaces one physical action side and substitutes only for a strictly stronger five-die pattern',()=>{
  const r=numeric([6,2,6,6,6],true),p=handPattern(r);
  assert.equal(r.dice[2].kind,'tactic');assert.equal(handSidesFor(r,2).length,6);
  assert.deepEqual(handSidesFor(r,2),['smoke','advance','crossfire','flank','rally','pip6']);
  assert.equal(p.key,'five');assert.equal(p.sum,30);assert.equal(p.replacedSlot,4);
  assert.deepEqual(p.slots,[2,3,5,6,7]);assert.equal(new Set(p.numberSlots).size,5);
  assert(handDiceValid(JSON.parse(JSON.stringify(r))));const noUpgrade=structuredClone(r);delete noUpgrade.upgrades.fieldSix;assert(!handDiceValid(noUpgrade));
  const tied=handPattern(numeric([1,2,3,4,5],true));assert.equal(tied.key,'largeStraight');
  assert.equal(tied.usedAction,false);assert.equal(tied.sum,15);
  const bestSum=handPattern(numeric([1,2,3,5,6],true));assert.equal(bestSum.key,'pair');assert.equal(bestSum.replacedSlot,3);
  r.dice.slice(3).forEach(d=>{d.face=null;});assert.equal(handPattern(r),null);assert.equal(handReady(r),false);
});
test('a single-loose-die hint truthfully advertises every named numeric face, including upgraded hands',()=>{
  let examined=0;
  for(let seed=1;seed<90;seed++)for(const swapped of [false,true]){
    const r=handInit(seed);r.upgrades={fieldSix:swapped};handRoll(r,'both');
    if(swapped)r.dice[2].face='pip6';
    const before=JSON.stringify(r),score=handPattern(r);
    const hint=handNearPattern(r);assert.equal(JSON.stringify(r),before);
    if(!hint)continue;
    assert(hint.multiplier>score.multiplier);assert(!hint.keep.includes(hint.slot));assert.equal(hint.keep.length,5);
    for(const face of hint.faces){
      const copy=structuredClone(r);copy.dice[hint.slot].face='pip'+face;assert.equal(handPattern(copy).key,hint.key);examined++;
    }
    r.rollsUsed=3;assert.equal(handNearPattern(r),null);
  }
  assert(examined>200);
});
test('malformed mixed groups, foreign faces and impossible hand budgets are rejected',()=>{
  const r=handInit(4);handRoll(r,'numbers');assert(handDiceValid(r));
  for(const mutate of [a=>{a.dice[4].face=null},a=>{a.dice[3].face='rifleman'},a=>{a.dice[1].held=true},
    a=>{a.rollsUsed=5},a=>{a.rollsUsed=0},a=>{a.rng=0},a=>{a.dice[5].kind='person'}]){
    const copy=structuredClone(r);mutate(copy);assert(!handDiceValid(copy));
  }
});

test('every six-die hand scores its strongest five and counts only those pips',()=>{
  const r=numeric([1,1,1,1,1,1]);
  let yahtzees=0;
  for(let id=0;id<6**6;id++){
    const values=Array.from({length:6},(_,i)=>1+Math.floor(id/6**i)%6);
    values.forEach((v,i)=>{r.dice[i+3].face='pip'+v;});
    const score=handPattern(r);
    const expected=values.map((_,i)=>handPattern(numeric(values.filter((_,j)=>i!==j))))
      .sort((a,b)=>b.multiplier-a.multiplier||b.sum-a.sum)[0];
    assert.equal(score.key,expected.key);assert.equal(score.sum,expected.sum);
    assert.equal(new Set(score.numberSlots).size,5);
    assert.deepEqual(score.values,score.numberSlots.map(slot=>values[slot-3]));
    if(score.key==='five')yahtzees++;
  }
  assert.equal(yahtzees,186);
});
test('the bonus action six must beat all six physical number dice to count',()=>{
  assert.equal(handPattern(numeric([1,2,3,4,5,6],true)).usedAction,false);
  const p=handPattern(numeric([6,2,6,1,6,6],true));
  assert.equal(p.key,'five');assert.equal(p.usedAction,true);assert.equal(p.sum,30);
  assert(p.numberSlots.includes(8));assert(p.numberSlots.includes(2));
});
