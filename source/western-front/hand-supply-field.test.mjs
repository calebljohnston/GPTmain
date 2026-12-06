import assert from 'node:assert/strict';
import test from 'node:test';
import {handNew,handNewSupply,handPreview} from './hand-combat.mjs';
import {handRoll} from './hand-dice.mjs';
import {handField} from './hand-field.mjs';
import {handGuideFace,handGuideSides} from './hand-face-guide.mjs';
import {tdStamp} from './triad-dice.mjs';

test('supply squads carry pistols by default in each view, then show the weapon actually assigned',()=>{
  const run=handNewSupply(101);
  for(const view of ['side','map','scope']){
    const field=handField(run,handPreview(run),[],view);
    assert.match(field,/data-weapon="pistol"/);
    assert.doesNotMatch(field,/data-kit="rifle"/);
  }
  handRoll(run,'both');
  run.supplyRun.crate='scout';run.supplyRun.weapon={id:'bazooka',rank:1};
  ['bazooka','scout','rally'].forEach((face,i)=>run.dice[i].face=face);
  const field=handField(run,handPreview(run));
  assert.match(field,/hfSpecialist[^>]+data-role="scout" data-weapon="bazooka"/);
  const classic=handNew(101,true);
  assert.match(handField(classic,handPreview(classic)),/data-kit="rifle"/);
});

test('Supply face Info distinguishes one weapon’s rank from a boon shared by every pistol',()=>{
  const run=handNewSupply(201);run.supplyRun.crate='scout';run.supplyRun.boon='sidearm';run.supplyRun.weapon.rank=1;
  handRoll(run,'both');
  ['pistol','scout','pistol','pip3','pip3','pip3','pip1','pip5'].forEach((face,i)=>run.dice[i].face=face);
  const p=handPreview(run);
  const armed=handGuideFace(run,0,'pistol',p),loose=handGuideFace(run,2,'pistol',p);
  assert.equal(armed.level.rank,1);assert.equal(loose.level,null);
  assert.match(armed.thisHand,/Steady Sidearm active/);assert.doesNotMatch(loose.thisHand,/Steady Sidearm active/);
  for(const g of [armed,loose,handGuideFace(run,3,'pip3',p)])assert.match(g.detail.join(' '),/Steady Sidearm.*Any Pistol qualifies/);
  assert.equal(handGuideSides(run,0).length,6);assert.equal(handGuideFace(run,0,'sapper',p),null);
  assert.doesNotMatch(tdStamp('recruit','person',false),/NaN|undefined/);
  assert.notEqual(tdStamp('pistol','weapon',false),tdStamp('rifle','weapon',false));
});
