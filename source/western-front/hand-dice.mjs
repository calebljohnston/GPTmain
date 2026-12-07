import {bagIssuedSide} from './hand-bag.mjs';
import {supplySides,supplyDraft,supplyKitValid} from './hand-supply.mjs';
import {handShopIssued} from './hand-shop.mjs';

// Physical dice for Two Hands. Three mixed special dice and six number dice.
const handPeople=[
  ['rifleman','Rifleman','rifle'],['scout','Scout','scout'],['engineer','Engineer','engineer'],
  ['medic','Medic','medic'],['spotter','Spotter','operator'],['veteran','Veteran','officer']
];
const handWeapons=[
  ['rifle','Service rifle','longGun','Rifle'],['carbine','Carbine','carbine'],['marksman','Scoped rifle','longGun','Scope'],
  ['automatic','Support gun','longGun'],['bazooka','Launcher','launcher'],['mortar','Field mortar','mortar','Mortar']
];
const handActions=[
  ['smoke','Smoke screen','smoke','Smoke'],['advance','Advance','boots'],['crossfire','Crossfire','mark'],
  ['flank','Flank','map'],['rally','Rally','colors'],['precision','Called shot','glasses']
];
export const handFaces={};
for(const [kind,entries] of [['person',handPeople],['weapon',handWeapons],['tactic',handActions]]){
  for(const [id,name,art,short] of entries)handFaces[id]={id,kind,name,short:short||name,art};
}
handFaces.recruit={id:'recruit',kind:'person',name:'Recruit',short:'Recruit',art:'rifle'};
handFaces.pistol={id:'pistol',kind:'weapon',name:'Pistol',short:'Pistol',art:'pistol'};
handFaces.sapper={id:'sapper',kind:'person',name:'Sapper',short:'Sapper',art:'engineer'};
handFaces.burstRifle={id:'burstRifle',kind:'weapon',name:'Burst rifle',short:'Burst rifle',art:'longGun'};
handFaces.courier={id:'courier',kind:'person',name:'Courier',short:'Courier',art:'operator'};
handFaces.counter={id:'counter',kind:'tactic',name:'Counterattack',short:'Counter',art:'mark'};
handFaces.salvage={id:'salvage',kind:'tactic',name:'Salvage',short:'Salvage',art:'map'};
const handPips=Array.from({length:6},(_,i)=>{
  const value=i+1,id='pip'+value;
  handFaces[id]={id,kind:'number',name:String(value),short:String(value),art:id,value};
  return id;
});
// Dedicated sides are retained for unfinished hands saved by earlier editions.
export const handSides=[
  handPeople.map(f=>f[0]),handWeapons.map(f=>f[0]),handActions.map(f=>f[0]),...Array(6).fill(handPips)
];
export const handMixedSides=[
  ['rifleman','medic','carbine','mortar','advance','rally'],
  ['scout','spotter','rifle','bazooka','crossfire','smoke'],
  ['engineer','veteran','marksman','automatic','flank','precision'],
  ...Array(6).fill(handPips)
];
const handFieldSixSide=sides=>sides.map(id=>id==='precision'?'pip6':id);
const handModifiedAction=handFieldSixSide(handSides[2]);
const handModifiedSpecial=handFieldSixSide(handMixedSides[2]);
export function handIsMixed(run){return run?.dice?.[0]?.kind==='special';}
export function handRollLimit(run){return handIsMixed(run)?3:5;}
export function handSidesFor(run,index){
  if(run?.supplyRun&&index<3)return supplySides(run,index);
  const mixed=handIsMixed(run);
  if(index===2&&run.upgrades?.fieldSix)return mixed?handModifiedSpecial:handModifiedAction;
  const sides=(mixed?handMixedSides:handSides)[index];
  if(mixed&&index===0&&handShopIssued(run,'sapper'))return sides.map(face=>face==='rifleman'?'sapper':face);
  if(mixed&&index===1&&handShopIssued(run,'burstRifle'))return sides.map(face=>face==='rifle'?'burstRifle':face);
  return sides;
}
const handLegacyKinds=['person','weapon','tactic','number','number','number','number','number','number'];
const handKinds=['special','special','special',...handLegacyKinds.slice(3)];
export const handSpecialSlots=[0,1,2];
export const handNumberSlots=[3,4,5,6,7,8],handActionSlots=handSpecialSlots,handAllSlots=[...handActionSlots,...handNumberSlots];
const handRollGroups={action:handActionSlots,numbers:handNumberSlots,both:handAllSlots};
export function handReset(run){
  run.dice=(run.skirmish?handKinds.slice(0,8):handKinds).map(kind=>({kind,face:null,held:false}));run.rollsUsed=0;
  return run;
}
export function handInit(seed){
  const n=Number(seed)>>>0;
  let mixed=Math.imul(n^(n>>>16),0x21f0aaad);
  mixed=Math.imul(mixed^(mixed>>>15),0x735a2d97);
  return handReset({rng:((mixed^(mixed>>>15))>>>0)||0x9e3779b9});
}
export function handRandom(run){
  let n=run.rng>>>0;
  n^=n<<13;n^=n>>>17;n^=n<<5;run.rng=n>>>0;
  return run.rng/4294967296;
}
export function handReady(run){
  return !!run?.dice&&[8,9].includes(run.dice.length)&&run.dice.every(d=>!!d?.face);
}
export function handCanRoll(run,group){
  if(!run?.dice||(run.phase!==undefined&&run.phase!=='battle')||(run.supplyRun&&supplyDraft(run))||run.rollsUsed>=handRollLimit(run)||!Object.hasOwn(handRollGroups,group))return false;
  const other=group==='action'?3:0;
  if(group!=='both'&&run.rollsUsed===handRollLimit(run)-1&&!run.dice[other].face)return false;
  return handRollGroups[group].some(i=>(run.dice[i]||!run.skirmish)&&!run.dice[i]?.held);
}
export function handRoll(run,group){
  if(!handCanRoll(run,group))return false;
  if(!run.skirmish&&group!=='action'&&run.dice.length===8)run.dice.push({kind:'number',face:null,held:false});
  for(const i of handRollGroups[group]){
    const die=run.dice[i];
    if(!die||die.held)continue;
    const sides=handSidesFor(run,i),random=handRandom(run);
    const side=i<3&&run.supplyRun?.bag?bagIssuedSide(run,i,sides,random):Math.floor(random*6);
    die.face=sides[side];
    if(i<3&&run.supplyRun?.bag)die.side=side;
  }
  run.rollsUsed++;
  return true;
}
export function handOpeningRoll(run,issued=false){
  const bag=run?.supplyRun?.bag;
  if(!bag||run.step!==0||run.turn!==1||run.rollsUsed!==0||!handRoll(run,'both'))return false;
  if(!issued||bag.items.some(item=>item.trained)||Object.keys(bag.marks||{}).length)return true;
  const faces=['scout','pistol','smoke','pip2','pip2','pip3','pip4','pip5'];
  const sides=faces.map((face,i)=>handSidesFor(run,i).indexOf(face));
  if(sides.some(side=>side<0))return true;
  for(const [i,face] of faces.entries()){
    run.dice[i].face=face;
    if(i<3)run.dice[i].side=sides[i];
  }
  run.issuedOpening=true;
  return true;
}
export function handHold(run,index){
  if(!run?.dice||(run.phase!==undefined&&run.phase!=='battle')||(run.supplyRun&&supplyDraft(run))||run.rollsUsed>=handRollLimit(run)||!Number.isInteger(index)||index<0||index>=run.dice.length)return false;
  const die=run.dice[index];if(!die.face)return false;
  die.held=!die.held;return true;
}
export function handDiceValid(r){
  const rolled=r?.supplyRun&&r.phase!=='battle'&&r.report?.supplyKit?{...r,supplyRun:r.report.supplyKit}:r;
  if(rolled?.supplyRun&&!supplyKitValid(rolled))return false;
  const mixed=handIsMixed(r),kinds=mixed?handKinds:handLegacyKinds;
  if(!r||!Number.isInteger(r.rng)||r.rng<=0||r.rng>0xffffffff||!Number.isInteger(r.rollsUsed)||r.rollsUsed<0||r.rollsUsed>handRollLimit(r)||
    !Array.isArray(r.dice)||!(r.skirmish?mixed&&r.dice.length===8:r.dice.length===9||!mixed&&r.dice.length===8)||!r.dice.every((d,i)=>d&&d.kind===kinds[i]&&typeof d.held==='boolean'&&
      (d.face===null?!d.held:handSidesFor(rolled,i).includes(d.face))))return false;
  if(rolled?.supplyRun?.bag&&r.dice.slice(0,3).some((d,i)=>d.side!==undefined&&(!Number.isInteger(d.side)||d.side<0||d.side>5||handSidesFor(rolled,i)[d.side]!==d.face)))return false;
  const revealed=slots=>slots.reduce((n,i)=>n+Number(r.dice[i].face!==null),0);
  const action=revealed(handActionSlots),numbers=revealed(handNumberSlots.slice(0,r.dice.length-3));
  return (action===0||action===3)&&(numbers===0||numbers===r.dice.length-3)&&
    ((action+numbers===0)===(r.rollsUsed===0))&&(r.rollsUsed<handRollLimit(r)||(action===3&&numbers===r.dice.length-3));
}

