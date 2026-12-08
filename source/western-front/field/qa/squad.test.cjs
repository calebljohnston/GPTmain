'use strict';
const test=require('node:test');
const {nextBattleAction}=require('./battle-action.cjs');
const assert=require('node:assert/strict');
const E=require('../field-engine.js');
const C=require('../field-catalog.js');
const act=(run,type,details={})=>E.act(run,{type,...details});

function step(s){
  if(s.phase==='route')return act(s,'enter',{id:s.routes[0].id});
  if(s.phase==='event')return s.objective.choices.some(c=>act(s,'event',{id:c.id}));
  if(s.phase==='battle')return act(s,nextBattleAction(s));
  return E.rewards(s).length ? act(s,'reward',{id:E.rewards(s)[0].id}) : act(s,'leave');
}
function firstShop(meta){
  const s=E.newRun(21,meta);
  while(!E.hasShop(s)){assert.notEqual(s.phase,'over');assert.ok(step(s));}
  return s;
}

test('the scout and medic engrave different effects on the same face',()=>{
  for(const [id,kind] of [['char-lane','guard'],['char-ortiz','heal']]){
    const s=E.newRun(30,{...E.mergeMeta(),best:3},id);
    assert.equal(E.skillInfo(s,0).kind,kind);
    assert.equal(E.skillInfo(s,0).rank,1);
    s.phase='camp';s.step=3;s.coins=20;
    const face=2;
    const prev=E.skillInfo(s,0);
    assert.ok(act(s,'train',{index:0,face}));
    assert.equal(s.coins,17);
    assert.deepEqual(E.skillInfo(s,0).levels,prev.levels.map((n,i)=>n+Number(i===face-1)));
    assert.equal(E.skillInfo(s,0).rank,2);
    assert.equal(E.skillFaceInfo(s,0,face).current,kind==='guard'?'+2 guard':'+2 HP for the lead');
    assert.equal(E.skillCost(s,0,face),5);
  }
});
test('shop assignment, companion gear and skill rolls belong to the soldier across exchanges',()=>{
  const s=firstShop();s.coins=100;
  const recruit=s.offers.find(o=>o.kind==='recruit');
  assert.ok(act(s,'buy',{id:recruit.id}));
  const hero=s.squad[1],original=s.squad[0].worn.weapon,other=hero.worn.weapon;
  assert.notEqual(other,original);
  assert.equal(E.canOutfit(s,0,other),false);
  const originalKit=s.bag.find(d=>d.type==='supply');
  assert.ok(act(s,'copyDie',{id:originalKit.id}));
  const kit=s.bag.at(-1);
  assert.ok(act(s,'outfit',{index:1,id:kit.id}));
  assert.equal(hero.worn.supply,kit.id);
  assert.equal(act(s,'stow',{id:other}),false);
  assert.equal(E.canOutfit(s,0,kit.id),false);
  assert.ok(act(s,'reward',{id:E.rewards(s)[0].id}));assert.ok(act(s,'leave'));
  const battle=s.routes.find(r=>r.objective?.kind!=='event');assert.ok(act(s,'enter',{id:battle.id}));
  assert.ok(act(s,'roll-gear'));assert.ok(act(s,'roll-attack'));
  assert.equal(E.equippedRolls(s,1).length,2);
  const weapon=E.equippedRolls(s,1).find(d=>d.type==='weapon');
  const equipment=E.equippedRolls(s,1).find(d=>d.type==='supply');
  const otherPip=[1,2,3,4,5,6].find(v=>v!==weapon.value && v!==equipment.value);
  const number=s.hand[0];for(const d of s.hand)d.value=otherPip;
  const unlinked=E.assist(s,1);number.value=weapon.value;
  assert.equal(E.assist(s,1).attack,unlinked.attack+2);
  number.value=equipment.value;
  assert.equal(E.assist(s,1).guard,unlinked.guard+2);
  const rolls=JSON.stringify([E.equippedRolls(s,1),s.skillRolls]);
  assert.ok(act(s,'reroll'));assert.equal(JSON.stringify([E.equippedRolls(s,1),s.skillRolls]),rolls);
  s.skillRolls[1]=C.byId[hero.id].pip;
  assert.ok(E.preview(s).effects.some(e=>e.id==='skill-1'));
  assert.ok(E.validate(JSON.parse(JSON.stringify(s))));
  hero.hp=0;
  assert.deepEqual(E.assist(s,1),{attack:0,guard:0});
  assert.ok(!E.preview(s).effects.some(e=>e.id==='skill-1'));
});
test('the fifth class can join and a sixth cannot be purchased',()=>{
  const s=firstShop({...E.mergeMeta(),best:36});s.coins=200;
  for(const c of C.characters.slice(1,6)){
    const offer={id:'recruit-'+c.id,kind:'recruit',source:c.id,name:c.name,cost:12};
    s.offers=[offer];
    const size=s.squad.length;
    assert.equal(act(s,'buy',{id:offer.id}),size<E.squadLimit);
  }
  assert.equal(s.squad.length,5);
  assert.equal(new Set(s.squad.map(u=>u.worn.weapon)).size,5);
  assert.ok(E.validate(s));
});
test('legacy class IDs acquire a skill die and an assigned weapon on the next roll',()=>{
  const s=E.newRun(14,{best:0,legacyBest:0});
  delete s.battleFlowVersion;
  delete s.squad[0].worn;delete s.squad[0].skill;
  assert.ok(E.validate(s));
  assert.equal(E.skillInfo(s,0).rank,1);
  assert.ok(act(s,'enter',{id:s.routes[0].id}));
  assert.ok(s.squad[0].worn.weapon);
  assert.ok(E.skillInfo(s,0).value>0);
  assert.ok(E.validate(s));
});
