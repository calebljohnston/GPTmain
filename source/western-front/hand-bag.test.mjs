import test from 'node:test';
import assert from 'node:assert/strict';
import {bagStarters,bagRoles,bagHand} from './hand-bag.mjs';
import {handNewSupply,handPreview,handAttack,handAdvance,handCampaignValid} from './hand-combat.mjs';
import {handRoll,handHold,handFaces} from './hand-dice.mjs';
import {supplyDraft,supplyChoose,supplyBuy} from './hand-supply.mjs';
import {handSupply} from './hand-shop.mjs';

test('a held face and its physical die survive rerolls and save/restore',()=>{
  const r=handNewSupply(74,['medic','pistol','advance']);
  assert.equal(supplyBuy(r,'focus-medic'),true);
  const dice=bagHand(r);assert.equal(new Set(dice.map(d=>d.name)).size,3);
  for(const d of dice)assert.equal(new Set(d.faces.map(f=>handFaces[f].kind)).size,3);
  handRoll(r,'both');const face=r.dice[0].face;handHold(r,0);handRoll(r,'both');
  const loaded=JSON.parse(JSON.stringify(r));
  assert.ok(handCampaignValid(loaded));assert.equal(loaded.dice[0].face,face);assert.deepEqual(bagHand(loaded),dice);
});

test('a carried pistol pays once for an early attack, zero for waiting',()=>{
  for(const throws of [1,2,3]){
    const r=handNewSupply(51,['medic','pistol','smoke']);
    for(let i=0;i<throws;i++)handRoll(r,'both');
    ['medic','pistol','pistol'].forEach((f,i)=>r.dice[i].face=f);
    const before=handSupply(r),report=handAttack(r);
    assert.equal(report.supplyBreakdown.quickDraw||0,Number(throws<3));assert.equal(handSupply(r)-before,report.supplyEarned);
    assert.equal(handAttack(r),null);
  }
});

test('play every opening kit through a complete operation and validate every receipt',()=>{
  for(const p of bagStarters('person'))for(const w of bagStarters('weapon'))for(const t of bagStarters('tactic')){
    const r=handNewSupply(123,[p,w,t]);
    for(let count=0;!['victory','defeat'].includes(r.phase);count++){
      assert.ok(count<150);
      const draft=supplyDraft(r);
      if(draft)assert.ok(supplyChoose(r,draft.options[0].id));
      else if(r.phase==='reward')assert.ok(handAdvance(r,'recruit',true));
      else{handRoll(r,'both');if(handPreview(r).dud)handRoll(r,'action');handAttack(r);}
      assert.ok(handCampaignValid(r),JSON.stringify([p,w,t,r.step,r.turn,r.phase]));
    }
    for(const role of bagRoles)assert.ok(r.supplyRun.bag.items.filter(x=>handFaces[x.id].kind===role).length<=2);
  }
});

test('the first crate pays once without stopping combat, then one reward unlocks the next position',()=>{
  const run=handNewSupply(42,['scout','carbine','smoke']);
  let paid=0;
  while(run.phase==='battle'){
    assert.equal(supplyDraft(run),null);
    handRoll(run,'both');
    ['scout','carbine','smoke'].forEach((id,i)=>run.dice[i].face=id);
    paid+=handAttack(run).supplyBreakdown.crate||0;
  }
  assert.equal(paid,2);
  const draft=supplyDraft(run);
  assert.equal(draft.options.length,3);
  assert.ok(supplyChoose(run,'pass'));
  assert.equal(supplyDraft(run),null);
  assert.ok(handAdvance(run,'recruit',true));
  assert.ok(handCampaignValid(run));
});
