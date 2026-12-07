// Each named die has six faces. The company die keeps a small kit playable.
export const bagCatalog={
  person:{
    scout:['Scout','Move forward 1. Add 10 attack when carrying a Carbine.'],
    medic:['Medic','Bring back 1 troop lost on the previous hand.'],
    engineer:['Engineer','Up to 20 of your attack hits enemy health through armor.'],
    veteran:['Veteran','Add 10 attack if the enemy has already lost health.'],
    spotter:['Spotter','Up to 10 attack gets past armor. Carry a Mortar for its +10 range bonus anywhere.'],
    rifleman:['Rifleman','Add 10 attack when carrying a Service rifle or Support gun.'],
    sapper:['Sapper','Pierce 20 armor. Add 10 attack if your last hand removed armor here.'],
    courier:['Courier','Earn 1 Supply if you move forward this hand. Stacks with Pistol pay.']
  },
  weapon:{
    pistol:['Pistol','10 attack. Attack on throw 1 or 2 to earn 2 extra Supply.'],
    carbine:['Carbine','Move forward 1. Add 10 attack, or 20 when carried by a Scout.'],
    automatic:['Support gun','10 attack, or 30 when your rolled combination is Chance.'],
    mortar:['Field mortar','20 attack. Add 10 on good ground or with a Spotter. Its barrage blocks 1 hit next hand here.'],
    bazooka:['Launcher','10 attack. Up to 40 of your squad’s attack hits enemy health through armor.'],
    rifle:['Service rifle','10 attack. Add 10 on good ground and 10 with a Rifleman.'],
    marksman:['Scoped rifle','10 attack and 10 armor piercing. Add 10 attack at half enemy health or less.'],
    burstRifle:['Burst rifle','10 attack. Three of a kind adds 10 before multiplication. A large straight also adds 10.']
  },
  tactic:{
    smoke:['Smoke screen','Block up to 2 hits from the next enemy reply.'],
    advance:['Advance','Move forward 2. On good ground your squad blocks 1 extra hit.'],
    crossfire:['Crossfire','Add 10 attack if you roll a soldier and the enemy starts the hand with 2 or more reply dice.'],
    flank:['Flank','Gain 1 ground. On good ground the whole attack bypasses armor.'],
    rally:['Rally','Block 1 hit and recover one troop lost to the last reply.'],
    precision:['Called shot','Pierce 10 armor with a soldier. A Full house also adds 10 attack.'],
    counter:['Counterattack','With a soldier, add 20 attack if your last hand blocked a hit here.'],
    salvage:['Salvage','With a soldier, earn 2 Supply if this attack breaks the last armor.']
  }
};
export const bagRoles=Object.keys(bagCatalog);
export const bagRole=id=>bagRoles.find(role=>Object.hasOwn(bagCatalog[role],id));
const bagFinds={marksman:'Scoped rifle',rifleman:'Rifleman'};
const bagHasFinds=bag=>bag?.edition===2||bag?.edition===3;
const bagRunStep=bag=>bag?.edition===3?30:15;
const bagLinkHints={
  scout:['Three of a kind','+1 ground'],medic:['Full house','recover 1 troop'],engineer:['Full house','pierce 20 armor'],
  veteran:['Four of a kind','+10 attack'],spotter:['Three of a kind','pierce 20 armor'],sapper:['Full house','pierce 20 armor'],
  carbine:['Small Straight','+1 ground'],automatic:['Three of a kind','+10 attack'],mortar:['Full house','+10 attack'],
  bazooka:['Three of a kind','pierce 20 armor'],rifle:['Three of a kind','+10 attack'],burstRifle:['Large Straight','+10 attack'],
  smoke:['Full house','+1 cover'],advance:['Small Straight','+1 ground'],crossfire:['Full house','+10 attack'],
  flank:['Small Straight','+1 ground'],rally:['Full house','+1 cover'],precision:['Full house','+10 attack']
};
export function bagEntry(id,bag){
  const entry=bagCatalog[bagRole(id)]?.[id];
  if(bagHasFinds(bag)&&Object.hasOwn(bagFinds,id))return [entry[0],bagFindRule(bagFinds[id],bag)];
  return entry;
}
export function bagFocusRule(id){
  const role=bagRole(id),entry=bagEntry(id);
  if(!role||!entry)return '';
  const replaced=role==='person'?'weapon':'soldier';
  return '4 '+entry[0]+' faces instead of 3. One '+replaced+' face on its die becomes '+entry[0]+'.';
}
export function bagFindBoon(bag,active,values){
  const scoped=active.includes('marksman'),rifleman=active.includes('rifleman');
  if(!bagHasFinds(bag)||(!scoped&&!rifleman))return null;
  const counts=[0,0,0,0,0,0];
  for(const value of values)counts[value-1]++;
  let consecutive=0,longest=0;
  for(const count of counts){
    consecutive=count?consecutive+1:0;
    longest=Math.max(longest,consecutive);
  }
  const matchBonus=scoped?15*(Math.max(...counts)-1):0;
  const runBonus=rifleman?bagRunStep(bag)*Math.max(0,longest-2):0;
  if(!matchBonus&&!runBonus)return null;
  const names=[];
  if(matchBonus)names.push(bagFinds.marksman);
  if(runBonus)names.push(bagFinds.rifleman);
  return {name:names.join(' + '),damagePoints:matchBonus+runBonus,cover:0};
}
export function bagFindTrigger(bag,active,values){
  if(!bagHasFinds(bag)||!Array.isArray(values))return '';
  const counts=[0,0,0,0,0,0];
  for(const value of values)if(Number.isInteger(value)&&value>=1&&value<=6)counts[value-1]++;
  const parts=[];
  if(active.includes('marksman')){
    const size=Math.max(...counts),value=counts.indexOf(size)+1,bonus=15*(size-1);
    if(bonus)parts.push((size===2?'Pair of '+value+'s':size+' matching '+value+'s')+' +'+bonus);
  }
  if(active.includes('rifleman')){
    let start=0,bestStart=0,length=0,best=0;
    for(let i=0;i<counts.length;i++){
      if(counts[i]){if(!length)start=i+1;length++;}
      else length=0;
      if(length>best){best=length;bestStart=start;}
    }
    const bonus=bagRunStep(bag)*Math.max(0,best-2);
    if(bonus)parts.push(bestStart+'–'+(bestStart+best-1)+' run +'+bonus);
  }
  return parts.join(' · ');
}
export function bagFindRule(name,bag){
  if(typeof name!=='string')return '';
  const names=name.split(' + '),rules=[];
  if(names.includes(bagFinds.marksman))rules.push('A carried rifle adds 15 attack for each extra die in your largest matching group.');
  if(names.includes(bagFinds.rifleman)){
    const step=bagRunStep(bag);
    rules.push('Roll this soldier with 3 consecutive numbers for +'+step+' attack, 4 for +'+(step*2)+', or 5 for +'+(step*3)+'.');
  }
  return rules.join(' ');
}
export const bagStarters=role=>Object.keys(bagCatalog[role]).slice(0,3);
export function bagNew(picks){
  if(!Array.isArray(picks)||picks.length!==3||!picks.every((id,i)=>bagStarters(bagRoles[i]).includes(id)))throw new Error('Choose one starter in each category');
  return {edition:3,items:picks.map(id=>({id,trained:false})),claimed:0};
}
export function bagValid(bag){
  return !!bag&&(bag.edition===undefined||bagHasFinds(bag))&&Number.isInteger(bag.claimed)&&bag.claimed>=0&&bag.claimed<=3&&Array.isArray(bag.items)&&
    bag.items.every(item=>item&&bagRole(item.id)&&typeof item.trained==='boolean')&&
    bagMarksValid(bag)&&new Set(bag.items.map(x=>x.id)).size===bag.items.length&&bagRoles.every(role=>{
      const count=bag.items.filter(x=>bagRole(x.id)===role).length;
      return count>=1&&count<=2;
    });
}
function bagRandom(seed){
  let n=seed>>>0;
  return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
}
function bagShuffle(array,random){
  for(let i=array.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [array[i],array[j]]=[array[j],array[i]];
  }
  return array;
}
function bagIssuedFind(run){
  const bag=run.supplyRun?.bag;
  if(!bagHasFinds(bag)||run.step!==1||run.turn!==1||bag.items.length!==4)return null;
  const id=bag.items.at(-1).id;
  return Object.hasOwn(bagFinds,id)?id:null;
}
export function bagDraw(run){
  const items=run.supplyRun.bag.items;
  const random=bagRandom(run.seed^Math.imul(run.turn,0x85ebca6b)^Math.imul(run.step+1,0xc2b2ae35));
  const dice=[null,...items].map(item=>{
    const pick=role=>{
      if(item&&bagRole(item.id)===role)return item.id;
      const group=items.filter(x=>bagRole(x.id)===role);
      return group[Math.floor(random()*group.length)].id;
    };
    const [p,w,t]=bagRoles.map(pick);
    let faces=[p,p,p,w,w,t];
    if(item){
      const extra=bagRole(item.id)==='person'?w:p;
      faces=[p,w,t,item.trained?item.id:extra,item.id,item.id];
    }
    const key=item?.id||'company';
    faces=faces.map((face,side)=>run.supplyRun.bag.marks?.[key+'-'+side]||face);
    return {key,name:item?bagEntry(item.id)[0]:'Company',faces};
  });
  bagShuffle(dice,random);
  const issued=bagIssuedFind(run);
  if(issued){
    const index=dice.findIndex(die=>die.key===issued);
    [dice[0],dice[index]]=[dice[index],dice[0]];
  }
  return dice;
}
export const bagHand=run=>bagDraw(run).slice(0,3);

