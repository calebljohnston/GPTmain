import {regions} from './content.mjs';

export const fieldCourses=[
  {name:'Reserve detail',cost:5,best:3,desc:'Start each operation here with 3 extra troops.'},
  {name:'Prepared positions',cost:9,best:5,desc:'Start every turn here with 1 cover.'},
  {name:'Opening orders',cost:14,best:7,desc:'Start each battle here with one extra command point.'}
];
// Additional pressure at each of the ten positions, in campaign order.
export const positionPressure=[
  [0,1,2,4,4,4,3,3,3,1],
  [1,2,3,4,4,4,4,4,4,2],
  [1,2,3,4,4,4,3,4,4,2],
  [0,1,2,3,3,3,3,3,3,1],
  [-1,0,1,2,2,2,2,2,2,0]
];
export const officers=[
  {name:'Captain Adler',requirements:{hits:8,ground:3},escape:'adds 2 pressure on the first two boss turns'},
  {name:'Major Falk',requirements:{ground:5,cover:4},escape:'adds 4 ground to the boss objective'},
  {name:'Captain Weiss',requirements:{hits:8,cover:4},escape:'adds 6 defense to the boss'}
];
export const depotIssues=['halftrack','twin','cable'];
export function regionalRecord(hq,sector){
  if(hq.regions?.[sector])return hq.regions[sector];
  const past=hq.history.filter(x=>x.sector===sector);
  return {level:0,best:Math.max(hq.cleared.includes(sector)?10:0,...past.map(x=>x.won)),runs:past.length};
}
export function trainRegion(hq,sector){
  if(!regions[sector]||(sector>0&&!hq.cleared.includes(sector-1)))return false;
  const record=regionalRecord(hq,sector),course=fieldCourses[record.level];
  if(!course||hq.marks<course.cost||record.best<course.best)return false;
  hq.marks-=course.cost;hq.regions??={};hq.regions[sector]={...record,level:record.level+1};return true;
}
// Independent seeded events keep previews, reloading and cosmetic actions from rerolling a turn.
function eventNumber(seed,position,turn,salt){
  let x=(seed^Math.imul(position+1,0x85ebca6b)^Math.imul(turn+1,0xc2b2ae35)^salt)>>>0;
  x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);
  return (x^(x>>>16))>>>0;
}
export const issuedGear={rifle:'m1',scout:'boots',radio:'cable',driver:'halftrack',leader:'boots'};
export function fieldStart(hq,sector,seed){
  return {mods:{},support:[],issued:eventNumber(seed,sector,0,171)%100<(sector===0?20:8),level:regionalRecord(hq,sector).level,route:null,issue:depotIssues[eventNumber(seed,sector,0,6)%3],
    officer:eventNumber(seed,sector,0,9)%3,meet:2+eventNumber(seed,sector,0,21)%2,status:'ahead'};
}
export function atFork(r){return !!r.field&&r.phase==='shop'&&r.step===4&&!r.field.route;}
export function rivalAt(r){return r.field&&r.step===r.field.meet&&r.field.status==='ahead'?officers[r.field.officer]:null;}
export function rivalGoal(o){return Object.entries(o.requirements).map(([key,n])=>n+' '+key).join(' and ');}
export function intercept(o,stats){return !!o&&Object.entries(o.requirements).every(([key,n])=>stats[key]>=n);}
const axes=['hits','ground','cover'];
const riskAxis={rifle:'hits',scout:'ground',sapper:'cover',medic:'cover',driver:'ground',leader:'hits',radio:'cover',m1:'hits',boots:'ground',scope:'ground',volley:'hits',mark:'hits',move:'ground',smoke:'cover',brace:'cover',rush:'ground',cable:'cover',rally:'cover',relay:'ground',halftrack:'cover',twin:'hits',colors:'cover',atlas:'ground'};
export const openings={hits:'Clear sightline',ground:'Open lane',cover:'Sheltered ground'};
export function turnOpening(r){return axes[eventNumber(r.seed,r.step,r.b.turn,43)%3];}
export function pushInfo(r,plan=r.b.plan){
  if(!r.field||!plan.length)return null;
  const card=r.b.hand[plan[plan.length-1]],axis=riskAxis[card],favored=turnOpening(r)===axis;
  const setup=plan.slice(0,-1).some(i=>axis==='hits'?r.b.hand[i]==='mark':axis==='ground'?r.b.hand[i]==='scout':r.b.hand[i]==='sapper');
  return {card,axis,odds:40+(favored?20:0)+(setup?15:0),favored,setup};
}
export function pushRoll(r){return 1+eventNumber(r.seed,r.step,r.b.turn,97)%100;}
export function togglePush(r){if(r.phase!=='battle'||!pushInfo(r))return false;r.b.push=!r.b.push;return true;}

