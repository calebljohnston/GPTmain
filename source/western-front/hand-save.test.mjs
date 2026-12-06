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

test('Supply Run has independent autosave, backups and stale-write detection on the same origin',async t=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{documentElement:{dataset:{footholdBuild:'western-front-supply-1'}}}});
  t.after(()=>{if(descriptor)Object.defineProperty(globalThis,'document',descriptor);else delete globalThis.document;});
  const supply=await import('./hand-save.mjs?supply-page');
  const {handNewSupply}=await import('./hand-combat.mjs');
  const storage=handMemory(),main=handNew(511,true),patrol=handNewSupply(511);
  const a=handStore(main,null,storage),b=supply.handStore(patrol,null,storage);
  assert.notEqual(handSaveKey,supply.handSaveKey);
  assert.equal(supply.handImport(a),null);assert.equal(handImport(b),null);
  assert.throws(()=>supply.handStore(main,b,storage));assert.throws(()=>handStore(patrol,a,storage));
  assert.equal(storage.getItem(handSaveKey),a);assert.equal(storage.getItem(supply.handSaveKey),b);

  const forged=JSON.parse(b);
  forged.edition=JSON.parse(a).edition;
  assert.equal(handImport(JSON.stringify(forged)),null);
  const wrongRun=JSON.parse(b);
  wrongRun.run=main;
  assert.equal(supply.handImport(JSON.stringify(wrongRun)),null);

  assert(handRoll(patrol,'both'));assert(handHold(patrol,0));assert(handHold(patrol,4));
  const after=supply.handStore(patrol,b,storage);
  assert.deepEqual(supply.handLoad(storage).run,patrol);
  assert.deepEqual(supply.handImport(supply.handExport(patrol)),patrol);
  assert.throws(()=>supply.handStore(handNewSupply(321),b,storage),{code:'conflict'});
  storage.setItem(supply.handSaveKey,'incomplete');
  const previous=supply.handLoad(storage);
  assert(previous.recovered);assert.deepEqual(previous.run,supply.handImport(b));
  assert.equal(handLoad(storage).token,a);
  assert.equal(storage.getItem(handSaveKey+'.previous'),null);
  assert.notEqual(after,previous.token);
});

test('the main campaign and archived build open their own saves',async t=>{
  const documentDescriptor=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{documentElement:{dataset:{footholdBuild:'western-front-supply-2'}}}});
  t.after(()=>{
    if(documentDescriptor)Object.defineProperty(globalThis,'document',documentDescriptor);else delete globalThis.document;
  });

  const main=await import('./hand-save.mjs?main-game');
  const storage=handMemory(),earlier=handNew(53,true);
  assert(handRoll(earlier,'both'));assert(handHold(earlier,4));
  const earlierToken=handStore(earlier,null,storage);
  assert(main.handSupplyMode);
  assert.equal(main.handLoad(storage).run,null);
  storage.setItem(triSaveKey,triExport(triNew(2)));
  assert.equal(main.handHasPrevious(storage),false);

  const {handNewSupply}=await import('./hand-combat.mjs');
  const patrol=handNewSupply(71),patrolToken=main.handStore(patrol,null,storage);
  globalThis.document.documentElement.dataset.footholdBuild='western-front-hands-49';
  const classic=await import('./hand-save.mjs?classic-route');
  assert.equal(classic.handSupplyMode,false);
  assert.equal(classic.handSaveKey,handSaveKey);
  assert.deepEqual(classic.handLoad(storage).run,earlier);
  assert.equal(classic.handLoad(storage).token,earlierToken);
  assert.equal(main.handLoad(storage).token,patrolToken);
  assert.deepEqual(main.handLoad(storage).run,patrol);
});
