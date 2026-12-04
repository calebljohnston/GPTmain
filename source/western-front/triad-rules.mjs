// Each slot has its own physical die. Changing an assignment never consumes a throw.
export const triFaces={
  rifleman:{name:'Rifleman',short:'Rifleman',kind:'person',art:'rifle',value:3,description:'3 damage. A service rifle or support gun multiplies this soldier’s hit by 1.5.'},
  scout:{name:'Scout',kind:'person',art:'scout',value:2,description:'2 damage and 1 ground. A number on this soldier adds 1 more ground. Carbine mastery ×1.5.'},
  engineer:{name:'Engineer',kind:'person',art:'engineer',value:2,description:'2 damage, 1 cover, and ignores 1 armor. A number on this soldier bypasses 1 more armor. Launcher mastery ×1.5.'},
  medic:{name:'Medic',kind:'person',art:'medic',value:1,description:'1 damage and recovers 1 troop before the enemy reply. A number on this soldier recovers 2 instead.'},
  spotter:{name:'Spotter',kind:'person',art:'operator',value:2,description:'2 damage and 1 ground. A scoped rifle or field mortar multiplies this soldier’s hit by 1.5.'},
  veteran:{name:'Veteran',kind:'person',art:'officer',value:4,description:'4 damage. With no issued weapon, a number directly on the Veteran multiplies the hit by 1.25.'},
  rifle:{name:'Service rifle',short:'Rifle',kind:'weapon',art:'longGun',value:3,description:'Adds 3 damage. Adds 1 more damage on good ground. Rifleman mastery ×1.5.'},
  carbine:{name:'Carbine',kind:'weapon',art:'carbine',value:2,description:'Adds 2 damage and 1 ground. Adds 3 more damage on good ground. Scout mastery ×1.5.'},
  marksman:{name:'Scoped rifle',short:'Scope',kind:'weapon',art:'longGun',value:4,description:'Adds 4 damage. On good ground, skips 2 armor. Spotter mastery ×1.5.'},
  automatic:{name:'Support gun',short:'Support gun',kind:'weapon',art:'longGun',value:3,description:'Adds 3 damage. With a number on this weapon, also gives 2 cover. Rifleman mastery ×1.5.'},
  bazooka:{name:'Launcher',kind:'weapon',art:'launcher',value:3,description:'Adds 3 damage and ignores all armor on its soldier’s hit. Engineer mastery ×1.5.'},
  mortar:{name:'Field mortar',short:'Mortar',kind:'weapon',art:'mortar',value:4,description:'Adds 4 damage, plus 2 on good ground. A number on the mortar also skips 1 armor. Spotter mastery ×1.5.'},
  smoke:{name:'Smoke screen',short:'Smoke',kind:'tactic',art:'smoke',description:'Gives the whole company 4 cover. Each cover prevents one troop loss.'},
  advance:{name:'Advance',kind:'tactic',art:'boots',description:'Adds 2 ground before the volley. Ground carries into the next turn and improves weapon effects.'},
  crossfire:{name:'Crossfire',kind:'tactic',art:'mark',description:'Both armed soldiers multiply their hit by 1.25.'},
  flank:{name:'Flank',kind:'tactic',art:'map',description:'The squad takes 1 ground. On good ground all three soldiers ignore the enemy’s armor.'},
  rally:{name:'Rally',kind:'tactic',art:'colors',description:'Adds 2 cover and recovers up to 2 troops before the enemy reply.'},
  precision:{name:'Called shot',short:'Called shot',kind:'tactic',art:'glasses',description:'A number assigned to a weapon multiplies its soldier’s hit by 1.5.'}
};
for(let value=1;value<=6;value++){
  triFaces['pip'+value]={name:String(value),short:String(value),kind:'number',art:'pip'+value,value,
    description:'Give one person or weapon +'+value+', or give each soldier +'+Math.floor(value/2)+' (half, rounded down). Matching numbers focused on one soldier multiply their hit by 1.5.'};
}

