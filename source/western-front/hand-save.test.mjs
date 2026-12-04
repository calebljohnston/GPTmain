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
