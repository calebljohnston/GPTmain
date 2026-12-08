const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../field-objectives.js');
const route = terrain => rules.forRoute({lane:0,terrain},1,1);
const dice = (values,types=[],levels=[]) => values.map((value,i)=>({value,type:types[i] || 'weapon',level:levels[i] || 0}));
const turn = (patch={}) => ({guard:0,orders:0,rolls:[],...patch});

test('bridges carry completed trucks and never overcount the goal',()=>{
  const obj=route('bridge');
  const first=rules.advance(obj,turn({guard:5}));
  assert.equal(first.progress,1);
  const next=rules.advance({...obj,progress:first.progress},turn({guard:8}));
  assert.equal(next.progress,3);
  assert.equal(next.complete,true);
  assert.equal(obj.progress,0);
});
test('relay rewards distinct powered numbers, including low faces',()=>{
  const obj=route('ridge');
  const one=rules.advance(obj,turn({rolls:dice([1,1,6,4],[],[1,2,1,0])}));
  assert.equal(one.progress,2);
});
test('village requires multiple ordinary turns or a build with extra orders',()=>{
  assert.equal(rules.advance(route('village'),turn({orders:2})).complete,false);
  assert.equal(rules.advance(route('village'),turn({orders:3})).complete,true);
});
test('marsh values every low die and depot recognizes distinct types on the same pip',()=>{
  assert.equal(rules.advance(route('marsh'),turn({rolls:dice([1,1,3,3,5])})).complete,true);
  assert.equal(rules.advance(route('depot'),turn({rolls:dice([1,1,1,4,4],['weapon','weapon','gear','tactic','tactic'])})).progress,1);
});
test('every quiet destination has a free choice and each fork keeps a fighting route',()=>{
  const unique=new Set();
  for(let seed=0;seed<100;seed++) for(let rank=1;rank<=24;rank++){
    const choices=[0,1,2].map(lane=>rules.forRoute({lane,terrain:'road'},rank,seed));
    const stops=choices.filter(c=>c?.kind==='event');
    assert.ok(stops.length<=1);
    for(const stop of stops){
      unique.add(stop.id);
      assert.ok(stop.choices.some(c=>!c.cost));
      assert.equal(stop.choices.length,2);
      assert.deepEqual(stop,rules.forRoute({lane:choices.indexOf(stop),terrain:'road'},rank,seed));
    }
    if(rank%6===0)assert.equal(stops.length,0);
  }
  assert.equal(unique.size,4);
  assert.equal(rules.forRoute({lane:2,terrain:'village',boss:true},2,1),null);
});
test('fort rules expose their targets, recognize distinct dice and resolve deterministically',()=>{
  const at=sector=>rules.fortRule(sector);
  const testFort=(n,hand,enemy,t=1)=>rules.fortReply(at(n),dice(hand),enemy,t);
  assert.equal(testFort(1,[1,2,6],[3,6]).guard,3);
  assert.equal(testFort(1,[1,2,5],[3,6]).incoming,2);
  assert.equal(testFort(2,[1,3,5],[4,5],2).incoming,2);
  assert.equal(testFort(2,[1,3,5],[4,5],1).attack,5);
  assert.equal(testFort(3,[1,2,3],[3,3,3]).attack,0);
  assert.equal(testFort(3,[3,2,3],[3,3,3]).attack,7);
  assert.equal(testFort(4,[1,4,6],[3,4,1]).guard,4);
  assert.equal(testFort(4,[2,4,6],[3,4,1]).incoming,2);
  assert.equal(rules.fortReply(at(5),[{value:6,kept:true}], [3,4,1],1).guard,6);
  assert.equal(at(6).id,at(1).id);
});

test('the first guided fort names the die that silences its bell and preserves older battles',()=>{
  const E=require('../field-engine.js');
  const prior={seed:9,depth:5},current={...prior,landingRouteVersion:1};
  const original=E.routesAt(prior,1,6)[0],fort=E.routesAt(current,1,6)[0];
  assert.equal(original.rival.id,'bells');
  assert.equal(fort.rival.id,'landing-bell');
  assert.equal(E.defenderHealth(prior,original),37);
  assert.equal(E.defenderHealth(current,fort),45);
  const enemy=[2,5,1];
  const silent=rules.fortReply(fort.rival,dice([5,1,2,4,1]),enemy,1);
  const sounding=rules.fortReply(fort.rival,dice([1,1,2,4,1]),enemy,1);
  assert.match(silent.detail,/Matched 5/);
  assert.match(sounding.detail,/Match 5/);
  assert.equal(silent.guard,6);
  assert.equal(silent.incoming,0);
  assert.equal(sounding.guard,0);
  assert.equal(sounding.incoming,10);
  for(let region=2;region<=7;region++){
    assert.deepEqual(rules.fortRule(region,true),rules.fortRule(region));
  }
});

test('patrols show the dice behind the counter and leave event, landing and fort rules intact',()=>{
  const reply=(terrain,values,enemy=[3,5])=>rules.patrolReply(
    rules.patrolRule({terrain,sector:1,step:2}),values.map((value,id)=>({value,id})),enemy);
  const armor=reply('road',[5,1,4,1,3]);
  assert.deepEqual(armor.dice,[0,2]);assert.equal(armor.attack,0);
  assert.equal(reply('road',[5,5,2,2,6]).attack,-6);
  const watched=reply('woods',[5,4,5,1,5]);
  assert.deepEqual(watched.dice,[0,2]);assert.equal(watched.incoming,6);
  assert.equal(reply('woods',[5,4,5,1,5],[2,6]).incoming,0);
  assert.equal(reply('depot',[6,4,3,1,5]).incoming,5);
  assert.deepEqual(reply('depot',[6,1,2,3,5]).dice,[1,2]);
  assert.equal(reply('depot',[6,1,2,3,5]).met,true);
  for(const special of [{fort:true},{objective:{kind:'event'}},{sector:1,step:1}]){
    assert.equal(rules.patrolRule({terrain:'road',...special}),null);
  }
  assert.equal(rules.patrolReply(null,[],[]),null);
});
