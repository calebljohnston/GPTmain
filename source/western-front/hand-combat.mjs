import {bagNew,bagAttack,bagRolledMark} from './hand-bag.mjs';
// A company and its opposing line persist between volleys. Only the numeric
// dice hand and its three action dice reset after each exchange.
import {supplyKitNew,supplyKitValid,supplyProgressValid,supplyDraft,supplyTraining,supplyBoon,supplyRiverArmorPoints,supplyRiverHealth,supplyRiverHitAt} from './hand-supply.mjs';
import {handInit,handReset,handRandom,handDiceValid,handReady,handPattern,handClassicRecipes,handRecipes,handSides,handSidesFor,handIsMixed,handFaces} from './hand-dice.mjs';
import {handShopIssued,handShopRank,handShopCredit,handShopValid} from './hand-shop.mjs';
import {handCardCommit,handCardPreview,handCardValid,handCardMilestoneValid} from './hand-scorecard.mjs';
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
export const handPositionCount=run=>run?.supplyRun?3:handPositions.length;
function positionHP(run,count){
  if(run.supplyRun&&run.step===0)return 180;
  if(run.supplyRun&&run.step===2)return supplyRiverHealth(run.supplyRun);
  return count*handHealthPerDie;
}
export const handRewards=[
  {id:'recruit',name:'Reinforcements',description:'Raise your troop capacity by 2 and recover 9 troops now.'},
  {id:'training',name:'Weapons drill',description:'Gain +10 damage on the first and every fourth hand at each position. Stacks.'},
  {id:'scout',name:'Forward scouts',description:'Start future positions with +1 ground and gain +1 cover on the first three hands. Stacks.'},
  {id:'fieldSix',name:'Field modification',description:'Called shot becomes a 6. If the 6 improves your number pattern, it scores. Otherwise, it gives you Aim. One per campaign.',once:true}
];
export const handSpecialties=[
  {id:'hunter',name:'Hunter section',description:'With Aim and a single Pair, deal 30 extra damage straight to enemy health if the line is below full health.'},
  {id:'support',name:'Support section',description:'During an enemy surge, a Support gun or Field mortar with a Small or Large Straight holds the ground you would otherwise lose.'}
];
export function handCanSpecialize(run){
  return !run?.supplyRun&&run?.phase==='battle'&&run.specialty==null&&(run.step>0||run.turn>=6);
}
export function handSpecialize(run,id){
  if(!handCanSpecialize(run)||!handSpecialties.some(s=>s.id===id))return false;
  run.specialty=id;
  return true;
}
export const handPipDivisor=17;
export const handRegroup=4;
export const handStartingTroops=24;
export const handPromotionCapacity=2;
export function handRankCapacity(run,step=run.step,recruits=run.upgrades.recruit){
  return run.rankOrigin+step*handPromotionCapacity+2*recruits;
}
const handRule=(cue,description)=>({cue,description});
export const handFaceRule={
  courier:handRule('+1 Supply','Earn 1 Supply if you gain ground this hand.'),
  counter:handRule('After block +20','Add 20 attack after blocking a hit on the previous hand here.'),
  salvage:handRule('Armor break pays 2','Earn 2 Supply when this hand removes the last enemy armor.'),
  recruit:handRule('+10 damage','Each Recruit contributes 10 attack and can carry one rolled weapon.'),
  pistol:handRule('+10 damage','Adds 10 attack when carried by a soldier.'),
  sapper:handRule('Pierce 20','Up to 20 attack points go directly to enemy health through armor.'),
  burstRifle:handRule('Burst +10','With a soldier, add 10 attack for Three of a kind.'),
  rifleman:handRule('Rifle drill','Add 10 damage with a service rifle or support gun.'),
  scout:handRule('+1 ground','Gain 1 ground before shooting. With a carbine also add 10 damage.'),
  engineer:handRule('Pierce 20','Up to 20 damage goes directly to enemy HP through shared armor.'),
  medic:handRule('Recover 1','Recover one troop lost in the previous enemy reply.'),
  spotter:handRule('Aim','Up to 10 attack points bypass armor. Multiple sources of Aim count once.'),
  veteran:handRule('Wounded line','Add 10 damage when enemy health is below full.'),
  rifle:handRule('Range +10','Add 10 damage on good ground.'),
  carbine:handRule('+1 ground','Take 1 ground. A Scout with this weapon also gains 10 damage.'),
  marksman:handRule('Aim','Up to 10 attack points bypass armor. Multiple sources of Aim count once.'),
  automatic:handRule('Steady fire','Add 10 damage with Chance or a single Pair.'),
  bazooka:handRule('Pierce 40','Up to 40 damage goes directly to enemy HP through shared armor.'),
  mortar:handRule('Range +10','Add 10 damage on good ground or when used by a Spotter.'),
  smoke:handRule('2 cover','Block up to 2 incoming hits this hand. Cover is spent after the reply.'),
  advance:handRule('+2 ground','Gain 2 ground before shooting. Ground carries over into the next hand.'),
  crossfire:handRule('+10 damage','Add 10 damage while the enemy line has at least two reply dice.'),
  flank:handRule('Flank armor','Gain 1 ground. If this puts you on good ground, all damage bypasses armor.'),
  rally:handRule('Recover 1 · cover 1','Recover one troop lost in the previous enemy reply and block one hit this hand.'),
  precision:handRule('Aim','Up to 10 attack points bypass armor. Multiple sources of Aim count once.')
};
for(let value=1;value<=6;value++)handFaceRule['pip'+value]=handRule(value+' pips','Counts toward a five-die pattern. Each full '+handPipDivisor+' counted pips adds 10 damage.');

