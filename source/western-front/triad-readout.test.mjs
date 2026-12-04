import assert from 'node:assert/strict';
import test from 'node:test';
import {triAssign,triHold,triNew,triPreview,triRoll,triSides} from './triad-rules.mjs';
import {triDieReadout,triRouteReadout} from './triad-readout.mjs';

function readoutFixture(faces){
  const r=triNew(0);triRoll(r);
  r.dice.forEach((d,i)=>{assert(triSides[i].includes(faces[i]));d.face=faces[i];});
  r.assign=[null,null,null,0,1,'person:0','person:1',null];
  return r;
}
test('every physical face has a visible effect and a full-roll equation, independent of holds',()=>{
  const seen=new Set();
  for(let seed=1;seed<100;seed++){
    const r=triNew(seed);
    assert.equal(triDieReadout(r,1).rows.length,0);
    triRoll(r);
    const p=triPreview(r);
    for(let i=0;i<8;i++){
      const before=JSON.stringify(r),a=triDieReadout(r,i,p);
      seen.add(r.dice[i].face);assert(a.title&&a.badge&&a.summary&&a.detail&&a.formula);
      assert.equal(JSON.stringify(r),before);
      triHold(r,i);assert.deepEqual(triDieReadout(r,i),a);triHold(r,i);
      for(const row of a.rows){
        assert.equal(row.formula,p.soldiers[row.index].formula);
        assert.equal(row.applied,p.soldiers[row.index].appliedDamage);
      }
    }
  }
  assert.deepEqual(seen,new Set(triSides.flat()));
});
test('numbers focus on actual weapon carrier, pair and Called shot resolve with rounding, armor and overkill',()=>{
  const r=readoutFixture(['rifleman','scout','engineer','rifle','carbine','pip4','pip4','precision']);
  triAssign(r,5,'weapon:3');triAssign(r,6,'person:0');
  r.armor=r.position.armor=3;r.enemyTroops=7;
  const number=triDieReadout(r,5),tactic=triDieReadout(r,7);
  assert.match(number.summary,/Service rifle on Rifleman #1/);
  assert.match(number.formula,/3 base \+ 3 weapon \+ 8 pips \+ 1 ground/);
  assert.match(number.formula,/×1.5 mastery ×1.5 pair ×1.5 called shot/);
  assert.match(number.formula,/50 rounded down − 3 armor = 47 damage · 7 reaches the enemy/);
  assert.deepEqual(tactic.rows.map(row=>row.index),[0]);
  assert.match(tactic.summary,/Rifleman #1 fires/);
  const alternate=triRouteReadout(r,3,2);
  assert.match(alternate.summary,/Attack 7 damage/);assert(alternate.rows.some(row=>row.index===0&&row.before===47&&row.change<0));
  assert.deepEqual(alternate.forecast.soldiers.map(s=>s.appliedDamage),[4,3,0]);
});
test('support readouts distinguish available healing and cover from actual healing and reply',()=>{
  const r=readoutFixture(['medic','scout','engineer','automatic','marksman','pip3','pip5','rally']);
  triAssign(r,5,'person:0');triAssign(r,6,'weapon:3');
  let p=triPreview(r),a=triDieReadout(r,0,p);
  assert.match(a.summary,/heals up to 2 troops/);assert.match(a.support,/full strength/);
  r.troops=23;p=triPreview(r);a=triDieReadout(r,7,p);
  assert.equal(p.heal,4);assert.match(a.support,/recovers 4 troops/);assert.match(a.support,/5 total cover blocks 5 of 5/);
  const draft=triRouteReadout(r,6,'unit',p);
  assert.match(draft.detail,/Cover 5 → 3/);assert.match(draft.detail,/Losses 0 → 2/);
  r.enemyTroops=1;assert.match(triDieReadout(r,7).support,/Capture prevents the enemy reply/);
  triAssign(r,5,'unit');const spread=triDieReadout(r,5);
  assert.equal(spread.badge,'+1 each');assert.match(spread.detail,/3 ÷ 2 = 1.5, rounded down to 1/);
});
test('crossfire affects exactly the two equipped people while an inactive Called shot names its activation',()=>{
  const r=readoutFixture(['scout','rifleman','veteran','carbine','mortar','pip2','pip1','crossfire']);
  triAssign(r,3,2);
  const cross=triDieReadout(r,7);
  assert.equal(cross.badge,'×1.25');assert.deepEqual(cross.rows.map(row=>row.index),[1,2]);
  assert.match(cross.summary,/Rifleman #2 and Veteran #3/);
  r.dice[7].face='precision';const inactive=triDieReadout(r,7);
  assert.equal(inactive.badge,'Needs pips');assert.equal(inactive.rows.length,0);
  triAssign(r,5,'weapon:3');const active=triDieReadout(r,7);
  assert.deepEqual(active.rows.map(row=>row.index),[2]);
});
test('routing previews are exact for every target across different real rolls and never move the actual assignments',()=>{
  for(let seed=1;seed<=40;seed++){
    const r=triNew(seed);triRoll(r);
    const before=JSON.stringify(r),p=triPreview(r);
    for(let i=3;i<7;i++)for(const target of (i<5?[0,1,2]:['person:0','person:1','person:2','weapon:3','weapon:4','unit'])){
      const option=triRouteReadout(r,i,target,p),copy=structuredClone(r);
      assert(triAssign(copy,i,target));assert.deepEqual(option.forecast,triPreview(copy));
      for(const row of option.rows)assert.equal(row.damage-row.before,row.change);
    }
    assert.equal(JSON.stringify(r),before);
  }
});
