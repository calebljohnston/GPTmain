import assert from 'node:assert/strict';
import test from 'node:test';
import {handInit,handRoll,handRandom} from './hand-dice.mjs';
import {handPositions,handPipDivisor,handNew,handTarget,handAttack,handAdvance,handPreview,handCampaignValid} from './hand-combat.mjs';

const copy=state=>JSON.parse(JSON.stringify(state));
const ones=[1,1,1,1,1];
function setHand(run,person,weapon,tactic,numbers=ones){
  assert.equal(handRoll(run,'both'),true);
  const faces=[person,weapon,tactic,...numbers.map(n=>'pip'+n)];
  faces.forEach((face,i)=>{run.dice[i].face=face;});
}
test('both pools must be revealed, and partial previews do not move the game',()=>{
  const r=handNew(1944);
  assert.equal(handCampaignValid(r),true);
  assert.deepEqual(r.enemies.map(e=>e.hp),Array(10).fill(10));
  assert.equal(r.armor,handPositions[0].armor);
  assert.equal(handAttack(r),null);
  assert(handRoll(r,'action'));
  const before=copy(r),partial=handPreview(r);
  assert.equal(partial.ready,false);
  assert.equal(partial.pattern,null);
  assert.equal(partial.pressure.dice,10);
  assert(!('enemyDice' in partial));
  assert.deepEqual(r,before);
  assert.equal(handAttack(r),null);
  assert(handRoll(r,'numbers'));
  const snapshot=copy(r),a=handPreview(r),b=handPreview(r);
  assert.equal(a.ready,true);
  assert.equal(a.numberBonus,Math.floor(a.pattern.sum/handPipDivisor));
  assert(a.rolledDamage>=1);
  assert.deepEqual(a,b);
  assert.deepEqual(r,snapshot);
  assert.deepEqual(handAttack(r),handAttack(snapshot));
  assert.equal(handAttack(r),null);
  assert.equal(handCampaignValid(r),true);
});
test('finite shared armor spends once and routing cannot erase a full, partial, or ground bypass',()=>{
  for(const [person,weapon,tactic,ground,armor,spent,pierced,dealt] of [
    ['medic','carbine','smoke',0,5,4,0,0],
    ['medic','carbine','smoke',0,1,1,0,3],
    ['engineer','carbine','smoke',0,1,1,2,3],
    ['medic','bazooka','smoke',0,1,0,4,4],
    ['medic','carbine','flank',2,1,0,4,4],
    ['medic','bazooka','smoke',0,0,0,0,4]
  ]){
    const r=handNew(7);r.armor=armor;r.ground=ground;
    setHand(r,person,weapon,tactic);
    const p=handPreview(r),reply=handAttack(r);
    assert.equal(p.rolledDamage,4);
    assert.equal(p.armorSpent,spent);
    assert.equal(p.pierced,pierced);
    assert.equal(p.damage,dealt);
    assert.equal(r.armor,armor-spent);
    assert.deepEqual(reply.afterEnemies,p.afterEnemies);
    assert.equal(handCampaignValid(r),true);
  }
});
test('each surviving person rolls one actual D6 including previously wounded people',()=>{
  const r=handNew(777);r.armor=0;r.enemies[3].hp=1;r.enemies[4].hp=8;
  setHand(r,'spotter','marksman','precision');
  assert.equal(handPreview(r).targetId,3);
  assert.equal(handTarget(r,88),false);
  assert.equal(handTarget(r,3),true);
  const snapshot=copy(r),p=handPreview(r),receipt=handAttack(r);
  assert.equal(p.strikes[0].enemyId,3);
  assert.equal(p.strikes[1].enemyId,4);
  assert.equal(r.enemies[3].hp,0);
  assert.equal(r.enemies[4].hp,5);
  const alive=r.enemies.filter(e=>e.hp>0);
  assert.deepEqual(receipt.enemyDice,alive.map(e=>{
    const value=1+Math.floor(handRandom(snapshot)*6);
    return {id:e.id,value,hit:value>=p.pressure.hitAt};
  }));
  assert.equal(r.rng,snapshot.rng);
  assert.equal(handCampaignValid(copy(r)),true);
  const next=copy(r);setHand(next,'medic','bazooka','smoke');
  assert.deepEqual(handPreview(next).beforeEnemies,r.enemies);
  assert.equal(handTarget(next,4),false);
  assert.deepEqual(handInit(777).rng,handNew(777).rng);
});
test('scatter is deterministic without consuming the reply RNG and can wound multiple people',()=>{
  const touched=new Set();
  for(let seed=1;seed<=15;seed++){
    const r=handNew(seed);r.armor=0;setHand(r,'medic','carbine','smoke');
    const state=copy(r),forecast=handPreview(r);
    assert.deepEqual(state,r);
    assert.deepEqual(handPreview(copy(r)).strikes,forecast.strikes);
    forecast.strikes.forEach(s=>touched.add(s.enemyId));
  }
  assert(touched.size>4);
});
test('medic and rally recover recent casualties once, while cover reduces current fire',()=>{
  const r=handNew(4);r.troops=25;setHand(r,'medic','bazooka','rally');
  assert.equal(handPreview(r).heal,0);
  r.report={losses:1};assert.equal(handPreview(r).heal,1);
  r.report={losses:3};assert.equal(handPreview(r).heal,2);
  r.troops=r.maxTroops-1;assert.equal(handPreview(r).heal,1);
  const q=handAttack(r);
  assert.equal(q.blockedHits,Math.min(q.cover,q.enemyHits));
  assert.equal(q.endTroops,q.beforeTroops+q.heal-q.losses);
});
test('every counterattack advertises its true threshold and takes ground only if it survives',()=>{
  const r=handNew(11);r.turn=r.position.surgeEvery;r.ground=4;
  setHand(r,'spotter','marksman','advance');
  const p=handPreview(r);
  assert.equal(p.surge,true);assert.equal(p.pressure.hitAt,5);
  assert.equal(p.attackGround,6);assert.equal(p.endGround,4);
  r.armor=0;r.enemies.forEach((e,i)=>{e.hp=i===0?1:0;});
  const last=handAttack(r);
  assert(last.win);assert.equal(last.retreat,0);assert.deepEqual(last.enemyDice,[]);
  assert.equal(last.endGround,6);assert.equal(r.phase,'reward');assert(handCampaignValid(r));
});
test('campaign can finish all six real formations, draft rewards once, and retain its dice modification',()=>{
  const r=handNew(8),picks=['fieldSix','scout','training','recruit','recruit'];
  const turns=[];
  for(let step=0;step<handPositions.length;step++){
    assert.equal(r.step,step);assert.equal(r.enemies.length,handPositions[step].count);
    assert.equal(r.report,null);assert.equal(r.armor,handPositions[step].armor);
    let hands=0;
    while(r.phase==='battle'&&hands<300){
      setHand(r,'spotter','rifle','smoke',[6,6,6,6,6]);
      const receipt=handAttack(r);assert.equal(receipt.step,step);hands++;
      assert(handCampaignValid(r));
    }
    turns.push(hands);
    if(step===handPositions.length-1)break;
    assert.equal(r.phase,'reward');
    if(step>0)assert.equal(handAdvance(r,'fieldSix'),false);
    assert.equal(handAdvance(r,picks[step]),true);
    assert.equal(handAdvance(r,picks[step]),false);
    assert.equal(r.upgrades.fieldSix,true);
    assert(handCampaignValid(r));
  }
  assert.equal(r.phase,'victory');assert.equal(handAttack(r),null);assert.equal(handAdvance(r,'recruit'),false);
  assert.equal(turns.length,6);assert(turns.every(n=>n>1));assert(handCampaignValid(copy(r)));
});
test('each reward regroups five troops; reinforcements add nine and two capacity',()=>{
  const r=handNew(37);
  r.troops=20;r.armor=0;r.enemies.forEach((e,i)=>{e.hp=i===0?1:0;});
  setHand(r,'medic','carbine','smoke');
  assert(handAttack(r).win);assert.equal(r.phase,'reward');
  const option=copy(r);
  assert(handAdvance(r,'training'));assert.equal(r.troops,25);assert.equal(r.maxTroops,36);
  assert(handAdvance(option,'recruit'));assert.equal(option.troops,34);assert.equal(option.maxTroops,38);
  assert(handCampaignValid(r));assert(handCampaignValid(option));
});
test('a modified action six can replace a lower number to score, with its tactic absent',()=>{
  const r=handNew(17);
  r.armor=0;r.enemies.forEach((e,i)=>{e.hp=i===0?1:0;});
  setHand(r,'medic','carbine','smoke');handAttack(r);handAdvance(r,'fieldSix');
  setHand(r,'medic','carbine','pip6',[6,6,6,6,1]);
  const p=handPreview(r);assert.equal(p.tactic,null);assert.equal(p.pattern.usedAction,true);
  assert.equal(p.pattern.sum,30);assert.equal(p.pattern.key,'five');assert.equal(p.numberBonus,2);
  assert.equal(p.canFocus,false);handAttack(r);assert(handCampaignValid(copy(r)));
});
test('first and later turns preserve receipt shape and reject malformed imported arrays, counters, and IDs',()=>{
  const r=handNew(44);setHand(r,'rifleman','rifle','advance',[3,3,1,3,6]);handAttack(r);
  assert(handCampaignValid(copy(r)));
  for(const mutate of [
    x=>x.enemies[0].id=200,x=>x.enemies[0].hp=11,x=>x.dice[1]=null,
    x=>x.report.pattern.slots=undefined,x=>x.report.pattern.values[0]=9,x=>x.report.pattern.numberSlots=[],
    x=>x.report.strikes=[null],x=>x.report.enemyDice=[{}],x=>x.report.enemyDice[0].id=199,
    x=>x.report.pressure.maxLoss=-1,x=>x.report.enemyHits++,x=>x.report.damage=999999,
    x=>x.report.baseTerms=[42],x=>x.report.formula={},x=>x.report.weapon='other',x=>x.upgrades.recruit=4
  ]){
    const broken=copy(r);mutate(broken);assert.equal(handCampaignValid(broken),false);
  }
});
test('loss of the last troop is final and resumes without another enemy roll',()=>{
  let final;
  for(let seed=1;seed<=100&&!final;seed++){
    const r=handNew(seed);r.troops=1;setHand(r,'engineer','bazooka','precision');
    const receipt=handAttack(r);if(receipt.defeat)final=r;
  }
  assert(final);assert.equal(final.phase,'defeat');assert(handCampaignValid(final));
  const restored=copy(final);assert.equal(handAttack(restored),null);
  assert.equal(handAdvance(restored,'recruit'),false);assert.deepEqual(restored,final);
});
