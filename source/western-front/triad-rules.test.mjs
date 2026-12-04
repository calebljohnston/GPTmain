import assert from 'node:assert/strict';
import test from 'node:test';
import {triNew,triRoll,triHold,triAssign,triPreview,triAttack,triAdvance,triValid,triSides,triFaces,triPositions} from './triad-rules.mjs';

function withFaces(faces){
  const r=triNew(42);
  triRoll(r);
  faces.forEach((face,i)=>{
    assert(triSides[i].includes(face));
    r.dice[i].face=face;
  });
  r.assign=[null,null,null,0,1,'person:0','person:1',null];
  return r;
}
const focusFaces=['rifleman','scout','engineer','rifle','carbine','pip4','pip4','precision'];
function forecastAndCommit(r){
  const before=JSON.stringify(r),p=triPreview(r);
  assert.equal(JSON.stringify(r),before);
  assert.deepEqual(triAttack(r),p);
  assert.equal(r.enemyTroops,p.endEnemyTroops);
  assert.equal(r.troops,p.endTroops);
  assert.equal(r.ground,p.endGround);
  assert(triValid(JSON.parse(JSON.stringify(r))));
  return p;
}

test('eight physical dice, an empty opening, five manual throws, and no action on an empty set',()=>{
  const r=triNew(0),copy=triNew(0),start=JSON.stringify(r);
  assert.equal(triValid(r),true);
  assert.deepEqual(r.dice.map(d=>d.kind),['person','person','person','weapon','weapon','number','number','tactic']);
  assert.equal(triAttack(r),null);assert.equal(triHold(r,0),false);assert.equal(triAssign(r,5,'unit'),false);
  assert.equal(JSON.stringify(r),start);
  for(let i=0;i<5;i++){
    assert(triRoll(r));assert(triRoll(copy));assert.deepEqual(r,copy);
    assert.equal(r.rollsUsed,i+1);assert(triValid(r));
    assert(r.dice.every((d,slot)=>triSides[slot].includes(d.face)&&triFaces[d.face].kind===d.kind));
  }
  const used=JSON.stringify(r);
  assert.equal(triRoll(r),false);assert.equal(JSON.stringify(r),used);
  assert.deepEqual(triNew(0xffffffff),JSON.parse(JSON.stringify(triNew(0xffffffff))));
});

test('locking and reassigning consume no randomness; held people and their equipment survive a save and reroll',()=>{
  const r=triNew(23);triRoll(r);
  for(let i=0;i<8;i++)triHold(r,i);
  const rng=r.rng,rolled=r.rollsUsed,locked=r.dice.map(d=>d.face);
  assert.equal(triRoll(r),false);assert.equal(r.rng,rng);assert.equal(r.rollsUsed,rolled);
  triHold(r,7);
  const prev=r.assign.slice();
  assert(triAssign(r,3,prev[4]));assert.equal(r.assign[4],prev[3]);
  assert(triAssign(r,5,'weapon:3'));assert(triAssign(r,6,'unit'));
  for(const [slot,target] of [[3,3],[4,'person:0'],[6,'weapon:1'],[0,'unit'],[7,2]])assert.equal(triAssign(r,slot,target),false);
  const assignments=r.assign.slice(),restored=JSON.parse(JSON.stringify(r));
  assert(triValid(restored));assert(triRoll(r));assert(triRoll(restored));
  assert.deepEqual(r,restored);assert.deepEqual(r.assign,assignments);
  assert.deepEqual(r.dice.slice(0,7).map(d=>d.face),locked.slice(0,7));
});

test('person and issued-weapon pips focus on their actual owner; matching pips, mastery and tactic multiply before armor',()=>{
  const r=withFaces(focusFaces);
  r.enemyTroops=r.maxEnemyTroops=r.position.enemy=100;
  r.armor=r.position.armor=3;
  triAssign(r,5,'weapon:3');triAssign(r,6,'person:0');
  const p=triPreview(r),line=p.soldiers[0];
  assert.equal(p.endGround,2);assert.equal(line.footing,1);
  assert.deepEqual(line.multipliers.map(m=>m.name),['Weapon mastery','Matched numbers','Called shot']);
  assert.equal(line.base,3);assert.equal(line.weaponDamage,3);assert.equal(line.pips,8);
  assert.equal(line.damage,47);assert.equal(line.blocked,3);
  assert.match(line.formula,/rounded down/);
  assert.equal(p.soldiers[2].bypass,1);
  const moved=structuredClone(r);triAssign(moved,3,2);
  const changed=triPreview(moved);
  assert.equal(changed.soldiers[2].pips,4);
  assert.equal(changed.soldiers[0].pips,4);
  assert(!changed.soldiers[0].multipliers.some(m=>m.name==='Matched numbers'));
  const actual=forecastAndCommit(r);
  assert.equal(r.phase,'battle');assert.equal(r.turn,2);assert.equal(r.rollsUsed,0);
  assert(r.dice.every(d=>d.face===null&&!d.held));
  assert.equal(actual.soldiers.reduce((sum,s)=>sum+s.appliedDamage,0),actual.damage);
});

