import test from 'node:test';
import assert from 'node:assert/strict';
import {waveNew,waveRoll,waveHold,waveFile,waveFinal,waveSetPlan,wavePreview,waveValid,waveRestore,waveBoxes,waveScores,waveTotal,waveUpper,waveReserve,waveReserveBase,waveReserveStep} from './wave-model.mjs';

test('each manual throw only prepares dice; filing after any number of throws sends one full wave',()=>{
  for(const throws of [1,2,3]){
    const run=waveNew(401);
    assert(waveValid(run));assert.equal(waveHold(run,1),false);
    assert.equal(wavePreview(run),null);assert.equal(waveFile(run,'chance'),false);
    const beforePosts=structuredClone(run.posts);
    let heldFaces;
    for(let i=0;i<throws;i++){
      assert.equal(waveRoll(run),true);
      assert.deepEqual(run.posts,beforePosts);assert.equal(run.depot,run.maxDepot);
      assert.equal(run.last,null);assert.deepEqual(run.boxes,{});
      assert.equal(run.rolls,i+1);
      if(!i){assert(waveHold(run,0));assert(waveHold(run,4));heldFaces=[run.dice[0],run.dice[4]];}
      if(i)assert.deepEqual([run.dice[0],run.dice[4]],heldFaces);
      assert(waveValid(run));
    }
    const previous=structuredClone(run);
    const expected=wavePreview(run);
    assert.deepEqual(run,previous);
    const filed=waveFile(run,'chance');
    assert.equal(filed.depotDamage,expected.depotDamage);
    assert.equal(filed.sections,3);assert.deepEqual(filed.events,expected.events);
    assert(run.posts[0].hp<beforePosts[0].hp);assert.equal(waveFile(run,'upper6'),false);
    assert.equal(run.hand,2);assert.equal(run.rolls,0);
    assert(run.dice.every(v=>v===null));assert(run.held.every(v=>!v));
    assert(waveValid(run));
  }
  const all=waveNew(2);waveRoll(all);
  for(let i=0;i<8;i++)waveHold(all,i);
  const state=structuredClone(all);
  assert.equal(waveRoll(all),false);assert.deepEqual(all,state);
  assert.equal(waveFile(all,'chance').sections,3);
});

test('sprinting bypasses live defenders while assault permanently reduces their health',()=>{
  const run=waveNew(209);waveRoll(run);
  assert(waveSetPlan(run,'ridge','sprint'));
  const all=structuredClone(run.posts);
  const sprint=wavePreview(run);
  assert(sprint.events.some(e=>e.type==='pass'));
  assert(sprint.events.every(e=>e.type!=='post'));
  assert.deepEqual(run.posts,all);
  assert(waveSetPlan(run,'ridge','assault'));
  const forecast=wavePreview(run);
  const hit=waveFile(run,'upper6');
  assert.equal(hit.force,forecast.force);assert.deepEqual(hit.events,forecast.events);
  assert(run.posts[2].hp<all[2].hp);assert.equal(run.posts[0].hp,all[0].hp);
  assert(waveValid(run));
});

test('section power requires a soldier to carry a weapon, and reflects scored number patterns',()=>{
  const run=waveNew(1);waveRoll(run);
  run.dice=['pistol','pistol','pistol',1,1,1,1,1];
  const loose=wavePreview(run);
  assert(!loose.terms.find(t=>t.name==='Carried weapons'));
  assert.deepEqual(loose.terms.find(t=>t.name==='Yahtzee'),{name:'Yahtzee',value:6});
  run.dice[0]='recruit';
  const carried=wavePreview(run);assert.equal(carried.perSection-loose.perSection,4);
  run.dice[1]='scout';assert.equal(wavePreview(run).evasion,1);
});

test('the card uses all 13 categories once, including zeros; reserve is a single deterministic push',()=>{
  const run=waveNew(43);
  run.depot=run.maxDepot=900;
  assert.equal(waveFinal(run),false);assert.deepEqual(waveScores(run),{});
  for(const [i,box] of waveBoxes.entries()){
    waveRoll(run);
    assert.equal(waveFile(run,'invalid box'),false);
    if(i)assert.equal(waveFile(run,waveBoxes[i-1].key),false);
    const score=waveScores(run)[box.key],p=waveFile(run,box.key);
    assert.equal(run.boxes[box.key],score);assert.equal(p.points,score);assert.equal(p.sections,3);
    assert.equal(Object.keys(run.boxes).length,i+1);
    assert(waveValid(run));
  }
  assert(Object.values(run.boxes).includes(0));assert.equal(run.phase,'final');assert.equal(run.hand,13);
  assert.equal(waveRoll(run),false);
  const reserve=waveReserveBase+Math.floor(waveTotal(run)/waveReserveStep);
  assert.equal(waveReserve(run),reserve);assert(waveSetPlan(run,'ridge','sprint'));
  const predicted=wavePreview(run),state=structuredClone(run),result=waveFinal(run);
  assert.deepEqual(predicted,result);assert.equal(result.sections,reserve);assert.deepEqual(result.numbers,[]);
  assert.equal(run.phase,'lost');assert.equal(waveFinal(run),false);
  assert.deepEqual(waveFinal(state),result);assert(waveValid(run));
  const upper={boxes:Object.fromEntries(Array.from({length:6},(_,i)=>['upper'+(i+1),3*(i+1)]))};
  assert.equal(waveUpper(upper),63);assert.equal(waveTotal(upper),98);
});

