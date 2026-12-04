import {rollCards,dieFaces} from './roll-catalog.mjs';

export const fieldGear={
  rangefinder:{name:'Rangefinder',art:'glasses',axis:'hits',amount:3,bonus:'+3 damage',
    effect:'1 number + crewed weapon → +3 damage',rule:'Play exactly one number with a troop and a weapon to add 3 damage before multipliers.'},
  compass:{name:'March compass',art:'map',axis:'ground',amount:3,bonus:'+3 ground',
    effect:'Troop + 2 different numbers → +3 ground',rule:'Play a troop with at least two different numbers to add 3 ground.'},
  signalFlags:{name:'Signal flags',art:'flag',axis:'cover',amount:2,bonus:'+2 cover',
    effect:'2 different troops → +2 cover',rule:'Play two different troop types to add 2 cover. Each cover prevents one troop loss.'}
};

export function gearMatches(gear,slots){
  let firstTroop,firstNumber,numbers=0,differentNumbers=false,weapon=false;
  for(const id of slots){
    const c=rollCards[id];
    if(c.family==='troop'){
      if(gear==='signalFlags'&&firstTroop&&firstTroop!==id)return true;
      firstTroop=id;
    }else if(c.family==='number'){
      if(firstNumber&&firstNumber!==id)differentNumbers=true;
      firstNumber=id;numbers++;
    }else if(c.family==='weapon')weapon=true;
  }
  if(gear==='rangefinder')return !!firstTroop&&weapon&&numbers===1;
  if(gear==='compass')return !!firstTroop&&differentNumbers;
  return false;
}

// Count physical sides, including repeated faces. Stock generation only needs
// the first possible roll. The shop's printed percentage uses every outcome.
function matchingGearRolls(r,gear,firstOnly){
  const slots=[],dice=r.bases.map((_,i)=>dieFaces(r,i));
  function count(die){
    if(die===dice.length)return Number(gearMatches(gear,slots));
    let total=0;
    for(const id of dice[die]){
      slots[die]=id;
      total+=count(die+1);
      if(firstOnly&&total)return total;
    }
    return total;
  }
  return count(0);
}
export function gearOpeningChance(r,gear){
  return 100*matchingGearRolls(r,gear,false)/6**r.bases.length;
}
export function fieldGearOffer(r){
  if(!r.company||r.step<3||r.step%2===0)return null;
  const ids=Object.keys(fieldGear),start=(r.seed%ids.length+r.sector+(r.step-3)/2)%ids.length;
  for(let i=0;i<ids.length;i++){
    const id=ids[(start+i)%ids.length];
    if(id!==r.fieldGear&&matchingGearRolls(r,id,true))return {kind:'gear',id,price:6};
  }
  return null;
}
