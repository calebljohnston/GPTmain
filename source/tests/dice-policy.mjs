import {duel,gearReason,nextRollCost,jobAt,jobOpen,jobAccepts} from '../dist/js/dicegame.mjs';
import {JOBS} from '../dist/js/dicecontent.mjs';
export function battleAction(s,style){
  const b=s.battle,own=b.mine.flatMap((n,i)=>n?[i]:[]),red=b.enemy.flatMap((n,i)=>n?[i]:[]);
  if(style==='rush'){
    if(own.length&&red.length)return ['attack',[own[0]],red[0]];
    return ['end'];
  }
  const job=JOBS[jobAt(s)];
  if(style==='hunter'&&job.perk&&jobOpen(s)){
    for(const i of own)for(const k of own.filter(k=>k>i)){
      if(jobAccepts(s,[i,k]))return ['job',[i,k]];
    }
    for(const k of [s.plan.squad,...s.plan.kit]){
      for(const i of own){
        if(gearReason(s,k,[i]))continue;
        const old=b.mine[i],extra=Number(s.perks.includes('fitter'));
        const n={turn:7-old,rifle:Math.min(6,old+1+extra),riflekit:Math.min(6,old+2+extra),signal:5+extra}[k];
        if(n&&own.some(j=>j!==i&&(jobAt(s)==='colors'?b.mine[j]===n:Math.min(n,b.mine[j])===1&&Math.max(n,b.mine[j])===6)))return ['gear',k,[i]];
      }
    }
  }
  const moves=[];
  for(const i of own)for(const j of red){
    const single=duel(s,[i],j);
    if(single.win)moves.push({ids:[i],j,score:22+b.enemy[j]-b.mine[i]*.35});
    for(const k of own.filter(k=>k>i)){
      const pair=duel(s,[i,k],j);
      if(pair.win)moves.push({ids:[i,k],j,score:12+b.enemy[j]-(b.mine[i]+b.mine[k])*.26+(s.perks.includes('team')?4:0)});
    }
  }
  moves.sort((a,b)=>b.score-a.score);
  const m=moves[0];
  const spare=own.filter(i=>!m?.ids.includes(i)&&b.mine[i]>=job.need).sort((i,j)=>b.mine[i]-b.mine[j])[0];
  if(jobOpen(s)&&spare!==undefined&&(!red.length||m&&b.left===1))return ['job',[spare]];
  if(m)return ['attack',m.ids,m.j];
  if(red.length){
    for(const k of [s.plan.squad,...s.plan.kit]){
      if(!['rifle','scout','glass','riflekit','signal','jeep','courier','turn','splint','regroup','wait'].includes(k))continue;
      const i=[...own].sort((a,c)=>b.mine[a]-b.mine[c])[0],j=red[0];
      if(k==='turn'&&!(b.mine[i]<4)||k==='splint'&&(!nextRollCost(s).loss||b.shield)||k==='regroup'&&!own.length)continue;
      if(!gearReason(s,k,i===undefined?[]:[i],j))return ['gear',k,i===undefined?[]:[i],j];
    }
  }
  return ['end'];
}

export function chooseOrder(offers,style){
  const keys=offers.map(o=>o.key);
  const preference=style==='rush'?['fight','stay','roll','leave']:
    style==='compact'?['mission','stay','kit-signal','kit-jeep','kit-courier','kit-regroup','kit-restock','kit-wait','kit-splint','supply','reserve','roll','leave']:
    style==='hunter'?['mission','escort','kit-signal','kit-jeep','kit-courier','kit-regroup','kit-restock','kit-wait','kit-splint','supply','reserve','roll','leave']:
    ['fight','stay','kit-signal','kit-jeep','kit-courier','kit-regroup','kit-restock','kit-wait','kit-splint','reserve','supply','roll','leave'];
  return preference.find(k=>keys.includes(k))||keys[0];
}
