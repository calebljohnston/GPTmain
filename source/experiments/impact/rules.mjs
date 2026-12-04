import {startCompany,rollPreview} from '../../western-front/roll-rules.mjs';
import {freshHQ} from '../../western-front/rules.mjs';
import {dieFaces,rollCards} from '../../western-front/roll-catalog.mjs';

export const missions=[
  {name:'River crossing',def:15,ground:7,pressure:7,turns:2,troops:6},
  {name:'Rail junction',def:20,ground:13,pressure:5,turns:3,troops:7},
  {name:'Hill road',def:27,ground:11,pressure:7,turns:3,troops:8}
];
export function stream(seed){
  let s=seed>>>0||1;
  return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296;};
}
export const modes={split:'Two rows',mixed:'Mixed faces',dual:'Numbered symbols'};
const mixedFaces=[
 ['rifle','rifle','sapper','smoke',2,4],['m1','m1','carbine','rifle',2,5],
 ['mark','mark','cache','smoke',2,3],['scout','scout','smoke','carbine',4,6]
];
const printed=[[2,4,6,1,3,5],[6,2,4,3,5,1],[2,5,3,4,6,1],[2,6,3,4,5,1]];
export function newDrill(index,seed,lesson=false,mode='split'){
  const m=missions[index],rand=stream(seed),r=startCompany(freshHQ(),0,seed);
  const s={m,index,r,seed,mode,rand,def:m.def,ground:0,troops:m.troops,turn:1,reroll:true,done:'',
    sides:[0,0,0,0],impact:[0,0,0],held:Array(mode==='split'?7:4).fill(false)};
  drawRow(s,'company');if(mode==='split')drawRow(s,'impact');
  if(lesson){s.sides=mode==='mixed'?[0,4,4,0]:[0,0,3,0];s.impact=[2,2,6];}
  return s;
}
export function faceAt(s,i,side=s.sides[i]){
  if(s.mode==='mixed'){
    const value=mixedFaces[i][side];
    return typeof value==='number'?{id:null,pip:value}:{id:value,pip:0};
  }
  return {id:dieFaces(s.r,i)[side],pip:s.mode==='dual'?printed[i][side]:0};
}
function drawRow(s,row){
  if(row==='company')s.sides=s.sides.map((v,i)=>s.held[i]?v:Math.floor(s.rand()*6));
  else s.impact=s.impact.map((v,i)=>s.held[i+4]?v:1+Math.floor(s.rand()*6));
}
export function rerollRow(s,row){
  if(s.done||!s.reroll||!['company','impact'].includes(row)||(row==='impact'&&s.mode!=='split'))return false;
  const kept=row==='company'?s.held.slice(0,4):s.held.slice(4);
  if(kept.every(Boolean))return false;
  drawRow(s,row);s.reroll=false;return true;
}
export function options(p,nums,mode='split'){
  const add=(key,name,damage,ground,cover,formula)=>({key,name,damage,ground,cover,formula});
  const dual=mode==='dual',armed=p.faces.filter(f=>f.hits>0);
  const high=armed.length?Math.max(0,...(dual?armed.map(f=>f.pip):nums)):0;
  const list=[high?add('high','Add '+high+' damage',high,0,0,'Highest '+(dual?'damaging face':'number')+' adds '+high+' damage'):
    add('high','Company only',0,0,0,nums.length?'No active damage face':'No number rolled')];
  const count=n=>nums.filter(x=>x===n).length;
  const maxCopies=Math.max(0,...nums.map(count));
  for(const f of p.faces){
    const copies=dual?count(f.pip):maxCopies;
    if(copies<2||!(f.hits||f.ground||f.cover))continue;
    const factor=copies>=3?3:2;
    const key=f.id+'-'+factor;
    if(list.some(o=>o.key===key))continue;
    list.push(add(key,rollCards[f.id].name+' ×'+factor,(factor-1)*f.hits,(factor-1)*f.ground,(factor-1)*f.cover,(factor===3?'Triple':'Pair')+' repeats this face’s damage, ground and cover'));
  }
  for(let lo=1;lo<=4;lo++){
    if(![lo,lo+1,lo+2].every(n=>nums.includes(n)))continue;
    let candidates=[p.faces];
    if(dual){
      candidates=[];
      for(const a of p.faces.filter(f=>f.pip===lo))for(const b of p.faces.filter(f=>f.pip===lo+1))for(const c of p.faces.filter(f=>f.pip===lo+2))candidates.push([a,b,c]);
    }
    for(const faces of candidates){
      const g=faces.reduce((n,f)=>n+f.ground,0),c=faces.reduce((n,f)=>n+f.cover,0),key='run-'+g+'-'+c;
      if(!(g||c)||list.some(o=>o.key===key))continue;
      list.push(add(key,'Straight '+lo+'–'+(lo+2),0,g,c,'Doubles '+(dual?'those three faces’':'all faces’')+' ground and cover'));
    }
  }
  return list;
}
export function currentNumbers(s){
  return s.mode==='split'?s.impact:s.sides.map((_,i)=>faceAt(s,i).pip).filter(Boolean);
}
export function readout(s){
  const p=forecast(s),nums=currentNumbers(s);
  return {p,nums,opts:options(p,nums,s.mode)};
}
export function outcome(s,p,opt){
  const d=p.damage;
  const raw=d.base+d.flat+opt.damage;
  const hit=Math.floor(Math.floor(raw*d.called)*d.colors);
  const ground=p.ground+opt.ground,cover=p.cover+opt.cover;
  const def=Math.max(0,s.def-hit),distance=Math.min(s.m.ground,s.ground+ground);
  const win=!def||distance===s.m.ground,loss=win?0:Math.min(s.troops,Math.max(0,s.m.pressure-cover));
  const troops=s.troops-loss,fail=!win&&(troops===0||s.turn===s.m.turns);
  return {hit,ground,cover,def,distance,loss,troops,win,fail,raw};
}
export function forecast(s){
  const symbols=s.sides.map((_,i)=>faceAt(s,i)).filter(f=>f.id);
  const p=rollPreview(s.r,symbols.map(f=>f.id),null);
  p.faces.forEach((f,i)=>{f.pip=symbols[i].pip;});
  return p;
}
export function scoreTurn(s,key){
  if(s.done)return null;
  const {p,opts}=readout(s),choice=opts.find(o=>o.key===key);
  if(!choice)return null;
  const result=outcome(s,p,choice);s.def=result.def;s.ground=result.distance;s.troops=result.troops;
  if(result.win)s.done=result.def===0?'Defenses broken':'Ground secured';
  else if(result.fail)s.done=s.troops===0?'Company lost':'Time ran out';
  else{s.turn++;s.held.fill(false);s.reroll=true;drawRow(s,'company');if(s.mode==='split')drawRow(s,'impact');}
  return {...result,choice};
}