test('an early depot capture ends immediately; malformed or altered receipts fail validation',()=>{
  const run=waveNew(271);
  for(const post of run.posts)post.hp=0;
  run.depot=1;assert(waveRoll(run));assert.equal(run.phase,'play');assert.equal(run.depot,1);
  const hit=waveFile(run,'chance');assert.equal(hit.depotDamage,1);assert.equal(run.phase,'won');assert(waveValid(run));
  assert.equal(waveFile(run,'chance'),false);assert.equal(waveFinal(run),false);
  const wrong=structuredClone(run);
  wrong.last.depotDamage=2;assert.equal(waveValid(wrong),false);
  const evil=structuredClone(run);evil.dice[0]={toString:1};assert.equal(waveValid(evil),false);
  assert.equal(waveValid({version:1}),false);
});

test('resuming a seeded mid-wave result, held dice and filed hand reproduces the continuation',()=>{
  for(let seed=1;seed<40;seed++){
    let a=waveNew(seed),b=structuredClone(a);
    while(a.phase==='play'){
      const nextRoute=a.hand%3===0?'ridge':'road';
      for(const run of [a,b])waveSetPlan(run,nextRoute,a.hand%4===0?'sprint':'assault');
      assert.deepEqual(waveRoll(a),waveRoll(b));
      for(const run of [a,b]){waveHold(run,1);waveHold(run,6);}
      assert(waveValid(b));b=JSON.parse(JSON.stringify(b));
      assert.deepEqual(waveRoll(a),waveRoll(b));
      assert.deepEqual(waveFile(a,waveBoxes[a.hand-1].key),waveFile(b,waveBoxes[b.hand-1].key));
      assert(waveValid(b));
    }
    if(a.phase==='final')assert.deepEqual(waveFinal(a),waveFinal(b));
    assert.deepEqual(a,b);assert(waveValid(b));
  }
});

// Captured from the v1 model after seed 17's third unheld throw.
function legacyThirdThrow(){
  const run=waveNew(17),faces=['carbine','carbine','pistol'],numbers=[1,1,6,2,3];
  delete run.reserveBase;
  Object.assign(run,{version:1,rng:1575801042,rolls:3,dice:[...faces,...numbers],depot:370,maxDepot:370});
  run.posts[0].hp=31;
  run.last={kind:'throw',hand:1,roll:3,route:'road',order:'assault',sections:1,faces,numbers,
    perSection:6,evasion:0,terms:[{name:'Section',value:6}],travelCost:0,force:6,
    beforeDepot:370,afterDepot:370,depotDamage:0,events:[
      {type:'post',id:'road-1',before:37,after:31,damage:6,loss:6,remaining:0},
      {type:'stop',id:'road-1',before:0,after:0,damage:0,loss:0,remaining:0}]};
  return run;
}

test('a v1 third throw retains earned damage and held faces and can still launch its scored hand once',()=>{
  const old=legacyThirdThrow();old.held[1]=true;
  const run=waveRestore(old);
  assert.equal(run.version,2);assert.equal(run.reserveBase,3);assert.equal(old.version,1);assert(waveValid(run));
  assert.deepEqual(run.dice,old.dice);assert.deepEqual(run.held,old.held);
  assert.equal(run.posts[0].hp,31);assert.equal(waveRoll(run),false);
  assert.equal(waveFile(run,'chance').sections,3);assert.equal(run.posts[0].hp,13);
  assert.equal(waveFile(run,'upper1'),false);assert(waveValid(run));
});

test('a v1 zero-section filing remains the previous result through new-hand rerolls and reloads',()=>{
  const old=legacyThirdThrow();
  Object.assign(old.last,{kind:'file',sections:0,force:0,events:[],key:'chance',points:13,bonus:0,total:13});
  Object.assign(old,{hand:2,rolls:0,boxes:{chance:13}});
  old.dice.fill(null);
  const run=waveRestore(old);
  assert(waveValid(run));assert.equal(run.last.sections,0);
  for(let i=0;i<3;i++){
    assert(waveRoll(run));assert.equal(run.posts[0].hp,31);
    assert.deepEqual(waveRestore(JSON.parse(JSON.stringify(run))),run);
  }
  assert.equal(waveFile(run,'upper2').sections,3);assert(waveValid(run));
});

test('a run already won by a v1 throw stays won without scoring or deploying again',()=>{
  const old=legacyThirdThrow();
  old.posts.forEach(p=>p.hp=0);old.phase='won';old.depot=0;
  Object.assign(old.last,{beforeDepot:1,afterDepot:0,depotDamage:1,
    events:[{type:'depot',id:'depot',before:1,after:0,damage:1,loss:0,remaining:6}]});
  const run=waveRestore(old);
  assert(waveValid(run));assert.equal(run.phase,'won');assert.equal(run.depot,0);
  assert.equal(waveFile(run,'chance'),false);assert.equal(waveRoll(run),false);assert.equal(waveFinal(run),false);
  old.last.depotDamage=2;assert.equal(waveRestore(old),null);
});
