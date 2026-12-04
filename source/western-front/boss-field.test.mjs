import assert from 'node:assert/strict';
import test from 'node:test';
import {blank} from './save.mjs';
import {intent} from './rules.mjs';
import {startFieldCompany,rollSpec,rollPreview} from './roll-rules.mjs';
import {rollField,fieldBossReply} from './roll-field.mjs';

function bossAt(sector,turn=1){
  const hq=blank().hq;hq.cleared=[0,1,2,3];
  const run=startFieldCompany(hq,sector,47,{},'infantry');
  run.step=9;
  const spec=rollSpec(run);
  Object.assign(run.b,spec,{def:spec.defense-8,ground:6,turn});
  run.b.enemy=intent(run);
  return run;
}
const scene=(r,slots)=>rollField(r,rollPreview(r,slots));
const volley=['rifle','m1','mark','pip4'];
const numbers=['pip2','pip3','pip4','pip6'];
test('Five regional landmarks and normal terrain use different field presentations',()=>{
  for(const [sector,kind] of ['battery','convoy','winter','gate','redoubt'].entries())
    assert.match(scene(bossAt(sector),volley),new RegExp('class="rfBossPiece rfBoss-'+kind+'"'));
  assert.doesNotMatch(scene(startFieldCompany(blank().hq,0,47,{},'infantry'),volley),/rfBossPiece|rfBossField/);
});
test('The battery announces its third-turn threat and stops announcing attacks beyond the limit',()=>{
  assert.match(scene(bossAt(0,1),volley),/Barrage on turn 3/);
  assert.match(scene(bossAt(0,3),volley),/Barrage now/);
  assert.match(scene(bossAt(0,4),volley),/No more barrages this battle/);
});
test('Conditional boss signals follow the chosen faces and actual reply',()=>{
  const gate=bossAt(3);
  assert.match(scene(gate,numbers),/rfBoss-gate" data-ready="true"/);
  assert.match(scene(gate,['scout','pip2','pip3','pip4']),/rfBoss-gate" data-ready="false"/);
  const winter=bossAt(2);
  assert.match(scene(winter,numbers),/rfBoss-winter" data-ready="true"/);
  winter.b.def=1;
  assert.match(scene(winter,volley),/rfBoss-winter" data-ready="false"/);
});
test('The redoubt telegraphs the open scoring axis and switches its artwork on even turns',()=>{
  assert.match(scene(bossAt(4,1),volley),/data-stance="damage"/);
  assert.match(scene(bossAt(4,2),volley),/data-stance="ground"/);
  assert.match(scene(bossAt(4,1),volley),/Ground is open/);
  assert.match(scene(bossAt(4,2),volley),/Damage is open/);
});
test('The extra loss, retreat or repair shown in playback matches the actual difference after caps',()=>{
  const cases=[
    {kind:'battery',axis:'losses',phrase:n=>'Barrage cost '+n+(n===1?' extra troop':' extra troops')},
    {kind:'convoy',axis:'retreat',phrase:n=>'Took '+n+' extra ground'},
    {kind:'winter',axis:'retreat',phrase:n=>'Took '+n+' extra ground'},
    {kind:'gate',axis:'repair',phrase:n=>'Restored '+n+' extra defense'}
  ];
  for(const [sector,{kind,axis,phrase}] of cases.entries()){
    let seenEffect=false;
    for(const capped of [false,true]){
      const r=bossAt(sector,3);
      if(capped){r.troops=1;r.b.ground=1;r.b.def=r.b.defense;}
      const plain=structuredClone(r);plain.b.boss=false;plain.route[9].terrain='farm';plain.b.enemy=intent(plain);
      for(const faces of [numbers,volley]){
        const boss=rollPreview(r,faces),ordinary=rollPreview(plain,faces);
        const extra=boss[axis]-ordinary[axis];
        seenEffect||=extra>0;
        assert.equal(fieldBossReply(kind,boss),extra>0?phrase(extra):'',kind);
      }
    }
    assert(seenEffect,kind);
  }
});

test('Choosing the Normandy battery trades damage for three fewer troops threatened on turn three',async()=>{
  const {barragePractice,rollCommit,damageLine}=await import('./roll-rules.mjs');
  const r=barragePractice(),direct=rollPreview(r);
  r.b.aimBattery=true;
  const diverted=rollPreview(r);
  assert.equal(direct.hits,9);
  assert.equal(diverted.hits,5);
  assert.equal(diverted.losses,direct.losses-3);
  assert.equal(diverted.enemy.loss,r.b.enemy.loss-3);
  assert.match(damageLine(diverted),/− 4 → 5 damage/);
  assert.equal(rollPreview(r,['pip2']).interrupted,undefined);
  const committed=rollCommit(r);
  assert.equal(committed.endTroops,diverted.endTroops);
  assert.equal(r.b.turn,4);
  assert.equal(r.b.aimBattery,undefined);
  const almost=barragePractice();almost.b.def=7;
  assert.equal(rollPreview(almost).win,true);
  almost.b.aimBattery=true;
  assert.equal(rollPreview(almost).win,false);
});

test('A crewed rifle is carried on its soldier while an unassigned spare stays on the ground',()=>{
  const r=bossAt(0);
  const html=scene(r,['rifle','m1','m1','pip2']);
  assert.equal((html.match(/class="rfActor rfFriend /g)||[]).length,3);
  assert.match(html,/data-face-id="rifle"[^>]+rfArmed/);
  assert.equal((html.match(/rfGun longGun/g)||[]).length,1);
  assert.equal((html.match(/rfIssued/g)||[]).length,1);
  assert.doesNotMatch(html,/rfKitBadge/);
});

test('A numbers-only roll leaves the road empty of friendly figures and retains the defending line',()=>{
  const html=scene(bossAt(0),numbers);
  assert.doesNotMatch(html,/class="rfActor rfFriend /);
  assert.match(html,/rfFoe rfFrontGuard/);
  assert.match(html,/No troop rolled|Numbers need a symbol|Barrage on turn/);
});

test('Each terrain places the same company at its own set of stations alongside matching cover',()=>{
  const run=bossAt(0);
  const formations=new Set();
  const objectives=new Set();
  for(const art of ['beach','pasture','crossing','depot','ridge','battery']){
    Object.assign(run.b,{art,boss:false});
    run.step=art==='beach'?0:1;
    const html=scene(run,['rifle','scout','cache','pip2']);
    assert.match(html,new RegExp('rfTerrain-'+art+'[" ]'));
    const depth=art==='depot'||art==='crossing'?'far':'near';
    assert.match(html,new RegExp('class="rfDressing" data-kind="(?:bags|wall)" data-rank="'+depth+'"'));
    const positions=Array.from(html.matchAll(/--rf-x:([.\d]+%);--rf-depth:([.\d]+%)/g),m=>m.slice(1).join(','));
    formations.add(positions.join(' '));
    objectives.add(html.match(/--rf-flag-x:([.\d]+%);--rf-flag-depth:([.\d]+%)/)[0]);
  }
  assert.equal(formations.size,6);
  assert.equal(objectives.size,6);
});

test('perspective follows a soldier’s boot line, and a working spotter carries the glasses',()=>{
  const r=startFieldCompany(blank().hq,0,1);
  const html=scene(r,['rifle','m1','mark','scout']);
  const troops=[...html.matchAll(/<div data-face-index="(\d+)" data-face-id="(rifle|scout)"[^>]+--rf-z:([.\d]+);--rf-perspective:([.\d]+)/g)];
  assert.equal(troops.length,2);
  const far=troops.find(m=>m[2]==='scout'),near=troops.find(m=>m[2]==='rifle');
  assert.ok(Number(far[3])>Number(near[3]));
  assert.ok(Number(far[4])<Number(near[4]));
  assert.match(html,/data-face-id="mark"[^>]+data-carrier="3"[^>]+rfIssued/);
  assert.match(html,/data-face-id="m1"[^>]+data-carrier="0"[^>]+rfIssued/);
  assert.doesNotMatch(html,/class="sprite glasses rfArt"/);
  assert.match(scene(r,['mark','pip2','pip3','pip5']),/class="sprite glasses rfArt"/);
});
