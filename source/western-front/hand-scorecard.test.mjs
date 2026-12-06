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

test('the thirteenth Supply Run attack earns one volley from this page, even with no soldier',async()=>{
  const {handNewSupply,handAttack,handPreview,handCampaignValid}=await import('./hand-combat.mjs');
  const {handRoll}=await import('./hand-dice.mjs');
  const {handVolleySequence}=await import('./hand-sequence.mjs');
  const r=handNewSupply(143);
  const boxes={upper1:3,upper2:6,upper3:9,upper4:12,upper5:15,triple:0,quads:0,fullHouse:0,smallStraight:0,largeStraight:0,five:0,chance:5};
  r.scorecard={pages:1,banked:120,boxes,selected:null,last:null};
  assert(handRoll(r,'both'));
  for(const [i,face] of ['pistol','pistol','pistol','pip6','pip6','pip6','pip5','pip1'].entries())r.dice[i].face=face;
  const saved=structuredClone(r),p=handPreview(r);
  assert(p.dud);assert.deepEqual(p.cardStrike,{score:103,damagePoints:51});
  assert.deepEqual(r,saved);assert.equal(p.cardArmorPoints,20);assert.equal(p.cardHealthPoints,31);
  assert.equal(p.beforeEnemyHP-p.afterEnemyHP,31);
  const report=handAttack(r);assert(handCampaignValid(r));
  assert.deepEqual(report.cardStrike,report.scorecard.milestone);
  assert.equal(report.scorecard.total,223);assert.equal(report.scorecard.bonus,35);
  const seq=handVolleySequence(report),support=seq.filter(s=>s.kind==='shot'&&s.cardStrike);
  assert.equal(seq.filter(s=>s.kind==='card-volley').length,1);assert.equal(support.length,6);
  assert.equal(support.reduce((n,s)=>n+s.hpLoss,0),31);assert.equal(support.reduce((n,s)=>n+s.absorbed,0),20);
  assert(seq.indexOf(support.at(-1))<seq.findIndex(s=>s.kind==='enemy-roll'));
  const resumed=JSON.parse(JSON.stringify(r));assert(handCampaignValid(resumed));
  assert.equal(handAttack(resumed),null);assert(handRoll(resumed,'both'));
  assert(!handPreview(resumed).cardStrike);assert(handCardChoose(resumed,'chance',handPreview(resumed).pattern));
  assert(handCampaignValid(resumed));assert.equal(resumed.scorecard.banked,223);
  assert(!handAttack(resumed).cardStrike);assert(handCampaignValid(resumed));
  assert.equal(resumed.scorecard.pages,2);
});

test('the scorecard volley can capture before reply and only a new filing can earn it',async()=>{
  const {handNewSupply,handAttack,handPreview,handCampaignValid}=await import('./hand-combat.mjs');
  const {handRoll}=await import('./hand-dice.mjs');
  const {handVolleySequence}=await import('./hand-sequence.mjs');
  const r=handNewSupply(230);r.supplyRun.crate='scout';r.enemyHP=70;
  const boxes={upper1:3,upper2:6,upper3:9,upper4:12,upper5:15,upper6:18,triple:0,quads:0,fullHouse:25,smallStraight:30,largeStraight:40,five:50};
  r.scorecard={pages:0,banked:0,boxes,selected:null,last:null};
  assert(handRoll(r,'both'));
  for(const [i,face] of ['recruit','pistol','rally','pip1','pip2','pip3','pip4','pip6'].entries())r.dice[i].face=face;
  const report=handAttack(r);assert(report.win);assert.equal(report.enemyDice.length,0);
  assert.equal(r.phase,'reward');assert(handCampaignValid(r));
  const steps=handVolleySequence(report),marker=steps.findIndex(s=>s.kind==='card-volley');
  assert(steps.slice(0,marker).some(s=>s.kind==='shot'&&!s.cardStrike));
  assert(steps.slice(marker+1).some(s=>s.kind==='shot'&&s.cardStrike));
  assert.deepEqual(steps.filter(s=>s.kind==='shot').reduce((a,s)=>[a[0]+s.absorbed,a[1]+s.hpLoss],[0,0]),[20,70]);
  const old=handNewSupply(27);old.scorecard={pages:0,banked:0,boxes:{...boxes,chance:19},selected:null,last:null};
  assert(handRoll(old,'both'));assert.equal(handPreview(old).cardStrike,undefined);
  assert.equal(handAttack(old).cardStrike,undefined);assert.equal(old.scorecard.pages,1);
});

test('fresh and previous Supply Run saves enter and resume their own River encounter',async()=>{
  const {handNewSupply,handAdvance,handAttack,handCampaignValid,handPreview}=await import('./hand-combat.mjs');
  const {handRoll}=await import('./hand-dice.mjs');
  const {supplyDraft,supplyChoose}=await import('./hand-supply.mjs');
  for(const legacy of [false,true]){
    const r=handNewSupply(71);
    if(legacy)delete r.supplyRun.version;
    const health=legacy?200:300,hitAt=legacy?3:4;
    while(r.step<2){
      const offer=supplyDraft(r);
      if(offer){
        if(offer.kind==='armory')assert(offer.detail.includes(health+' health'));
        assert(supplyChoose(r,{crate:'scout',boon:'sidearm',armory:'keep'}[offer.kind]));
      }else if(r.phase==='reward')assert(handAdvance(r,'recruit',true));
      else{
        assert(handRoll(r,'both'));
        for(const [i,face] of ['recruit','pistol','recruit',...Array(5).fill('pip6')].entries())r.dice[i].face=face;
        assert(handAttack(r));
      }
      assert(handCampaignValid(JSON.parse(JSON.stringify(r))));
    }
    assert.equal(r.maxEnemyHP,health);assert.equal(r.maxArmor,10);
    assert.equal(r.position.hitAt,hitAt);
    assert(handRoll(r,'both'));
    assert.equal(handPreview(r).pressure.hitAt,hitAt);assert(handAttack(r));
    assert(handCampaignValid(JSON.parse(JSON.stringify(r))));
  }
});
