/* Run with node qa/catalog-check.cjs from the field edition. No dependencies. */
'use strict';
const assert = require('node:assert/strict');
const C = require('../field-catalog.js');

let seed = 0x24AB7139;
function random(n) {
  seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
  return Math.floor(seed / 0x100000000 * n);
}
function tray(values, options={}) {
  const levels=options.levels || [0,0,0,0,0],holds=options.holds || [];
  return values.map((value,i)=>({value,id:'d'+i,type:'field',source:null,level:levels[i],held:holds.includes(i)}));
}
function gear(values,levels,sources=['w-garand','g-dressing','t-field-notes']){
  return ['weapon','supply','tactic'].map((type,i)=>({id:'g'+i,type,source:sources[i],value:values[i],level:levels[i]}));
}
const base = {
  character:null,weapon:null,gear:null,tactics:[],enemy:[4,2],rerolls:0,actionsLeft:2,previous:[],
  hp:10,maxHp:15,squadSize:1,terrain:'road',turn:1,credits:5,enemyHp:20,enemyMaxHp:20,
  baseAttack:8,baseGuard:3,incoming:6,equips:0,rolls:tray([1,2,3,4,5])
};
assert.deepEqual([C.characters.length,C.weapons.length,C.tactics.length,C.gear.length],[21,21,21,9]);
assert.equal(Object.keys(C.byId).length,C.all.length);
assert.deepEqual([...new Set(C.all.map(e => e.legacyUnlock))].sort((a,b) => a-b),[0,1,2,3,6,9,12]);
assert.equal(C.all.filter(e=>e.unlock===1).length,1);
for(const fort of [6,12,18,24,30,36]) {
  assert.ok(C.all.filter(e=>e.unlock===fort).length>=3,'multiple discoveries per fort');
}
assert.equal(Math.max(...C.all.map(e=>e.unlock)),36);
assert.equal(C.all.filter(e => e.family==='Vehicle').length,4);
for (const card of C.all) {
  assert.equal(C.byId[card.id],card);
  assert.ok(card.name && card.description && card.pip >= 1 && card.pip <= 6 && Number.isInteger(card.unlock));
  const stats = C.itemStats(card.id);
  assert.ok(Object.isFrozen(stats));
  const positive = Object.entries(stats).filter(([,value])=>value>0);
  assert.ok(Object.values(stats).every(value=>Number.isInteger(value) && value>=0),card.id);
  if(card.kind==='character') {
    assert.equal(C.statLabel(card.id),'');
  } else {
    assert.ok(positive.length>0,card.name+' needs a combat contribution before its special effect');
    if(card.kind==='weapon') assert.ok(stats.attack>0,card.name+' needs attack power');
    const units={attack:n=>n+' attack',guard:n=>n+' block',heal:n=>'Heal '+n+' HP'};
    assert.equal(C.statLabel(card.id),positive.map(([key,value])=>units[key](value)).join(' · '));
  }
}

// Three build reversals on identical hands, checking the public hooks used by combat.
const relief = {...base,character:'char-ortiz',weapon:'w-welrod'};
const one = C.resolve({...relief,rolls:tray([1,2,3,4,5])});
const two = C.resolve({...relief,rolls:tray([1,1,3,4,5])});
assert.equal(one.incoming,-3);
assert.equal(two.incoming,0);
assert.equal(two.heal,2);
assert.equal(two.carryGuard,3);
const cipher = {...base,character:'char-keys',weapon:'w-enfield',rolls:tray([6,1,5,5,2],{holds:[0]})};
assert.deepEqual(C.shape(cipher),[1,1,5,5,2]);
assert.equal(C.resolve(cipher).attack,6);
assert.equal(C.resolve(cipher).guard,2);
assert.equal(C.resolve({...cipher,rolls:tray([6,1,5,5,2])}).attack,0);
const convoy = {...base,character:'char-long',weapon:'w-vickers',tactics:['t-supply-line'],
  rolls:tray([4,3,3,2,3],{holds:[3],levels:[1,0,0,0,0]}),
  gearRolls:gear([4,2,5],[0,2,0],['w-vickers','g-dressing','t-supply-line'])};
