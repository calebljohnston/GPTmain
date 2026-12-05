import {legacyDice,legacyCompany} from '../tests/legacy-hand.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {handInit,handRoll,handRandom} from './hand-dice.mjs';
import {handPositions,handPipDivisor,handNew,handTarget,handAttack,handAdvance,handPreview,handRewardPreview,handCampaignValid,handCanSpecialize,handSpecialize} from './hand-combat.mjs';

const copy=state=>JSON.parse(JSON.stringify(state));
const ones=[1,1,1,1,1];
function setHand(run,person,weapon,tactic,numbers=ones){
  legacyDice(run);
  assert.equal(handRoll(run,'both'),true);
  const faces=[person,weapon,tactic,...numbers.map(n=>'pip'+n)];
  faces.forEach((face,i)=>{run.dice[i].face=face;});
}
test('both pools must be revealed, and partial previews do not move the game',()=>{
  const r=handNew(1944);
  assert.equal(handCampaignValid(r),true);
  assert.deepEqual(r.enemies.map(e=>e.hp),Array(r.position.count).fill(r.enemies[0].maxHp));
  assert.equal(r.armor,handPositions[0].armor);
  assert.equal(handAttack(r),null);
  assert(handRoll(r,'action'));
  const before=copy(r),partial=handPreview(r);
  assert.equal(partial.ready,false);
  assert.equal(partial.pattern,null);
  assert.equal(partial.pressure.dice,r.position.count);
  assert(!('enemyDice' in partial));
  assert.deepEqual(r,before);
  assert.equal(handAttack(r),null);
  assert(handRoll(r,'numbers'));
  const snapshot=copy(r),a=handPreview(r),b=handPreview(r);
  assert.equal(a.ready,true);
  assert.equal(a.numberBonus,Math.floor(a.pattern.sum/handPipDivisor));
  assert.equal(a.rolledDamage>0,!a.dud);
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
    const r=legacyCompany(7);r.armor=armor;r.ground=ground;
    setHand(r,person,weapon,tactic,[2,3,4,5,5,2]);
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
  const r=legacyCompany(777);r.armor=0;r.enemies[3].hp=1;r.enemies[4].hp=8;
  setHand(r,'spotter','marksman','precision');
  assert.equal(handPreview(r).targetId,3);
  assert.equal(handTarget(r,88),false);
  assert.equal(handTarget(r,3),true);
  const snapshot=copy(r),p=handPreview(r),receipt=handAttack(r);
  assert.equal(p.strikes[0].enemyId,3);
  assert.equal(p.strikes[1].enemyId,4);
  assert.equal(r.enemies[3].hp,0);
  assert.equal(r.enemies[4].hp,5.5);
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
  assert.equal(p.surge,true);assert.equal(p.pressure.hitAt,r.position.hitAt-1);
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
  assert.deepEqual(handRewardPreview(r,'training'),{troops:25,maxTroops:36,gain:5,rank:1});
  assert.deepEqual(handRewardPreview(r,'recruit'),{troops:34,maxTroops:38,gain:14,rank:1});
  assert.deepEqual(r,option);
  assert(handAdvance(r,'training'));assert.equal(r.troops,25);assert.equal(r.maxTroops,36);
  assert(handAdvance(option,'recruit'));assert.equal(option.troops,34);assert.equal(option.maxTroops,38);
  assert(handCampaignValid(r));assert(handCampaignValid(option));
});
test('a modified action six can replace a lower number to score, with its tactic absent',()=>{
  const r=handNew(17);
  r.armor=0;r.enemies.forEach((e,i)=>{e.hp=i===0?1:0;});
  setHand(r,'medic','carbine','smoke');handAttack(r);handAdvance(r,'fieldSix');
  setHand(r,'medic','carbine','pip6',[6,6,6,6,1]);
  const p=handPreview(r);assert.equal(p.tactic,null);assert.equal(p.pattern.usedAction,true);assert.equal(p.fieldSixMode,'number');
  assert.equal(p.pattern.sum,30);assert.equal(p.pattern.key,'five');assert.equal(p.numberBonus,1);
  assert.equal(p.canFocus,false);handAttack(r);assert(handCampaignValid(copy(r)));
});
test('Field Six retains Called shot unless the six actually improves the number hand',()=>{
  const r=handNew(44);
  r.phase='reward';assert(handAdvance(r,'fieldSix'));
  legacyDice(r);assert(handRoll(r,'action'));
  [r.dice[0].face,r.dice[1].face,r.dice[2].face]=['medic','carbine','pip6'];
  assert.equal(handPreview(r).fieldSixMode,'pending');assert.equal(handTarget(r,2),false);
  assert(handRoll(r,'numbers'));
  r.dice.slice(3).forEach(d=>d.face='pip4');
  const unused=handPreview(r);
  assert.equal(unused.fieldSixMode,'aim');assert.equal(unused.tactic,'precision');
  assert.equal(unused.pattern.usedAction,false);assert(unused.canFocus);
  assert(handTarget(r,2));assert.equal(handPreview(r).targetId,2);

  [6,6,6,6,4].forEach((value,i)=>{r.dice[i+3].face='pip'+value;});
  const used=handPreview(r);
  assert.equal(used.fieldSixMode,'number');assert.equal(used.tactic,null);
  assert(used.pattern.usedAction);assert.equal(used.targetId,null);assert.equal(handTarget(r,5),false);
  for(const [person,weapon] of [['spotter','carbine'],['medic','marksman']]){
    r.dice[0].face=person;r.dice[1].face=weapon;
    assert(handTarget(r,5));const aimed=handPreview(r);
    assert.equal(aimed.fieldSixMode,'number');assert.equal(aimed.targetId,5);
  }
  r.dice[0].face='medic';r.dice[1].face='carbine';
  r.dice.slice(3).forEach(d=>d.face='pip4');
  r.armor=0;
  const fired=handAttack(r);
  assert.equal(fired.fieldSixMode,'aim');assert.equal(fired.targetId,5);
  assert.equal(fired.strikes[0].enemyId,5);
  assert(handCampaignValid(copy(r)));
});
test('a v24 receipt for an uncounted action six can still be continued',()=>{
  const r=handNew(9);
  r.phase='reward';assert(handAdvance(r,'fieldSix'));
  setHand(r,'medic','carbine','pip6');
  const receipt=handAttack(r);
  assert.equal(receipt.fieldSixMode,'aim');assert.equal(receipt.damage,0);
  delete receipt.fieldSixMode;
  receipt.tactic=null;receipt.canFocus=false;receipt.targetId=null;
  for(const strike of receipt.strikes)strike.tactic=null;
  assert(handCampaignValid(copy(r)));
  assert(handRoll(r,'both'));assert(handAttack(r));assert(handCampaignValid(copy(r)));
});
test('all offered recovery previews respect the cap, current rank and one-time choices',()=>{
  const r=handNew(2);
  assert.equal(handRewardPreview(r,'recruit'),null);
  r.phase='reward';r.troops=35;
  assert.deepEqual(handRewardPreview(r,'scout'),{troops:36,maxTroops:36,gain:1,rank:1});
  assert.deepEqual(handRewardPreview(r,'recruit'),{troops:38,maxTroops:38,gain:3,rank:1});
  assert.deepEqual(handRewardPreview(r,'fieldSix'),{troops:36,maxTroops:36,gain:1,rank:1});
  assert(handAdvance(r,'fieldSix'));r.phase='reward';
  assert.equal(handRewardPreview(r,'fieldSix'),null);assert.equal(handRewardPreview(r,'bad'),null);
  assert(handAdvance(r,'scout'));r.phase='reward';
  assert.equal(handRewardPreview(r,'scout').rank,2);
});
function handSixthTurn(){
  const r=legacyCompany(301);
  for(let i=0;i<5;i++){
    setHand(r,'medic','carbine','smoke',[1,1,3,5,6]);
    assert(!handCanSpecialize(r));assert(!handSpecialize(r,'support'));assert(!handAttack(r).win);
  }
  assert.equal(r.turn,6);return r;
}
test('specializing is optional from hand six, costs no throws and survives old-save imports',()=>{
  const r=handSixthTurn();
  delete r.specialty;
  for(const key of ['specialty','specialtyActive','directBonus','supportCover','retreatPrevented'])delete r.report[key];
  assert(handCampaignValid(r));assert(handCanSpecialize(r));
  setHand(r,'spotter','rifle','advance',[2,2,4,5,6,1]);
  for(let i=1;i<5;i++)assert(handRoll(r,'numbers'));
  const before=copy(r);
  assert(!handSpecialize(r,'other'));assert.deepEqual(r,before);
  assert(handSpecialize(r,'hunter'));assert.deepEqual(r,{...before,specialty:'hunter'});
  assert(handCampaignValid(r));assert(!handCanSpecialize(r));assert(!handSpecialize(r,'support'));
  const skipped=copy(before);assert(handAttack(skipped));assert(handCanSpecialize(skipped));
  r.phase='reward';assert(!handCanSpecialize(r));assert(handAdvance(r,'scout'));
  assert.equal(r.specialty,'hunter');assert.equal(r.upgrades.scout,1);assert(handCampaignValid(r));
  assert.equal(handNew(301).specialty,null);
  const early=handNew(301);early.specialty='support';assert(!handCampaignValid(early));
  r.specialty='other';assert(!handCampaignValid(r));
});
test('Hunter hits only the wounded aimed enemy before armor, with no excess direct damage spilling',()=>{
  for(const [health,armor] of [[1,0],[1,12],[2,12],[3,0],[4,0],[4,12]]){
    const r=handSixthTurn();r.armor=armor;
    r.enemies.forEach(e=>e.hp=10);r.enemies[2].hp=health;r.enemies[3].hp=7;
    setHand(r,'medic','carbine','precision',[2,2,4,5,6,1]);assert(handTarget(r,2));
    const plain=handPreview(r);assert(handSpecialize(r,'hunter'));
    const p=handPreview(r);const bonus=Math.min(3,health);
    assert(p.specialtyActive);assert.equal(p.directBonus,bonus);assert.equal(p.rolledDamage,plain.rolledDamage);
    assert.equal(p.armorSpent,plain.armorSpent);
    assert.equal(p.strikes[0].enemyId,2);assert.equal(p.strikes[0].directBonus,bonus);
    const expectedNormal=p.rolledDamage-p.armorSpent;
    assert.equal(p.damage,expectedNormal+bonus);
    assert.equal(p.afterEnemies[3].hp,7-Math.max(0,expectedNormal-(health-bonus)));
    assert.equal(p.pierced,armor?bonus:0);
    const fired=handAttack(r);assert.deepEqual(fired.strikes,p.strikes);assert(handCampaignValid(copy(r)));
    for(const edit of [s=>s.report.directBonus++,s=>s.report.strikes[0].directBonus=0,s=>s.report.specialtyActive=false]){
      const forged=copy(r);edit(forged);assert(!handCampaignValid(forged));
    }
  }
});
test('Hunter requires an exact Pair and the currently selected living target to be wounded',()=>{
  const r=handSixthTurn();r.enemies.forEach(e=>e.hp=10);r.enemies[4].hp=3;
  setHand(r,'spotter','carbine','smoke',[2,2,4,5,6,1]);assert(handSpecialize(r,'hunter'));
  assert.equal(handPreview(r).targetId,4);assert.equal(handPreview(r).directBonus,3);
  assert(handTarget(r,5));assert.equal(handPreview(r).directBonus,0);
  assert(handTarget(r,4));r.dice[0].face='medic';assert.equal(handPreview(r).directBonus,0);
  r.dice[1].face='marksman';r.dice[5].face='pip2';
  assert.equal(handPreview(r).pattern.key,'triple');assert.equal(handPreview(r).directBonus,0);
  r.dice[5].face='pip4';r.dice[6].face='pip4';
  assert.equal(handPreview(r).pattern.key,'twoPair');assert.equal(handPreview(r).directBonus,0);
});
test('Support saves surge ground while the damage, incoming fire and current losses match ordinary combat',()=>{
  for(const weapon of ['mortar','automatic']){
    for(const numbers of [[2,3,4,5,2],[1,2,3,4,5]]){
      const r=handSixthTurn();r.ground=4;r.armor=0;
      setHand(r,'medic',weapon,'smoke',numbers);const control=copy(r),old=handAttack(control);
      assert(handSpecialize(r,'support'));const p=handPreview(r),shot=handAttack(r);
      assert(p.specialtyActive);assert.equal(p.supportCover,0);assert.equal(p.cover,old.cover);
      assert.equal(p.retreatPrevented,2);assert.equal(p.retreat,0);assert.equal(old.retreat,2);
      assert.equal(p.directBonus,0);assert.equal(p.damage,old.damage);
      assert.equal(shot.pressure.hitAt,old.pressure.hitAt);assert.deepEqual(shot.enemyDice,old.enemyDice);
      assert.equal(shot.losses,old.losses);assert.equal(shot.endGround,old.endGround+2);assert(handCampaignValid(copy(r)));
      for(const edit of [s=>s.report.supportCover=2,s=>s.report.retreatPrevented=0,s=>s.report.specialtyActive=false,s=>s.report.cover++]){
        const forged=copy(r);edit(forged);assert(!handCampaignValid(forged));
      }
    }
  }
});
test('a straight only activates Support when it saves actual ground from the surviving surge',()=>{
  for(const [weapon,numbers,ground,turn,lastEnemy,expected] of [
    ['rifle',[1,2,3,4,5],2,6,false,0],
    ['automatic',[1,1,1,1,1],2,6,false,0],
    ['mortar',[1,2,3,4,5],2,7,false,0],
    ['mortar',[1,2,3,4,5],0,6,false,0],
    ['mortar',[1,2,3,4,5],2,6,true,0],
    ['mortar',[1,2,3,4,5],1,6,false,1]
  ]){
    const r=handSixthTurn();assert(handSpecialize(r,'support'));r.turn=turn;r.ground=ground;r.armor=0;
    if(lastEnemy)r.enemies.forEach((e,i)=>{e.hp=i===0?1:0;});
    setHand(r,'medic',weapon,'smoke',numbers);const p=handPreview(r);
    assert.equal(p.specialtyActive,expected>0);assert.equal(p.retreatPrevented,expected);
    assert.equal(p.supportCover,0);const shot=handAttack(r);assert.equal(shot.retreatPrevented,expected);
    assert(handCampaignValid(copy(r)));
  }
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
