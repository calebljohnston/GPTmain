// Presentation reads a committed receipt. Replaying or skipping it must never roll dice.
import {handFaces} from './hand-dice.mjs';
import {handToPoints} from './hand-points.mjs';
import {bagFindTrigger} from './hand-bag.mjs';

const sequenceGround={scout:1,carbine:1,advance:2,flank:1};
const sequenceRecovery={medic:1,rally:1};
const sequenceCover={rally:1,smoke:2};
const sequenceName=face=>handFaces[face]?.name||face;
const sequencePlural=(n,singular,plural)=>n+' '+(n===1?singular:plural);
const sequenceTermSum=terms=>terms.reduce((sum,term)=>sum+handToPoints(term.value),0);

function sequenceSpecials(report){
  if(report.specials)return report.specials;
  // Prior editions can finish an already rolled hand with dedicated dice.
  const faces=[report.person,report.weapon,report.fieldSixMode?'pip6':report.tactic];
  return faces.map((face,slot)=>({face,slot,active:true,kind:handFaces[face]?.kind,
    partner:slot===0?1:slot===1?0:null,rule:slot===1?'Carried by '+sequenceName(report.person):''})).filter(s=>s.face);
}

function sequenceSetup(report,add){
  const specials=sequenceSpecials(report),category={person:0,weapon:1,tactic:2,number:3};
  const ordered=[...specials].sort((a,b)=>category[a.kind]-category[b.kind]);
  const deferred=new Set(report.baseTerms||[]);
  let basePoints=0,ground=report.beforeGround,troops=report.beforeTroops,cover=0;
  const recovered=report.beforeTroops+report.heal;
  const company=report.quickCover!==undefined,shown=new Set();
  let aimShown=false;
  const matched=report.pattern.slots;
  for(const s of ordered){
    const name=sequenceName(s.face),linked=s.link?.active?s.link:null;
    const intrinsic=s.active&&(!company||!shown.has(s.face));
    if(s.active)shown.add(s.face);
    const slots=s.partner==null?[s.slot]:[s.slot,s.partner];
    const terms=[...deferred].filter(t=>t.slot===s.slot&&!(report.groundGain>0&&['Rifle range','Mortar range'].includes(t.name))&&!(linked?.type==='base'&&t.name===name+' + '+linked.label));
    terms.forEach(t=>deferred.delete(t));
    const points=sequenceTermSum(terms);
    basePoints+=points;
    if(company&&s.active&&!intrinsic&&s.kind==='tactic'&&!points)continue;
    const details=[];
    if(s.kind==='weapon'&&s.active&&s.partner!=null)details.push(sequenceName(specials[s.partner].face)+' equips it');
    if(terms.length>1)details.push(terms.map(t=>t.name+' +'+handToPoints(t.value)).join(' · '));
    let destination=points?'base':'company';
    let result={basePoints};
    if(!s.active)details.push(s.rule+' · 0 damage');
    else if(s.kind==='number'&&report.fieldSixMode==='number')details.push('Joins the five scoring dice');
    else if(s.face==='engineer'||s.face==='sapper')details.push('Up to 20 through armor');
    else if(s.face==='bazooka')details.push('Up to 40 through armor');
    else if(['spotter','precision','marksman'].includes(s.face)||(s.face==='pip6'&&report.fieldSixMode==='aim')){
      details.push(aimShown?'Aim already active':'Aim can pierce 10');
      aimShown=true;
    }
    if(intrinsic&&sequenceGround[s.face]){
      const moved=Math.min(report.attackGround-ground,sequenceGround[s.face]);
      ground+=moved;
      const movement={ground,basePoints};
      if(points){
        add('special',name+' +'+points,details.join(' · ')||'Adds to squad damage',slots,'base',435,{basePoints});
        add('ground',name, moved?'Ground '+(ground-moved)+' → '+ground:'Ground is full',[s.slot],'ground',380,movement);
      }else{
        add('special',name,moved?'Ground '+(ground-moved)+' → '+ground:'Ground is full',slots,'ground',415,movement);
      }
    }else{
      if(intrinsic&&sequenceCover[s.face]){
        cover+=sequenceCover[s.face];
        details.push('+'+sequenceCover[s.face]+' cover'); destination='cover';result={basePoints,cover};
      }
      if(intrinsic&&sequenceRecovery[s.face]&&troops>=recovered)details.push('No recovery this hand');
      add('special',name+(points?' +'+points:''),details.join(' · ')||s.rule||'Supports this hand',slots,destination,430,result);
    }
    if(intrinsic&&sequenceRecovery[s.face]&&troops<recovered){
      troops++;
      add('recover',name+' recovers 1',sequencePlural(troops,'troop','troops')+' ready',[s.slot],'troops',410,{troops});
    }
  }
  // Each link gets its own source and exact matching dice. Ground and healing
  // remain bounded by the committed receipt, including a full field/company.
  for(const s of ordered.filter(s=>s.link?.active)){
    const {type,label,effect}=s.link,name=sequenceName(s.face);
    const destination=type==='heal'?'troops':type==='pierce'?'armor':type;
    let detail=effect,change={};
    if(type==='base'){
      const term=[...deferred].find(t=>t.name===name+' + '+label);
      if(term){deferred.delete(term);basePoints+=handToPoints(term.value);change={basePoints};}
    }else if(type==='ground'){
      const before=ground;
      ground=Math.min(report.attackGround,ground+1);
      detail=ground>before?'Ground '+before+' → '+ground:'Ground already full';change={ground};
    }else if(type==='heal'){
      const before=troops;
      troops=Math.min(recovered,troops+1);
      detail=troops>before?'Recover 1 troop':'No more troops to recover';change={troops};
    }else if(type==='cover'){
      cover++;change={cover};
    }else if(type==='pierce')detail='Up to 20 more through armor';
    add('link',name+' + '+label,detail,[s.slot,...matched],destination,510,change);
  }
  for(const term of deferred){
    const points=handToPoints(term.value);basePoints+=points;
    add('base',term.name+' +'+points,'Squad damage reaches '+basePoints,term.slot==null?[]:[term.slot],'base',430,{basePoints});
  }
  if(cover<report.cover){
    const remaining=report.cover-cover;
    const early=report.quickCover||0;
    const scouts=remaining-early-Number(!!report.mortarCover)-Number(report.goodGround)-Number(!!report.sandbagCover)-Number(!!report.dugInCover)-(report.boonCover||0);
    const source=[early?'Firing early +'+early:'',report.mortarCover?'Previous mortar barrage +1':'',report.boonCover?report.boonName+' +'+report.boonCover:'',report.goodGround?'Good ground +1':'',scouts>0?'Forward scouts +'+scouts:'',
      report.sandbagCover?'Sandbag rolls +1':'',report.dugInCover?'Prepared positions +1':''].filter(Boolean).join(' · ');
    add('cover',report.cover+' cover',source,[],'cover',425,{cover:report.cover});
  }
}

