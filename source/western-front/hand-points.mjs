// Combat and saved receipts use whole damage units. Display each unit as 100 points.
const handPointScale=100;
const handPointNumbers=new Intl.NumberFormat('en-US');
export function handPoints(units){
  return handPointNumbers.format(units*handPointScale);
}
function handPointProduct(p){
  return '('+handPoints(p.base)+' + '+handPoints(p.numberBonus)+') × '+p.multiplier;
}
export function handPointEquation(p){
  const raw=(p.base+p.numberBonus)*p.multiplier;
  return handPointProduct(p)+(raw===p.rolledDamage?' = ':' → ')+handPoints(p.rolledDamage);
}
export function handPointFormula(p){
  const raw=(p.base+p.numberBonus)*p.multiplier;
  const result=handPointProduct(p)+' = '+handPoints(raw);
  return raw===p.rolledDamage?result+' damage':result+', rounded down to '+handPoints(p.rolledDamage)+' damage';
}
