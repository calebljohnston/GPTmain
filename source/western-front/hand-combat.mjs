// A company and its opposing line persist between volleys. Only the numeric
// dice hand and its three action dice reset after each exchange.
import {handInit,handReset,handRandom,handDiceValid,handReady,handPattern,handRecipes,handSides,handSidesFor,handIsMixed,handFaces} from './hand-dice.mjs';
import {handSpecialPlan} from './hand-links.mjs';
import {handToPoints,handToUnits,handPointFormula} from './hand-points.mjs';

export const handPositions=[
  {name:'Normandy Beach',art:'beach',count:8,armor:14,range:3,hitAt:5,surgeEvery:6},
  {name:'Hedgerow Lane',art:'pasture',count:8,armor:16,range:4,hitAt:5,surgeEvery:5},
  {name:'River Crossing',art:'crossing',count:8,armor:18,range:4,hitAt:5,surgeEvery:5},
  {name:'Rail Depot',art:'depot',count:9,armor:16,range:5,hitAt:5,surgeEvery:4},
  {name:'The Ridgeline',art:'ridge',count:9,armor:19,range:5,hitAt:5,surgeEvery:4},
  {name:'Hilltop Battery',art:'battery',count:9,armor:21,range:6,hitAt:5,surgeEvery:3}
];
export const handRewards=[
  {id:'recruit',name:'Reinforcements',description:'Raise your troop capacity by 2 and recover 9 troops now.'},
  {id:'training',name:'Weapons drill',description:'Gain +10 base damage on the first and every fourth hand at each position. Stacks.'},
  {id:'scout',name:'Forward scouts',description:'Start future positions with +1 ground and gain +1 cover on the first three hands. Stacks.'},
  {id:'fieldSix',name:'Field modification',description:'Called shot becomes a 6. If the 6 improves your number pattern, it scores. Otherwise, it gives you Aim. One per campaign.',once:true}
];
export const handSpecialties=[
  {id:'hunter',name:'Hunter section',description:'With exactly one Pair and Aim, deal up to 30 extra damage directly to your wounded target before the normal shot. Excess bonus damage is lost.'},
  {id:'support',name:'Support section',description:'During an enemy surge, a Support gun or Field mortar with a Small or Large Straight holds the ground you would otherwise lose.'}
];
export function handCanSpecialize(run){
  return run?.phase==='battle'&&run.specialty==null&&(run.step>0||run.turn>=6);
}
export function handSpecialize(run,id){
  if(!handCanSpecialize(run)||!handSpecialties.some(s=>s.id===id))return false;
  run.specialty=id;
  return true;
}
export const handPipDivisor=17;
export const handRegroup=5;
const handRule=(cue,description)=>({cue,description});
export const handFaceRule={
  rifleman:handRule('Rifle drill','Add 10 base damage with a service rifle or support gun.'),
  scout:handRule('+1 ground','Gain 1 ground before shooting. With a carbine also add 10 base damage.'),
  engineer:handRule('Pierce 20','Up to 20 damage goes directly to enemy HP through shared armor.'),
  medic:handRule('Recover 1','Recover one troop lost in the previous enemy reply.'),
  spotter:handRule('Aim','Choose a specific enemy. By default aim at the most wounded survivor.'),
  veteran:handRule('Finish wounds','Add 10 base damage when any enemy was already wounded before this hand.'),
  rifle:handRule('Range +10','Add 10 base damage on good ground.'),
  carbine:handRule('+1 ground','Take 1 ground. A Scout with this weapon also gains 10 base damage.'),
  marksman:handRule('Aim','Choose a specific enemy. Focused damage stays on that person until they fall.'),
  automatic:handRule('Steady fire','Add 10 base damage with Chance or a single Pair.'),
  bazooka:handRule('Pierce 40','Up to 40 damage goes directly to enemy HP through shared armor.'),
  mortar:handRule('Range +10','Add 10 base damage on good ground or when used by a Spotter.'),
  smoke:handRule('2 cover','Block up to 2 incoming hits this hand. Cover is spent after the reply.'),
  advance:handRule('+2 ground','Gain 2 ground before shooting. Ground carries over into the next hand.'),
  crossfire:handRule('+10 base','Add 10 base damage when at least two enemies remain.'),
  flank:handRule('Flank armor','Gain 1 ground. If this puts you on good ground, all damage bypasses armor.'),
  rally:handRule('Recover 1 · cover 1','Recover one troop lost in the previous enemy reply and block one hit this hand.'),
  precision:handRule('Aim','Choose one enemy to concentrate fire on. By default aim at the weakest survivor.')
};
for(let value=1;value<=6;value++)handFaceRule['pip'+value]=handRule(value+' pips','Counts toward a five-die pattern. Each full '+handPipDivisor+' counted pips adds 10 base damage.');

