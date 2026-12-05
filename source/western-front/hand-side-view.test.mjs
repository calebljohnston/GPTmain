import test from 'node:test';
import assert from 'node:assert/strict';
import {handNew,handPositions,handPreview} from './hand-combat.mjs';
import {handRoll} from './hand-dice.mjs';
import {handField} from './hand-field.mjs';

test('a carried weapon and its soldier address the same figure, even when weapon rolls first',()=>{
  const run=handNew(5);
  handRoll(run,'both');
  for(const [i,face] of ['carbine','spotter','flank'].entries())run.dice[i].face=face;
  const field=handField(run,handPreview(run),[0]);
  const lead=field.match(/<div class="rfActor rfFriend hfLead[^>]+>/)[0];
  assert.match(lead,/tfFocused/);
  assert.match(lead,/data-weapon="carbine"/);
  assert.deepEqual(lead.match(/data-hf-slots="([^"]+)"/)[1].split(' ').sort(),['0','1','2']);
  assert.equal((field.match(/data-weapon="carbine"/g)||[]).length,1);
});

test('each position uses its own scenery, and damage changes the defensive sprite until armor is gone',()=>{
  const run=handNew(10),kinds=['sandbags','berm','sandbags','fort','berm','fort'];
  for(const [i,position] of handPositions.entries()){
    run.position=position;
    for(const [fraction,wear] of [[1,0],[.6,1],[.25,2],[0,2]]){
      run.armor=run.maxArmor*fraction;
      const field=handField(run,null);
      assert.match(field,new RegExp('rfTerrain-'+position.art));
      const cover=field.match(/<div class="hfArmor"[^>]+>/)[0];
      assert.match(cover,new RegExp('data-kind="'+kinds[i]+'"'));
      assert.match(cover,new RegExp('data-wear="'+wear+'"'));
      assert.equal(cover.includes(' hidden'),fraction===0);
    }
  }
});

test('a depleted squad keeps each rolled specialist in sight',()=>{
  const run=handNew(5);
  run.troops=1;
  handRoll(run,'both');
  for(const [i,face] of ['rifleman','spotter','veteran'].entries())run.dice[i].face=face;
  const preview=handPreview(run);
  const field=handField(run,preview);
  const specialists=field.match(/<div class="rfActor rfFriend [^>]*hfSpecialist[^>]*>/g);
  assert.equal(specialists.length,3);
  assert.ok(specialists.every(actor=>!actor.includes(' hidden')));
  assert.doesNotMatch(field,/troops per figure|groups of up to/);
});
