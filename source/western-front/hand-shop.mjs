import {tdStamp} from './triad-dice.mjs';

// Prices are in operation Supply. Only the first rank of a replacement changes the physical die.
const handStock=[
  {id:'carbine',name:'Carbine',type:'Weapon training',kind:'weapon',costs:[4,6,8],rankUp:'Adds attack before the multiplier when a soldier carries the Carbine.'},
  {id:'sapper',name:'Sapper',type:'Soldier',kind:'person',costs:[6,5,7],intro:'Replace Rifleman on special die I. Sends up to 20 attack through armor. Full House adds 20 more penetration.',rankUp:'Adds attack whenever the Sapper fights.'},
  {id:'burstRifle',name:'Burst rifle',type:'Weapon',kind:'weapon',costs:[6,5,7],intro:'Replace Service rifle on special die II. When carried, Three of a kind or Large straight adds 10 attack.',rankUp:'Adds attack when a soldier carries the Burst rifle.'},
  {id:'crossfire',name:'Crossfire',type:'Ability training',kind:'tactic',costs:[4,6,8],rankUp:'Adds attack before the multiplier when a soldier uses Crossfire.'},
  {id:'pip6',name:'Six face',type:'Number die training',kind:'number',costs:[4,6,8],rankUp:'Adds attack once before the multiplier with a soldier and two or more scoring sixes.'},
  {id:'sandbags',name:'Sandbag rolls',type:'Material',kind:'material',costs:[16],intro:'Block one extra enemy hit on the first hand at every position.'}
];
const handStockById=Object.fromEntries(handStock.map(item=>[item.id,item]));
export function handSupply(run){
  return run?.skirmish?(run.shop?.supply??(run.hqCard==='quartermaster'?7:4)):0;
}
export function handShopRank(run,id){
  return run?.shop?.items?.[id]?.rank||0;
}
export function handShopIssued(run,id){
  const item=run?.shop?.items?.[id];
  return !!item&&item.from<=run.step;
}
export function handShopInventory(run){
  return handStock.filter(item=>handShopRank(run,item.id)>0).map(item=>{
    const rank=handShopRank(run,item.id);
    const training=rank-(item.intro?1:0);
    const effects=[item.intro,training>0?'+'+(training*5)+' attack. '+item.rankUp:''].filter(Boolean);
    const status=handShopIssued(run,item.id)?(item.costs.length>1?'Rank '+rank:'Issued'):'Next position';
    return {id:item.id,name:item.name,status,effect:effects.join(' ')};
  });
}
export function handShopOpen(run){
  return !!run?.skirmish&&(run.phase==='reward'||(run.phase==='battle'&&run.turn===1&&run.rollsUsed===0));
}
function handWallet(run){
  return run.shop??={supply:handSupply(run),items:{}};
}
export function handShopBuy(run,id){
  const item=Object.hasOwn(handStockById,id)?handStockById[id]:null;
  if(!item||!handShopOpen(run))return false;
  const rank=handShopRank(run,id),cost=item.costs[rank];
  if(cost===undefined||handSupply(run)<cost)return false;
  const wallet=handWallet(run);
  wallet.supply-=cost;
  wallet.items[id]={rank:rank+1,from:wallet.items[id]?.from??(run.step+Number(run.phase==='reward'))};
  return true;
}
export function handShopCredit(run,report,scoreSupply=0){
  if(!run.skirmish)return null;
  // Enemy health only decreases. Each threshold pays exactly once during a position.
  const half=report.maxEnemyHP/2;
  const milestone=report.beforeEnemyHP>half&&report.afterEnemyHP<=half?1:0;
  const capture=report.win?3:0;
  const quickDraw=run.supplyRun?.bag&&run.rollsUsed<3&&report.activeFaces?.includes('pistol')?2:0;
  const crate=run.supplyRun?.bag&&run.step===0&&report.afterEnemyHP<=half&&!run.supplyRun.bag.claimed?2:0;
  if(crate)run.supplyRun.bag.claimed=1;
  const active=run.supplyRun?.bag?report.activeFaces||[]:[];
  const courier=Number(active.includes('courier')&&report.groundGain>0);
  const salvage=active.includes('salvage')&&report.beforeArmor>0&&!report.endArmor?2:0;
  const total=scoreSupply+milestone+capture+quickDraw+crate+courier+salvage;
  handWallet(run).supply+=total;
  return {scorecard:scoreSupply,milestone,capture,total,...(quickDraw?{quickDraw}:{}),...(crate?{crate}:{}),...(courier?{courier}:{}),...(salvage?{salvage}:{})};
}
export function handShopValid(run){
  const shop=run?.shop;
  if(shop===undefined)return true;
  if(!run.skirmish||!shop||!Number.isSafeInteger(shop.supply)||shop.supply<0||
    !shop.items||typeof shop.items!=='object'||Array.isArray(shop.items))return false;
  return Object.entries(shop.items).every(([id,entry])=>{
    const item=Object.hasOwn(handStockById,id)?handStockById[id]:null;
    return item&&entry&&Number.isInteger(entry.rank)&&entry.rank>0&&entry.rank<=item.costs.length&&
      Number.isInteger(entry.from)&&entry.from>=0&&entry.from<=run.step+Number(run.phase==='reward');
  });
}
export function handShopView(run){
  if(!run?.skirmish)return '';
  const wallet=handSupply(run),open=handShopOpen(run);
  const offers=handStock.map(item=>{
    const rank=handShopRank(run,item.id),cost=item.costs[rank],maxed=cost===undefined;
    const isGear=!!item.intro;
    const desc=isGear&&!rank?item.intro:item.rankUp||item.intro;
    const scaling=item.costs.length>1&&(!isGear||rank>0);
    const bonus=5*(rank-Number(isGear));
    const change=scaling?'<span class="hsChange">Bonus attack <b>+'+bonus+(maxed?'':' → +'+(bonus+5))+'</b></span>':'';
    const next=maxed?'Fully issued':isGear&&!rank?'Issue':rank===0?'Train I':'Train '+['I','II','III'][rank];
    const owned=rank?' · '+(isGear&&item.costs.length===1?'Issued':'Rank '+rank):'';
    const art=item.kind==='material'?'<span class="hsBags"><i></i><i></i><i></i></span>':tdStamp(item.id,item.kind,false);
    const label=maxed?next:next+' · '+cost+' Supply';
    return '<article class="hsItem"><span class="hsStamp hs-'+item.kind+'" aria-hidden="true">'+art+'</span><div class="hsText"><small>'+item.type+owned+'</small><h4>'+item.name+'</h4><p>'+desc+'</p>'+change+
      '<button type="button" data-do="huBuyGear" data-id="'+item.id+'"'+(maxed||!open||wallet<cost?' disabled':'')+' aria-label="'+item.name+' · '+label+'">'+label+'</button></div></article>';
  }).join('');
  return '<section class="hsDepot" aria-label="Field shop"><header><h3>Field shop</h3><b>'+wallet+' Supply</b></header><p class="hsIntro">'+
    (open?'Gear lasts this operation.':'Shop before the first throw at a new position, or after clearing one.')+
    ' Earn 1 Supply at half enemy health, 3 for a capture, and 1 per 15 scorecard points.</p><div class="hsGrid">'+offers+'</div></section>';
}
