import test from 'node:test';
import assert from 'node:assert/strict';
import {handRoll,handHold,handCanRoll,handPattern} from './hand-dice.mjs';
import {handNew,handPreview,handAttack,handAdvance} from './hand-combat.mjs';
import {handExport,handImport} from './hand-save.mjs';

test('five number dice, including after a partial reload and after promoting an older company',()=>{
  const run=handNew(11,true);
  handRoll(run,'action');
  assert.deepEqual(handImport(handExport(run)),run);
  handRoll(run,'numbers');
  for(let i=3;i<8;i++)handHold(run,i);
  assert.equal(handCanRoll(run,'numbers'),false);
  assert.equal(run.dice.length,8);
  const old=handNew(4);
  old.enemyHP=1;old.armor=0;
  handRoll(old,'both');
  old.dice[0].face='rifleman';
  assert.ok(handAttack(old).win);
  assert.ok(handAdvance(old,'training',true));
  assert.equal(old.dice.length,8);
  assert.deepEqual(handImport(handExport(old)),old);
});
test('only Yahtzee combinations earn damage multipliers in a skirmish',()=>{
  const run=handNew(1,true);
  handRoll(run,'both');run.dice[0].face='rifleman';
  for(const [values,name] of [['11246','Chance'],['11224','Chance'],['22256','Three of a kind'],
    ['22225','Four of a kind'],['22255','Full house'],['12345','Large straight'],
    ['23446','Chance'],['12346','Small straight'],['66666','Yahtzee']]){
    [...values].forEach((n,i)=>run.dice[i+3].face='pip'+n);
    const p=handPattern(run);assert.equal(p.name,name);assert.equal(p.numberSlots.length,5);
    const h=structuredClone(run);assert.equal(handPreview(h).pattern.name,name);handAttack(h);
    assert.deepEqual(handImport(handExport(h)),h);
  }
});
