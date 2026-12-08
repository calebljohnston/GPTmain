/* Assertions for mechanics that can regress independently of win-rate. */
'use strict';
const {nextBattleAction}=require('./battle-action.cjs');
const assert = require('node:assert/strict');
const E = require('../field-engine.js');
const C = require('../field-catalog.js');
const clone = x=>JSON.parse(JSON.stringify(x));
const move = (s,type,args={})=>E.act(s,{type,...args});
function tapped(s,type,args={}) { assert.ok(move(s,type,args), `expected ${type} ${JSON.stringify(args)} to succeed`); }
function sampleBattle(seed=1,meta,step='aim') {
  const s=E.newRun(seed,meta);
  for(const route of s.routes) {const copy=clone(s); if(move(copy,'enter',{id:route.id}) && copy.phase==='battle') {
      tapped(copy,'roll-gear');
      if(step==='aim')tapped(copy,'roll-attack');
      return copy;
    }}
  throw Error('No entry battle for '+seed);
}
function sampleCamp() {
  for(let seed=1; seed<100;seed++) {
    const s=sampleBattle(seed);
    for(let n=0;s.phase==='battle'&&n<40;n++)tapped(s,nextBattleAction(s));
    if(s.phase==='camp')return s;
  }
  throw Error('No reachable first camp');
}
function sampleShop(meta) {
  for(let seed=1;seed<=100;seed++) {
    const s=E.newRun(seed,meta);
    for(let n=0;n<40 && s.phase!=='over';n++) {
      if(s.phase==='route') tapped(s,'enter',{id:s.routes[0].id});
      else if(s.phase==='battle') tapped(s,nextBattleAction(s));
      else if(s.phase==='event') tapped(s,'event',{id:s.objective.choices.find(c=>(c.cost || 0)<=s.coins).id});
      else if(s.phase==='camp'){
        const reward=E.rewards(s)[0];
        if(reward)tapped(s,'reward',{id:reward.id});
        if(E.hasShop(s))return s;
        tapped(s,'leave');
      }
    }
  }
  throw Error('No reachable shop');
}
const cases=[];
function test(name,fn) {fn();cases.push(name);console.log('PASS',name);}
test('same seed reproduces full initial state and combat roll',()=>assert.deepEqual(sampleBattle(14),sampleBattle(14)));
test('forecast is pure and save/reload preserves outcome and RNG',()=>{
  const a=sampleBattle(2),b=clone(a),initial=clone(a);
  for(let i=0;i<100;i++)E.preview(a);
  assert.deepEqual(a,initial); assert.deepEqual(E.preview(a),E.preview(b));
  for(const run of [a,b]) {tapped(run,'hold',{id:run.hand[0].id});tapped(run,'reroll');tapped(run,'commit');}
  assert.deepEqual(a,b);
});
test('held dice keep face and only retained dice earn held status',()=>{
  const s=sampleBattle(5),id=s.hand[0].id;
  tapped(s,'hold',{id});const original=clone(s.hand[0]); const orders=s.orders;
  assert.ok(!original.kept);tapped(s,'reroll');
  const held=s.hand.find(d=>d.id===id); assert.ok(held.kept);assert.equal(held.value,original.value);assert.ok(s.orders<orders);
  assert.ok(!s.hand.filter(d=>d.id!==id).some(d=>d.kept));
});
test('each matching number activates the equipped weapon, with an independent engraved-face bonus',()=>{
  const s=sampleBattle(6),weapon=s.kitRoll.find(d=>d.type==='weapon');
  weapon.value=4;
  for(const level of [0,1]) {
    weapon.level=level;
    for(let count=0;count<=5;count++) {
      s.hand.forEach((d,i)=>{d.value=i<count?4:1;d.level=0;});
      const bonus=E.preview(s).effects.find(effect=>effect.id===weapon.id);
      const total=count*E.weaponMatchAttack+E.diePoints(weapon).bonusAttack;
      assert.equal(bonus?.text,total ? '+'+total+' attack' : undefined);
    }
  }
  assert.equal(E.preview(s).base.gearAttack,C.itemStats(weapon.source).attack);
});
test('rerolling a single number keeps enemy and gear faces in place',()=>{
  for(let seed=5;seed<45;seed++) {
    const s=sampleBattle(seed);
    for(const d of s.hand.slice(1)) tapped(s,'hold',{id:d.id});
    const gear=clone(s.kitRoll),enemy=clone(s.enemy.dice),numbers=s.hand.slice(1).map(d=>d.value);
    tapped(s,'reroll');
    assert.deepEqual(s.kitRoll,gear);
    assert.deepEqual(s.enemy.dice,enemy);
    assert.deepEqual(s.hand.slice(1).map(d=>d.value),numbers);
  }
});
test('holding all makes reroll a cost-free invalid action',()=>{
  const s=sampleBattle(9);for(const d of s.hand)tapped(s,'hold',{id:d.id});const before=clone(s);
  assert.equal(move(s,'reroll'),false);assert.deepEqual(s,before);
});
test('one face upgrade changes only that face on that physical die',()=>{
  const s=sampleShop();s.coins=100;const id=s.bag[0].id, face=3;
  const bag=clone(s.bag); let last=s.bag[0].levels[face-1];
  const count=3-last;
  for(let i=0;i<count;i++) { const amount=E.upgradeCost(s,id,face), old=s.coins;tapped(s,'upgrade',{id,face});assert.equal(s.coins,old-amount);assert.equal(s.bag[0].levels[face-1],++last); }
  assert.equal(move(s,'upgrade',{id,face}),false);
  bag[0].levels[face-1]=3; assert.deepEqual(s.bag,bag);
});
test('camp cannot spend credits twice on a single purchased offer',()=>{
  const s=sampleShop();s.coins=1000;const offer=s.offers.find(o=>move(s,'buy',{id:o.id}));assert.ok(offer);
  const before=clone(s);assert.equal(move(s,'buy',{id:offer.id}),false);assert.deepEqual(s,before);
});
test('face ownership and unique hand membership over seeded battles',()=>{
  for(let seed=1;seed<=100;seed++) {
    const s=sampleBattle(seed);assert.equal(s.hand.length,new Set(s.hand.map(d=>d.id)).size);
    for(const d of s.hand) {const physical=s.bag.find(b=>b.id===d.id);assert.ok(physical);assert.equal(d.level,physical.levels[d.value-1]);}
  }
});
test('minimum catalog sizes and no duplicate ids',()=>{
  for(const c of ['characters','weapons','tactics']) assert.ok(C[c].length>=20,c);
  const entries=[...C.characters,...C.weapons,...C.tactics,...C.gear];
  assert.equal(new Set(entries.map(e=>e.id)).size,entries.length);
});