export const specializations={
  follow:{card:'volley',name:'Follow through',text:'After Spotter, Volley also gains 4 ground.'},
  screen:{card:'volley',name:'Covering fire',text:'Each Volley gives 2 cover.'},
  leap:{card:'move',name:'Leapfrog',text:'Play a squad before Advance to gain 3 cover.'},
  guide:{card:'move',name:'Trail guide',text:'Advance with gear equipped to gain 2 extra ground.'},
  reserve:{card:'brace',name:'Reserve orders',text:'Finish with Dig in to carry a command point into the next turn.'},
  pivot:{card:'brace',name:'Countermove',text:'Play a Move before Dig in to gain 4 hits.'},
  aid:{card:'smoke',name:'Aid station',text:'After a squad card, Smoke screen recovers 2 troops.'},
  slip:{card:'smoke',name:'Slip through',text:'Play another Move before Smoke screen to gain 3 extra ground.'},
  radioNet:{card:'mark',name:'Radio net',text:'Spotter draws an extra card next turn.'},
  range:{card:'mark',name:'Range card',text:'Play Spotter with a weapon equipped for 4 extra hits.'}
};
export function workshop(r){
  if(!r.field)return [];
  const eligible=[...new Set(r.deck)].filter(card=>!r.field.mods?.[card]&&Object.values(specializations).some(mod=>mod.card===card));
  if(!eligible.length)return [];
  const card=eligible[eventNumber(r.seed,r.step,0,237)%eligible.length];
  return Object.entries(specializations).filter(([,v])=>v.card===card).map(([mod])=>({kind:'mod',id:card,mod,price:5}));
}

// Each recruited squad can help a different lead once per position. The printed trigger and amount
// are shared between the shop, company roster, turn forecast and resolution.
export const supportRoles={
  rifle:{axis:'hits',amount:4,when:'Play an Order with a weapon equipped',ready:p=>p.actions>0&&p.gear==='m1'},
  scout:{axis:'ground',amount:3,when:'Play a Move',ready:p=>p.moves>0},
  sapper:{axis:'cover',amount:3,when:'Make at least 3 cover',ready:p=>p.cover>=3},
  medic:{axis:'troops',amount:2,when:'Play a squad card and a Move',ready:p=>p.hasSquad&&p.moves>0},
  radio:{axis:'draw',amount:1,when:'Play two Orders',ready:p=>p.actions>=2&&p.extra<2},
  driver:{axis:'ground',amount:4,when:'Play a Move with gear equipped',ready:p=>p.moves>0&&!!p.gear},
  leader:{axis:'hits',amount:5,when:'Play a squad before an Order',ready:p=>p.orderedAfterSquad}
};
export function personnelOffer(r){
  const roles=r.pool.filter(id=>Object.hasOwn(supportRoles,id)).concat('medic');
  return roles[eventNumber(r.seed,r.step,0,83)%roles.length];
}
export function assistRule(id){
  const role=supportRoles[id];return role.when+' with another squad leading to '+(role.axis==='draw'?'draw 1 extra card next turn':'gain '+role.amount+' '+role.axis)+'.';
}
