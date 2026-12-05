import test from 'node:test';
import assert from 'node:assert/strict';
import {handNew,handReplyDice,handPreview,handAttack,handCampaignValid} from './hand-combat.mjs';
import {legacyCompany,recordLegacyArmorVolley} from '../tests/legacy-hand.mjs';
import {handHold,handRoll} from './hand-dice.mjs';
import {handImport,handExport} from './hand-save.mjs';

test('one shared health bar spends exact points at every reply threshold',()=>{
  const r=handNew(927);
  assert.equal(r.enemyHP,r.maxEnemyHP);
  assert.equal(r.enemyHP,800);
  assert.equal(r.enemies,undefined);
  handRoll(r,'both');
  ['rifleman','rifle','flank','pip1','pip3','pip4','pip5','pip6','pip6'].forEach((face,i)=>{r.dice[i].face=face;});
  r.armor=0;
  const hit=handPreview(r).damage*10;
  for(let boundary=0;boundary<r.maxEnemyHP-hit;boundary+=100){
    for(const extra of [0,1]){
      r.enemyHP=boundary+hit+extra;
      const before=structuredClone(r),p=handPreview(r),shot=handAttack(before);
      assert.equal(p.afterEnemyHP,boundary+extra);
      assert.equal(shot.enemyDice.length,boundary/100+extra);
      assert.equal(before.enemyHP,p.afterEnemyHP);
      assert.equal(shot.win,p.afterEnemyHP===0);
      assert(handCampaignValid(before));
    }
  }
});

test('v35 with several wounded enemies keeps exact point totals, the old reply, and held dice on import',()=>{
  const old=legacyCompany(608);
  handRoll(old,'both');
  old.dice[0].face='medic';old.dice[1].face='carbine';old.dice[2].face='smoke';
  const originalReply=handAttack(old);
  const actualRolls=structuredClone(originalReply.enemyDice);
  recordLegacyArmorVolley(old,id=>id%3===0?6.5:9.7);
  handRoll(old,'both');handHold(old,0);handHold(old,4);
  const r=handImport(handExport(old));
  assert(r);assert.deepEqual(r.report.enemyDice,actualRolls);
  const hp=old.enemies.reduce((n,e)=>n+Math.round(e.hp*10),0);
  assert(old.enemies.filter(e=>e.hp>0&&e.hp<10).length>=2);
  assert.equal(r.enemyHP,hp);
  assert.equal(r.enemies,undefined);
  assert.equal(r.rankOrigin,36);
  for(const key of ['troops','maxTroops','armor','rollsUsed','rng','dice','upgrades'])assert.deepEqual(r[key],old[key]);
  assert.deepEqual(r.report.enemyDice,old.report.enemyDice);
  assert(r.report.enemyDice.length>handReplyDice(hp));
  assert.deepEqual(handImport(handExport(r)),r);
  const shot=handAttack(r);
  assert.equal(shot.enemyDice.length,handReplyDice(r.enemyHP));
  assert.deepEqual(handImport(handExport(r)),r);
  assert.equal(r.report.beforeEnemies,undefined);
});
