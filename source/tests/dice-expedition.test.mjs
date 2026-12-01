import test from 'node:test';
import assert from 'node:assert/strict';
import {newExpedition,pickSite,pack,deploy,duel,attack,endRoll,nextRollCost,gear,gearReason,completeJob,withdraw,buy,nextDay} from '../dist/js/dicegame.mjs';
import {backup,restore,readRun,saveRun,runIds} from '../dist/js/dicesave.mjs';
import {SITES} from '../dist/js/dicecontent.mjs';
const copy=structuredClone;
function live(seed=7){const s=newExpedition(seed);pickSite(s,'hill');deploy(s);return s;}
function memory(){const m=new Map();return {get length(){return m.size;},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v))};}
test('a bigger squad makes room for fewer cards; the optional mission fee is charged once on deployment',()=>{
 const s=newExpedition(7);pickSite(s,'hill');s.supplies=3;const wallet=s.supplies;
 pack(s,'job');pack(s,'troops',4);assert.equal(s.plan.kit.length,1);assert.throws(()=>pack(s,'kit','jeep'));assert.equal(s.supplies,wallet);
 pack(s,'troops',2);pack(s,'kit','jeep');deploy(s);assert.equal(s.battle.mine.length,2);assert.equal(s.supplies,wallet-1);assert.throws(()=>deploy(s));
 assert.deepEqual(restore(backup(s)),s);
});
test('two weak dice can win together; defenders win ties; only deployed troops can be lost',()=>{
 const s=live();s.battle.mine=[2,3,1];s.battle.enemy=[4,3];const before=copy(s);
 assert.equal(duel(s,[1],1).win,false);assert.equal(duel(s,[0,1],0).win,true);assert.deepEqual(s,before);
 attack(s,[0,1],0);assert.equal(s.battle.left,2);assert.equal(s.battle.mine[0],0);assert.throws(()=>attack(s,[0],1));
 attack(s,[2],1);assert.equal(s.battle.live,2);assert.equal(s.troops,9);withdraw(s);assert.equal(s.report.loss,1);assert.equal(s.troops,9);
});
test('earned pair training returns a die on subsequent rolls and can combine with a veteran rifle',()=>{
 const s=live();s.wins.pair=2;s.battle.mine=[3,2,2];s.battle.enemy=[4,4];attack(s,[0,1],0);assert.ok(s.perks.includes('team'));assert.equal(s.battle.mine[1],0);
 s.battle.mine=[2,3,6];s.battle.enemy=[4,6];s.perks.push('heavy','bell');attack(s,[0,1],0);assert.equal(s.battle.mine[0],2);assert.ok(duel(s,[2],1).win);attack(s,[2],1);assert.equal(s.phase,'camp');assert.equal(s.battle.mine[2],6);assert.deepEqual(restore(backup(s)),JSON.parse(JSON.stringify(s)));
});
test('equipment, a hero, improved rolls, and undo-free saves all use the same results',()=>{
 const a=newExpedition(88);pickSite(a,'hill');pack(a,'squad','scout');deploy(a);
 const b=restore(backup(a));a.perks.push('vale');gear(a,'scout',[0]);gear(b,'scout',[0]);
 assert.equal(a.battle.mine[0],Math.min(6,b.battle.mine[0]+1));assert.throws(()=>gear(a,'scout',[0]));
 const mid=restore(backup(a));endRoll(mid);endRoll(a);assert.deepEqual(mid,a);
});
test('unanswered dice, timed retreat, reserve safety and a day five defeat are explicit',()=>{
 const s=live();s.battle.shield=1;s.battle.enemy=[2,4];assert.equal(nextRollCost(s).loss,1);endRoll(s);assert.equal(s.battle.live,2);
 s.battle.enemy=[4,4];s.battle.round=3;endRoll(s);assert.equal(s.phase,'camp');assert.equal(s.troops,7);
 for(let d=2;d<=5;d++){nextDay(s);pickSite(s,s.sites[0]);deploy(s);withdraw(s);}
 assert.equal(s.ending,'time');assert.equal(s.history.length,5);
});
test('side mission consumes its die and pays only on capture; a purchased card is drawn the next day',()=>{
 const s=newExpedition(39);pickSite(s,'depot');pack(s,'job');deploy(s);s.battle.mine=[5,6,6];s.battle.enemy=[4,1];s.battle.left=1;
 completeJob(s,[0]);assert.throws(()=>completeJob(s,[1]));assert.equal(s.supplies,1);
 const w=copy(s);withdraw(w);assert.equal(w.supplies,1);assert.equal(w.report.job,'failed');
 attack(s,[1],0);assert.equal(s.report.paid,7);assert.ok(s.perks.includes('truck'));const card=s.shop.pool;buy(s,'pool');assert.throws(()=>buy(s,'troops'));nextDay(s);assert.ok([...s.hand.squads,...s.hand.kit].includes(card));assert.equal(s.hand.kit.length,4);assert.deepEqual(restore(backup(s)),s);
});
test('invalid orders and stale writes preserve saves, and an older good journal slot survives a damaged latest one',()=>{
 const store=memory(),s=live();saveRun(store,1,s,0);const t=restore(backup(s));endRoll(t);saveRun(store,1,t,1);
 assert.deepEqual(runIds(store),[1]);assert.throws(()=>saveRun(store,1,s,1));assert.equal(readRun(store,1).rev,2);
 store.setItem(store.key(1),'broken');assert.equal(readRun(store,1).rev,1);assert.throws(()=>restore('corrupt'));
 assert.throws(()=>attack(s,[0,0],0));assert.ok(gearReason(s,'jeep'));
});