// On first use, show the new find in action. Sample a real physical side so
// that individual face training, holds, and the other random rolls still work.
export function bagIssuedSide(run,slot,sides,random){
  const find=bagIssuedFind(run);
  if(!find||slot>1||run.dice[slot].face)return Math.floor(random*6);
  const matches=sides.flatMap((face,i)=>
    (slot===0?face===find:find==='marksman'&&bagRole(face)==='person')?[i]:[]
  );
  return matches.length?matches[Math.floor(random*matches.length)]:Math.floor(random*6);
}
export function bagWorkshop(run){
  const numbers=Array.from({length:5},(_,i)=>({key:'n'+(i+1),name:'Number die '+(i+1),faces:Array.from({length:6},(_,j)=>'pip'+(j+1))}));
  return numbers.concat(bagDraw(run));
}
function bagMarksValid(bag){
  if(bag.marks===undefined)return true;
  if(!bag.marks||typeof bag.marks!=='object'||Array.isArray(bag.marks))return false;
  const items=bag.items.map(x=>x.id);
  return Object.entries(bag.marks).every(([key,face])=>{
    const match=/^([a-zA-Z0-9]+)-([0-5])$/.exec(key);
    if(!match)return false;
    return /^n[1-5]$/.test(match[1])?face==='pip'+(Number(match[2])+1):
      (match[1]==='company'||items.includes(match[1]))&&items.includes(face);
  });
}
export function bagRolledMark(run,slot){
  const marks=run.supplyRun?.bag?.marks,die=run.dice[slot];
  if(!marks||!die?.face)return false;
  const key=slot<3?bagHand(run)[slot].key:'n'+(slot-2);
  const side=slot<3?die.side:Number(die.face.slice(3))-1;
  return marks[key+'-'+side]===die.face;
}
export const bagAttack=id=>id==='mortar'?20:10;
function bagDraftHint(id,bag,remove){
  if(!bagHasFinds(bag)||bag.claimed<2||id==='pass')return '';
  const kept=bag.items.map(x=>x.id).filter(item=>item!==remove).concat(id);
  const has=item=>kept.includes(item);
  if(['marksman','rifleman'].includes(id)&&has('marksman')&&has('rifleman'))return 'Matching and consecutive dice can trigger both find bonuses in one hand.';
  if(has('rifleman')&&['rifle','automatic'].includes(id)){
    return 'Your Rifleman adds 10 attack while carrying this '+bagEntry(id)[0]+'.';
  }
  if(id==='rifleman'){
    const weapon=['rifle','automatic'].find(has);
    if(weapon)return 'This Rifleman adds 10 attack with your '+bagEntry(weapon)[0]+'.';
  }
  if(['scout','carbine'].includes(id)&&has('scout')&&has('carbine'))return id==='scout'?'This Scout makes your Carbine add 20 attack.':'Your Scout makes this Carbine add 20 attack.';
  if(['spotter','mortar'].includes(id)&&has('spotter')&&has('mortar'))return id==='spotter'?'This Spotter gives your Field mortar +10 attack anywhere.':'Your Spotter gives this Field mortar +10 attack anywhere.';
  if(['counter','smoke'].includes(id)&&has('counter')&&has('smoke'))return id==='counter'?'Your Smoke screen can set up this Counterattack’s +20 attack next hand.':'This Smoke screen can set up your Counterattack’s +20 attack next hand.';
  const find=has('rifleman')?'rifleman':has('marksman')?'marksman':null;
  const link=bagLinkHints[id];
  if(!find||!link)return '';
  const [pattern,effect]=link;
  const compatible=find==='rifleman'?['Small Straight','Large Straight'].includes(pattern):
    ['Three of a kind','Four of a kind','Full house'].includes(pattern);
  if(!compatible)return '';
  return pattern+' activates this die’s '+effect+' and your '+bagFinds[find]+' bonus.';
}
function bagRandomDrops(run,bag){
  const random=bagRandom(run.seed^Math.imul(bag.claimed+1,0x85ebca6b));
  const first=(run.seed+bag.claimed)%3;
  const roles=[bagRoles[first],bagRoles[(first+1)%3]];
  return roles.map((role,i)=>{
    const pool=Object.keys(bagCatalog[role]).filter(id=>!bag.items.some(x=>x.id===id));
    const rare=pool.filter(id=>!bagStarters(role).includes(id));
    const choices=i===0&&rare.length?rare:pool;
    return choices[Math.floor(random()*choices.length)];
  });
}
export function bagDraft(run){
  const bag=run.supplyRun.bag;
  if(run.phase!=='reward'||bag.claimed>=run.step+2)return null;
  const drops=bagHasFinds(bag)&&run.step===0?Object.keys(bagFinds):bagRandomDrops(run,bag);
  const options=drops.flatMap(id=>{
    const owned=bag.items.filter(x=>bagRole(x.id)===bagRole(id));
    const choice=old=>({id:old?id+'~'+old:id,name:bagEntry(id)[0],detail:(old?'Replace '+bagEntry(old)[0]+' and its training. ':'Add its die. ')+bagEntry(id,bag)[1],hint:bagDraftHint(id,bag,old)});
    return owned.length===2?owned.map(x=>choice(x.id)):[choice(null)];
  });
  options.push({id:'pass',name:'Travel light',detail:'Keep the same draw odds and collect 2 Supply.'});
  return {kind:'bag',title:'Field requisition',detail:'Pick one for this run. Three dice are drawn per hand. Two items fit per category.',options};
}
