// Run against a snapshot of the exact production modules. Only the localStorage
// adapter is in memory; saves, imports, recovery, combat and rewards use the game's APIs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';

const here=path.dirname(fileURLToPath(import.meta.url));
const arg=process.argv.slice(2);
const replay=arg[0]==='--replay'?JSON.parse(fs.readFileSync(arg[1],'utf8')):null;
const out=path.resolve(replay?.output||arg[0]||path.join(here,'soak-final'));
const source=path.resolve(arg[3]||path.join(here,'../western-front'));
const frozen=path.join(out,'frozen'), progress=path.join(out,'status.json');
const minutes=Number(arg[1]||180), utilization=Number(arg[2]||25)/100;
if(!replay&&(!(minutes>0)||!(utilization>0&&utilization<=1)))throw new Error('Use positive minutes and a CPU percentage from 1 to 100.');
fs.mkdirSync(out,{recursive:true});
const namedFiles=['hand-combat.mjs','hand-dice.mjs','hand-save.mjs','hand-record.mjs'];
function atomic(file,value){
 fs.writeFileSync(file+'.tmp',JSON.stringify(value,null,2)+'\n');
 fs.renameSync(file+'.tmp',file);
}
if(!fs.existsSync(frozen)){
 const temp=frozen+'.building';
 fs.mkdirSync(temp,{recursive:true});
 const files={};
 function freeze(name){
  if(Object.hasOwn(files,name))return;
  const data=fs.readFileSync(path.join(source,name),'utf8');
  files[name]=createHash('sha256').update(data).digest('hex');
  fs.mkdirSync(path.dirname(path.join(temp,name)),{recursive:true});
  fs.writeFileSync(path.join(temp,name),data);
  for(const m of data.matchAll(/(?:from\s*|import\s*)['"](\.\.?\/[^'"]+?\.mjs)['"]/g)){
   const child=path.normalize(path.join(path.dirname(name),m[1]));
   assert(!child.startsWith('..'),'unexpected import outside western-front');
   freeze(child);
  }
 }
 for(const name of namedFiles)freeze(name);
 fs.renameSync(temp,frozen);
 atomic(path.join(out,'manifest.json'),{frozenAt:new Date().toISOString(),source,files});
}
const manifest=JSON.parse(fs.readFileSync(path.join(out,'manifest.json'),'utf8'));
for(const [name,hash] of Object.entries(manifest.files)){
 assert.equal(createHash('sha256').update(fs.readFileSync(path.join(frozen,name))).digest('hex'),hash,name);
}
// Existing checkpoints and failure replays keep the rules of their frozen engine.
const clearsCombinedHolds=manifest.files['hand-dice.mjs']==='ed9cc2d90ce59994e8a1c6e92dcf4c7dc3197c9f1157f5aea0d56e41d8c499d5';
const mods=await Promise.all(namedFiles.map(f=>import(pathToFileURL(path.join(frozen,f)))));
const [combat,dice,save,record]=mods, styles=['dispatch','split','all-in','numbers-first'];
const routes=[
 ['scout','training','recruit','fieldSix','training'],
 ['training','fieldSix','scout','recruit','recruit'],
 ['recruit','scout','training','scout','training'],
 ['fieldSix','recruit','recruit','training','scout'],
 Array(5).fill('scout'),Array(5).fill('recruit'),Array(5).fill('training'),
 ['fieldSix','training','training','recruit','recruit']
];
const fields=['campaigns','wins','hands','saveReloads','splitReveals','heldReloads','backupRecoveries','staleSaves','retargets','bothRerolls','links','damageLinks','duds','rewards','specialties','fieldSix','hunterTriggers','supportTriggers','fieldSixScores','fiveOfAKind','damagePoints','enemyRolls'];
const counts=()=>Object.fromEntries(fields.map(k=>[k,0]));
const empty=()=>({counts:counts(),hist:Array.from({length:6},()=>({}))});
const start=Date.now(),cpuStart=process.cpuUsage();
const stamp=()=>new Date().toISOString();
const isFresh=!fs.existsSync(progress);
const state=isFresh?{started:stamp(),activeMs:0,cpuMs:0,index:0,round:empty(),cohorts:Object.fromEntries(styles.map(i=>[i,empty()])),previous:null}:JSON.parse(fs.readFileSync(progress,'utf8'));
const initialMs=state.activeMs,initialCpu=state.cpuMs;
let context={},stop=false;
process.on('SIGTERM',()=>{stop=true;});
process.on('SIGINT',()=>{stop=true;});
function saveProgress(status){
 const cpu=process.cpuUsage(cpuStart);
 state.cpuMs=initialCpu+(cpu.user+cpu.system)/1000;state.activeMs=initialMs+Date.now()-start;
 state.percentCPU=Number((100*state.cpuMs/state.activeMs).toFixed(1));
 state.updated=stamp();state.status=status;
 atomic(progress,state);
}
function add(result,index){
 for(const target of [state.round,state.cohorts[styles[index%4]]]){
  for(const key of fields)target.counts[key]+=result.metrics[key];
  for(const [step,n] of result.clears){const h=target.hist[step];h[n]=(h[n]||0)+1;}
  target.medianHands=target.hist.map(h=>{
   let cumulative=0;
   const N=Object.values(h).reduce((a,b)=>a+b,0);
   for(const [turn,n] of Object.entries(h)){cumulative+=n;if(cumulative>N/2)return +turn;}
   return null;
  });
 }
}
function numberKeep(r){
 const values=r.dice.slice(3).map(x=>Number(x.face.slice(3)));
 const counts=values.map(v=>values.filter(n=>n===v).length);
 const lines=[[1,2,3,4,5],[2,3,4,5,6]].map(ns=>ns.map(n=>values.indexOf(n)).filter(i=>i>=0)).sort((a,b)=>b.length-a.length);
 const indices=lines[0].length>=4&&Math.max(...counts)<=2?lines[0]:values.map((_,i)=>i).filter(i=>counts[i]>1);
 return new Set(indices.map(i=>i+3));
}
function play(index,previous){
 const seed=Math.imul(index+739231,2654435761)>>>0;
 const style=styles[index%4],metrics=counts(),clears=[],data=new Map();
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 let r=combat.handNew(seed,true),token=null;
 r.operationId='n'+seed.toString(16).padStart(16,'0');
 record.handBeginRecord(r,previous?{step:0,phase:'battle',operationRecord:previous}:null);
 context={index,seed,style,output:out,initialRecord:previous};
 const route=routes[Math.floor(index/4)%routes.length];
 function sync(label){
  context.label=label;context.step=r.step;context.turn=r.turn;context.rng=r.rng;
  const prior=token;
  token=save.handStore(r,token,storage);
  const loaded=save.handLoad(storage);
  assert(loaded.run&&!loaded.recovered&&!loaded.broken&&loaded.token===token,label);
  assert.equal(JSON.stringify(loaded.run),JSON.stringify(r),label+' persistence');
  metrics.saveReloads++;r=loaded.run;
  if(label==='held'&&r.dice.some(d=>d.held))metrics.heldReloads++;
  if(prior&&prior!==token&&(metrics.saveReloads+index)%83===0){
   assert.throws(()=>save.handStore(r,prior,storage),e=>e.code==='conflict');
   assert.equal(storage.getItem(save.handSaveKey),token);
   metrics.staleSaves++;
  }
  if(prior&&prior!==token&&(metrics.saveReloads+index)%97===0){
   const copy=new Map(data);copy.set(save.handSaveKey,'{');
   const recovered=save.handLoad({getItem:k=>copy.get(k)??null});
   assert(recovered.recovered&&!recovered.broken);
   assert.deepEqual(recovered.run,save.handImport(prior));
   metrics.backupRecoveries++;
  }
  context.lastSaved=token;
 }
 function roll(group){
  const before=r.dice.map(x=>({...x}));assert(dice.handRoll(r,group),'legal roll '+group);
  for(const [i,old] of before.entries()){
   if(clearsCombinedHolds && group==='both')assert.equal(r.dice[i].held,false);
   else if(old.held || (group!=='both' && (i<3)!==(group==='action')))assert.deepEqual(r.dice[i],old,'preserved die');
  }
 }
 sync('operation-start');
 while(r.phase==='battle'){
  if(metrics.hands>900)throw new Error('campaign exceeded 900 hands');
  if(combat.handCanSpecialize(r)){
   assert(combat.handSpecialize(r,Math.floor(index/3)%2?'hunter':'support'));
   metrics.specialties++;sync('specialty');
  }
  if(style==='split'){
   const first=(index+r.turn+r.step)%2?'action':'numbers';
   roll(first);assert(!combat.handPreview(r).ready);metrics.splitReveals++;sync('half-revealed');
   roll(first==='action'?'numbers':'action');
  }else roll('both');
  sync('revealed');
  let p=combat.handPreview(r);
  while(r.rollsUsed<dice.handRollLimit(r)&&!p.win){
   const people=p.specials.filter(s=>s.kind==='person').length;
   let group=!people?'action':p.pattern.multiplier<2?'numbers':p.specials.some(s=>!s.active)?'action':'numbers';
   if(style==='numbers-first'&&r.rollsUsed===1)group='numbers';
   if(style==='all-in'&&(!clearsCombinedHolds||(!people&&r.rollsUsed===1)))group='both';
   const rollSpecials = group !== 'numbers';
   const rollNumbers = group === 'numbers' || (group === 'both' && !clearsCombinedHolds);
   const slots = [], keep = new Set();
   if (rollSpecials) {
    slots.push(0, 1, 2);
    for (const s of p.specials) {
     if (s.kind === 'person' || s.link?.active || (s.kind === 'weapon' && s.active) || (people && s.face === 'smoke')) keep.add(s.slot);
    }
   }
   if (rollNumbers) {
    slots.push(...r.dice.slice(3).map((_,i)=>3+i));
    for (const i of numberKeep(r)) keep.add(i);
   }
   if (clearsCombinedHolds && group === 'both' && !keep.size) keep.add(0);
   for(const i of slots)if(r.dice[i].held!==keep.has(i))assert(dice.handHold(r,i));
   sync('held');
   if(!dice.handCanRoll(r,group))break;
   if(group==='both')metrics.bothRerolls++;
   roll(group);sync('rerolled');p=combat.handPreview(r);
  }
  const pooledHealth=Number.isInteger(r.enemyHP);
  if(!pooledHealth&&p.canFocus&&(r.turn+index)%4===0){
   const targets=r.enemies.filter(x=>x.hp>0);
   assert(combat.handTarget(r,targets[(index+r.turn)%targets.length].id));
   metrics.retargets++;sync('chosen-target');p=combat.handPreview(r);
  }
  assert(p.ready&&p.pattern);
  context.label='resolving';const q=combat.handAttack(r);
  for(const k of ['rolledDamage','armorSpent','damage','remainingEnemies','endGround','win'])assert.equal(q[k],p[k],k);
  if(pooledHealth){
   assert.equal(q.beforeEnemyHP-q.afterEnemyHP,Math.round(10*q.damage),'shared HP conservation');
   assert.equal(r.enemyHP,q.afterEnemyHP,'shared HP after attack');
   assert.equal(q.remainingEnemies,combat.handReplyDice(q.afterEnemyHP,r.skirmish),'reply dice from remaining HP');
   assert.deepEqual(q.enemyDice.map(d=>d.hit),q.enemyDice.map(d=>d.value>=q.pressure.hitAt));
   assert.equal(q.blockedHits,Math.min(q.cover,q.enemyHits));
   assert.equal(q.losses,Math.min(q.beforeTroops+q.heal,q.enemyHits-q.blockedHits));
  }else{
   const hpLost=q.beforeEnemies.reduce((s,e,i)=>s+e.hp-q.afterEnemies[i].hp,0);
   assert(Math.abs(hpLost-q.damage)<1e-8,'HP conservation');
  }
  assert.equal(q.enemyDice.length,q.remainingEnemies);assert.equal(q.endTroops,q.beforeTroops+q.heal-q.losses);
  if(q.fieldSixMode==='number')metrics.fieldSixScores++;
  if(q.pattern.key==='five')metrics.fiveOfAKind++;
  const calculated=Math.floor(Math.round((q.base+q.numberBonus)*10)*q.multiplier);
  assert.equal(Math.round(10*q.rolledDamage),calculated,'attack math');
  metrics.hands++;metrics.enemyRolls+=q.enemyDice.length;metrics.duds+=Number(!q.rolledDamage);
  metrics.damagePoints+=Math.round(10*q.damage);
  for(const s of q.specials)if(s.link?.active){
   metrics.links++;if(['base','pierce'].includes(s.link.type))metrics.damageLinks++;
  }
  if(q.specialtyActive)metrics[q.specialty==='hunter'?'hunterTriggers':'supportTriggers']++;
  if(q.win)clears.push([r.step,q.turn]);
  sync('resolved');
  if(r.phase==='reward'){
   const id=route[r.step],projection=combat.handRewardPreview(r,id);
   const priorCapacity=r.maxTroops,priorTroops=r.troops;
   assert(projection);assert(combat.handAdvance(r,id));
   assert.equal(r.troops,projection.troops);metrics.rewards++;
   if(pooledHealth){
    assert.equal(r.maxTroops,priorCapacity+combat.handPromotionCapacity+(id==='recruit'?2:0));
    assert.equal(r.regroupGain,r.troops-priorTroops);
    assert.equal(r.enemyHP,r.maxEnemyHP);
   }
   if(id==='fieldSix')metrics.fieldSix++;
   sync('advanced');
  }
 }
 assert(['victory','defeat'].includes(r.phase));
 metrics.campaigns++;metrics.wins=Number(r.phase==='victory');
 const rec=record.handRecordFor(r);
 assert.equal(rec.finished[r.operationId],metrics.wins);
 assert(Object.keys(previous?.finished||{}).every(id=>id in rec.finished));
 return {metrics,clears,record:rec};
}
if(replay){
 play(replay.index,replay.initialRecord);console.log('Replayed campaign '+replay.index+' successfully.');process.exit(0);
}
let lastSummary=0;
saveProgress('running');
while(!stop&&initialMs+Date.now()-start<minutes*60000){
 const cycle=Date.now(),cpu=process.cpuUsage();
 try{
  const last=state.index%8?state.previous:null;
  const result=play(state.index,last);
  add(result,state.index);state.index++;state.previous=result.record;
 }catch(error){
  const file=path.join(out,'failure-'+state.index+'.json');
  atomic(file,{...context,message:String(error),stack:error.stack});
  state.failure=file;saveProgress('failure');console.error(error.stack);process.exit(1);
 }
 const elapsed=process.cpuUsage(cpu);
 const delay=(elapsed.user+elapsed.system)/1000/utilization-(Date.now()-cycle);
 if(delay>0)await pause(delay);
 if(Date.now()-lastSummary>=30000){
  saveProgress('running');
  const line={at:state.updated,activeMs:state.activeMs,cpuPct:state.percentCPU,...state.round.counts,medianHands:state.round.medianHands};
  fs.appendFileSync(path.join(out,'timeline.ndjson'),JSON.stringify(line)+'\n');
  lastSummary=Date.now();
 }
}
saveProgress(stop?'paused':'complete');console.log(JSON.stringify({status:state.status,at:state.updated,activeMs:state.activeMs,...state.round.counts}));