test('returning companies draw different fair opening positions and packs; first-time companies keep the teaching hand',()=>{
 const maps=new Set(),hands=new Set();
 for(let i=0;i<120;i++){
  const s=newExpedition(3+7919*i,true);maps.add(s.sites.join('/'));hands.add([...s.hand.kit].sort().join('/'));
  assert.equal(SITES[s.sites[0]].enemies,3);assert.equal(SITES[s.sites[1]].enemies,4);assert.deepEqual(restore(backup(s)),s);
 }
 assert.ok(maps.size>=10);assert.equal(hands.size,10);assert.deepEqual(newExpedition(97).sites,['hill','depot']);
});
test('a cleared wave rolls forward, but keeps a paid side mission or a bankable medical bag available',()=>{
 const a=live(),b=live(),c=live();
 for(const s of [a,b,c]){s.battle.mine=[5,5,6];s.battle.enemy=[3,0];}
 b.plan.job=true;c.plan.kit=['splint'];attack(a,[0],0);attack(b,[0],0);attack(c,[0],0);
 assert.equal(a.battle.round,2);assert.equal(a.troops,10);assert.equal(b.battle.round,1);assert.equal(c.battle.round,1);
 completeJob(b,[1]);assert.equal(b.battle.round,2);assert.ok(b.battle.jobDone);
});
test('a legendary detour takes a supply, a matching opening pair, and a capture; reload preserves the deal',()=>{
 const s=newExpedition(17);s.day=3;s.taken=['hill','depot'];s.sites=['ridge','station'];s.find='colors';pickSite(s,'station');pack(s,'job');deploy(s);
 s.battle.mine=[3,3,6];s.battle.enemy=[3];s.battle.left=1;
 assert.throws(()=>completeJob(s,[0,2]));assert.throws(()=>completeJob(s,[0,0]));
 const late=restore(backup(s));endRoll(late);assert.throws(()=>completeJob(late,[0,1]));
 completeJob(s,[0,1]);assert.deepEqual(s.battle.mine,[0,0,6]);assert.equal(s.supplies,1);assert.ok(!s.perks.includes('stars'));
 const leave=restore(backup(s));withdraw(leave);assert.ok(!leave.perks.includes('stars'));
 attack(s,[2],0);assert.ok(s.perks.includes('stars'));assert.ok(s.report.earn.includes('Twin stars'));
 const next=restore(backup(s));nextDay(next);pickSite(next,'ridge');deploy(next);
 assert.equal(next.battle.left,7);assert.deepEqual(restore(backup(next)),next);
 next.battle.mine=[3,3,1];next.battle.enemy=[5,2];attack(next,[0,1],0);
 assert.deepEqual(next.battle.mine,[3,3,1]);assert.ok(next.battle.roundUses.stars);
});
test('a winning reroll can recover a spent die once with Lucky compass and stack with Vale',()=>{
 const s=newExpedition(9);s.day=4;s.taken=['hill','depot'];s.sites=['ridge','post'];s.find='case';pickSite(s,'post');pack(s,'job');deploy(s);
 s.battle.mine=[1,6,4];s.battle.enemy=[1];s.battle.left=1;
 assert.throws(()=>completeJob(s,[1,2]));completeJob(s,[0,1]);attack(s,[2],0);assert.ok(s.perks.includes('compass'));
 nextDay(s);pickSite(s,'ridge');s.plan.squad='scout';s.plan.kit=['glass'];deploy(s);
 assert.equal(s.battle.left,8);
 s.perks.push('vale');s.battle.mine=[1,0,0];s.battle.used=[0,3,5];s.rng=1234;
 // This seed produces a natural 5. Vale turns it into a 6.
 gear(s,'scout',[0]);assert.deepEqual(s.battle.mine,[6,0,5]);assert.ok(s.battle.roundUses.compass);
 s.rng=1234;gear(s,'glass',[0]);assert.deepEqual(s.battle.mine,[6,0,5]);
});
test('a two-troop patrol meets two defenders at a time and can save and finish its fourth roll',()=>{
 const s=newExpedition(71);pickSite(s,'depot');pack(s,'troops',2);deploy(s);
 assert.equal(s.battle.enemy.length,2);s.battle.round=3;s.battle.enemy=[1];s.battle.mine=[2,2];s.battle.left=2;
 attack(s,[0],0);assert.equal(s.phase,'battle');assert.equal(s.battle.round,4);assert.equal(nextRollCost(s).last,true);
 const restored=restore(backup(s));restored.battle.enemy=[2];restored.battle.mine=[4,1];attack(restored,[0],0);assert.ok(restored.report.captured);
 const large=newExpedition(71);pickSite(large,'depot');deploy(large);large.battle.live=2;large.battle.round=3;
 assert.equal(large.battle.enemy.length,3);assert.equal(nextRollCost(large).last,true);
});