export const triSides=[
  ['rifleman','rifleman','scout','engineer','medic','veteran'],
  ['scout','scout','rifleman','medic','spotter','engineer'],
  ['engineer','rifleman','medic','spotter','veteran','scout'],
  ['rifle','rifle','carbine','marksman','automatic','bazooka'],
  ['carbine','automatic','rifle','marksman','bazooka','mortar'],
  ['pip1','pip2','pip3','pip4','pip5','pip6'],
  ['pip1','pip2','pip3','pip4','pip5','pip6'],
  ['smoke','advance','crossfire','flank','rally','precision']
];
export const triPositions=[
  {name:'Normandy Beach',art:'beach',enemy:44,armor:0,range:2,threat:5},
  {name:'Hedgerow Lane',art:'pasture',enemy:54,armor:1,range:3,threat:6},
  {name:'River Crossing',art:'crossing',enemy:67,armor:2,range:3,threat:8},
  {name:'Rail Depot',art:'depot',enemy:82,armor:2,range:4,threat:9},
  {name:'The Ridgeline',art:'ridge',enemy:99,armor:3,range:4,threat:11},
  {name:'Hilltop Battery',art:'battery',enemy:111,armor:4,range:5,threat:11}
];
export const triRewards=[
  {id:'recruit',name:'Reinforcements',description:'Recover 7 troops now and increase company capacity by 2.'},
  {id:'training',name:'Weapons training',description:'Both issued weapons gain +1 damage on every later attack.'},
  {id:'scout',name:'Forward scouts',description:'Start every later position with 1 more ground and gain 1 permanent cover.'}
];
export const triComboRules=[
  {key:'triple',name:'Three of a kind',multiplier:1.75,rule:'Three matching people multiply all three soldiers’ hits by 1.75.'},
  {key:'doublePair',name:'Double pair',multiplier:1.5,rule:'A pair of matching people and a pair of matching numbers or weapons multiply the matching soldiers’ hits by 1.5.'},
  {key:'mixed',name:'Mixed squad',multiplier:1.25,rule:'Three different people and two consecutive numbers multiply all three soldiers’ hits by 1.25.'}
];

function triPattern(faces){
  const [a,b,c,w1,w2,n1,n2]=faces;
  if(a===b&&a===c)return {...triComboRules[0],slots:[0,1,2],people:[0,1,2]};
  const partners=a===b?[0,1]:a===c?[0,2]:b===c?[1,2]:null;
  if(partners&&(n1===n2||w1===w2)){
    return {...triComboRules[1],slots:[...partners,...(n1===n2?[5,6]:[3,4])],people:partners};
  }
  if(!partners&&Math.abs(triFaces[n1].value-triFaces[n2].value)===1){
    return {...triComboRules[2],slots:[0,1,2,5,6],people:[0,1,2]};
  }
  return null;
}

function triPatternHint(run,faces,active){
  if(run.rollsUsed>=5||active?.key==='triple')return null;
  let best=null;
  for(let slot=0;slot<7;slot++){
    if(run.dice[slot].held)continue;
    const original=faces[slot],offers=new Map();
    for(const face of triSides[slot]){
      if(face===original)continue;
      faces[slot]=face;
      const combo=triPattern(faces);
      if(!combo||combo.multiplier<=(active?.multiplier||1))continue;
      const keep=combo.slots.filter(i=>i!==slot),key=combo.key+'-'+keep.join('.');
      const offer=offers.get(key)||{combo,keep,slot,names:new Set(),count:0};
      offer.count++;offer.names.add(triFaces[face].short||triFaces[face].name);offers.set(key,offer);
    }
    faces[slot]=original;
    for(const offer of offers.values()){
      if(!best||offer.count>best.count||offer.count===best.count&&offer.combo.multiplier>best.combo.multiplier)best=offer;
    }
  }
  if(!best)return null;
  const {combo,keep,slot,names}=best;
  const category=slot<3?'person '+(slot+1):slot<5?'weapon '+(slot-2):'number '+(slot-4);
  const otherFaces=keep.map(i=>triFaces[faces[i]].short||triFaces[faces[i]].name);
  return {key:combo.key,name:combo.name,multiplier:combo.multiplier,slots:keep,rollSlot:slot,
    text:'Keep '+otherFaces.join(', ')+'. Reroll '+category+' for '+[...names].join(' or ')+'.'};
}
const triKinds=['person','person','person','weapon','weapon','number','number','tactic'];
const triMatches={rifleman:['rifle','automatic'],scout:['carbine'],engineer:['bazooka'],medic:[],spotter:['marksman','mortar'],veteran:[]};
const triEmptyDice=()=>triKinds.map(kind=>({kind,face:null,held:false}));
const triDefaultAssign=()=>[null,null,null,0,1,'person:0','person:1',null];

