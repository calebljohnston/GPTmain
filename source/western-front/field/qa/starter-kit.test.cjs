'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../field-engine.js');
const C=require('../field-catalog.js');

function verifyKit(s,person,weapon) {
  assert.equal(s.squad.length,1);
  assert.equal(s.squad[0].id,person.id);
  assert.equal(s.squad[0].weapon,weapon.id);
  assert.equal(s.bag.filter(d=>d.type==='field').length,5);
  for(const [feature,type,slot] of [['equipment','supply','gear'],['tactics','tactic','tactic']]) {
    const dice=s.bag.filter(d=>d.type===type);
    assert.equal(dice.length,Number(E.featureUnlocked(s.meta,feature)));
    const expected=s.meta.legacyOpening?null:dice[0]?.source ?? null;
    assert.equal(s.squad[0][slot],expected);
  }
  const weapons=s.bag.filter(d=>d.type==='weapon');
  assert.equal(weapons.length,1);
  const die=weapons[0];
  assert.equal(die.source,weapon.id);
  assert.deepEqual(die.levels,[1,2,3,4,5,6].map(pip=>Number(pip===weapon.pip)));
}
test('all fresh-start combinations bring their selected weapon and its physical die into combat',()=>{
  const characters=E.availableCharacters(),weapons=E.availableWeapons();
  assert.equal(characters.length,2);assert.equal(weapons.length,2);
  for(const person of characters) for(const weapon of weapons) {
    const s=E.newRun(78,E.mergeMeta(),person.id,weapon.id);
    verifyKit(s,person,weapon);
    assert.ok(E.act(s,{type:'enter',id:s.routes[0].id}));
    assert.equal(s.battleStep,'ready');
    assert.ok(E.act(s,{type:'roll-gear'}));
    assert.deepEqual(s.hand,[]);
    const kit=s.kitRoll.find(d=>d.type==='weapon');
    assert.equal(kit.source,weapon.id);
    assert.equal(kit.level,Number(kit.value===weapon.pip));
    assert.ok(E.validate(JSON.parse(JSON.stringify(s))));
    assert.ok(E.act(s,{type:'roll-attack'}));
    assert.ok(E.act(s,{type:'commit'}));
    assert.equal(s.squad[0].weapon,weapon.id);
  }
});
test('starter options expand at each milestone and can be selected independently',()=>{
  for(const best of [0,1,2,3,6,9,12,36]) {
    const meta={...E.mergeMeta(),best};
    const people=E.availableCharacters(meta),weapons=E.availableWeapons(meta);
    assert.deepEqual(people,C.characters.filter(item=>item.unlock<=best));
    assert.deepEqual(weapons,C.weapons.filter(item=>item.unlock<=best));
    verifyKit(E.newRun(90,meta,people.at(-1).id,weapons.at(-1).id),people.at(-1),weapons.at(-1));
  }
});
test('legacy calls still start with the Garand; a locked or unknown slot preserves its legal partner',()=>{
  const meta=E.mergeMeta(), chars=E.availableCharacters(meta), weapons=E.availableWeapons(meta);
  const lockedPerson=C.characters.find(x=>x.unlock>0).id, lockedWeapon=C.weapons.find(x=>x.unlock>0).id;
  assert.equal(weapons[0].id,'w-garand');
  assert.deepEqual(E.newRun(44,meta,chars[1].id),E.newRun(44,meta,chars[1].id,weapons[0].id));
  for(const invalid of [undefined,'missing',lockedWeapon]) verifyKit(E.newRun(44,meta,chars[1].id,invalid),chars[1],weapons[0]);
  for(const invalid of [undefined,'missing',lockedPerson]) verifyKit(E.newRun(44,meta,invalid,weapons[1].id),chars[0],weapons[1]);
});

test('old profile milestone unlocks remain selectable after the new schedule',()=>{
  const oldMeta={best:6};
  const eligible=E.availableCharacters(oldMeta);
  assert.ok(eligible.some(c=>c.legacyUnlock<=6 && c.unlock>6));
  for(const c of C.characters.filter(c=>c.legacyUnlock<=6)) {
    assert.ok(eligible.includes(c));
    const s=E.newRun(7,oldMeta,c.id);
    assert.equal(s.squad[0].id,c.id);
    assert.equal(s.meta.legacyBest,6);
  }
});
