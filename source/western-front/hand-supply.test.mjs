import test from 'node:test';
import assert from 'node:assert/strict';
import {supplyKitNew,supplyKitValid,supplyBoon,supplySides,supplyChoose,supplyDraft,supplyBuy,supplyCanSwap,supplySwap,supplyOffers,supplyTraining} from './hand-supply.mjs';
import {handSupply} from './hand-shop.mjs';

function fresh(){
  return {skirmish:true,phase:'battle',step:0,turn:1,rollsUsed:0,troops:12,maxTroops:12,
    enemyHP:180,maxEnemyHP:180,supplyRun:supplyKitNew()};
}
test('the crate can be chosen only once, goes first on a capture, and offers a compatible boon',()=>{
  for(const [choice,boon] of [['scout','trail'],['carbine','carbineDrill'],['sandbags','barricade']]){
    const run=fresh();
    assert.deepEqual(supplySides(run,0),['recruit','recruit','pistol','pistol','advance','rally']);
    assert.equal(supplyDraft(run),null);
    run.enemyHP=90;
    assert.equal(supplyDraft(run).kind,'crate');
    run.phase='reward';run.enemyHP=0;
    assert(supplyChoose(run,choice));assert(!supplyChoose(run,choice));
    assert.equal(supplySides(run,1).includes(choice),choice!=='sandbags');
    assert.deepEqual(supplyDraft(run).options.map(x=>x.id),['sidearm',boon]);
    assert(supplyChoose(run,boon));assert(!supplyDraft(run));
    assert(supplyKitValid(run));
  }
});
test('pistol family boon triggers once across all slots and supersets, while item training follows die I',()=>{
  const run=fresh();run.supplyRun.boon='sidearm';
  run.supplyRun.weapon.rank=2;
  const plan={activeFaces:['recruit','pistol','pistol'],specials:[{slot:1,active:true,face:'pistol'}]};
  for(const values of [[1,1,1,4,5],[2,2,2,1,1],[6,6,6,6,6]]){
    assert.equal(supplyBoon(run,plan,{values}).damagePoints,10);
  }
  assert.equal(supplyBoon(run,plan,{values:[1,1,2,3,4]}),null);
  assert.equal(supplyBoon(run,{activeFaces:['recruit']},{values:[2,2,2,4,6]}),null);
  assert.equal(supplyTraining(run,plan),null);
  plan.specials.push({slot:0,active:true,face:'pistol'});
  assert.deepEqual(supplyTraining(run,plan),{slot:0,points:10});
});
test('funds, reserve rank, compatible purchases and deliberate replacement persist across swaps',()=>{
  const run=fresh();assert(supplyBuy(run,'train'));assert.equal(handSupply(run),0);assert(!supplyBuy(run,'train'));
  run.shop.supply=26;assert(supplyBuy(run,'train'));
  Object.assign(run.supplyRun,{crate:'scout',boon:'trail'});
  Object.assign(run,{phase:'reward',step:1,enemyHP:0});
  assert(supplyChoose(run,'bazooka'));assert(!supplyChoose(run,'mortar'));assert(supplyKitValid(run));
  assert.deepEqual(run.supplyRun.weapon,{id:'bazooka',rank:1});assert.deepEqual(run.supplyRun.reserve,{id:'pistol',rank:2});
  assert(supplyCanSwap(run));assert(supplySwap(run));assert.equal(run.supplyRun.weapon.rank,2);
  const mortar=supplyOffers(run).find(o=>o.id==='buy-mortar');
  assert.match(mortar.detail,/Discards.*Launcher/);assert(mortar.enabled);
  assert(supplyBuy(run,'buy-mortar'));assert.equal(run.supplyRun.reserve.id,'pistol');assert(supplyKitValid(run));
  Object.assign(run,{phase:'battle',step:2,turn:2});assert(!supplySwap(run));assert(!supplyBuy(run,'train'));
});
test('reinforcement charges once per upcoming position and cannot overfill or spend during a hand',()=>{
  const run=fresh();run.shop={supply:12,items:{}};run.phase='reward';run.troops=11;
  assert(supplyBuy(run,'reinforce'));assert.equal(run.troops,12);assert.equal(handSupply(run),7);
  Object.assign(run,{phase:'battle',step:1,troops:10});assert(!supplyBuy(run,'reinforce'));
  run.rollsUsed=1;assert(!supplyBuy(run,'train'));
});
test('malformed or impossible kit inventory is rejected',()=>{
  assert(supplyKitValid({}));
  for(const kit of [null,{...supplyKitNew(),crate:'__proto__'},{...supplyKitNew(),boon:'sidearm'},
    {...supplyKitNew(),armory:true},{...supplyKitNew(),weapon:{id:'mortar',rank:0}},
    {...supplyKitNew(),reserve:{id:'pistol',rank:3}},{...supplyKitNew(),weapon:{id:'pistol',rank:4}}]){
    assert.equal(supplyKitValid({supplyRun:kit}),false);
  }
});
