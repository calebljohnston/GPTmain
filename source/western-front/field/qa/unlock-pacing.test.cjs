'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../field-engine.js'),C=require('../field-catalog.js');
test('new discovery schedule paces 68 items across six forts',()=>{
  const items=C.all.filter(e=>e.unlock>0);
  assert.equal(items.length,68);
  assert.equal(C.all.filter(e=>e.unlock===0).length,4);
  assert.equal(items.filter(e=>e.unlock<=3).length,4);
  for(let depth=1;depth<=36;depth++){
    const group=items.filter(e=>e.unlock===depth);
    assert.ok(group.length<=(depth%6===0?4:2));
    if(depth%6===0)assert.ok(new Set(group.map(e=>e.kind)).size>=3);
  }
  assert.ok(!E.isUnlocked({...E.mergeMeta(),best:35},C.byId['char-march']));
  assert.ok(C.all.every(e=>E.isUnlocked({...E.mergeMeta(),best:36},e)));
});
test('older profiles retain exactly what an earlier milestone granted',()=>{
  for(const best of [0,1,2,3,5,6,9,12,25]){
    const legacy=E.mergeMeta({best});
    const newProfile=E.newRun(1,legacy).meta;
    assert.equal(newProfile.legacyBest,Math.min(best,12));
    for(const item of C.all){
      assert.equal(E.isUnlocked(newProfile,item),item.unlock<=best || item.v5Unlock<=best || item.legacyUnlock<=best);
    }
  }
});
test('merging fresh and retained profiles keeps the old watermark frozen across runs',()=>{
  const current=E.newRun(42).meta;
  current.best=6;
  const merged=E.mergeMeta(current,{best:1});
  assert.deepEqual(merged,{best:6,legacyBest:1,legacyOpening:true,v5Best:1});
  assert.ok(E.isUnlocked(merged,C.byId['w-thompson']));
  assert.ok(!E.isUnlocked(merged,C.byId['w-welrod']));
  const next=E.newRun(8,merged);
  assert.deepEqual(next.meta,merged);
  const newOnly=E.newRun(3,current);
  assert.ok(!E.isUnlocked(newOnly.meta,C.byId['w-thompson']));
});
