import {handPositions,handPositionCount,handRewards} from './hand-combat.mjs';
import {handHQMerge,handHQSummary} from './hand-hq.mjs';

const handRecordIdOK=id=>typeof id==='string'&&/^(?:n[0-9a-f]{16}|l[0-9a-z]{1,7})$/.test(id);
export function handBeginRecord(run,previousRun){
  if(!run.operationId&&typeof globalThis.crypto?.getRandomValues==='function'){
    const words=globalThis.crypto.getRandomValues(new Uint32Array(2));
    run.operationId='n'+Array.from(words,n=>n.toString(16).padStart(8,'0')).join('');
  }
  if(previousRun){
    run.operationRecord=handRecordFor(previousRun);
    if(previousRun.headquarters)run.headquarters=handHQMerge(previousRun.headquarters);
    const equipped=handHQSummary(previousRun).equipped;
    if(run.skirmish&&equipped)run.hqCard=equipped;
  }
  return run;
}
export function handRecordValid(run){
  if(run.operationId!==undefined&&!handRecordIdOK(run.operationId))return false;
  const r=run.operationRecord;
  if(r===undefined)return true;
  const positions=handPositionCount(run);
  if(!r||typeof r!=='object'||!Number.isInteger(r.best)||r.best<0||r.best>positions||
    !r.finished||typeof r.finished!=='object'||Array.isArray(r.finished))return false;
  return Object.entries(r.finished).every(([id,won])=>handRecordIdOK(id)&&(won===0||won===1)&&(!won||r.best===positions));
}
function handPositionsTaken(run){
  return run.step+Number(run.phase==='reward'||run.phase==='victory');
}
export function handRecordFor(run,previous){
  const best=Math.max(previous?.best||0,run?.operationRecord?.best||0,run?handPositionsTaken(run):0);
  const finished={...previous?.finished};
  // Backups of the same operation can branch. A victory upgrades the result
  // without adding a second completion; independent operations keep unique IDs.
  for(const [id,won] of Object.entries(run?.operationRecord?.finished||{}))finished[id]=Math.max(finished[id]||0,won);
  if(run?.phase==='victory'||run?.phase==='defeat'){
    const id=run.operationId||'l'+run.seed.toString(36);
    finished[id]=Math.max(finished[id]||0,Number(run.phase==='victory'));
  }
  return {best,finished};
}
function handRecordCounts(record){
  const entries=Object.values(record.finished);
  return {completed:entries.length,won:entries.reduce((n,win)=>n+win,0)};
}
export function handRecordTitle(run){
  const r=handRecordFor(run),c=handRecordCounts(r);
  if(!r.best&&!c.completed)return '';
  return '<small class="huRecord">Best '+r.best+'/'+handPositionCount(run)+' positions'+
    (c.completed?' · '+c.won+' won / '+c.completed+' finished':'')+'</small>';
}
function handRecordKit(run){
  const items=handRewards.filter(reward=>run.upgrades[reward.id]).map(reward=>{
    const count=run.upgrades[reward.id];
    return reward.name+(typeof count==='number'&&count>1?' ×'+count:'');
  });
  const specialty=run.specialty;
  if(specialty==='hunter')items.unshift('Hunter section');
  if(specialty==='support')items.unshift('Support section');
  return items;
}
export function handRecordDebrief(run){
  if(run.phase!=='defeat'&&run.phase!=='victory')return '';
  const record=handRecordFor(run),taken=handPositionsTaken(run),kit=handRecordKit(run);
  const positions=handPositionCount(run);
  if(run.supplyRun)return '<p>Secured '+taken+' of '+positions+' positions · Best '+record.best+'/'+positions+'.</p>';
  let goal='';
  if(record.best<handPositions.length)goal='Next time, take '+handPositions[record.best].name+' to set a new best. ';
  else if(run.phase==='defeat')goal='Next time, get past '+handPositions[run.step].name+'. ';
  const next=run.specialty==='hunter'?'Try Support section next run. A straight with a Support gun or Field mortar prevents surge retreat.':
    run.specialty==='support'?'Try Hunter section next run. Roll Aim with '+(run.skirmish?'Three of a kind':'a single Pair')+' after the enemy line has lost health for up to 30 bonus damage through armor.':
    'Next run, choose Hunter or Support on turn 6 at the beach or when you reach the next position.';
  return '<p>Secured '+taken+' of '+handPositions.length+' positions · Best '+record.best+'/'+handPositions.length+'.</p>'+
    (kit.length?'<p><b>Field kit</b> · '+kit.join(' · ')+'</p>':'')+'<p>'+goal+next+'</p>';
}
