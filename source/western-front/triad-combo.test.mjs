import assert from 'node:assert/strict';
import test from 'node:test';
import {triAttack,triAssign,triComboRules,triFaces,triHold,triNew,triPreview,triRoll,triSides,triValid} from './triad-rules.mjs';
import {triDieReadout} from './triad-readout.mjs';

test('three different troops and consecutive numbers multiply all three attackers',()=>{
  const r=triNew(13);triRoll(r);
  const p=triPreview(r),c=p.combo;
  assert.equal(c.name,'Mixed squad');assert.equal(c.multiplier,1.25);
  assert.deepEqual(c.slots,[0,1,2,5,6]);assert.deepEqual(c.people,[0,1,2]);
  assert.equal(c.bonus,9);assert.equal(c.appliedBonus,8);
  assert(p.soldiers.every(s=>s.multipliers.at(-1).name===c.name));
  assert.match(triDieReadout(r,6,p).support,/Part of Mixed squad ×1.25/);
  assert.equal(triDieReadout(r,4,p).comboLine,undefined);
  triAssign(r,5,'unit');triAssign(r,6,'unit');
  assert.equal(triPreview(r).combo.key,'mixed');
});
test('double pair accepts paired weapons or numbers and only multiplies the matching people',()=>{
  const r=triNew(11);triRoll(r);
  let p=triPreview(r);
  assert.equal(p.combo.name,'Double pair');assert.deepEqual(p.combo.slots,[1,2,5,6]);assert.deepEqual(p.combo.people,[1,2]);
  assert.equal(p.soldiers[0].comboBonus,0);assert.equal(p.combo.bonus,10);
  r.dice[4].face=r.dice[3].face;r.dice[6].face='pip2';p=triPreview(r);
  assert.deepEqual(p.combo.slots,[1,2,3,4]);assert.equal(p.combo.name,'Double pair');
  r.dice[3].face='automatic';p=triPreview(r);
  assert.equal(p.combo,null);assert(p.soldiers.every(s=>!s.comboBonus));
});
test('a triple supersedes all weaker hand patterns while individual buffs multiply before rounding and armor',()=>{
  const r=triNew(67);triRoll(r);r.enemyTroops=r.maxEnemyTroops=r.position.enemy=121;r.armor=r.position.armor=4;
  triAssign(r,5,'weapon:3');triAssign(r,6,'person:'+r.assign[3]);
  const p=triPreview(r),c=p.combo;
  assert.equal(c.name,'Three of a kind');assert.deepEqual(c.slots,[0,1,2]);
  const names=triComboRules.map(r=>r.name);
  for(const row of p.soldiers){
    assert.deepEqual(row.multipliers.filter(m=>names.includes(m.name)),[{name:c.name,value:1.75}]);
    const before=row.multipliers.slice(0,-1).reduce((v,m)=>v*m.value,row.raw);
    assert.equal(row.beforeCombo,Math.max(0,Math.floor(before)-(r.armor-row.bypass)));
    assert.equal(row.damage,Math.max(0,Math.floor(before*1.75)-(r.armor-row.bypass)));
    assert.equal(row.comboBonus,row.damage-row.beforeCombo);
  }
  assert.deepEqual(triAttack(r),p);assert(triValid(r));
  // Old editions' stored receipts have no pattern properties; only subsequent rolls use them.
  const existing=JSON.parse(JSON.stringify(r));delete existing.report.combo;delete existing.report.comboHint;
  existing.report.soldiers.forEach(s=>{delete s.beforeCombo;delete s.comboBonus;});
  assert(triValid(existing));
});
test('near-miss hints correspond to physical sides on a loose die and disappear when rolls run out',()=>{
  let hints=0;
  for(let seed=1;seed<=70;seed++){
    const r=triNew(seed);triRoll(r);const json=JSON.stringify(r);
    const p=triPreview(r),h=p.comboHint;
    assert.equal(JSON.stringify(r),json);
    if(!h)continue;
    hints++;
    assert(!h.slots.includes(h.rollSlot));assert(!r.dice[h.rollSlot].held);
    const heldFaces=h.slots.map(i=>r.dice[i].face);
    for(let i=0;i<7;i++)if(i!==h.rollSlot)triHold(r,i);
    const onlyLoose=triPreview(r).comboHint;
    assert(onlyLoose);assert.equal(onlyLoose.rollSlot,h.rollSlot);
    let fulfilled=false;
    for(const next of triSides[h.rollSlot]){
      const copy=structuredClone(r);copy.dice[h.rollSlot].face=next;
      const result=triPreview(copy).combo;
      if(result?.key===h.key&&h.text.includes(triFaces[next].short||triFaces[next].name)){
        assert.deepEqual(h.slots.map(i=>copy.dice[i].face),heldFaces);fulfilled=true;
      }
    }
    assert(fulfilled);
    r.rollsUsed=5;assert.equal(triPreview(r).comboHint,null);
  }
  assert(hints>40);
});
