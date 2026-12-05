// Fixed v32 dice and opening formation for continuing historical save fixtures.
import {handNew} from '../western-front/hand-combat.mjs';

export function legacyDice(run){
  ['person','weapon','tactic'].forEach((kind,slot)=>{run.dice[slot].kind=kind;});
  return run;
}

export function legacyCompany(seed){
  const run=legacyDice(handNew(seed));
  run.position={name:'Normandy Beach',art:'beach',count:10,armor:18,range:3,hitAt:6,surgeEvery:6};
  run.enemies=Array.from({length:10},(_,id)=>({id,hp:10,maxHp:10}));
  run.armor=run.maxArmor=18;
  run.troops=run.maxTroops=36;
  return run;
}
