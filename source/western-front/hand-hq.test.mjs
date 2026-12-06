import assert from 'node:assert/strict';
import test from 'node:test';
import {handNew,handAttack} from './hand-combat.mjs';
import {handRoll} from './hand-dice.mjs';
import {handHQBuy,handHQEquip,handHQSummary,handHQView} from './hand-hq.mjs';
import {handBeginRecord} from './hand-record.mjs';
import {handExport,handImport,handLoad,handSaveKey,handStore} from './hand-save.mjs';

function headquartersMemory(){
  const values=new Map();
  return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
}
function headquartersLoss(run){
  for(let rng=1;rng<500;rng++){
    const candidate=structuredClone(run);
    candidate.troops=1;
    candidate.rng=rng;
    handRoll(candidate,'both');
    if(handAttack(candidate).defeat)return candidate;
  }
  throw Error('No deterministic loss in fixture');
}
test('a first defeat grants a ribbon, merits and a permanent card before redeployment',()=>{
  const first=handNew(40,true);
  assert.equal(handHQSummary(first).equipped,null);
  assert.equal(handHQBuy(first,'dugIn'),false);
  assert.equal(handHQBuy(null,'quartermaster'),false);
  assert.match(handHQView(null),/0 merits/);
  const lost=headquartersLoss(first);
  const restored=handImport(handExport(lost));
  assert.equal(handHQSummary(restored).balance,3);
  assert.equal(handHQSummary(restored).equipped,'quartermaster');
  assert.match(handHQView(restored),/Unlocks Quartermaster/);
  assert.equal(handHQBuy(restored,'openingSalvo'),false);
  assert.equal(handHQBuy(restored,'dugIn'),true);
  assert.equal(handHQBuy(restored,'dugIn'),false);
  assert.match(handHQView(restored),/0 merits/);
  assert.equal(restored.hqCard,undefined);
  const next=handBeginRecord(handNew(41,true),handImport(handExport(restored)));
  assert.equal(next.hqCard,'dugIn');
  assert.equal(handHQEquip(next,'quartermaster'),true);
  assert.equal(next.hqCard,'dugIn');
  assert.equal(handBeginRecord(handNew(42,true),next).hqCard,'quartermaster');
});
test('restoring diverged choices merges purchases once and recovers the same wallet from backup',()=>{
  const shared=headquartersLoss(handBeginRecord(handNew(50,true)));
  const second=headquartersLoss(handBeginRecord(handNew(51,true),shared));
  assert.equal(handHQSummary(second).balance,6);
  const left=structuredClone(second),right=structuredClone(second);
  assert(handHQBuy(left,'openingSalvo'));
  assert(handHQBuy(right,'dugIn'));
  const store=headquartersMemory();
  let token=handStore(left,null,store);
  token=handStore(right,token,store);
  const combined=handLoad(store).run;
  assert.deepEqual(handHQSummary(combined).owned,['dugIn','openingSalvo']);
  assert.equal(handHQSummary(combined).balance,-2);
  assert.equal(handHQSummary(combined).equipped,'dugIn');
  assert.equal(handStore(combined,token,store),token);
  const third=headquartersLoss(handBeginRecord(handNew(52,true),combined));
  assert.equal(handHQSummary(third).balance,1);
  handStore(third,token,store);
  assert.throws(()=>handStore(left,token,store),{code:'conflict'});
  store.setItem(handSaveKey,'corrupt');
  const recovered=handLoad(store);
  assert.equal(recovered.recovered,true);
  assert.deepEqual(handHQSummary(recovered.run),handHQSummary(combined));
});
test('earned orders are validated and an old end screen stays eligible without editing the backup',()=>{
  const old=headquartersLoss(handNew(70));
  assert.equal(old.operationId,undefined);
  const reloaded=handImport(handExport(old));
  assert.equal(handHQSummary(reloaded).earned,3);
  assert.equal(handBeginRecord(handNew(71,true),reloaded).hqCard,'quartermaster');
  const forged=[{headquarters:{owned:['other'],equipped:'other'}},
    {headquarters:{owned:[],equipped:'openingSalvo'}},{hqCard:'missing'}];
  for(const invalid of forged){
    const packet=JSON.parse(handExport(old));
    Object.assign(packet.run,invalid);
    assert.equal(handImport(JSON.stringify(packet)),null);
  }
  const fresh=handNew(71,true);
  fresh.hqCard='quartermaster';
  assert.throws(()=>handExport(fresh));
});
