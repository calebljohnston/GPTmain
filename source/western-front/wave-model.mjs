// Thirteen hands share one battlefield. A hand always supplies three sections.
// The dice prepare a single wave, deployed when the hand is scored.
import {handCardScores} from './hand-scorecard.mjs';

export const waveBoxes=[
  ...['Ones','Twos','Threes','Fours','Fives','Sixes'].map((name,i)=>({key:'upper'+(i+1),name,short:String(i+1)})),
  ...[['triple','Three of a kind','3×'],['quads','Four of a kind','4×'],['fullHouse','Full house','FH'],
    ['smallStraight','Small straight','S str'],['largeStraight','Large straight','L str'],['five','Yahtzee','Y'],['chance','Chance','Ch']]
    .map(([key,name,short])=>({key,name,short}))
];
export const waveFaces={
  recruit:{name:'Recruit',kind:'person',detail:'Adds 1 force and can carry one rolled weapon.'},
  scout:{name:'Scout',kind:'person',detail:'Adds 1 force, can carry one weapon and evades 1 point of fire at each post when sprinting.'},
  pistol:{name:'Pistol',kind:'weapon',detail:'A soldier can carry this for 3 extra force.'},
  carbine:{name:'Carbine',kind:'weapon',detail:'A soldier can carry this for 3 extra force and 1 evasion. Carbines are equipped first.'},
  advance:{name:'Advance',kind:'tactic',detail:'Evades 2 points of fire at each live post when sprinting.'},
  rally:{name:'Rally',kind:'tactic',detail:'Adds 1 force to the section.'}
};
const waveSpecialFaces=Object.keys(waveFaces);
const wavePostSpecs=[
  ['road-1','road','Gatehouse',70,5],['road-2','road','Gun pit',52,4],
  ['ridge-1','ridge','Lookout',36,3],['ridge-2','ridge','Blockhouse',46,3]
];
const waveInt=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const waveRoutes=['road','ridge'],waveOrders=['assault','sprint'];
function waveRandom(run){
  run.rng=(run.rng+0x6d2b79f5)>>>0;
  let value=Math.imul(run.rng^(run.rng>>>15),1|run.rng);
  value^=value+Math.imul(value^(value>>>7),61|value);
  return ((value^(value>>>14))>>>0)/4294967296;
}
export function waveNew(seed){
  const run={version:2,seed:Number(seed)>>>0,rng:Number(seed)>>>0,phase:'play',hand:1,rolls:0,route:'road',order:'assault',
    dice:Array(8).fill(null),held:Array(8).fill(false),boxes:{},depot:400,maxDepot:400,reserveBase:waveReserveBase,posts:[],last:null};
  const ridgeGuarded=waveRandom(run)<1/3;
  run.posts=wavePostSpecs.map(([id,route,name,base,standardFire],i)=>{
    const fire=ridgeGuarded?[2,3,5,4][i]:standardFire;
    const maxHP=base+Math.floor(waveRandom(run)*21)-10;
    return {id,route,name,hp:maxHP,maxHP,fire};
  });
  return run;
}
export function waveSetPlan(run,route,order){
  if(!['play','final'].includes(run.phase)||!waveRoutes.includes(route)||!waveOrders.includes(order))return false;
  run.route=route;run.order=order;return true;
}
export function waveHold(run,index){
  if(run.phase!=='play'||run.rolls===0||run.rolls>=3||!waveInt(index,0,7))return false;
  run.held[index]=!run.held[index];return true;
}
export function waveScores(run){return handCardScores({values:run.dice.slice(3)})||{};}
export function waveUpper(run){return waveBoxes.slice(0,6).reduce((sum,b)=>sum+(run.boxes[b.key]||0),0);}
export function waveTotal(run){return Object.values(run.boxes).reduce((sum,n)=>sum+n,0)+(waveUpper(run)>=63?35:0);}
export const waveReserveBase=6;
export const waveReserveStep=25;
export function waveReserve(run){return (run.reserveBase??3)+Math.floor(waveTotal(run)/waveReserveStep);}
export function waveFire(post){return Math.ceil(post.fire*post.hp/post.maxHP);}
function waveLoadout(faces,numbers,final){
  if(final)return {perSection:9,evasion:3,terms:[{name:'Reserve section',value:9}]};
  const count=id=>faces.filter(f=>f===id).length;
  const people=count('recruit')+count('scout');
  const carbines=Math.min(people,count('carbine')),weapons=carbines+Math.min(people-carbines,count('pistol'));
  const scores=handCardScores({values:numbers});
  const matches=[['five',6],['largeStraight',5],['fullHouse',4],['quads',4],['smallStraight',3],['triple',2]];
  const pattern=matches.find(([key])=>scores[key]>0);
  const terms=[{name:'Section',value:6},{name:'Soldiers',value:people},{name:'Carried weapons',value:3*weapons},{name:'Rally',value:count('rally')}];
  if(pattern)terms.push({name:waveBoxes.find(b=>b.key===pattern[0]).name,value:pattern[1]});
  return {perSection:terms.reduce((sum,t)=>sum+t.value,0),evasion:count('scout')+carbines+2*count('advance'),terms:terms.filter(t=>t.value)};
}
function waveTrace(run,sections,kind){
  const final=kind==='final',faces=final?[]:run.dice.slice(0,3),numbers=final?[]:run.dice.slice(3);
  const {perSection,evasion,terms}=waveLoadout(faces,numbers,final);
  const travelCost=(run.route==='ridge'&&run.order==='assault'?2:0)+(run.order==='sprint'?1:0);
  const force=sections*Math.max(0,perSection-travelCost);
  const report={kind,hand:run.hand,roll:run.rolls,route:run.route,order:run.order,sections,faces,numbers,
    perSection,evasion,terms,travelCost,force,beforeDepot:run.depot,afterDepot:run.depot,depotDamage:0,events:[]};
  let remaining=force;
  for(const post of run.posts){
    if(post.route!==run.route||post.hp===0||remaining===0)continue;
    const engage=run.order==='assault';
    const damage=engage?Math.min(remaining,post.hp):0;
    const loss=engage?damage:Math.min(remaining,sections*Math.max(0,waveFire(post)-evasion));
    remaining-=loss;
    report.events.push({type:engage?'post':'pass',id:post.id,before:post.hp,after:post.hp-damage,damage,loss,remaining});
    if(remaining===0)report.events.push({type:'stop',id:post.id,before:0,after:0,damage:0,loss:0,remaining});
  }
  if(remaining>0){
    report.depotDamage=Math.min(remaining,run.depot);
    report.afterDepot=run.depot-report.depotDamage;
    report.events.push({type:'depot',id:'depot',before:run.depot,after:report.afterDepot,damage:report.depotDamage,loss:0,remaining});
  }
  return report;
}
const waveSectionsPerHand=3;
export function wavePreview(run){
  if(run.phase==='final')return waveTrace(run,waveReserve(run),'final');
  if(run.phase!=='play'||!run.rolls)return null;
  return waveTrace(run,waveSectionsPerHand,'file');
}
function waveApply(run,report){
  for(const e of report.events)if(e.type==='post')run.posts.find(p=>p.id===e.id).hp=e.after;
  run.depot=report.afterDepot;
  if(run.depot===0)run.phase='won';
  run.last=report;
  return report;
}
export function waveRoll(run){
  if(run.phase!=='play'||run.rolls>=3||run.held.every(Boolean))return false;
  for(let i=0;i<8;i++)if(!run.held[i]){
    const side=Math.floor(waveRandom(run)*6);
    run.dice[i]=i<3?waveSpecialFaces[side]:side+1;
  }
  run.rolls++;
  return true;
}
export function waveFile(run,key){
  if(run.phase!=='play'||!run.rolls||typeof key!=='string'||Object.hasOwn(run.boxes,key)||!waveBoxes.some(b=>b.key===key))return false;
  const points=waveScores(run)[key],before=waveTotal(run),report=wavePreview(run);
  run.boxes[key]=points;
  report.key=key;report.points=points;report.total=waveTotal(run);report.bonus=report.total-before-points;
  waveApply(run,report);
  if(run.phase==='won')return report;
  if(run.hand===13){run.phase='final';return report;}
  run.hand++;run.rolls=0;run.dice.fill(null);run.held.fill(false);return report;
}
export function waveFinal(run){
  if(run.phase!=='final')return false;
  const report=waveApply(run,waveTrace(run,waveReserve(run),'final'));
  if(run.depot>0)run.phase='lost';
  return report;
}

