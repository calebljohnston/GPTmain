import assert from 'node:assert/strict';
import test from 'node:test';
import {handAdvance,handAttack,handNew,handPreview} from './hand-combat.mjs';
import {handRoll} from './hand-dice.mjs';
import {handField} from './hand-field.mjs';
import {handExport,handImport} from './hand-save.mjs';

function visibleCompany(run){
  const field=handField(run,handPreview(run));
  return (field.match(/<[^>]+\bdata-company-troop="\d+"[^>]*>/g)||[])
    .filter(tag=>!(/\shidden\b/.test(tag)));
}

function fire(run){
  assert(handRoll(run,'both'));
  return handAttack(run);
}

test('company strength follows casualties and recovery, including across a saved hand',()=>{
  const run=handNew(4);
  assert.equal(visibleCompany(run).length,36);
  const wounded=fire(run);
  assert.equal(wounded.losses,3);
  assert.equal(run.rollsUsed,0);
  assert.equal(visibleCompany(run).length,33);
  const restored=handImport(handExport(run));
  assert.deepEqual(visibleCompany(restored),visibleCompany(run));
  const medic=fire(restored);
  assert.equal(medic.heal,1);
  assert.equal(medic.losses,0);
  assert.equal(visibleCompany(restored).length,34);
});

test('a full block preserves every troop through the next hand and its number roll',()=>{
  const run=handNew(1);
  assert(handRoll(run,'both'));
  const before=visibleCompany(run);
  const reply=handAttack(run);
  assert.equal(reply.enemyHits,2);
  assert.equal(reply.blockedHits,2);
  assert.equal(reply.losses,0);
  const liveSlots=tags=>tags.map(tag=>tag.match(/data-company-troop="(\d+)"/)[1]);
  assert.equal(new Set(liveSlots(before)).size,36);
  assert.deepEqual(liveSlots(visibleCompany(run)),liveSlots(before));
  assert(handRoll(run,'numbers'));
  assert.deepEqual(liveSlots(visibleCompany(run)),liveSlots(before));
});

test('recruits appear above initial capacity and actual company defeat leaves no figures',()=>{
  const almostWon=handNew(4);
  almostWon.armor=0;
  almostWon.enemies.forEach((enemy,i)=>{enemy.hp=i===0?1:0;});
  assert(fire(almostWon).win);
  assert(handAdvance(almostWon,'recruit'));
  assert.equal(almostWon.troops,38);
  assert.equal(visibleCompany(almostWon).length,38);

  const lastTroop=handNew(4);
  lastTroop.troops=1;
  assert.equal(visibleCompany(lastTroop).length,1);
  assert(fire(lastTroop).defeat);
  assert.equal(visibleCompany(lastTroop).length,0);
});
