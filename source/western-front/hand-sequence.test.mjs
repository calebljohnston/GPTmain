import test from 'node:test';
import assert from 'node:assert/strict';
import {handNew,handNewCompany,handNewSupply,handAttack,handPreview} from './hand-combat.mjs';
import {handOpeningRoll,handRoll} from './hand-dice.mjs';
import {handSequence,handVolleySequence} from './hand-sequence.mjs';
import {handFieldReceipt} from './hand-field.mjs';

function rolled(seed,faces){
  const run=handNew(seed);
  handRoll(run,'both');
  faces?.forEach((face,i)=>{run.dice[i].face=face;});
  return run;
}
const sumMs=steps=>steps.reduce((sum,s)=>sum+s.ms,0);

test('silencing the bridge shows surviving defenders without a return volley or capture',()=>{
  const run=handNewCompany(17,['scout','pistol','smoke']);
  handOpeningRoll(run,true);
  const receipt=handAttack(run);
  const report={...receipt,bridgeInterrupted:true,pressure:{...receipt.pressure,dice:0},
    enemyDice:[],enemyHits:0,blockedHits:0,losses:0,endTroops:receipt.beforeTroops+receipt.heal};
  assert(report.remainingEnemies>0&&!report.win);
  const steps=handVolleySequence(report),end=steps.at(-1);
  assert.equal(end.kind,'interrupt');
  assert.equal(end.title,'Bridge guns silenced');
  assert(end.detail.includes(report.afterEnemyHP+' enemy health remains'));
  assert.equal(end.troops,report.endTroops);
  assert(!steps.some(s=>['enemy-roll','reply','block','capture'].includes(s.kind)));
  const summary=handFieldReceipt(report);
  assert(summary.includes('Bridge guns silenced')&&summary.includes(report.afterEnemyHP+' enemy health remains'));
  assert(!summary.includes('hfReplyDice')&&!summary.includes('cleared'));
});

test('a company volley names the source of cover, shows each hit and presents the entire reply together',()=>{
  const run=handNewCompany(17,['scout','pistol','smoke']);
  handOpeningRoll(run,true);
  const report=handAttack(run),original=structuredClone(report),steps=handVolleySequence(report);
  assert.deepEqual(report,original);
  assert.equal(steps[0].title,'Scout + Pistol');
  assert.equal(steps[0].ground,report.attackGround);
  assert.match(steps.find(s=>s.kind==='cover').detail,/Firing early \+2/);
  assert(!steps.some(s=>s.detail.includes('Forward scouts')));
  assert.deepEqual(steps.filter(s=>s.kind==='shot').map(s=>s.points),[10,10,10,10]);
  assert.equal(steps.filter(s=>s.kind==='enemy-roll').length,1);
  assert.equal(steps.at(-1).troops,report.endTroops);
  assert(sumMs(steps)<5500);
  assert.deepEqual(steps,handVolleySequence(original));
});

test('short volleys stop at the last effective point and retain scorecard effects',()=>{
  const run=handNewCompany(12,['scout','pistol','smoke']);
  run.enemyHP=27;
  run.scorecard={pages:0,banked:0,selected:null,last:null,boxes:{
    upper1:3,upper2:6,upper3:9,upper4:12,upper5:15,upper6:18,
    triple:0,quads:0,fullHouse:25,smallStraight:30,largeStraight:40,five:50
  }};
  handOpeningRoll(run,true);
  const report=handAttack(run),steps=handVolleySequence(report),shots=steps.filter(s=>s.kind==='shot');
  assert(report.win&&report.cardStrike);
  assert(steps.findIndex(s=>s.kind==='card-volley')<steps.findIndex(s=>s.cardStrike));
  assert.deepEqual(shots.map(s=>s.points),[10,10,10,10,7]);
  assert.equal(shots.at(-1).enemyHP,0);
  assert(shots.every(s=>s.hpLoss+s.absorbed===s.points));
  assert.equal(steps.at(-1).kind,'capture');
  assert(!steps.some(s=>s.kind==='enemy-roll'));
});

test('duplicate cover dice resolve once while a rerolled hand keeps its correct early-fire cover',()=>{
  const run=handNewCompany(35,['scout','pistol','smoke']);
  handOpeningRoll(run);
  handRoll(run,'both');
  ['scout','smoke','smoke','pip1','pip2','pip4','pip4','pip6'].forEach((f,i)=>{run.dice[i].face=f;});
  const report=handAttack(run),steps=handVolleySequence(report);
  assert.equal(report.cover,3);
  assert.equal(steps.filter(s=>s.title==='Smoke screen').length,1);
  assert.equal(steps.find(s=>s.kind==='cover').detail,'Firing early +1');
  assert.equal(steps.filter(s=>s.cover!==undefined).at(-1).cover,3);
});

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

test('a find reward beat credits the exact dice that triggered it',()=>{
  const run=handNewSupply(49,['scout','pistol','smoke']);
  run.supplyRun.bag.items.push({id:'marksman',trained:false},{id:'rifleman',trained:false});
  handRoll(run,'both');
  ['rifleman','marksman','smoke','pip1','pip1','pip2','pip3','pip6'].forEach((face,i)=>{run.dice[i].face=face;});
  const report=handAttack(run),step=handSequence(report).find(s=>s.kind==='boon');
  assert.equal(report.boonPoints,45);
  assert.equal(step.title,'Scoped rifle + Rifleman');
  assert.match(step.detail,/Pair of 1s \+15 · 1–3 run \+30/);
  assert.match(step.detail,/· \d+ \+ 45 = \d+ attack$/);
});

test('piercing fire reaches health before armor packets and names the bypass',()=>{
  const run=handNewCompany(49,['scout','pistol','smoke']);
  run.supplyRun.bag.items.push({id:'marksman',trained:false});
  run.armor=run.maxArmor=10;
  handRoll(run,'both');
  ['scout','marksman','smoke','pip1','pip2','pip4','pip5','pip6'].forEach((face,i)=>{run.dice[i].face=face;});
  const report=handAttack(run),shots=handVolleySequence(report).filter(s=>s.kind==='shot');
  assert.equal(report.pierced,1);
  assert(report.armorSpent>0);
  assert.equal(shots[0].pierce,10);
  assert.equal(shots[0].absorbed,0);
  assert.equal(shots[0].armor,report.beforeArmor);
  assert.equal(shots[0].enemyHP,report.beforeEnemyHP-10);
  assert.deepEqual(shots[0].slots,[1]);
  assert.match(shots[0].detail,/10 health through armor/);
  assert(shots.findIndex(s=>s.absorbed)>0);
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
