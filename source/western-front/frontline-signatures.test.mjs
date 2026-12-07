import test from 'node:test';
import assert from 'node:assert/strict';
import {signatures,earnedSignature,signaturePath,signaturePierce,signatureAfter} from './frontline-signatures.mjs';

test('the signature rewards require two different collected pieces and prefer an invested branch',()=>{
  assert.equal(earnedSignature([]),null);
  assert.equal(earnedSignature(['double','double','wind']),null);
  for(const s of signatures){
    assert.equal(earnedSignature(s.prerequisites.slice(0,2)),s.id);
    assert.equal(earnedSignature([...s.prerequisites,s.id]),null);
  }
  assert.equal(earnedSignature(['light','brass','coil','satchel']),'reprisal');
  assert.equal(earnedSignature(['patch','double','coil']),'reprisal');
  assert.equal(earnedSignature(['double','patch','coil']),'quickloader');
});

test('a dual link pays piercing damage once up to remaining health',()=>{
  const steps=[{link:''},{link:'step'},{link:'match'}];
  assert.equal(signaturePierce(['detonator'],steps,8).pierce,5);
  assert.deepEqual(signaturePierce(['detonator'],steps,2),{pierce:2,procs:[{id:'detonator',name:'Detonator',effect:'2 piercing damage'}]});
  for(const [kit,sequence,health] of [[[],steps,10],[['detonator'],steps,0],[['detonator'],steps.slice(0,2),9],[['detonator'],[{link:''},{link:''},{link:'match'}],9]]){
    assert.deepEqual(signaturePierce(kit,sequence,health),{pierce:0,procs:[]});
  }
});

test('Quickloader counts bank actually spent on either throw, including space from a spent Command',()=>{
  const context={rolls:2,commandAfter:1,carryAfter:0,spentCarry:4,fullBlock:false};
  assert.equal(signatureAfter(['quickloader'],context).command,1);
  assert.equal(signatureAfter(['quickloader'],{...context,rolls:1}).command,1);
  for(const change of [{commandAfter:2},{spentCarry:3}]){
    assert.deepEqual(signatureAfter(['quickloader'],{...context,...change}),{command:0,carry:0,procs:[]});
  }
});

test('Reprisal reports only bank that will carry forward',()=>{
  const context={rolls:1,commandAfter:2,carryAfter:10,spentCarry:0,fullBlock:true};
  assert.deepEqual(signatureAfter(['reprisal'],context),{command:0,carry:2,procs:[{id:'reprisal',name:'Reprisal',effect:'+2 banked attack'}]});
  for(const change of [{fullBlock:false},{carryAfter:12}]){
    assert.deepEqual(signatureAfter(['reprisal'],{...context,...change}),{command:0,carry:0,procs:[]});
  }
});

test('path preview counts an offered item once and names the strongest applicable family',()=>{
  assert.deepEqual(signaturePath([],'brass'),{id:'reprisal',name:'Reprisal',count:1,needed:2});
  const kit=['patch','light'];
  assert.deepEqual(signaturePath(kit,'coil'),{id:'reprisal',name:'Reprisal',count:2,needed:2});
  assert.equal(signaturePath(['patch'],'patch').count,1);
  assert.deepEqual(kit,['patch','light']);
  assert.equal(signaturePath(kit,'wind'),null);
});
