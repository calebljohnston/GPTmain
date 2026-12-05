import {legacyCompany,legacyDice} from '../tests/legacy-hand.mjs';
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

test('a previous save displays its 20 HP and 10 armor outcome while retaining troop and die counts',()=>{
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
  assert.equal((receipt.match(/class="hfReplyDie"/g)||[]).length,10);
  const field=handField(restored,handPreview(restored));
  assert.ok(field.includes('36 company troops. 10 enemies. '+handPoints(run.armor)+' shared armor'));
  assert.match(field,/100 of 100/);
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

test('a 25-point Pair leaves partial armor and spills through a wounded target on the next shot',()=>{
  let run=legacyCompany(123);
  run.armor=3.2;
  run.enemies[4].hp=1.3;
  const first=rollAimedPair(run);
  assert.equal(first.armorSpent,2.5);
  assert.equal(first.endArmor,.7);
  assert.deepEqual(handAttack(run).afterEnemies,first.afterEnemies);
  run=handImport(handExport(run));
  assert.equal(run.armor,.7);
  const next=rollAimedPair(run);
  assert.equal(next.targetId,4);
  assert.equal(next.damage,1.8);
  assert.equal(next.armorSpent,.7);
  assert.equal(next.endArmor,0);
  assert.deepEqual(next.strikes.filter(s=>s.enemyId!==null).map(s=>[s.enemyId,s.damage]),[[4,1.3],[0,.5]]);
  const reply=handAttack(run);
  assert.deepEqual(reply.afterEnemies,next.afterEnemies);
  assert.equal(reply.enemyDice.length,9);
  assert.equal(run.enemies[0].hp,9.5);
  const saved=handExport(run);
  assert.deepEqual(handImport(saved),run);
  for(const mutate of [
    r=>{r.enemies[0].hp=9.51;r.report.afterEnemies[0].hp=9.51;},
    r=>{r.report.strikes[1].damage=1.31;},
    r=>{r.report.beforeArmor=.71;},
    r=>{r.report.rolledDamage=2.51;}
  ]){
    const invalid=JSON.parse(saved);mutate(invalid.run);
    assert.equal(handImport(JSON.stringify(invalid)),null);
  }
});

test('an old shot that rounded down to tens keeps its original receipt and armor on import',()=>{
  const run=legacyCompany(0);
  run.armor=run.maxArmor=run.position.armor=17;
  assert(handRoll(run,'both'));
  const report=handAttack(run);
  // These are the recorded outcome and formula from this seed's v31 beach opening.
  report.rolledDamage=5;report.armorSpent=5;report.endArmor=12;
  report.strikes[0].absorbed=5;run.armor=12;
  report.formula='(2 base + 1 from 27 pips) × 1.75 = 5 damage (rounded down)';
  const recovered=handImport(handExport(run));
  assert.equal(recovered.armor,12);
  assert.match(handPointFormula(recovered.report),/52\.5.*rounded down to 50/);
  rollAimedPair(recovered);
  assert.equal(handAttack(recovered).endArmor,9.5);
  assert.deepEqual(handImport(handExport(recovered)),recovered);
});
