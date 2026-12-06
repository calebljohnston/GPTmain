import test from 'node:test';
import assert from 'node:assert/strict';
import {handCardScores,handCardChoose,handCardCommit,handCardValid,handCardSheet,handCardSummary} from './hand-scorecard.mjs';

const hcRun=()=>({skirmish:true,phase:'battle',step:0,turn:1});
const hcRoll=(...values)=>({values});
const hcPlay=(run,key,pattern)=>{
  assert.equal(handCardChoose(run,key,pattern),true);
  const filed=handCardCommit(run,pattern);
  assert.equal(filed.key,key);
  assert.ok(handCardValid(run));
  run.turn++;
  return filed;
};
test('five dice score every open box, including overlapping straights and kinds',()=>{
  const house=handCardScores(hcRoll(4,4,4,2,2));
  assert.deepEqual(house,{upper1:0,upper2:4,upper3:0,upper4:12,upper5:0,upper6:0,
    triple:16,quads:0,fullHouse:25,smallStraight:0,largeStraight:0,five:0,chance:16});
  const straight=handCardScores(hcRoll(6,4,3,2,5));
  assert.equal(straight.smallStraight,30);assert.equal(straight.largeStraight,40);
  assert.equal(handCardScores(hcRoll(1,2,2,3,4)).smallStraight,30);
  const yahtzee=handCardScores(hcRoll(6,6,6,6,6));
  assert.equal(yahtzee.five,50);assert.equal(yahtzee.quads,30);
  assert.equal(yahtzee.triple,30);assert.equal(yahtzee.fullHouse,0);
  for(const invalid of [null,hcRoll(1,2,3,4),hcRoll(1,2,3,4,5,6),hcRoll(1,1,2,3,7)])assert.equal(handCardScores(invalid),null);
});
test('choice between a full house and Fours survives save and pays once per attack',()=>{
  const run=hcRun(),pattern=hcRoll(4,4,4,2,2);
  assert.match(handCardSummary(run,pattern),/File Full house for 25 pts/);
  assert.equal(handCardChoose(run,'upper4',pattern),true);
  const restored=JSON.parse(JSON.stringify(run));
  assert.equal(handCardValid(restored),true);
  assert.match(handCardSummary(restored,pattern),/File Fours for 12 pts/);
  const filed=handCardCommit(restored,pattern);
  assert.equal(filed.points,12);assert.equal(filed.supply,0);
  assert.equal(handCardCommit(restored,pattern),null);
  restored.turn++;
  assert.equal(handCardChoose(restored,'upper4',pattern),false);
  assert.equal(hcPlay(restored,'fullHouse',pattern).supply,2);
  assert.match(handCardSheet(restored,null),/37 points banked/);
});
test('an explicitly chosen category survives a reroll, with clear zero preview and filing',()=>{
  const run=hcRun(),house=hcRoll(4,4,4,2,2),straight=hcRoll(1,2,3,4,5);
  assert.equal(handCardChoose(run,'fullHouse',house),true);
  assert.match(handCardSummary(run,straight),/File Full house for 0 pts/);
  assert.match(handCardSummary(run,straight),/Files a zero/);
  assert.match(handCardSheet(run,straight),/Your attack files a zero in this box/);
  assert.equal(handCardChoose(run,'five',straight),true);
  assert.match(handCardSummary(run,straight),/File Yahtzee for 0 pts/);
  assert.equal(handCardCommit(run,straight).points,0);
  assert.equal(handCardValid(run),true);
});
test('upper bonus pays exactly once, 13 boxes open a fresh card and carry supply remainder',()=>{
  const run=hcRun();
  let supply=0,points=0;
  for(let face=1;face<=6;face++){
    const alt=face===6?1:6;
    const r=hcPlay(run,'upper'+face,hcRoll(face,face,face,alt,alt));
    assert.equal(r.bonus,face===6?35:0);
    supply+=r.supply;points+=r.points+r.bonus;
  }
  assert.equal(points,98);
  for(const key of ['triple','quads','fullHouse','smallStraight','largeStraight','five','chance']){
    const r=hcPlay(run,key,hcRoll(5,5,5,5,5));supply+=r.supply;points+=r.points;
  }
  assert.equal(Object.keys(run.scorecard.boxes).length,13);
  assert.equal(supply,Math.floor(points/15));
  assert.match(handCardSheet({...run,phase:'reward'},null),/13 \/ 13 filed/);
  assert.match(handCardSheet(run,null),/Operation scorecard 2/);
  const restored=JSON.parse(JSON.stringify(run));
  assert.ok(handCardValid(restored));
  const r=hcPlay(restored,'upper5',hcRoll(5,5,5,5,5));
  assert.equal(restored.scorecard.banked,points);assert.equal(r.total,points+25);
  assert.equal(supply+r.supply,Math.floor(r.total/15));
});
test('old operations and legacy campaigns retain compatibility, malformed scorecards are rejected',()=>{
  const run=hcRun(),pattern=hcRoll(2,2,3,3,5);
  assert.ok(handCardValid(run));
  assert.equal(handCardSummary({...run,skirmish:false},pattern),'');
  assert.equal(handCardCommit({...run,skirmish:false},pattern),null);
  assert.equal(handCardChoose(run,'toString',pattern),false);
  assert.equal(handCardChoose(run,'upper2',null),false);
  hcPlay(run,'upper2',pattern);
  for(const invalid of [{boxes:{upper2:7}},{boxes:{chance:0}},{boxes:{fullHouse:23}},{boxes:{other:0}},{selected:'upper2'},{banked:4},{last:{step:8,turn:3}}]){
    assert.equal(handCardValid({...run,scorecard:{...run.scorecard,...invalid}}),false);
  }
});
test('filing a different box changes the bank and shop wallet while the same shot and enemy dice resolve',async()=>{
  const {handNew,handPreview,handAttack}=await import('./hand-combat.mjs');
  const {handRoll}=await import('./hand-dice.mjs');
  const {handExport,handImport}=await import('./hand-save.mjs');
  const {handSupply}=await import('./hand-shop.mjs');
  const run=handNew(243,true);handRoll(run,'both');
  for(const [i,pip] of [4,4,4,2,2].entries())run.dice[i+3].face='pip'+pip;
  const baseline=handImport(handExport(run)),wallet=handSupply(run);
  assert.ok(handCardChoose(run,'upper4',handPreview(run).pattern));
  const chosen=handImport(handExport(run));
  assert.equal(chosen.scorecard.selected,'upper4');
  const upper=handAttack(chosen),house=handAttack(baseline);
  assert.equal(upper.scorecard.key,'upper4');assert.equal(upper.scorecard.points,12);
  assert.equal(house.scorecard.key,'fullHouse');assert.equal(house.scorecard.points,25);
  assert.equal(handSupply(baseline)-handSupply(chosen),1);
  assert.equal(handSupply(chosen),wallet+upper.supplyEarned);
  assert.equal(upper.afterEnemyHP,house.afterEnemyHP);
  assert.deepEqual(upper.enemyDice,house.enemyDice);
  assert.deepEqual(handImport(handExport(chosen)).scorecard,chosen.scorecard);
});