function handEnter(run,step){
  const p=handPositions[step];
  run.step=step;run.position={...p};run.turn=1;run.phase='battle';run.target=null;
  run.enemies=Array.from({length:p.count},(_,id)=>({id,hp:10,maxHp:10}));
  run.armor=p.armor;run.maxArmor=p.armor;run.ground=Math.min(6,run.upgrades.scout);
  run.report=null;handReset(run);
}
export function handNew(seed){
  const number=Number(seed)>>>0;
  const run={version:1,seed:number,...handInit(number),troops:36,maxTroops:36,specialty:null,upgrades:{recruit:0,training:0,scout:0,fieldSix:false}};
  handEnter(run,0);return run;
}
const handLiving=enemies=>enemies.filter(e=>e.hp>0);
const handCopy=enemies=>enemies.map(e=>({...e}));
function handWeakest(enemies){
  return enemies.reduce((low,e)=>!low||e.hp<low.hp?e:low,null);
}
function handAim(person,weapon,tactic){
  return person==='spotter'||weapon==='marksman'||tactic==='precision';
}
function handEffectiveActions(run,pattern){
  const faces=run.dice.slice(0,3).map(d=>d.face);
  if(handIsMixed(run))return handSpecialPlan(faces,pattern);
  const [person,weapon,face]=faces;
  let fieldSixMode=null,tactic=face;
  if(face==='pip6'){
    if(!pattern)fieldSixMode='pending';
    else fieldSixMode=pattern.usedAction?'number':'aim';
    tactic=fieldSixMode==='aim'?'precision':null;
  }
  return {person,weapon,tactic,fieldSixMode,canFocus:handAim(person,weapon,tactic)};
}
export function handTarget(run,id){
  if(run?.phase!=='battle'||!handEffectiveActions(run,handPattern(run)).canFocus)return false;
  if(id!==null&&(!Number.isInteger(id)||!run.enemies.some(e=>e.id===id&&e.hp>0)))return false;
  run.target=id;return true;
}
function handPressure(dice,hitAt,cover,available){
  // Exact expectation of max(0, rolled hits - cover), capped by living troops.
  const p=(7-hitAt)/6;
  let probability=(1-p)**dice,expectedLoss=0;
  for(let hits=0;hits<=dice;hits++){
    expectedLoss+=probability*Math.min(available,Math.max(0,hits-cover));
    probability*=((dice-hits)/(hits+1))*(p/(1-p));
  }
  return {dice,hitAt,minLoss:0,maxLoss:Math.min(available,Math.max(0,dice-cover)),expectedLoss:Math.round(expectedLoss*100)/100};
}

