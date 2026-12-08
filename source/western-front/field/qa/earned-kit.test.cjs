const test=require('node:test');
const {nextBattleAction}=require('./battle-action.cjs');
const assert=require('node:assert/strict');
const E=require('../field-engine.js');
const C=require('../field-catalog.js');

function takePosition(run) {
  const road=run.routes.reduce((a,b)=>a.risk<=b.risk?a:b);
  assert.ok(E.act(run,{type:'enter',id:road.id}));
  if(run.phase==='event'){
    const choice=run.objective.choices.find(c=>!c.cost);
    assert.ok(E.act(run,{type:'event',id:choice.id}));
  }
  for(let turn=0;run.phase==='battle' && turn<20;turn++){
    if(run.battleStep==='aim') assert.deepEqual(run.skillRolls,[0]);
    assert.ok(E.validate(run));
    assert.ok(E.act(run,{type:nextBattleAction(run)}));
  }
  assert.equal(run.phase,'camp');
}

test('the first two milestones grant one selectable physical die, each in its own slot',()=>{
  const s=E.newRun(5);
  assert.deepEqual(s.bag.map(d=>d.type),['weapon','field','field','field','field','field']);
  for(const [depth,source,type,slot,feature] of [
    [1,'g-dressing','supply','gear','equipment'], [2,'t-field-notes','tactic','tactic','tactics']
  ]){
    assert.ok(!E.featureUnlocked(s.meta,feature));
    assert.equal(E.rewardType(s.routes[0],s.meta),depth===1?'Equipment':'Tactic');
    takePosition(s);
    assert.deepEqual(s.newUnlocks,[source]);
    const [card,...other]=E.rewards(s);
    assert.deepEqual(other,[]);
    assert.ok(card.autoEquip);
    assert.equal(card.source,source);
    assert.equal(s.squad[0][slot],null);
    assert.equal(E.act(s,{type:'leave'}),false);
    const saved=JSON.parse(JSON.stringify(s));
    assert.ok(E.validate(saved));
    assert.deepEqual(E.rewards(saved),[card]);
    assert.ok(E.act(s,{type:'reward',id:card.id}));
    assert.equal(E.act(s,{type:'reward',id:card.id}),false);
    assert.equal(s.last.reward.recipient,s.squad[0].id);
    assert.equal(s.squad[0][slot],source);
    const [physical]=s.bag.filter(d=>d.type===type);
    assert.equal(physical.id,s.squad[0].worn[type]);
    assert.equal(physical.levels[C.byId[source].pip-1],1);
    assert.ok(E.featureUnlocked(s.meta,feature));
    assert.ok(E.validate(s));
    const rerun=E.newRun(77,s.meta);
    assert.equal(rerun.squad[0][slot],source);
    assert.equal(rerun.bag.filter(d=>d.source===source).length,1);
    assert.ok(E.act(s,{type:'leave'}));
  }
  assert.ok(!E.featureUnlocked(s.meta,'skills'));
  takePosition(s);
  assert.ok(E.featureUnlocked(s.meta,'skills'));
  assert.equal(E.rewards(s).length,2);
});

test('an existing v5 profile keeps both earlier schedules without growing either watermark',()=>{
  for(let best=0;best<=36;best++){
    for(const legacyBest of [0,Math.min(12,best)]){
      const profile=E.mergeMeta({best,legacyBest});
      assert.equal(profile.legacyOpening,true);
      for(const item of C.all) assert.equal(E.isUnlocked(profile,item),
        item.unlock<=best || item.v5Unlock<=best || item.legacyUnlock<=legacyBest);
      const later=E.mergeMeta({...profile,best:best+2});
      assert.equal(later.v5Best,best);
      assert.equal(later.legacyBest,legacyBest);
    }
  }
  const returning=E.newRun(7,E.mergeMeta({best:0,legacyBest:0}));
  assert.equal(returning.bag.length,8);
  assert.equal(returning.squad[0].gear,null);
  assert.ok(E.featureUnlocked(returning.meta,'skills'));
});

test('the approach to the first shop previews the skill reward that opens on arrival',()=>{
  const approach={sector:1,step:3,terrain:'woods',fort:false};
  const meta={...E.mergeMeta(),best:2};
  assert.equal(E.featureUnlocked(meta,'skills'),false);
  assert.equal(E.rewardType(approach,meta),'Skill');
  assert.equal(E.rewardType(approach,{...meta,best:3}),'Skill');
});

test('a returning player can replay the landing with their unlocked roster and full profile intact',()=>{
  const meta=E.mergeMeta({best:15,legacyBest:6});
  const s=E.newRun(5,meta,'char-wynn','w-enfield',{basicLanding:true});
  assert.equal(s.squad[0].id,'char-wynn');
  assert.equal(s.squad[0].weapon,'w-enfield');
  assert.equal(s.bag.length,6);
  for(const [feature,source,type] of [
    ['equipment','g-dressing','Equipment'],['tactics','t-field-notes','Tactic']
  ]){
    assert.ok(E.featureUnlocked(s.meta,feature));
    assert.ok(!E.runFeatureUnlocked(s,feature));
    assert.equal(E.skillCost(s,0,1),Infinity);
    assert.equal(E.rewardType(s.routes[0],s.meta,s),type);
    takePosition(s);
    assert.deepEqual(s.newUnlocks,[]);
    assert.deepEqual(s.meta,meta);
    assert.ok(E.runFeatureUnlocked(s,feature));
    const resumed=JSON.parse(JSON.stringify(s));
    const [card,...other]=E.rewards(resumed);
    assert.deepEqual(other,[]);
    assert.equal(card.source,source);
    assert.ok(card.autoEquip);
    assert.ok(E.act(s,{type:'reward',id:card.id}));
    assert.equal(s.squad[0][feature==='equipment'?'gear':'tactic'],source);
    assert.ok(E.act(s,{type:'leave'}));
  }
  assert.ok(!E.runFeatureUnlocked(s,'skills'));
  takePosition(s);
  assert.ok(E.runFeatureUnlocked(s,'skills'));
  assert.deepEqual(s.meta,meta);
  const equipped=E.newRun(5,meta,'char-wynn','w-enfield',{basicLanding:false});
  assert.ok(E.runFeatureUnlocked(equipped,'skills'));
  assert.equal(equipped.squad[0].gear,'g-dressing');
  assert.equal(equipped.squad[0].tactic,'t-field-notes');
  assert.ok(E.validate(equipped));
});
