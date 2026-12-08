// Compares committing against each single-die reroll. Both paired runs share every die and enemy face.
'use strict';
const path=require('node:path');
const dir=path.resolve(__dirname,'..');
const E=require(path.join(dir,'field-engine.js'));
const avg=a=>a.reduce((sum,x)=>sum+x,0)/a.length;
const deepCopy=s=>JSON.parse(JSON.stringify(s));
function exactActions(s) {
 const initial=E.preview(s), result=[{p:initial}];
 for (let i=0;i<s.hand.length;i++) {
  const t=deepCopy(s);
  for(let j=0;j<t.hand.length;j++) {
   const target=i!==j;
   if (t.hand[j].held!==target) E.act(t,{type:'hold',id:t.hand[j].id});
  }
  if(!E.act(t,{type:'reroll'}))throw Error('reroll rejected');
  const options=[]; const min=Math.min(...s.enemy.dice), enemyIndex=s.enemy.dice.indexOf(min);
  for(let face=1;face<=6;face++){
   t.hand[i].value=face;
   t.hand[i].level=t.bag.find(x=>x.id===t.hand[i].id).levels[face-1];
   for(let enemyFace=1;enemyFace<=6;enemyFace++){ t.enemy.dice[enemyIndex]=min; options.push(E.preview(t)); }
  }
  result.push({options});
 }
 return result;
}
function means(s,tray){
 const unit=p=> { const member=s.squad[s.actor]; return (p.attack>=s.enemy.hp||p.objective?.complete) && Math.min(member.maxHp,member.hp+p.heal)>p.hurt ? 1:0; };
 return tray.map((step,i)=>i ? avg(step.options.map(unit)) : unit(step.p));
}
const assert=require('node:assert/strict');
const fixture=E.newRun(55,{best:18});
fixture.depth=1;
delete fixture.landingRouteVersion;
fixture.routes=E.routesAt(fixture,1,1);
const route=fixture.routes.find(r=>r.terrain==='woods');
assert.ok(route);
E.act(fixture,{type:'enter',id:route.id});
assert.ok(E.act(fixture,{type:'roll-gear'}));
assert.ok(E.act(fixture,{type:'roll-attack'}));
fixture.orders=1;fixture.rerolls=1;fixture.squad[0].hp=7;fixture.enemy.hp=fixture.enemy.maxHp=19;
fixture.enemy.dice=[3,6];
for(const face of fixture.hand){
 face.value=face===fixture.hand[0]?1:2;
 face.level=fixture.bag.find(die=>die.id===face.id).levels[face.value-1];
}
const weaponIx=1;
const check=id=>{fixture.squad[0].id=id;return means(fixture,exactActions(fixture));};
const lane=check('char-lane'),moss=check('char-moss');
const report={printedPips:fixture.hand.map(d=>d.value),enemy:fixture.enemy.dice,lane:{commit:lane[0],rerollFirstNumber:lane[weaponIx]},moss:{commit:moss[0],rerollFirstNumber:moss[weaponIx]}};
assert.equal(lane[0],0);
assert.equal(moss[0],1);
assert.ok(lane[weaponIx]>lane[0] && moss[weaponIx]<moss[0]);
console.log(JSON.stringify(report));
