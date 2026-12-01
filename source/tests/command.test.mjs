import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from './deck-policy.mjs';
import { handRun } from './hand-policy.mjs';
import { dispatchCards, withdrawRun } from '../dist/js/cards.mjs';
import { frontActors, startFront, playFront, frontCard, endFront } from '../dist/js/front.mjs';
import { friends, enemies } from '../dist/js/engine.mjs';
import { pack, unpack, notesBackup, readNotesBackup } from '../dist/js/storage.mjs';
const start=(seed=1944)=>{const s=fresh(seed,'boots');dispatchCards(s,'road');startFront(s);return s;};
test('Bell costs an order and draws a marked payoff; one card changes both board and hand',()=>{
 const s=start(),b=s.battle,{actor,target}=frontActors(s);
 playFront(s,'person-bell',actor.id,target.id);
 assert.equal(b.front.orders,2);assert.equal(b.front.ground,1);assert.equal(friends(b).length,2);
 assert.equal(target.markedBy,'bell');assert.ok(b.cards.hand.includes('volley'));
 const p=frontCard(s,'volley','bell',target.id);assert.equal(p.damage,5);
 playFront(s,'volley','bell',target.id);assert.equal(target.hp,0);assert.equal(b.front.orders,1);
});
test('screen and scout plus courier boots buy six ground; the screen is spent once',()=>{
 const s=start(),b=s.battle;
 playFront(s,'person-bell');playFront(s,'smoke','bell');
 assert.equal(frontCard(s,'rush','bell').ground,6);
 playFront(s,'rush','bell');
 assert.equal(b.front.ground,7);assert.equal(b.front.guard,2);assert.equal(b.front.screen,false);
 assert.equal(b.recovered,true);assert.equal(b.front.orders,0);
 assert.throws(()=>playFront(s,'field','bell'));
});
test('pin and mark stack on a chosen target and predict actual damage',()=>{
 const s=start(),b=s.battle,t=enemies(b)[0];b.cards.hand=['person-bell','pin','volley'];
 playFront(s,'person-bell','mercer',t.id);playFront(s,'pin','mercer',t.id);
 assert.equal(frontCard(s,'volley','bell',t.id).damage,7);
 const events=playFront(s,'volley','bell',t.id);
 assert.equal(events.find(e=>e.type==='shoot').value,7);assert.equal(t.hp,0);
});
test('Press on can draw an intact sentry; ground, guard and card order survive an interrupted session',()=>{
 const s=start(),b=s.battle;
 playFront(s,'field');
 assert.equal(b.front.checked,true);assert.equal(b.front.guard,1);
 assert.equal(frontCard(s,'rush').ground,3);
 const loaded=unpack(pack(s)).state;
 endFront(s);endFront(loaded);assert.deepEqual(s,loaded);
 assert.equal(s.battle.front.checked,undefined);assert.equal(s.battle.front.guard,0);
});
test('old battles preserve their deployed squad, hand, map, current turn, injuries, supply and the exact undo on migration',()=>{
 const s=fresh();dispatchCards(s,'road');s.battle.units[0].hp=3;s.battle.units[0].ap=1;s.battle.turn=2;
 const original=unpack(pack(s)).state;startFront(s,true);
 assert.deepEqual(s.battle.units,original.battle.units);assert.deepEqual(s.battle.cards,original.battle.cards);
 assert.deepEqual(s.sites,original.sites);assert.equal(s.supply,original.supply);assert.equal(s.battle.turn,2);assert.equal(s.battle.front.orders,1);
 assert.deepEqual(unpack(pack(s)).state,s);
});
test('Notes backup preserves unicode, run, cards and undo through wrapped lines and a note title',()=>{
 const s=start();s.log.unshift({day:s.day,text:'Mercer’s dispatch — Orné'});s.undo=unpack(pack(s)).state;
 playFront(s,'person-bell');const text=notesBackup(s,17);
 const wrapped='Saved campaign\r\n'+text.replaceAll('\n','\r\n')+'\nEvening run';
 assert.deepEqual(readNotesBackup(wrapped),s);assert.deepEqual(readNotesBackup(pack(s,17)),s);
 assert.throws(()=>readNotesBackup(text.replace('END FOOTHOLD SAVE','')));
 const cut=text.slice(0,60)+text.slice(68);assert.throws(()=>readNotesBackup(cut));
});
test('a zero-supply withdrawal ends the card run but keeps its earned geography and HQ',()=>{
 const {s}=handRun(1944,'boots','chain','depot');assert.ok(s.won);
 const a=start();a.supply=0;withdrawRun(a);assert.ok(a.run.ended);assert.equal(a.supply,0);assert.equal(a.battle,null);assert.ok(a.sites.hq.held);
});
