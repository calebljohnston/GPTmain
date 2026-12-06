import test from 'node:test';
import assert from 'node:assert/strict';
import {handNewSupply,handPreview,handAttack,handCampaignValid,handAdvance} from './hand-combat.mjs';
import {handRoll} from './hand-dice.mjs';
import {handVolleySequence} from './hand-sequence.mjs';
import {supplyChoose,supplyBuy,supplySwap,supplyDraft,supplyWeaponAttack,supplyDieWeaponRank,supplyOffers} from './hand-supply.mjs';
import {handGuideFace} from './hand-face-guide.mjs';
import {handToPoints} from './hand-points.mjs';

function roll(run,faces,numbers=[3,3,3,1,2]){
  assert(handRoll(run,'both'));
  for(const [i,id] of [...faces,...numbers.map(n=>'pip'+n)].entries())run.dice[i].face=id;
}

test('a loose weapon advertises its own carried rating, including only training on its die',()=>{
  const run=handNewSupply(8);
  assert(supplyBuy(run,'train'));
  run.supplyRun.crate='carbine';
  roll(run,['pistol','carbine','pistol'],[1,2,3,5,6]);
  const rating=i=>supplyWeaponAttack(supplyDieWeaponRank(run.supplyRun,i,run.dice[i].face));
  const preview=handPreview(run);
  assert.equal(preview.rolledDamage,0);
  assert.deepEqual([0,1,2].map(rating),[15,10,10]);
  for(const i of [0,1,2]){
    const g=handGuideFace(run,i,run.dice[i].face,preview);
    assert(g.detail.join(' ').includes(rating(i)+' attack when carried'));
    assert.match(g.thisHand,/0 attack/);
  }
  run.dice[0].face='recruit';
  const carried=handPreview(run);
  const carbineAttack=handToPoints(carried.baseTerms.filter(t=>t.slot===1).reduce((n,t)=>n+t.value,0));
  assert.equal(carbineAttack,rating(1));assert.equal(carried.groundGain,1);
  const shop=supplyOffers(run).find(o=>o.id==='train');
  assert.match(shop.detail,/15 → 20 attack when carried/);
});

// One crate, boon and weapon swap can all change a kit after the dice that
// earned them have already been committed. Prior receipts stay readable.
test('supply rewards preserve the displayed roll and can each be claimed just once',()=>{
  const r=handNewSupply(37);
  assert.equal(r.maxEnemyHP,180);
  assert(supplyBuy(r,'train'));
  roll(r,['pistol','recruit','recruit'],[6,6,6,6,6]);
  const preview=handPreview(r);
  assert.deepEqual(preview.baseTerms.filter(t=>t.name==='Recruit').map(t=>t.slot),[1,2]);
  assert.deepEqual(preview.baseTerms.find(t=>t.name==='Pistol training'),{name:'Pistol training',slot:0,value:.5});
  r.armor=0;r.enemyHP=91;
  assert(handAttack(r).win);assert.equal(supplyDraft(r).kind,'crate');assert(!handAdvance(r,'recruit'));
  assert(supplyChoose(r,'scout'));assert.equal(supplyDraft(r).kind,'boon');assert(supplyChoose(r,'sidearm'));
  assert(handCampaignValid(r));assert(handAdvance(r,'recruit'));
  // The rolled Pistol qualifies for the boon on die II even though only die I has training.
  roll(r,['recruit','pistol','recruit']);
  const p=handPreview(r);
  assert.equal(p.boonPoints,10);assert(!p.baseTerms.some(t=>t.name==='Pistol training'));
  const rolled=Math.floor((p.base+p.numberBonus)*10*p.multiplier);
  assert.equal(Math.round(p.rolledDamage*10),rolled+10);
  r.enemyHP=1;r.armor=0;
  const receipt=handAttack(r),steps=handVolleySequence(receipt);
  assert.equal(steps.find(s=>s.kind==='multiply').attackPoints,rolled);
  assert.equal(steps.find(s=>s.kind==='boon').attackPoints,rolled+10);
  assert.equal(steps.filter(s=>s.kind==='shot').reduce((n,s)=>n+s.points,0),rolled+10);
  assert.equal(supplyDraft(r).kind,'armory');assert(supplyChoose(r,'bazooka'));
  assert.equal(r.supplyRun.weapon.rank,1);assert(handCampaignValid(r));
  assert(supplySwap(r));assert(handCampaignValid(r));assert(supplySwap(r));
  assert(handAdvance(r,'recruit'));r.enemyHP=1;r.armor=0;
  roll(r,['bazooka','recruit','pistol']);assert(handAttack(r).win);
  assert.equal(r.phase,'victory');assert(handCampaignValid(r));
});

test('a mid-battle crate is between hands and preserves already-determined armor and HP',()=>{
  const r=handNewSupply(7);roll(r,['recruit','recruit','pistol']);
  r.enemyHP=110;r.armor=0;
  const receipt=handAttack(r);
  assert.equal(r.phase,'battle');assert.equal(supplyDraft(r).kind,'crate');
  assert.equal(handRoll(r,'both'),false);assert(supplyChoose(r,'sandbags'));
  assert.equal(supplyChoose(r,'sandbags'),false);assert(handCampaignValid(r));assert.equal(receipt.sandbagCover,undefined);
  roll(r,['recruit','recruit','pistol']);assert.equal(handPreview(r).sandbagCover,undefined);
});

test('the armory previews the shared River defense and the actual effect on reply dice',()=>{
  const r=handNewSupply(31);
  for(let step=0;step<2;step++){
    roll(r,['recruit','recruit','pistol'],[6,6,6,6,6]);r.enemyHP=91;r.armor=0;
    assert(handAttack(r).win);
    if(step===0){
      assert(supplyChoose(r,'sandbags'));assert(supplyChoose(r,'barricade'));assert(handAdvance(r,'recruit'));
    }
  }
  const preview=supplyDraft(r).detail;
  assert.match(preview,/300 health · 100 armor/);
  for(const [choice,weapon,health,armor,dice] of [['keep','pistol',170,70,4],['bazooka','bazooka',140,100,3]]){
    const run=structuredClone(r);
    assert(supplyChoose(run,choice));assert(handAdvance(run,'recruit'));
    assert.equal(run.enemyHP,300);assert.equal(run.maxEnemyHP,300);
    for(const shared of [run.position.armor,run.maxArmor,run.armor])assert.equal(handToPoints(shared),100);
    run.enemyHP=170;roll(run,[weapon,'recruit','advance'],[1,2,3,5,6]);
    const receipt=handAttack(run);
    assert.equal(handToPoints(receipt.rolledDamage),30);assert.equal(run.enemyHP,health);
    assert.equal(handToPoints(run.armor),armor);assert.equal(receipt.enemyDice.length,dice);
    assert(handCampaignValid(run));
  }
});
