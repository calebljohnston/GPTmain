import test from 'node:test';
import assert from 'node:assert/strict';
import {freshHQ,intent} from './rules.mjs';
import {startFieldCompany,rollScouting,rollMarch,rollSpec} from './roll-rules.mjs';
import {mapFrontier,positionIntel,operationMapScreen} from './operation-map.mjs';

test('all ten route pins are explorable without spending, rolling or altering a held die',()=>{
  const r=startFieldCompany(freshHQ(),0,9);
  r.b.held[0]=true;const before=structuredClone(r);
  for(let i=0;i<10;i++){
    const html=operationMapScreen(r,i,'Back to battle');
    assert.equal(html.match(/data-do="mapPosition"/g).length,10);
    assert.equal(html.match(/aria-pressed="true"/g).length,1);
    assert.ok(html.includes(positionIntel(r,i).name));
  }
  assert.deepEqual(r,before);assert.equal(positionIntel(r,-1),null);
});

test('battle intel uses the live remaining defense, walking distance and reply',()=>{
  const r=startFieldCompany(freshHQ(),0,91);
  r.b.def=5;r.b.ground=r.b.target-2;r.b.turn=2;r.b.enemy={name:'Test',loss:8,retreat:1,repair:2};
  const m=positionIntel(r,0);
  assert.equal(m.goal,'5 defense or 2 more ground');
  assert.match(m.details[0],/8 troops threatened · −1 ground · repairs 2/);
  const next=intent({...r,b:{...r.b,turn:3}});assert.ok(m.details[1].includes(next.loss+' troops threatened'));
  r.b.turn=r.b.limit;assert.equal(positionIntel(r,0).details.length,1);
});

test('future opening shown at the shop agrees with the actual march',()=>{
  const r=startFieldCompany(freshHQ(),0,7);r.phase='shop';r.won=1;
  const before=positionIntel(r,1);
  assert.equal(mapFrontier(r),1);assert.equal(before.status,'Up next');
  assert.ok(before.details[0].includes(rollScouting(r)[0].opening.loss+' troops'));
  assert.equal(positionIntel(r,0).status,'Captured');
  rollMarch(r);assert.equal(positionIntel(r,1).status,'Fighting here');assert.ok(before.details[0].includes(r.b.enemy.loss+' troops'));
});

test('fork and pending officer outcome disclose their conditions until resolved',()=>{
  const r=startFieldCompany(freshHQ(),0,31);r.step=4;r.phase='shop';r.won=5;
  assert.equal(positionIntel(r,5).name,'Road fork');assert.equal(positionIntel(r,5).details.length,2);
  assert.match(positionIntel(r,9).details.at(-1),/escapes/);
  for(const road of ['hospital','depot']){
    const copy=structuredClone(r);rollMarch(copy,road);const p=positionIntel(copy,5);assert.equal(p.name,copy.b.name);assert.equal(p.fork,false);
    copy.field.status='captured';assert.ok(!positionIntel(copy,9).details.some(d=>d.includes('escapes')));
    const boss=rollSpec({...copy,step:9});assert.ok(positionIntel(copy,9).goal.includes(String(boss.defense)));
  }
});
