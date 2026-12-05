import {legacyCompany,legacyDice,recordLegacyArmorVolley} from '../tests/legacy-hand.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {handAttack,handPreview} from './hand-combat.mjs';
import {handRoll} from './hand-dice.mjs';
import {handField,handFieldReceipt} from './hand-field.mjs';
import {handPoints,handPointEquation,handPointFormula} from './hand-points.mjs';
import {handExport,handImport} from './hand-save.mjs';

test('fractional combo forecasts show scaled input and applied damage',()=>{
  const run=legacyCompany(0);
  handRoll(run,'both');
  const preview=handPreview(run);
  assert.equal(handPoints(preview.rolledDamage),'52');
  assert.equal(handPoints(17),'170');
  for(const equation of [handPointEquation(preview),handPointFormula(preview)]){
    assert.match(equation,/\b20\b.*\b10\b.*1\.75.*\b52\b/);
  }
  assert.match(handPointFormula(preview),/52\.5.*rounded down to 52/);
  assert.equal(handAttack(run).armorSpent,5.2);
});

test('a saved receipt shows 20 enemy HP damage, 10 armor spent and its actual reply dice',()=>{
  const run=legacyCompany(7);
  handRoll(run,'both');
  const report=handAttack(run);
  report.formula='(1 base + 1 from 17 pips) × 1.5 = 3 damage';
  const restored=handImport(handExport(run));
  assert.ok(restored);
  const formula=handPointFormula(restored.report);
  assert.match(formula,/\b10\b.*\b10\b.*1\.5.*\b30\b/);
  const receipt=handFieldReceipt(restored.report);
  assert.match(receipt,/20 enemy HP/);
  assert.match(receipt,/10 armor/);
  assert.equal((receipt.match(/class="hfReplyDie/g)||[]).length,10);
  const field=handField(restored,handPreview(restored));
  assert.match(field,/36 company troops in groups of up to 5/);
  assert.ok(field.includes('980 enemy health. '+handPoints(run.armor)+' shared armor'));
  assert.doesNotMatch(field,/100 of 100/);
});

function rollAimedPair(run){
  legacyDice(run);
  assert(handRoll(run,'both'));
  const faces=['spotter','carbine','smoke','pip1','pip2','pip4','pip5','pip6','pip6'];
  run.dice.forEach((die,i)=>{die.face=faces[i];});
  const p=handPreview(run);
  assert.equal(p.pattern.key,'pair');
  assert.equal(handPointEquation(p),'(10 + 10) × 1.25 = 25');
  assert.equal(p.rolledDamage,2.5);
  return p;
}

test('a 25-point Pair with Aim bypasses up to ten armor and reduces one health total exactly',()=>{
  let run=legacyCompany(123);
  run.armor=3.2;run.enemyHP=919;
  const first=rollAimedPair(run);
  assert.equal(first.armorSpent,1.5);
  assert.equal(first.endArmor,1.7);
  assert.equal(first.damage,1);
  assert.equal(handAttack(run).afterEnemyHP,909);
  run=handImport(handExport(run));
  const next=rollAimedPair(run);
  assert.equal(next.beforeEnemyHP,909);
  assert.equal(next.afterEnemyHP,899);
  assert.equal(next.endArmor,.2);
  assert.equal(next.remainingEnemies,9);
  const reply=handAttack(run);
  assert.equal(reply.enemyDice.length,9);
  const saved=handExport(run);
  assert.deepEqual(handImport(saved),run);
  for(const mutate of [
    r=>{r.enemyHP=899.1;r.report.afterEnemyHP=899.1;},
    r=>{r.report.afterEnemyHP--;},
    r=>{r.report.pierced=0;},
    r=>{r.report.beforeArmor=1.71;},
    r=>{r.report.rolledDamage=2.51;}
  ]){
    const invalid=JSON.parse(saved);mutate(invalid.run);
    assert.equal(handImport(JSON.stringify(invalid)),null);
  }
});

test('an old shot that rounded down to tens keeps its original receipt and armor on import',()=>{
  const run=legacyCompany(606);
  handRoll(run,'both');
  const faces=['medic','carbine','smoke','pip1','pip2','pip4','pip5','pip6','pip6'];
  run.dice.forEach((die,i)=>{die.face=faces[i];});
  const shot=handAttack(run);
  assert.equal(shot.rolledDamage,2.5);
  const recovered=handImport(handExport(recordLegacyArmorVolley(run,undefined,true)));
  assert(recovered);
  assert.equal(recovered.armor,recovered.maxArmor-2);
  assert.equal(recovered.enemyHP,recovered.maxEnemyHP);
  assert.equal(recovered.report.afterEnemyHP,recovered.enemyHP);
  assert.match(handPointFormula(recovered.report),/25.*rounded down to 20/);
  const priorArmor=recovered.armor;
  rollAimedPair(recovered);
  assert.equal(handAttack(recovered).endArmor,priorArmor-1.5);
  assert.deepEqual(handImport(handExport(recovered)),recovered);
});