function handEnter(run,step){
  const original=handPositions[step];
  const p=run.skirmish?{...original,count:[2,2,2,3,3,3][step],armor:[2,3,4,3,4,5][step],hitAt:3}:original;
  if(run.supplyRun&&step===2){
    p.armor=handToUnits(supplyRiverArmorPoints);
    p.hitAt=supplyRiverHitAt(run.supplyRun);
  }
  run.step=step;run.position={...p};run.turn=1;run.phase='battle';
  run.enemyHP=run.maxEnemyHP=positionHP(run,p.count);
  run.armor=p.armor;run.maxArmor=p.armor;run.ground=Math.min(6,run.upgrades.scout);
  run.report=null;handReset(run);
}
export function handNewSupply(seed,picks){
  const run=handNew(seed,true);
  run.supplyRun=supplyKitNew();if(picks)run.supplyRun.bag=bagNew(picks);handEnter(run,0);return run;
}
export function handNewCompany(seed,picks){
  const run=handNewSupply(seed,picks);
  run.quickFire=true;
  run.bridgeGuns=true;
  return run;
}
export function handNew(seed,skirmish=false){
  const number=Number(seed)>>>0;
  const run={version:1,seed:number,...handInit(number),rankOrigin:handStartingTroops,troops:handStartingTroops,maxTroops:handStartingTroops,specialty:null,upgrades:{recruit:0,training:0,scout:0,fieldSix:false}};
  if(skirmish){run.skirmish=true;run.rankOrigin=run.maxTroops=run.troops=12;}
  handEnter(run,0);return run;
}
// Health is stored in whole scoreboard points. Reply strength drops at each full loss of 100.
export const handHealthPerDie=100;
export const handBridgeAttack=60;
function handInterruptsBridge(run,turn,rolledDamage,remainingHealth){
  return run.bridgeGuns===true&&run.step===2&&turn===2&&remainingHealth>0&&
    handToPoints(rolledDamage)>=handBridgeAttack;
}
const companyReplySize=[25,25,28];
export function handReplySize(classic,run){
  if(run?.quickFire)return companyReplySize[run.step];
  return classic?50:handHealthPerDie;
}
export const handReplyDice=(health,classic,run)=>Math.ceil(health/handReplySize(classic,run));
const handLegacyHealth=enemies=>enemies.reduce((hp,e)=>hp+handToPoints(e.hp),0);
function handAim(person,weapon,tactic){
  return person==='spotter'||weapon==='marksman'||tactic==='precision';
}
function handEffectiveActions(run,pattern){
  const faces=run.dice.slice(0,3).map(d=>d.face);
  if(handIsMixed(run))return handSpecialPlan(faces,pattern,run.skirmish,!!run.supplyRun);
  const [person,weapon,face]=faces;
  let fieldSixMode=null,tactic=face;
  if(face==='pip6'){
    if(!pattern)fieldSixMode='pending';
    else fieldSixMode=pattern.usedAction?'number':'aim';
    tactic=fieldSixMode==='aim'?'precision':null;
  }
  return {person,weapon,tactic,fieldSixMode,canFocus:handAim(person,weapon,tactic)};
}
function handPressure(dice,hitAt,cover,available){
  // Exact expectation of max(0, rolled hits - cover), capped by living troops.
  const p=(7-hitAt)/6;
  let probability=(1-p)**dice,expectedLoss=0,lossChance=0;
  for(let hits=0;hits<=dice;hits++){
    expectedLoss+=probability*Math.min(available,Math.max(0,hits-cover));
    if(available>0&&hits>cover)lossChance+=probability;
    probability*=((dice-hits)/(hits+1))*(p/(1-p));
  }
  return {dice,hitAt,minLoss:0,maxLoss:Math.min(available,Math.max(0,dice-cover)),expectedLoss:Math.round(expectedLoss*100)/100,lossChance:Math.min(1,lossChance)};
}

