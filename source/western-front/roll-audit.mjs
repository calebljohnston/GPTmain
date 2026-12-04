import {companies,turnDie} from './companies.mjs';
// Usage: node roll-audit.mjs [runs] [stand,learn,study] [stage] [sector] [seed offset] [balanced,specialize,recruit]
// company-{infantry,patrol,aid}-arrival models a fresh deployment at each campaign milestone.
// Matched campaign samples. The policy knows the roster and forecast but never the game's RNG.
import {pathToFileURL} from 'node:url';
import {freshHQ} from './rules.mjs';
import {rollCards,dieFaces,issuedDice} from './roll-catalog.mjs';
import {startFieldCompany,previewTurn,startMixedCompany,startCompany,rollStart,rollSetCrew,rollKeep,rollAgain,rollPreview,rollCommit,rollBuyReason,rollBuy,rollMarch} from './roll-rules.mjs';

const starts=[];
for(const troop of ['rifle','scout','sapper']){
  for(const tactic of ['mark','smoke','cache']){
    for(const weapon of ['m1','carbine'])starts.push({troop,tactic,weapon});
  }
}
function policyRandom(seed){
  let x=(seed>>>0)||1;
  return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};
}
function term(r,p){
  if(p.win)return 90+p.endTroops*.22+p.supply*.35;
  const b=r.b,def=(b.defense-p.endDef)/b.defense,ground=p.endGround/b.target;
  return Math.max(def,ground)*25+Math.min(def,ground)*3-1.4*p.losses+
    (p.endTroops-r.troops)*.7+Math.min(2,p.supply)*.8-(p.defeat?65:0);
}
const hasTroop=ids=>ids.some(id=>rollCards[id].family==='troop');
// Start with die five in reserve. Move it only when the projected outcome improves.
function reservePlan(r,slots=r.b.slots,preferred=r.b.prefer){
  let best=null;
  for(let i=slots.length-1;i>=0;i--){
    const indices=slots.map((_,j)=>j).filter(j=>j!==i);
    const p=rollPreview(r,indices.map(j=>slots[j]),indices.indexOf(preferred)),score=term(r,p);
    if(!best||score>best.score)best={i,p,score};
  }
  return best;
}
function chooseRoll(r,style,rand,forecast){
  const ids=r.b.slots,p=forecast(r);
  if(style==='stand'||p.win)return null;
  if(style==='learn'){
    // An ordinary new player tries to find the missing family, then builds on that hand.
    const families=ids.map(id=>rollCards[id].family);
    if(r.mixed){
      const high=Math.max(...ids.map(id=>rollCards[id].pip||0));
      return families.map((family,i)=>{
        if(family==='number')return high>=4&&rollCards[ids[i]].pip===high&&families.includes('troop');
        if(family==='weapon')return families.indexOf('weapon')===i;
        if(family==='troop')return families.indexOf('troop')===i||p.faces[i].hits>=2;
        return p.faces[i].active&&p.faces[i].cover>=p.enemy.loss;
      });
    }
    const kept=new Set();
    const mask=families.map((family,i)=>{
      if(!kept.has(family)){kept.add(family);return true;}
      return ids[i]===ids[0]&&family==='troop'&&rand()<.35;
    });
    if(kept.size===3||mask.every(Boolean))return null;
    // With only weapons or tactics, give up all but one die of each family.
    return mask;
  }
  const candidates=[Array(ids.length).fill(false)];
  const baseline=term(r,p);
  const pools=ids.map((_,i)=>r.bases?dieFaces(r,i):r.deck);
  const benefits=ids.map((old,i)=>{
    const pool=pools[i],scores=new Map([[old,baseline]]),sample=[...ids];let total=0;
    for(const id of pool){
      if(!scores.has(id)){sample[i]=id;scores.set(id,term(r,forecast(r,sample)));}
      total+=scores.get(id);
    }
    return total/pool.length-baseline;
  });
  const order=benefits.map((n,i)=>i).sort((i,j)=>benefits[j]-benefits[i]);
  const mask=Array(ids.length).fill(true);
  for(const i of order.slice(0,-1)){mask[i]=false;candidates.push([...mask]);}
  // Reuse independent fictional rolls across masks, never the campaign's actual next faces.
  const trials=Array.from({length:10},()=>pools.map(pool=>pool[Math.floor(rand()*pool.length)]));
  let best=baseline,winner=null;
  for(const keep of candidates){
    const mean=trials.reduce((sum,draw)=>sum+term(r,forecast(r,ids.map((id,i)=>keep[i]?id:draw[i]))),0)/trials.length;
    if(mean>best+.14){best=mean;winner=keep;}
  }
  return winner;
}
function chooseCrew(r,forecast){
  const weapons=r.b.slots.map((id,i)=>rollCards[id].family==='weapon'?i:-1).filter(i=>i>=0);
  if(weapons.length<2)return;
  let best=term(r,forecast(r)),selected=null;
  for(const i of weapons){
    const score=term(r,forecast(r,r.b.slots,i));
    if(score>best){best=score;selected=i;}
  }
  if(selected!==null)rollSetCrew(r,selected);
}
function shop(r,rand,style){
  const purchases=[],focus=Object.values(r.loadout);
  for(let j=0;j<8;j++){
    const candidates=r.offers.map((o,index)=>{
      let replace;
      // A recruiter replaces a duplicated basic at capacity, preserving the chosen specialist.
      if(o.kind==='face'&&(r.bases||r.deck.length>=14&&style==='recruit')){
        replace=r.deck.findIndex(id=>id!==o.id&&!focus.includes(id)&&r.deck.filter(x=>x===id).length>1);
        if(replace<0)replace=r.deck.findIndex(id=>id!==o.id&&r.deck.filter(x=>x===id).length>1);
      }
      if(rollBuyReason(r,index,replace))return null;
      const copies=r.deck.filter(id=>id===o.id).length;
      let score=0;
      if(o.kind==='heal'||o.kind==='ration'){
        const critical=r.troops<r.max*.4,needed=r.troops<r.max*.7;
        score=(critical?18:needed?12:2)-(o.kind==='ration'?.7:0);
      }else if(o.kind==='gear'&&!r.fieldGear){
        // Take one persistent tool when health is stable. Prefer the payoff that fits the company.
        const preferred={infantry:'rangefinder',patrol:'compass',aid:'signalFlags'}[r.company];
        score=o.id===preferred?9:7;
      }else if(o.kind==='rank'){
        score=3+copies*1.3+(style==='specialize'&&focus.includes(o.id)?5:0);
      }else if(o.kind==='face'){
        const rare=rollCards[o.id].rarity!=='Basic';
        score=(rare?6:3)+(style==='recruit'&&rare&&!copies?7:0);
      }
      return {index,replace,score:score+rand()*.3};
    }).filter(x=>x&&x.score>.5).sort((a,b)=>b.score-a.score);
    if(!candidates.length)break;
    const {index,replace}=candidates[0];
    if(!rollBuy(r,index,replace))break;
    purchases.push(r.offers[index].kind+'-'+(r.offers[index].id||''));
  }
  return purchases;
}
function seedOf(i,salt){return (Math.imul(i+1349,0x9e3779b1)^Math.imul(salt+71,0x85ebca6b))>>>0;}
export function runSample({index,style='learn',stage='fresh',sector=0,offset=0,shopStyle='balanced'}){
  const [companyId,fieldStage]=stage.startsWith('company-')?stage.slice(8).split('-'):[null,null];
  const h=freshHQ();h.cleared=Array.from({length:sector},(_,i)=>i);
  if(stage==='mixed-reserve'||fieldStage==='reserve'){h.runs=1;h.best=3;h.ranks.reserve=1;}
  else if((!companyId||fieldStage==='trained'||fieldStage==='returning')&&!['fresh','forged','issued','mixed'].includes(stage)){h.runs=12;h.best=10;h.wins=1;h.ranks.reserve=1;h.ranks.fund=1;}
  const training=fieldStage==='returning'?{reroll:1}:(fieldStage==='trained'||['trained','forged-trained','mixed-trained'].includes(stage))?{reroll:1,slot:1}:stage==='reroll'?{reroll:1}:['slot','reserve'].includes(stage)?{slot:1}:{};
  if(fieldStage==='arrival'){
    // Assumed purchase path, using items actually sold in HQ. Earned ranks are not mandatory to enter a region.
    const ranks=[{}, {reserve:1,fund:1}, {reserve:1,fund:1,radio:1}, {reserve:2,fund:2,radio:1,motor:1}, {reserve:3,fund:2,radio:1,motor:1,leader:1}];
    h.ranks={...ranks[sector]};h.wins=sector;h.best=sector?10:0;h.runs=[0,7,14,22,32][sector];
    if(sector>=1)training.reroll=1;
    if(sector>=2){
      training.slot=1;
      const focus={infantry:['rifle','m1','mark'],patrol:['scout','carbine','smoke'],aid:['sapper','m1','rifle']}[companyId];
      training.faces=Object.fromEntries(focus.slice(0,sector-1).map(id=>[id,1]));
    }
  }
  const choice=starts[index%starts.length],seed=seedOf(index+offset,sector);
  const forged=stage==='issued'||stage.startsWith('forged');
  const bases=companyId?companies[companyId].bases.slice(0,training.slot?5:4):stage.startsWith('mixed')?issuedDice.slice(0,training.slot?5:4):stage==='issued'?issuedDice.slice(0,4):[
    {rifle:'line',scout:'recon',sapper:'works'}[choice.troop],choice.weapon==='m1'?'arms':'recon',
    {mark:'signals',smoke:'works',cache:'support'}[choice.tactic],'recon',...(training.slot?['works']:[])];
  const r=companyId?startFieldCompany(h,sector,seed,training,companyId,bases):stage.startsWith('mixed')?startMixedCompany(h,sector,seed,training,bases):forged?startCompany(h,sector,seed,training,bases):rollStart(h,sector,seed,choice,training);
  function bestNumber(run,slots=run.b.slots,prefer=run.b.prefer){
    const initial=rollPreview(run,slots,prefer,'high');
    let best=initial,score=term(run,initial);
    for(const option of (initial.choices||[]).slice(1)){
      const p=rollPreview(run,slots,prefer,option.key),candidate=term(run,p);
      if(candidate>score){best=p;score=candidate;}
    }
    return best;
  }
  const forecast=r.mixed?bestNumber:stage==='reserve'?(run,slots,prefer)=>reservePlan(run,slots,prefer).p:rollPreview;
  let changedReserve=0;
  const dice=policyRandom(seedOf(index+offset,89)),shopping=policyRandom(seedOf(index+offset,157));
  let turns=0,rerolls=0,withoutCrew=0,blankCombat=0,utilityOnly=0,rolledToCrew=0;
  const patterns=new Set(),baskets=[];
  while(r.phase==='battle'||r.phase==='shop'){
    if(turns>60)throw Error('Campaign failed to end');
    if(r.phase==='shop'){
      baskets.push(...shop(r,shopping,shopStyle));
      if(!rollMarch(r,r.step===4?'hospital':undefined))throw Error('Cannot march from '+r.step);
      continue;
    }
    turns++;
    const openingHasCrew=hasTroop(r.b.slots);
    if(!openingHasCrew)withoutCrew++;
    if(r.b.rollsLeft>0&&style!=='stand'){
      while(r.b.rollsLeft>0){
        const keep=chooseRoll(r,style,dice,forecast);if(!keep)break;
        for(const [i,hold] of keep.entries())if(hold!==r.b.held[i])rollKeep(r,i);
        if(!rollAgain(r))break;
        rerolls++;
      }
    }
    if(style==='study')chooseCrew(r,forecast);
    const pick=stage==='reserve'?reservePlan(r):null;
    if(pick&&pick.i!==4)changedReserve++;
    let p=pick?.p||forecast(r);
    if(companyId&&style!=='stand'&&!p.win&&!r.b.turned&&r.supply>=2){
      for(let i=0;i<r.width;i++){
        const rotated=previewTurn(r,i);
        if(rotated&&(rotated.win||p.defeat&&!rotated.defeat)&&turnDie(r,i)){
          p=forecast(r);break;
        }
      }
    }
    if(r.mixed)r.b.power=p.impact?.key||'high';
    if(!openingHasCrew&&hasTroop(r.b.slots))rolledToCrew++;
    if(!hasTroop(r.b.slots)){
      if(!p.hits&&!p.ground&&!p.cover&&!p.supply&&!p.heal)blankCombat++;
      else utilityOnly++;
    }
    patterns.add([p.hits,p.ground,p.cover,p.supply,p.heal].join('/'));
    rollCommit(r,false,pick?.i??null);
  }
  return {won:r.won,failure:r.reason||null,variant:r.variant,changedReserve,turns,rerolls,withoutCrew,blankCombat,utilityOnly,rolledToCrew,patterns,baskets,loadout:(forged||r.mixed?bases:Object.values(choice)).join('/')};
}
export function cohort(n,style,stage,sector=0,offset=0,shopStyle='balanced'){
  const failureCauses={'Out of troops':0,'Time ran out':0};
  const bossVariants=Array.from({length:3},()=>({arrivals:0,wins:0}));
  const cleared=Array(11).fill(0),patterns=new Set(),baskets=new Set(),byBuild={};
  let turns=0,rerolls=0,withoutCrew=0,blankCombat=0,utilityOnly=0,rolledToCrew=0;
  let changedReserve=0;
  for(let index=0;index<n;index++){
    const x=runSample({index,style,stage,sector,offset,shopStyle});
    if(x.failure)failureCauses[x.failure]++;
    if(x.won>=9){bossVariants[x.variant].arrivals++;bossVariants[x.variant].wins+=Number(x.won===10);}
    changedReserve+=x.changedReserve;cleared[x.won]++;turns+=x.turns;rerolls+=x.rerolls;withoutCrew+=x.withoutCrew;
    blankCombat+=x.blankCombat;utilityOnly+=x.utilityOnly;rolledToCrew+=x.rolledToCrew;
    for(const pattern of x.patterns)patterns.add(pattern);
    baskets.add(x.baskets.join('/'));
    const build=byBuild[x.loadout]??={runs:0,wins:0,clears:0};build.runs++;build.wins+=Number(x.won===10);build.clears+=x.won;
  }
  return {n,style,stage,sector,shopStyle,failureCauses,bossVariants,changedReserve,cleared,bossArrivals:cleared[9]+cleared[10],wins:cleared[10],turns,rerolls,
    withoutCrew,blankCombat,utilityOnly,rolledToCrew,distinctForecasts:patterns.size,distinctShoppingHistories:baskets.size,byBuild};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [count='180',styles='stand,learn,study',stages='fresh,trained',sector='0',offset='0',shopStyles='balanced']=process.argv.slice(2);
  if(!Number.isSafeInteger(+count)||+count<1)throw Error('Use a positive number of runs.');
  for(const stage of stages.split(','))for(const style of styles.split(','))for(const shopStyle of shopStyles.split(',')){
    console.log(JSON.stringify(cohort(+count,style,stage,+sector,+offset,shopStyle)));
  }
}
