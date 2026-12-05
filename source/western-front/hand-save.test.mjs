import {legacyCompany} from '../tests/legacy-hand.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {handNew,handAttack} from './hand-combat.mjs';
import {handRoll,handHold} from './hand-dice.mjs';
import {handLoad,handStore,handImport,handExport,handSaveKey,handHasPrevious} from './hand-save.mjs';
import {triNew} from './triad-rules.mjs';
import {triSaveKey,triExport} from './triad-save.mjs';

function handMemory(){
  const values=new Map();
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
}

test('a half-rolled hand and its holds survive export and a reload alongside a previous campaign',()=>{
  const store=handMemory(),previous=triExport(triNew(8));
  store.setItem(triSaveKey,previous);
  assert.equal(handHasPrevious(store),true);
  const run=handNew(204);
  const first=handStore(run,null,store);
  assert(handRoll(run,'numbers'));assert(handHold(run,4));
  const second=handStore(run,first,store);
  const loaded=handLoad(store);
  assert.deepEqual(loaded.run,run);assert.equal(loaded.token,second);
  assert.deepEqual(handImport(handExport(run)),run);
  assert.throws(()=>handStore(handNew(94),first,store),{code:'conflict'});
  assert.equal(store.getItem(triSaveKey),previous);
  assert.equal(handImport(previous),null);
  assert.equal(handImport('{"edition":"foothold-hands","version":1,"run":{}}'),null);
});

test('saving an attack preserves the exact enemy roll and the preceding turn for recovery',()=>{
  const store=handMemory(),run=handNew(57);
  assert(handRoll(run,'both'));
  const checkpoint=handStore(run,null,store);
  const receipt=handAttack(run);
  assert(receipt);
  handStore(run,checkpoint,store);
  assert.deepEqual(handLoad(store).run,run);
  store.setItem(handSaveKey,'truncated');
  const recovered=handLoad(store);
  assert.equal(recovered.recovered,true);
  assert.deepEqual(handAttack(recovered.run),receipt);
  handStore(recovered.run,recovered.token,store);
  assert.deepEqual(handLoad(store).run,run);
});

test('a resumed five-die hand keeps its faces and holds until the next number throw',()=>{
  const old=legacyCompany(17);handRoll(old,'both');old.dice.pop();handHold(old,7);
  const run=handImport(handExport(old));
  assert.deepEqual(run,old);
  handRoll(run,'action');assert.equal(run.dice.length,8);
  handRoll(run,'numbers');assert.equal(run.dice.length,9);assert(run.dice[8].face);
  assert.deepEqual(run.dice[7],old.dice[7]);assert.equal(run.rollsUsed,3);
  // All eight existing dice can be held when the physical sixth number die joins.
  const combined=handImport(handExport(old));
  combined.dice.forEach((die,i)=>{if(!die.held)assert(handHold(combined,i));});
  const held=structuredClone(combined.dice);
  assert(handRoll(combined,'both'));
  assert.deepEqual(combined.dice.slice(0,8),held);
  assert(combined.dice[8].face);
  assert.equal(combined.rollsUsed,2);
  assert.deepEqual(handImport(handExport(combined)),combined);
  const blank=legacyCompany(2);blank.dice.pop();const restored=handImport(handExport(blank));
  assert.equal(restored.dice.length,9);assert(restored.dice.every(d=>!d.face));
});
