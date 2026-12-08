const {test}=require('node:test');
const assert=require('node:assert/strict');
const bag=require('../field-bag.js');
const cat=require('../field-catalog.js');
const engine=require('../field-engine.js');
function camp(){const s=engine.newRun(1); s.phase='camp';s.coins=12;return s;}
test('a second Garand changes frequency and creates a separate upgrade track',()=>{
  const s=camp(), original=s.bag[0], face=cat.byId[original.source].pip-1;
  const initialSize=s.bag.length;
  original.levels[face]=3;
  assert.ok(bag.action(s,{type:'copyDie',id:original.id},cat));
  const copy=s.bag.at(-1);
  assert.notEqual(copy.id,original.id); assert.equal(copy.source,original.source);
  assert.equal(copy.levels[face],1); assert.equal(copy.levels.reduce((x,y)=>x+y),1);
  assert.equal(original.levels[face],3); assert.equal(s.coins,7);
  assert.ok(bag.action(s,{type:'stow',id:original.id},cat));
  assert.equal(s.bag.length,initialSize); assert.equal(s.reserve[0].levels[face],3);
  assert.equal(bag.action(s,{type:'stow',id:copy.id},cat),false);
  assert.ok(bag.action(s,{type:'restoreDie',id:original.id},cat));
  assert.equal(s.bag.at(-1),original); assert.equal(s.reserve.length,0);
});
test('failed orders leave bag and supply untouched',()=>{
  const s=camp();s.coins=0; const snapshot=JSON.stringify(s);
  assert.equal(bag.action(s,{type:'copyDie',id:s.bag[0].id},cat),false);
  assert.equal(bag.action(s,{type:'stow',id:s.bag[0].id},cat),false);
  assert.equal(bag.action(s,{type:'restoreDie',id:'missing'},cat),false);
  assert.equal(JSON.stringify(s),snapshot);
});
