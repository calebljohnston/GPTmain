import {bagValid,bagWorkshop,bagHand,bagDraft,bagEntry,bagFindBoon,bagFindRule} from './hand-bag.mjs';
import {handSupply} from './hand-shop.mjs';
import {handToPoints} from './hand-points.mjs';

const supplyNames={
  recruit:'Recruit',pistol:'Pistol',scout:'Scout',carbine:'Carbine',sandbags:'Sandbags',mortar:'Field mortar',bazooka:'Launcher',
  sidearm:'Steady Sidearm',trail:'Scout Patrol',carbineDrill:'Carbine Drill',barricade:'Rally Point'
};
const supplyBoonRules={
  sidearm:'A carried Pistol and at least three matching numbers add 10 attack after the multiplier. Any Pistol qualifies, once per hand.',
  trail:'A fielded Scout and a small or large straight give 1 extra cover this hand.',
  carbineDrill:'A carried Carbine and a small or large straight add 15 attack after the multiplier.',
  barricade:'Rally and at least two matching numbers give 1 extra cover this hand.'
};
const supplyKitBoons={scout:'trail',carbine:'carbineDrill',sandbags:'barricade'};
const supplyArmory=['mortar','bazooka'];
export const supplyRiverArmorPoints=100;
// Runs issued before the scorecard volley keep the River encounter they started with.
export const supplyRiverHealth=kit=>kit.version===2?300:200;
export const supplyRiverHitAt=kit=>kit.version===2&&!kit.bag?4:3;
const supplyWeaponRules={
  pistol:'',
  carbine:'Gain 1 ground when carried.',
  mortar:'Good ground adds 10 attack before the multiplier.',
  bazooka:'Up to 40 attack goes through armor directly to enemy health.'
};
const supplyRankPoints=5;
export function supplyWeaponAttack(rank=0){return handToPoints(1)+supplyRankPoints*rank;}
export function supplyWeaponRating(id,rank=0){
  return supplyWeaponAttack(rank)+' attack when carried.'+(supplyWeaponRules[id]?' '+supplyWeaponRules[id]:'');
}
export function supplyDieWeaponRank(kit,slot,id){return slot===0&&kit.weapon.id===id?kit.weapon.rank:0;}
const supplyTrainingPrices=[4,6,8];
export const supplyName=id=>Object.hasOwn(supplyNames,id)?supplyNames[id]:'';
export const supplyBoonRule=(id,bag)=>Object.hasOwn(supplyBoonRules,id)?supplyBoonRules[id]:bagFindRule(id,bag);
export function supplyKitNew(){
  return {version:2,crate:null,boon:null,weapon:{id:'pistol',rank:0},reserve:null,armory:false};
}
function supplyWeaponValid(item){
  return item&&['pistol',...supplyArmory].includes(item.id)&&Number.isInteger(item.rank)&&item.rank>=0&&item.rank<=3;
}
export function supplyKitValid(run){
  if(!Object.hasOwn(run,'supplyRun'))return true;
  const k=run.supplyRun;
  if(k?.bag)return k.version===2&&bagValid(k.bag)&&Number.isInteger(k.reinforcedAt??0)&&(k.reinforcedAt??0)>=0&&(k.reinforcedAt??0)<=2;
  if(!k||(k.version!==undefined&&k.version!==2)||!supplyWeaponValid(k.weapon)||typeof k.armory!=='boolean')return false;
  if(k.crate!==null&&!Object.hasOwn(supplyKitBoons,k.crate))return false;
  if(k.boon!==null&&(!k.crate||!['sidearm',supplyKitBoons[k.crate]].includes(k.boon)))return false;
  if(k.armory&&!k.boon)return false;
  if(!k.armory&&(k.weapon.id!=='pistol'||k.reserve!==null))return false;
  if(k.reserve!==null&&(!supplyWeaponValid(k.reserve)||k.reserve.id===k.weapon.id))return false;
  if(k.weapon.id!=='pistol'&&!k.reserve)return false;
  return k.reinforcedAt===undefined||(Number.isInteger(k.reinforcedAt)&&k.reinforcedAt>=0&&k.reinforcedAt<=2);
}
export function supplyProgressValid(run){
  if(!supplyKitValid(run))return false;
  const k=run.supplyRun;
  if(!k)return true;
  if(k.bag)return k.bag.claimed<=3&&(run.step===0||k.bag.claimed>=run.step+1);
  const boundary=run.step+Number(run.phase==='reward');
  if((k.reinforcedAt??0)>boundary)return false;
  if(run.step===0)return !k.armory&&(!k.boon||run.phase==='reward')&&(!k.crate||run.enemyHP<=run.maxEnemyHP/2);
  if(!k.boon)return false;
  if(run.step===1)return !k.armory||run.phase==='reward';
  return run.step===2&&k.armory;
}
export function supplySides(run,slot){
  if(!run.supplyRun||slot<0||slot>2)return null;
  if(run.supplyRun.bag)return bagHand(run)[slot].faces;
  const kit=run.supplyRun,weapon=slot===0?kit.weapon.id:'pistol';
  return ['recruit',slot===1&&kit.crate==='scout'?'scout':'recruit',weapon,
    slot===1&&kit.crate==='carbine'?'carbine':weapon,'advance','rally'];
}
export function supplyTraining(run,plan){
  const weapon=run.supplyRun?.weapon;
  if(!weapon?.rank||!plan.specials?.some(s=>s.slot===0&&s.active&&s.face===weapon.id))return null;
  return {slot:0,points:supplyRankPoints*weapon.rank};
}
export function supplyBoon(run,plan,pattern){
  if(!pattern?.values)return null;
  if(run.supplyRun?.bag)return bagFindBoon(run.supplyRun.bag,plan.activeFaces||[],pattern.values);
  const boon=run.supplyRun?.boon;
  if(!boon)return null;
  const active=plan.activeFaces||[];
  const straight=['smallStraight','largeStraight'].includes(pattern.key);
  const repeat=Math.max(...pattern.values.map(n=>pattern.values.filter(v=>v===n).length));
  let damagePoints=0,cover=0;
  if(boon==='sidearm'&&active.includes('pistol')&&repeat>=3)damagePoints=10;
  else if(boon==='carbineDrill'&&active.includes('carbine')&&straight)damagePoints=15;
  else if(boon==='trail'&&active.includes('scout')&&straight)cover=1;
  else if(boon==='barricade'&&active.includes('rally')&&repeat>=2)cover=1;
  return cover||damagePoints?{name:supplyName(boon),damagePoints,cover}:null;
}
function supplyExchangeText(kit,id){
  const rank=Math.min(1,kit.weapon.rank);
  const drop=kit.reserve?' Discards your reserved '+supplyName(kit.reserve.id)+' (rank '+kit.reserve.rank+').':'';
  return supplyWeaponRating(id,rank)+' Equip at rank '+rank+' on both weapon faces of die I. '+
    'Reserve '+supplyName(kit.weapon.id)+' at rank '+kit.weapon.rank+' ('+supplyWeaponAttack(kit.weapon.rank)+' attack).'+drop;
}
export function supplyDraft(run){
  const k=run?.supplyRun;
  if(!k||!['battle','reward'].includes(run.phase))return null;
  if(k.bag)return bagDraft(run);
  if(run.step===0&&!k.crate&&run.enemyHP<=run.maxEnemyHP/2){
    return {kind:'crate',title:'Field crate',detail:'Choose one free find. Equipment changes take effect on your next hand.',options:[
      {id:'scout',name:'Scout',detail:'Die II · replace one Recruit face with a Scout. Gain 1 ground when rolled.'},
      {id:'carbine',name:'Carbine',detail:supplyWeaponRating('carbine')+' Replaces one '+supplyWeaponAttack()+'-attack Pistol face on die II.'},
      {id:'sandbags',name:'Sandbags',detail:'Keep your current dice. Block one more hit on the first hand at each remaining position.'}
    ]};
  }
  if(run.phase!=='reward')return null;
  if(run.step===0&&k.crate&&!k.boon){
    return {kind:'boon',title:'Choose a boon',detail:'Your choice lasts this operation and can trigger once each hand.',options:
      ['sidearm',supplyKitBoons[k.crate]].map(id=>({id,name:supplyName(id),detail:supplyBoonRule(id)}))};
  }
  if(run.step===1&&k.boon&&!k.armory){
    return {kind:'armory',title:'Field armory',detail:'River Crossing · '+supplyRiverHealth(k)+' health · '+supplyRiverArmorPoints+' armor. The Launcher can hit health through armor and reduce the enemy reply.',options:[
      {id:'keep',name:'Keep '+supplyName(k.weapon.id),detail:supplyWeaponRating(k.weapon.id,k.weapon.rank)+' Keep both faces on die I and your reserve slot open.'},
      ...supplyArmory.map(id=>({id,name:supplyName(id),detail:supplyExchangeText(k,id)}))
    ]};
  }
  return null;
}
function supplyEquip(kit,id){
  kit.reserve=kit.weapon;
  kit.weapon={id,rank:Math.min(1,kit.reserve.rank)};
}
export function supplyChoose(run,id){
  const draft=supplyDraft(run);
  if(!draft?.options.some(o=>o.id===id))return false;
  const kit=run.supplyRun;
  if(draft.kind==='bag'){
    if(id==='pass'){
      const wallet=run.shop??={supply:handSupply(run),items:{}};
      wallet.supply+=2;
    }else{
      const [add,remove]=id.split('~');
      if(remove&&kit.bag.marks){
        for(const [key,face] of Object.entries(kit.bag.marks))if(key.startsWith(remove+'-')||face===remove)delete kit.bag.marks[key];
      }
      kit.bag.items=kit.bag.items.filter(x=>x.id!==remove).concat({id:add,trained:false});
    }
    kit.bag.claimed=run.step+2;
  }else if(draft.kind==='crate')kit.crate=id;
  else if(draft.kind==='boon')kit.boon=id;
  else{
    kit.armory=true;
    if(id!=='keep')supplyEquip(kit,id);
  }
  return true;
}
function supplyAtShop(run){
  return !!run?.supplyRun&&(run.phase==='reward'||(run.phase==='battle'&&run.turn===1&&run.rollsUsed===0));
}
export function supplyCanSwap(run){
  return supplyAtShop(run)&&!!run.supplyRun.reserve;
}
export function supplySwap(run){
  if(!supplyCanSwap(run))return false;
  const k=run.supplyRun;
  [k.weapon,k.reserve]=[k.reserve,k.weapon];
  return true;
}
export function supplyTrainFace(run,key){
  if(!run?.supplyRun?.bag||!supplyAtShop(run)||handSupply(run)<4)return false;
  const bag=run.supplyRun.bag;
  const die=bagWorkshop(run).find(d=>d.faces.some((_,i)=>key===d.key+'-'+i));
  if(!die||bag.marks?.[key])return false;
  const side=Number(key.split('-')[1]);
  const wallet=run.shop??={supply:handSupply(run),items:{}};
  wallet.supply-=4;
  (bag.marks??={})[key]=die.faces[side];
  return true;
}
export function supplyOffers(run){
  const k=run?.supplyRun;
  if(!k)return [];
  const wallet=handSupply(run),open=supplyAtShop(run);
  const offers=[];
  function offer(id,name,detail,cost,eligible=true){
    offers.push({id,name,detail,cost,enabled:open&&eligible&&wallet>=cost});
  }
  if(k.bag){
    for(const item of k.bag.items.filter(x=>!x.trained&&!k.bag.marks?.[x.id+'-3'])){
      offer('focus-'+item.id,'Train '+bagEntry(item.id)[0],'Roll '+bagEntry(item.id)[0]+' more often on its die (4 of 6 sides, up from 3).',4);
    }
  }
  const rank=k.weapon.rank;
  if(!k.bag&&rank<supplyTrainingPrices.length)offer('train','Train '+supplyName(k.weapon.id),
    supplyWeaponAttack(rank)+' → '+supplyWeaponAttack(rank+1)+' attack when carried, before the multiplier. Die I · rank '+rank+' → '+(rank+1)+'.',supplyTrainingPrices[rank]);
  const day=run.step+Number(run.phase==='reward');
  if(run.troops<run.maxTroops&&k.reinforcedAt!==day)offer('reinforce','Reinforcements',
    'Recover '+Math.min(3,run.maxTroops-run.troops)+' troops now. Once per position.',5);
  if(k.armory){
    for(const id of supplyArmory){
      if(id!==k.weapon.id&&id!==k.reserve?.id)offer('buy-'+id,'Issue '+supplyName(id),supplyExchangeText(k,id),8);
    }
  }
  return offers;
}
export function supplyBuy(run,id){
  const offer=supplyOffers(run).find(o=>o.id===id);
  if(!offer?.enabled)return false;
  const k=run.supplyRun;
  const wallet=run.shop??={supply:handSupply(run),items:{}};
  wallet.supply-=offer.cost;
  if(id.startsWith('focus-'))k.bag.items.find(x=>x.id===id.slice(6)).trained=true;
  else if(id==='train')k.weapon={...k.weapon,rank:k.weapon.rank+1};
  else if(id==='reinforce'){
    k.reinforcedAt=run.step+Number(run.phase==='reward');
    run.troops=Math.min(run.maxTroops,run.troops+3);
  }else supplyEquip(k,id.slice(4));
  return true;
}
