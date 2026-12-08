const test=require('node:test');
const {nextBattleAction}=require('./battle-action.cjs');
const assert=require('node:assert/strict');
const E=require('../field-engine.js');

function visitNextCamp(s) {
  const route=s.routes.reduce((safest,r)=>r.risk<safest.risk?r:safest);
  assert.ok(E.act(s,{type:'enter',id:route.id}));
  if(s.phase==='event') {
    const gratis=s.objective.choices.find(choice=>!choice.cost);
    assert.ok(E.act(s,{type:'event',id:gratis.id}));
  }
  for(let i=0;i<20 && s.phase==='battle';i++) assert.ok(E.act(s,{type:nextBattleAction(s)}));
  assert.equal(s.phase,'camp');
}

test('free room reward survives saves, can only be taken once, and upgrades its displayed face',()=>{
  const s=E.newRun(53,{best:3});
  visitNextCamp(s);
  const choices=E.rewards(s),copy=JSON.parse(JSON.stringify(s));
  assert.deepEqual(E.rewards(copy),choices);
  assert.equal(E.act(s,{type:'leave'}),false);
  assert.deepEqual(choices.map(c=>c.kind),['skill','attack']);
  const upgrade=choices[1], die=s.bag.find(d=>d.id===upgrade.die);
  const before=[...die.levels],wallet=s.coins;
  assert.ok(E.act(s,{type:'reward',id:upgrade.id}));
  before[upgrade.face-1]++;
  assert.deepEqual(die.levels,before);
  assert.equal(s.coins,wallet);
  assert.deepEqual(E.rewards(s),[]);
  assert.equal(E.act(s,{type:'reward',id:choices[0].id}),false);
  assert.ok(E.validate(JSON.parse(JSON.stringify(s))));
});

test('six rooms give six rewards, two shops and a boss reward before the next front',()=>{
  const s=E.newRun(1);
  const shops=[];
  for(let room=1;room<=6;room++){
    visitNextCamp(s);
    const choices=E.rewards(s);
    assert.equal(choices.length,room<=2?1:2);
    if(room<=2) assert.ok(choices[0].autoEquip);
    assert.ok(E.act(s,{type:'reward',id:choices[0].id}));
    if(E.hasShop(s)){
      shops.push(room);
      const recruit=s.offers.find(o=>o.kind==='recruit');assert.ok(recruit);
      if(room===3) {assert.ok(E.act(s,{type:'buy',id:recruit.id}));assert.equal(s.squad.length,2);}
    }else{
      assert.deepEqual(s.offers,[]);
      const before=JSON.stringify(s);
      for(const type of ['rest','buy','upgrade','stow','copyDie','restoreDie']){
        assert.equal(E.act(s,{type,id:s.bag[0].id,face:1}),false);
      }
      assert.equal(JSON.stringify(s),before);
    }
    if(room===6){
      assert.equal(s.route.fort,true);
      assert.deepEqual(choices.map(c=>c.kind),['health','link']);
    }
    assert.ok(E.act(s,{type:'leave'}));
  }
  assert.deepEqual(shops,[3,6]);
  assert.equal(s.sector,2);
  assert.equal(s.step,0);
});

test('a previous-edition camp can finish its saved visit without claiming another reward',()=>{
  const s=E.newRun(54,{best:0,legacyBest:0});
  visitNextCamp(s);
  delete s.rewardClaimed;
  assert.ok(E.hasShop(s));
  assert.deepEqual(E.rewards(s),[]);
  assert.ok(E.validate(s));
  assert.ok(E.act(s,{type:'leave'}));
  visitNextCamp(s);
  assert.ok(!E.hasShop(s));
  assert.equal(E.rewards(s).length,2);
});

test('personal rewards can improve a recruit without switching lead or changing the shared offer',()=>{
  const s=E.newRun(65,{best:3});
  const extra=E.newRun(65,{},'char-ortiz','w-carbine').squad[0];
  s.squad.push(extra);
  visitNextCamp(s);
  const lead=structuredClone(s.squad[0]),other=E.rewards(s,1);
  assert.deepEqual(other[1],E.rewards(s,0)[1]);
  assert.deepEqual(E.rewards(s,-1),[]);
  const skill=other.find(r=>r.kind==='skill'),face=skill.face;
  const before=E.skillInfo(s,1).levels[face-1];
  assert.ok(E.act(s,{type:'reward',id:skill.id,index:1}));
  assert.equal(s.actor,0);
  assert.deepEqual(s.squad[0],lead);
  assert.equal(E.skillInfo(s,1).levels[face-1],before+1);
  assert.equal(s.last.reward.recipient,extra.id);
});

test('a high-risk patrol offers the exact advertised combo as a reward choice',()=>{
  const s=E.newRun(41,{},'char-lane','w-garand',{basicLanding:true});
  const route={id:'1.4.2',sector:1,step:4,terrain:'woods',risk:3};
  s.depth=3;
  const prize=E.patrolReward(s,route);
  assert.ok(prize && !s.links.includes(prize.id));
  assert.equal(E.patrolReward(s,{...route,risk:2}),null);
  assert.equal(E.patrolReward(s,{...route,objective:{kind:'event'}}),null);
  assert.equal(E.patrolReward({...s,combatVersion:undefined},route),null);
  assert.equal(E.rewardType(route,s.meta,s),'Squad combo');
  Object.assign(s,{phase:'camp',route,step:4,depth:4,rewardClaimed:false,last:{}});
  const [combo,other]=E.rewards(s);
  assert.equal(combo.source,prize.id);
  assert.equal(combo.detail,prize.text);
  assert.notEqual(other.kind,'link');
  assert.ok(E.act(s,{type:'reward',id:combo.id}));
  assert.deepEqual(s.links,[prize.id]);
  assert.notEqual(E.patrolReward(s,route)?.id,prize.id);
});
