'use strict';
const test=require('node:test');
const {nextBattleAction}=require('./battle-action.cjs');
const assert=require('node:assert/strict');
const E=require('../field-engine.js');

const copy=s=>JSON.parse(JSON.stringify(s));
const phases={};
const samples={};
for(let seed=1;seed<=500;seed++){
  const s=E.newRun(seed);
  for(let count=0;count<300;count++){
    phases[s.phase]=(phases[s.phase]||0)+1;
    assert.ok(E.validate(s),'valid '+s.phase+' save at seed '+seed+' depth '+s.depth);
    if(!samples[s.phase]) samples[s.phase]=copy(s);
    if(s.phase==='route' && s.history.length) samples.progress ||= copy(s);
    if(s.phase==='route' && s.routes.some(r=>r.objective?.kind==='event')) samples.quietFork ||=copy(s);
    if(s.phase==='battle' && s.objective) samples.mission ||=copy(s);
    if(s.phase==='over') break;
    if(s.phase==='route') E.act(s,{type:'enter',id:s.routes[(s.depth+seed)%s.routes.length].id});
    else if(s.phase==='event') E.act(s,{type:'event',id:s.objective.choices.find(c=>(c.cost||0)<=s.coins).id});
    else if(s.phase==='camp' && E.rewards(s).length) assert.ok(E.act(s,{type:'reward',id:E.rewards(s)[0].id}));
    else assert.ok(E.act(s,{type:s.phase==='battle'?nextBattleAction(s):'leave'}));
  }
}
function invalid(key,edit) {
  const s=copy(samples[key]); edit(s); assert.equal(E.validate(s),false);
}
test('natural play and older saves without reserve survive every phase',()=>{
  assert.deepEqual(Object.keys(phases).sort(),['battle','camp','event','over','route']);
  for(const s of Object.values(samples)) {const legacy=copy(s);delete legacy.reserve;assert.ok(E.validate(legacy));}
});
test('malformed history never reaches the map',()=>{
  invalid('progress',s=>s.history[0]=null);
  invalid('progress',s=>s.history[0].lane=5);
  invalid('progress',s=>s.history.pop());
  invalid('progress',s=>s.history[0].step++);
});
test('event preview and active event share verified choices',()=>{
  invalid('quietFork',s=>s.routes.find(r=>r.objective?.kind==='event').objective.choices=[null]);
  invalid('quietFork',s=>s.routes.find(r=>r.objective?.kind==='event').objective.id='missing');
  invalid('event',s=>s.objective.choices[0].cost=-10);
  invalid('event',s=>s.objective.choices[0].reward=50);
  invalid('event',s=>s.objective.choices[1]=s.objective.choices[0]);
  invalid('event',s=>s.objective=null);
});
test('objective IDs, progress and route phase agree',()=>{
  invalid('mission',s=>s.objective.id='missing');
  invalid('mission',s=>s.objective.goal=Infinity);
  invalid('mission',s=>s.objective.progress=-1);
  invalid('mission',s=>s.route.objective.kind='bogus');
  invalid('route',s=>s.route=s.routes[0]);
});
test('only a defeated squad can be over and each live soldier is unique',()=>{
  invalid('over',s=>s.squad[0].hp=1);
  invalid('camp',s=>s.squad.forEach(a=>a.hp=0));
  invalid('battle',s=>s.squad.push(copy(s.squad[0])));
  invalid('route',s=>s.phase='over');
});
