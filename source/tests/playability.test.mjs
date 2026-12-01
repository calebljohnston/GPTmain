import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, fightCards } from './deck-policy.mjs';
import { chooseFind, enemies, friends, satchel, radioWatchers } from '../dist/js/engine.mjs';
import { cardPreview, canRedraw, dispatchCards, endCardTurn, FIND_CARD, keepCard, playCard, redraw } from '../dist/js/cards.mjs';
import { pack, unpack } from '../dist/js/storage.mjs';

function road(seed=1946){
  const s=fresh(seed,'boots');
  dispatchCards(s,'road');
  return s;
}
function captureCrossing(){
  const s=road();
  assert.equal(fightCards(s),'win');
  const award=s.sites.road.award;
  chooseFind(s,'road',award.choices.at(-1));
  return s;
}
const allCards=d=>[...d.hand,...d.draw,...d.discard].sort();

test('a deployed reserve collects the same finite satchel as a moving soldier',()=>{
  const s=road(0), tile=satchel(s);
  assert.equal(tile,42);
  playCard(s,'mercer','field',50);
  const events=playCard(s,'mercer','person-bell',tile);
  assert.ok(events.some(e=>e.type==='loot'));
  assert.equal(s.battle.recovered,true);
  assert.equal(satchel(unpack(pack(s)).state),null);
});

test('a sprint onto a watched radio cannot win until sight is broken; smoke transmits immediately',()=>{
  const s=captureCrossing();dispatchCards(s,'ridge');
  const goal=s.sites.ridge.goal,b=s.battle;
  playCard(s,'mercer','person-bell',51);
  playCard(s,'bell','rush',goal);
  assert.equal(s.battle,b);
  assert.ok(radioWatchers(s).length);
  assert.equal(b.armed,null);
  // Put the second soldier within smoke range to test the interaction on this same phase.
  friends(b).find(u=>u.id==='mercer').p=goal+8;
  b.cards.hand=['smoke'];
  assert.ok(enemies(b).length);
  playCard(s,'mercer','smoke',goal);
  assert.equal(s.battle,null);
  assert.equal(s.report.result,'win');
  assert.ok(s.report.lines.some(l=>l.includes('transmitted')));
});

test('the packed card takes an opening slot alongside the reserve and paid smoke, without minting a copy',()=>{
  const picked=captureCrossing(),unsorted=unpack(pack(picked)).state;
  const key=FIND_CARD[picked.sites.road.award.chosen];
  delete unsorted.run.nextCard;
  dispatchCards(picked,'depot',true);dispatchCards(unsorted,'depot',true);
  const cards=picked.battle.cards;
  assert.ok(cards.hand.includes('person-bell') && cards.hand.includes('stores') && cards.hand.includes(key));
  assert.deepEqual(allCards(cards),allCards(unsorted.battle.cards));
  assert.equal(picked.run.nextCard,undefined);
});

test('Keep persists on reload, conserves duplicate cards and reserves only one slot',()=>{
  const s=road(),d=s.battle.cards;
  d.hand=['person-bell','smoke','smoke'];d.draw=['pin','brace','volley'];d.discard=[];
  const total=allCards(d);keepCard(s,'smoke');s.career.flags=['road'];
  const restored=unpack(pack(s)).state;
  assert.equal(restored.battle.cards.kept,'smoke');
  for(const state of [s,restored]){
    const cards=state.battle.cards;
    redraw(state);
    assert.deepEqual(cards.hand,['person-bell','smoke','pin']);
    endCardTurn(state);
    assert.ok(cards.hand.includes('smoke') && cards.hand.includes('person-bell'));
    assert.equal(cards.kept,undefined);
    assert.deepEqual(allCards(cards),total);
  }
  assert.deepEqual(s,restored);
});

test('redraw only exchanges remaining unplayed cards and honors a held last card',()=>{
  const s=road(), d=s.battle.cards;
  d.hand=['smoke'];d.draw=['volley','rush','dressing'];d.discard=[];
  s.career.flags=['road'];keepCard(s,'smoke');
  assert.equal(canRedraw(s),false);
  keepCard(s,'smoke');redraw(s);
  assert.deepEqual(d.hand,['volley']);
  assert.throws(()=>redraw(s));
});

test('ending actions costs the AP shown in preview; a snap shot preserves one AP',()=>{
  const s=road(),b=s.battle,u=friends(b)[0],e=enemies(b)[0];
  u.p=57;e.p=58;s.sites.road.terrain[58]='.';b.cards.hand=['pin','snapfire','volley'];
  for(const key of ['field','pin','volley'])assert.equal(cardPreview(s,u.id,key,58).cost,2);
  assert.equal(cardPreview(s,u.id,'snapfire',58).cost,1);
  playCard(s,u.id,'snapfire',58);assert.equal(u.ap,1);
});