test('simultaneous damage can still end the run on an otherwise lethal hit',()=>{
  const s=sampleBattle(1); s.squad[0].hp=1;s.enemy.hp=1;s.orders=0;s.route.risk=3;s.enemy.dice=[6,6];
  for(const d of s.hand){d.value=5;d.level=0;}
  const p=E.preview(s);assert.ok(p.hurt>=1&&p.attack>=1);tapped(s,'commit');
  assert.equal(s.battleOutcome,'defeat');tapped(s,'end-battle');assert.equal(s.phase,'over');assert.equal(s.depth,0);assert.equal(s.last.targetAfter,0);
});
test('a forecast and the resolved numbers agree across 180 distinct openings',()=>{
  for(let seed=1;seed<=180;seed++){
    const s=sampleBattle(seed); const p=clone(E.preview(s));tapped(s,'commit');
    for(const k of ['attack','guard','incoming','hurt','enemyRoll','targetName','actorName','effects']) assert.deepEqual(s.last[k],p[k]);
    assert.equal(s.last.enemyAfter, Math.max(0,s.last.enemyBefore-p.attack));
  }
});
test('the next lead draws their own weapon and a casualty leaves a living teammate in control',()=>{
  const s=sampleShop({best:0,legacyBest:0});s.coins=30;
  const offer=s.offers.find(o=>o.kind==='recruit');assert.ok(offer);
  tapped(s,'buy',{id:offer.id});tapped(s,'leave');
  const battle=s.routes.find(r=>r.objective?.kind!=='event');
  tapped(s,'enter',{id:battle.id});tapped(s,'actor',{index:1});
  const equipped=clone(s.squad.map(unit=>unit.worn));
  tapped(s,'roll-gear');
  assert.equal(s.kitRoll.find(d=>d.type==='weapon').id,equipped[1].weapon);
  assert.deepEqual(s.squad.map(unit=>unit.worn),equipped);
  tapped(s,'roll-attack');
  assert.equal(move(s,'actor',{index:0}),false);
  s.squad[1].hp=1;s.enemy.target=1;s.orders=0;s.route.risk=3;s.enemy.dice=[6,6];s.enemy.hp=200;s.enemy.maxHp=200;
  for(const d of s.hand){d.value=5;d.level=0;}
  assert.ok(E.preview(s).hurt>=1);tapped(s,'commit');assert.equal(s.squad[1].hp,0);assert.equal(s.phase,'battle');assert.equal(s.battleOutcome,'continue');
  tapped(s,'roll-gear');assert.equal(s.actor,0);
  assert.equal(move(s,'actor',{index:1}),false);
});
test('redrawing equipment spends a gear order, then the attack roll locks it in',()=>{
  const s=sampleBattle(1,{best:0,legacyBest:0},'gear'),orders=s.orders;
  const weapon=clone(s.kitRoll.find(d=>d.type==='weapon'));
  tapped(s,'issue',{kind:'supply'});assert.equal(s.orders,orders-1);
  assert.equal(s.kitRoll.find(d=>d.type==='supply').source,'g-dressing');
  assert.deepEqual(s.kitRoll.find(d=>d.type==='weapon'),weapon);
  assert.deepEqual(s.hand,[]);assert.deepEqual(s.enemy.dice,[]);
  const gear=clone(s.kitRoll);tapped(s,'roll-attack');
  assert.deepEqual(s.kitRoll,gear);
  assert.equal(move(s,'issue',{kind:'supply'}),false);
});
test('milestones disclose newly unlocked entries once and make a starter selectable',()=>{
  const s=sampleCamp();const names=s.newUnlocks.map(id=>C.byId[id]);assert.ok(names.length&&names.every(e=>e.unlock===1));
  assert.equal(names[0].id,'g-dressing');
  // The first class milestone is deliberately separate from the first equipment award.
  const soldier=C.characters.filter(e=>e.unlock>0).sort((a,b)=>a.unlock-b.unlock)[0];
  const earned={...s.meta,best:soldier.unlock};
  assert.equal(E.newRun(41,earned,soldier.id).squad[0].id,soldier.id);
  assert.notEqual(E.newRun(41,s.meta,soldier.id).squad[0].id,soldier.id);
});

console.log(`Passed ${cases.length} independent contracts.`);
