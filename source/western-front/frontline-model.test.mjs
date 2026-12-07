import test from 'node:test';
import assert from 'node:assert/strict';
import {doctrines,positions,positionFor,rewardPosition,newRun,roll,order,undo,preview,commit,choose,valid,rewardIntent} from './frontline-model.mjs';

function hand(dice,doctrine='echo'){
  const r=newRun(9,doctrine);
  roll(r);r.dice=dice;return r;
}
test('manual roll, reversible planning, reroll locks chosen dice and preserves deterministic reload',()=>{
  const r=newRun(32);
  assert.deepEqual(r.dice,[]);assert.equal(order(r,'fire',0),false);assert.equal(commit(r),false);
  assert.ok(roll(r));const one=r.dice[0];
  assert.ok(order(r,'guard',0));assert.equal(order(r,'guard',1),false);
  assert.ok(undo(r));assert.ok(order(r,'fire',0));
  const restored=JSON.parse(JSON.stringify(r));
  assert.ok(roll(r));assert.ok(roll(restored));assert.deepEqual(r,restored);
  assert.equal(r.dice[0],one);assert.equal(undo(r),false);assert.equal(roll(r),false);
  assert.equal(order(r,'maneuver',0),false);assert.ok(order(r,'maneuver',1));
  assert.equal(order(r,'guard',2),false);
  assert.ok(commit(r));assert.equal(r.command,0);assert.ok(valid(r));
});
test('same dice can bank, block or attack, and a lethal strike cancels incoming damage',()=>{
  const r=hand([4,4,1,2,1]);
  order(r,'fire',0);order(r,'guard',1);
  const defended=preview(r);
  assert.equal(defended.block,12);assert.equal(defended.loss,0);
  assert.equal(defended.steps[1].link,'match');
  undo(r);order(r,'maneuver',1);assert.equal(preview(r).nextCarry,11);
  undo(r);undo(r);order(r,'maneuver',1);order(r,'fire',0);
  const exposed=preview(r);assert.equal(exposed.damage,12);assert.equal(exposed.loss,5);
  r.enemyHp=exposed.damage;assert.equal(preview(r).loss,0);assert.equal(preview(r).reply,0);
});
test('first-throw commitment banks a command and third order spends it',()=>{
  const r=hand([5,3,6,2,1]);
  order(r,'guard',0);commit(r);assert.equal(r.command,1);
  roll(r);order(r,'maneuver',0);order(r,'fire',1);order(r,'guard',2);
  assert.equal(preview(r).commandCost,1);assert.ok(undo(r));assert.equal(r.command,1);
  order(r,'guard',3);commit(r);assert.equal(r.command,0);
});
test('after a clear, the draft previews the exact next intent; the route survives reload',()=>{
  const r=hand([6,6,5,4,3]);r.enemyHp=1;order(r,'fire',0);commit(r);
  assert.equal(r.phase,'reward');assert.equal(r.offers.length,3);assert.ok(valid(r));
  assert.notEqual(rewardIntent(r,r.offers[0]).name,rewardIntent(r,r.offers[1]).name);
  for(const id of r.offers){
    const clone=structuredClone(r),expected=rewardIntent(clone,id);
    assert.ok(choose(clone,id));assert.ok(valid(clone));
    assert.deepEqual(preview(clone).intent,expected);assert.equal(choose(clone,id),false);
  }
});
test('only repeating an opener at an advanced position draws the watched reply',()=>{
  const r=hand([2,3,1,1,1]);r.stage=2;r.turn=2;
  r.last={steps:[{key:'guard'}]};
  const base=preview(r).intent.attack;
  assert.equal(preview(r).intent.watched,'guard');
  order(r,'guard',0);assert.equal(preview(r).intent.attack,base+5);
  undo(r);order(r,'fire',0);assert.equal(preview(r).intent.attack,base);
});
test('a saved kit and exact pending plan can resume through defeat or the final position',()=>{
  for(const doctrine of doctrines){
    const r=newRun(52,doctrine.id);let hands=0;
    while(r.phase==='battle'||r.phase==='reward'){
      if(r.phase==='reward'){choose(r,r.offers[0]);continue;}
      roll(r);order(r,'fire',0);order(r,'guard',1);
      const copy=JSON.parse(JSON.stringify(r));assert.ok(valid(copy));
      assert.deepEqual(preview(copy),preview(r));commit(copy);commit(r);
      assert.deepEqual(r,copy);assert.ok(valid(r));assert.ok(++hands<200);
    }
    assert.ok(['victory','defeat'].includes(r.phase));assert.ok(valid(r));
  }
});

