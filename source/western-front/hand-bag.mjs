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
export const bagEntry=id=>bagCatalog[bagRole(id)]?.[id];
export const bagStarters=role=>Object.keys(bagCatalog[role]).slice(0,3);
export function bagNew(picks){
  if(!Array.isArray(picks)||picks.length!==3||!picks.every((id,i)=>bagStarters(bagRoles[i]).includes(id)))throw new Error('Choose one starter in each category');
  return {items:picks.map(id=>({id,trained:false})),claimed:0};
}
export function bagValid(bag){
  return !!bag&&Number.isInteger(bag.claimed)&&bag.claimed>=0&&bag.claimed<=3&&Array.isArray(bag.items)&&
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
  return bagShuffle(dice,random);
}
export const bagHand=run=>bagDraw(run).slice(0,3);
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
export function bagDraft(run){
  const bag=run.supplyRun.bag;
  if(run.phase!=='reward'||bag.claimed>=run.step+2)return null;
  const random=bagRandom(run.seed^Math.imul(bag.claimed+1,0x85ebca6b));
  const first=(run.seed+bag.claimed)%3;
  const roles=[bagRoles[first],bagRoles[(first+1)%3]];
  const drops=roles.map((role,i)=>{
    const pool=Object.keys(bagCatalog[role]).filter(id=>!bag.items.some(x=>x.id===id));
    const rare=pool.filter(id=>!bagStarters(role).includes(id));
    const choices=i===0&&rare.length?rare:pool;
    return choices[Math.floor(random()*choices.length)];
  });
  const options=drops.flatMap(id=>{
    const owned=bag.items.filter(x=>bagRole(x.id)===bagRole(id));
    const choice=old=>({id:old?id+'~'+old:id,name:bagEntry(id)[0],detail:(old?'Replace '+bagEntry(old)[0]+' and its training. ':'Add its die. ')+bagEntry(id)[1]});
    return owned.length===2?owned.map(x=>choice(x.id)):[choice(null)];
  });
  options.push({id:'pass',name:'Travel light',detail:'Keep the same draw odds and collect 2 Supply.'});
  return {kind:'bag',title:'Field requisition',detail:'Pick one for this run. Three dice are drawn per hand. Two items fit per category.',options};
}
