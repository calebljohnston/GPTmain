import test from 'node:test';
import assert from 'node:assert/strict';
import {blank} from './save.mjs';
import {startFieldCompany,rollPreview,barragePractice} from './roll-rules.mjs';
import {makeTurnTally} from './turn-tally.mjs';

function company(){
  return startFieldCompany(blank().hq,0,18,{},'infantry');
}
function playFaces(next,report){
  report.faces.forEach((face,index)=>{
    if(face.family!=='number')next({kind:'face',index});
  });
}
function score(snapshot){
  const {hits,ground,cover}=snapshot;
  return {hits,ground,cover};
}

test('rangefinder and matched arms apply once, with flat damage included in Called shot',()=>{
  const r=company();r.field.level=2;r.fieldGear='rangefinder';
  const p=rollPreview(r,['rifle','m1','mark','pip4']);
  const next=makeTurnTally(p);
  assert.deepEqual(score(next(null)),{hits:0,ground:0,cover:1});
  playFaces(next,p);
  assert.equal(next({kind:'face',index:0}).hits,11);
  assert.equal(next({kind:'link',source:'number'}).hits,15);
  assert.deepEqual(next({kind:'link',source:'called'}),{hits:27,ground:0,cover:1,badge:'Damage ×1.5'});
  assert.deepEqual(score(next({kind:'combo'})),p.beforeProtection);
  assert.deepEqual(score(next({kind:'combo'})),{hits:27,ground:2,cover:2});
});

test('Company colors multiply after specialty and Called shot, then boss armor absorbs damage',()=>{
  const r=company();r.sector=4;r.b.boss=true;r.b.turn=1;
  const p=rollPreview(r,['rifle','m1','mark','colors','scout']);
  const next=makeTurnTally(p);
  playFaces(next,p);
  assert.equal(next({kind:'link',source:'specialty'}).hits,18);
  assert.equal(next({kind:'link',source:'called'}).hits,27);
  const combined=next({kind:'combo'});
  assert.equal(combined.badge,'Damage ×1.25');
  assert.deepEqual(score(combined),p.beforeProtection);
  assert.equal(combined.hits,33);
  assert.equal(next({kind:'boss'}).hits,30);
  assert.deepEqual(score(next({kind:'reply'})),score(p));
});

test('ground protection follows a straight and the opening cover is never doubled',()=>{
  const r=company();r.field.level=2;r.sector=4;r.b.boss=true;r.b.turn=2;
  const p=rollPreview(r,['scout','sapper','pip2','pip3','pip4'],null,'straight');
  const next=makeTurnTally(p);
  playFaces(next,p);
  const played=next({kind:'link',source:'number'});
  assert.equal(played.badge,'Ground & cover ×2');
  assert.deepEqual(score(played),{hits:1,ground:4,cover:5});
  assert.deepEqual(score(next({kind:'boss'})),{hits:1,ground:1,cover:5});
});

test('triple boosts its chosen symbol and interrupted or skipped sequences settle to the report',()=>{
  const r=company(),triple=rollPreview(r,['scout','pip4','pip4','pip4'],null,'scout');
  const next=makeTurnTally(triple);
  playFaces(next,triple);
  assert.deepEqual(next({kind:'link',source:'number'}),{hits:0,ground:6,cover:0,badge:'Scouts ×3'});
  const b=barragePractice();b.b.aimBattery=true;
  const p=rollPreview(b,['rifle','m1','pip3','cache']),barrage=makeTurnTally(p);
  playFaces(barrage,p);barrage({kind:'link',source:'number'});
  assert.equal(barrage({kind:'combo'}).hits,p.hits+4);
  assert.equal(barrage({kind:'boss'}).hits,p.hits);
  const skipped=makeTurnTally(p);
  assert.deepEqual(score(skipped({kind:'result'})),score(p));
});
