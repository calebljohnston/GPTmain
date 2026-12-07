import {legacyCompany} from '../tests/legacy-hand.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {handCanRoll,handNearPattern,handOpeningRoll,handRoll,handHold} from './hand-dice.mjs';
import {handNew,handNewCompany,handPreview} from './hand-combat.mjs';
import {handOpeningChase,handTacticalHint} from './hand-hint.mjs';

test('incomplete hands can show a pattern hint, with no implied damage before action dice are rolled',()=>{
  const r=handNew(1);assert.equal(handTacticalHint(r),null);
  handRoll(r,'numbers');
  const plain=handNearPattern(r),hint=handTacticalHint(r);
  assert.equal(hint.key,plain.key);assert.deepEqual(hint.faces,plain.faces);assert.equal(hint.effect,'');
  assert(handRoll(r,'numbers'));
  assert.equal(handTacticalHint(r),null);assert(handCanRoll(r,'action'));
});

test('a guaranteed capture or a more impressive pattern with no battlefield payoff offers no reroll hint',()=>{
  const r=legacyCompany(3);handRoll(r,'both');r.dice.pop(); // Previously saved five-die hand.
  for(const slot of [4,5,6,7])assert(handHold(r,slot));
  assert.equal(handNearPattern(r).name,'Three of a kind');assert.equal(handTacticalHint(r),null);
  const won=legacyCompany(3);handRoll(won,'both');won.armor=0;
  won.enemyHP=10;
  assert(handNearPattern(won));assert(handPreview(won).win);assert.equal(handTacticalHint(won),null);
});

test('different faces that make the same Full house advertise only their actual payoff',()=>{
  const r=legacyCompany(3);handRoll(r,'both');
  const p=handPreview(r),old=handNearPattern(r),h=handTacticalHint(r,p);
  assert.equal(h.name,'Full house');assert.deepEqual(old.faces,[1,5]);assert.deepEqual(h.faces,[5]);assert.equal(h.slot,4);
  assert.equal(h.hpGain,0);assert.equal(h.armorGain,1.5);assert.match(h.text,/break 15 more armor/);
  const copy=structuredClone(r);copy.dice[h.slot].face='pip1';
  const worse=handPreview(copy);assert.equal(worse.pattern.name,'Full house');
  assert.equal(worse.damage,p.damage);assert.equal(worse.armorSpent,1.2);assert.equal(p.armorSpent,2);
});

test('a possible capture removes the last enemy reply and gets its own short cue',()=>{
  const r=legacyCompany(0);handRoll(r,'both');r.armor=0;
  r.enemyHP=40;
  const p=handPreview(r),h=handTacticalHint(r,p);
  assert.equal(p.win,false);assert(h.capture);assert.equal(h.replyDiceRemoved,1);assert.match(h.compact,/Capture/);
  const copy=structuredClone(r);copy.dice[h.slot].face='pip'+h.faces[0];assert(handPreview(copy).win);
});

test('the issued opening can chase one straight die without changing squad dice or persistent holds',()=>{
  const run=handNewCompany(28,['scout','pistol','smoke']);
  assert(handOpeningRoll(run,true));
  const before=handPreview(run),hint=handTacticalHint(run,before),original=structuredClone(run);
  assert.deepEqual(hint.categoryFaces,[1,6]);
  assert.equal(hint.name,'Large straight');
  const result=handOpeningChase(run);
  assert.equal(result.slot,hint.slot);
  assert.equal(run.rollsUsed,2);
  assert.deepEqual(run.dice.slice(0,3),original.dice.slice(0,3));
  assert.equal(run.dice.filter(die=>die.held).length,0);
  assert(run.dice.slice(3).filter((die,i)=>die.face!==original.dice[i+3].face).length<=1);
  assert.equal(handPreview(run).quickCover,before.quickCover-1);
  const saved=structuredClone(run);
  assert.equal(handOpeningChase(run),null);
  assert.deepEqual(run,saved);
});

test('every advertised one-die outcome preserves locked dice, enemy health and RNG and gives its exact battle delta',()=>{
  const counts={hands:0,faces:0,captures:0,replies:0};
  for(let seed=0;seed<340;seed++){
    const r=handNew(seed);r.upgrades.fieldSix=seed%2===0;handRoll(r,'both');
    if(r.upgrades.fieldSix)r.dice[2].face='pip6';
    if(seed%3!==0)r.armor=0;
    r.enemyHP=15+(seed*37)%(r.maxEnemyHP-14);
    handHold(r,3+seed%5);
    const snap=JSON.stringify(r),p=handPreview(r),h=handTacticalHint(r,p);
    assert.equal(JSON.stringify(r),snap);if(!h)continue;
    counts.hands++;counts.captures+=Number(h.capture);counts.replies+=Number(h.replyDiceRemoved>0);
    assert(h.hpGain||h.armorGain||h.replyDiceRemoved);assert(!r.dice[h.slot].held);
    assert(h.multiplier>p.pattern.multiplier||h.linked?.length);assert(!p.win);assert(handCanRoll(r,'numbers'));
    for(const n of h.faces){
      const copy=structuredClone(r);for(const slot of h.keep)if(!copy.dice[slot].held)assert(handHold(copy,slot));
      assert(handCanRoll(copy,'numbers'));copy.dice[h.slot].face='pip'+n;
      const q=handPreview(copy);assert.equal(q.pattern.key,h.key);
      assert.equal(q.damage*10-p.damage*10,h.hpGain*10);assert.equal(q.armorSpent*10-p.armorSpent*10,h.armorGain*10);
      assert.equal(p.pressure.dice-q.pressure.dice,h.replyDiceRemoved);assert.equal(q.win,h.capture);
      counts.faces++;
    }
    r.rollsUsed=3;assert.equal(handTacticalHint(r,p),null);
  }
  assert(counts.hands>70);assert(counts.faces>100);assert(counts.replies>20);
});
