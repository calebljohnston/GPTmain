import test from 'node:test';
import assert from 'node:assert/strict';
import {dieBases,baseSides,issuedDice,numberIds} from './roll-catalog.mjs';
import {startCompany,startMixedCompany,rollKeep,rollAgain,rollPreview,rollCommit,rollMarch,fitNumber,rollBuyReason} from './roll-rules.mjs';
import {blank,decode,load,persist,restartCampaign,saveKey} from './save.mjs';

const company=()=>startMixedCompany(blank().hq,0,1018237009);
const store=()=>{
  const m=new Map();
  return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
};
function beachPair(){
  const r=company();
  assert.deepEqual(r.b.slots,['pip4','rifle','mark','scout']);
  rollKeep(r,0);rollKeep(r,3);rollAgain(r);
  assert.deepEqual(r.b.slots,['pip4','carbine','pip4','scout']);return r;
}
test('Issued dice have four symbols, two numbers, and share a four',()=>{
  for(const id of Object.keys(dieBases).filter(id=>id!=='numbers')){
    const pips=baseSides(id,true).filter(id=>numberIds.includes(id));
    assert.equal(pips.length,2);assert(pips.includes('pip4'));
  }
  assert.equal(new Set(issuedDice.slice(0,4).map(id=>baseSides(id,true)[5])).size,4);
  assert.deepEqual(baseSides('numbers',true),numberIds);
  const r=startMixedCompany(blank().hq,0,10,{},['line','arms','signals','numbers']);
  assert.equal(r.width,4);assert.equal(r.deck.length,24);assert.deepEqual(r.deck.slice(18),numberIds);
  assert.throws(()=>startMixedCompany(blank().hq,0,10,{},['numbers','line','arms','numbers']));
  const old=startCompany(blank().hq,0,10);assert(!old.deck.some(id=>numberIds.includes(id)));
  assert(decode(JSON.stringify({...blank(),diceRun:old})));
});
test('The same pair can take ground or damage, and the committed choice matches the forecast',()=>{
  const r=beachPair(),high=rollPreview(r);
  assert.equal(high.hits,6);assert.equal(high.ground,5);assert(!high.win);
  r.b.power='carbine';const p=rollPreview(r);
  assert.equal(p.hits,4);assert.equal(p.ground,8);assert(p.win);
  const again=decode(JSON.stringify({...blank(),diceRun:r}));assert.equal(again.diceRun.b.power,'carbine');
  const result=rollCommit(again.diceRun);assert.equal(result.impact.key,'carbine');assert.equal(result.endGround,8);assert.equal(result.losses,0);
});
test('Numbers need an active matching action, and a multiplier copies only eligible effects',()=>{
  const r=company(),p=(ids,k)=>rollPreview(r,ids,null,k);
  assert(p(['pip2','pip2','pip2','pip4']).strikeout);
  assert.equal(p(['pip6','m1','cache','smoke']).hits,0);
  const triple=p(['pip4','pip4','pip4','sapper'],'sapper');
  assert.deepEqual([triple.hits,triple.cover],[3,6]);
  const straight=p(['pip2','pip3','pip4','sapper'],'straight');
  assert.deepEqual([straight.hits,straight.cover],[1,4]);
  assert.equal(p(['pip2','pip4','pip6','sapper'],'straight').impact.key,'high');
  const medic=p(['pip1','pip1','medic','cache'],'medic');assert.equal(medic.cover,2);assert.equal(medic.supply,1);
  const shot=p(['rifle','m1','mark','pip5'],'high');
  assert.deepEqual([shot.damage.base,shot.damage.flat,shot.damage.called,shot.hits],[11,5,1.5,24]);
});
test('Refits charge once and touch exactly one physical side, and a new battle clears the previous number choice',()=>{
  const r=beachPair();r.b.power='carbine';rollCommit(r);
  const before=r.deck.slice(),wallet=r.supply;
  assert(fitNumber(r,'pip4',0));assert(!fitNumber(r,'pip4',0));
  assert.deepEqual(r.deck,['pip4',...before.slice(1)]);assert.equal(r.supply,wallet-2);
  assert(!fitNumber(r,'pip7',1));assert(!fitNumber(r,'pip6',-1));
  const game=decode(JSON.stringify({...blank(),diceRun:r}));assert.equal(game.diceRun.deck[0],'pip4');
  const onlyNumbers=beachPair();onlyNumbers.deck.fill('pip4');onlyNumbers.b.power='carbine';rollCommit(onlyNumbers);
  assert(!onlyNumbers.offers.some(o=>o.kind==='rank'));
  assert(rollBuyReason({...onlyNumbers,offers:[{kind:'rank',id:'pip4',price:1}]},0));
  assert(rollMarch(r));assert.equal(r.b.power,'high');assert(!fitNumber(r,'pip4',1));
});
test('A confirmed restart clears both current and recovery saves and respects a newer journal',()=>{
  const storage=store(),p=blank();p.hq.marks=12;p.diceRun=company();
  const first=persist(storage,p,null);p.hq.marks=15;const newer=persist(storage,p,first);
  assert.throws(()=>restartCampaign(storage,first));assert.equal(load(storage).data.hq.marks,15);
  const full={...storage,setItem(){throw Error('storage full');}};
  assert.throws(()=>restartCampaign(full,newer));assert.equal(storage.getItem(saveKey+'.previous'),first);assert.equal(storage.getItem(saveKey),newer);
  storage.setItem('unrelated','keep');
  const fresh=restartCampaign(storage,newer);assert.deepEqual(fresh.data,blank());
  assert.deepEqual(load(storage).data,blank());assert.equal(storage.getItem(saveKey+'.previous'),null);
  assert.equal(storage.getItem('unrelated'),'keep');
});