function triEnter(run,step){
  const position=triPositions[step];
  Object.assign(run,{step,position:{...position},maxEnemyTroops:position.enemy,enemyTroops:position.enemy,
    armor:position.armor,ground:Math.min(6,run.upgrades.scout),turn:1,phase:'battle',rollsUsed:0,dice:triEmptyDice(),assign:triDefaultAssign(),report:null});
}
export function triNew(seed){
  const normalized=Number(seed)>>>0;
  let mixed=Math.imul(normalized^(normalized>>>16),0x21f0aaad);
  mixed=Math.imul(mixed^(mixed>>>15),0x735a2d97);
  const run={version:1,seed:normalized,rng:((mixed^(mixed>>>15))>>>0)||0x9e3779b9,troops:28,maxTroops:28,
    upgrades:{training:0,scout:0,recruit:0}};
  triEnter(run,0);
  return run;
}
function triRandom(run){
  let state=run.rng>>>0;
  state^=state<<13;state^=state>>>17;state^=state<<5;
  run.rng=state>>>0;
  return run.rng/4294967296;
}
function triCrewOpening(run){
  let best=-1;
  for(let first=0;first<3;first++)for(let second=0;second<3;second++){
    if(first===second)continue;
    const match=Number(triMatches[run.dice[first].face].includes(run.dice[3].face))+
      Number(triMatches[run.dice[second].face].includes(run.dice[4].face));
    if(match>best){run.assign[3]=first;run.assign[4]=second;best=match;}
  }
  for(const weapon of [3,4]){
    const supportsWeapon=run.dice[7].face==='precision'||['automatic','mortar'].includes(run.dice[weapon].face);
    run.assign[weapon+2]=supportsWeapon?'weapon:'+weapon:'person:'+run.assign[weapon];
  }
}
export function triRoll(run){
  if(run?.phase!=='battle'||run.rollsUsed>=5||run.dice.every(die=>die.held))return false;
  for(let i=0;i<8;i++){
    if(!run.dice[i].held)run.dice[i].face=triSides[i][Math.floor(triRandom(run)*6)];
  }
  if(!run.rollsUsed)triCrewOpening(run);
  run.rollsUsed++;
  return true;
}
export function triHold(run,index){
  if(run?.phase!=='battle'||run.rollsUsed===0||run.rollsUsed>=5||!Number.isInteger(index)||index<0||index>7)return false;
  run.dice[index].held=!run.dice[index].held;
  return true;
}
const triTargets=['person:0','person:1','person:2','weapon:3','weapon:4','unit'];
export function triAssign(run,index,target){
  if(run?.phase!=='battle'||!run.rollsUsed)return false;
  if(index===3||index===4){
    if(!Number.isInteger(target)||target<0||target>2)return false;
    const other=index===3?4:3;
    if(run.assign[other]===target)run.assign[other]=run.assign[index];
  }else if(!(index===5||index===6)||!triTargets.includes(target))return false;
  run.assign[index]=target;
  return true;
}
function triActorTarget(run,target){
  if(target==='unit')return -1;
  const index=Number(target.slice(-1));
  return target.startsWith('person:')?index:run.assign[index];
}
function triEffect(run,i){
  const face=run.dice[i].face;
  const weaponIndex=[3,4].find(slot=>run.assign[slot]===i)??null;
  const weapon=weaponIndex!==null?run.dice[weaponIndex].face:null;
  const numbers=[5,6].filter(slot=>triActorTarget(run,run.assign[slot])===i);
  const personal=numbers.some(slot=>run.assign[slot]==='person:'+i);
  const mounted=numbers.some(slot=>run.assign[slot]==='weapon:'+weaponIndex);
  return {index:i,face,weaponIndex,weapon,numbers,personal,mounted};
}
function triWeaponGround(weapon,goodGround){
  if(!goodGround)return 0;
  return {carbine:3,mortar:2,rifle:1}[weapon]||0;
}
function triPlural(value,singular){
  return value+' '+singular+(value===1?'':'s');
}
export function triPreview(run){
  const ready=run.phase==='battle'&&run.rollsUsed>0;
  const start={ready,troopsBefore:run.troops,enemyBefore:run.enemyTroops,beforeGround:run.ground,armor:run.armor,
    targetGround:run.position.range,step:run.step,turn:run.turn,terrain:run.position.art,positionName:run.position.name};
  const threat=run.position.threat;
  if(!ready)return {...start,soldiers:[],combo:null,comboHint:null,groundGain:0,endGround:run.ground,endEnemyTroops:run.enemyTroops,
    damage:0,blocked:0,cover:0,threat,losses:0,heal:0,endTroops:run.troops,win:false,defeat:false,explanation:'Roll the eight dice to form your squad.'};
  const tactic=run.dice[7].face;
  const actors=[0,1,2].map(i=>triEffect(run,i));
  const faces=run.dice.map(d=>d.face),combo=triPattern(faces),comboHint=triPatternHint(run,faces,combo);
  let groundGain=tactic==='advance'?2:Number(tactic==='flank');
  let cover=run.upgrades.scout+(tactic==='smoke'?4:tactic==='rally'?2:0);
  let healing=tactic==='rally'?2:0;
  for(const a of actors){
    if(a.face==='scout')groundGain+=1+Number(a.personal);
    if(a.face==='spotter')groundGain++;
    if(a.weapon==='carbine')groundGain++;
    if(a.face==='engineer')cover++;
    if(a.weapon==='automatic'&&a.mounted)cover+=2;
    if(a.face==='medic')healing+=1+Number(a.personal);
  }
  const endGround=Math.min(6,run.ground+groundGain);
  const goodGround=endGround>=run.position.range;
  const shared=[5,6].filter(slot=>run.assign[slot]==='unit');
  const sharedBonus=shared.reduce((sum,slot)=>sum+Math.floor(triFaces[run.dice[slot].face].value/2),0);
  const pair=run.dice[5].face===run.dice[6].face;
  let remaining=run.enemyTroops;
  const soldiers=actors.map(a=>{
    const {index,face,weapon,weaponIndex}=a;
    const who=triFaces[face],kit=triFaces[weapon],base=who.value;
    const weaponDamage=kit?kit.value+run.upgrades.training:0;
    const pips=a.numbers.reduce((sum,slot)=>sum+triFaces[run.dice[slot].face].value,0);
    const footing=triWeaponGround(weapon,goodGround);
    const add=weaponDamage+pips+sharedBonus+footing,raw=base+add;
    const multipliers=[];
    if(weapon&&triMatches[face].includes(weapon))multipliers.push({name:'Weapon mastery',value:1.5});
    if(face==='veteran'&&!weapon&&a.personal)multipliers.push({name:'Veteran',value:1.25});
    if(pair&&a.numbers.length===2)multipliers.push({name:'Matched numbers',value:1.5});
    if(tactic==='crossfire'&&weapon)multipliers.push({name:'Crossfire',value:1.25});
    if(tactic==='precision'&&a.mounted)multipliers.push({name:'Called shot',value:1.5});
    const individualMultiplier=multipliers.reduce((scale,term)=>scale*term.value,1);
    const handFactor=combo?.people.includes(index)?combo.multiplier:1;
    if(handFactor>1)multipliers.push({name:combo.name,value:handFactor});
    const multiplier=individualMultiplier*handFactor;
    let penetration=face==='engineer'?1+Number(a.personal):0;
    if(weapon==='mortar'&&a.mounted)penetration++;
    if(weapon==='marksman'&&goodGround)penetration+=2;
    if(weapon==='bazooka'||tactic==='flank'&&goodGround)penetration=run.armor;
    const bypass=Math.min(run.armor,penetration);
    const rolledDamage=Math.floor(raw*multiplier);
    const blocked=Math.min(rolledDamage,run.armor-bypass);
    const damage=rolledDamage-blocked;
    const beforeCombo=Math.max(0,Math.floor(raw*individualMultiplier)-(run.armor-bypass));
    const appliedDamage=Math.min(remaining,damage);
    remaining-=appliedDamage;
    const terms=[base+' base'];
    if(weaponDamage)terms.push(weaponDamage+' weapon');
    if(pips)terms.push(pips+' pips');
    if(sharedBonus)terms.push(sharedBonus+' shared');
    if(footing)terms.push(footing+' ground');
    let expression='('+terms.join(' + ')+')'+multipliers.map(m=>' ×'+m.value+' '+m.name).join('');
    if(rolledDamage!==raw*multiplier)expression+=' → '+rolledDamage+' rounded down';
    const formula=expression+
      (blocked?' −'+blocked+' armor':'')+' = '+damage;
    return {index,face,name:who.name,art:who.art,weaponIndex,weapon,base,add,raw,weaponDamage,pips,sharedBonus,footing,
      multiplier,multipliers,blocked,bypass,damage,appliedDamage,formula,beforeCombo,comboBonus:damage-beforeCombo};
  });
  const block=soldiers.reduce((sum,row)=>sum+row.blocked,0),damage=run.enemyTroops-remaining;
  if(combo){
    combo.bonus=soldiers.reduce((sum,row)=>sum+row.comboBonus,0);
    const unboosted=soldiers.reduce((sum,row)=>sum+row.beforeCombo,0);
    combo.appliedBonus=damage-Math.min(run.enemyTroops,unboosted);
  }
  const heal=Math.min(run.maxTroops-run.troops,healing);
  const win=remaining===0;
  const losses=win?0:Math.min(run.troops+heal,Math.max(0,threat-cover));
  const endTroops=run.troops+heal-losses;
  const explanation=win?'The volley removes the last enemy troop before the reply.':
    triPlural(remaining,'enemy troop')+' left. Their reply threatens '+threat+' troops. '+cover+' cover prevents '+Math.min(cover,threat)+'.';
  return {...start,soldiers,tactic,combo,comboHint,groundGain:endGround-run.ground,endGround,goodGround,
    endEnemyTroops:remaining,damage,blocked:block,cover,threat,losses,heal,endTroops,win,defeat:endTroops===0,explanation};
}
export function triAttack(run){
  const report=triPreview(run);
  if(!report.ready)return null;
  run.report=report;run.ground=report.endGround;run.troops=report.endTroops;run.enemyTroops=report.endEnemyTroops;
  if(report.win)run.phase=run.step===triPositions.length-1?'victory':'reward';
  else if(report.defeat)run.phase='defeat';
  else{
    run.turn++;
    run.rollsUsed=0;
    run.dice=triEmptyDice();
    run.assign=triDefaultAssign();
  }
  return report;
}
export function triAdvance(run,choice){
  if(run?.phase!=='reward'||!triRewards.some(reward=>reward.id===choice))return false;
  run.upgrades[choice]++;
  if(choice==='recruit'){run.maxTroops+=2;run.troops=Math.min(run.maxTroops,run.troops+7);}
  triEnter(run,run.step+1);
  return true;
}

