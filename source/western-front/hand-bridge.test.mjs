import assert from 'node:assert/strict';
import test from 'node:test';
import {handNewCompany,handNewSupply,handAdvance,handPreview,handAttack,handCampaignValid} from './hand-combat.mjs';
import {handRoll,handSidesFor} from './hand-dice.mjs';
import {supplyChoose} from './hand-supply.mjs';
import {handEncounterGuidance} from './hand-hint.mjs';
import {handToPoints} from './hand-points.mjs';

const picks=['scout','pistol','smoke'];
function deal(r,numbers,squad=picks){
  assert(handRoll(r,'both'));
  [...squad,...numbers.map(n=>'pip'+n)].forEach((face,i)=>{
    const side=handSidesFor(r,i).indexOf(face);
    assert.notEqual(side,-1);
    r.dice[i].face=face;
    if(i<3)r.dice[i].side=side;
  });
}
function river(edition){
  const r=edition==='old supply'?handNewSupply(127,picks):handNewCompany(127,picks);
  if(edition==='previous company')delete r.bridgeGuns;
  while(r.step<2){
    if(r.phase==='reward'){
      assert(supplyChoose(r,'pass'));
      assert(handAdvance(r,'recruit'));
    }else{
      deal(r,[6,6,6,6,6]);
      const report=handAttack(r);
      assert(report&&!report.bridgeInterrupted);
    }
  }
  assert.equal(r.turn,1);
  const first=structuredClone(r);
  deal(first,[1,2,3,4,5]);
  assert.equal(handToPoints(handPreview(first).rolledDamage),60);
  assert(handPreview(first).pressure.dice>0);
  deal(r,[1,1,1,1,1],['smoke','smoke','smoke']);
  assert(handAttack(r));assert.equal(r.turn,2);assert(handCampaignValid(r));
  return r;
}

test('60 attack silences the River guns through armor for the second hand only',()=>{
  const r=river('new');
  deal(r,[1,2,3,4,5]);
  const rng=r.rng,p=handPreview(r);
  assert.equal(handToPoints(p.rolledDamage),60);
  assert.equal(handToPoints(p.armorSpent),60);
  assert.equal(p.damage,0);
  assert.equal(p.bridgeInterrupted,true);
  assert.equal(p.win,false);
  assert(p.remainingEnemies>0);
  assert.equal(p.pressure.dice,0);
  assert.equal(p.pressure.lossChance,0);
  assert.equal(handEncounterGuidance(r,p),'Attack is safe; reroll risks fire.');
  const report=handAttack(r);
  assert.equal(r.rng,rng);
  assert.deepEqual(report.enemyDice,[]);
  assert.equal(report.blockedHits,0);
  assert.equal(report.losses,0);
  assert.equal(r.phase,'battle');
  assert.equal(r.troops,p.beforeTroops);
  assert.equal(r.enemyHP,300);
  assert(handCampaignValid(JSON.parse(JSON.stringify(r))));
  const altered=structuredClone(r);
  delete altered.report.bridgeInterrupted;
  assert.equal(handCampaignValid(altered),false);
  deal(r,[1,2,3,4,5]);
  const next=handPreview(r);
  assert.equal(next.bridgeInterrupted,undefined);
  assert.equal(handEncounterGuidance(r,next),'');
  assert(next.pressure.dice>0);
});

test('failing the threshold leaves the usual reply and every reroll still spends cover',()=>{
  const r=river('new');
  deal(r,[1,2,3,4,5]);
  const held=handPreview(r);
  deal(r,[6,6,6,1,2]);
  const below=handPreview(r);
  assert.equal(handToPoints(below.rolledDamage),52);
  assert.equal(below.quickCover,held.quickCover-1);
  assert.equal(below.bridgeInterrupted,undefined);
  assert.equal(below.pressure.dice,below.remainingEnemies);
  const before=r.rng,report=handAttack(r);
  assert.equal(report.enemyDice.length,report.remainingEnemies);
  assert.notEqual(r.rng,before);
  assert(handCampaignValid(r));
});

test('previous company and older Supply Run saves finish that same 60-point River shot under their original rules',()=>{
  for(const edition of ['old supply','previous company']){
    const r=river(edition);
    deal(r,[1,2,3,4,5]);
    const p=handPreview(r);
    assert.equal(p.bridgeInterrupted,undefined);
    assert.equal(p.pressure.dice,p.remainingEnemies);
    const mirror=JSON.parse(JSON.stringify(r));
    assert(handCampaignValid(mirror));
    assert.deepEqual(handAttack(mirror),handAttack(r));
    assert(r.report.enemyDice.length>0);
    assert(handCampaignValid(JSON.parse(JSON.stringify(r))));
    r.report.bridgeInterrupted=true;
    assert.equal(handCampaignValid(r),false);
  }
});

test('a scorecard volley contributes to the interrupt and clearing the line takes precedence',()=>{
  const r=river('new');
  deal(r,[6,6,6,5,1],['pistol','pistol','pistol']);
  const boxes={upper1:3,upper2:6,upper3:9,upper4:12,upper5:15,triple:20,quads:0,fullHouse:25,smallStraight:0,largeStraight:0,five:0,chance:5};
  r.scorecard={pages:0,banked:0,boxes,selected:null,last:null};
  const stillAlive=handPreview(r);
  assert(stillAlive.dud);
  assert(stillAlive.cardStrike.damagePoints>=60);
  assert.equal(stillAlive.bridgeInterrupted,true);
  const surviving=structuredClone(r);
  assert(handAttack(surviving).bridgeInterrupted);
  assert(handCampaignValid(surviving));
  r.enemyHP=10;r.armor=0;
  const final=handAttack(r);
  assert.equal(final.win,true);
  assert.equal(final.bridgeInterrupted,undefined);
  assert.deepEqual(final.enemyDice,[]);
  assert.equal(r.phase,'victory');
  assert(handCampaignValid(r));
});
