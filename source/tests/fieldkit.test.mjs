import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,dispatch,loadout,catchUpFinds,chooseFind,satchel,conditions,enemies,friends,preview,order,forecast,endTurn,resolveGround,retreat,reachable} from '../dist/js/engine.mjs';
import {clone,KITS,STARTERS,distance} from '../dist/js/content.mjs';
import {battleView} from '../dist/js/views.mjs';
import {pack,unpack,loadGame,saveGame} from '../dist/js/storage.mjs';

function start(kit='shove', seed=1944) {
  const s=newCampaign(seed); loadout(s,kit); dispatch(s,'road'); return s;
}
function clear(s) {
  for(const e of enemies(s.battle))e.hp=0;
  resolveGround(s);
}
test('the opening kits change three distinct legal first-turn orders',()=>{
  const boots=start('boots'),fast=start('snap'),sling=start();
  const u=friends(boots.battle)[0];
  assert([...reachable(boots,u).keys()].some(t=>distance(t,u.p)===4));
  const proposed=preview(boots,u.id,'move',44);
  assert(proposed.ok);
  const view=battleView(boots,{unit:u.id,mode:'move',quick:false,guide:false,plan:proposed});
  assert(view.includes('Mercer −2'));assert(!view.includes('undefined'));
  order(fast,'mercer','move',42);order(fast,'mercer','shoot',36);
  assert.equal(fast.battle.snapUsed,true);
  const untouched=start('snap');
  const patrol=enemies(untouched.battle)[1];patrol.p=50;
  order(untouched,'mercer','shoot',50);
  assert.equal(friends(untouched.battle)[0].ap,1);
  assert.equal(preview(untouched,'mercer','shoot',50).ends,true);
  order(sling,'mercer','move',42);
  assert.equal(preview(sling,'mercer','pin',36).push,37);
  order(sling,'mercer','pin',36);
  assert.equal(enemies(sling.battle)[1].p,37);
  assert.equal(forecast(sling)[1].type,'wait');
});
test('satchel, rare offers and picks survive restore and cannot be claimed twice',()=>{
  const s=start('boots'),tile=satchel(s);
  const u=friends(s.battle)[0];u.p=tile+8;
  order(s,u.id,'move',tile);
  assert(s.battle.recovered);assert.equal(satchel(s),null);
  assert.deepEqual(unpack(pack(s)).state,s);
  clear(s);
  const options=s.sites.road.award.choices,rare=options.find(k=>KITS[k].rare);
  assert.equal(options.length,3);assert(rare);assert(!options.includes('boots'));
  const restored=unpack(pack(s)).state;
  chooseFind(restored,'road',rare);assert.deepEqual(restored.gear,['boots',rare]);
  assert.throws(()=>chooseFind(restored,'road',rare));
  assert.deepEqual(unpack(pack(restored)).state,restored);
  restored.sites.road.held=false;dispatch(restored,'road');
  assert.equal(restored.battle,null);assert.equal(restored.sites.road.award.chosen,rare);
});
test('missing the window or retreating does not grant loot',()=>{
  const exhausted=start();exhausted.gear.push('veil','rally');assert.equal(satchel(exhausted),null);
  const s=start();s.battle.turn=4;assert.equal(satchel(s),null);
  clear(s);assert.equal(s.sites.road.award.choices.length,2);
  const t=start();t.battle.recovered=true;retreat(t);
  assert.equal(t.sites.road.award,undefined);assert.deepEqual(t.gear,['shove']);
});
test('stacked upgrades share per-turn or per-battle limits across the squad',()=>{
  const s=start('shove');s.gear.push('tag','rally','cover','relay','guard','veil');
  order(s,'mercer','move',42);assert.equal(friends(s.battle)[0].ap,2);
  order(s,'mercer','pin',36);assert.equal(enemies(s.battle)[1].markedBy,'mercer');
  endTurn(s);assert(!s.battle.coverUsed);
  const b=s.battle, bell=friends(b).find(u=>u.id==='bell'),patrol=enemies(b)[1];
  bell.p=patrol.p+8;patrol.hp=1;
  assert.equal(preview(s,bell.id,'mark',patrol.p).cost,0);
  order(s,bell.id,'mark',patrol.p);assert.equal(bell.ap,2);
  order(s,bell.id,'shoot',patrol.p);assert.equal(bell.ap,1);
  bell.smoke=1;assert.equal(preview(s,bell.id,'smoke',bell.p).cost,0);
  order(s,bell.id,'smoke',bell.p);assert.equal(bell.ap,1);
  b.smoke=[];const m=friends(b)[0];m.p=18;m.hp=5;
  const a=forecast(s).find(x=>x.type==='shoot');assert(a.guarded);
  endTurn(s);assert(b.guardUsed);assert(!b.veilUsed && !b.rallyUsed && !b.relayUsed);
  assert(remainingAP(b));
});
function remainingAP(b){return friends(b).every(u=>u.ap===2);}
test('64 seeds produce persistent site conditions, loot positions and varied offers',()=>{
  const offers=new Set(),conditionsSeen=new Set();
  for(let i=0;i<64;i++) {
    const s=start(STARTERS[i%3],i*7919);
    const tile=satchel(s);assert(Number.isInteger(tile));assert(!['T','~'].includes(s.sites.road.terrain[tile]));
    assert.deepEqual(satchel(unpack(pack(s)).state),tile);
    clear(s);offers.add(s.sites.road.award.choices.join());const weather=conditions(s,'depot');conditionsSeen.add(weather);
    dispatch(s,'depot');assert.equal(s.battle.weather,weather);assert.equal(s.battle.smoke.length,weather==='mist'?1:0);
  }
  assert.equal(conditionsSeen.size,3);assert(offers.size>10);
});
test('old patrol saves preserve campaign identity and prior gains on upgrade',()=>{
 const s=newCampaign(81);delete s.gear;s.sites.road.held=true;s.sites.depot.held=true;s.sites.depot.cache=0;s.supply=1;
 const old=pack(s,12),kv=new Map([['foothold.patrol.0',old]]),db={getItem:k=>kv.get(k)??null,setItem:(k,v)=>kv.set(k,v)};
 const t=loadGame(db).state;assert.deepEqual(t,s);loadout(t,'boots');catchUpFinds(t);
 assert.equal(t.seed,81);assert(t.sites.depot.held);assert.equal(t.supply,1);
 const first=t.sites.road.award.choices[0];chooseFind(t,'road',first);
 assert(!t.sites.depot.award.choices.includes(first));
 saveGame(db,t,0);assert.deepEqual(loadGame(db).state,t);assert.equal(kv.get('foothold.patrol.0'),old);
});
test('a Smoke pouch and paid support stack, and an expended pouch stays empty after retreat',()=>{
  const s=newCampaign();loadout(s,'boots');s.gear.push('veil');dispatch(s,'road',true);
  const u=friends(s.battle)[0];assert.equal(u.smoke,2);
  order(s,u.id,'smoke',u.p);assert.equal(u.ap,2);order(s,u.id,'smoke',u.p);assert.equal(u.smoke,0);
  retreat(s);dispatch(s,'road');assert.equal(friends(s.battle)[0].smoke,0);
});
