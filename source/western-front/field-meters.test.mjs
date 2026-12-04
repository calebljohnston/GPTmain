import test from 'node:test';
import assert from 'node:assert/strict';
import {mountFieldMeters} from './field-meters.mjs';
import {makeTurnTally} from './turn-tally.mjs';
import {startFieldCompany,rollPreview} from './roll-rules.mjs';
import {freshHQ} from './rules.mjs';

function fixture(run,report){
  const world={dataset:{}},troops={};
  function meter(){
    const number={},bar={style:{}};
    return {number,bar,querySelector(selector){return selector==='[data-meter-current]'?number:bar;}};
  }
  const hits=meter(),ground=meter();
  const root={querySelector(selector){
    return {'.rfWorld':world,'[data-troops-current]':troops,
      '.rdMeter[data-axis="defense"]':hits,'.rdMeter[data-axis="ground"]':ground}[selector];
  }};
  const update=mountFieldMeters(root,run,report);
  return {update,state:()=>[Number(hits.number.textContent),Number(ground.number.textContent),Number(troops.textContent)],
    wear:()=>world.dataset.wear,bar:()=>[hits.bar.style.width,ground.bar.style.width]};
}

test('shots advance the defense meter and physical wear one by one, up through a real Called Shot',()=>{
  const run=startFieldCompany(freshHQ(),0,1),report=rollPreview(run),original=structuredClone(run);
  const view=fixture(run,report),score=makeTurnTally(report);
  const play=beat=>view.update(beat,score(beat));
  assert.deepEqual(view.state(),[15,0,24]);assert.equal(view.wear(),'0');
  play({kind:'face',index:0});assert.deepEqual(view.state(),[13,0,24]);
  play({kind:'face',index:1});assert.deepEqual(view.state(),[8,0,24]);assert.equal(view.wear(),'1');
  play({kind:'face',index:2});play({kind:'face',index:3});
  play({kind:'link',source:'specialty'});assert.deepEqual(view.state(),[3,2,24]);
  play({kind:'link',source:'called'});assert.deepEqual(view.state(),[0,2,24]);
  assert.equal(view.wear(),'3');assert.equal(view.bar()[0],'100%');
  play({kind:'capture'});assert.deepEqual(view.state(),[0,4,24]);
  assert.deepEqual(run,original);
});

test('squads heal on the source die, and enemy losses, repairs and retreat wait until impact',()=>{
  const run={troops:4,b:{defense:20,def:18,target:12,ground:3}};
  const report={beforeDef:18,beforeGround:3,beforeTroops:4,hits:9,ground:4,heal:2,losses:3,
    endDef:11,endGround:5,endTroops:3,target:12,faces:[{heal:1},{heal:3}]};
  const hud=fixture(run,report);
  hud.update({kind:'face',index:0},{hits:2,ground:1});assert.deepEqual(hud.state(),[16,4,5]);
  hud.update({kind:'face',index:0},{hits:2,ground:1});assert.equal(hud.state()[2],5);
  hud.update({kind:'face',index:1},{hits:4,ground:3});assert.deepEqual(hud.state(),[14,6,6]);
  hud.update({kind:'reply',source:'incoming'},{hits:9,ground:4});assert.deepEqual(hud.state(),[9,7,6]);
  assert.equal(hud.wear(),'2');
  hud.update({kind:'reply',source:'resolved'},{hits:9,ground:4});assert.deepEqual(hud.state(),[11,5,3]);
  assert.deepEqual(hud.bar(),['45%','42%']);assert.equal(hud.wear(),'1');
});

test('a blocked score never shows a false capture and skipping settles all stats immediately',()=>{
  const run={troops:3,b:{defense:10,def:5,target:8,ground:6}};
  const report={beforeDef:5,beforeGround:6,beforeTroops:3,hits:4,ground:1,heal:0,losses:0,
    endDef:2,endGround:5,endTroops:3,target:8,faces:[]};
  const hud=fixture(run,report);
  hud.update({kind:'combo'},{hits:8,ground:5});assert.deepEqual(hud.state(),[1,7,3]);
  const skip=fixture(run,report);skip.update({kind:'result'},{hits:4,ground:1});
  assert.deepEqual(skip.state(),[2,5,3]);assert.deepEqual(skip.bar(),['80%','63%']);
});

test('a specialty heal is capped and mission replacements arrive at the end of the turn',()=>{
  const run={troops:1,b:{defense:10,def:10,target:6,ground:0}};
  const report={hits:0,ground:2,heal:1,losses:0,faces:[],specialty:{heal:2},target:6,endDef:10,endGround:2,endTroops:4};
  const hud=fixture(run,report);
  hud.update({kind:'link',source:'specialty'},{hits:0,ground:0});assert.equal(hud.state()[2],2);
  hud.update({kind:'reply',source:'resolved'},{hits:0,ground:2});assert.equal(hud.state()[2],2);
  hud.update({kind:'result'},{hits:0,ground:2});assert.equal(hud.state()[2],4);
});
