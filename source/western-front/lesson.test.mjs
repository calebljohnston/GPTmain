import test from 'node:test';
import assert from 'node:assert/strict';
import {freshHQ} from './rules.mjs';
import {startMixedCompany,rollPreview,rollKeep,rollAgain,rollCommit} from './roll-rules.mjs';
import {turnDie} from './companies.mjs';
import {lessonSeed,lessonGuide,lessonRecap,startDecision,decisionChoices,decisionGuide,decisionRecap} from './lesson.mjs';

const practice=()=>startMixedCompany(freshHQ(),0,lessonSeed);
const guide=r=>lessonGuide(r,rollPreview(r));

test('guidance follows the live hand, including holds made in another order and a release',()=>{
  const r=practice();
  assert.equal(guide(r).die,0);
  rollKeep(r,3);
  assert.equal(guide(r).key,'hold-number');
  rollKeep(r,1);
  assert.equal(guide(r).key,'release');
  assert.equal(guide(r).die,1);
  rollKeep(r,1);rollKeep(r,0);
  assert.equal(guide(r).action,'reroll');
  rollKeep(r,3);
  assert.deepEqual([guide(r).key,guide(r).die],['hold-troop',3]);
});

test('reroll preserves both held faces and teaches the projected pair payoff',()=>{
  const r=practice();
  assert.equal(r.b.defense,15);assert.equal(r.b.target,8);assert.equal(r.b.enemy.loss,1);
  rollKeep(r,0);rollKeep(r,3);rollAgain(r);
  assert.deepEqual(r.b.slots,['pip4','carbine','pip4','scout']);
  assert.equal(guide(r).key,'choose-effect');
  assert.equal(rollPreview(r).losses,1);
  r.b.power='scout';
  assert.equal(guide(r).key,'choose-effect');
  r.b.power='carbine';
  assert.equal(guide(r).action,'play');
  const recap=lessonRecap(rollCommit(r));
  assert.equal(recap.equation,'Scouts 2 + carbine 3 ×2 = 8 ground');
  assert.match(recap.detail,/no chance to answer/);
});

test('an early play gets the actual enemy response and an actionable retry',()=>{
  const r=practice();
  const report=rollCommit(r),recap=lessonRecap(report);
  assert.equal(report.losses,1);assert.equal(report.endGround,2);
  assert.match(recap.equation,/2 \/ 8 ground · 10 defense left/);
  assert.match(recap.detail,/cost you 1 troop/);
  assert.equal(r.b.turn,2);
});

test('an off-script reroll still points to an available action',()=>{
  for(let mask=0;mask<15;mask++){
    const r=practice();
    for(let i=0;i<4;i++)if(mask&(1<<i))rollKeep(r,i);
    assert.ok(rollAgain(r));
    const p=rollPreview(r),cue=lessonGuide(r,p);
    if(cue.action==='impact')assert.ok(p.choices.length>1);
    else assert.equal(cue.action,'play');
    assert.ok(lessonRecap(rollCommit(r)).detail);
  }
});

test('field decision offers three materially different outcomes using six physical faces',()=>{
  const r=startDecision(6543),snapshot=structuredClone(r),c=decisionChoices(r);
  assert.deepEqual(r.b.slots,['rifle','m1','smoke','scout']);
  assert.deepEqual([c.opening.hits,c.opening.ground,c.opening.losses],[8,5,0]);
  assert.deepEqual([c.winFaces,c.sameFaces,c.lossFaces],[1,2,3]);
  assert.equal(c.paid.win,true);assert.equal(c.paid.ground,10);
  assert.deepEqual(r,snapshot);
  rollCommit(r);
  assert.match(decisionRecap(r,snapshot).detail,/opening roll.*3 starting supply.*turn two with 3 supply/);
});

test('paying for certainty triggers Covered advance and pays the capture bounty',()=>{
  const r=startDecision(271);
  assert.equal(turnDie(r,1),true);
  assert.equal(r.supply,1);assert.equal(decisionGuide(r,rollPreview(r)).action,'play');
  const before=structuredClone(r);rollCommit(r);
  const recap=decisionRecap(r,before);
  assert.match(recap.detail,/Covered advance earned 10 ground.*Spent 2 supply.*paid 4 supply.*shop with 5/);
  assert.match(recap.comparison,/5 ground and zero losses/);
});

test('rerolling the same opening can reach every Garand face and comparison matches actual reply',()=>{
  const actual=new Set();
  for(let i=1;i<=64;i++){
    const r=startDecision(Math.imul(i,0x9e3779b1));[0,2,3].forEach(n=>rollKeep(r,n));
    assert.equal(decisionGuide(r,rollPreview(r)).action,'reroll');
    rollAgain(r);const before=structuredClone(r);
    const p=rollCommit(r),recap=decisionRecap(r,before);
    actual.add(before.b.slots[1]);
    assert.ok(recap.equation.includes(p.losses+' lost'));
    assert.match(recap.detail,/You took the reroll/);
  }
  assert.deepEqual([...actual].sort(),['m1','carbine','rifle','pip4','pip3'].sort());
});
