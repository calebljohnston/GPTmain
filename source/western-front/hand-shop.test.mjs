import test from 'node:test';
import assert from 'node:assert/strict';
import {handNew,handAdvance,handAttack,handPreview,handCampaignValid} from './hand-combat.mjs';
import {handRoll,handSidesFor} from './hand-dice.mjs';
import {handImport,handExport} from './hand-save.mjs';
import {handSupply,handShopRank,handShopIssued,handShopOpen,handShopView,handShopBuy} from './hand-shop.mjs';

function faces(run,specials,numbers){
  handRoll(run,'both');
  [...specials,...numbers.map(value=>'pip'+value)].forEach((face,i)=>run.dice[i].face=face);
}
function sameAfterReload(run){assert.deepEqual(handImport(handExport(run)),run);}
test('spend the starting grant on a training rank before rolling and bank real supply on attack',()=>{
  const run=handNew(0,true);
  assert.match(handShopView(run),/4 Supply/);
  assert.equal(handShopBuy(run,'carbine'),true);
  assert.equal(handShopBuy(run,'crossfire'),false);
  assert.equal(handShopRank(run,'carbine'),1);
  assert.equal(handSupply(run),0);
  sameAfterReload(run);
  faces(run,['carbine','scout','precision'],[1,2,3,4,5]);
  assert.equal(handShopOpen(run),false);
  assert.equal(handShopBuy(run,'carbine'),false);
  const r=handAttack(run);
  assert.deepEqual(r.baseTerms.find(t=>t.name==='Carbine training'),{name:'Carbine training',slot:0,value:.5});
  assert.equal(r.rolledDamage,10.5);
  assert.equal(r.supplyEarned,r.supplyBreakdown.total);
  assert.equal(r.scorecard.label,'Large straight');
  assert.equal(r.supplyBreakdown.scorecard,2);
  assert.equal(handSupply(run),r.supplyEarned);
  sameAfterReload(run);
});
test('issuing modified special dice after a position preserves the outgoing dice and takes effect on deployment',()=>{
  const run=handNew(6,true);
  run.enemyHP=5;run.armor=0;
  faces(run,['rifleman','rifle','precision'],[1,2,3,4,5]);
  const r=handAttack(run);
  assert.equal(r.win,true);assert.equal(r.supplyBreakdown.capture,3);
  assert.equal(handShopBuy(run,'sapper'),true);assert.equal(handShopIssued(run,'sapper'),false);
  assert.equal(handSidesFor(run,0)[0],'rifleman');
  sameAfterReload(run);
  assert.equal(handAdvance(run,'training'),true);
  assert.equal(handSidesFor(run,0)[0],'sapper');assert.equal(handSidesFor(run,0).length,6);
  sameAfterReload(run);
  faces(run,['sapper','rifle','flank'],[1,1,2,2,2]);
  const shot=handAttack(run);
  assert.equal(shot.specials[0].link.active,true);assert.equal(shot.linkPierce,2);
  assert.equal(shot.pierced,4);
  sameAfterReload(run);
});
test('stock changes the attack math only when equipped, active, and holding its required dice',()=>{
  const run=handNew(11,true);
  run.shop={supply:50,items:{}};
  for(const item of ['burstRifle','burstRifle','pip6','crossfire','sandbags'])assert(handShopBuy(run,item));
  assert.equal(handShopBuy(run,'sandbags'),false);
  faces(run,['medic','burstRifle','precision'],[6,6,6,3,4]);
  let p=handPreview(run);
  assert.deepEqual(p.baseTerms.map(t=>t.name),['Medic','Burst rifle','Three-round burst','Burst rifle training','Six face training']);
  assert.equal(p.cover,1);
  assert.equal(p.base,4);
  run.dice[0].face='carbine';
  p=handPreview(run);assert.equal(p.dud,true);assert.equal(p.base,0);
  run.dice[0].face='medic';run.dice[1].face='crossfire';
  const r=handAttack(run);
  assert.equal(r.baseTerms.find(t=>t.name==='Crossfire training').value,.5);
  assert.equal(r.cover,1);sameAfterReload(run);
});
test('legacy saved operations keep their starting purse after loading, and invalid inventory is rejected',()=>{
  const r=handNew(11);
  assert.equal(handSupply(r),0);assert.equal(handShopBuy(r,'sapper'),false);sameAfterReload(r);
  const current=handNew(11,true);sameAfterReload(current);assert.equal(handSupply(current),4);
  for(const bad of [{supply:-1,items:{}},{supply:1,items:{sapper:{rank:4,from:0}}},{supply:1,items:{fake:{rank:1,from:0}}}]){
    assert.equal(handCampaignValid({...current,shop:bad}),false);
  }
});
test('a weapon-only hand still files its score and restoring it cannot pay twice',()=>{
  const run=handNew(13,true);
  faces(run,['carbine','rifle','marksman'],[6,6,6,6,6]);
  const result=handAttack(run);
  assert.equal(result.dud,true);assert.equal(result.rolledDamage,0);
  assert.deepEqual(result.supplyBreakdown,{scorecard:3,milestone:0,capture:0,total:3});
  const loaded=handImport(handExport(run));assert(loaded);
  assert.equal(handAttack(loaded),null);assert.equal(handSupply(loaded),7);
});
test('a finishing hit can cross half health and capture in the same hand',()=>{
  const run=handNew(13,true);
  run.shop={supply:9,items:{}};
  run.enemyHP=101;run.armor=0;
  faces(run,['rifleman','rifle','veteran'],[6,6,6,6,6]);
  const result=handAttack(run);
  assert.equal(run.phase,'reward');
  assert.deepEqual(result.supplyBreakdown,{scorecard:3,milestone:1,capture:3,total:7});
  assert(handShopBuy(run,'sandbags'));sameAfterReload(run);
  assert(handAdvance(run,'training'));
  faces(run,['rifleman','rifle','precision'],[1,2,3,4,5]);
  assert.equal(handPreview(run).cover,1);
});