export function handSequence(report){
  if(!report?.pattern||!Array.isArray(report.enemyDice))return [];
  const steps=[];
  function add(kind,title,detail,slots,target,ms,changes={}){
    steps.push({kind,title,detail,slots:[...new Set(slots)],target,ms,...changes});
  }
  sequenceSetup(report,add);
  const p=report.pattern,base=handToPoints(report.base),dots=handToPoints(report.numberBonus),attack=handToPoints(report.rolledDamage);
  add('numbers',p.sum+' counted dots',report.dud?'No soldier to use the dice bonus':p.values.join(' + ')+' → +'+dots+' damage',
    p.numberSlots,'base',500,{basePoints:base+dots});
  const support=report.cardStrike?.damagePoints||0;
  const product=(base+dots)*report.multiplier,rolled=attack-(report.boonPoints||0)-support;
  add('multiply',p.name+' ×'+report.multiplier,(base+dots)+' × '+report.multiplier+(product===rolled?' = ':' → ')+rolled+' attack',
    p.slots,'multiplier',1000,{attackPoints:rolled,basePoints:base+dots});
  if(report.boonPoints){
    const trigger=bagFindTrigger(report.supplyKit?.bag,report.activeFaces||[],p.values);
    add('boon',report.boonName,[trigger,rolled+' + '+report.boonPoints+' = '+(attack-support)+' attack'].filter(Boolean).join(' · '),p.slots,'multiplier',510,{attackPoints:attack-support});
  }
  if(report.cardStrike)add('card-volley','Scorecard complete · Support volley',
    report.cardStrike.score+' card points ÷ 2 → '+support+' support damage',[],'multiplier',900,{attackPoints:attack});
  const bonus=handToPoints(report.directBonus||0);
  const damage=handToPoints(report.damage),armorLoss=handToPoints(report.armorSpent);
  if(bonus){
    const aimSlots=sequenceSpecials(report).filter(s=>s.active&&['spotter','marksman','precision','pip6'].includes(s.face)&&
      (s.face!=='pip6'||report.fieldSixMode==='aim')).map(s=>s.slot);
    add('hunter','Hunter · '+bonus+' direct','Aim and '+p.name+' against a wounded enemy',[...aimSlots,...p.slots],'enemy-hp',780,{enemyHP:report.beforeEnemyHP-bonus});
  }
  if(armorLoss)add('armor','Armor absorbs '+armorLoss,handToPoints(report.beforeArmor)+' → '+handToPoints(report.endArmor)+' armor',
    [],'armor',730,{armor:report.endArmor});
  const normalDamage=damage-bonus;
  if(normalDamage>0){
    const pierced=Math.max(0,handToPoints(report.pierced)-bonus);
    const excess=attack-armorLoss-normalDamage;
    const detail=[pierced?pierced+' through armor':'',excess?excess+' excess':'',
      (report.beforeEnemyHP-bonus)+' → '+report.afterEnemyHP+' HP'].filter(Boolean).join(' · ');
    add('health','Enemy health −'+normalDamage,detail,[],'enemy-hp',790,{enemyHP:report.afterEnemyHP});
  }
  if(report.win){
    add('capture','Position secured','Enemy health is zero · no reply',[],'enemy',850);
  }else if(report.bridgeInterrupted){
    add('interrupt','Bridge guns silenced','Enemy skips this reply · '+report.afterEnemyHP+' enemy health remains',[],'enemy',680,{troops:report.endTroops});
  }else{
    const dice=report.enemyDice.length,hits=report.enemyHits,blocked=report.blockedHits,losses=report.losses;
    add('enemy-roll','Enemy rolls '+sequencePlural(dice,'die','dice'),report.pressure.hitAt+'+ hits · '+sequencePlural(hits,'hit','hits'),[],'enemy-dice',1050);
    if(blocked){
      const sources=sequenceSpecials(report).filter(s=>s.active&&(sequenceCover[s.face]||s.link?.active&&s.link.type==='cover'));
      add('block','Cover blocks '+sequencePlural(blocked,'hit','hits'),
        hits+' hits − '+blocked+' blocked = '+(hits-blocked)+' left',sources.map(s=>s.slot),'cover',590,{hitsLeft:hits-blocked});
    }
    const excess=hits-blocked-losses;
    const detail=hits+' '+(hits===1?'hit':'hits')+' − '+blocked+' blocked'+(excess?' · '+excess+' excess':'');
    add('reply',losses?sequencePlural(losses,'troop lost','troops lost'):'No troops lost',detail,[],'troops',950,{troops:report.endTroops});
  }
  if(!report.win&&(report.retreat||report.retreatPrevented)){
    add('retreat',report.retreat?'Surge pushes you back':'Support holds ground',
      report.retreat?'Ground '+report.attackGround+' → '+report.endGround:'Kept '+report.retreatPrevented+' ground',
      report.retreat?[]:p.slots,'ground',720,{ground:report.endGround});
  }
  return steps;
}

