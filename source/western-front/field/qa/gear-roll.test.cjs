'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../field-engine.js');
const C=require('../field-catalog.js');

function step(s,type,details={}) {
  assert.ok(E.act(s,{type,...details}),type);
  assert.ok(E.validate(JSON.parse(JSON.stringify(s))),type+' is resumable');
}
function rejected(s,action) {
  const snapshot=JSON.stringify(s);
  assert.equal(E.act(s,action),false,action.type);
  assert.equal(JSON.stringify(s),snapshot,'rejected '+action.type+' changed the saved run');
}
function loose(s,type,source,levels=Array(6).fill(0)) {
  const die={id:'d'+(++s.serial),type,source,levels:[...levels]};
  s.bag.push(die);
  return die;
}
function opening(seed) {
  const s=E.newRun(seed,{},'char-lane','w-garand');
  step(s,'enter',{id:s.routes[0].id});
  return s;
}

test('a gear roll reveals the actual physical items before any attack or enemy dice exist',()=>{
  const s=opening(6);
  rejected(s,{type:'roll-attack'});
  step(s,'roll-gear');
  assert.equal(s.battleStep,'gear');
  assert.deepEqual(s.hand,[]);assert.deepEqual(s.enemy.dice,[]);
  assert.equal(s.kitRoll.length,1);
  assert.equal(s.kitRoll[0].id,s.squad[0].worn.weapon);
  assert.equal(E.preview(s),null);
  for(const type of ['roll-gear','commit','reroll','claim-position'])rejected(s,{type});
  const gear=structuredClone(s.kitRoll), saved=structuredClone(s);
  step(s,'roll-attack'); step(saved,'roll-attack');
  assert.equal(s.hand.length,5);assert.equal(s.enemy.dice.length,2);
  assert.deepEqual(s,saved);assert.deepEqual(s.kitRoll,gear);
  for(const type of ['roll-attack','roll-gear','issue','equip'])rejected(s,{type,kind:'weapon',id:gear[0].id});
  for(const die of s.hand.slice(1))step(s,'hold',{id:die.id});
  step(s,'reroll');assert.deepEqual(s.kitRoll,gear);
  step(s,'commit');assert.deepEqual(s.kitRoll,gear);
  if(s.battleOutcome==='continue'){
    rejected(s,{type:'roll-attack'});
    step(s,'roll-gear');assert.deepEqual(s.hand,[]);assert.deepEqual(s.enemy.dice,[]);
  }
});

test('a loose die can supply the active weapon, its own face upgrade and its own signature',()=>{
  const seen=new Set();
  for(let seed=0;seed<36;seed++){
    const s=opening(seed);
    const carbine=loose(s,'weapon','w-carbine',Array(6).fill(2));
    const dressing=loose(s,'supply','g-dressing');
    const notes=loose(s,'tactic','t-field-notes');
    const original=structuredClone(s.squad[0]);
    step(s,'roll-gear');
    const [weapon,supply,tactic]=E.equippedRolls(s);
    seen.add(weapon.source);
    assert.equal(supply.id,dressing.id);assert.equal(tactic.id,notes.id);
    assert.deepEqual(s.squad[0],original,'a draw changed the persistent loadout');
    if(weapon.id!==carbine.id)continue;
    assert.equal(weapon.level,2);
    const stats=E.itemRollStats(weapon),rated=C.itemStats('w-carbine');
    assert.equal(stats.attack,rated.attack+E.diePoints(weapon).bonusAttack);
    step(s,'roll-attack');
    const p=E.preview(s);
    assert.equal(p.base.gearAttack,rated.attack+C.itemStats(dressing.source).attack+C.itemStats(notes.source).attack);
    assert.equal(p.base.gearHeal,C.itemStats(dressing.source).heal);
    assert.equal(p.base.gearGuard,C.itemStats(notes.source).guard+C.itemStats(dressing.source).guard);
    assert.ok(p.effects.some(effect=>effect.id==='w-carbine'));
    assert.ok(!p.effects.some(effect=>effect.id==='w-garand'));
    assert.ok(p.effects.some(effect=>effect.id==='t-field-notes'));
    assert.ok(p.effects.some(effect=>effect.id==='base-'+carbine.id));
  }
  assert.deepEqual([...seen].sort(),['w-carbine','w-garand']);
});

test('a companion reserves their physical die; a different lead can draw the next exchange exactly once',()=>{
  const s=opening(3), first=s.squad[0], originalWeapon=s.bag[0];
  const ownCarbine=loose(s,'weapon','w-carbine'),spareCarbine=loose(s,'weapon','w-carbine');
  s.squad.push({id:'char-ortiz',hp:15,maxHp:15,weapon:'w-carbine',gear:null,tactic:null,worn:{weapon:ownCarbine.id}});
  assert.deepEqual(E.gearPool(s,'weapon',0).map(d=>d.id),[originalWeapon.id,spareCarbine.id]);
  assert.deepEqual(E.gearPool(s,'weapon',1).map(d=>d.id),[ownCarbine.id,spareCarbine.id]);
  step(s,'roll-gear');assert.notEqual(s.kitRoll[0].id,ownCarbine.id);
  const bad=structuredClone(s);bad.kitRoll[0]={...s.wornRolls.find(d=>d.id===ownCarbine.id)};
  assert.equal(E.validate(bad),false);
  rejected(s,{type:'actor',index:1});
  s.enemy.hp=s.enemy.maxHp=100;
  step(s,'roll-attack');step(s,'commit');
  assert.equal(s.battleOutcome,'continue');
  const receipt=structuredClone(s.last);
  rejected(s,{type:'roll-gear',index:2});
  step(s,'roll-gear',{index:1});assert.deepEqual(s.last,receipt);
  assert.equal(s.actor,1);assert.notEqual(s.kitRoll[0].id,first.worn.weapon);
  rejected(s,{type:'roll-gear',index:0});
});

test('redrawing one type spends an order and changes only that slot before the attack',()=>{
  const s=E.newRun(23,{...E.mergeMeta(),best:2},'char-lane','w-garand');
  loose(s,'weapon','w-carbine');
  step(s,'enter',{id:s.routes[0].id});step(s,'roll-gear');
  const other=s.kitRoll.filter(d=>d.type!=='weapon').map(d=>({...d}));
  const carried=structuredClone(s.squad), orders=s.orders;
  assert.equal(other.length,2);
  assert.equal(E.canIssue(s,'weapon'),true);
  step(s,'issue',{kind:'weapon'});
  assert.equal(s.orders,orders-1);assert.equal(s.equips,1);
  assert.deepEqual(s.kitRoll.filter(d=>d.type!=='weapon'),other);
  assert.deepEqual(s.squad,carried); assert.deepEqual(s.hand,[]);assert.deepEqual(s.enemy.dice,[]);
  const kit=structuredClone(s.kitRoll);
  step(s,'roll-attack');assert.deepEqual(s.kitRoll,kit);
  assert.equal(E.canIssue(s,'weapon'),false);
});
