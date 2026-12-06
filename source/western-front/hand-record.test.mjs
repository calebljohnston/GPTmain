import assert from 'node:assert/strict';
import test from 'node:test';
import {handNew,handAttack,handAdvance,handCampaignValid,handPositions} from './hand-combat.mjs';
import {handRoll} from './hand-dice.mjs';
import {handBeginRecord,handRecordFor,handRecordTitle,handRecordDebrief} from './hand-record.mjs';
import {handExport,handImport,handLoad,handSaveKey,handStore} from './hand-save.mjs';

function recordMemory(){
  const values=new Map();
  return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
}
function recordWinPosition(r){
  r.armor=0;
  r.enemyHP=10;
  if(!r.rollsUsed)handRoll(r,'both');
  r.dice[0].face='rifleman'; // Keep this record fixture focused on a guaranteed capture.
  assert(handAttack(r).win);
  assert(handCampaignValid(r));
}
function recordLoss(r){
  for(let rng=1;rng<500;rng++){
    const copy=structuredClone(r);
    copy.troops=1;copy.rng=rng;handRoll(copy,'both');
    if(handAttack(copy).defeat){assert(handCampaignValid(copy));return copy;}
  }
  throw Error('Missing deterministic loss fixture');
}

test('capture records the position before marching, and restart keeps the best without counting an unfinished attempt',()=>{
  const store=recordMemory(),r=handBeginRecord(handNew(7));
  let token=handStore(r,null,store);
  assert.equal(handRecordTitle(r),'');recordWinPosition(r);
  token=handStore(r,token,store);assert.deepEqual(handRecordFor(r),{best:1,finished:{}});
  assert.match(handRecordTitle(r),/Best 1\/6/);assert.equal(handRecordDebrief(r),'');
  handAdvance(r,'fieldSix');token=handStore(r,token,store);
  const replacement=handBeginRecord(handNew(7),r);assert.notEqual(replacement.operationId,r.operationId);
  token=handStore(replacement,token,store);
  assert.deepEqual(handRecordFor(handLoad(store).run),{best:1,finished:{}});
  assert.deepEqual(handRecordFor(handImport(handExport(replacement))),{best:1,finished:{}});
  assert.equal(handStore(replacement,token,store),token);
});
test('repeated defeat, restore, reload and alternate finish keep a single completed operation',()=>{
  const store=recordMemory(),r=handBeginRecord(handNew(12)),start=handExport(r);
  const lost=recordLoss(r);
  let token=handStore(lost,null,store);
  assert.deepEqual(handRecordFor(lost).finished,{[r.operationId]:0});
  const savedLoss=handExport(lost),restoredLoss=handImport(savedLoss);
  token=handStore(restoredLoss,token,store);assert.equal(token,handStore(handLoad(store).run,token,store));
  assert.match(handRecordTitle(restoredLoss),/0 won \/ 1 finished/);
  const retry=handImport(start);
  token=handStore(retry,token,store);
  for(let step=0;step<handPositions.length;step++){
    recordWinPosition(retry);token=handStore(retry,token,store);
    if(retry.phase==='reward'){assert(handAdvance(retry,step===0?'fieldSix':'training'));token=handStore(retry,token,store);}
  }
  assert.match(handRecordTitle(retry),/Best 6\/6 positions · 1 won \/ 1 finished/);
  assert.match(handRecordDebrief(retry),/Field modification/);assert.match(handRecordDebrief(retry),/Weapons drill ×4/);
  assert.match(handRecordDebrief(retry),/Secured 6 of 6/);
  assert.match(handRecordDebrief({...retry,specialty:'hunter'}),/Field kit.*Hunter section.*Try Support section.*Field mortar prevents surge retreat/);
  assert.match(handRecordDebrief({...retry,specialty:'support'}),/Field kit.*Support section.*Try Hunter section.*30 bonus damage through armor/);
  assert.match(handRecordDebrief(retry),/choose Hunter or Support on turn 6/);
  const old=handImport(savedLoss);handStore(old,token,store);
  assert.deepEqual(handRecordFor(old).finished,{[r.operationId]:1});
});
test('merging restored backups from separate devices preserves independent victories and same-seed attempts',()=>{
  const a=handBeginRecord(handNew(51)),b=handBeginRecord(handNew(51));assert.notEqual(a.operationId,b.operationId);
  const left=recordMemory(),right=recordMemory();
  const lostA=recordLoss(a),lostB=recordLoss(b);
  handStore(lostA,null,left);const token=handStore(lostB,null,right);
  const imported=handImport(handExport(lostA));const merged=handStore(imported,token,right);
  assert.deepEqual(handRecordFor(imported).finished,{[a.operationId]:0,[b.operationId]:0});
  assert.throws(()=>handStore(lostB,token,right),{code:'conflict'});
  assert.equal(right.getItem(handSaveKey),merged);
});
test('v24 ended and mid-operation journal entries migrate on play or restart, survive recovery, and reimport idempotently',()=>{
  const store=recordMemory(),oldRun=handNew(99);
  recordWinPosition(oldRun);handAdvance(oldRun,'fieldSix');const lost=recordLoss(oldRun);
  const v24=JSON.stringify({edition:'foothold-hands',version:1,run:lost});
  assert(!v24.includes('operationRecord'));assert(!v24.includes('operationId'));
  store.setItem(handSaveKey,v24);let old=handLoad(store);
  assert.equal(old.token,v24);assert.deepEqual(old.run,lost);
  assert.match(handRecordTitle(old.run),/Best 1\/6 positions · 0 won \/ 1 finished/);
  assert.match(handRecordDebrief(old.run),/Next time, take Hedgerow Lane/);
  const fresh=handBeginRecord(handNew(5));
  let token=handStore(fresh,old.token,store);assert.equal(Object.keys(fresh.operationRecord.finished).length,1);
  token=handStore(handImport(v24),token,store);
  const backed=handImport(handExport(handLoad(store).run));assert.deepEqual(backed.operationRecord,{best:1,finished:{l2r:0}});
  store.setItem(handSaveKey,'corrupt');
  const recovered=handLoad(store);assert(recovered.recovered);
  const replacement=handBeginRecord(handNew(4));
  handStore(replacement,recovered.token,store);assert.deepEqual(replacement.operationRecord,{best:1,finished:{l2r:0}});
  const bad=JSON.parse(v24);bad.run.operationRecord={best:2,finished:{l2r:1}};
  assert.equal(handImport(JSON.stringify(bad)),null);
});
test('a failed primary write cannot attach a successful-looking merge to the live operation',()=>{
  const memory=recordMemory(),lost=recordLoss(handNew(19));
  const token=handStore(lost,null,memory),fresh=handBeginRecord(handNew(21));
  const blocked={getItem:k=>memory.getItem(k),setItem:(k,v)=>{if(k===handSaveKey)throw Error('device full');memory.setItem(k,v);}};
  assert.throws(()=>handStore(fresh,token,blocked),{code:'storage'});
  assert.equal(fresh.operationRecord,undefined);assert.equal(memory.getItem(handSaveKey),token);
  const retry=handStore(fresh,token,memory);assert.equal(handLoad(memory).token,retry);
  assert.match(handRecordTitle(fresh),/1 finished/);
});

test('Supply headquarters records a three-position victory and applies its order to the next Supply company',async()=>{
  const {handNewSupply}=await import('./hand-combat.mjs');
  const {handHQBuy,handHQSummary,handHQView}=await import('./hand-hq.mjs');
  const {handRecordValid}=await import('./hand-record.mjs');
  const supply=handBeginRecord(handNewSupply(889));
  assert.match(handHQView(supply),/Clear all three positions/);
  Object.assign(supply,{phase:'victory',step:2});
  supply.operationRecord=handRecordFor(supply);
  assert(handRecordValid(supply));
  assert.match(handRecordTitle(supply),/Best 3\/3 positions · 1 won/);
  assert.match(handRecordDebrief(supply),/Secured 3 of 3/);
  assert.equal(handHQSummary(supply).earned,8);
  assert(handHQBuy(supply,'openingSalvo'));
  const next=handBeginRecord(handNewSupply(890),supply);
  assert.equal(next.hqCard,'openingSalvo');
  assert.deepEqual(handHQSummary(next),handHQSummary(supply));
  next.operationRecord.best=4;
  assert.equal(handRecordValid(next),false);
});