function waveBoxValid(key,value){
  if(!waveInt(value,0,50))return false;
  const i=waveBoxes.findIndex(b=>b.key===key);
  if(i<0)return false;
  if(i<6)return value%(i+1)===0&&value<=(i+1)*5;
  if(key==='chance'||key==='triple'||key==='quads')return value===0?key!=='chance':waveInt(value,5,30);
  return value===0||value===({fullHouse:25,smallStraight:30,largeStraight:40,five:50})[key];
}
const waveDiceValid=(dice)=>Array.isArray(dice)&&dice.length===8&&dice.every((v,i)=>i<3?typeof v==='string'&&Object.hasOwn(waveFaces,v):waveInt(v,1,6));
function waveReceiptValid(run){
  const p=run.last;
  const oldSave=run.version===1;
  if(!p)return p===null&&run.hand===1&&(!oldSave||run.rolls===0)&&run.phase==='play'&&run.depot===run.maxDepot&&run.posts.every(post=>post.hp===post.maxHP);
  if(!['throw','file','final'].includes(p.kind)||!waveRoutes.includes(p.route)||!waveOrders.includes(p.order)||
    !Array.isArray(p.faces)||!Array.isArray(p.numbers)||!Array.isArray(p.events)||p.events.length>4||
    !waveInt(p.hand,1,13)||!waveInt(p.roll,1,3)||!waveInt(p.beforeDepot,1,run.maxDepot)||p.afterDepot!==run.depot)return false;
  const final=p.kind==='final',filing=p.kind==='file',complete=Object.keys(run.boxes).length;
  // A migrated receipt records an attack that already happened under the old rules.
  // Rolls no longer replace that receipt while the player prepares the next attack.
  const oldTiming=oldSave||p.legacyTiming===true;
  if(final){
    if(p.faces.length||p.numbers.length||p.hand!==13||p.roll!==run.rolls||complete!==13||!['won','lost'].includes(run.phase))return false;
  }else if(p.faces.length!==3||p.numbers.length!==5||!waveDiceValid([...p.faces,...p.numbers]))return false;
  if(filing){
    if(typeof p.key!=='string'||!Object.hasOwn(run.boxes,p.key)||run.boxes[p.key]!==p.points||p.hand!==complete||p.total!==waveTotal(run)||
      handCardScores({values:p.numbers})[p.key]!==p.points)return false;
    const before={boxes:{...run.boxes}};delete before.boxes[p.key];
    if(p.bonus!==p.total-p.points-waveTotal(before))return false;
    if(run.phase==='play'&&(p.hand!==run.hand-1||(oldSave&&run.rolls!==0)))return false;
    if(run.phase!=='play'&&(p.hand!==run.hand||p.roll!==run.rolls))return false;
  }
  if(p.kind==='throw'&&(!oldTiming||p.hand!==run.hand||complete!==run.hand-1||
    !['play','won'].includes(run.phase)||p.roll>run.rolls||(oldSave||run.phase==='won')&&p.roll!==run.rolls))return false;
  const sameThrow=!final&&p.hand===run.hand&&p.roll===run.rolls;
  if(sameThrow&&[...p.faces,...p.numbers].some((value,i)=>value!==run.dice[i]))return false;
  const posts=run.posts.map(post=>{
    const hit=p.events.find(e=>e?.type==='post'&&e.id===post.id);
    return hit?{...post,hp:hit.before}:post;
  });
  if(posts.some(post=>!waveInt(post.hp,0,post.maxHP)))return false;
  const history={...run,posts,hand:p.hand,rolls:p.roll,route:p.route,order:p.order,dice:[...p.faces,...p.numbers],depot:p.beforeDepot};
  let sections=waveSectionsPerHand;
  if(final)sections=waveReserve(run);
  else if(oldTiming)sections=filing?3-p.roll:1;
  const expected=waveTrace(history,sections,p.kind);
  if(!['sections','perSection','evasion','travelCost','force','depotDamage','afterDepot'].every(k=>p[k]===expected[k]))return false;
  if(!Array.isArray(p.terms)||p.terms.length!==expected.terms.length||p.terms.some((t,i)=>t?.name!==expected.terms[i].name||t.value!==expected.terms[i].value))return false;
  return p.events.length===expected.events.length&&p.events.every((e,i)=>e&&Object.keys(expected.events[i]).every(k=>e[k]===expected.events[i][k])&&
    (e.type!=='post'||run.posts.find(post=>post.id===e.id)?.hp===e.after));
}
export function waveValid(run){
  if(!run||![1,2].includes(run.version)||!waveInt(run.seed,0,4294967295)||!waveInt(run.rng,0,4294967295)||
    !['play','final','won','lost'].includes(run.phase)||!waveRoutes.includes(run.route)||!waveOrders.includes(run.order)||
    !waveInt(run.hand,1,13)||!waveInt(run.rolls,0,3)||!waveInt(run.maxDepot,100,1000)||!waveInt(run.depot,0,run.maxDepot)||
    !run.boxes||typeof run.boxes!=='object'||Array.isArray(run.boxes)||!Object.entries(run.boxes).every(([k,n])=>waveBoxValid(k,n)))return false;
  if(run.version===1?run.reserveBase!==undefined:![3,waveReserveBase].includes(run.reserveBase))return false;
  const filed=Object.keys(run.boxes).length;
  if((run.phase==='won')!==(run.depot===0))return false;
  if(run.phase==='play'&&filed!==run.hand-1||['final','lost'].includes(run.phase)&&(filed!==13||run.hand!==13))return false;
  if(run.phase==='won'&&filed!==run.hand&&filed!==run.hand-1)return false;
  if(!Array.isArray(run.held)||run.held.length!==8||run.held.some(v=>typeof v!=='boolean')||
    !Array.isArray(run.dice)||run.dice.length!==8)return false;
  if(run.rolls?!waveDiceValid(run.dice):run.dice.some(v=>v!==null)||run.held.some(Boolean))return false;
  const layout=waveNew(run.seed).posts;
  if(!Array.isArray(run.posts)||run.posts.length!==layout.length||run.posts.some((post,i)=>{
    const {id,route,name,fire,maxHP}=layout[i];
    return !post||post.id!==id||post.route!==route||post.name!==name||post.fire!==fire||
      post.maxHP!==maxHP||!waveInt(post.hp,0,post.maxHP);
  }))return false;
  return waveReceiptValid(run);
}

export function waveRestore(run){
  if(!waveValid(run))return null;
  if(run.version===2)return run;
  const restored={...run,version:2,reserveBase:3};
  if(run.last&&run.last.kind!=='final')restored.last={...run.last,legacyTiming:true};
  return restored;
}