function handHoldsGround(specialty,weapon,patternKey){
  return specialty==='support'&&(weapon==='automatic'||weapon==='mortar')&&
    (patternKey==='smallStraight'||patternKey==='largeStraight');
}
function handHunterBonus(specialty,canFocus,patternKey,health,maxHealth,classic){
  return specialty==='hunter'&&canFocus&&patternKey===(classic?'triple':'pair')&&health<maxHealth?handToUnits(Math.min(30,health)):0;
}
function handLinkTerms(plan,type,total){
  if(!total)return [];
  const links=plan.specials?.filter(s=>s.link?.active&&s.link.type===type)||[];
  return links.map(s=>({name:handFaces[s.face].name+' ('+s.link.label+')',value:total/links.length}));
}
function handSumTerms(terms){return terms.reduce((sum,term)=>sum+term.value,0);}
export function handPierceTerms(plan,goodGround,rolledDamage){
  const faces=plan.activeFaces||[plan.person,plan.weapon,plan.tactic];
  if(goodGround&&faces.includes('flank'))return [{name:'Flank on good ground',value:rolledDamage}];
  const terms=[];
  if(faces.includes('sapper'))terms.push({name:'Sapper',value:2});
  if(faces.includes('engineer'))terms.push({name:'Engineer',value:2});
  if(faces.includes('bazooka'))terms.push({name:'Launcher',value:4});
  if(plan.canFocus&&!plan.beforeEnemies)terms.push({name:'Aim',value:1});
  return terms.concat(handLinkTerms(plan,'pierce',plan.linkPierce));
}
export function handCoverTerms(plan,goodGround,scouts){
  const faces=plan.activeFaces||[plan.person,plan.weapon,plan.tactic];
  const terms=[];
  if(plan.quickCover)terms.push({name:'Firing early',value:plan.quickCover});
  if(goodGround)terms.push({name:'Good ground',value:1});
  if(faces.includes('smoke'))terms.push({name:'Smoke screen',value:2});
  if(faces.includes('rally'))terms.push({name:'Rally',value:1});
  if(plan.boonCover)terms.push({name:plan.boonName,value:plan.boonCover});
  if(plan.mortarCover)terms.push({name:'Previous mortar barrage',value:1});
  if(plan.sandbagCover)terms.push({name:'Sandbag rolls',value:1});
  if(plan.dugInCover)terms.push({name:'Prepared positions',value:1});
  if(scouts)terms.push({name:'Forward scouts',value:scouts});
  return terms.concat(handLinkTerms(plan,'cover',plan.linkCover));
}
function handProjection(run,rolledDamage,pierce,directBonus,cardStrike){
  const support=cardStrike?.damagePoints||0;
  const shot=handToPoints(rolledDamage)-support,armor=handToPoints(run.armor);
  const bonus=handToPoints(directBonus);
  const bypass=armor>0?Math.min(shot,handToPoints(pierce)):0;
  const absorbed=Math.min(armor,shot-bypass);
  const hpLost=Math.min(run.enemyHP,shot-absorbed+bonus);
  const cardArmorPoints=hpLost<run.enemyHP?Math.min(support,armor-absorbed):0;
  const cardHealthPoints=Math.min(run.enemyHP-hpLost,support-cardArmorPoints);
  const afterEnemyHP=run.enemyHP-hpLost-cardHealthPoints;
  return {beforeEnemyHP:run.enemyHP,afterEnemyHP,maxEnemyHP:run.maxEnemyHP,
    armorSpent:handToUnits(absorbed+cardArmorPoints),endArmor:handToUnits(armor-absorbed-cardArmorPoints),
    pierced:armor>0?handToUnits(Math.min(hpLost,bypass+bonus)):0,remainingEnemies:handReplyDice(afterEnemyHP,run.skirmish,run),
    damage:handToUnits(hpLost+cardHealthPoints),...(cardStrike?{cardArmorPoints,cardHealthPoints}:{})};
}