function handHoldsGround(specialty,weapon,patternKey){
  return specialty==='support'&&(weapon==='automatic'||weapon==='mortar')&&
    (patternKey==='smallStraight'||patternKey==='largeStraight');
}
function handHunterBonus(specialty,canFocus,patternKey,target){
  return specialty==='hunter'&&canFocus&&patternKey==='pair'&&target?.hp>0&&target.hp<target.maxHp?Math.min(3,target.hp):0;
}
function handProjection(run,model){
  // Route damage as integer points. Convert once at the boundary so partial
  // hits and pierced armor sum exactly, even after several hits on one target.
  const after=run.enemies.map(e=>({...e,hp:handToPoints(e.hp)}));
  const armor=handToPoints(run.armor),shot=handToPoints(model.rolledDamage),bonus=handToPoints(model.directBonus);
  const pierced=armor>0?Math.min(shot,handToPoints(model.pierce)):0;
  const armorSpent=Math.min(armor,shot-pierced);
  let left=shot-armorSpent;
  const strikes=[],touched=new Map();
  if(bonus){
    const target=after.find(e=>e.id===model.targetId);
    const row={id:target.id,enemyId:target.id,person:model.person,weapon:model.weapon,tactic:model.tactic,
      beforeHP:target.hp,afterHP:target.hp-bonus,damage:bonus,directBonus:bonus,
      absorbed:0,pierced:armor>0?bonus:0};
    target.hp=row.afterHP;touched.set(target.id,row);strikes.push(row);
  }
  if(armorSpent)strikes.push({id:null,enemyId:null,person:model.person,weapon:model.weapon,tactic:model.tactic,
    beforeHP:null,afterHP:null,absorbed:armorSpent,pierced:0,damage:0});
  // Use a second deterministic stream for target allocation. Changing a hold
  // or looking at a forecast never advances the reply dice or shuffles wounds.
  const spread={rng:((Math.imul(run.seed,0x27d4eb2d)^Math.imul(run.step+1,0x85ebca6b)^Math.imul(run.turn,0x9e3779b1))>>>0)||1};
  let piercedLeft=pierced;
  while(left){
    const alive=handLiving(after);
    if(!alive.length)break;
    const enemy=model.canFocus?(alive.find(e=>e.id===model.targetId)||handWeakest(alive)):alive[Math.floor(handRandom(spread)*alive.length)];
    let row=touched.get(enemy.id);
    if(!row){
      row={id:enemy.id,enemyId:enemy.id,person:model.person,weapon:model.weapon,tactic:model.tactic,beforeHP:enemy.hp,afterHP:enemy.hp,damage:0,absorbed:0,pierced:0};
      touched.set(enemy.id,row);strikes.push(row);
    }
    const points=Math.min(left,enemy.hp,model.canFocus?left:handToPoints(2));
    enemy.hp-=points;left-=points;row.damage+=points;row.afterHP=enemy.hp;
    const through=Math.min(points,piercedLeft);row.pierced+=through;piercedLeft-=through;
  }
  const damage=strikes.reduce((sum,strike)=>sum+strike.damage,0);
  for(const strike of strikes){
    strike.absorbed=handToUnits(strike.absorbed);
    strike.damage=handToUnits(strike.damage);
    strike.pierced=handToUnits(strike.pierced);
    if(strike.id!==null){
      strike.beforeHP=handToUnits(strike.beforeHP);
      strike.afterHP=handToUnits(strike.afterHP);
      if(strike.directBonus)strike.directBonus=handToUnits(strike.directBonus);
    }
  }
  for(const enemy of after)enemy.hp=handToUnits(enemy.hp);
  return {strikes,afterEnemies:after,armorSpent:handToUnits(armorSpent),endArmor:handToUnits(armor-armorSpent),
    pierced:handToUnits(pierced-piercedLeft+(armor>0?bonus:0)),remainingEnemies:handLiving(after).length,damage:handToUnits(damage)};
}

