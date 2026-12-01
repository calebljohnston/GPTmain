import test from 'node:test';
import assert from 'node:assert/strict';
import {newExpedition,pickSite,pack,deploy,defenders} from '../dist/js/dicegame.mjs';
import {commandOptions,issueOrder,settleOrders} from '../dist/js/diceorders.mjs';
import {backup,restore} from '../dist/js/dicesave.mjs';

function setup(mine,enemy,left,job=false){
 const s=newExpedition(11);pickSite(s,'hill');if(job)pack(s,'job');s.plan.squad='scout';s.plan.kit=[];deploy(s);
 Object.assign(s.battle,{mine,enemy,left,roundUses:{scout:true}});return s;
}
test('automatic dice allocation beats two defenders when wasting the highest die would beat just one',()=>{
 const s=setup([2,3,6],[5,4],2);settleOrders(s);
 assert.ok(s.report.captured);assert.equal(s.wins.single,1);assert.equal(s.wins.pair,1);assert.equal(s.report.loss,0);
});
test('spare dice secure a paid objective for free; competing uses produce mutually exclusive orders',()=>{
 const free=setup([5,6],[2],1,true);settleOrders(free);assert.equal(free.report.job,'paid');
 const contested=setup([5],[3],1,true);settleOrders(contested);assert.deepEqual(commandOptions(contested).map(x=>x.key),['fight','mission']);
 const combat=restore(backup(contested));issueOrder(combat,'fight');assert.equal(combat.report.job,'failed');assert.ok(combat.report.captured);
 issueOrder(contested,'mission');assert.ok(contested.battle.jobDone);assert.equal(contested.battle.left,1);
});
test('an escort pays instantly, preserves the returning troop, and makes subsequent fights smaller',()=>{
 const s=setup([5,6],[1,2],3);settleOrders(s);assert.deepEqual(commandOptions(s).map(x=>x.key),['escort','stay']);
 const together=restore(backup(s)),cash=s.supplies,men=s.troops;
 issueOrder(s,'escort');issueOrder(together,'stay');assert.equal(s.battle.cacheOrder,'escort');
 assert.ok(s.supplies>=cash+2);assert.equal(s.troops,men);assert.equal(s.battle.live,2);assert.equal(together.battle.live,3);
 if(s.report)assert.equal(s.report.loss,0);
 assert.deepEqual(restore(backup(s)),JSON.parse(JSON.stringify(s)));
});
test('support previews leave the seed intact, spend once, and survive reload',()=>{
 const s=setup([1],[5],1);const seed=s.rng;settleOrders(s);const opts=commandOptions(s);
 assert.ok(opts.some(o=>o.key==='supply'));assert.equal(s.rng,seed);
 const restored=restore(backup(s));issueOrder(s,'reserve');issueOrder(restored,'reserve');assert.deepEqual(restored,s);
 assert.equal(s.battle.supportUsed,true);
 const paid=setup([1],[5],1);issueOrder(paid,'supply');assert.ok(paid.report.captured);assert.equal(paid.supplies,2);
});
test('pair training favors a practice win only when as many visible defenders can be beaten',()=>{
 const normal=setup([6,1],[4],1),training=restore(backup(normal));training.plan.trainPairs=true;
 settleOrders(normal);settleOrders(training);assert.equal(normal.wins.single,1);assert.equal(training.wins.pair,1);
 const two=setup([6,5],[3,4],2);two.plan.trainPairs=true;settleOrders(two);
 assert.equal(two.wins.single,2);assert.ok(two.report.captured);
});
test('renewable boosts combine before the commander is asked for help',()=>{
 const s=setup([1],[3],1);s.plan.squad='rifle';s.plan.kit=['riflekit'];
 settleOrders(s);assert.ok(s.report.captured);assert.equal(s.battle.supportUsed,undefined);
});
test('a guaranteed final win uses expiring equipment without a confirmation',()=>{
 const s=setup([1],[4],1);s.hand.kit=['signal'];s.plan.kit=['signal'];
 settleOrders(s);assert.ok(s.report.captured);assert.ok(s.battle.usedKit.includes('signal'));
});
test('the ridge rules of a saved older run survive an upgrade',()=>{
 const fresh=newExpedition(3);delete fresh.ridgeGuard;fresh.day=3;fresh.taken=['hill','depot'];fresh.sites=['ridge','ford'];
 const old=restore(backup(fresh));pickSite(old,'ridge');deploy(old);
 const modern={...restore(backup(fresh)),ridgeGuard:true};pickSite(modern,'ridge');deploy(modern);
 assert.equal(modern.battle.enemy[0],6);assert.equal(old.ridgeGuard,undefined);
});
test('the final day opens the only winnable objective directly and has no new side contract',()=>{
 const s=newExpedition(3);s.day=5;s.taken=['hill','depot'];s.sites=['ridge','ford'];settleOrders(s);
 assert.equal(s.phase,'pack');assert.equal(s.plan.site,'ridge');assert.throws(()=>pack(s,'job'),/final objective/);
});
test('legendary detours advertise one additional defender and reveal the guaranteed six on deployment',()=>{
 const s=newExpedition(3);s.day=3;s.taken=['hill','depot'];s.sites=['ridge','station'];s.find='case';
 assert.equal(defenders(s,'station'),5);assert.equal(defenders(s,'ridge'),6);pickSite(s,'station');deploy(s);
 assert.equal(s.battle.left,5);assert.equal(s.battle.enemy[0],6);
});
