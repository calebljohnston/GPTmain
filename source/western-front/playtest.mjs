import {supportRoles,pushInfo,atFork} from './campaign.mjs';
import {freshHQ,start,legal,preview,resolve,buy,buyReason,march} from './rules.mjs';

export function plans(r){
  const result=[];
  function visit(p){
    result.push(p);
    for(let i=0;i<r.b.hand.length;i++){const q=[...p,i];if(legal(r,q))visit(q);}
  }
  visit([]);return result;
}
function dice(seed){let x=seed||1;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}
function value(r,style,a){
  const b=r.b,d=(b.def-a.def)/b.defense,g=(a.endGround-b.ground)/b.target;
  const attack=style==='rifle'?d*22+g*3:style==='scout'?g*22+d*3:Math.max((b.defense-a.def)/b.defense,a.endGround/b.target)*22+.55*(d+g);
  const fit=style==='rifle'?Number(a.gear==='m1')*1.7:style==='scout'?Number(a.gear==='boots')*1.7:0;
  return (a.win?90:0)-(a.defeat?120:0)+(a.endTroops-r.troops)*(style==='adaptive'?3.1:1.3)+attack+fit+
    (b.turn===1&&a.gear?1:0)+a.extra*.3+(a.bank?1.1:0)+(a.officer==='captured'?6:0)+(r.contract&&!b.contractMet&&a.earnsContract?4:0);
}
export function decide(r,style,roll){
  let options=plans(r);
  if(style==='random'){
    const plays=options.filter(p=>p.length);
    return {plan:plays[Math.floor(roll()*plays.length)]||[],push:!!r.field&&roll()<.3};
  }
  if(style==='learning'){
    const plays=options.filter(p=>p.length);
    options=[[],...Array.from({length:8},()=>plays[Math.floor(roll()*plays.length)]||[])];
  }
  const ranked=options.map(plan=>{
    const a=preview(r,plan);
    return {plan,push:false,score:value(r,style,a)-plan.length*.012+(a.win?0:roll()*.08)};
  }).sort((a,b)=>b.score-a.score);
  let best=ranked[0];
  if(r.field){
    for(const option of ranked.slice(0,4)){
      const risk=pushInfo(r,option.plan);if(!risk)continue;
      const good=preview(r,option.plan,1),bad=preview(r,option.plan,-1),q=risk.odds/100;
      const score=q*value(r,style,good)+(1-q)*value(r,style,bad)-.4-option.plan.length*.012;
      if(score>best.score)best={plan:option.plan,push:true,score};
    }
  }
  return best;
}
export function choose(r,style,roll){return decide(r,style,roll).plan;}
const purchasePlans={
  specialize:{mod:10,rank:6,heal:7,rations:5,contract:2,trim:3,card:2},
  recruit:{card:9,contract:8,mod:5,rank:3,heal:7,rations:5,trim:0},
  streamline:{trim:10,rank:8,mod:7,heal:8,rations:5,contract:2,card:1},
  sustain:{heal:14,rations:10,rank:7,mod:5,trim:3,card:2,contract:1},
  personnel:{card:5,contract:3,mod:5,rank:5,heal:8,rations:5,trim:1},
  contracts:{contract:14,mod:7,card:6,rank:4,trim:2,heal:7,rations:4}
};
export const purchaseStyles=Object.keys(purchasePlans);
function shop(r,style,roll){
  for(let j=0;j<4;j++){
    const options=r.offers.map((o,i)=>{
      let remove=style==='scout'?'rifle':style==='rifle'?'scout':'mark';
      if(style==='streamline')remove=['scout','brace','move','boots','smoke'].find(id=>r.deck.includes(id))||r.deck[0];
      let swap;
      if(o.kind==='card'&&['recruit','contracts','specialize','streamline'].includes(style)){
        const pick=r.b.squad==='scout'?['rifle','volley','brace','m1']:['move','scout','boots','brace'];
        swap=pick.find(id=>id!==o.id&&r.deck.includes(id)&&!r.field.mods[id]);
      }
      if(buyReason(r,i,o.kind==='trim'?remove:undefined))return null;
      let value=-1;
      if(purchasePlans[style]){
        value=purchasePlans[style][o.kind];
        if(o.kind==='heal'||o.kind==='rations')value=r.max-r.troops<(o.kind==='heal'?4:2)?-2:value+(r.troops<9?9:0);
        if(o.kind==='trim'&&r.deck.length<=7)value=-2;
        if(o.kind==='card'){
          const fit=['m1','volley','mark','twin','rally','sapper'].includes(o.id);
          if(style==='personnel'){
            const signed=r.field.support||[];
            const newRole=Object.hasOwn(supportRoles,o.id)&&!signed.includes(o.id);
            if(newRole)value=13;
            else if(signed.includes('scout')&&['move','smoke','boots'].includes(o.id))value=7;
            else if(signed.includes('rifle')&&['m1','volley'].includes(o.id))value=7;
            else value=1;
          }
          if(style==='recruit')value=fit&&r.deck.filter(id=>id===o.id).length<3?9:2;
          if(style==='contracts')value=fit?7:2;
          if(r.deck.length>13&&!swap)value-=3;
        }
        if(style==='personnel'&&o.kind==='heal'&&r.troops<r.max*.45)value=17;
        if(style==='contracts'&&o.kind==='contract'&&r.troops<9)value=0;
        if(style==='recruit'&&o.kind==='heal'&&r.troops<r.max/2)value+=5;
      }else if(style==='random')value=roll()*9-2;
      else if(o.kind==='mod'){
        const fav=style==='scout'?['guide','slip','follow']:style==='rifle'?['range','pivot','screen']:['guide','aid','follow','screen','slip'];
        value=fav.includes(o.mod)?7.5:3;
      }
      else if(o.kind==='heal'||o.kind==='rations')value=r.max-r.troops>=(o.kind==='heal'?4:2)?(r.troops<12?18:9)-(o.kind==='rations'?2:0):-1;
      else if(o.kind==='rank'){const fav=style==='scout'?['move','scout','boots','smoke']:style==='rifle'?['m1','rifle','volley','sapper']:['move','volley','m1','sapper','smoke','boots','rifle'];value=fav.includes(o.id)?7:2;}
      else if(o.kind==='card'){
        const fav=style==='scout'?['boots','move','rush','scout']:style==='rifle'?['m1','volley','twin','rifle']:['cable','halftrack','m1','rush','rally'];
        value=fav.includes(o.id)?5:0;
      }else if(o.kind==='trim')value=r.deck.length>8?3:0;
      else if(o.kind==='contract')value=r.troops>r.max*.68?6:0;
      return {i,remove,swap,value:value+roll()*.5};
    }).filter(o=>o&&o.value>1).sort((a,b)=>b.value-a.value);
    if(!options.length||!buy(r,options[0].i,options[0].remove,options[0].swap))break;
  }
}
export function simulate(h,seed,style,sector,routePolicy='adaptive',formation=style==='scout'?'scout':'rifle',shopStyle=style,observe){
  const r=start(h,sector,seed,formation),roll=dice(seed+6737);
  let byGround=0,byHits=0,contracts=0,min=r.max,pushes=0,successes=0;
  while(r.phase==='battle'||r.phase==='shop'){
    if(observe)observe(r);
    if(r.phase==='battle'){
      const choice=decide(r,style,roll);r.b.plan=choice.plan;r.b.push=choice.push;
      const a=resolve(r);if(a.chance){pushes++;if(a.chance.success)successes++;}
      if(a.win){if(a.route==='Ground captured')byGround++;else byHits++;}min=Math.min(min,r.troops);
    }else{
      shop(r,shopStyle,purchasePlans[shopStyle]?dice(seed+7919*(1+r.step)):roll);if(r.contract)contracts++;
      const route=routePolicy==='adaptive'?(r.troops<=r.max-5?'hospital':'depot'):routePolicy;
      march(r,atFork(r)?route:undefined);
    }
  }
  return {r,won:r.won,reason:r.reason||'Victory',byGround,byHits,contracts,legends:r.spoils.length,min,turns:r.turns,pushes,successes,officer:r.field.status,path:r.field.route};
}
export function play(seed,style='adaptive',sector=0,veteran=false){
  const h=freshHQ();h.cleared=[0,1,2,3,4];h.runs=sector?5:0;
  if(veteran)h.ranks={reserve:3,fund:2,radio:1,motor:1,leader:1,drill:1};
  if(veteran)h.regions={[sector]:{level:3,best:9,runs:4}};
  return simulate(h,seed,style,sector);
}
if(typeof process!=='undefined'&&process.argv[1]&&import.meta.url===(await import('node:url')).pathToFileURL(process.argv[1]).href){
  const n=Number(process.argv[2]||100),sectors=(process.argv[3]||'0').split(',').map(Number);
  for(const s of sectors)for(const style of (process.argv[4]||'random,rifle,scout,adaptive').split(',')){
    const v=process.argv[5]==='veteran',runs=Array.from({length:n},(_,i)=>play(Math.imul(i+17,0x9e3779b1)>>>0,style,s,v));
    const wins=runs.filter(x=>x.won===10).length;
    console.log(JSON.stringify({sector:s,style,v,n,wins,mean:+(runs.reduce((a,x)=>a+x.won,0)/n).toFixed(2),byGround:runs.reduce((a,x)=>a+x.byGround,0),byHits:runs.reduce((a,x)=>a+x.byHits,0),legends:runs.reduce((a,x)=>a+x.legends,0),timeouts:runs.filter(x=>x.reason.startsWith('Time')).length}));
  }
}
