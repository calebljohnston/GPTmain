import test from 'node:test';
import assert from 'node:assert/strict';
import {freshHQ} from './rules.mjs';
import {startFieldCompany,rollMarch,rollSpec} from './roll-rules.mjs';
import {rollRunOK} from './roll-save.mjs';
import {blank,decode} from './save.mjs';

function enterBoss(sector,legacy=false){
  const hq=freshHQ();hq.cleared=Array.from({length:sector},(_,i)=>i);
  const run=startFieldCompany(hq,sector,71273);
  if(legacy)delete run.paceVersion;
  Object.assign(run,{step:8,won:9,phase:'shop'});
  Object.assign(run.field,{route:'hospital',status:'escaped'});
  assert(rollMarch(run));
  return run;
}

test('legacy mid-boss saves keep their position, resistance, dice, and route',()=>{
  // Base pressure, ground target and defense from the shipped engine for seed 71273.
  const original=[[8,28,27],[8,27,32],[13,36,41],[13,37,42],[12,38,43]];
  for(let sector=0;sector<5;sector++){
    const legacy=enterBoss(sector,true);
    const profile=blank();profile.sector=sector;profile.diceRun=legacy;
    profile.hq.cleared=Array.from({length:sector},(_,i)=>i);
    const saved=decode(JSON.stringify(profile)).diceRun;
    const current=enterBoss(sector);
    assert.equal(current.paceVersion,2);
    for(const r of [saved,current])assert(rollRunOK(r));
    assert.deepEqual(legacy,saved);
    assert.deepEqual([saved.b.base,saved.b.target,saved.b.defense],original[sector]);
    assert.deepEqual(current.b.slots,saved.b.slots);
    assert.deepEqual(current.route,saved.route);
    const before=rollSpec(saved),after=rollSpec(current);
    assert.equal(after.base,before.base-Number(sector===2||sector===3));
    assert.equal(after.target,before.target-(sector>=2?3:0));
    assert.equal(after.defense,before.defense+(sector===4?6:0));
    assert.equal(after.limit,before.limit);
    assert.equal(after.rule,before.rule);
    assert.deepEqual(after.variant,before.variant);
    assert.equal(rollRunOK({...saved,paceVersion:99}),false);
  }
});
