// All scored attacks and routing comparisons come from the live combat forecast.
// The readouts name a die's ingredients; the final damage belongs to its soldier.
import {triAssign,triFaces,triPreview} from './triad-rules.mjs';

const triMemberName=row=>row.name+' #'+(row.index+1);
const triUnitWord=(n,s)=>n+' '+s+(n===1?'':'s');
const triReadMount=(r,slot)=>[5,6].some(i=>r.assign[i]==='weapon:'+slot);
const triReadPersonal=(r,index)=>[5,6].some(i=>r.assign[i]==='person:'+index);
const triHasMultiplier=(row,name)=>row.multipliers.some(m=>m.name===name);

function triReadRow(row){
  return {index:row.index,name:triMemberName(row),formula:row.formula,damage:row.damage,applied:row.appliedDamage};
}
function triOneEquation(row){
  const summands=[[row.base,'base'],[row.weaponDamage,'weapon'],[row.pips,'pips'],[row.sharedBonus,'shared'],[row.footing,'ground']].filter(([value])=>value);
  const additions=summands.map(([value,source])=>value+' '+source).join(' + ');
  const shortNames={'Weapon mastery':'mastery','Matched numbers':'pair','Called shot':'called shot'};
  const factors=row.multipliers.map(m=>' ×'+m.value+' '+(shortNames[m.name]||m.name.toLowerCase())).join('');
  const base=summands.length>1&&factors?'('+additions+')':additions;
  const scaled=row.raw*row.multiplier;
  let formula=base+factors;
  if(!Number.isInteger(scaled))formula+=' → '+Math.floor(scaled)+' rounded down';
  if(row.blocked)formula+=' − '+row.blocked+' armor';
  formula+=' = '+row.damage+' damage';
  if(row.appliedDamage<row.damage)formula+=' · '+row.appliedDamage+' reaches the enemy';
  return formula;
}
function triSquadEquation(p){
  const raw=p.soldiers.reduce((n,s)=>n+s.damage,0);
  const total=p.soldiers.map(s=>s.damage).join(' + ')+' = '+raw+' damage';
  return raw===p.damage?total:total+' · '+p.damage+' reaches the enemy';
}
function triActualSupport(p,types){
  const bits=[];
  if(types.includes('ground')){
    bits.push('Ground '+p.beforeGround+' → '+p.endGround+'. '+(p.goodGround?'Weapon range active.':'Weapon range needs '+p.targetGround+'.'));
    const buffs=p.soldiers.filter(s=>s.footing>0).map(s=>triFaces[s.weapon].name+' +'+s.footing+' damage');
    if(p.goodGround&&p.armor&&p.soldiers.some(s=>s.weapon==='marksman'))buffs.push('Scoped rifle skips up to 2 armor');
    if(buffs.length)bits.push(buffs.join(' · ')+'.');
  }
  if(types.includes('cover')){
    bits.push(p.win?'Capture prevents the enemy reply.':p.cover+' total cover blocks '+Math.min(p.threat,p.cover)+' of '+p.threat+' incoming.');
  }
  if(types.includes('heal')){
    bits.push(p.heal?'Squad recovers '+triUnitWord(p.heal,'troop')+'.':'Company is at full strength before the reply.');
  }
  return bits.join(' ');
}
function triReadPerson(r,p,row){
  const face=triFaces[row.face],bits=[row.base+' base damage'],types=[];
  const personal=triReadPersonal(r,row.index);
  switch(row.face){
    case 'scout':bits.push('+'+(personal?2:1)+' ground');types.push('ground');break;
    case 'spotter':bits.push('+1 ground');types.push('ground');break;
    case 'engineer':
      bits.push('+1 cover');types.push('cover');
      if(p.armor)bits.push('skips up to '+(personal?2:1)+' armor');
      break;
    case 'medic':bits.push('heals up to '+triUnitWord(personal?2:1,'troop'));types.push('heal');break;
  }
  if(triHasMultiplier(row,'Weapon mastery'))bits.push('mastery ×1.5');
  else{
    const mastery={rifleman:'Rifle or support gun',scout:'Carbine',engineer:'Launcher',spotter:'Scope or mortar'}[row.face];
    if(mastery)bits.push(mastery+' unlocks ×1.5');
  }
  if(row.face==='veteran')bits.push(triHasMultiplier(row,'Veteran')?'unarmed ×1.25':'Unarmed + personal number unlocks ×1.25');
  return {title:triMemberName(row),badge:row.base+' damage',summary:bits.join(' · '),detail:face.description,
    support:triActualSupport(p,types),formula:triOneEquation(row),rows:[triReadRow(row)]};
}
function triReadWeapon(r,p,slot,row){
  const face=triFaces[row.weapon],mount=triReadMount(r,slot),bits=['+'+row.weaponDamage+' damage to '+triMemberName(row)],types=[];
  if(row.weapon==='carbine'){bits.push('+1 ground');types.push('ground');}
  if(row.footing)bits.push('+'+row.footing+' from range');
  if(row.weapon==='bazooka'&&p.armor)bits.push('bypasses all '+p.armor+' armor');
  if(row.weapon==='marksman'&&p.goodGround&&p.armor)bits.push('skips up to 2 armor');
  if(row.weapon==='automatic'&&mount){bits.push('+2 cover');types.push('cover');}
  if(row.weapon==='mortar'&&mount&&p.armor)bits.push('skips 1 armor');
  if(triHasMultiplier(row,'Weapon mastery'))bits.push('mastery ×1.5');
  if(triHasMultiplier(row,'Called shot'))bits.push('Called shot ×1.5');
  return {title:face.name,badge:'+'+row.weaponDamage+' damage',summary:bits.join(' · '),detail:face.description,
    support:triActualSupport(p,types),formula:triOneEquation(row),rows:[triReadRow(row)]};
}
function triReadNumber(r,p,slot){
  const value=triFaces[r.dice[slot].face].value,target=r.assign[slot],title='Number '+value;
  if(target==='unit'){
    const each=Math.floor(value/2);
    return {title,badge:'+'+each+' each',summary:'+'+each+' to all three soldiers',
      detail:value+' ÷ 2 = '+(value/2)+(value%2?', rounded down to '+each:'')+' per soldier.',
      support:'',formula:triSquadEquation(p),rows:p.soldiers.map(triReadRow)};
  }
  const mount=target.startsWith('weapon:'),index=Number(target.slice(-1));
  const row=p.soldiers[mount?r.assign[index]:index],who=triMemberName(row);
  const recipient=mount?triFaces[row.weapon].name+' on '+who:who;
  const bits=['+'+value+' to '+recipient],types=[];
  if(triHasMultiplier(row,'Matched numbers'))bits.push('matching pair ×1.5');
  if(mount&&triHasMultiplier(row,'Called shot'))bits.push('Called shot ×1.5');
  if(mount&&row.weapon==='automatic'){bits.push('gun grants 2 cover');types.push('cover');}
  if(mount&&row.weapon==='mortar'&&p.armor)bits.push('mortar skips 1 armor');
  if(!mount&&row.face==='scout'){bits.push('scout takes 2 ground');types.push('ground');}
  if(!mount&&row.face==='medic'){bits.push('medic can heal 2');types.push('heal');}
  if(!mount&&row.face==='engineer'&&p.armor)bits.push('engineer skips up to 2 armor');
  if(!mount&&triHasMultiplier(row,'Veteran'))bits.push('unarmed ×1.25');
  return {title,badge:'+'+value+' damage',summary:bits.join(' · '),detail:'Full value feeds '+who+' before multipliers. Sharing would give each soldier +'+Math.floor(value/2)+'.',
    support:triActualSupport(p,types),formula:triOneEquation(row),rows:[triReadRow(row)]};
}
function triReadTactic(r,p){
  const face=triFaces[p.tactic],all=p.soldiers;
  let rows=all,summary='',badge='',types=[];
  switch(p.tactic){
    case 'smoke':
      badge='+4 cover';summary='Squad gains 4 cover';types=['cover'];break;
    case 'advance':
      badge='+2 ground';summary='Squad advances up to 2 extra ground';types=['ground'];break;
    case 'crossfire':
      rows=all.filter(s=>triHasMultiplier(s,'Crossfire'));badge='×1.25';
      summary=rows.map(triMemberName).join(' and ')+' fire at ×1.25';break;
    case 'flank':
      badge=p.goodGround&&p.armor?'Skip armor':'+1 ground';types=['ground'];
      summary=p.goodGround&&p.armor?'The squad bypasses all '+p.armor+' armor':p.goodGround?'Squad takes up to 1 ground · enemy has no armor':'Squad takes up to 1 ground · armor bypass needs '+p.targetGround;
      break;
    case 'rally':
      badge='+2 cover';summary='Squad gains 2 cover and can recover 2 troops';types=['heal','cover'];break;
    case 'precision':
      rows=all.filter(s=>triHasMultiplier(s,'Called shot'));badge=rows.length?'×1.5':'Needs pips';
      summary=rows.length?rows.map(triMemberName).join(' and ')+(rows.length===1?' fires':' fire')+' at ×1.5':'Assign a number to a weapon to activate Called shot';
      break;
  }
  return {title:face.name,badge,summary,detail:face.description,support:triActualSupport(p,types),
    formula:rows.length===1?triOneEquation(rows[0]):triSquadEquation(p),rows:rows.map(triReadRow)};
}