function triInteger(n,min,max){return Number.isInteger(n)&&n>=min&&n<=max;}
function triReportOK(run){
  const p=run.report;
  if(!p)return p===null&&run.phase==='battle'&&run.turn===1;
  if(p.step!==run.step||p.endTroops!==run.troops||p.endEnemyTroops!==run.enemyTroops||p.endGround!==run.ground||
    p.win!==(run.phase==='victory'||run.phase==='reward')||p.defeat!==(run.phase==='defeat')||
    p.turn!==(run.phase==='battle'?run.turn-1:run.turn)||!triInteger(p.enemyBefore,1,run.maxEnemyTroops)||
    p.damage!==p.enemyBefore-p.endEnemyTroops||!Array.isArray(p.soldiers)||p.soldiers.length!==3)return false;
  return p.soldiers.every((s,i)=>s&&s.index===i&&triSides[i].includes(s.face)&&
    (s.weaponIndex===null?s.weapon===null:[3,4].includes(s.weaponIndex)&&triSides[s.weaponIndex].includes(s.weapon))&&
    triInteger(s.appliedDamage,0,p.damage)&&triInteger(s.damage,s.appliedDamage,5000)&&
    typeof s.formula==='string'&&s.formula.length<=500)&&p.soldiers.reduce((n,s)=>n+s.appliedDamage,0)===p.damage;
}
export function triValid(r){
  if(!r||r.version!==1||!triInteger(r.seed,0,0xffffffff)||!triInteger(r.rng,1,0xffffffff)||
     !triInteger(r.step,0,triPositions.length-1)||!triInteger(r.turn,1,100000)||
     !['battle','reward','victory','defeat'].includes(r.phase)||!triInteger(r.rollsUsed,0,5))return false;
  const p=triPositions[r.step],u=r.upgrades;
  if(!u||!triRewards.every(item=>triInteger(u[item.id],0,r.step))||u.training+u.scout+u.recruit!==r.step||
    r.maxTroops!==28+2*u.recruit||!triInteger(r.troops,0,r.maxTroops)||!triInteger(r.ground,0,6))return false;
  // The encounter owns its original stats. Later balance edits apply on entering the
  // next position, while an already-saved enemy keeps its current health and armor.
  const position=r.position;
  if(!position||position.art!==p.art||typeof position.name!=='string'||!position.name.length||position.name.length>80||
    !triInteger(position.enemy,1,1000)||!triInteger(position.armor,0,20)||
    !triInteger(position.range,0,6)||!triInteger(position.threat,0,100)||
    r.maxEnemyTroops!==position.enemy||!triInteger(r.enemyTroops,0,r.maxEnemyTroops)||r.armor!==position.armor)return false;
  if(!Array.isArray(r.dice)||r.dice.length!==8||!r.dice.every((d,i)=>d&&d.kind===triKinds[i]&&typeof d.held==='boolean'&&
    (r.rollsUsed?triSides[i].includes(d.face):d.face===null&&!d.held)))return false;
  const a=r.assign;
  if(!Array.isArray(a)||a.length!==8||![0,1,2,7].every(i=>a[i]===null)||a[3]===a[4]||
    ![3,4].every(i=>triInteger(a[i],0,2))||![5,6].every(i=>triTargets.includes(a[i])))return false;
  if((r.phase==='battle'&&(!r.troops||!r.enemyTroops))||(r.phase==='defeat'&&(r.troops!==0||!r.enemyTroops))||
    (['reward','victory'].includes(r.phase)&&(r.enemyTroops!==0||!r.troops||(r.phase==='victory')!==(r.step===triPositions.length-1))))return false;
  return triReportOK(r);
}
