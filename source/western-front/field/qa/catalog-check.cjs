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
  const types = options.types || ['weapon','field','field','supply','tactic'];
  const sources = options.sources || ['w-garand',null,null,'g-dressing','t-field-notes'];
  const levels = options.levels || [0,0,0,0,0];
  const holds = options.holds || [];
  return values.map((value,i) => ({value,id:'d'+i,type:types[i],source:sources[i],level:levels[i],held:holds.includes(i)}));
}
const base = {
  character:null,weapon:null,gear:null,tactics:[],enemy:[4,2],rerolls:0,actionsLeft:2,previous:[],
  hp:10,maxHp:15,squadSize:1,terrain:'road',turn:1,credits:5,enemyHp:20,enemyMaxHp:20,
  baseAttack:8,baseGuard:3,incoming:6,equips:0,rolls:tray([1,2,3,4,5])
};
assert.deepEqual([C.characters.length,C.weapons.length,C.tactics.length,C.gear.length],[21,21,21,9]);
assert.equal(Object.keys(C.byId).length,C.all.length);
assert.deepEqual([...new Set(C.all.map(e => e.unlock))].sort((a,b) => a-b),[0,1,2,3,6,9,12]);
assert.equal(C.all.filter(e => e.family==='Vehicle').length,4);
for (const card of C.all) {
  assert.equal(C.byId[card.id],card);
  assert.ok(card.name && card.description && card.pip >= 1 && card.pip <= 6 && Number.isInteger(card.unlock));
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
  rolls:tray([4,3,3,2,3],{holds:[3],levels:[1,0,0,2,0]})};
const convoyEffects = C.resolve(convoy);
assert.equal(convoyEffects.attack,3+6);
assert.equal(convoyEffects.guard,8);
assert.equal(convoyEffects.carryGuard,3);
assert.equal(convoyEffects.credits,1);
assert.equal(C.resolve({...base,weapon:'w-garand',rolls:tray([4,2,4,1,3],{levels:[1,0,0,0,0]})}).attack,6);
assert.equal(C.resolve({...base,weapon:'w-garand',rolls:tray([4,2,5,1,3],{levels:[1,0,0,0,0]})}).carryGuard,2);

// Each card must activate in feasible, bounded engine contexts and exhibit distinct outcomes.
const radii = ['road','woods','ridge','marsh','village','bridge','depot'];
const handTypes = ['field','weapon','tactic','supply'];
const signatures = new Map(C.all.map(card => [card.id,[]]));
const active = new Set();
const k = ['attack','guard','heal','credits','nextActions','carryGuard','incoming'];
for (let i=0; i<180; i++) {
  const types = Array.from({length:5},() => handTypes[random(4)]);
  const groups = {weapon:'w-garand',supply:'g-dressing',tactic:'t-field-notes',field:null};
  const values = Array.from({length:5},() => random(6)+1);
  const turn = 1+random(4), rerolls = random(3), equips = random(3-rerolls);
  const ctx = {...base, turn, rerolls, equips, actionsLeft:2-rerolls-equips,
    rolls:tray(values,{types,sources:types.map(t => groups[t]),holds:rerolls ? [0,1,2,3].filter(() => random(2)) : [],
      levels:values.map(() => random(3)===0 ? random(3)+1 : 0)}),
    terrain:radii[random(radii.length)], enemy:[random(6)+1,random(6)+1], enemyHp:1+random(25),
    hp:1+random(15),previous:turn>1 ? Array.from({length:5},() => random(6)+1) : [],
    squadSize:1+random(3),credits:random(18),baseGuard:random(6),baseAttack:2+random(8),incoming:random(12)};
  for (const card of C.all) {
    const slot = card.kind==='tactic' ? 'tactics' : card.kind;
    const input = {...ctx,[slot]:card.id};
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
// Draw order changes by kit, retaining every physical die and the pre-shuffle when no change is required.
const physical = ['field','weapon','weapon','field','field','tactic','supply','weapon'].map((type,i) =>
  ({id:'bag'+i,type,levels:[0,0,0,0,0,0]}));
const natural = physical.map(d => d.id);
const diverse = C.arrange(physical,{character:'char-park'});
assert.equal(new Set(diverse.slice(0,5).map(d => d.type)).size,4);
assert.deepEqual([...diverse.map(d => d.id)].sort(),[...natural].sort());
assert.deepEqual(physical.map(d => d.id),natural);
const fed = C.arrange(physical,{weapon:'w-vickers'});
assert.deepEqual(fed.slice(0,4).map(d=>d.id),natural.slice(0,4));
assert.equal(fed[4].type,'supply');
assert.deepEqual(C.arrange(fed,{weapon:'w-vickers'}),fed);
assert.deepEqual(C.arrange(physical,{}),physical);
const die = {levels:[0,1,2,3,0,0]}, shop = {gear:'g-workbench',tactics:['t-requisition']};
assert.deepEqual([C.forgeCost(3,die,1,shop),C.forgeCost(5,die,2,shop),C.forgeCost(8,die,3,shop),
  C.forgeCost(Infinity,die,4,shop)],[2,3,6,Infinity]);
assert.equal(C.forgeCost(5,die,2,{tactics:['t-requisition']}),5);
assert.equal(C.forgeCost(3,die,1,{gear:'g-workbench'}),3);
console.log('Four kit rules verified against bag order, physical die conservation and both upgrade paths.');
