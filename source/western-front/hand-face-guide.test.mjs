import test from 'node:test';
import assert from 'node:assert/strict';
import {handGuideSides,handGuideFace} from './hand-face-guide.mjs';
import {handNew,handPreview} from './hand-combat.mjs';
import {handRoll} from './hand-dice.mjs';
import {tdStamp} from './triad-dice.mjs';

test('all eight unopened dice expose six equipped faces without rolling or changing the run',()=>{
  const run=handNew(27,true),before=structuredClone(run),preview=handPreview(run);
  for(const [slot] of run.dice.entries()){
    const sides=handGuideSides(run,slot);
    assert.equal(sides.filter(s=>s.equipped).length,6);
    for(const side of sides){
      const g=handGuideFace(run,slot,side.id,preview);
      assert(g.detail.length);assert(!g.current);
      if(slot>=3){assert(g.card);assert.equal(g.combinations.length,7);}
      else if(side.id!=='pip6')assert(g.combo);
      if(!side.equipped)assert(side.reason);
    }
  }
  assert.deepEqual(run,before);
  assert.equal(handGuideFace(run,0,'pip1',preview),null);
});

test('a weapon’s current carrier, blocked shot and exact combination are visible',()=>{
  const run=handNew(4,true);handRoll(run,'both');
  ['mortar','rifle','marksman','pip4','pip4','pip4','pip1','pip2'].forEach((face,i)=>run.dice[i].face=face);
  let detail=handGuideFace(run,1,'rifle',handPreview(run));
  assert.match(detail.thisHand,/Needs a soldier.*0 attack/);
  assert.equal(detail.combo.name,'Three of a kind');
  run.dice[0].face='rifleman';
  detail=handGuideFace(run,1,'rifle',handPreview(run));
  assert.match(detail.thisHand,/Carried by Rifleman/);assert.match(detail.thisHand,/link is active/);
  const pip=handGuideFace(run,3,'pip4',handPreview(run));
  assert.match(pip.card,/scores 12 in Fours/);
  assert.match(pip.thisHand,/4 of 15 counted pips/);
  assert(pip.combinations.find(r=>r.key==='triple').partners.includes('Service rifle'));
});

test('upgraded replacement faces keep their levels, visuals, rules and the replaced face available for inspection',()=>{
  const run=handNew(4,true);
  run.shop={supply:0,items:{sapper:{rank:2,from:0},burstRifle:{rank:1,from:0},pip6:{rank:3,from:0}}};
  run.upgrades.fieldSix=true;
  const p=handPreview(run);
  for(const [slot,id,previous,combo,rank] of [[0,'sapper','rifleman','fullHouse',2],[1,'burstRifle','rifle','largeStraight',1],[2,'pip6','precision',null,3]]){
    const g=handGuideFace(run,slot,id,p);
    assert(g.side.equipped);assert.equal(g.level.rank,rank);assert.equal(g.combo?.key??null,combo);
    const replaced=handGuideFace(run,slot,previous,p);
    assert.match(replaced.side.reason,/Replaced/);assert(!replaced.side.equipped);
    assert.doesNotMatch(tdStamp(id,id==='sapper'?'person':id==='pip6'?'number':'weapon',false),/NaN|undefined/);
  }
});