function companyBeats(steps,report){
  const beats=[];
  for(const step of steps){
    const prev=beats.at(-1);
    const face=report.specials?.[step.slots[0]];
    if(step.kind==='special'&&face?.active===false)continue;
    if(step.kind==='ground'&&prev?.kind==='special'&&prev.slots.includes(step.slots[0])){
      // Movement and damage from the same die resolve together.
      prev.ground=step.ground;
      prev.detail+=' · '+step.detail;
      prev.target='ground';
      continue;
    }
    if(step.kind==='special'&&face?.kind==='weapon'&&face.partner===prev?.slots[0]&&prev?.kind==='special'){
      const soldier=report.specials[face.partner];
      prev.title=sequenceName(soldier.face)+' + '+sequenceName(face.face);
      prev.basePoints=step.basePoints;
      const detail=[prev.detail,step.detail].flatMap(text=>text.split(' · ')).filter(text=>
        text&&text!=='Adds to squad damage'&&text!==soldier.rule&&text!==sequenceName(soldier.face)+' equips it');
      prev.detail=[step.basePoints+' squad damage',...detail].join(' · ');
      prev.slots=[soldier.slot,face.slot];
      prev.ms=660;
      continue;
    }
    if(step.kind==='numbers')continue;
    if(step.kind==='multiply'){
      if(report.dud){
        beats.push({kind:'special',title:'No soldier rolled',detail:'The squad deals no weapon damage.',slots:[],target:'base',basePoints:0,ms:450});
        continue;
      }
      if(report.numberBonus)step.detail+=' · '+handToPoints(report.numberBonus)+' from counted dice';
      step.ms=680;
    }else if(step.kind==='block'){
      // Keep all enemy dice on the table through the result. A partial block
      // is already counted and named on the following loss beat.
      if(report.losses)continue;
      step.title=sequencePlural(report.blockedHits,'hit blocked','hits blocked');
      step.detail='Squad unharmed · '+report.endTroops+' troops remain';
      step.troops=report.endTroops;
      step.ms=640;
    }else if(step.kind==='reply'){
      if(report.blockedHits&&!report.losses)continue;
      step.ms=640;
    }else if(step.kind==='enemy-roll')step.ms=610;
    else if(step.kind==='capture')step.ms=620;
    else if(step.kind==='shot')step.ms=step.ms===520?450:335;
    beats.push(step);
  }
  return beats;
}

