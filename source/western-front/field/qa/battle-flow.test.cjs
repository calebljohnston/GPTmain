'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../field-engine.js');
const previousOpening=require('./previous-opening.json');

function checked(s,type,extra={}) {
  assert.ok(E.act(s,{type,...extra}),type);
  assert.ok(E.validate(JSON.parse(JSON.stringify(s))),type+' should survive a reload');
}

function blocked(s,actions) {
  const before=JSON.stringify(s);
  for(const type of actions) assert.equal(E.act(s,{type,id:s.hand[0]?.id,index:0,kind:'weapon'}),false,type);
  assert.equal(JSON.stringify(s),before,'a blocked tap must leave the saved exchange intact');
}

test('arrival waits, a shot persists, and the remaining group has fewer dice',()=>{
  const s=E.newRun(2,{},'char-lane','w-carbine'), originalRng=s.rng;
  checked(s,'enter',{id:s.routes[0].id});
  assert.equal(s.battleStep,'ready');
  assert.equal(s.rng,originalRng);
  assert.deepEqual(s.hand,[]);assert.deepEqual(s.enemy.dice,[]);
  assert.equal(E.preview(s),null);
  blocked(s,['commit','reroll','equip','end-battle','claim-position']);
  checked(s,'roll-gear');
  checked(s,'roll-attack');
  assert.equal(s.turn,1);assert.equal(s.hand.length,5);assert.equal(s.enemy.dice.length,2);
  blocked(s,['roll-attack','claim-position']);
  const p=E.preview(s),faceSnapshot=structuredClone([s.hand,s.kitRoll,s.enemy.dice]),rng=s.rng;
  checked(s,'commit');
  assert.equal(s.battleStep,'result');assert.equal(s.battleOutcome,'continue');
  assert.equal(s.last.attack,p.attack);assert.equal(s.rng,rng);
  assert.equal(s.last.lineBefore.name,'Beach sentries');assert.equal(s.last.lineAfter.name,'Roadblock crew');
  assert.equal(s.last.lineAfter.hp,s.last.enemyAfter,'damage spills into the next group');
  assert.equal(s.turn,1);assert.equal(s.depth,0);assert.equal(E.preview(s),null);
  assert.deepEqual([s.hand,s.kitRoll,s.enemy.dice],faceSnapshot);
  blocked(s,['commit','hold','reroll','equip','issue','actor','end-battle','claim-position']);
  checked(s,'roll-gear');
  checked(s,'roll-attack');
  assert.equal(s.battleStep,'aim');assert.equal(s.turn,2);assert.equal(s.enemy.dice.length,1);
  checked(s,'commit');
  while(s.battleOutcome==='continue' && s.turn<10){checked(s,'roll-gear');checked(s,'roll-attack');checked(s,'commit');}
  assert.equal(s.battleOutcome,'secured');
  const coins=s.coins;
  blocked(s,['commit','roll-attack','end-battle','reward','leave']);
  checked(s,'claim-position');
  assert.equal(s.phase,'camp');assert.equal(s.depth,1);assert.equal(s.history.length,1);
  assert.equal(s.coins,coins+s.last.captureReward);
  blocked(s,['commit','roll-attack','claim-position']);
});

test('a last soldier can fall in a saved exchange with both sides eliminated',()=>{
  const s=E.newRun(4,{},'char-lane','w-garand');
  checked(s,'enter',{id:s.routes[0].id});checked(s,'roll-gear');checked(s,'roll-attack');
  s.squad[0].hp=1;s.enemy.hp=1;s.orders=0;s.enemy.dice=[6];
  for(const d of s.hand){d.value=5;d.level=0;}
  assert.ok(E.preview(s).hurt>=1);
  checked(s,'commit');
  assert.equal(s.battleOutcome,'defeat');assert.equal(s.last.capturedBy,null);assert.equal(s.enemy.hp,0);
  blocked(s,['roll-attack','claim-position','commit']);
  const invalid=structuredClone(s);invalid.battleOutcome='secured';assert.equal(E.validate(invalid),false);
  checked(s,'end-battle');
  assert.equal(s.phase,'over');assert.equal(s.depth,0);
});

test('adopting existing prepared dice preserves the exact roll and the original defender',()=>{
  const v6=E.newRun(42);
  delete v6.battleFlowVersion;
  checked(v6,'enter',{id:v6.routes[0].id});
  assert.equal(v6.enemy.maxHp,17);
  for(const s of [v6,structuredClone(previousOpening)]){
    assert.ok(E.validate(s));
    const old=structuredClone(s),before=E.preview(s);
    assert.equal(E.adoptBattleFlow(s),s);
    assert.deepEqual(s,{...old,battleFlowVersion:1,battleStep:'aim',battleOutcome:null});
    assert.deepEqual(E.preview(s),before);
    assert.equal(E.battleLine(s),null);
    assert.ok(E.validate(s));
    E.adoptBattleFlow(s);
    assert.deepEqual(E.preview(s),before);
    checked(s,'commit');
    assert.equal(s.battleStep,'result');assert.equal(s.last.attack,before.attack);
    assert.equal(s.last.lineBefore,null);
    blocked(s,['commit']);
  }
});

test('continuing a published v7 attack honors its dealt forecast before the next gear roll',()=>{
  const s=structuredClone(require('./previous-exchange.json'));
  const hand=structuredClone(s.hand),kit=structuredClone(s.kitRoll),enemy=structuredClone(s.enemy),rng=s.rng;
  assert.ok(E.validate(s));
  E.adoptBattleFlow(s);
  assert.deepEqual([s.hand,s.kitRoll,s.enemy,s.rng],[hand,kit,enemy,rng]);
  assert.equal(E.preview(s).attack,18);assert.equal(E.preview(s).guard,3);
  checked(s,'commit');
  assert.equal(s.last.enemyBefore-s.last.enemyAfter,18);
  assert.equal(s.battleOutcome,'continue');
  blocked(s,['roll-attack','commit']);
  checked(s,'roll-gear');
  assert.equal(s.battleStep,'gear');assert.deepEqual(s.hand,[]);
  checked(s,'roll-attack');
  assert.equal(s.battleStep,'aim');assert.equal(s.turn,2);
});

test('existing landing campaigns adopt the new combat rules on the map, never mid-exchange',()=>{
  const run=E.newRun(12,{},'char-lane','w-garand',{basicLanding:true});
  delete run.combatVersion;
  const onMap=structuredClone(run);
  E.adoptBattleFlow(onMap);
  assert.equal(onMap.combatVersion,2);
  assert.ok(E.act(run,{type:'enter',id:run.routes[0].id}));
  assert.ok(E.act(run,{type:'roll-gear'}));
  assert.ok(E.act(run,{type:'roll-attack'}));
  const shown=E.preview(run);
  E.adoptBattleFlow(run);
  assert.deepEqual(E.preview(run),shown);
  assert.equal(run.combatVersion,undefined);
  while(run.phase==='battle'){
    const action=run.battleStep==='aim'?'commit':run.battleStep==='gear'?'roll-attack':run.battleOutcome==='secured'?'claim-position':'roll-gear';
    assert.ok(E.act(run,{type:action}));
  }
  assert.ok(E.act(run,{type:'reward',id:E.rewards(run)[0].id}));
  assert.ok(E.act(run,{type:'leave'}));
  assert.equal(run.combatVersion,2);
  assert.ok(E.validate(run));
});
