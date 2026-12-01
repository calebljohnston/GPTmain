import {simulateCompany} from './company-policy.mjs';
for(const policy of ['left','damage','pairs']){
  const runs=Array.from({length:120},(_,i)=>simulateCompany(i*7919+13,policy));
  const sorted=runs.map(r=>r.s.cleared).sort((a,b)=>a-b),mean=k=>(runs.reduce((n,r)=>n+r.s[k],0)/runs.length).toFixed(1);
  console.log(JSON.stringify({policy,n:runs.length,min:sorted[0],median:sorted[60],max:sorted.at(-1),meanSectors:mean('cleared'),
    first:runs.filter(r=>r.s.cleared>0).length,zero:runs.filter(r=>r.s.phase==='lost'&&r.s.troops===0).length,
    meanCards:mean('cardsPlayed'),meanBlocked:mean('blocked'),meanCriticals:mean('criticalHits')}));
}
