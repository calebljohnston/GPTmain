// Each named die has six faces. The company die keeps a small kit playable.
export const bagCatalog={
  person:{
    scout:['Scout','Gain 1 ground. Carry a Carbine for 10 extra attack.'],
    medic:['Medic','Recover one troop lost to the last reply.'],
    engineer:['Engineer','Send up to 20 damage through armor.'],
    veteran:['Veteran','Gain 10 attack against a wounded position.'],
    spotter:['Spotter','Aim bypasses 10 armor. A carried mortar gets its range bonus anywhere.']
  },
  weapon:{
    pistol:['Pistol','10 attack. Fire before the third throw to earn 1 Supply, once per hand.'],
    carbine:['Carbine','20 attack and 1 ground. An equipped Scout adds another 10 attack.'],
    automatic:['Support gun','10 attack. Add 10 when the numbers score as Chance.'],
    mortar:['Field mortar','20 attack. Add 10 on good ground or with a Spotter. Its barrage blocks 1 hit next hand here.'],
    bazooka:['Launcher','10 attack. Up to 40 of the whole attack bypasses armor.']
  },
  tactic:{
    smoke:['Smoke screen','Block up to 2 enemy hits, even without a soldier.'],
    advance:['Advance','Gain 2 ground. Reaching good ground gives cover and enables range bonuses.'],
    crossfire:['Crossfire','With a soldier, add 10 attack while at least two enemies can reply.'],
    flank:['Flank','Gain 1 ground. On good ground the whole attack bypasses armor.'],
    rally:['Rally','Block 1 hit and recover one troop lost to the last reply.']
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
    new Set(bag.items.map(x=>x.id)).size===bag.items.length&&bagRoles.every(role=>{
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
export function bagHand(run){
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
    return {name:item?bagEntry(item.id)[0]:'Company',faces};
  });
  return bagShuffle(dice,random).slice(0,3);
}
export const bagAttack=id=>['carbine','mortar'].includes(id)?20:10;
export function bagDraft(run){
  const bag=run.supplyRun.bag;
  const target=run.phase==='reward'?run.step+2:Number(run.step===0&&run.enemyHP<=run.maxEnemyHP/2);
  if(!['battle','reward'].includes(run.phase)||bag.claimed>=target)return null;
  const random=bagRandom(run.seed^Math.imul(bag.claimed+1,0x85ebca6b));
  const drops=bagRoles.map((role,i)=>{
    const pool=Object.keys(bagCatalog[role]).filter(id=>!bag.items.some(x=>x.id===id));
    const rare=pool.filter(id=>!bagStarters(role).includes(id));
    const choices=i===(run.seed+bag.claimed)%3&&rare.length?rare:pool;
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