test('unit rounding applies to each die individually and a role and weapon target earn different effects',()=>{
  const r=withFaces(['scout','medic','engineer','automatic','mortar','pip3','pip5','smoke']);
  triAssign(r,5,'unit');triAssign(r,6,'unit');
  let p=triPreview(r);
  assert.deepEqual(p.soldiers.map(s=>s.sharedBonus),[3,3,3]);
  assert(p.soldiers.every(s=>s.pips===0));assert.equal(p.losses,0);
  r.troops=20;triAssign(r,5,'person:1');triAssign(r,6,'weapon:3');
  p=triPreview(r);
  assert.equal(p.heal,2);assert.equal(p.cover,7);
  triAssign(r,6,'person:0');
  const personal=triPreview(r);
  assert.equal(personal.cover,p.cover-2);assert.equal(personal.groundGain,p.groundGain+1);
});

test('ground changes weapons before the volley; flank and launcher bypass armor; only eliminating enemies captures',()=>{
  const r=withFaces(['scout','scout','veteran','bazooka','marksman','pip1','pip1','flank']);
  r.position.armor=r.armor=4;r.position.range=4;
  r.ground=0;r.enemyTroops=r.maxEnemyTroops=r.position.enemy=100;
  triAssign(r,5,'unit');triAssign(r,6,'unit');
  let p=triPreview(r);assert.equal(p.endGround,3);assert.equal(p.goodGround,false);
  assert.equal(p.soldiers[0].bypass,4);assert.equal(p.soldiers[1].blocked,4);
  r.ground=3;p=forecastAndCommit(r);
  assert.equal(p.endGround,6);assert.equal(p.win,false);assert.equal(p.blocked,0);assert(r.enemyTroops>0);
  assert.equal(r.phase,'battle');assert.equal(r.ground,6);
});

test('victory cancels the reply, capped damage matches the enemy meter, and the earned choice starts an empty position',()=>{
  const r=withFaces(focusFaces);
  r.enemyTroops=2;r.troops=1;
  const p=forecastAndCommit(r);
  assert(p.win);assert.equal(p.damage,2);assert.equal(p.losses,0);
  assert.equal(p.soldiers[0].appliedDamage,2);assert(p.soldiers.slice(1).every(s=>s.appliedDamage===0));
  assert.equal(r.phase,'reward');const reward=JSON.stringify(r);
  assert.equal(triAdvance(r,'invented'),false);assert.equal(JSON.stringify(r),reward);
  assert(triAdvance(r,'recruit'));assert.equal(r.maxTroops,30);assert.equal(r.troops,8);
  assert.equal(r.step,1);assert.equal(r.enemyTroops,triPositions[1].enemy);assert.equal(r.turn,1);
  assert.equal(r.rollsUsed,0);assert(r.dice.every(d=>d.face===null));assert(triValid(r));
  assert.equal(triAdvance(r,'recruit'),false);
});

test('defeat ends the campaign and training or scouting only apply on subsequent positions',()=>{
  const loss=withFaces(['rifleman','rifleman','veteran','rifle','carbine','pip1','pip1','precision']);
  loss.troops=1;loss.enemyTroops=loss.maxEnemyTroops=loss.position.enemy=99;
  const p=forecastAndCommit(loss);
  assert(p.defeat);assert.equal(loss.phase,'defeat');assert.equal(triRoll(loss),false);assert.equal(triAttack(loss),null);
  const r=withFaces(focusFaces);
  for(let step=0;step<triPositions.length;step++){
    if(!r.rollsUsed)triRoll(r);
    r.enemyTroops=1;
    const report=forecastAndCommit(r);
    assert(report.win);
    if(step<triPositions.length-1){
      const scoutBefore=r.upgrades.scout;
      const choice=step%2?'training':'scout';
      assert(triAdvance(r,choice));assert.equal(r.ground,scoutBefore+Number(choice==='scout'));assert(triValid(r));
    }
  }
  assert.equal(r.phase,'victory');assert.equal(triAdvance(r,'recruit'),false);
});

test('saved positions retain the balance they started with, and malformed face, assignment or report data is rejected',()=>{
  const r=triNew(54);
  r.position.enemy=r.maxEnemyTroops=r.enemyTroops=61;r.position.threat=8;
  assert(triValid(r));
  for(const mutate of [s=>{s.armor++},s=>{s.dice[0].face='mortar'},s=>{s.assign[3]=s.assign[4]},s=>{s.ground=7},s=>{s.report={}},s=>{s.upgrades.scout=3}]){
    const copy=structuredClone(r);mutate(copy);assert.equal(triValid(copy),false);
  }
  triRoll(r);forecastAndCommit(r);
  const bad=structuredClone(r);bad.report.soldiers[0].appliedDamage=200;assert.equal(triValid(bad),false);
});