export function handPreview(run){
  const living=handLiving(run.enemies),beforeEnemies=handCopy(run.enemies);
  const pattern=handPattern(run),ready=run.phase==='battle'&&handReady(run);
  const plan=handEffectiveActions(run,pattern);
  const {person,weapon,tactic,fieldSixMode,canFocus}=plan;
  const faces=plan.activeFaces||[person,weapon,tactic];
  const has=face=>faces.includes(face);
  const paired=(a,b)=>plan.specials?plan.specials.some(s=>s.face===a&&s.partner!==null&&plan.specials[s.partner].face===b):person===a&&weapon===b;
  const surge=run.turn%run.position.surgeEvery===0;
  const hitAt=run.position.hitAt-(surge?1:0);
  const target=canFocus?(living.find(e=>e.id===run.target)||handWeakest(living)):null;
  const targetId=target?.id??null;
  const specialty=run.specialty??null;
  const directBonus=ready?handHunterBonus(specialty,canFocus,pattern?.key,target):0;
  const groundGain=Number(has('scout'))+Number(has('carbine'))+2*Number(has('advance'))+Number(has('flank'))+(plan.linkGround||0);
  const attackGround=Math.min(6,run.ground+groundGain),goodGround=attackGround>=run.position.range;
  const healing=Number(has('medic'))+Number(has('rally'))+(plan.linkHeal||0);
  const heal=Math.min(run.maxTroops-run.troops,run.report?.losses||0,healing);
  const cover=Number(goodGround)+Number(has('smoke'))*2+Number(has('rally'))+(plan.linkCover||0)+(run.turn<=3?run.upgrades.scout:0);
  const baseTerms=plan.specials?plan.specials.filter(s=>s.active&&['person','weapon'].includes(s.kind)).map(s=>({name:handFaces[s.face].name,value:1})):[{name:'Command',value:1}];
  for(const s of plan.specials||[])if(s.link?.active&&s.link.type==='base')baseTerms.push({name:handFaces[s.face].name+' + '+s.link.label,value:1});
  if(paired('rifleman','rifle')||paired('rifleman','automatic'))baseTerms.push({name:'Rifle drill',value:1});
  if(paired('scout','carbine'))baseTerms.push({name:'Scout carbine',value:1});
  if(has('veteran')&&living.some(e=>e.hp<e.maxHp))baseTerms.push({name:'Wounded line',value:1});
  if(has('rifle')&&goodGround)baseTerms.push({name:'Rifle range',value:1});
  if(has('mortar')&&(goodGround||paired('spotter','mortar')))baseTerms.push({name:'Mortar range',value:1});
  if(has('automatic')&&pattern&&['chance','pair'].includes(pattern.key))baseTerms.push({name:'Steady fire',value:1});
  if(has('crossfire')&&living.length>=2)baseTerms.push({name:'Crossfire',value:1});
  if(!plan.dud&&run.upgrades.training&&(run.turn===1||run.turn%4===0))baseTerms.push({name:'Weapons drill',value:run.upgrades.training});
  const base=baseTerms.reduce((n,v)=>n+v.value,0),numberBonus=pattern&&!plan.dud?Math.floor(pattern.sum/handPipDivisor):0,multiplier=pattern?.multiplier||1;
  const rolledDamage=ready?handToUnits(Math.floor(handToPoints(base+numberBonus)*multiplier)):0;
  const pierce=has('flank')&&goodGround?rolledDamage:2*Number(has('engineer'))+4*Number(has('bazooka'))+(plan.linkPierce||0);
  const projection=handProjection(run,{person,weapon,tactic,targetId,canFocus,rolledDamage,pierce,directBonus});
  const win=ready&&!projection.remainingEnemies;
  const threatenedGround=ready&&surge&&!win?Math.min(2,attackGround):0;
  const retreatPrevented=faces.some(f=>handHoldsGround(specialty,f,pattern?.key))?threatenedGround:0;
  const retreat=threatenedGround-retreatPrevented;
  const endGround=attackGround-retreat;
  const formula=ready?handPointFormula({base,numberBonus,multiplier,rolledDamage}):'Roll both hands to attack.';
  return {ready,step:run.step,turn:run.turn,...plan,pattern,canFocus,targetId,beforeArmor:run.armor,
    specialty,specialtyActive:directBonus>0||retreatPrevented>0,directBonus,supportCover:0,retreatPrevented,
    beforeGround:run.ground,groundGain:attackGround-run.ground,attackGround,endGround,retreat,goodGround,cover,heal,
    beforeTroops:run.troops,beforeEnemies,baseTerms,base,numberBonus,pipDivisor:handPipDivisor,multiplier,rolledDamage,formula,...projection,
    pressure:handPressure(projection.remainingEnemies,hitAt,cover,run.troops+heal),surge,win};
}

