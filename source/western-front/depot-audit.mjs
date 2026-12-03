// Run from either revision with the same arguments. Successive seeds cycle through the 18 starter kits.
// node depot-audit.mjs [runs per policy, default 900] [seed offset, default 47220] [all|shops|policy]
// To repeat the original 360-run tuning sample, use 360 16380.
// The existing roll-audit.mjs estimates boss wins across play styles. This audit examines
// decisions inside each shop and compares a purchase with saving on the next position.
import {freshHQ} from './rules.mjs';
import {rollCards,rollChoices} from './roll-catalog.mjs';
import * as rules from './roll-rules.mjs';
import {cohort} from './roll-audit.mjs';
import {pathToFileURL} from 'node:url';

const kits=[];
for(const troop of rollChoices.troop){
  for(const tactic of rollChoices.tactic){
    for(const weapon of rollChoices.weapon)kits.push({troop,tactic,weapon});
  }
}
const counts=items=>Object.fromEntries(items.map(key=>[key,0]));
const hasCrew=faces=>faces.some(id=>rollCards[id].family==='troop');
function fixedSeed(index,offset){
  return (Math.imul(index+offset+1349,0x9e3779b1)^Math.imul(71,0x85ebca6b))>>>0;
}
function rollFamily(r){
  while(r.b.rollsLeft){
    if(rules.rollPreview(r).win)return;
    const families=new Set();
    const keep=r.b.slots.map(id=>{
      const family=rollCards[id].family;
      if(families.has(family))return false;
      families.add(family);
      return true;
    });
    if(families.size===3||keep.every(Boolean))return;
    for(let i=0;i<keep.length;i++){
      if(r.b.held[i]!==keep[i])rules.rollKeep(r,i);
    }
    if(!rules.rollAgain(r))return;
  }
}
function finishPosition(r,stats){
  while(r.phase==='battle'){
    rollFamily(r);
    const p=rules.rollPreview(r);
    if(stats){
      stats.issuedTurns++;
      if(!hasCrew(r.b.slots))stats.noTroopTurns++;
      if(p.strikeout)stats.strikeouts++;
      if(p.combos.length)stats.comboTurns++;
      for(const line of p.combos){
        const name=line.split(' · ')[0];
        stats.comboTypes[name]=(stats.comboTypes[name]||0)+1;
      }
      if(p.links?.length)stats.linkedTurns++;
    }
    rules.rollCommit(r);
  }
}
function march(r){
  if(!rules.rollMarch(r,r.step===4?'hospital':undefined))throw Error('Invalid shop exit');
}
function legalOffers(r){
  return r.offers.flatMap((item,index)=>{
    let replacement;
    if(item.kind==='face'&&r.deck.length>=14){
      const focus=Object.values(r.loadout);
      const options=r.deck.map((id,slot)=>({
        id,slot,copies:r.deck.filter(face=>id===face).length,starter:focus.includes(id)
      })).filter(option=>option.id!==item.id);
      options.sort((a,b)=>b.copies-a.copies||Number(a.starter)-Number(b.starter));
      replacement=options[0]?.slot;
    }
    return rules.rollBuyReason(r,index,replacement)?[]:[{item,index,replacement}];
  });
}
function value(r,option,style){
  const o=option.item,focus=Object.values(r.loadout);
  if(o.kind==='heal'||o.kind==='ration'){
    if(r.troops<=r.max*.43)return o.kind==='ration'?18:20;
    const missing=r.max-r.troops;
    if(missing>=7)return 10;
    return missing>=4?5:0;
  }
  if(o.kind==='rank'){
    const copies=r.deck.filter(id=>id===o.id).length;
    return 3+copies*1.4+(style==='specialize'&&focus.includes(o.id)?7:0);
  }
  if(o.kind==='face'){
    const rare=rollCards[o.id].rarity!=='Basic',novel=!r.deck.includes(o.id);
    let score=rare?4:2;
    if(style==='recruit'&&rare&&novel)score+=10;
    if(style==='specialize'&&focus.includes(o.id))score+=5;
    return score;
  }
  return 0;
}
function pickOffer(r,options,style){
  const rated=options.map(option=>({option,score:value(r,option,style)}));
  rated.sort((a,b)=>b.score-a.score||a.option.item.price-b.option.item.price||a.option.index-b.option.index);
  return rated[0]?.score>=5?rated[0].option:null;
}
function counterfactual(r,choice){
  const saved=structuredClone(r),bought=structuredClone(r);
  if(!rules.rollBuy(bought,choice.index,choice.replacement))throw Error('Illegal test purchase');
  march(saved);
  march(bought);
  finishPosition(saved);
  finishPosition(bought);
  return {wins:Number(bought.won>r.won)-Number(saved.won>r.won),troops:bought.troops-saved.troops};
}
// Probe a clone so today's shopping policy and tomorrow's encounter stay matched.
// Alternate untouched counters with a sold rotating item when funds permit.
function inspectRestock(r,style,stats){
  if(!r.shopRestock)return;
  const before=structuredClone(r);
  if(stats.shops%2===0){
    const first=legalOffers(before).find(o=>o.index>=2&&before.supply>=o.item.price+before.shopRestock.price);
    if(first)rules.rollBuy(before,first.index,first.replacement);
  }
  if(rules.rollRestockReason(before))return;
  const refreshed=structuredClone(before);
  const price=refreshed.shopRestock.price;
  const hadPick=!!pickOffer(before,legalOffers(before),style);
  if(!rules.rollRestock(refreshed)||refreshed.supply!==before.supply-price)throw Error('Restock price mismatch');
  const wouldPick=!!pickOffer(refreshed,legalOffers(refreshed),style);
  if(rules.rollRestock(refreshed))throw Error('Restock repeated');
  stats.restock.tests++;
  stats.restock.bankToBuy+=Number(!hadPick&&wouldPick);
  stats.restock.buyToBank+=Number(hadPick&&!wouldPick);
  before.offers.forEach((old,index)=>{
    const now=refreshed.offers[index];
    if(index<2||old.sold){
      if(JSON.stringify(now)!==JSON.stringify(old))throw Error('Restock changed fixed or sold item');
      if(old.sold)stats.restock.soldPreserved++;
    }else{
      if(now.id===old.id)throw Error('Restock repeated an unsold face');
      stats.restock.rotated++;
    }
  });
  march(before);
  march(refreshed);
  if(before.rng!==refreshed.rng||before.b.slots.join()!==refreshed.b.slots.join())throw Error('Restock perturbed the next roll');
}
function shopVisit(r,style,stats){
  const options=legalOffers(r);
  stats.shops++;
  stats.articles+=r.offers.length;
  stats.legal+=options.length;
  stats.choices+=Number(options.length>=2);
  stats.noChoices+=Number(options.length===0);
  const desirable=options.filter(option=>value(r,option,style)>=5);
  stats.viableChoices+=Number(desirable.length>=2);
  // Both items pass this policy's buy threshold and are individually affordable,
  // but the wallet forces a choice between offers of different kinds.
  const constrained=desirable.some((left,index)=>desirable.slice(index+1).some(right=>
    left.item.kind!==right.item.kind&&left.item.price+right.item.price>r.supply));
  stats.budgetTradeoffs+=Number(constrained);
  inspectRestock(r,style,stats);
  let basket=0;
  const first=pickOffer(r,options,style);
  if(first){
    const result=counterfactual(r,first);
    const group=stats.paired[first.item.kind]??={n:0,wins:0,troops:0,improved:0,worse:0};
    group.n++;
    group.wins+=result.wins;
    group.troops+=result.troops;
    group.improved+=Number(result.wins>0||(!result.wins&&result.troops>0));
    group.worse+=Number(result.wins<0||(!result.wins&&result.troops<0));
  }
  let optionsNow=options;
  while(true){
    const choice=pickOffer(r,optionsNow,style);
    if(!choice)break;
    const cost=choice.item.price,kind=choice.item.kind;
    if(!rules.rollBuy(r,choice.index,choice.replacement))throw Error('Illegal basket');
    stats.spent+=cost;
    stats.bought[kind]=(stats.bought[kind]||0)+1;
    stats.rarity[rollCards[choice.item.id]?.rarity||'Recovery']++;
    basket++;
    optionsNow=legalOffers(r);
  }
  stats.skipped+=Number(!basket);
  stats.voluntarySkips+=Number(!basket&&options.length>0);
  stats.multiBuys+=Number(basket>=2);
  stats.exitSupply+=r.supply;
}
export function inspectShops(n,offset,style){
  const stats={style,runs:n,shops:0,articles:0,legal:0,choices:0,noChoices:0,viableChoices:0,budgetTradeoffs:0,skipped:0,voluntarySkips:0,multiBuys:0,spent:0,
    exitSupply:0,bought:{},rarity:counts(['Recovery','Basic','Rare','Unique']),paired:{},wins:0,bossArrivals:0,clears:0,finalRoster:0,fullRosters:0,
    issuedTurns:0,noTroopTurns:0,strikeouts:0,comboTurns:0,linkedTurns:0,comboTypes:{},endSizes:{},
    restock:{tests:0,bankToBuy:0,buyToBank:0,soldPreserved:0,rotated:0}};
  for(let i=0;i<n;i++){
    const r=rules.rollStart(freshHQ(),0,fixedSeed(i,offset),kits[i%kits.length]);
    while(r.phase==='battle'||r.phase==='shop'){
      if(r.phase==='battle'){
        finishPosition(r,stats);
      }else{
        shopVisit(r,style,stats);
        march(r);
      }
    }
    stats.wins+=Number(r.won===10);
    stats.clears+=r.won;
    stats.finalRoster+=r.deck.length;
    stats.fullRosters+=Number(r.deck.length===14);
    stats.bossArrivals+=Number(r.won>=9);
    stats.endSizes[r.deck.length]=(stats.endSizes[r.deck.length]||0)+1;
  }
  return stats;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [nArg='900',offsetArg='47220',which='all']=process.argv.slice(2);
  const n=Number(nArg),offset=Number(offsetArg);
  if(!Number.isInteger(n)||n<1||!Number.isInteger(offset)||!['all','shops','policy'].includes(which))throw Error('Use whole run counts and seed offsets; choose all, shops or policy.');
  for(const style of ['balanced','specialize','recruit']){
    if(which!=='policy')console.log(JSON.stringify({type:'shops',offset,...inspectShops(n,offset,style)}));
    if(which!=='shops')for(const battle of ['learn','study']){
      const c=cohort(n,battle,'fresh',0,offset,style);
      console.log(JSON.stringify({type:'policy',n,offset,battle,style,wins:c.wins,bossArrivals:c.bossArrivals,cleared:c.cleared,byBuild:c.byBuild}));
    }
  }
}