test('Veteran marks a die value, applies the surcharge once and still cancels a lethal reply',()=>{
  const r=newRun(6,'relay',true);roll(r);
  const {marked,attack}=preview(r).intent;
  r.dice=[marked,marked,6,1,3];
  order(r,'fire',0);order(r,'guard',1);
  assert.equal(preview(r).intent.attack,attack+4);
  r.enemyHp=1;r.carry=8;assert.equal(preview(r).loss,0);
  const standard={...r};delete standard.veteran;
  assert.ok(valid(standard));assert.equal(preview(standard).intent.marked,null);
});

test('named effects distinguish a reroll build and survive the saved combat receipt',()=>{
  const r=hand([2,4,5,2,1],'echo');r.kit=['wind','casing'];
  order(r,'guard',0);roll(r);r.dice[1]=2;order(r,'fire',1);
  const p=preview(r);
  assert.equal(p.steps[1].power,12);
  assert.deepEqual(p.steps[1].procs.map(x=>x.id),['echo','wind','casing']);
  assert.equal(p.bypass,3);assert.equal(p.absorbed,1);
  commit(r);assert.deepEqual(r.last.steps[1].procs,p.steps[1].procs);
});

test('adjacent consecutive dice on the bell-charge beat interrupt exactly the next incoming attack',()=>{
  const r=hand([4,4,5,1,1]);r.stage=4;r.enemyHp=r.enemyMax=positions[4].hp;r.turn=1;
  order(r,'guard',0);order(r,'fire',1);
  const ordinary=preview(r).nextIntent.attack;
  assert.equal(preview(r).nextIntent.interrupted,false);
  undo(r);order(r,'fire',2);const plan=preview(r);
  assert.equal(plan.nextIntent.attack,ordinary-6);
  assert.ok(plan.procs.some(p=>p.id==='bell'));
  commit(r);const restored=JSON.parse(JSON.stringify(r));
  assert.ok(valid(restored));assert.equal(preview(restored).intent.attack,ordinary-6);
  roll(restored);order(restored,'guard',0);commit(restored);
  assert.equal(preview(restored).intent.interrupted,false);
});

test('Maneuver flips the printed face, while its links still read the printed pair',()=>{
  const r=hand([1,1,6,6,4]);
  order(r,'maneuver',0);order(r,'fire',1);
  const plan=preview(r);
  assert.equal(plan.steps[0].basePower,6);assert.equal(plan.steps[1].link,'match');
  assert.equal(plan.attack,13);
  undo(r);undo(r);order(r,'maneuver',2);order(r,'fire',3);
  assert.equal(preview(r).steps[0].basePower,1);assert.equal(preview(r).attack,13);
});

test('an earned signature replaces a regular offer before the boss and survives save/restore',()=>{
  const r=hand([6,6,3,2,1]);r.stage=3;r.kit=['light','patch'];r.enemyMax=positions[3].hp;r.enemyHp=1;
  order(r,'fire',0);commit(r);assert.equal(r.offers[0],'reprisal');assert.ok(valid(r));
  choose(r,'reprisal');const restored=JSON.parse(JSON.stringify(r));
  assert.ok(valid(restored));assert.equal(restored.stage,4);
  roll(restored);restored.dice=[6,2,2,3,1];order(restored,'fire',1);order(restored,'guard',0);
  const p=preview(restored);assert.equal(p.nextCarry,5);
  assert.ok(p.procs.some(item=>item.id==='reprisal'));commit(restored);assert.equal(restored.carry,5);
  assert.ok(valid(restored));
});

