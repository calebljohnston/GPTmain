import assert from 'node:assert/strict';
import test from 'node:test';
import {handAttack,handNew,handPreview} from './hand-combat.mjs';
import {handRoll} from './hand-dice.mjs';
import {handAttackField,handField,handFieldReceipt} from './hand-field.mjs';
import {handExport,handImport} from './hand-save.mjs';

function visibleSeats(field,attribute){
  return [...field.matchAll(new RegExp('<div [^>]*'+attribute+'="(\\d+)"[^>]*>','g'))]
    .filter(match=>!match[0].includes(' hidden')).map(match=>Number(match[1]));
}
test('each side always has at most three figures; strength has no per-person targets or bars',()=>{
  const run=handNew(42);
  for(const [remaining,count] of [[1,3],[.5,2],[.1,1],[0,0]]){
    run.troops=Math.floor(run.maxTroops*remaining);
    run.enemyHP=Math.floor(run.maxEnemyHP*remaining);
    const field=handField(run,null);
    assert.equal(visibleSeats(field,'data-company-troop').length,count);
    assert.equal(visibleSeats(field,'data-enemy-seat').length,count);
    assert.ok(!field.includes('data-hp=')&&!field.includes('huTarget'));
    assert.ok(field.includes(run.enemyHP+' enemy health'));
  }
});

test('a held loadout, exact strength and a finished exchange survive save and restore',()=>{
  const run=handNew(16);
  handRoll(run,'both');
  const report=handAttack(run);
  const restored=handImport(handExport(run));
  const field=handField(restored,handPreview(restored));
  assert.equal(field,handField(run,handPreview(run)));
  assert.ok(field.includes(run.troops+' company troops'));
  const receipt=handFieldReceipt(restored.report);
  assert.equal((receipt.match(/class="hfReplyDie"/g)||[]).length,report.enemyDice.length);
  assert.ok(receipt.includes(report.pressure.hitAt+'–6 hit'));
  assert.ok(receipt.includes(report.blockedHits+' blocked = '));
  assert.ok(receipt.includes(report.losses+' '+(report.losses===1?'troop lost':'troops lost')));
});
test('when troops are nearly gone, the arithmetic distinguishes unblocked hits from actual losses',()=>{
  const run=handNew(1);
  run.troops=1;
  handRoll(run,'both');
  const report=handAttack(run);
  assert(report.enemyHits-report.blockedHits>report.losses);
  assert.match(handFieldReceipt(report),/through · Lost 1 troop \(all remaining\)/);
});

test('reduced motion settles directly on the resolved health, armor and company figures',async()=>{
  const run=handNew(16);
  handRoll(run,'both');
  const report=handAttack(run);
  const node=()=>({style:{setProperty(){}},dataset:{},classList:{add(){},remove(){}},
    addEventListener(){},removeEventListener(){},replaceChildren(){}});
  const world=node(),armor=node(),skip=node(),tray=node(),announce=node(),field=node();
  const company=[0,1,2].map(n=>({...node(),getAttribute:()=>String(n)}));
  const enemies=[0,1,2].map(n=>({...node(),getAttribute:()=>String(n)}));
  world.dataset.capacity=run.maxTroops;
  armor.dataset.max=run.maxArmor;
  world.querySelector=s=>({'.hfArmor':armor,'.tfFx':node()}[s]);
  world.querySelectorAll=s=>({'[data-company-troop]':company,'[data-enemy-seat]':enemies}[s]||[]);
  field.matches=()=>true;
  field.ownerDocument={defaultView:{matchMedia:()=>({matches:true})}};
  field.querySelector=s=>({'.rfWorld':world,'[data-hf-skip]':skip,'.hfReturnRoll':tray,'.hfAnnounce':announce}[s]);
  const beats=[];
  await handAttackField(field,report,b=>beats.push(b));
  assert.deepEqual(beats.map(b=>b.step),['start','settled']);
  assert.equal(beats[1].enemyHP,run.enemyHP);
  assert.equal(beats[1].troops,run.troops);
  assert.equal(beats[1].armor,run.armor);
  assert.equal(tray.hidden,true);
  assert.equal(skip.hidden,true);
  assert.equal(announce.hidden,true);
});
