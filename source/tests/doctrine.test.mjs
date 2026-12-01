import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from './deck-policy.mjs';
import { fightHand } from './hand-policy.mjs';
import { dispatchCards, withdrawRun } from '../dist/js/cards.mjs';
import { startFront, frontCard, playFront, endFront, enemyReply, gunSignal } from '../dist/js/front.mjs';
import { chooseFind, friends, enemies } from '../dist/js/engine.mjs';
import { KITS, KIT_CARDS } from '../dist/js/content.mjs';
import { pack, unpack } from '../dist/js/storage.mjs';
function road(){
 const s=fresh(1944,'boots');dispatchCards(s,'road');startFront(s);return s;
}
function recruit(s){playFront(s,'person-bell');}
function battery(){
 const s=fresh(1944,'boots');s.sites.road.held=true;
 dispatchCards(s,'battery');startFront(s);return s;
}
test('first command draft takes one choice, packs its real card and never repeats a doctrine on this run',()=>{
 const s=road();recruit(s);playFront(s,'smoke','bell');playFront(s,'rush','bell');fightHand(s);
 const a=s.sites.road.award;assert.equal(a.choices.length,3);assert.ok(a.choices.every(k=>KITS[k].doctrine));
 chooseFind(s,'road','flyingcolumn');assert.throws(()=>chooseFind(s,'road','signalchain'));
 dispatchCards(s,'depot');startFront(s);assert.ok(s.battle.cards.hand.includes(KIT_CARDS.flyingcolumn));assert.ok(s.battle.cards.hand.includes('smoke'));fightHand(s);
 assert.ok(s.sites.depot.award.choices.every(k=>!KITS[k].doctrine));
 dispatchCards(s,'road');startFront(s);withdrawRun(s);assert.equal(s.gear.length,0);assert.ok(s.career.flags.includes('depot'));
});
test('counterpunch banks actual blocked damage across deals and spends the bank once',()=>{
 const s=road();s.gear.push('counterpunch');recruit(s);s.battle.cards.hand=['brace','brace'];
 playFront(s,'brace');playFront(s,'brace');const predicted=enemyReply(s);endFront(s);
 const bank=s.battle.front.counter;assert.equal(bank,Math.min(3,predicted.reduce((n,e)=>n+e.blocked,0)));
 const loaded=unpack(pack(s)).state;
 loaded.battle.cards.hand=['volley','snapfire'];
 const t=enemies(loaded.battle).find(e=>!e.markedBy);assert.equal(frontCard(loaded,'volley','mercer',t.id).counter,bank);
 playFront(loaded,'volley','mercer',t.id);assert.equal(loaded.battle.front.counter,undefined);
 assert.equal(frontCard(loaded,'snapfire').counter,undefined);
});
test('signal chain transfers one mark and draws once without minting cards',()=>{
 const s=road();s.gear.push('signalchain');recruit(s);
 const b=s.battle,t=enemies(b).find(e=>e.markedBy),other=enemies(b).find(e=>e.id!==t.id);
 const drawn=[...b.cards.hand,...b.cards.draw,...b.cards.discard].sort();
 const offer=frontCard(s,'volley','bell',t.id);assert.equal(offer.jump,other.id);
 playFront(s,'volley','bell',t.id);assert.equal(other.markedBy,'bell');assert.equal(b.front.linked,true);
 assert.deepEqual([...b.cards.hand,...b.cards.draw,...b.cards.discard].sort(),drawn);
});
test('flying column refunds and draws once per hand; smoke alone cannot trigger a refund',()=>{
 const s=road();s.gear.push('flyingcolumn');recruit(s);playFront(s,'smoke','bell');
 const b=s.battle,orders=b.front.orders;assert.equal(frontCard(s,'rush','bell').refund,1);
 playFront(s,'rush','bell');assert.equal(b.front.orders,orders);assert.ok(b.front.refunded);assert.equal(b.front.screen,false);
 b.front.screen=true;b.cards.hand=['rush'];assert.equal(frontCard(s,'rush','bell').refund,undefined);
});
test('salvo forecast conserves shared guard and chooses the same soldiers as resolution',()=>{
 const s=battery(),b=s.battle;assert.equal(gunSignal(s).status,'armed');
 const scout=b.cards.hand.find(k=>k.startsWith('person-'));if(scout)playFront(s,scout);
 b.front.guard=8;
 const before=friends(b).map(u=>({...u})),forecast=enemyReply(s),same=pack(s);
 assert.deepEqual(enemyReply(s),forecast);assert.equal(pack(s),same);
 const ev=endFront(s);assert.deepEqual(ev,forecast);
 for(const u of before)assert.equal(b.units.find(v=>v.id===u.id).hp,Math.max(0,u.hp-forecast.filter(e=>e.target===u.id).reduce((n,e)=>n+e.value,0)));
 assert.equal(forecast.filter(a=>a.salvo).length,Math.min(before.length,2));
 if(s.battle)assert.equal(gunSignal(s).status,'reloading');
});
test('Greywatch armor, previewed Pin interruption and smoke route survive save and reload',()=>{
 const s=battery(),b=s.battle,caller=gunSignal(s).caller;
 b.cards.hand=['volley','pin','smoke'];assert.equal(frontCard(s,'volley','mercer',caller.id).abrade,3);
 const pin=frontCard(s,'pin','mercer',caller.id);assert.ok(pin.jams);playFront(s,'pin','mercer',caller.id);
 assert.equal(gunSignal(s).status,'disrupted');assert.ok(!enemyReply(s).some(e=>e.salvo));assert.equal(s.sites.battery.radioArmor,8);assert.equal(frontCard(s,'volley','mercer',caller.id).abrade,5);
 assert.equal(gunSignal(unpack(pack(s)).state).status,'disrupted');
 const t=battery();t.battle.cards.hand=['smoke','rush'];playFront(t,'smoke');assert.equal(gunSignal(t).status,'armed');
 assert.ok(frontCard(t,'rush').jams);playFront(t,'rush');assert.equal(gunSignal(t).status,'disrupted');
});
test('an earlier saved battle and pending equipment choice keep their original rules and offer',()=>{
 const s=battery();delete s.battle.front.caller;
 const old=unpack(pack(s)).state;assert.equal(gunSignal(old),null);assert.ok(!enemyReply(old).some(e=>e.salvo));
 const t=road();fightHand(t);t.sites.road.award={choices:['shove','snap'],chosen:null};
 const save=unpack(pack(t)).state;chooseFind(save,'road','shove');assert.ok(save.gear.includes('shove'));
});

test('a prepaid screened standing order keeps a full hand and promises no phantom draw or order',()=>{
 const s=road();s.gear.push('flyingcolumn','cover');
 s.battle.cards.hand=['brace','pin','rush'];s.battle.front.screen=true;
 const p=frontCard(s,'field');assert.equal(p.draw,0);assert.equal(p.refund,0);
 assert.match(p.effect,/Hand full/);assert.doesNotMatch(p.effect,/Draw 1|\+1 order/);
 const orders=s.battle.front.orders;playFront(s,'field');
 assert.deepEqual(s.battle.cards.hand,['brace','pin','rush']);assert.equal(s.battle.front.orders,orders);
});
test('signal chain spreads to an unmarked enemy before refreshing an existing mark',()=>{
 const s=battery(),b=s.battle;s.gear.push('signalchain');b.cards.hand=['volley'];
 const [first,second,third]=enemies(b);first.markedBy='mercer';first.hp=1;second.markedBy='mercer';
 for(const enemy of enemies(b).slice(3))enemy.markedBy='mercer';
 const p=frontCard(s,'volley','mercer',first.id);assert.equal(p.jump,third.id);
});