function clearBeforeFork(stage){
  const r=hand([6,5,4,3,2]);r.stage=stage;r.enemyMax=positions[stage].hp;r.enemyHp=1;
  order(r,'fire',0);commit(r);return r;
}
test('fork previews, receipts and reloads agree on both middle destinations and the boss',()=>{
  for(const [stage,left,right] of [[1,'bridge','bastion'],[2,'yard','tollhouse'],[3,'battery','battery']]){
    const draft=clearBeforeFork(stage);
    for(const [i,id] of draft.offers.entries()){
      const run=structuredClone(draft),room=rewardPosition(run,id);
      assert.equal(room.id,i===1?right:left);
      const predicted=rewardIntent(run,id);assert.equal(predicted.destination,room.name);
      assert.equal(predicted.rule,room.rule||'');assert.ok(choose(run,id));
      const restored=JSON.parse(JSON.stringify(run));assert.ok(valid(restored));
      assert.deepEqual(preview(restored).intent,predicted);
      assert.equal(positionFor(restored).id,room.id);assert.equal(preview(restored).enemy,room.name);
    }
  }
});
test('Bastion blocks Fire-first but Guard before Fire removes armor for that hand only',()=>{
  const r=clearBeforeFork(1);choose(r,r.offers[1]);roll(r);r.dice=[6,6,2,3,4];
  const armor=preview(r).intent.armor;assert.equal(armor,8);
  order(r,'fire',0);order(r,'guard',1);
  assert.equal(preview(r).intent.armor,armor);assert.equal(preview(r).damage,0);
  undo(r);undo(r);order(r,'guard',1);order(r,'fire',0);
  const plan=preview(r);assert.equal(plan.intent.armor,3);assert.equal(plan.damage,9);
  assert.ok(plan.steps[1].procs.some(p=>p.id==='gate'));
  commit(r);assert.equal(r.last.intent.armor,3);assert.equal(preview(r).intent.armor,5);
});
test('Tollhouse reduces its reply once for Fire-first, independent of a watched opener',()=>{
  const r=clearBeforeFork(2);choose(r,r.offers[1]);roll(r);r.dice=[3,5,2,4,1];
  const attack=preview(r).intent.attack;order(r,'guard',0);order(r,'fire',1);
  assert.equal(preview(r).intent.attack,attack);
  undo(r);undo(r);order(r,'fire',1);order(r,'guard',0);
  const plan=preview(r);assert.equal(plan.intent.attack,attack-4);assert.ok(plan.steps[0].procs.some(p=>p.id==='toll'));
  commit(r);assert.equal(r.last.intent.attack,attack-4);roll(r);
  const next=preview(r).intent.attack;order(r,'fire',0);assert.equal(preview(r).intent.attack,next+5-4);
});
test('old right-side saves keep their active encounter and an already offered route',()=>{
  const old=clearBeforeFork(1);delete old.forks;
  const reward=old.offers[1];assert.equal(rewardPosition(old,reward).id,'bridge');
  assert.ok(choose(old,reward));assert.equal(positionFor(old).id,'bridge');
  delete old.encounter;delete old.forks;assert.ok(valid(old));assert.equal(positionFor(old).id,'bridge');
  old.enemyHp=1;roll(old);old.dice=[6,6,2,3,4];order(old,'maneuver',2);order(old,'fire',0);commit(old);
  assert.equal(old.phase,'reward');
  assert.equal(rewardPosition(old,old.offers[1]).id,'tollhouse');
});
