import test from 'node:test';
import assert from 'node:assert/strict';
import {handNew,handAttack,handPreview} from './hand-combat.mjs';
import {handRoll} from './hand-dice.mjs';
import {handSequence,handVolleySequence} from './hand-sequence.mjs';

function rolled(seed,faces){
  const run=handNew(seed);
  handRoll(run,'both');
  faces?.forEach((face,i)=>{run.dice[i].face=face;});
  return run;
}
const sumMs=steps=>steps.reduce((sum,s)=>sum+s.ms,0);

test('Spotter and Scope score separately and Aim counts once, then a linked three settles armor and health at different beats',()=>{
  const run=rolled(6);
  const state=structuredClone(run);
  assert.deepEqual(handSequence(handPreview(run)),[]);
  assert.deepEqual(run,state);
  const report=handAttack(run),saved=JSON.stringify(report),steps=handSequence(report);
  assert.deepEqual(steps.map(s=>s.kind),['special','special','special','link','numbers','multiply','armor','health','enemy-roll','reply']);
  assert.deepEqual(steps.slice(0,2).map(s=>s.basePoints),[10,20]);
  assert.deepEqual(steps[0].slots,[1,2]);
  assert.match(steps[1].detail,/Aim already active/);
  assert.equal(steps[2].ground,2);
  assert.deepEqual(steps[3].slots,[1,6,7,8]);
  assert.equal(steps[5].attackPoints,35);
  assert.equal(steps[6].armor,13.5);
  assert.equal(steps[6].enemyHP,undefined);
  assert.equal(steps[7].enemyHP,770);
  assert.equal(steps[9].troops,22);
  assert.equal(JSON.stringify(report),saved);
  assert.deepEqual(steps,handSequence(report));
  assert(sumMs(steps)>=6000&&sumMs(steps)<=9000);
});

test('a grounded range bonus appears after the move and base links precede multiplication',()=>{
  const run=rolled(993,['advance','rifle','engineer','pip1','pip2','pip2','pip4','pip6','pip6']);
  run.ground=2;
  const r=handAttack(run),s=handSequence(r);
  const move=s.findIndex(b=>b.ground===r.attackGround);
  const range=s.findIndex(b=>b.title.includes('Rifle range'));
  assert(move>=0&&range>move&&range<s.findIndex(b=>b.kind==='multiply'));
  assert.deepEqual(s[range].slots,[1]);

  const pair=rolled(607,['rifleman','rifle','precision','pip1','pip2','pip2','pip4','pip5','pip6']);
  const r2=handAttack(pair),steps=handSequence(r2);
  assert.equal(r2.pattern.key,'pair');
  const link=steps.findIndex(b=>b.kind==='link'&&b.title==='Service rifle + Pair');
  assert(link>=0&&link<steps.findIndex(b=>b.kind==='multiply'));
  assert.deepEqual(steps[link].slots,[1,...r2.pattern.slots]);
  assert.equal(steps[link].basePoints,r2.base*10);
  assert.equal(steps.find(b=>b.kind==='multiply').attackPoints,Math.round(r2.rolledDamage*10));
});

test('unstaffed weapons resolve at zero and an all-tactic hand can still move and shield',()=>{
  const dud=rolled(334,['mortar','bazooka','marksman']);
  const s=handSequence(handAttack(dud));
  assert.equal(s.filter(b=>b.kind==='special').length,3);
  assert(s.slice(0,3).every(b=>b.basePoints===0&&b.detail.includes('0 damage')));
  assert.equal(s.find(b=>b.kind==='multiply').attackPoints,0);
  assert(!s.some(b=>['armor','health'].includes(b.kind)));
  const utility=rolled(63,['advance','smoke','flank']);
  const report=handAttack(utility),steps=handSequence(report);
  assert.equal(steps.filter(b=>b.ground!=null).at(-1).ground,report.endGround);
  assert.equal(steps.filter(b=>b.cover!=null).at(-1).cover,report.cover);
  assert.equal(steps.find(b=>b.kind==='reply').troops,report.endTroops);
});

test('recovery and a blocked reply spend separate beats on the correct side',()=>{
  const r=rolled(61,['medic','smoke','engineer']);
  r.report={losses:2};
  r.troops-=2;
  const report=handAttack(r),s=handSequence(report);
  assert(report.heal&&report.blockedHits);
  const recovery=s.find(b=>b.kind==='recover');
  assert.equal(recovery.troops,report.beforeTroops+1);
  const lastRecovery=s.filter(b=>b.target==='troops'&&['recover','link'].includes(b.kind)).at(-1);
  assert.equal(lastRecovery.troops,report.beforeTroops+report.heal);
  assert.equal(recovery.target,'troops');
  const roll=s.findIndex(b=>b.kind==='enemy-roll'), block=s[roll+1], reply=s[roll+2];
  assert.equal(block.kind,'block');assert.equal(block.target,'cover');
  assert.equal(block.hitsLeft,report.enemyHits-report.blockedHits);
  assert.equal(reply.kind,'reply');assert.equal(reply.troops,report.endTroops);
});

test('Hunter damage and ordinary damage never subtract the same health twice, and zero health cancels the reply',()=>{
  const r=rolled(88,['rally','spotter','marksman','pip1','pip1','pip2','pip4','pip5','pip6']);
  r.specialty='hunter';r.turn=7;r.enemyHP=29;r.armor=0;
  const report=handAttack(r),s=handSequence(report);
  assert.equal(report.pattern.key,'pair');
  assert.equal(report.directBonus,2.9);
  assert.equal(s.find(b=>b.kind==='hunter').enemyHP,0);
  assert(!s.some(b=>b.kind==='health'||b.kind==='enemy-roll'||b.kind==='reply'));
  assert.equal(s.at(-1).kind,'capture');
});

test('2,000 independent attack sequences end with the committed score and board totals',()=>{
  for(let seed=1;seed<=2000;seed++){
    const run=rolled(seed);
    run.troops=1+seed%run.maxTroops;run.ground=seed%7;
    run.enemyHP=1+seed%run.maxEnemyHP;run.armor=(seed%141)/10;
    if(seed%3===0)run.turn=run.position.surgeEvery;
    const r=handAttack(run),steps=handSequence(r);
    const shots=handVolleySequence(r).filter(b=>b.kind==='shot');
    const points=Math.round((r.rolledDamage+(r.directBonus||0))*10);
    assert.equal(shots.length,Math.ceil(points/10));
    assert.deepEqual(shots.map(b=>b.points),shots.map((_,i)=>Math.min(10,points-10*i)));
    assert.equal(shots.reduce((n,s)=>n+s.absorbed,0),Math.round(r.armorSpent*10));
    assert.equal(shots.reduce((n,s)=>n+s.hpLoss,0),r.beforeEnemyHP-r.afterEnemyHP);
    const board=Object.assign({armor:r.beforeArmor,enemyHP:r.beforeEnemyHP,ground:r.beforeGround,troops:r.beforeTroops,cover:0},...steps);
    assert.deepEqual([board.armor,board.enemyHP,board.ground,board.troops,board.cover,board.attackPoints],
      [r.endArmor,r.afterEnemyHP,r.endGround,r.endTroops,r.cover,Math.round(r.rolledDamage*10)],'seed '+seed);
    assert(steps.every(s=>s.title&&s.detail&&s.target&&s.ms>0&&s.slots.every(i=>i>=0&&i<9)));
  }
});