export function handAttack(run){
  if(run?.phase!=='battle'||!handReady(run))return null;
  const result=handPreview(run),enemyDice=handLiving(result.afterEnemies).map(e=>{
    const value=1+Math.floor(handRandom(run)*6);return {id:e.id,value,hit:value>=result.pressure.hitAt};
  });
  const enemyHits=enemyDice.reduce((n,d)=>n+Number(d.hit),0);
  const blockedHits=Math.min(enemyHits,result.cover);
  const losses=Math.min(run.troops+result.heal,enemyHits-blockedHits),endTroops=run.troops+result.heal-losses;
  const report={...result,enemyDice,enemyHits,blockedHits,losses,endTroops,defeat:endTroops===0};
  run.armor=report.endArmor;run.ground=report.endGround;run.troops=endTroops;
  run.enemies=handCopy(report.afterEnemies);run.report=report;
  if(report.win)run.phase=run.step===handPositions.length-1?'victory':'reward';
  else if(report.defeat)run.phase='defeat';
  else{run.turn++;run.target=null;handReset(run);}
  return report;
}
export function handRewardPreview(run,id){
  const reward=handRewards.find(r=>r.id===id);
  if(run?.phase!=='reward'||!reward||(reward.once&&run.upgrades[id]))return null;
  const maxTroops=run.maxTroops+(id==='recruit'?2:0);
  const troops=Math.min(maxTroops,run.troops+handRegroup+(id==='recruit'?9:0));
  return {troops,maxTroops,gain:troops-run.troops,rank:Number(run.upgrades[id])+1};
}
export function handAdvance(run,id){
  const reward=handRewardPreview(run,id);
  if(!reward)return false;
  if(id==='fieldSix')run.upgrades.fieldSix=true;else run.upgrades[id]++;
  run.troops=reward.troops;run.maxTroops=reward.maxTroops;
  handEnter(run,run.step+1);return true;
}