export function handPreview(run){
  const replyDice=handReplyDice(run.enemyHP,run.skirmish,run);
  const pattern=handPattern(run),ready=run.phase==='battle'&&handReady(run);
  const plan=handEffectiveActions(run,pattern);
  if(run.quickFire){
    plan.quickCover=ready?3-run.rollsUsed:0;
    plan.replySize=handReplySize(true,run);
  }
  if(run.supplyRun){
    if(run.supplyRun.bag&&run.turn>1&&run.report?.step===run.step&&run.report?.turn===run.turn-1&&run.report.activeFaces.includes('mortar'))plan.mortarCover=true;
    const boon=ready?supplyBoon(run,plan,pattern):null;
    plan.boonName=boon?.name||null;plan.boonPoints=boon?.damagePoints||0;plan.boonCover=boon?.cover||0;
  }
  if(run.skirmish&&run.turn===1){
    if(run.supplyRun?.crate==='sandbags'||handShopIssued(run,'sandbags'))plan.sandbagCover=true;
    if(run.hqCard==='dugIn')plan.dugInCover=true;
  }
  const {person,weapon,tactic,fieldSixMode,canFocus}=plan;
  const faces=plan.activeFaces||[person,weapon,tactic];
  const has=face=>faces.includes(face);
  const paired=(a,b)=>plan.specials?plan.specials.some(s=>s.face===a&&s.partner!==null&&plan.specials[s.partner].face===b):person===a&&weapon===b;
  const surge=run.turn%run.position.surgeEvery===0;
  const hitAt=run.position.hitAt-(surge?1:0);
  const specialty=run.specialty??null;
  const directBonus=ready?handHunterBonus(specialty,canFocus,pattern?.key,run.enemyHP,run.maxEnemyHP,run.skirmish):0;
  const groundGain=Number(has('scout'))+Number(has('carbine'))+2*Number(has('advance'))+Number(has('flank'))+(plan.linkGround||0);
  const attackGround=Math.min(6,run.ground+groundGain),goodGround=attackGround>=run.position.range;
  const healing=Number(has('medic'))+Number(has('rally'))+(plan.linkHeal||0);
  const heal=Math.min(run.maxTroops-run.troops,run.report?.losses||0,healing);
  const cover=handSumTerms(handCoverTerms(plan,goodGround,run.turn<=3?run.upgrades.scout:0));
  const baseTerms=plan.specials?[]:[{name:'Command',value:1}];
  function addBase(name,face,value=1){
    const source=plan.specials?.find(s=>s.face===face&&s.active);
    baseTerms.push(source?{name,value,slot:source.slot}:{name,value});
  }
  for(const special of plan.specials||[]){
    if(special.active&&['person','weapon'].includes(special.kind))baseTerms.push({name:handFaces[special.face].name,value:run.supplyRun?.bag?bagAttack(special.face)/10:1,slot:special.slot});
    if(special.link?.active&&special.link.type==='base')baseTerms.push({name:handFaces[special.face].name+' + '+special.link.label,value:1,slot:special.slot});
  }
  if(!plan.dud&&run.supplyRun?.bag?.marks){
    run.dice.forEach((die,slot)=>{
      if(bagRolledMark(run,slot)&&(slot>=3||plan.specials[slot].active)){
        const name=slot<3?handFaces[die.face].short:'Die '+(slot-2)+' · '+handFaces[die.face].short;
        baseTerms.push({name:name+' ★',value:1,slot});
      }
    });
  }
  if(run.supplyRun){
    const drill=supplyTraining(run,plan);
    if(drill)baseTerms.push({name:handFaces[plan.specials[drill.slot].face].name+' training',value:handToUnits(drill.points),slot:drill.slot});
  }
  if(paired('rifleman','rifle'))addBase('Rifle drill','rifle');
  if(paired('rifleman','automatic'))addBase('Rifle drill','automatic');
  if(paired('scout','carbine'))addBase('Scout carbine','carbine');
  if(run.supplyRun?.bag){
    if(has('sapper')&&run.report?.armorSpent>0)addBase('Previous armor breach','sapper');
    if(has('counter')&&run.report?.blockedHits>0)addBase('Counterattack after block','counter',2);
    if(has('marksman')&&run.enemyHP<=run.maxEnemyHP/2)addBase('Wounded target','marksman');
  }
  if(has('veteran')&&run.enemyHP<run.maxEnemyHP)addBase('Wounded line','veteran');
  if(has('rifle')&&goodGround)addBase('Rifle range','rifle');
  if(has('mortar')&&(goodGround||paired('spotter','mortar')))addBase('Mortar range','mortar');
  if(has('automatic')&&pattern&&['chance','pair'].includes(pattern.key))addBase('Steady fire','automatic',run.supplyRun?.bag?2:1);
  if(has('crossfire')&&replyDice>=2)addBase('Crossfire','crossfire');
  if(has('burstRifle')&&pattern?.key==='triple')addBase('Three-round burst','burstRifle');
  if(run.skirmish&&!plan.dud){
    if(run.hqCard==='openingSalvo'&&run.turn===1)baseTerms.push({name:'Opening salvo',value:1});
    for(const special of plan.specials||[]){
      if(!special.active||!['sapper','burstRifle','carbine','crossfire'].includes(special.face))continue;
      const extraRanks=handShopRank(run,special.face)-Number(['sapper','burstRifle'].includes(special.face));
      if(extraRanks>0)baseTerms.push({name:handFaces[special.face].name+' training',value:extraRanks/2,slot:special.slot});
    }
    const sixRank=handShopRank(run,'pip6');
    if(sixRank&&pattern?.values.filter(value=>value===6).length>=2)baseTerms.push({name:'Six face training',value:sixRank/2});
  }
  if(!plan.dud&&run.upgrades.training&&(run.turn===1||run.turn%4===0))baseTerms.push({name:'Weapons drill',value:run.upgrades.training});
  const base=baseTerms.reduce((n,v)=>n+v.value,0),numberBonus=pattern&&!plan.dud?Math.floor(pattern.sum/handPipDivisor):0,multiplier=pattern?.multiplier||1;
  const cardStrike=ready&&run.supplyRun?handCardPreview(run,pattern)?.milestone:null;
  const rolledDamage=ready?handToUnits(Math.floor(handToPoints(base+numberBonus)*multiplier)+(plan.boonPoints||0)+(cardStrike?.damagePoints||0)):0;
  const pierce=handSumTerms(handPierceTerms(plan,goodGround,rolledDamage));
  const projection=handProjection(run,rolledDamage,pierce,directBonus,cardStrike);
  const win=ready&&!projection.remainingEnemies;
  const bridgeInterrupted=ready&&handInterruptsBridge(run,run.turn,rolledDamage,projection.afterEnemyHP);
  const replyCount=bridgeInterrupted?0:projection.remainingEnemies;
  const threatenedGround=ready&&surge&&!win?Math.min(2,attackGround):0;
  const retreatPrevented=faces.some(f=>handHoldsGround(specialty,f,pattern?.key))?threatenedGround:0;
  const retreat=threatenedGround-retreatPrevented;
  const endGround=attackGround-retreat;
  const formula=ready?handPointFormula({base,numberBonus,multiplier,boonPoints:plan.boonPoints,boonName:plan.boonName,rolledDamage,cardStrike}):'Roll both hands to attack.';
  return {ready,step:run.step,turn:run.turn,...plan,pattern,canFocus,beforeArmor:run.armor,
    specialty,specialtyActive:directBonus>0||retreatPrevented>0,directBonus,supportCover:0,retreatPrevented,
    beforeGround:run.ground,groundGain:attackGround-run.ground,attackGround,endGround,retreat,goodGround,cover,heal,
    beforeTroops:run.troops,baseTerms,base,numberBonus,pipDivisor:handPipDivisor,multiplier,rolledDamage,formula,...projection,...(cardStrike?{cardStrike}:{}),
    ...(bridgeInterrupted?{bridgeInterrupted:true}:{}),
    pressure:handPressure(replyCount,hitAt,cover,run.troops+heal),surge,win};
}

