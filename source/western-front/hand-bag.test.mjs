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
    assert.equal(report.supplyBreakdown.quickDraw||0,(throws<3?2:0));assert.equal(handSupply(r)-before,report.supplyEarned);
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

test('changing just the starter weapon trades Supply for movement or Chance damage',()=>{
  const compare=(id,pips)=>{
    const run=handNewSupply(42,['scout',id,'smoke']);
    handRoll(run,'both');
    ['scout',id,'smoke',...pips.map(n=>'pip'+n)].forEach((face,i)=>run.dice[i].face=face);
    const r=handAttack(run);
    const weaponAttack=r.baseTerms.filter(t=>t.slot===1).reduce((sum,t)=>sum+10*t.value,0);
    return [weaponAttack,r.groundGain,r.supplyBreakdown.quickDraw||0];
  };
  const chance=[1,1,3,5,6];
  assert.deepEqual(compare('pistol',chance),[10,1,2]);
  assert.deepEqual(compare('carbine',chance),[20,2,0]);
  assert.deepEqual(compare('automatic',chance),[30,1,0]);
  assert.deepEqual(compare('automatic',[1,2,3,4,5]),[10,1,0]);
});
