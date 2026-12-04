import {fieldOrdersFor} from './field-order.mjs';
import {companies,viableCompany,companyBonus,turnDie} from './companies.mjs';
import {fieldGear,gearMatches,fieldGearOffer} from './field-gear.mjs';
import {numberEffects} from './mixed-dice.mjs';
import {regions,fronts,patterns,missions,variants} from './content.mjs';
import {fieldStart,regionalRecord,atFork,rivalAt,intercept,officers} from './campaign.mjs';
import {freshHQ,spec,intent,settle} from './rules.mjs';
import {rollCards,rollDefault,rollKitOK,rollDeck,rollRankAxis,rollTrainingOffers,rollChoices,rollLinks,issuedDice,dieBases,validBases,damageTerm,baseSides,numberIds} from './roll-catalog.mjs';

const rollDeckCap=14;
function rollRandom(r){
  let x=r.rng>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;r.rng=x>>>0;return r.rng/4294967296;
}
function rollPick(r,items){return items[Math.floor(rollRandom(r)*items.length)];}
function rollShuffle(r,items){
  const list=[...items];for(let i=list.length-1;i>0;i--){const j=Math.floor(rollRandom(r)*(i+1));[list[j],list[i]]=[list[i],list[j]];}return list;
}
export function rollStart(hq,sector,seed,loadout=rollDefault,training={},bases=null,mixed=false,company=null){
  if(!regions[sector]||(sector>0&&!hq.cleared.includes(sector-1)))throw Error('Operation locked');
  const field=fieldStart(hq,sector,seed),max=24+2*(hq.ranks.reserve||0)+(field.level>=1?3:0);
  const r={mode:'dice',sector,step:0,won:0,max,troops:max,supply:3+2*(hq.ranks.fund||0),seed:seed>>>0,rng:(seed>>>0)||1,
    loadout:{...loadout},deck:rollDeck(loadout),rank:{...training.faces},width:4+(training.slot?1:0),rolls:2+(training.reroll?1:0),
    phase:'battle',turns:0,paid:false,score:0,field,contract:null,unlocks:['radio','motor','leader'].filter(id=>hq.ranks[id]),report:null};
  if(company){r.company=company;r.paceVersion=2;}
  if(bases!==null){
    if(!validBases(bases,r.width))throw Error('Choose one base for every die.');
    if(mixed){
      if(bases.filter(id=>id==='numbers').length>1)throw Error('Choose at most one dedicated number die.');
      r.mixed=true;
    }
    r.bases=[...bases];r.deck=bases.flatMap(id=>baseSides(id,mixed));
    // The depot rewards a weapon actually carried by the company.
    r.loadout.weapon=r.deck.includes(loadout.weapon)?loadout.weapon:(r.deck.includes('m1')?'m1':'carbine');
  }
  if(hq.ranks.drill)r.rank.m1=Math.max(1,r.rank.m1||0);
  r.variant=Math.floor(rollRandom(r)*variants.length);
  r.route=regions[sector].places.map((_,i)=>({terrain:sector===0&&i===0?'farm':rollPick(r,Object.keys(fronts)),mission:rollPick(r,Object.keys(missions)),offset:Math.floor(rollRandom(r)*4),order:rollShuffle(r,Object.keys(patterns))}));
  rollBegin(r);return r;
}
export function depotWeapon(r){
  if(!r.bases||r.deck.includes(r.loadout.weapon))return r.loadout.weapon;
  return r.deck.find(id=>rollCards[id].family==='weapon')||null;
}
function rollSlot(r,i){
  if(!r.bases)return rollPick(r,r.deck);
  const side=Math.floor(rollRandom(r)*6);
  r.b.sides[i]=side;return r.deck[6*i+side];
}
function rollNewTurn(r){
  const b=r.b;
  if(r.bases)b.sides=[];
  delete b.aimBattery;
  delete b.order;
  b.slots=Array.from({length:r.width},(_,i)=>rollSlot(r,i));
  if(r.mixed)b.power='high';
  b.held=Array(r.width).fill(false);b.prefer=null;
  b.rollsLeft=r.rolls-1;b.rollNumber=1;
  b.enemy=intent(r);
}
export function rollSpec(r){
  const s=spec(r);
  if(r.sector===0&&r.step>=3){
    s.base-=s.boss?2:1;s.defense-=s.boss?4:2;s.target-=s.boss?3:2;
  }
  if(r.bases&&r.sector===0&&s.boss){s.defense-=2;s.target--;}
  if(r.mixed&&r.sector===0&&r.step>=3){
    s.base-=s.boss?2:1;s.defense-=s.boss?6:2;s.target-=s.boss?5:1;
  }
  if(r.company&&r.sector===1&&r.step>=3){
    s.base-=s.boss?5:2;s.defense-=s.boss?8:3;s.target-=s.boss?9:2;
  }
  if(r.paceVersion===2&&s.boss&&r.sector>=2){
    // Keep movement competitive at the late bosses. The redoubt's defenses reward changing approach.
    s.target-=3;
    if(r.sector===4)s.defense+=6;
    else s.base--;
  }
  return s;
}
export function startCompany(hq,sector,seed,training={},bases=issuedDice.slice(0,4+(training.slot?1:0))){
  return rollStart(hq,sector,seed,rollDefault,training,bases);
}
export function startMixedCompany(hq,sector,seed,training={},bases=issuedDice.slice(0,4+(training.slot?1:0))){
  return rollStart(hq,sector,seed,rollDefault,training,bases,true);
}
export function startFieldCompany(hq,sector,seed,training={},company='infantry',bases=null){
  if(!Object.hasOwn(companies,company))throw Error('Unknown company');
  const kit=bases||companies[company].bases.slice(0,training.slot?5:4);
  if(!viableCompany(kit))throw Error('Bring a die with a troop');
  return rollStart(hq,sector,seed,rollDefault,training,kit,true,company);
}
export function damageLine(p){
  if(!p.damage)return p.hits+' damage';
  const d=p.damage,terms=[String(d.base)];
  if(d.flat)terms.push('+ '+d.flat);
  let expr=terms.join(' ');
  if(d.flat&&(d.called>1||d.colors>1))expr='('+expr+')';
  if(d.called>1)expr+=' ×1.5';
  if(d.colors>1)expr+=' ×1.25';
  if(p.interrupted)expr+=' − 4';
  if(d.blocked)expr+=' − '+d.blocked;
  return expr===String(p.hits)?p.hits+' damage':expr+' → '+p.hits+' damage';
}
export function rollScouting(r){
  if(r.phase!=='shop'||r.step>=9)return [];
  const paths=atFork(r)?['hospital','depot']:[r.field.route];
  return paths.map(route=>{
    const next={...r,step:r.step+1,field:{...r.field,route}};
    const position=rollSpec(next);
    next.b={...position,turn:1,twoOrders:true};
    return {...position,opening:intent(next)};
  });
}
export function rollSetIndices(r,heldOnly=false,reserve=null){
  if(reserve!==null&&(r.width!==5||!Number.isInteger(reserve)||reserve<0||reserve>=5))return [];
  return r.b.slots.map((_,i)=>i).filter(i=>i!==reserve&&(!heldOnly||r.b.held[i]));
}
export function rollSelected(r,indices,order=r.b.order){
  return rollPreview(r,indices.map(i=>r.b.slots[i]),indices.indexOf(r.b.prefer),r.b.power,order);
}
function rollBegin(r){
  const s=rollSpec(r);r.phase='battle';
  r.b={...s,def:s.defense,ground:0,turn:1,twoOrders:true,sideDone:false};
  rollNewTurn(r);
}
export function rollKeep(r,i){
  if(r.phase!=='battle'||!Number.isInteger(i)||i<0||i>=r.width)return false;
  r.b.held[i]=!r.b.held[i];return true;
}
export function rollAgain(r){
  const b=r.b;
  if(r.phase!=='battle'||!b.rollsLeft||b.held.every(Boolean))return false;
  if(b.prefer!==null&&!b.held[b.prefer])b.prefer=null;
  b.slots=b.slots.map((id,i)=>b.held[i]?id:rollSlot(r,i));
  if(r.mixed)b.power='high';
  delete b.order;
  b.rollsLeft--;b.rollNumber++;return true;
}
export function rollSetCrew(r,i){
  if(r.phase!=='battle'||!Number.isInteger(i)||rollCards[r.b.slots[i]]?.family!=='weapon')return false;
  r.b.prefer=i;return true;
}
function rollFace(id){
  const c=rollCards[id];return {id,name:c.name,family:c.family,hits:0,ground:0,cover:0,supply:0,heal:0,crew:false,active:false};
}
export function barrageTurn(r){
  return r.phase==='battle'&&!!r.company&&r.b.boss&&r.sector===0&&r.b.turn%3===0;
}
export function barragePractice(){
  const r=startFieldCompany(freshHQ(),0,47,{},'infantry');
  r.step=9;r.won=9;rollBegin(r);
  r.troops=13;r.b.turn=3;r.b.def=13;r.b.ground=r.b.target-8;r.b.enemy=intent(r);
  return r;
}
export function rollPreview(r,slots=r.b.slots,preferred=r.b.prefer,power=r.b.power,orderKey=r.b.order){
  const b=r.b,e=b.enemy;
  const faces=slots.map(rollFace),troops=faces.filter(f=>f.family==='troop'),weapons=faces.filter(f=>f.family==='weapon'),tactics=faces.filter(f=>f.family==='tactic');
  const available=slots.includes('mark')?{scope:9,halftrack:8,m1:6,carbine:5,bridge:4}:{halftrack:8,m1:6,carbine:5,bridge:4,scope:3};
  const priority=faces[preferred];const chosen=[...weapons].sort((a,z)=>(z===priority?100:available[z.id])-(a===priority?100:available[a.id]));
  chosen.slice(0,troops.length).forEach(f=>f.crew=true);
  const staffed=weapons.some(f=>f.crew),person=troops.length>0,types=new Set(troops.map(f=>f.id));
  const combos=[];
  for(const f of faces){
    if(f.family==='weapon'&&!f.crew)continue;
    switch(f.id){
      case 'rifle':f.hits=2;break;
      case 'scout':f.ground=2;break;
      case 'sapper':f.hits=1;f.cover=2;break;
      case 'medic':f.heal=2;f.cover=1;break;
      case 'radio':f.ground=1;f.cover=1;f.hits=tactics.length;break;
      case 'driver':f.ground=weapons.some(w=>w.id==='halftrack'&&w.crew)?4:2;f.hits=1;break;
      case 'leader':f.hits=troops.length;f.ground=1;f.cover=1;break;
      case 'm1':f.hits=types.has('rifle')?5:4;break;
      case 'carbine':f.hits=2;f.ground=types.has('scout')?3:2;break;
      case 'halftrack':f.hits=5;f.cover=3;break;
      case 'scope':f.ground=slots.includes('mark')?6:3;break;
      case 'bridge':f.ground=4;f.cover=types.has('sapper')?2:0;break;
      case 'mark':f.hits=person?(staffed?4:2):0;break;
      case 'smoke':f.cover=types.has('sapper')?3:2;f.ground=person?1:0;break;
      case 'cache':f.supply=1;f.cover=types.has('sapper')?1:0;break;
      case 'relay':f.supply=1;f.ground=tactics.some(t=>t.id!=='relay')?3:0;break;
      case 'colors':if(types.size>=2){f.hits=6;f.cover=3;}break;
      case 'atlas':if(types.has('scout')&&staffed)f.ground=7;else f.cover=1;break;
    }
    const axis=rollRankAxis[f.id];if(f[axis]>0)f[axis]+=r.rank[f.id]||0;
    f.active=f.hits+f.ground+f.cover+f.supply+f.heal>0;
  }
  const totals={hits:0,ground:0,cover:r.field.level>=2?1:0,supply:0,heal:0};
  for(const f of faces)for(const k of Object.keys(totals))totals[k]+=f[k];
  if(person&&staffed&&tactics.some(t=>t.active)){
    totals.ground+=2;totals.cover++;combos.push('Combined arms · +2 ground, +1 cover');
  }
  for(const id of new Set(slots)){
    const n=faces.filter(f=>f.id===id&&f.active).length;
    if(n<2)continue;
    const axis=rollRankAxis[id],bonus=n>=4?6:n===3?3:1;
    // Only live faces score a set. Paired supply faces earn their own supply and add cover.
    const reward=axis==='supply'||axis==='heal'?'cover':axis;
    totals[reward]+=bonus;combos.push((n>=4?'Four of a kind':n===3?'Three of a kind':'Pair')+' · '+rollCards[id].name+' +'+bonus+' '+reward);
  }
  const choices=r.mixed?numberEffects(faces):[];
  const effect=choices.find(o=>o.key===power)||choices[0];
  if(effect){
    totals.hits+=effect.hits;totals.cover+=effect.cover;totals.ground+=effect.ground;
    if(effect.hits||effect.cover||effect.ground)combos.push(effect.name);
  }
  const gear=!b.gearUsed&&r.fieldGear&&gearMatches(r.fieldGear,slots)?fieldGear[r.fieldGear]:null;
  if(gear){
    totals[gear.axis]+=gear.amount;combos.push(gear.name+' · '+gear.bonus);
  }
  const specialty=companyBonus(r,faces,totals);
  if(specialty){
    totals.hits+=specialty.hits;totals.ground+=specialty.ground;totals.heal+=specialty.heal;
  }
  const links=[];
  const baseDamage=faces.reduce((sum,f)=>sum+f.hits,0),setBonus=totals.hits-baseDamage;
  let damageFactor=1;
  for(const recipe of rollLinks){
    const members=recipe.ids.map(id=>faces.findIndex(f=>f.id===id&&f.active));
    if(members.includes(-1))continue;
    const source=faces[members[recipe.ids.indexOf(recipe.source)]];
    const multiplied=r.bases&&recipe.key==='called';
    const base=multiplied?totals.hits:source[recipe.from];
    const amount=Math.floor(base/recipe.divisor);
    if(multiplied)damageFactor=1.5;
    totals[recipe.axis]+=amount;
    const text=multiplied?'Called shot · ×1.5 damage':recipe.name+' · +'+amount+' '+recipe.axis;
    links.push({key:recipe.key,name:recipe.name,members,amount,axis:recipe.axis,base,text});
    combos.push(text);
  }
  const colorsBoost=!!r.bases&&faces.some(f=>f.id==='colors'&&f.active);
  if(colorsBoost){
    const added=Math.floor(totals.hits/4);
    totals.hits+=added;combos.push('Company colors · ×1.25 damage');
  }
  const orders=fieldOrdersFor(r,faces);
  const order=orders.find(option=>option.key===orderKey);
  if(order){
    totals.ground+=order.ground;
    totals.cover+=order.cover;
  }
  const {ground,cover,supply,heal}=totals;
  let hits=totals.hits,advance=ground;
  if(b.boss&&r.sector===4){if(b.turn%2)hits=Math.max(0,hits-3);else advance=Math.max(0,advance-3);}
  const interrupted=!!b.aimBattery&&barrageTurn(r)&&hits>=4;
  const threat=e.loss-(interrupted?3:0);
  if(interrupted){hits-=4;combos.push('Barrage interrupted · 4 damage diverted');}
  const struck=Math.max(0,b.def-hits),advanced=Math.min(b.target,b.ground+advance),win=struck===0||advanced>=b.target;
  const healed=Math.min(r.max-r.troops,heal),losses=win?0:Math.min(r.troops+healed,Math.max(0,threat-cover));
  const repair=win?0:Math.min(b.defense-struck,e.repair+(advance===0?(b.boss&&r.sector===3?4:!b.boss&&r.route[r.step].terrain==='hill'?2:0):0));
  const retreat=win?0:Math.min(advanced,e.retreat+(losses&&b.boss&&r.sector===2?2:0));
  const survivors=r.troops+healed-losses;
  const mission=survivors>0&&!b.sideDone&&r.step>0&&!b.boss?r.route[r.step].mission:null;
  const side=mission==='escort'&&advance>=4&&cover>=3 || mission==='stores'&&win&&cover>=4 ||
    mission==='courier'&&win&&slots.includes('scout') ? mission : null;
  const replacements=side==='escort'?Math.min(2,r.max-survivors):0;
  const endTroops=survivors+replacements;
  const defeat=win?'':endTroops===0?'Out of troops':b.turn>=b.limit?'Time ran out':'';
  const damage=r.bases?{base:baseDamage,flat:setBonus,called:damageFactor,colors:colorsBoost?1.25:1,blocked:totals.hits-hits-(interrupted?4:0)}:null;
  return {...(orders.length?{orders}:{}),...(order?{order}:{}),...(side?{side,replacements}:{}),...(interrupted?{interrupted:true}:{}),...(gear?{gear:r.fieldGear}:{}),...(specialty?{specialty}:{}),...(effect?{impact:effect,choices}:{}),...(damage?{damage}:{}),faces,combos,links,hits,ground:advance,cover,supply,heal:healed,losses,retreat,repair,win,defeat,enemy:{...e,loss:threat},target:b.target,
    beforeProtection:{hits:totals.hits,ground,cover},openingCover:r.field.level>=2?1:0,
    beforeGround:b.ground,endGround:advanced-retreat,beforeDef:b.def,endDef:struck+repair,beforeTroops:r.troops,endTroops,
    strikeout:!faces.some(f=>f.active),idle:weapons.filter(f=>!f.crew).length,route:struck===0?'Defense broken':'Ground taken'};
}
export function rollCommit(r,heldOnly=false,reserve=null){
  if(r.phase!=='battle')return null;
  const b=r.b,indices=rollSetIndices(r,heldOnly,reserve);
  if(!indices.length)return null;
  const p=rollSelected(r,indices);
  if(p.defeat){const snap={...r,report:null};delete snap.lastTurn;r.lastTurn=structuredClone(snap);}
  if(p.gear)b.gearUsed=true;
  r.turns++;r.troops=p.endTroops;r.supply+=p.supply-(p.order?.cost||0);b.def=p.endDef;b.ground=p.endGround;
  const rival=rivalAt(r);
  if(rival){
    if(intercept(rival,p)){
      r.field.status='captured';r.supply+=2;p.combos.push(rival.name+' captured · +2 supply');
    }else if(p.win||b.turn>=2){r.field.status='escaped';p.combos.push(rival.name+' escaped');}
  }
  if(p.side){
    b.sideDone=true;
    if(p.side==='escort')p.combos.push(p.replacements?'Escort complete · +'+p.replacements+(p.replacements===1?' troop':' troops'):'Escort complete · roster full');
    else{r.supply+=2;p.combos.push(missions[p.side].name+' · +2 supply');}
  }
  if(p.win){
    r.won++;r.lastPay=3+(b.turn<=2?1:0);r.supply+=r.lastPay;
    if(r.step===5&&r.field.route==='depot'){
      const id=depotWeapon(r);
      if(id&&(r.rank[id]||0)<3){r.rank[id]=(r.rank[id]||0)+1;p.combos.push('Depot secured · '+rollCards[id].name+' upgraded');}
      else{r.supply+=4;p.combos.push('Depot secured · +4 supply');}
    }
    if(r.step===9)r.phase='victory';else{r.phase='shop';r.offers=rollMarket(r);}
  }else if(p.defeat){r.phase='defeat';r.reason=p.defeat;}
  else{b.turn++;rollNewTurn(r);}
  r.report=p;return p;
}
// Supply shipments have their own random stream. Browsing never changes a future roll.
function shipmentRandom(r,restocked){
  const seed=(r.seed^Math.imul(r.step+1,0x9e3779b1)^Math.imul(r.sector+1,0x85ebca6b)^(restocked?0x67814da5:0))>>>0;
  return {rng:seed||1};
}
function shipmentFaces(r,rng,previous=[]){
  const people=['rifle','scout','sapper','medic'];
  if(r.unlocks.includes('radio')||r.step>=2)people.push('radio');
  if(r.unlocks.includes('motor')||r.step>=3)people.push('driver');
  if(r.unlocks.includes('leader')&&r.step>=2)people.push('leader');
  const kits=['mark','smoke','cache','m1','carbine','scope','bridge','relay'];
  if(r.unlocks.includes('motor')||r.step>=3)kits.push('halftrack');
  if(r.step>=2&&rollRandom(rng)<.24)kits.push('colors','atlas','colors','atlas');
  return [people,kits].map((pool,n)=>{
    const id=rollPick(rng,pool.filter(id=>id!==previous[n]?.id));
    const rarity=rollCards[id].rarity;
    return {kind:'face',id,price:rarity==='Unique'?6:rarity==='Rare'?4:3};
  });
}
function rollMarket(r){
  const rng=shipmentRandom(r,false),rankable=[...new Set(r.deck)].filter(id=>rollCards[id].family!=='number'&&(r.rank[id]||0)<3);
  const training=rankable.length?rollPick(rng,rankable):null;
  r.shopRestock={price:1,used:false};
  const rotating=shipmentFaces(r,rng),gear=fieldGearOffer(r);
  if(gear)rotating[1]=gear;
  return [{kind:'heal',price:4},training?{kind:'rank',id:training,price:3+(r.rank[training]||0)}:{kind:'ration',price:2},...rotating];
}
export function rollRestockReason(r){
  if(r.phase!=='shop'||!r.shopRestock)return 'Unavailable';
  if(r.shopRestock.used)return 'Already restocked';
  if(r.offers.slice(2).every(o=>o.sold))return 'Shelves empty';
  return r.supply<1?'Need 1 supply':'';
}
export function rollRestock(r){
  if(rollRestockReason(r))return false;
  const rotating=r.offers.slice(2),fresh=shipmentFaces(r,shipmentRandom(r,true),rotating);
  rotating.forEach((o,n)=>{if(!o.sold)r.offers[2+n]=fresh[n];});
  r.shopRestock.used=true;r.supply--;return true;
}
export function rollBuyReason(r,i,swap){
  const o=r.offers?.[i];if(r.phase!=='shop'||!o)return 'Shop closed';
  if(o.sold)return 'Purchased';
  if(r.supply<o.price)return 'Need '+(o.price-r.supply)+' supply';
  if((o.kind==='heal'||o.kind==='ration')&&r.troops===r.max)return 'Roster full';
  if(o.kind==='rank'&&(rollCards[o.id]?.family==='number'||!r.deck.includes(o.id)||(r.rank[o.id]||0)>=3))return 'Unavailable';
  if(o.kind==='gear'&&(!r.company||!Object.hasOwn(fieldGear,o.id)||r.fieldGear===o.id))return 'Unavailable';
  if(o.kind==='face'){
    if(swap!==undefined&&(!Number.isInteger(swap)||swap<0||swap>=r.deck.length||r.deck[swap]===o.id))return 'Choose a different face';
    if(swap===undefined&&r.bases)return 'Choose a die side';
    if(swap===undefined&&r.deck.length>=rollDeckCap)return 'Choose a face to replace';
  }return '';
}
export function fitNumber(r,id,index){
  if(!r.mixed||r.phase!=='shop'||!numberIds.includes(id)||r.supply<2||
     !Number.isInteger(index)||index<0||index>=r.deck.length||r.deck[index]===id)return false;
  r.deck[index]=id;r.supply-=2;return true;
}
export function rollRecovery(r,kind){return kind==='heal'?(r.shopRestock?6:5):2;}
export function rollBuy(r,i,swap){
  if(rollBuyReason(r,i,swap))return false;
  const o=r.offers[i];if(o.kind!=='face'&&swap!==undefined)return false;
  if(o.kind==='face'){if(swap===undefined)r.deck.push(o.id);else r.deck[swap]=o.id;}
  else if(o.kind==='gear')r.fieldGear=o.id;
  else if(o.kind==='rank')r.rank[o.id]=(r.rank[o.id]||0)+1;
  else r.troops=Math.min(r.max,r.troops+rollRecovery(r,o.kind));
  r.supply-=o.price;o.sold=true;return true;
}
export function rollMarch(r,path){
  if(r.phase!=='shop')return false;
  if(atFork(r)){
    if(!['depot','hospital'].includes(path))return false;
    r.field.route=path;if(path==='hospital')r.troops=Math.min(r.max,r.troops+5);
  }else if(path!==undefined)return false;
  r.step++;delete r.offers;delete r.shopRestock;rollBegin(r);return true;
}
export function rollTrainingInfo(profile,id){
  const h=profile.hq,t=profile.diceTraining||{};
  const entry=rollTrainingOffers.find(o=>o.id===id);
  const face=Object.values(rollChoices).flat().includes(id);
  if(!entry&&!face)return null;
  const o=entry||{id,name:rollCards[id].name+' training',rule:'Starts each run with +1 '+rollRankAxis[id]+' when this face scores.',prices:[8],runs:2,best:3};
  const rank=face?(t.faces?.[id]||0):entry.legacy?(h.ranks[id]||0):(t[id]||0),price=o.prices[rank];
  const lock=!price?'Fully trained':h.runs<(o.runs||0)?'Finish '+o.runs+' operations':h.best<(o.best||0)?'Reach '+o.best+' positions':h.wins<(o.wins||0)?'Win an operation':h.marks<price?'Need '+(price-h.marks)+' merits':'';
  return {...o,rank,price,lock,face};
}
export function rollTrain(profile,id){
  const o=rollTrainingInfo(profile,id);if(!o||o.lock)return false;
  const t=profile.diceTraining??={};profile.hq.marks-=o.price;
  if(o.face){t.faces??={};t.faces[id]=1;}else if(o.legacy)profile.hq.ranks[id]=o.rank+1;else t[id]=1;
  return true;
}
export function rollSettle(profile,r){return settle(profile.hq,r);}

// Preview uses the exact same side change and scoring path as the purchase.
export function previewTurn(r,index){
  const copy={...r,b:{...r.b,slots:[...r.b.slots],sides:[...r.b.sides],held:[...r.b.held]}};
  if(!turnDie(copy,index))return null;
  const normal=rollPreview(copy);
  if(normal.win)return normal;
  for(const choice of (normal.choices||[]).slice(1)){
    const option=rollPreview(copy,copy.b.slots,copy.b.prefer,choice.key);
    if(option.win)return option;
  }
  return normal;
}