export function handAttack(run){
  if(run?.phase!=='battle'||!handReady(run)||(run.supplyRun&&supplyDraft(run)))return null;
  const result=handPreview(run),enemyDice=Array.from({length:result.pressure.dice},(_,id)=>{
    const value=1+Math.floor(handRandom(run)*6);return {id,value,hit:value>=result.pressure.hitAt};
  });
  const enemyHits=enemyDice.reduce((n,d)=>n+Number(d.hit),0);
  const blockedHits=Math.min(enemyHits,result.cover);
  const losses=Math.min(run.troops+result.heal,enemyHits-blockedHits),endTroops=run.troops+result.heal-losses;
  const report={...result,enemyDice,enemyHits,blockedHits,losses,endTroops,defeat:endTroops===0};
  if(run.supplyRun)report.supplyKit=structuredClone(run.supplyRun);
  if(run.skirmish){
    const filed=handCardCommit(run,result.pattern);
    report.scorecard=filed;
    const award=handShopCredit(run,report,filed?.supply||0);
    report.supplyBreakdown=award;
    report.supplyEarned=award.total;
  }
  run.armor=report.endArmor;run.ground=report.endGround;run.troops=endTroops;
  run.enemyHP=report.afterEnemyHP;run.report=report;
  if(report.win)run.phase=run.step===handPositionCount(run)-1?'victory':'reward';
  else if(report.defeat)run.phase='defeat';
  else{run.turn++;handReset(run);}
  return report;
}
export function handRewardPreview(run,id){
  const reward=handRewards.find(r=>r.id===id);
  if(run?.phase!=='reward'||(run.supplyRun&&(id!=='recruit'||supplyDraft(run)))||!reward||(reward.once&&run.upgrades[id]))return null;
  const maxTroops=handRankCapacity(run,run.step+1,run.upgrades.recruit+Number(id==='recruit'));
  const troops=Math.min(maxTroops,run.troops+(run.skirmish?1:handRegroup)+(id==='recruit'?(run.skirmish?3:9):0));
  return {troops,maxTroops,gain:troops-run.troops,rank:Number(run.upgrades[id])+1};
}
export function handAdvance(run,id,skirmish=run.skirmish){
  const reward=handRewardPreview(run,id);
  if(!reward)return false;
  if(id==='fieldSix')run.upgrades.fieldSix=true;else run.upgrades[id]++;
  run.troops=reward.troops;run.maxTroops=reward.maxTroops;run.regroupGain=reward.gain;
  if(skirmish)run.skirmish=true;
  handEnter(run,run.step+1);return true;
}