export function triDieReadout(run,index,forecast=triPreview(run)){
  const p=forecast;
  if(!p.ready||!Number.isInteger(index)||index<0||index>=8)return {title:'Unrolled',badge:'',summary:'Roll to reveal this face.',detail:'',formula:'',support:'',rows:[]};
  let readout;
  if(index<3)readout=triReadPerson(run,p,p.soldiers[index]);
  else if(index<5)readout=triReadWeapon(run,p,index,p.soldiers.find(s=>s.weaponIndex===index));
  else if(index<7)readout=triReadNumber(run,p,index);
  else readout=triReadTactic(run,p);
  if(p.combo?.slots.includes(index)){
    const c=p.combo;
    readout.comboLine='Part of '+c.name+' ×'+c.multiplier+' · +'+c.bonus+' squad damage before the enemy troop cap.';
    readout.support=[readout.comboLine,readout.support].filter(Boolean).join(' ');
  }
  return readout;
}

export function triRouteReadout(run,index,target,forecast=triPreview(run)){
  const next={...run,assign:run.assign.slice()};
  if(!forecast.ready||!triAssign(next,index,target))return null;
  const p=triPreview(next),before=forecast;
  const rows=[];
  for(const s of p.soldiers){
    const a=before.soldiers[s.index];
    if(a.weaponIndex!==s.weaponIndex||a.formula!==s.formula||a.appliedDamage!==s.appliedDamage||a.bypass!==s.bypass){
      rows.push({...triReadRow(s),before:a.damage,previousDamage:a.damage,beforeApplied:a.appliedDamage,change:s.damage-a.damage});
    }
  }
  const summary='Attack '+(before.damage===p.damage?p.damage+' damage':before.damage+' → '+p.damage+' damage');
  const delta=[];
  if(before.endGround!==p.endGround)delta.push('Ground '+before.endGround+' → '+p.endGround);
  if(before.cover!==p.cover)delta.push('Cover '+before.cover+' → '+p.cover);
  if(before.heal!==p.heal)delta.push('Healing '+before.heal+' → '+p.heal);
  if(before.losses!==p.losses)delta.push('Losses '+before.losses+' → '+p.losses);
  if(before.win!==p.win)delta.push(p.win?'Captures before the reply':'Enemy survives');
  if(before.defeat!==p.defeat)delta.push(p.defeat?'Company overrun':'Company survives');
  const scores=rows.map(s=>s.name+' '+s.before+' → '+s.damage);
  return {summary,detail:[...delta,...scores].join(' · '),rows,forecast:p};
}
