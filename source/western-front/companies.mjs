import {rollCards,issuedDice,dieFaces,baseSides} from './roll-catalog.mjs';

export const companies={
  infantry:{name:'Infantry company',art:'rifle',bonus:'Supporting fire',rule:'Two troops with a crewed weapon add 1 damage. Crew two weapons to add 4 instead.',bases:issuedDice},
  patrol:{name:'Scout patrol',art:'scout',bonus:'Trailblazers',rule:'Roll Scouts with a number for +3 ground. Matching numbers raise it to +5.',bases:['recon','signals','arms','recon','works']},
  aid:{name:'Aid convoy',art:'medic',bonus:'First aid',rule:'Play the first roll with 2 cover to recover 1 troop. A medic raises it to 2.',bases:['works','line','arms','support','signals']}
};
export function viableCompany(bases){
  return bases.some(id=>baseSides(id,true).some(face=>rollCards[face].family==='troop'));
}
export function companyBonus(r,faces,totals){
  if(!r.company)return null;
  let hits=0,ground=0,heal=0;
  if(r.company==='infantry'&&faces.some(f=>f.crew)&&faces.filter(f=>f.family==='troop').length>=2){
    hits=faces.filter(f=>f.crew).length>=2?4:1;
  }
  if(r.company==='patrol'&&faces.some(f=>f.id==='scout')){
    const numbers=faces.filter(f=>f.family==='number').map(f=>f.id);
    if(numbers.length)ground=new Set(numbers).size<numbers.length?5:3;
  }
  if(r.company==='aid'&&r.b.rollNumber===1&&totals.cover>=2){
    const missing=Math.max(0,r.max-r.troops-faces.reduce((s,f)=>s+f.heal,0));
    heal=Math.min(missing,faces.some(f=>f.id==='medic')?2:1);
  }
  if(!hits&&!ground&&!heal)return null;
  const name=companies[r.company].bonus;
  const text=hits?'+'+hits+' damage':ground?'+'+ground+' ground':'Recover '+heal+(heal===1?' troop':' troops');
  return {name,text,hits,ground,heal};
}

// A full roll is a Cartesian product of the six physical sides on each die.
// Keep only unmatched number sets. One minus the surviving weight is the pair probability.
export function openingPairOdds(deck){
  let states=new Map([[0,1]]);
  for(let i=0;i<deck.length;i+=6){
    const next=new Map();
    for(const [mask,weight] of states){
      for(const id of deck.slice(i,i+6)){
        const pip=rollCards[id].pip,bit=pip?1<<(pip-1):0;
        if(bit&mask)continue;
        const key=mask|bit;next.set(key,(next.get(key)||0)+weight);
      }
    }
    states=next;
  }
  return Math.round(100*(1-[...states.values()].reduce((a,b)=>a+b,0)/6**(deck.length/6)));
}
export function holdOdds(r){
  if(!r.bases||!r.b.rollsLeft||!r.b.held.some(Boolean)||r.b.held.every(Boolean))return '';
  const held=r.b.slots.filter((_,i)=>r.b.held[i]),pip=held.find(id=>rollCards[id].pip);
  const needCrew=held.some(id=>rollCards[id].family==='weapon')&&!held.some(id=>rollCards[id].family==='troop');
  if(!needCrew&&(!pip||held.filter(id=>id===pip).length>1))return '';
  const misses=r.b.held.reduce((acc,h,i)=>{
    if(h)return acc;
    const count=dieFaces(r,i).filter(id=>needCrew?rollCards[id].family==='troop':id===pip).length;
    return acc*(1-count/6);
  },1);
  return Math.round(100*(1-misses))+'% for '+(needCrew?'a troop':'another '+rollCards[pip].pip);
}
export function nextDifferentSide(r,i){
  if(!r.company||r.phase!=='battle'||!Number.isInteger(i)||i<0||i>=r.width)return null;
  const faces=dieFaces(r,i),side=r.b.sides[i];
  for(let offset=1;offset<6;offset++){
    const next=(side+offset)%6;
    if(faces[next]!==faces[side])return {side:next,id:faces[next]};
  }
  return null;
}
export function turnDie(r,i){
  const next=nextDifferentSide(r,i);
  if(!next||r.b.turned||r.supply<2)return false;
  delete r.b.order;
  r.supply-=2;r.b.turned=true;r.b.sides[i]=next.side;r.b.slots[i]=next.id;
  if(r.b.prefer===i&&rollCards[next.id].family!=='weapon')r.b.prefer=null;
  r.b.held[i]=true;r.b.power='high';return true;
}
