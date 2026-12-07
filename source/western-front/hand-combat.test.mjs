import {legacyDice,legacyCompany,useLegacyRoster} from '../tests/legacy-hand.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {handExport,handImport} from './hand-save.mjs';
import {handInit,handRoll,handRandom,handOpeningRoll} from './hand-dice.mjs';
import {handRegroup,handPositions,handPipDivisor,handNew,handNewSupply,handNewCompany,handAttack,handAdvance,handPreview,handRewardPreview,handCampaignValid,handCanSpecialize,handSpecialize} from './hand-combat.mjs';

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
  assert.equal(r.enemyHP,r.maxEnemyHP);
  assert.equal(r.enemyHP,r.position.count*100);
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
    assert.equal(reply.afterEnemyHP,p.afterEnemyHP);
    assert.equal(handCampaignValid(r),true);
  }
});
test('crossing a health threshold removes one real die before the enemy replies',()=>{
  const r=legacyCompany(777);r.armor=0;r.enemyHP=205;
  setHand(r,'spotter','marksman','precision');
  const snapshot=copy(r),p=handPreview(r);
  assert.equal(p.beforeEnemyHP,205);assert.equal(p.afterEnemyHP,170);
  assert.deepEqual(r,snapshot);
  const receipt=handAttack(r);
  assert.equal(r.enemyHP,170);
  assert.deepEqual(receipt.enemyDice,[0,1].map(id=>{
    const value=1+Math.floor(handRandom(snapshot)*6);
    return {id,value,hit:value>=p.pressure.hitAt};
  }));
  assert.equal(r.rng,snapshot.rng);
  assert.equal(handCampaignValid(copy(r)),true);
  setHand(r,'medic','bazooka','smoke');
  assert.equal(handPreview(r).beforeEnemyHP,170);
  assert.deepEqual(handInit(777).rng,handNew(777).rng);
});
test('the same hand always removes the same health without consuming reply RNG',()=>{
  for(let seed=1;seed<=15;seed++){
    const r=handNew(seed);r.armor=0;setHand(r,'medic','carbine','smoke');
    const state=copy(r),forecast=handPreview(r);
    assert.deepEqual(state,r);
    assert.equal(forecast.afterEnemyHP,forecast.beforeEnemyHP-forecast.rolledDamage*10);
    assert.deepEqual(handPreview(copy(r)),forecast);
  }
});
test('medic and rally recover recent casualties once, while cover reduces current fire',()=>{
  const r=handNew(4);r.troops=r.maxTroops-4;setHand(r,'medic','bazooka','rally');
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
  r.armor=0;r.enemyHP=10;
  const last=handAttack(r);
  assert(last.win);assert.equal(last.retreat,0);assert.deepEqual(last.enemyDice,[]);
  assert.equal(last.endGround,6);assert.equal(r.phase,'reward');assert(handCampaignValid(r));
});
test('campaign can finish all six real formations, draft rewards once, and retain its dice modification',()=>{
  const r=handNew(8),picks=['fieldSix','scout','training','recruit','recruit'];
  const turns=[];
  for(let step=0;step<handPositions.length;step++){
    assert.equal(r.step,step);assert.equal(r.enemyHP,handPositions[step].count*100);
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
test('promotion and recruitment apply capacity before regrouping',()=>{
  const r=handNew(37),promotedCapacity=r.maxTroops+2;
  r.troops=10;r.armor=0;r.enemyHP=1;
  setHand(r,'medic','carbine','smoke');
  assert(handAttack(r).win);assert.equal(r.phase,'reward');
  const option=copy(r);
  assert.deepEqual(handRewardPreview(r,'training'),{troops:10+handRegroup,maxTroops:promotedCapacity,gain:handRegroup,rank:1});
  assert.deepEqual(handRewardPreview(r,'recruit'),{troops:19+handRegroup,maxTroops:promotedCapacity+2,gain:handRegroup+9,rank:1});
  assert.deepEqual(r,option);
  assert(handAdvance(r,'training'));assert.equal(r.troops,10+handRegroup);assert.equal(r.maxTroops,promotedCapacity);
  assert(handAdvance(option,'recruit'));assert.equal(option.troops,19+handRegroup);assert.equal(option.maxTroops,promotedCapacity+2);
  assert.equal(r.regroupGain,handRegroup);assert.equal(option.regroupGain,option.troops-10);
  assert(handCampaignValid(r));assert(handCampaignValid(option));
});
test('a modified action six can replace a lower number to score, with its tactic absent',()=>{
  const r=handNew(17);
  r.armor=0;r.enemyHP=10;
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
  assert.equal(handPreview(r).fieldSixMode,'pending');
  assert(handRoll(r,'numbers'));
  r.dice.slice(3).forEach(d=>d.face='pip4');
  const unused=handPreview(r);
  assert.equal(unused.fieldSixMode,'aim');assert.equal(unused.tactic,'precision');
  assert.equal(unused.pattern.usedAction,false);assert(unused.canFocus);
  assert.equal(unused.pierced,1);

  [6,6,6,6,4].forEach((value,i)=>{r.dice[i+3].face='pip'+value;});
  const used=handPreview(r);
  assert.equal(used.fieldSixMode,'number');assert.equal(used.tactic,null);
  assert(used.pattern.usedAction);assert.equal(used.canFocus,false);assert.equal(used.pierced,0);
  for(const [person,weapon] of [['spotter','carbine'],['medic','marksman']]){
    r.dice[0].face=person;r.dice[1].face=weapon;
    const aimed=handPreview(r);
    assert.equal(aimed.fieldSixMode,'number');assert(aimed.canFocus);assert.equal(aimed.pierced,1);
  }
  r.dice[0].face='medic';r.dice[1].face='carbine';
  r.dice.slice(3).forEach(d=>d.face='pip4');
  r.armor=0;
  const fired=handAttack(r);
  assert.equal(fired.fieldSixMode,'aim');assert(fired.canFocus);
  assert.equal(fired.damage,fired.rolledDamage);
  assert(handCampaignValid(copy(r)));
});
test('an old held Field Six resumes its number hand and counts only when it improves the category',()=>{
  const prior=legacyCompany(604);
  prior.phase='reward';
  assert(handAdvance(prior,'fieldSix'));
  setHand(prior,'medic','carbine','pip6',[1,2,3,4,5,1]);
  useLegacyRoster(prior);
  prior.dice[2].held=true;
  const restored=handImport(handExport(prior));
  assert(restored);
  assert.equal(restored.dice[2].face,'pip6');
  assert.equal(restored.dice[2].held,true);
  assert.equal(restored.enemyHP,prior.position.count*100);
  assert.equal(handPreview(restored).fieldSixMode,'aim');
  assert(handRoll(restored,'numbers'));
  [6,6,6,6,1,2].forEach((n,i)=>{restored.dice[i+3].face='pip'+n;});
  const shot=handAttack(restored);
  assert.equal(shot.fieldSixMode,'number');
  assert.equal(shot.pattern.usedAction,true);
  assert.deepEqual(handImport(handExport(restored)),restored);
});
test('all offered recovery previews respect the cap, current rank and one-time choices',()=>{
  const r=handNew(2);
  assert.equal(handRewardPreview(r,'recruit'),null);
  const ordinary=r.maxTroops+2,recruit=ordinary+2;
  r.phase='reward';r.troops=r.maxTroops-1;
  assert.deepEqual(handRewardPreview(r,'scout'),{troops:ordinary,maxTroops:ordinary,gain:3,rank:1});
  assert.deepEqual(handRewardPreview(r,'recruit'),{troops:recruit,maxTroops:recruit,gain:5,rank:1});
  assert.deepEqual(handRewardPreview(r,'fieldSix'),{troops:ordinary,maxTroops:ordinary,gain:3,rank:1});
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
test('Hunter adds direct damage on an aimed Pair, capped by remaining shared health',()=>{
  for(const health of [10,20,30,40,155]){
    for(const armor of [0,12]){
      const r=handSixthTurn();r.armor=armor;r.enemyHP=health;
      setHand(r,'medic','carbine','precision',[2,2,4,5,6,1]);
      const plain=handPreview(r);assert(handSpecialize(r,'hunter'));
      const p=handPreview(r),bonus=Math.min(30,health)/10;
      assert(p.specialtyActive);assert.equal(p.directBonus,bonus);assert.equal(p.rolledDamage,plain.rolledDamage);
      assert.equal(p.armorSpent,plain.armorSpent);
      const dealt=Math.min(health/10,p.rolledDamage-p.armorSpent+bonus);
      assert.equal(p.damage,dealt);
      assert.equal(p.afterEnemyHP,health-dealt*10);
      const fired=handAttack(r);assert.equal(fired.afterEnemyHP,p.afterEnemyHP);assert(handCampaignValid(copy(r)));
      for(const edit of [s=>s.report.directBonus++,s=>s.report.specialtyActive=false]){
        const forged=copy(r);edit(forged);assert(!handCampaignValid(forged));
      }
    }
  }
});
test('Hunter requires an exact Pair, Aim, and shared health below its maximum',()=>{
  const r=handSixthTurn();r.enemyHP=r.maxEnemyHP;
  setHand(r,'spotter','carbine','smoke',[2,2,4,5,6,1]);assert(handSpecialize(r,'hunter'));
  assert.equal(handPreview(r).directBonus,0);
  r.enemyHP--;assert.equal(handPreview(r).directBonus,3);
  r.dice[0].face='medic';assert.equal(handPreview(r).directBonus,0);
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
    if(lastEnemy)r.enemyHP=10;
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
    x=>x.enemyHP=x.maxEnemyHP+1,x=>x.enemyHP=11.5,x=>x.dice[1]=null,
    x=>x.report.pattern.slots=undefined,x=>x.report.pattern.values[0]=9,x=>x.report.pattern.numberSlots=[],
    x=>x.report.afterEnemyHP--,x=>x.report.enemyDice=[{}],x=>x.report.enemyDice[0].id=199,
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

test('spare throws buy cover, the preview quotes the actual loss odds and saves retain their rules',()=>{
  const kit=['scout','pistol','smoke'];
  const old=handNewSupply(77,kit),fresh=handNewCompany(77,kit);
  for(const run of [old,fresh])assert(handOpeningRoll(run,true));
  const legacy=handPreview(old);
  assert.equal(legacy.quickCover,undefined);
  assert.equal(legacy.pressure.dice,4);
  // Six enemy faces per die. Exhaustively count hits past cover for the issued hand.
  const lossOdds=(dice,hitAt,cover)=>{
    let counts=[1];
    for(let i=0;i<dice;i++){
      const next=Array(counts.length+1).fill(0);
      counts.forEach((count,hits)=>{
        next[hits]+=count*(hitAt-1);
        next[hits+1]+=count*(7-hitAt);
      });
      counts=next;
    }
    return counts.slice(cover+1).reduce((a,b)=>a+b,0)/6**dice;
  };
  for(const throwCount of [1,2,3]){
    const run=structuredClone(fresh);
    run.rollsUsed=throwCount;
    const p=handPreview(run);
    assert.equal(p.quickCover,3-throwCount);
    assert.equal(p.cover,legacy.cover+p.quickCover);
    assert.equal(p.pressure.dice,Math.ceil(p.afterEnemyHP/p.replySize));
    assert(Math.abs(p.pressure.lossChance-lossOdds(p.pressure.dice,p.pressure.hitAt,p.cover))<1e-10);
    const report=handAttack(run);
    assert.equal(report.cover,p.cover);
    assert.equal(report.pressure.lossChance,p.pressure.lossChance);
    assert(handCampaignValid(JSON.parse(JSON.stringify(run))));
  }
  assert(handAttack(old));
  assert(handCampaignValid(old));
  old.report.quickCover=2;
  assert.equal(handCampaignValid(old),false);
});
