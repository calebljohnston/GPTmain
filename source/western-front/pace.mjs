// Matched fresh, arriving and locally trained companies. No policy can inspect the next roll.
import {freshHQ,train,settle} from './rules.mjs';
import {trainRegion} from './campaign.mjs';
import {simulate} from './playtest.mjs';
const [mode='cohort',count='120',sectorList='0,1,2,3,4',stageList='entry,trained',styleList='rifle,scout,adaptive',offset='0']=process.argv.slice(2);
const n=Number(count),styles=styleList.split(',');
const seedAt=(i,salt)=>Math.imul(239+Number(offset)+i,0x9e3779b1)^Math.imul(331+salt,0x85ebca6b);
function cohort(s,stage){
  const h=freshHQ();h.cleared=Array.from({length:s},(_,i)=>i);h.runs=s*5;
  if(s===1)h.ranks={reserve:2,fund:1,radio:1};
  if(s===2)h.ranks={reserve:3,fund:1,radio:1,motor:1,drill:1};
  if(s>=3)h.ranks={reserve:3,fund:2,radio:1,motor:1,leader:1,drill:1};
  if(stage==='first-upgrade'||stage==='trained'){
    h.runs+=stage==='trained'?5:1;
    h.regions={[s]:{level:stage==='trained'?3:1,best:8,runs:3}};
  }
  return h;
}
const quantile=(rows,q)=>[...rows].sort((a,b)=>a-b)[Math.floor((rows.length-1)*q)];
if(mode==='cohort'){
  for(const s of sectorList.split(',').map(Number))for(const stage of stageList.split(',')){
    let wins=0,boss=0,fork=0,early=0,push=0,lucky=0;const cleared=[],perStyle={};
    for(const style of styles){
      let w=0;
      for(let i=0;i<n;i++){
        const x=simulate(cohort(s,stage),seedAt(i,s),style,s);
        cleared.push(x.won);w+=Number(x.won===10);boss+=Number(x.won>=9);fork+=Number(x.won>=5);early+=Number(x.won>=3);
        push+=x.pushes;lucky+=x.successes;
      }
      wins+=w;perStyle[style]=w;
    }
    console.log(JSON.stringify({s,stage,n:cleared.length,wins,boss,fork,early,median:quantile(cleared,.5),push,lucky,perStyle}));
  }
}else if(mode==='journey'){
  const groups=Array.from({length:5},()=>[]);
  for(let i=0;i<n;i++){
    const h=freshHQ(),style=styles[i%styles.length];let serial=0;
    for(let s=0;s<5;s++){
      let attempt=0,won=false;
      while(!won&&attempt<30){
        attempt++;const x=simulate(h,seedAt(i,serial++),style,s);settle(h,x.r);won=x.won===10;
        if(!won)trainRegion(h,s);
        for(const id of ['reserve','fund','drill','motor','radio','leader'])train(h,id);
      }
      groups[s].push(won?attempt:31);if(!won)break;
    }
  }
  for(const [s,a] of groups.entries())console.log(JSON.stringify({s,arrived:a.length,first:a.filter(x=>x===1).length,median:quantile(a,.5),p90:quantile(a,.9),unresolved:a.filter(x=>x===31).length}));
}
