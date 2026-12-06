// Run the same seeded battlefields with several reproducible player policies.
import assert from 'node:assert/strict';
import {
  waveBoxes, waveFile, waveFinal, waveFire, waveHold, waveNew, waveRoll,
  waveScores, waveSetPlan, waveTotal, waveUpper
} from '../western-front/wave-model.mjs';

const seeds=Number(process.argv[2] ?? 500);
if(!Number.isSafeInteger(seeds)||seeds<1||seeds>100000){
  throw new Error('Use a whole number of seeds from 1 to 100000.');
}
const policies=[
  {name:'First throw, road assault',order:'assault',throws:1},
  {name:'Bank a good hand, road assault',order:'assault',throws:2,bank:true},
  {name:'Hold for score, road assault',order:'assault',throws:3},
  {name:'Hold for score, lighter-route sprint',order:'sprint',throws:3}
];

// Approximate future value of each open box. This keeps Chance for a weak hand.
const targets={upper1:2,upper2:5,upper3:8,upper4:11,upper5:14,upper6:17,
  triple:16,quads:13,fullHouse:15,smallStraight:24,largeStraight:25,five:8,chance:22};
function chooseBox(run){
  const scores=waveScores(run),upper=waveUpper(run);
  let best;
  for(const {key} of waveBoxes){
    if(Object.hasOwn(run.boxes,key))continue;
    const points=scores[key],face=key.startsWith('upper')?Number(key.slice(-1)):0;
    const bonus=face&&upper<63&&upper+points>=63?35:0;
    const upperValue=face&&upper<63?Math.min(points,3*face)*0.3:0;
    const value=points-targets[key]+bonus+upperValue;
    if(!best||value>best.value)best={key,value};
  }
  return best;
}

function numberHolds(run){
  const groups=Array.from({length:7},()=>[]);
  run.dice.slice(3).forEach((value,i)=>groups[value].push(i+3));
  const open=key=>!Object.hasOwn(run.boxes,key);
  const candidates=[];
  for(let value=1;value<=6;value++){
    const held=groups[value],count=held.length;
    if(!count)continue;
    const worth=3*count+0.45*value+(open('upper'+value)?0.55*value:0)
      +(open('triple')&&count>=2?1:0)+(open('five')&&count>=3?1.5:0);
    candidates.push({held,worth});
  }
  if(open('largeStraight')||open('smallStraight')){
    for(const start of [1,2]){
      const held=groups.slice(start,start+5).filter(g=>g.length).map(g=>g[0]);
      const straightValue=[0,2,2,9,15,24][held.length];
      candidates.push({held,worth:straightValue-(open('largeStraight')?0:2)});
    }
  }
  const pairs=groups.filter(g=>g.length>=2);
  if(open('fullHouse')&&pairs.length===2){
    const held=pairs.flat();
    candidates.push({held,worth:held.length===5?23:14});
  }
  candidates.sort((a,b)=>b.worth-a.worth);
  return new Set(candidates[0].held);
}

function prepareReroll(run,order){
  const keep=numberHolds(run);
  const faces=run.dice.slice(0,3);
  const person=faces.findIndex(f=>f==='recruit'||f==='scout');
  const gun=faces.findIndex(f=>f==='pistol'||f==='carbine');
  if(person>=0)keep.add(person);
  if(person>=0&&gun>=0)keep.add(gun);
  const preferred=order==='sprint'?['advance','scout']:['rally','carbine'];
  faces.forEach((f,i)=>{if(preferred.includes(f))keep.add(i);});
  if(keep.size===run.dice.length)return false;
  run.held.forEach((held,i)=>{if(held!==keep.has(i))assert(waveHold(run,i));});
  return true;
}

function play(seed,policy){
  const run=waveNew(seed);
  const fire=route=>run.posts.filter(p=>p.route===route).reduce((n,p)=>n+waveFire(p),0);
  const route=policy.order==='sprint'&&fire('ridge')<fire('road')?'ridge':'road';
  assert(waveSetPlan(run,route,policy.order));
  let sections=0;
  while(run.phase==='play'){
    const sent=waveRoll(run);
    assert(sent);
    sections+=sent.sections;
    if(run.phase!=='play')break;
    const choice=chooseBox(run);
    if(run.rolls<policy.throws && !(policy.bank&&choice.value>=10)
      && prepareReroll(run,policy.order))continue;
    const filed=waveFile(run,choice.key);
    assert(filed);
    sections+=filed.sections;
  }
  const reachedFinal=run.phase==='final';
  if(reachedFinal){
    assert.equal(run.hand,13);
    assert.equal(Object.keys(run.boxes).length,13);
    assert.equal(sections,39);
    assert(waveFinal(run));
    assert.equal(waveFinal(run),false);
  }
  assert(['won','lost'].includes(run.phase));
  return {won:run.phase==='won',reachedFinal,score:waveTotal(run)};
}

function median(values){
  if(!values.length)return null;
  values.sort((a,b)=>a-b);
  const mid=Math.floor(values.length/2);
  return values.length%2?values[mid]:(values[mid-1]+values[mid])/2;
}
for(const policy of policies){
  let wins=0,finalWins=0;
  const fullCards=[];
  for(let i=1;i<=seeds;i++){
    const result=play(Math.imul(i,2654435761)>>>0,policy);
    wins+=Number(result.won);
    if(result.reachedFinal){
      fullCards.push(result.score);
      finalWins+=Number(result.won);
    }
  }
  console.log(JSON.stringify({policy:policy.name,seeds,wins,earlyWins:wins-finalWins,
    reachedFinal:fullCards.length,finalWins,medianFullCardScore:median(fullCards)}));
}