const convoyEffects = C.resolve(convoy);
assert.equal(convoyEffects.attack,3+6);
assert.equal(convoyEffects.guard,6);
assert.equal(convoyEffects.carryGuard,3);
assert.equal(convoyEffects.credits,1);
assert.equal(C.resolve({...base,weapon:'w-garand',gearRolls:gear([4,2,1],[1,0,0]),rolls:tray([4,2,4,1,3])}).attack,6);
assert.equal(C.resolve({...base,weapon:'w-garand',gearRolls:gear([4,2,1],[1,0,0]),rolls:tray([4,2,5,1,3])}).carryGuard,2);

// Each card must activate in feasible, bounded engine contexts and exhibit distinct outcomes.
const radii = ['road','woods','ridge','marsh','village','bridge','depot'];
const signatures = new Map(C.all.map(card => [card.id,[]]));
const active = new Set();
const k = ['attack','guard','heal','credits','nextActions','carryGuard','incoming'];
for (let i=0; i<180; i++) {
  const gearRolls=gear(Array.from({length:3},()=>random(6)+1),Array.from({length:3},()=>random(3)));
  const values = Array.from({length:5},() => random(6)+1);
  const turn = 1+random(4), rerolls = random(3), equips = random(3-rerolls);
  const ctx = {...base, turn, rerolls, equips, actionsLeft:2-rerolls-equips,
    gearRolls,rolls:tray(values,{holds:rerolls ? [0,1,2,3].filter(() => random(2)) : [],
      levels:values.map(() => random(3)===0 ? random(3)+1 : 0)}),
    terrain:radii[random(radii.length)], enemy:[random(6)+1,random(6)+1], enemyHp:1+random(25),
    hp:1+random(15),previous:turn>1 ? Array.from({length:5},() => random(6)+1) : [],
    squadSize:1+random(3),credits:random(18),baseGuard:random(6),baseAttack:2+random(8),incoming:random(12)};
  for (const card of C.all) {
    const slot = card.kind==='tactic' ? 'tactics' : card.kind;
    const type=card.kind==='gear'?'supply':card.kind;
    const rolls=gearRolls.map(d=>d.type===type?{...d,source:card.id}:d);
    const input={...ctx,gearRolls:rolls,[slot]:card.kind==='tactic'?[card.id]:card.id};
    const before = JSON.stringify(input);
    const result = C.resolve(input);
    const pips = C.shape(input);
    assert.equal(JSON.stringify(input),before,card.id+' mutated its input');
    assert.ok(k.every(key => Number.isFinite(result[key])),card.id+' generated a nonnumeric delta');
    assert.ok(pips.every(pip => Number.isInteger(pip) && pip >= 1 && pip <= 6));
    const signature = [...k.map(key => result[key]),...pips].join('.');
    signatures.get(card.id).push(signature);
    if (result.effects.some(e => e.id===card.id)) active.add(card.id);
  }
}
assert.deepEqual(C.all.filter(card => !active.has(card.id)).map(x => x.id),[]);
const signatureSet = new Set([...signatures.values()].map(rows => rows.join('|')));
assert.equal(signatureSet.size,C.all.length,'Two catalogue entries were mechanically indistinguishable on every fixture.');
console.log(C.all.length+' active catalogue entries; '+signatureSet.size+' distinct behavior signatures; 180 deterministic boards; 3 cross-slot builds verified.');
const die = {levels:[0,1,2,3,0,0]}, shop = {gear:'g-workbench',tactics:['t-requisition']};
assert.deepEqual([C.forgeCost(3,die,1,shop),C.forgeCost(5,die,2,shop),C.forgeCost(8,die,3,shop),
  C.forgeCost(Infinity,die,4,shop)],[2,3,6,Infinity]);
assert.equal(C.forgeCost(5,die,2,{tactics:['t-requisition']}),5);
assert.equal(C.forgeCost(3,die,1,{gear:'g-workbench'}),3);
console.log('Both forge discount paths verified.');
