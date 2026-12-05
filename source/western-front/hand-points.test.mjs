import assert from 'node:assert/strict';
import test from 'node:test';
import {handAttack,handNew,handPreview} from './hand-combat.mjs';
import {handRoll} from './hand-dice.mjs';
import {handField,handFieldReceipt} from './hand-field.mjs';
import {handPoints,handPointEquation,handPointFormula} from './hand-points.mjs';
import {handExport,handImport} from './hand-save.mjs';

test('fractional combo forecasts show scaled input and applied damage',()=>{
  const run=handNew(0);
  handRoll(run,'both');
  const preview=handPreview(run);
  assert.equal(handPoints(preview.rolledDamage),'500');
  assert.equal(handPoints(17),'1,700');
  for(const equation of [handPointEquation(preview),handPointFormula(preview)]){
    assert.match(equation,/\b200\b.*\b100\b.*1\.75.*\b500\b/);
  }
  assert.match(handPointFormula(preview),/525.*rounded down to 500/);
  assert.equal(handAttack(run).armorSpent,5);
});

test('a previous save displays its 200 HP and 100 armor outcome while retaining troop and die counts',()=>{
  const run=handNew(7);
  handRoll(run,'both');
  const report=handAttack(run);
  report.formula='(1 base + 1 from 17 pips) × 1.5 = 3 damage';
  const restored=handImport(handExport(run));
  assert.ok(restored);
  const formula=handPointFormula(restored.report);
  assert.match(formula,/\b100\b.*\b100\b.*1\.5.*\b300\b/);
  const receipt=handFieldReceipt(restored.report);
  assert.match(receipt,/200 enemy HP/);
  assert.match(receipt,/100 armor/);
  assert.equal((receipt.match(/class="hfReplyDie"/g)||[]).length,10);
  const field=handField(restored,handPreview(restored));
  assert.match(field,/36 company troops\. 10 enemies\. 1,600 shared armor/);
  assert.match(field,/1,000 of 1,000/);
});
