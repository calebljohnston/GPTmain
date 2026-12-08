/* Fund a late-game shop to assemble every build, then observe untouched, engine-dealt combat rolls. */
'use strict';
const assert=require('node:assert/strict');
const E=require('../field-engine.js'),C=require('../field-catalog.js');
const seen=new Set(), tested=new Set();
let boards=0;
const act=(s,type,more={})=>E.act(s,{type,...more});
function buy(s,entry,kind){
  s.offers.push({id:'test-'+entry.id,kind,source:entry.id,name:entry.name,cost:5});
  assert.ok(act(s,'buy',{id:'test-'+entry.id}));
}
function inspect(s){
  const out=E.preview(s);
  boards++;
  assert.equal(s.hand.length,5);
  assert.ok(s.hand.every(d=>d.type==='field'));
  assert.equal(E.equippedRolls(s).length,3);
  for(const e of out.effects)if(C.byId[e.id])seen.add(e.id);
}
for(let seed=1;seed<=4200 && seen.size<C.all.length;seed++){
  const i=seed-1, hero=C.characters[i%21], weapon=C.weapons[(i*5+Math.floor(i/21))%21],
    tactic=C.tactics[(i*4+Math.floor(i/21))%21], gear=C.gear[(i*5+Math.floor(i/21))%9];
  const s=E.newRun(seed,{best:36,legacyBest:0},hero.id,weapon.id);
  const routes=E.routesAt(s,2,1);
  // Controlled inventory only. The engine rolls all attack faces, gear, skill and enemy dice.
  s.phase='camp';s.step=3;s.coins=200;
  buy(s,tactic,'die');buy(s,gear,'die');buy(s,C.characters[(i+1)%21],'recruit');
  for(const item of [tactic,gear]){
    const d=s.bag.find(d=>d.source===item.id);
    assert.ok(act(s,'outfit',{index:0,id:d.id}));
  }
  for(const d of s.bag.filter(d=>d.type==='field'))act(s,'upgrade',{id:d.id,face:1+(Number(d.id.slice(1))+i)%6});
  Object.assign(s,{phase:'route',sector:2,step:0,depth:6,routes,offers:[]});
  if(seed%3===0)s.squad[0].hp=3;
  const route=routes[(seed+Math.floor(i/21))%routes.length];
  if(!act(s,'enter',{id:route.id}) || s.phase!=='battle')continue;
  [hero,weapon,tactic,gear].forEach(e=>tested.add(e.id));
  for(let round=0;round<3 && s.phase==='battle' && s.actor===0;round++){
    if(s.battleOutcome && s.battleOutcome!=='continue') break;
    assert.ok(act(s,'roll-gear'));
    if(seed%4===0 && E.canIssue(s,'supply')) assert.ok(act(s,'issue',{kind:'supply'}));
    assert.ok(act(s,'roll-attack'));
    inspect(s);
    let count=0;
    while(s.orders && count++<4){
      const keep=(seed+count)%5;
      s.hand.forEach((d,j)=>{if(d.held!==(j<keep))act(s,'hold',{id:d.id});});
      assert.ok(act(s,'reroll'));inspect(s);
    }
    act(s,'commit');
  }
}
const missing=C.all.filter(e=>!seen.has(e.id)).map(e=>e.id);
assert.deepEqual(missing,[]);
assert.equal(tested.size,C.all.length);
console.log(seen.size+' class, weapon, tactic and equipment effects observed on '+boards+' engine-dealt and rerolled combat states.');
