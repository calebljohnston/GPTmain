import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, fightCards, runCards } from './deck-policy.mjs';
import { RULES as R, clone } from '../dist/js/content.mjs';
import { friends, ready, dispatch, chooseFind } from '../dist/js/engine.mjs';
import { cardPreview, playCard, dispatchCards, endCardTurn, equipDeck, validateDeck, dispatchWave, redraw, withdrawRun, FIND_CARD } from '../dist/js/cards.mjs';
import { commission, nextRun, nextWave, draftWave } from '../dist/js/expedition.mjs';
import { pack, unpack, loadGame, PREFIX } from '../dist/js/storage.mjs';
const start=(seed=1944)=>{const s=fresh(seed);dispatchCards(s,'road');return s;};
const tile=(s,id,card)=>Array.from({length:64},(_,p)=>p).find(p=>cardPreview(s,id,card,p).ok);
test('first hand deploys one real reserve, illegal orders leave hand and AP intact',()=>{
 const s=start(),b=s.battle,id=friends(b)[0].id;
 assert.equal(friends(b).length,1);assert.ok(b.cards.hand.includes('person-bell'));
 const before=pack(s);assert.throws(()=>playCard(s,id,'person-bell',b.units[0].p));assert.equal(pack(s),before);
 playCard(s,id,'person-bell',tile(s,id,'person-bell'));assert.equal(friends(b).length,2);assert.equal(b.units.find(u=>u.id==='bell').ap,1);
 assert.equal(s.roster.filter(u=>u.id==='bell').length,1);assert.ok(validateDeck(s));assert.throws(()=>playCard(s,id,'person-bell',42));
});
test('personnel waits in hand, normal cards recycle without duplication, reshuffles resume exactly',()=>{
 const a=start(),b=unpack(pack(a)).state;
 const total=Object.values(a.battle.cards).filter(Array.isArray).slice(0,3).flat().length;
 for(let k=0;k<3;k++){endCardTurn(a);endCardTurn(b);if(!a.battle)break;
  assert.deepEqual(a,b);const d=a.battle.cards;assert.equal(d.hand.length+d.draw.length+d.discard.length,total);
  assert.ok(d.hand.includes('person-bell'));assert.equal(friends(a.battle).length,1);assert.ok(validateDeck(a));
 }
});
test('standing order is limited per soldier, refreshes, and the smoke–march combo has the quoted cost',()=>{
 const s=start(),u=friends(s.battle)[0];s.battle.cards.hand=['smoke','rush','person-bell'];
 const origin=u.p;playCard(s,u.id,'smoke',origin);assert.equal(u.ap,1);
 const p=[origin-8,origin-1,origin+1].find(p=>cardPreview(s,u.id,'rush',p).ok);
 assert.equal(cardPreview(s,u.id,'rush',p).cost,0);playCard(s,u.id,'rush',p);assert.equal(u.ap,1);
 playCard(s,u.id,'field',origin);assert.equal(u.ap,0);assert.equal(u.fieldUsed,true);
 assert.equal(cardPreview(s,u.id,'field',p).ok,false);endCardTurn(s);assert.equal(u.fieldUsed,undefined);
});
test('Pin, Mark and Aimed shot stack with a deterministic forecast',()=>{
 const s=start(),b=s.battle,u=friends(b)[0],e=b.units.find(x=>x.side==='enemy');u.p=57;e.p=58;e.pinned=true;e.markedBy='bell';b.cards.hand=['volley'];
 s.sites.road.terrain[58]='.';const p=cardPreview(s,u.id,'volley',58);assert.equal(p.damage,5);
});
test('capture draft changes a future deck; HQ redraw preserves personnel and is bounded',()=>{
 const s=fresh(1944,'boots');dispatchCards(s,'road');assert.equal(fightCards(s),'win');const a=s.sites.road.award;chooseFind(s,'road',a.choices[0]);
 assert.deepEqual(s.career.flags,['road']);dispatchCards(s,'depot');const d=s.battle.cards;
 assert.ok([...d.draw,...d.hand].includes(FIND_CARD[a.chosen]));const id=d.hand.find(k=>k.startsWith('person-'));
 redraw(s);assert.ok(d.hand.includes(id));assert.equal(d.redrawn,true);assert.throws(()=>redraw(s));
});
test('a loss wipes the run build, retains HQ, layout and territory, then fields a minimum-kit run',()=>{
 const s=fresh(1944,'boots');dispatchCards(s,'road');fightCards(s);chooseFind(s,'road',s.sites.road.award.choices[0]);
 const terrain=clone(s.sites.road.terrain),first=s.run.seed;
 dispatchCards(s,'depot');s.supply=0;while(s.battle)endCardTurn(s);
 assert.equal(s.run.ended,true);assert.equal(s.sites.road.held,true);assert.equal(s.gear.length,0);assert.equal(s.career.flags.length,1);
 const loaded=unpack(pack(s)).state;nextRun(loaded,'snap');assert.notEqual(loaded.run.seed,first);assert.equal(loaded.run.number,2);
 assert.deepEqual(loaded.gear,['snap']);assert.ok(ready(loaded).length);assert.deepEqual(loaded.sites.road.terrain,terrain);
 dispatchCards(loaded,loaded.sites.road.held?'depot':'road');assert.ok(friends(loaded.battle).length);assert.ok(validateDeck(loaded));
});
test('victorious push can continue into announced rotating columns; occupied sites stay stable until commitment',()=>{
 const {s}=runCards(1944,'boots','combined');assert.equal(s.won,true);
 const before=pack(s),wave=nextWave(s);assert.deepEqual(wave,nextWave(s));assert.equal(pack(s),before);
 dispatchWave(s);assert.deepEqual(s.battle.raid,wave);assert.deepEqual(unpack(pack(s)).state,s);
 assert.equal(fightCards(s),'win');assert.equal(s.run.wave,1);draftWave(s,s.run.offer[0]);assert.equal(s.run.cardFinds.length,1);
 const wave2=nextWave(s);assert.notEqual(wave2.name,wave.name);dispatchWave(s);withdrawRun(s);
 assert.equal(s.run.ended,true);assert.deepEqual(s.run.cardFinds,[]);assert.equal(s.sites[wave2.id].held,false);assert.ok(s.career.bestWave>=1);
 nextRun(s,'shove');assert.ok(ready(s).length);assert.equal(s.gear.length,1);
});
test('old saves preserve deployed figures and AP, HQ migration and hand remain deterministic',()=>{
 const old=fresh();delete old.run;delete old.career;dispatch(old,'road');old.battle.units[0].ap=1;
 const local={getItem:k=>k==='foothold.fieldkit.0'?pack(old,8):null};const a=loadGame(local),b=loadGame(local);
 for(const e of [a,b]){commission(e.state);equipDeck(e.state);}
 assert.deepEqual(a,b);assert.equal(a.state.battle.units[0].ap,1);assert.notEqual(PREFIX,'foothold.fieldkit.');
 assert.ok(validateDeck(a.state));assert.deepEqual(a.state.battle.units,old.battle.units);
});
