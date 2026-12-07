import test from 'node:test';
import assert from 'node:assert/strict';
import {bagStarters,bagRoles,bagHand,bagWorkshop,bagRolledMark,bagEntry,bagFocusRule,bagFindTrigger} from './hand-bag.mjs';
import {handNewSupply,handPreview,handAttack,handAdvance,handCampaignValid} from './hand-combat.mjs';
import {handRoll,handHold,handFaces} from './hand-dice.mjs';
import {supplyDraft,supplyChoose,supplyBuy,supplyTrainFace,supplyOffers,supplyBoonRule} from './hand-supply.mjs';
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

test('item training names the signature face gained and the squad face it replaces',()=>{
  assert.equal(bagFocusRule('scout'),'4 Scout faces instead of 3. One weapon face on its die becomes Scout.');
  assert.equal(bagFocusRule('pistol'),'4 Pistol faces instead of 3. One soldier face on its die becomes Pistol.');
  assert.equal(bagFocusRule('smoke'),'4 Smoke screen faces instead of 3. One soldier face on its die becomes Smoke screen.');
  const run=handNewSupply(5,['scout','pistol','smoke']);
  const offers=supplyOffers(run);
  assert.match(offers.find(x=>x.id==='focus-scout').detail,/weapon face/);
  assert.match(offers.find(x=>x.id==='focus-pistol').detail,/soldier face/);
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

test('every side of each owned die can be trained individually and only once',()=>{
  const picks=['scout','pistol','smoke'];
  for(const die of bagWorkshop(handNewSupply(5,picks)))for(let side=0;side<6;side++){
    const r=handNewSupply(5,picks),key=die.key+'-'+side;
    assert.ok(supplyTrainFace(r,key));
    assert.equal(handSupply(r),0);
    assert.equal(r.supplyRun.bag.marks[key],die.faces[side]);
    r.shop.supply=4;assert.equal(supplyTrainFace(r,key),false);
    assert.ok(handCampaignValid(JSON.parse(JSON.stringify(r))));
  }
});

test('a trained six retains its score and multiplies its attack only on the selected die',()=>{
  for(let seed=1;seed<=500;seed++){
    const r=handNewSupply(seed,['scout','carbine','smoke']);
    supplyTrainFace(r,'n2-5');handRoll(r,'both');
    if(r.dice[4].face!=='pip6'||handPreview(r).dud)continue;
    const plain=structuredClone(r);delete plain.supplyRun.bag.marks;
    const a=handAttack(r),b=handAttack(plain);
    assert.deepEqual(a.scorecard,b.scorecard);assert.deepEqual(a.pattern,b.pattern);
    assert.equal(a.base-b.base,1);
    assert.equal(a.baseTerms.filter(t=>t.name.includes('★')).length,1);
    assert.equal(a.baseTerms.find(t=>t.name.includes('★')).slot,4);
    assert.ok(handCampaignValid(r));return;
  }
  assert.fail('no seeded six');
});

test('holding one trained physical side preserves it across rerolls and save/load',()=>{
  for(let seed=1;seed<100;seed++){
    const r=handNewSupply(seed,['scout','pistol','smoke']),die=bagHand(r)[0];
    const twin=structuredClone(r);handRoll(twin,'both');
    const side=twin.dice[0].side;
    assert.ok(supplyTrainFace(r,die.key+'-'+side));handRoll(r,'both');
    assert.ok(bagRolledMark(r,0));handHold(r,0);handRoll(r,'both');
    const saved=JSON.parse(JSON.stringify(r));assert.ok(handCampaignValid(saved));
    assert.equal(saved.dice[0].side,side);assert.ok(bagRolledMark(saved,0));
    const different=die.faces.findIndex((f,i)=>i!==side&&f===die.faces[side]);
    if(different<0)continue;
    saved.dice[0].side=different;assert.equal(bagRolledMark(saved,0),false);return;
  }
  assert.fail('no duplicate face');
});

test('Courier movement and early Pistol pay stack only when their conditions are met',()=>{
  const run=handNewSupply(36,['scout','pistol','advance']);
  function fire(ground){
    run.ground=ground;handRoll(run,'both');
    ['courier','pistol','advance'].forEach((id,i)=>run.dice[i].face=id);
    return handAttack(run);
  }
  const moved=fire(0);
  assert.equal(moved.supplyBreakdown.courier,1);assert.equal(moved.supplyBreakdown.quickDraw,2);
  assert.equal(fire(6).supplyBreakdown.courier,undefined);
});

test('Salvage pays on the armor break and a Sapper can counter on the following hand',()=>{
  const run=handNewSupply(3,['scout','carbine','smoke']);
  handRoll(run,'both');['scout','carbine','salvage'].forEach((id,i)=>run.dice[i].face=id);
  const opened=handAttack(run);assert.equal(opened.supplyBreakdown.salvage,2);
  handRoll(run,'both');['sapper','rifle','counter'].forEach((id,i)=>run.dice[i].face=id);
  const terms=handPreview(run).baseTerms;
  assert.ok(terms.some(t=>t.name==='Previous armor breach'));
  assert.equal(terms.some(t=>t.name==='Counterattack after block'),opened.blockedHits>0);
  run.report.blockedHits=1;
  assert.equal(handPreview(run).baseTerms.find(t=>t.name==='Counterattack after block').value,2);
});

test('new first finds offer matches or runs while saved company bags keep their previous draft',()=>{
  const run=handNewSupply(42,['scout','pistol','smoke']);
  run.phase='reward';
  const current=supplyDraft(run).options;
  assert.deepEqual(current.map(o=>o.id),['marksman','rifleman','pass']);
  assert.match(current[0].detail,/matching group/);
  assert.match(current[1].detail,/consecutive numbers for \+30/);
  run.supplyRun.bag.edition=2;
  assert.match(supplyDraft(run).options[1].detail,/consecutive numbers for \+15/);
  assert.equal(supplyBoonRule('Rifleman',run.supplyRun.bag),bagEntry('rifleman',run.supplyRun.bag)[1]);
  delete run.supplyRun.bag.edition;
  assert.notDeepEqual(supplyDraft(run).options.map(o=>o.id),current.map(o=>o.id));
  assert.ok(supplyChoose(run,'pass'));
  assert.equal(supplyDraft(run),null);
});

test('second rewards name one surviving-kit interaction and remove hints that lose their partner',()=>{
  const draftFor=(first,seed=1)=>{
    const run=handNewSupply(seed,['scout','pistol','smoke']);
    run.step=1;run.phase='reward';run.supplyRun.bag.claimed=2;
    run.supplyRun.bag.items.push({id:first,trained:false});
    return [run,supplyDraft(run)];
  };
  let checkedReplacement=false;
  for(let seed=0;seed<200;seed++){
    const [,draft]=draftFor('marksman',seed);
    const kept=draft.options.find(o=>/^(rifle|automatic)~pistol$/.test(o.id));
    if(!kept)continue;
    const id=kept.id.split('~')[0];
    const removed=draft.options.find(o=>o.id===id+'~marksman');
    assert.match(kept.hint,/Scoped rifle bonus/);
    assert.equal(removed.hint,'');
    checkedReplacement=true;break;
  }
  assert.ok(checkedReplacement);
  let checkedPair=false;
  for(let seed=0;seed<200;seed++){
    const [paired]=draftFor('marksman',seed);
    const rifleman=supplyDraft(paired).options.find(o=>o.id==='rifleman');
    if(!rifleman)continue;
    assert.match(rifleman.hint,/both find bonuses/);
    checkedPair=true;break;
  }
  assert.ok(checkedPair);
  let checkedNumberLink=false;
  for(let seed=0;seed<200;seed++){
    const [linked]=draftFor('rifleman',seed);
    const hinted=supplyDraft(linked).options.find(o=>/(Small|Large) Straight/.test(o.hint));
    if(!hinted)continue;
    assert.match(hinted.hint,/Rifleman bonus/);
    assert.equal(supplyDraft(linked).options.find(o=>o.id==='pass').hint,undefined);
    checkedNumberLink=true;break;
  }
  assert.ok(checkedNumberLink);
});

test('matches and runs reward the active find, stack with each other, and preserve old receipts',()=>{
  const inspect=(faces,values,edition=3)=>{
    const run=handNewSupply(49,['scout','pistol','smoke']);
    run.supplyRun.bag.items.push({id:'marksman',trained:false},{id:'rifleman',trained:false});
    if(edition===1)delete run.supplyRun.bag.edition;
    else run.supplyRun.bag.edition=edition;
    handRoll(run,'both');
    [...faces,...values.map(v=>'pip'+v)].forEach((face,i)=>run.dice[i].face=face);
    return handPreview(run);
  };
  const hand=[1,1,2,3,6];
  assert.equal(inspect(['scout','marksman','smoke'],hand).boonPoints,15);
  assert.equal(inspect(['rifleman','pistol','smoke'],hand).boonPoints,30);
  assert.equal(inspect(['rifleman','pistol','smoke'],hand,2).boonPoints,15);
  const both=inspect(['rifleman','marksman','smoke'],hand);
  assert.equal(both.boonPoints,45);
  assert.equal(both.boonName,'Scoped rifle + Rifleman');
  assert.equal(inspect(['marksman','smoke','smoke'],[5,5,5,5,5]).boonPoints,0);
  assert.equal(inspect(['scout','marksman','smoke'],[2,2,4,4,6]).boonPoints,15);
  assert.equal(inspect(['rifleman','pistol','smoke'],[5,4,4,3,2]).boonPoints,60);
  assert.equal(inspect(['rifleman','pistol','smoke'],[5,4,3,2,1]).boonPoints,90);
  assert.equal(inspect(['rifleman','marksman','smoke'],hand,1).boonPoints,0);
});

test('find triggers name the exact matching group and run without changing their reward',()=>{
  const bag={edition:3};
  assert.equal(bagFindTrigger(bag,['marksman'],[1,1,2,3,6]),'Pair of 1s +15');
  assert.equal(bagFindTrigger(bag,['rifleman'],[1,1,2,3,6]),'1–3 run +30');
  assert.equal(bagFindTrigger(bag,['marksman','rifleman'],[5,4,4,3,2]),'Pair of 4s +15 · 2–5 run +60');
  assert.equal(bagFindTrigger(bag,['marksman'],[4,4,4,4,6]),'4 matching 4s +45');
  assert.equal(bagFindTrigger(bag,['scout'],[1,1,2,3,6]),'');
});

test('the first throw after taking a find fields it on its own die, then ordinary rerolls resume',()=>{
  for(const id of ['marksman','rifleman']){
    let rerolled=false;
    for(let seed=0;seed<30;seed++){
      const run=handNewSupply(seed,['scout','pistol','smoke']);
      run.step=1;run.turn=1;run.supplyRun.bag.claimed=2;
      run.supplyRun.bag.items.push({id,trained:false});
      assert.ok(handRoll(run,'numbers'));
      assert.ok(handRoll(run,'action'));
      assert.equal(bagHand(run)[0].key,id);
      assert.equal(bagHand(run)[0].faces[run.dice[0].side],id);
      assert.ok(handPreview(run).activeFaces.includes(id));
      const saved=structuredClone(run);
      handHold(saved,0);handRoll(saved,'both');
      assert.deepEqual(saved.dice[0],{...run.dice[0],held:true});
      handRoll(run,'both');
      if(run.dice[0].face!==id)rerolled=true;
    }
    assert.ok(rerolled);
  }
});

test('a shared 1,1,2,3,6 hand favors different number holds with the two first finds',()=>{
  function averageAttack(find,held){
    const run=handNewSupply(11,['scout','pistol','smoke']);
    run.supplyRun.bag.items.push({id:find,trained:false});
    handRoll(run,'both');
    const squad=find==='marksman'?['scout','marksman','smoke']:['rifleman','pistol','smoke'];
    squad.forEach((face,i)=>run.dice[i].face=face);
    held.forEach((value,i)=>run.dice[3+i].face='pip'+value);
    function reroll(index){
      if(index===run.dice.length)return handPreview(run).rolledDamage*10;
      let sum=0;
      for(let value=1;value<=6;value++){
        run.dice[index].face='pip'+value;
        sum+=reroll(index+1);
      }
      return sum/6;
    }
    return reroll(3+held.length);
  }
  const matching=[1,1],consecutive=[1,2,3];
  assert.ok(averageAttack('marksman',matching)>averageAttack('marksman',consecutive)+10);
  assert.ok(averageAttack('rifleman',consecutive)>averageAttack('rifleman',matching)+10);
});