export const handRecipes=[
  {key:'chance',name:'Chance',multiplier:1,rule:'Any five numbers.'},
  {key:'pair',name:'Pair',multiplier:1.25,rule:'Two matching numbers.'},
  {key:'twoPair',name:'Two pair',multiplier:1.5,rule:'Two different matching pairs.'},
  {key:'triple',name:'Three of a kind',multiplier:1.75,rule:'Three matching numbers.'},
  {key:'smallStraight',name:'Small straight',multiplier:2,rule:'Four consecutive numbers, in any order.'},
  {key:'fullHouse',name:'Full house',multiplier:2.25,rule:'Three of one number and two of another.'},
  {key:'quads',name:'Four of a kind',multiplier:2.5,rule:'Four matching numbers.'},
  {key:'largeStraight',name:'Large straight',multiplier:3,rule:'Five consecutive numbers, in any order.'},
  {key:'five',name:'Five of a kind',multiplier:3.5,rule:'All five numbers match.'}
];
const handRecipeByKey=Object.fromEntries(handRecipes.map(r=>[r.key,r]));

export const handClassicRecipes=handRecipes.filter(r=>!['pair','twoPair'].includes(r.key)).map(r=>r.key==='five'?{...r,name:'Yahtzee'}:r);
function handClassify(values,numberSlots,classic){
  const groups=Array.from({length:7},()=>[]);
  values.forEach((n,i)=>groups[n].push(numberSlots[i]));
  const ranks=groups.filter(g=>g.length).sort((a,b)=>b.length-a.length);
  const [most,second]=ranks;
  const straight=[];
  for(let start=1;start<=3;start++){
    const line=[];
    for(let n=start;n<=6&&groups[n].length;n++)line.push(groups[n][0]);
    if(line.length>straight.length)straight.splice(0,straight.length,...line);
  }
  let key='chance',slots=numberSlots;
  if(most.length===5){key='five';slots=most;}
  else if(straight.length===5){key='largeStraight';slots=straight;}
  else if(most.length===4){key='quads';slots=most;}
  else if(most.length===3&&second.length===2){key='fullHouse';slots=[...most,...second];}
  else if(straight.length===4){key='smallStraight';slots=straight;}
  else if(most.length===3){key='triple';slots=most;}
  else if(!classic&&most.length===2&&second.length===2){key='twoPair';slots=[...most,...second];}
  else if(!classic&&most.length===2){key='pair';slots=most;}
  const sum=values.reduce((a,b)=>a+b,0);
  const matchedSum=slots.reduce((score,i)=>score+values[numberSlots.indexOf(i)],0);
  return {...handRecipeByKey[key],...(classic?{classic:true,name:key==='five'?'Yahtzee':handRecipeByKey[key].name}:{}),slots:[...slots].sort((a,b)=>a-b),numberSlots:[...numberSlots],values:[...values],sum,matchedSum};
}
function handScoreFive(values,actionSix,classic){
  const slots=handNumberSlots.slice(0,values.length);
  let best=null;
  function consider(numbers,physical){
    const candidate=handClassify(numbers,physical,classic);
    if(!best||candidate.multiplier>best.multiplier||candidate.multiplier===best.multiplier&&candidate.sum>best.sum)best=candidate;
  }
  // Generate all five-die subsets, visiting earlier physical dice first on exact ties.
  function subsets(numbers,physical){
    if(numbers.length===5){consider(numbers,physical);return;}
    for(let omit=numbers.length-1;omit>=0;omit--){
      consider(numbers.filter((_,i)=>i!==omit),physical.filter((_,i)=>i!==omit));
    }
  }
  subsets(values,slots);
  const ordinary=best;
  if(actionSix){
    // Use the action face only when its category beats the best ordinary five.
    for(let a=0;a<values.length;a++){
      if(values[a]===6)continue;
      const numbers=values.slice(),physical=slots.slice();
      numbers[a]=6;physical[a]=2;
      subsets(numbers,physical);
    }
    if(best.multiplier===ordinary.multiplier)best=ordinary;
  }
  const usedAction=best.numberSlots.includes(2);
  const replacedSlot=usedAction?ordinary.numberSlots.find(i=>!best.numberSlots.includes(i)):null;
  return {...best,usedAction,replacedSlot};
}
export function handPattern(run){
  const values=(run?.dice||[]).slice(3).map(d=>handFaces[d?.face]?.value);
  if(values.length<5||values.some(n=>!n))return null;
  return handScoreFive(values,run.upgrades?.fieldSix===true&&run.dice[2].face==='pip6',run.skirmish);
}
export function handNearPattern(run){
  if(!handCanRoll(run,'numbers'))return null;
  const current=handPattern(run);
  if(!current||current.key==='five')return null;
  const slots=handNumberSlots.slice(0,run.dice.length-3);
  const raw=slots.map(i=>handFaces[run.dice[i].face].value);
  const actionSix=run.upgrades?.fieldSix===true&&run.dice[2].face==='pip6';
  let best=null;
  for(let i=0;i<raw.length;i++){
    const slot=handNumberSlots[i];
    if(run.dice[slot].held)continue;
    const original=raw[i],alternatives=new Map();
    for(let value=1;value<=6;value++){
      if(value===original)continue;
      raw[i]=value;
      const result=handScoreFive(raw,actionSix,run.skirmish);
      if(result.multiplier<=current.multiplier)continue;
      const plan=alternatives.get(result.key)||{key:result.key,name:result.name,multiplier:result.multiplier,slot,faces:[]};
      plan.faces.push(value);alternatives.set(result.key,plan);
    }
    raw[i]=original;
    for(const plan of alternatives.values()){
      if(!best||plan.faces.length>best.faces.length||plan.faces.length===best.faces.length&&plan.multiplier>best.multiplier)best=plan;
    }
  }
  if(!best)return null;
  const keep=slots.filter(i=>i!==best.slot);
  return {...best,keep,text:'Hold the other '+(keep.length===5?'five':'four')+' numbers. Reroll die '+(best.slot-2)+' for '+best.faces.join(' or ')+' to make '+best.name+' (×'+best.multiplier+').'};
}
