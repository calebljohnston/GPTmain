import {rollCards} from './roll-catalog.mjs';

// Number effects are alternatives. They copy the printed effects of a live symbol,
// before company-wide damage multipliers and enemy protection.
export function numberEffects(faces){
  const numbers=faces.filter(f=>f.family==='number').map(f=>rollCards[f.id].pip);
  if(!numbers.length)return [];
  const high=Math.max(...numbers);
  const canDamage=faces.some(f=>f.hits>0);
  const choices=[{key:'high',name:canDamage?'High '+high+' · +'+high+' damage':'No damage to boost',hits:canDamage?high:0,ground:0,cover:0}];
  const repeats=Math.min(3,Math.max(...numbers.map(n=>numbers.filter(v=>v===n).length)));
  if(repeats>=2){
    for(const f of faces){
      if(!(f.hits||f.cover||f.ground)||choices.some(o=>o.key===f.id))continue;
      const extra=repeats-1;
      choices.push({key:f.id,name:(repeats===3?'Triple':'Pair')+' · '+f.name+' ×'+repeats,hits:f.hits*extra,ground:f.ground*extra,cover:f.cover*extra});
    }
  }
  if(numbers.some(n=>numbers.includes(n+1)&&numbers.includes(n+2))){
    const ground=faces.reduce((n,f)=>n+f.ground,0),cover=faces.reduce((n,f)=>n+f.cover,0);
    if(ground||cover)choices.push({key:'straight',name:'Straight · ground & cover ×2',hits:0,ground,cover});
  }
  return choices;
}
