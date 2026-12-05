// Fixed v32 dice and opening formation for continuing historical save fixtures.
import {handNew} from '../western-front/hand-combat.mjs';

export function legacyDice(run){
  ['person','weapon','tactic'].forEach((kind,slot)=>{run.dice[slot].kind=kind;});
  return run;
}

export function legacyCompany(seed){
  const run=legacyDice(handNew(seed));
  run.position={name:'Normandy Beach',art:'beach',count:10,armor:18,range:3,hitAt:6,surgeEvery:6};
  run.enemyHP=run.maxEnemyHP=1000;
  run.rankOrigin=36;
  run.armor=run.maxArmor=18;
  run.troops=run.maxTroops=36;
  return run;
}

// Construct the roster format used before the shared health pool. Callers supply
// a health rule so they can exercise different formation sizes and wound patterns.
export function useLegacyRoster(run,healthAt=()=>10){
  run.enemies=Array.from({length:run.position.count},(_,id)=>({id,hp:healthAt(id),maxHp:10}));
  delete run.enemyHP;
  delete run.maxEnemyHP;
  delete run.rankOrigin;
  delete run.regroupGain;
  run.maxTroops=36+2*run.upgrades.recruit;
  run.troops=Math.min(run.maxTroops,run.troops);
  run.target=null;
  return run;
}

// A volley absorbed entirely by armor left the old roster untouched. Keep the
// dice that actually rolled, and express the result using the old strike format.
export function recordLegacyArmorVolley(run,healthAt,wholeUnits=false){
  const p=run.report;
  if(p.damage||!p.armorSpent||p.canFocus)throw Error('Expected an unaimed, armor-only volley');
  useLegacyRoster(run,healthAt);
  p.beforeEnemies=structuredClone(run.enemies);
  p.afterEnemies=structuredClone(run.enemies);
  delete p.beforeEnemyHP;
  delete p.afterEnemyHP;
  delete p.maxEnemyHP;
  p.targetId=null;
  if(wholeUnits){
    p.rolledDamage=Math.floor((p.base+p.numberBonus)*p.multiplier);
    p.armorSpent=p.rolledDamage;
    run.armor=p.endArmor=p.beforeArmor-p.armorSpent;
  }
  p.strikes=[{id:null,enemyId:null,person:p.person,weapon:p.weapon,tactic:p.tactic,
    beforeHP:null,afterHP:null,absorbed:p.armorSpent,pierced:0,damage:0}];
  return run;
}
