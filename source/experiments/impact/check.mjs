import assert from 'node:assert/strict';
import {newDrill,currentNumbers,options,forecast,outcome,scoreTurn,rerollRow,stream,modes,readout} from './rules.mjs';
const none={damage:0,ground:0,cover:0};
const results={};
for(const mode of Object.keys(modes)){
 const s=newDrill(0,18,true,mode);
 assert.equal(scoreTurn(s,'typo'),null);
 if(mode!=='mixed'){
   const {p,opts}=readout(s);
   assert.equal(outcome(s,p,opts[0]).hit,13);
   assert.ok(outcome(s,p,opts.find(o=>o.key==='scout-2')).win);
   assert.ok(scoreTurn(s,'scout-2').win);assert.equal(scoreTurn(s,'high'),null);
 }
 const r=newDrill(2,392,false,mode);r.held[0]=true;
 const prior=[...r.sides],numbers=[...r.impact];assert.ok(rerollRow(r,'company'));
 assert.equal(r.sides[0],prior[0]);assert.deepEqual(r.impact,numbers);assert.equal(rerollRow(r,'company'),false);
 if(mode!=='split')assert.equal(rerollRow(newDrill(0,7,false,mode),'impact'),false);
}
const split=newDrill(0,1);const prior=[...split.sides],pip=split.impact[1];split.held[5]=true;
assert.ok(rerollRow(split,'impact'));assert.deepEqual(split.sides,prior);assert.equal(split.impact[1],pip);
const mixed=newDrill(0,1,false,'mixed');mixed.sides.fill(4);assert.equal(forecast(mixed).faces.length,0);
assert.deepEqual(readout(mixed).opts.map(o=>o.damage),[0]);
const stack=newDrill(0,9,false,'split');stack.sides=[0,0,0,0];stack.impact=[2,2,6];
assert.equal(outcome(stack,forecast(stack),readout(stack).opts.find(o=>o.key==='m1-2')).hit,24);
const dual=newDrill(0,18,true,'dual');assert.ok(!readout(dual).opts.some(o=>o.key==='m1-2'));
const nums=new Map();
for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
 const n=[a,b,c].sort((x,y)=>x-y),k=n.join(',');if(!nums.has(k))nums.set(k,{n,w:0});nums.get(k).w++;
}
for(const mode of Object.keys(modes)){
 const tally={hands:0,pattern:0,blank:0,groupOnly:0,additionalWin:0,anyWin:0,highWin:0,normalWin:0,safer:0};
 for(let index=0;index<3;index++){
   const s=newDrill(index,91,false,mode);
   for(let i=0;i<1296;i++){
     s.sides=[0,1,2,3].map(j=>Math.floor(i/6**j)%6);
     const p=forecast(s),base=outcome(s,p,none),cases=mode==='split'?nums.values():[{n:currentNumbers(s),w:1}];
     for(const {n,w} of cases){
       const o=options(p,n,mode),all=o.map(a=>outcome(s,p,a)),hi=all[0],won=all.some(r=>r.win);
       tally.hands+=w;tally.pattern+=w*(o.length>1);tally.blank+=w*(!p.faces.length);
       tally.groupOnly+=w*(!n.length);tally.normalWin+=w*base.win;tally.highWin+=w*hi.win;tally.anyWin+=w*won;
       tally.additionalWin+=w*(won&&!hi.win);tally.safer+=w*(!hi.win&&all.some(r=>!r.win&&r.loss<hi.loss));
     }
   }
 }
 const pct=Object.fromEntries(Object.entries(tally).filter(([k])=>k!=='hands').map(([k,v])=>[k,+(100*v/tally.hands).toFixed(1)]));
 results[mode]={openings:tally.hands,pct};
}
function utility(s,r){
 if(r.win)return 100+r.troops*.1;
 if(r.fail)return -100;
 return 22*Math.max(1-r.def/s.m.def,r.distance/s.m.ground)+1.2*r.troops;
}
function pick(s){
 const {p,opts}=readout(s);return opts.map(o=>({key:o.key,v:utility(s,outcome(s,p,o))})).reduce((a,b)=>a.v>=b.v?a:b);
}
// Matched short drills, estimated outcomes for each hold mask. Sampling uses a separate random stream.
for(const mode of Object.keys(modes)){
 const tally={drills:0,wins:0,plays:0,patternChosen:0,bank:0,impact:0,company:0};
 for(let i=0;i<240;i++){
   const seed=Math.imul(i+4,0x9e3779b1)>>>0,s=newDrill(i%3,seed,false,mode),random=stream(seed^0x7654321);tally.drills++;
   while(!s.done){
     const start=pick(s);let v=start.v+.5,plan=null;
     const ghost={...s};
     if(start.v<100)for(const row of mode==='split'?['company','impact']:['company']){
       const company=row==='company',len=company?4:3,key=company?'sides':'impact',original=s[key];
       const draws=Array.from({length:20},()=>Array.from({length:len},()=>Math.floor(random()*6)+(company?0:1)));
       for(let mask=0;mask<(1<<len)-1;mask++){
         let total=0;for(const draw of draws){
           ghost[key]=draw.map((val,j)=>mask&(1<<j)?original[j]:val);
           total+=pick(ghost).v;
         }
         const mean=total/draws.length;if(mean>v){v=mean;plan={row,mask};}
       }
       ghost[key]=original;
     }
     if(plan){tally[plan.row]++;let begin=plan.row==='impact'?4:0,len=plan.row==='impact'?3:4;
       for(let j=0;j<len;j++)s.held[begin+j]=!!(plan.mask&(1<<j));rerollRow(s,plan.row);
     }else tally.bank++;
     const best=pick(s);tally.patternChosen+=best.key!=='high';tally.plays++;
     tally.wins+=scoreTurn(s,best.key).win;
   }
 }
 results[mode].sim=tally;console.log(mode,JSON.stringify(results[mode]));
}