export function handVolleySequence(report){
  const steps=handSequence(report);
  const multiplier=steps.findIndex(step=>step.kind==='multiply');
  if(multiplier<0)return steps;
  let hunter=handToPoints(report.directBonus||0);
  let armorLoss=handToPoints(report.armorSpent)-(report.cardArmorPoints||0);
  let healthLoss=handToPoints(report.damage)-hunter-(report.cardHealthPoints||0);
  let penetration=Math.max(0,handToPoints(report.pierced)-hunter);
  const compact=report.quickCover!==undefined;
  const support=report.cardStrike?.damagePoints||0;
  const total=compact?hunter+armorLoss+healthLoss:handToPoints(report.rolledDamage)+hunter-support;
  const aim=steps.find(s=>s.kind==='hunter')?.slots||[];
  const pierceSlots=[...new Set(sequenceSpecials(report).flatMap(s=>{
    if(!s.active)return [];
    if(s.link?.active&&s.link.type==='pierce')return [s.slot,...report.pattern.slots];
    if(['engineer','sapper','bazooka'].includes(s.face)||s.face==='flank'&&report.goodGround)return [s.slot];
    if(report.canFocus&&(['spotter','marksman','precision'].includes(s.face)||s.face==='pip6'&&report.fieldSixMode==='aim'))return [s.slot];
    return [];
  }))];
  let armor=handToPoints(report.beforeArmor),hp=report.beforeEnemyHP;
  const shots=[];
  for(let spent=0;spent<total;spent+=10){
    const points=Math.min(10,total-spent);
    const direct=Math.min(hunter,points);
    // Show armor bypass when it happens: piercing packets reach health while
    // armor is still standing, then the rest of the volley strips armor.
    const pierce=Math.min(penetration,points-direct);
    const absorbed=Math.min(armorLoss,points-direct-pierce);
    const damage=Math.min(healthLoss-pierce,points-direct-pierce-absorbed);
    const excess=points-direct-pierce-absorbed-damage;
    hunter-=direct;armorLoss-=absorbed;healthLoss-=pierce+damage;penetration-=pierce;
    armor-=absorbed;hp-=direct+damage;
    hp-=pierce;
    const parts=[direct&&direct+' Hunter',pierce&&pierce+' health through armor',absorbed&&absorbed+' armor',damage&&damage+' health',excess&&excess+' excess'].filter(Boolean);
    shots.push({kind:'shot',title:'Shot '+(shots.length+1)+' of '+Math.ceil(total/10),detail:parts.join(' · '),
      slots:pierce?pierceSlots:direct?aim:[],target:absorbed?'armor':'enemy-hp',ms:spent+points===total?520:385,
      points,shotIndex:shots.length,absorbed,hpLoss:direct+pierce+damage,pierce:pierce+direct,armor:armor/10,enemyHP:hp});
  }
  if(report.cardStrike){
    shots.push(steps.find(s=>s.kind==='card-volley'));
    let supportArmor=report.cardArmorPoints,supportHP=report.cardHealthPoints;
    const supportTotal=compact?supportArmor+supportHP:support;
    for(let spent=0;spent<supportTotal;spent+=10){
      const points=Math.min(10,supportTotal-spent),absorbed=Math.min(supportArmor,points),damage=Math.min(supportHP,points-absorbed);
      const excess=points-absorbed-damage,index=Math.floor(spent/10);
      supportArmor-=absorbed;supportHP-=damage;armor-=absorbed;hp-=damage;
      const parts=[absorbed&&absorbed+' armor',damage&&damage+' health',excess&&excess+' excess'].filter(Boolean);
      shots.push({kind:'shot',cardStrike:true,title:'Support '+(index+1)+' of '+Math.ceil(supportTotal/10),detail:parts.join(' · '),
        slots:[],target:absorbed?'armor':'enemy-hp',ms:spent+points===supportTotal?520:385,
        points,shotIndex:Math.ceil(total/10)+index,absorbed,hpLoss:damage,pierce:0,armor:armor/10,enemyHP:hp});
    }
  }
  const volley=[...steps.slice(0,multiplier+1),...steps.slice(multiplier+1).filter(s=>s.kind==='boon'),...shots,...steps.slice(multiplier+1).filter(s=>!['armor','health','hunter','boon','card-volley'].includes(s.kind))];
  return compact?companyBeats(volley,report):volley;
}
