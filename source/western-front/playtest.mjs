import {freshHQ,start,legal,preview,resolve,buy,buyReason,march} from './rules.mjs';
import {cards} from './content.mjs';

export function plans(r){
  const result=[];
  function visit(p){
    result.push(p);
    for(let i=0;i<r.b.hand.length;i++){const q=[...p,i];if(legal(r,q))visit(q);}
  }
  visit([]);return result;
}
function dice(seed){let x=seed||1;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}
export function choose(r,style,roll){
  const all=plans(r);
  if(style==='random'){const full=all.filter(p=>p.length>=2);return full[Math.floor(roll()*full.length)]||[];}
  let best=-Infinity,winner=[];
  const b=r.b;
  for(const p of all){
    const a=preview(r,p),d=(b.def-a.def)/b.defense,g=(a.endGround-b.ground)/b.target;
    const offensive=style==='rifle'?d*22+g*3:style==='scout'?g*22+d*3:Math.max((b.defense-a.def)/b.defense,a.endGround/b.target)*22+.55*(d+g);
    const intent=style==='rifle'?Number(a.gear==='m1')*1.7:style==='scout'?Number(a.gear==='boots')*1.7:0;
    const gearBenefit=b.turn===1&&a.gear?(a.gear==='m1'||a.gear==='boots'?1.25:.65):0;
    const score=(a.win?1000:0)-(a.defeat?1000:0)+(a.endTroops-r.troops)*(style==='adaptive'?3.1:1.3)+offensive+intent+gearBenefit+a.extra*.3+(a.bank?1.1:0)+(r.contract&&!b.contractMet&&a.earnsContract?4:0)+(a.win?0:roll()*.08)-p.length*.012;
    if(score>best){best=score;winner=p;}
  }
  return winner;
}
function shop(r,style,roll){
  for(let j=0;j<4;j++){
    const options=r.offers.map((o,i)=>{
      const remove=style==='scout'?'rifle':style==='rifle'?'scout':'mark';
      if(buyReason(r,i,o.kind==='trim'?remove:undefined))return null;
      let value=-1;
      if(style==='random')value=roll()*9-2;
      else if(o.kind==='heal'||o.kind==='rations')value=r.max-r.troops>=(o.kind==='heal'?4:2)?(r.troops<12?18:9)-(o.kind==='rations'?2:0):-1;
      else if(o.kind==='rank'){const fav=style==='scout'?['move','scout','boots','smoke']:style==='rifle'?['m1','rifle','volley','sapper']:['move','volley','m1','sapper','smoke','boots','rifle'];value=fav.includes(o.id)?7:2;}
      else if(o.kind==='card'){
        const fav=style==='scout'?['boots','move','rush','scout']:style==='rifle'?['m1','volley','twin','rifle']:['cable','halftrack','m1','rush','rally'];
        value=fav.includes(o.id)?5:0;
      }else if(o.kind==='trim')value=r.deck.length>8?3:0;
      else if(o.kind==='contract')value=r.troops>r.max*.68?6:0;
      return {i,remove,value:value+roll()*.5};
    }).filter(o=>o&&o.value>1).sort((a,b)=>b.value-a.value);
    if(!options.length||!buy(r,options[0].i,options[0].remove))break;
  }
}
export function play(seed,style='adaptive',sector=0,veteran=false){
  const h=freshHQ();h.cleared=[0,1,2,3,4];h.runs=1;
  if(veteran)h.ranks={reserve:3,fund:2,radio:1,motor:1,leader:1,drill:1};
  const r=start(h,sector,seed,style==='scout'?'scout':'rifle'),roll=dice(seed+6737);let byGround=0,byHits=0,contracts=0,min=r.max;
  while(r.phase==='battle'||r.phase==='shop'){
    if(r.phase==='battle'){r.b.plan=choose(r,style,roll);const a=resolve(r);if(a.win){if(a.route==='Ground captured')byGround++;else byHits++;}min=Math.min(min,r.troops);}
    else{shop(r,style,roll);if(r.contract)contracts++;march(r);}
  }
  return {won:r.won,reason:r.reason||'Victory',byGround,byHits,contracts,legends:r.spoils.length,min,turns:r.turns};
}
if(typeof process!=='undefined'&&process.argv[1]&&import.meta.url===(await import('node:url')).pathToFileURL(process.argv[1]).href){
  const n=Number(process.argv[2]||100),sectors=(process.argv[3]||'0').split(',').map(Number);
  for(const s of sectors)for(const style of (process.argv[4]||'random,rifle,scout,adaptive').split(',')){
    const v=process.argv[5]==='veteran',runs=Array.from({length:n},(_,i)=>play(Math.imul(i+17,0x9e3779b1)>>>0,style,s,v));
    const wins=runs.filter(x=>x.won===10).length;
    console.log(JSON.stringify({sector:s,style,v,n,wins,mean:+(runs.reduce((a,x)=>a+x.won,0)/n).toFixed(2),byGround:runs.reduce((a,x)=>a+x.byGround,0),byHits:runs.reduce((a,x)=>a+x.byHits,0),legends:runs.reduce((a,x)=>a+x.legends,0),timeouts:runs.filter(x=>x.reason.startsWith('Time')).length}));
  }
}