const handInt=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const handDamageValid=(value,min,max)=>Number.isFinite(value)&&Number.isInteger(handToPoints(value))&&value>=min&&value<=max;
const handEnemiesValid=(a,count)=>Array.isArray(a)&&a.length===count&&a.every((e,i)=>e&&e.id===i&&e.maxHp===10&&handDamageValid(e.hp,0,10));
function handPatternValid(p,fieldSix,pipDivisor){
  const recipe=(p?.classic?handClassicRecipes:handRecipes).find(r=>r.key===p?.key);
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
function handLegacyStrikesValid(p){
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
      (!p.strikes||p.strikes.every(s=>s.directBonus===undefined));
  }
  if(p.specialty!==null&&(p.specialty!==run.specialty||(p.step===0&&p.turn<6)))return false;
  const old=Array.isArray(p.beforeEnemies);
  const target=old&&p.canFocus?p.beforeEnemies[p.targetId]:null;
  const direct=old?handHunterBonus(p.specialty,p.canFocus,p.pattern.key,handToPoints(target?.hp||0),handToPoints(target?.maxHp||0)):
    handHunterBonus(p.specialty,p.canFocus,p.pattern.key,p.beforeEnemyHP,p.maxEnemyHP,p.pattern.classic);
  const threatenedGround=p.surge&&!p.win?Math.min(2,p.attackGround):0;
  const faces=p.activeFaces||[p.person,p.weapon,p.tactic];
  const stopped=faces.some(f=>handHoldsGround(p.specialty,f,p.pattern.key))?threatenedGround:0;
  const baseCover=handSumTerms(handCoverTerms(p,p.goodGround,p.turn<=3?run.upgrades.scout:0));
  const opening=run.skirmish&&p.turn===1;
  if(Boolean(p.dugInCover)!==Boolean(opening&&run.hqCard==='dugIn')||
    Boolean(p.sandbagCover)!==Boolean(opening&&(p.supplyKit?.crate==='sandbags'||handShopIssued(run,'sandbags'))))return false;
  if(p.specialtyActive!==(direct>0||stopped>0)||p.directBonus!==direct||p.supportCover!==0||
    p.retreatPrevented!==stopped||p.retreat!==threatenedGround-stopped||p.cover!==baseCover||
    handToPoints(p.damage)>handToPoints(p.rolledDamage)-handToPoints(p.armorSpent)+handToPoints(direct))return false;
  if(!old){
    const pierce=handSumTerms(handPierceTerms(p,p.goodGround,p.rolledDamage));
    const expected=handProjection({quickFire:run.quickFire,step:run.step,skirmish:run.skirmish,enemyHP:p.beforeEnemyHP,maxEnemyHP:p.maxEnemyHP,armor:p.beforeArmor},p.rolledDamage,pierce,direct,p.cardStrike);
    return ['afterEnemyHP','armorSpent','endArmor','pierced','remainingEnemies','damage','cardArmorPoints','cardHealthPoints'].every(key=>p[key]===expected[key]);
  }
  if(direct&&!p.strikes.some(s=>s.enemyId===p.targetId&&s.directBonus===direct))return false;
  return p.strikes.every(s=>(s.directBonus??0)===(s.enemyId===p.targetId?direct:0)&&
    (!s.directBonus||(s.damage>=direct&&(!p.beforeArmor||s.pierced>=direct))));
}
function handReportValid(r){
  const p=r.report;
  if(!p)return p===null&&r.phase==='battle'&&r.turn===1;
  if(!handCardMilestoneValid(r,p))return false;
  if(r.quickFire){
    if(!handInt(p.quickCover,0,2)||p.replySize!==handReplySize(true,r))return false;
  }else if(p.quickCover!==undefined||p.replySize!==undefined)return false;
  const reinforced=r.phase==='reward'&&r.supplyRun?.reinforcedAt===r.step+1;
  const afterTroops=reinforced?Math.min(r.maxTroops,p.endTroops+3):p.endTroops;
  if(p.ready!==true||p.step!==r.step||p.turn!==r.turn-(r.phase==='battle'?1:0)||!handInt(p.turn,1,999999)||
    afterTroops!==r.troops||p.endArmor!==r.armor||p.endGround!==r.ground||
    p.win!==['reward','victory'].includes(r.phase)||p.defeat!==(r.phase==='defeat'))return false;
  const old=Array.isArray(p.beforeEnemies),count=r.position.count;
  let alive;
  if(old){
    if(!handEnemiesValid(p.beforeEnemies,count)||!handEnemiesValid(p.afterEnemies,count)||
      !p.afterEnemies.every((e,i)=>e.hp<=p.beforeEnemies[i].hp)||
      (r.enemies?!p.afterEnemies.every((e,i)=>e.hp===r.enemies[i].hp):handLegacyHealth(p.afterEnemies)!==r.enemyHP))return false;
    if(p.beforeEnemyHP!==undefined&&(p.beforeEnemyHP!==handLegacyHealth(p.beforeEnemies)||p.afterEnemyHP!==handLegacyHealth(p.afterEnemies)||p.maxEnemyHP!==count*handHealthPerDie))return false;
    alive=p.afterEnemies.filter(e=>e.hp>0).map(e=>e.id);
  }else{
    if(!handInt(p.beforeEnemyHP,1,r.maxEnemyHP)||p.maxEnemyHP!==r.maxEnemyHP||p.afterEnemyHP!==r.enemyHP||
      !handInt(p.afterEnemyHP,0,p.beforeEnemyHP)||p.beforeEnemyHP-p.afterEnemyHP!==handToPoints(p.damage)||
      !handDamageValid(p.pierced,0,p.damage)||(!p.beforeArmor&&p.pierced!==0))return false;
    alive=Array.from({length:handReplyDice(r.enemyHP,r.skirmish,r)},(_,id)=>id);
  }
  if(r.supplyRun?!p.supplyKit||!supplyKitValid({...r,supplyRun:p.supplyKit}):p.supplyKit!==undefined||p.boonPoints!==undefined||p.boonCover!==undefined||p.boonName!==undefined)return false;
  const rolled=p.supplyKit?{...r,turn:p.turn,supplyRun:p.supplyKit}:r;
  const mixed=p.specials!==undefined;
  if(!handPatternValid(p.pattern,r.upgrades.fieldSix&&(mixed||p.tactic===null),p.pipDivisor))return false;
  if(mixed){
    if(!Array.isArray(p.specials)||p.specials.length!==3)return false;
    const dice=p.specials.map(s=>({kind:'special',face:s?.face}));
    if(!dice.every((d,i)=>handSidesFor({...rolled,dice},i).includes(d.face)))return false;
    const expected=handSpecialPlan(dice.map(d=>d.face),p.pattern,p.pattern.classic,!!r.supplyRun);
    if(r.supplyRun){
      const boon=supplyBoon(rolled,expected,p.pattern);
      if(p.boonName!==(boon?.name||null)||p.boonPoints!==(boon?.damagePoints||0)||p.boonCover!==(boon?.cover||0))return false;
    }
    for(const k of ['person','weapon','tactic','canFocus','dud','linkCover','linkPierce','linkGround','linkHeal','fieldSixMode'])
      if(p[k]!==expected[k])return false;
    if(!Array.isArray(p.activeFaces)||p.activeFaces.length!==expected.activeFaces.length||
      !p.activeFaces.every((f,i)=>f===expected.activeFaces[i]))return false;
    for(const [i,actual] of p.specials.entries()){
      const slot=expected.specials[i];
      if(!['slot','face','kind','active','partner'].every(k=>slot[k]===actual[k]))return false;
      // Earlier saves described soldiers with no rolled weapon as unarmed.
      const oldRifleRule=slot.kind==='person'&&slot.partner===null&&actual.rule==='Fights unarmed';
      if(slot.rule!==actual.rule&&!oldRifleRule)return false;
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
  if(old&&(p.canFocus?(!handInt(p.targetId,0,count-1)||p.beforeEnemies[p.targetId].hp===0):p.targetId!==null))return false;
  if(!Array.isArray(p.baseTerms)||(!p.baseTerms.length&&!(mixed&&p.dud))||p.baseTerms.length>(p.supplyKit?.bag?.marks?28:20)||
    !p.baseTerms.every(t=>t&&typeof t.name==='string'&&t.name.length<=40&&(handInt(t.value,1,8)||((r.supplyRun&&['Pistol training','Launcher training','Field mortar training'].includes(t.name)||['Sapper training','Burst rifle training','Carbine training','Crossfire training','Six face training'].includes(t.name))&&handInt(t.value*2,1,3))))||
    p.base!==p.baseTerms.reduce((sum,t)=>sum+t.value,0)||!handInt(p.numberBonus,0,3)||p.multiplier!==p.pattern.multiplier||
    !handDamageValid(p.rolledDamage,mixed&&p.dud?0:1,200)||typeof p.formula!=='string'||p.formula.length>220)return false;
  if(mixed&&(p.dud&&(p.base||p.numberBonus)||handToPoints(p.rolledDamage)!==Math.floor(handToPoints(p.base+p.numberBonus)*p.multiplier)+(p.boonPoints||0)+(p.cardStrike?.damagePoints||0)))return false;
  if(!handDamageValid(p.beforeArmor,p.endArmor,r.maxArmor)||handToPoints(p.armorSpent)!==handToPoints(p.beforeArmor)-handToPoints(p.endArmor)||
    !handInt(p.beforeGround,0,6)||!handInt(p.groundGain,0,6)||p.attackGround!==p.beforeGround+p.groundGain||p.attackGround>6||
    !handInt(p.retreat,0,2)||p.endGround!==p.attackGround-p.retreat||p.goodGround!==(p.attackGround>=r.position.range)||
    p.surge!==(p.turn%r.position.surgeEvery===0)||!handInt(p.cover,0,r.upgrades.scout+8+(p.quickCover||0))||!handInt(p.heal,0,mixed?5:2)||
    !handInt(p.beforeTroops,1,r.maxTroops-p.heal)||(old&&!handLegacyStrikesValid(p))||!handSpecialtyReceiptValid(r,p))return false;
  const pressure=p.pressure;
  const interrupted=handInterruptsBridge(r,p.turn,p.rolledDamage,p.afterEnemyHP);
  const replying=interrupted?[]:alive;
  if(p.bridgeInterrupted!==(interrupted?true:undefined)||p.remainingEnemies!==alive.length||
    !Array.isArray(p.enemyDice)||p.enemyDice.length!==replying.length||
    !pressure||pressure.dice!==replying.length||pressure.hitAt!==r.position.hitAt-Number(p.surge)||pressure.minLoss!==0||
    pressure.maxLoss!==Math.min(p.beforeTroops+p.heal,Math.max(0,replying.length-p.cover))||
    !Number.isFinite(pressure.expectedLoss)||pressure.expectedLoss<0||pressure.expectedLoss>pressure.maxLoss||
    (interrupted&&pressure.lossChance!==0)||
    !p.enemyDice.every((d,i)=>d?.id===replying[i]&&handInt(d.value,1,6)&&d.hit===(d.value>=pressure.hitAt)))return false;
  return p.enemyHits===p.enemyDice.reduce((sum,d)=>sum+Number(d.hit),0)&&p.blockedHits===Math.min(p.enemyHits,p.cover)&&
    p.losses===Math.min(p.beforeTroops+p.heal,p.enemyHits-p.blockedHits)&&p.endTroops===p.beforeTroops+p.heal-p.losses;
}
export function handCampaignValid(r){
  if(!r||(r.supplyRun!==undefined&&(!r.skirmish||!supplyProgressValid(r)||r.specialty!=null||r.shop&&Object.keys(r.shop.items||{}).length>0))||!handShopValid(r)||!handCardValid(r)||(r.skirmish!==undefined&&r.skirmish!==true)||r.version!==1||!handInt(r.seed,0,0xffffffff)||!handInt(r.step,0,handPositionCount(r)-1)||
    !handInt(r.turn,1,999999)||!['battle','reward','victory','defeat'].includes(r.phase)||!handDiceValid(r))return false;
  if(r.quickFire!==undefined&&(r.quickFire!==true||!r.supplyRun?.bag))return false;
  if(r.bridgeGuns!==undefined&&(r.bridgeGuns!==true||!r.quickFire))return false;
  if(r.supplyRun&&r.upgrades?.recruit!==r.step)return false;
  if(r.specialty!=null&&(!handSpecialties.some(s=>s.id===r.specialty)||(r.step===0&&r.turn<6)))return false;
  const u=r.upgrades,p=r.position;
  if(!u||typeof u.fieldSix!=='boolean'||!handRewards.filter(x=>!x.once).every(x=>handInt(u[x.id],0,r.step))||
    u.recruit+u.training+u.scout+Number(u.fieldSix)!==r.step||!handInt(r.troops,0,r.maxTroops))return false;
  if(!p||p.art!==handPositions[r.step].art||typeof p.name!=='string'||p.name.length>80||!handInt(p.count,1,14)||!handInt(p.armor,0,200)||
    !handInt(p.range,1,6)||!handInt(p.hitAt,3,6)||!handInt(p.surgeEvery,2,20)||r.maxArmor!==p.armor||!handDamageValid(r.armor,0,p.armor)||
    !handInt(r.ground,0,6))return false;
  if(r.supplyRun&&r.step===2&&p.hitAt!==supplyRiverHitAt(r.supplyRun))return false;
  const old=r.enemyHP===undefined;
  if(old){
    if(r.maxTroops!==36+2*u.recruit||r.rankOrigin!==undefined||r.maxEnemyHP!==undefined)return false;
  }else{
    const migratedOrigin=handInt(r.rankOrigin,36-r.step*2,36)&&r.rankOrigin%2===0;
    if((r.rankOrigin!==handStartingTroops&&!(r.skirmish&&r.rankOrigin===12)&&!migratedOrigin)||r.maxTroops!==handRankCapacity(r))return false;
    if(r.regroupGain!==undefined&&!handInt(r.regroupGain,0,handRegroup+9))return false;
  }
  if(old?(!handEnemiesValid(r.enemies,p.count)||(r.target!==null&&!handInt(r.target,0,p.count-1))):
    (r.maxEnemyHP!==positionHP(r,p.count)||!handInt(r.enemyHP,0,r.maxEnemyHP)||r.enemies!==undefined))return false;
  const cleared=old?r.enemies.every(e=>e.hp===0):r.enemyHP===0;
  if((r.phase==='defeat')!==(r.troops===0)||['reward','victory'].includes(r.phase)!==cleared||
    (r.phase==='victory'&&r.step!==handPositionCount(r)-1)||(r.phase==='reward'&&r.step===handPositionCount(r)-1))return false;
  return handReportValid(r);
}

// Validate the original receipt before consolidating older per-person health.
// Its historical return dice and losses remain exactly as rolled.
export function handMigrateHealth(run){
  if(!run.enemies)return;
  run.maxEnemyHP=run.position.count*handHealthPerDie;
  run.enemyHP=handLegacyHealth(run.enemies);
  run.rankOrigin=36-run.step*2;
  if(run.report)Object.assign(run.report,{beforeEnemyHP:handLegacyHealth(run.report.beforeEnemies),afterEnemyHP:run.enemyHP,maxEnemyHP:run.maxEnemyHP});
  delete run.enemies;
  delete run.target;
}