const handInt=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const handDamageValid=(value,min,max)=>Number.isFinite(value)&&Number.isInteger(handToPoints(value))&&value>=min&&value<=max;
const handEnemiesValid=(a,count)=>Array.isArray(a)&&a.length===count&&a.every((e,i)=>e&&e.id===i&&e.maxHp===10&&handDamageValid(e.hp,0,10));
function handPatternValid(p,fieldSix,pipDivisor){
  const recipe=handRecipes.find(r=>r.key===p?.key);
  // Previous editions stored the exact damage and multiplier in the last-shot receipt.
  const expected=pipDivisor===14&&p?.key==='five'?4:recipe?.multiplier;
  if(![14,handPipDivisor].includes(pipDivisor)||!recipe||p.name!==recipe.name||p.multiplier!==expected||p.rule!==recipe.rule||
    !Array.isArray(p.values)||p.values.length!==5||!p.values.every(n=>handInt(n,1,6))||
    !Array.isArray(p.numberSlots)||p.numberSlots.length!==5||new Set(p.numberSlots).size!==5||
    !p.numberSlots.every(n=>handInt(n,2,8))||!Array.isArray(p.slots)||!p.slots.length||p.slots.length>5||
    new Set(p.slots).size!==p.slots.length||!p.slots.every(n=>p.numberSlots.includes(n)))return false;
  const action=p.numberSlots.indexOf(2);
  if(action<0?(p.usedAction!==false||p.replacedSlot!==null):
    (!fieldSix||p.usedAction!==true||!handInt(p.replacedSlot,3,8)||p.numberSlots.includes(p.replacedSlot)||p.values[action]!==6))return false;
  return p.sum===p.values.reduce((a,b)=>a+b,0)&&p.matchedSum===p.slots.reduce((sum,i)=>sum+p.values[p.numberSlots.indexOf(i)],0);
}
function handStrikesValid(p){
  if(!Array.isArray(p.strikes)||p.strikes.length>p.afterEnemies.length+1)return false;
  const seen=new Set();
  let absorbed=0,damage=0,pierced=0;
  for(const s of p.strikes){
    if(!s||s.id!==s.enemyId||seen.has(s.id)||s.person!==p.person||s.weapon!==p.weapon||s.tactic!==p.tactic)return false;
    seen.add(s.id);
    if(s.id===null){
      if(s.beforeHP!==null||s.afterHP!==null||s.damage!==0||s.pierced!==0||!handDamageValid(s.absorbed,handToUnits(1),p.beforeArmor))return false;
      absorbed+=handToPoints(s.absorbed);
    }else{
      if(!handInt(s.id,0,p.afterEnemies.length-1)||s.absorbed!==0||s.beforeHP!==p.beforeEnemies[s.id].hp||
        s.afterHP!==p.afterEnemies[s.id].hp||!handDamageValid(s.damage,handToUnits(1),10)||handToPoints(s.damage)!==handToPoints(s.beforeHP)-handToPoints(s.afterHP)||!handDamageValid(s.pierced,0,s.damage))return false;
      damage+=handToPoints(s.damage);pierced+=handToPoints(s.pierced);
    }
  }
  return handToUnits(absorbed)===p.armorSpent&&handToUnits(damage)===p.damage&&handToUnits(pierced)===p.pierced&&
    p.beforeEnemies.every((e,i)=>e.hp===p.afterEnemies[i].hp||seen.has(i));
}
function handSpecialtyReceiptValid(run,p){
  // Old saves retain their original volley, even if a specialty is picked on the next hand.
  if(p.specialty===undefined){
    return p.specialtyActive===undefined&&p.directBonus===undefined&&p.supportCover===undefined&&p.retreatPrevented===undefined&&
      p.strikes.every(s=>s.directBonus===undefined);
  }
  if(p.specialty!==null&&(p.specialty!==run.specialty||(p.step===0&&p.turn<6)))return false;
  const target=p.canFocus?p.beforeEnemies[p.targetId]:null;
  const direct=handHunterBonus(p.specialty,p.canFocus,p.pattern.key,target);
  const threatenedGround=p.surge&&!p.win?Math.min(2,p.attackGround):0;
  const faces=p.activeFaces||[p.weapon,p.tactic];
  const stopped=faces.some(f=>handHoldsGround(p.specialty,f,p.pattern.key))?threatenedGround:0;
  const baseCover=Number(p.goodGround)+2*Number(faces.includes('smoke'))+Number(faces.includes('rally'))+(p.linkCover||0)+(p.turn<=3?run.upgrades.scout:0);
  if(p.specialtyActive!==(direct>0||stopped>0)||p.directBonus!==direct||p.supportCover!==0||
    p.retreatPrevented!==stopped||p.retreat!==threatenedGround-stopped||p.cover!==baseCover||
    handToPoints(p.damage)>handToPoints(p.rolledDamage)-handToPoints(p.armorSpent)+handToPoints(direct))return false;
  if(direct&&!p.strikes.some(s=>s.enemyId===p.targetId&&s.directBonus===direct))return false;
  return p.strikes.every(s=>(s.directBonus??0)===(s.enemyId===p.targetId?direct:0)&&
    (!s.directBonus||(s.damage>=direct&&(!p.beforeArmor||s.pierced>=direct))));
}
function handReportValid(r){
  const p=r.report;
  if(!p)return p===null&&r.phase==='battle'&&r.turn===1;
  if(p.ready!==true||p.step!==r.step||p.turn!==r.turn-(r.phase==='battle'?1:0)||!handInt(p.turn,1,999999)||
    p.endTroops!==r.troops||p.endArmor!==r.armor||p.endGround!==r.ground||
    p.win!==['reward','victory'].includes(r.phase)||p.defeat!==(r.phase==='defeat')||
    !handEnemiesValid(p.beforeEnemies,r.enemies.length)||!handEnemiesValid(p.afterEnemies,r.enemies.length)||
    !p.afterEnemies.every((e,i)=>e.hp===r.enemies[i].hp&&e.hp<=p.beforeEnemies[i].hp))return false;
  const mixed=p.specials!==undefined;
  if(!handPatternValid(p.pattern,r.upgrades.fieldSix&&(mixed||p.tactic===null),p.pipDivisor))return false;
  if(mixed){
    if(!Array.isArray(p.specials)||p.specials.length!==3)return false;
    const dice=p.specials.map(s=>({kind:'special',face:s?.face}));
    if(!dice.every((d,i)=>handSidesFor({dice,upgrades:r.upgrades},i).includes(d.face)))return false;
    const expected=handSpecialPlan(dice.map(d=>d.face),p.pattern);
    for(const k of ['person','weapon','tactic','canFocus','dud','linkCover','linkPierce','linkGround','linkHeal','fieldSixMode'])
      if(p[k]!==expected[k])return false;
    if(!Array.isArray(p.activeFaces)||p.activeFaces.length!==expected.activeFaces.length||
      !p.activeFaces.every((f,i)=>f===expected.activeFaces[i]))return false;
    for(const [i,actual] of p.specials.entries()){
      const slot=expected.specials[i];
      if(!['slot','face','kind','active','partner','rule'].every(k=>slot[k]===actual[k]))return false;
      if(slot.link?!actual.link||!Object.keys(slot.link).every(k=>slot.link[k]===actual.link[k]):actual.link!==null)return false;
    }
  }else{
    if(!handSides[0].includes(p.person)||!handSides[1].includes(p.weapon)||
      !(handSides[2].includes(p.tactic)||(r.upgrades.fieldSix&&p.tactic===null))||
      p.canFocus!==handAim(p.person,p.weapon,p.tactic)||p.activeFaces!==undefined)return false;
    if(p.fieldSixMode!==undefined){
      const rolledSix=r.upgrades.fieldSix&&(p.tactic===null||p.tactic==='precision');
      const expected=rolledSix?(p.pattern.usedAction?'number':'aim'):null;
      if(p.fieldSixMode!==expected||(expected==='aim'&&p.tactic!=='precision'))return false;
    }
  }
  if(p.canFocus?(!handInt(p.targetId,0,r.enemies.length-1)||p.beforeEnemies[p.targetId].hp===0):p.targetId!==null)return false;
  if(!Array.isArray(p.baseTerms)||(!p.baseTerms.length&&!(mixed&&p.dud))||p.baseTerms.length>12||
    !p.baseTerms.every(t=>t&&typeof t.name==='string'&&t.name.length<=40&&handInt(t.value,1,8))||
    p.base!==p.baseTerms.reduce((sum,t)=>sum+t.value,0)||!handInt(p.numberBonus,0,3)||p.multiplier!==p.pattern.multiplier||
    !handDamageValid(p.rolledDamage,mixed&&p.dud?0:1,200)||typeof p.formula!=='string'||p.formula.length>220)return false;
  if(mixed&&(p.dud&&(p.base||p.numberBonus)||handToPoints(p.rolledDamage)!==Math.floor(handToPoints(p.base+p.numberBonus)*p.multiplier)))return false;
  if(!handDamageValid(p.beforeArmor,p.endArmor,r.maxArmor)||handToPoints(p.armorSpent)!==handToPoints(p.beforeArmor)-handToPoints(p.endArmor)||
    !handInt(p.beforeGround,0,6)||!handInt(p.groundGain,0,6)||p.attackGround!==p.beforeGround+p.groundGain||p.attackGround>6||
    !handInt(p.retreat,0,2)||p.endGround!==p.attackGround-p.retreat||p.goodGround!==(p.attackGround>=r.position.range)||
    p.surge!==(p.turn%r.position.surgeEvery===0)||!handInt(p.cover,0,r.upgrades.scout+6)||!handInt(p.heal,0,mixed?3:2)||
    !handInt(p.beforeTroops,1,r.maxTroops-p.heal)||!handStrikesValid(p)||!handSpecialtyReceiptValid(r,p))return false;
  const alive=handLiving(r.enemies),pressure=p.pressure;
  if(!Array.isArray(p.enemyDice)||p.enemyDice.length!==alive.length||p.remainingEnemies!==alive.length||
    !pressure||pressure.dice!==alive.length||pressure.hitAt!==r.position.hitAt-Number(p.surge)||pressure.minLoss!==0||
    pressure.maxLoss!==Math.min(p.beforeTroops+p.heal,Math.max(0,alive.length-p.cover))||
    !Number.isFinite(pressure.expectedLoss)||pressure.expectedLoss<0||pressure.expectedLoss>pressure.maxLoss||
    !p.enemyDice.every((d,i)=>d?.id===alive[i].id&&handInt(d.value,1,6)&&d.hit===(d.value>=pressure.hitAt)))return false;
  return p.enemyHits===p.enemyDice.reduce((sum,d)=>sum+Number(d.hit),0)&&p.blockedHits===Math.min(p.enemyHits,p.cover)&&
    p.losses===Math.min(p.beforeTroops+p.heal,p.enemyHits-p.blockedHits)&&p.endTroops===p.beforeTroops+p.heal-p.losses;
}
export function handCampaignValid(r){
  if(!r||r.version!==1||!handInt(r.seed,0,0xffffffff)||!handInt(r.step,0,handPositions.length-1)||
    !handInt(r.turn,1,999999)||!['battle','reward','victory','defeat'].includes(r.phase)||!handDiceValid(r))return false;
  if(r.specialty!=null&&(!handSpecialties.some(s=>s.id===r.specialty)||(r.step===0&&r.turn<6)))return false;
  const u=r.upgrades,p=r.position;
  if(!u||typeof u.fieldSix!=='boolean'||!handRewards.filter(x=>!x.once).every(x=>handInt(u[x.id],0,r.step))||
    u.recruit+u.training+u.scout+Number(u.fieldSix)!==r.step||r.maxTroops!==36+2*u.recruit||!handInt(r.troops,0,r.maxTroops))return false;
  if(!p||p.art!==handPositions[r.step].art||typeof p.name!=='string'||p.name.length>80||!handInt(p.count,1,14)||!handInt(p.armor,0,200)||
    !handInt(p.range,1,6)||!handInt(p.hitAt,3,6)||!handInt(p.surgeEvery,2,20)||r.maxArmor!==p.armor||!handDamageValid(r.armor,0,p.armor)||
    !handInt(r.ground,0,6)||!handEnemiesValid(r.enemies,p.count)||(r.target!==null&&!handInt(r.target,0,p.count-1)))return false;
  if((r.phase==='defeat')!==(r.troops===0)||['reward','victory'].includes(r.phase)!==r.enemies.every(e=>e.hp===0)||
    (r.phase==='victory'&&r.step!==handPositions.length-1)||(r.phase==='reward'&&r.step===handPositions.length-1))return false;
  return handReportValid(r);
}
