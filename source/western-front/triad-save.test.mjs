import test from 'node:test';
import assert from 'node:assert/strict';
import {triNew, triRoll} from './triad-rules.mjs';
import {triLoad, triStore, triExport, triImport, triLegacyAvailable, triSaveKey} from './triad-save.mjs';

function memory() {
  const items = new Map();
  return {
    getItem(key) { return items.get(key) ?? null; },
    setItem(key,value) { items.set(key,String(value)); }
  };
}

test('three editions can coexist, and an unrolled operation resumes without consuming the opening throw', () => {
  const storage = memory();
  const legacy = JSON.stringify({diceRun:{phase:'battle'}, r:null});
  storage.setItem('foothold.western-front.v1', legacy);
  assert.equal(triLegacyAvailable(storage), true);
  const run = triNew(54);
  const token = triStore(run, null, storage);
  assert.deepEqual(triLoad(storage), {run,token,recovered:false,broken:false});
  assert.equal(triLoad(storage).run.rollsUsed,0);
  assert.equal(storage.getItem('foothold.western-front.v1'),legacy);
  assert.deepEqual(triImport(triExport(run)),run);
  assert.equal(triImport(legacy),null);
});

test('restores the previous valid turn and rejects a stale tab without overwriting the active company', () => {
  const storage=memory(), run=triNew(18);
  const before=triStore(run,null,storage);
  assert.ok(triRoll(run));
  const after=triStore(run,before,storage);
  assert.throws(()=>triStore(triNew(19),before,storage),{code:'conflict'});
  assert.equal(storage.getItem(triSaveKey),after);
  storage.setItem(triSaveKey,'torn save');
  const recovered=triLoad(storage);
  assert.equal(recovered.recovered,true);
  assert.equal(recovered.run.rollsUsed,0);
  assert.ok(triRoll(recovered.run));
  assert.equal(triStore(recovered.run,recovered.token,storage),after);
  storage.setItem('foothold.western-front.v1','broken');
  storage.setItem('foothold.western-front.v1.previous',JSON.stringify({hq:{marks:1}}));
  assert.ok(triLegacyAvailable(storage));
});
