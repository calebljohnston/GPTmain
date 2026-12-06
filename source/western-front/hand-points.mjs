// Saved damage units and HP keep their historical scale. The simulation exchanges
// whole displayed points, including increments of one tenth of a saved unit.
const handPointScale=10;
const handPointNumbers=new Intl.NumberFormat('en-US');
export const handToPoints=units=>units*handPointScale;
export const handToUnits=points=>points/handPointScale;
export function handPoints(units){
  return handPointNumbers.format(handToPoints(units));
}
function handPointProduct(p){
  return '('+handPoints(p.base)+' + '+handPoints(p.numberBonus)+') × '+p.multiplier;
}
export function handPointEquation(p){
  const raw=(p.base+p.numberBonus)*p.multiplier;
  if(p.cardStrike)return handPointProduct(p)+(p.boonPoints?' + '+p.boonPoints+' '+p.boonName:'')+
    ' + '+p.cardStrike.damagePoints+' support → '+handPoints(p.rolledDamage);
  if(p.boonPoints)return handPointProduct(p)+' + '+p.boonPoints+' '+p.boonName+' → '+handPoints(p.rolledDamage);
  return handPointProduct(p)+(raw===p.rolledDamage?' = ':' → ')+handPoints(p.rolledDamage);
}
export function handPointFormula(p){
  const raw=(p.base+p.numberBonus)*p.multiplier;
  if(p.boonPoints||p.cardStrike)return handPointEquation(p)+' damage';
  const result=handPointProduct(p)+' = '+handPoints(raw);
  return raw===p.rolledDamage?result+' damage':result+', rounded down to '+handPoints(p.rolledDamage)+' damage';
}
