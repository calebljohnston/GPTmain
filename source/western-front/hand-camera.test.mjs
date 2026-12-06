import test from 'node:test';
import assert from 'node:assert/strict';
import {handNew,handPreview} from './hand-combat.mjs';
import {handRoll} from './hand-dice.mjs';
import {handField,handViewNames,handViewControl} from './hand-field.mjs';

test('changing the camera preserves the same soldiers, weapons, focus, enemy and save',()=>{
  const run=handNew(24,true);
  handRoll(run,'both');
  const preview=handPreview(run),before=structuredClone(run);
  const names=Object.keys(handViewNames);
  const side=handField(run,preview,[0]);
  for(const [i,name] of names.entries()){
    const scene=handField(run,preview,[0],name);
    assert.equal(scene.replace('data-view="'+name+'"','data-view="side"'),side);
    const button=handViewControl(name);
    assert.ok(button.includes('Current '+handViewNames[name]+'. Next '+handViewNames[names[(i+1)%names.length]]+'.'));
    assert.match(button,/data-do="huView"/);
  }
  assert.equal(handField(run,preview,[0],'unknown'),side);
  assert.deepEqual(run,before);
});

test('the recruitable sapper visibly carries the purchased burst rifle',()=>{
  const run=handNew(3,true);
  handRoll(run,'both');
  ['sapper','burstRifle','flank'].forEach((face,i)=>run.dice[i].face=face);
  for(const key of Object.keys(handViewNames)){
    const field=handField(run,handPreview(run),[1],key);
    const lead=field.match(/class="rfActor rfFriend hfLead[\s\S]+?<\/span>/)[0];
    assert.match(lead,/tfFocused/);
    assert.match(lead,/data-role="engineer"/);
    assert.match(lead,/data-weapon="burstRifle"/);
    assert.match(lead,/data-kit="automatic"/);
    assert.match(lead,/class="tfMuzzle"/);
  }
});
