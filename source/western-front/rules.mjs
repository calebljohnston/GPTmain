import {supportRoles,personnelOffer,workshop,specializations,positionPressure,issuedGear,fieldStart,regionalRecord,atFork,officers,rivalAt,intercept,pushInfo,pushRoll} from './campaign.mjs';
import {regions,fronts,patterns,variants,cards,starters,stock,hqItems,missions} from './content.mjs';

export function freshHQ(){return {marks:0,runs:0,wins:0,best:0,cleared:[],ranks:{},history:[]};}
export function locked(item,hq){
  if((item.runs||0)>hq.runs)return 'Finish '+item.runs+' operations';
  if((item.best||0)>hq.best)return 'Clear '+item.best+' battles in one operation';
  if((item.wins||0)>hq.wins)return 'Win an operation';
  return '';
}
export function train(hq,id){
  const item=hqItems.find(x=>x.id===id),rank=hq.ranks[id]||0,price=item?.prices[rank];
  if(!price||locked(item,hq)||price>hq.marks)return false;
  hq.marks-=price;hq.ranks[id]=rank+1;return true;
}
function random(r){let x=r.rng>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;r.rng=x>>>0;return r.rng/4294967296;}
function pick(r,a){return a[Math.floor(random(r)*a.length)];}
function shuffle(r,a){const v=[...a];for(let i=v.length-1;i>0;i--){const j=Math.floor(random(r)*(i+1));[v[i],v[j]]=[v[j],v[i]];}return v;}
export function start(hq,sector,seed,formation='rifle'){
  if(!regions[sector]||(sector>0&&!hq.cleared.includes(sector-1)))throw Error('Operation locked');
  const rank=hq.ranks;
  const r={rng:(seed>>>0)||1,seed:seed>>>0,sector,step:0,won:0,troops:24+2*(rank.reserve||0),supply:3+2*(rank.fund||0),
    deck:[...starters],rank:{},pool:[...stock],phase:'battle',priority:null,contract:null,spoils:[],turns:0,receipts:[],paid:false,score:0};
  r.field=fieldStart(hq,sector,r.seed);
  if(r.field.level>=1)r.troops+=3;
  r.max=r.troops;
  const formations=['rifle','scout',...(rank.radio?['radio']:[]),...(rank.motor?['driver']:[]),...(rank.leader?['leader']:[])];
  r.formation=formations.includes(formation)?formation:'rifle';
  if(rank.radio){r.pool.push('radio');if(r.formation==='radio')r.deck[r.deck.indexOf('scout')]='radio';}
  if(rank.motor){r.pool.push('halftrack','driver');if(r.formation==='driver'){r.deck[r.deck.indexOf('boots')]='halftrack';r.deck[r.deck.indexOf('scout')]='driver';}}
  if(rank.leader){r.pool.push('leader');if(r.formation==='leader')r.deck[r.deck.indexOf('scout')]='leader';}
  if(rank.drill)r.rank.m1=1;
  r.variant=Math.floor(random(r)*variants.length);
  r.route=regions[sector].places.map((_,i)=>({terrain:i===0&&sector===0?'farm':pick(r,Object.keys(fronts)),mission:pick(r,Object.keys(missions)),offset:Math.floor(random(r)*4),order:shuffle(r,Object.keys(patterns))}));
  beginBattle(r,hq.runs===0&&sector===0);return r;
}
export function practicePosition(){
  const r=start(freshHQ(),0,1);
  const b=r.b;
  r.max=r.troops=10;
  b.defense=b.def=13;
  b.limit=3;
  b.base=5;
  b.hand=['volley','move','mark','scout','smoke','rush'];
  b.draw=[...r.deck];
  for(const id of b.hand)b.draw.splice(b.draw.indexOf(id),1);
  r.route[0].order=['press','press','press','press'];
  delete r.field;
  return r;
}
function draw(r,count,opening){
  const b=r.b;
  if(opening){
    const fixed=['m1','scout','move','volley','smoke','rush'];
    for(const id of fixed){const i=b.draw.indexOf(id);if(i>=0){b.hand.push(id);b.draw.splice(i,1);}}
  }
  while(b.hand.length<count){
    if(!b.draw.length){if(!b.discard.length)break;b.draw=shuffle(r,b.discard);b.discard=[];}
    b.hand.push(b.draw.pop());
  }
}
export function spec(r,step=r.step){
  const route=r.route[step],f=fronts[route.terrain],boss=step===9,s=r.sector,v=variants[r.variant];
  const field=r.field,depot=step===5&&field?.route==='depot',hospital=step===5&&field?.route==='hospital';
  const escaped=boss&&field?.status==='escaped'?field.officer:-1;
  const depth=field&&s===0&&step>=4?2:0;
  const extra=field?positionPressure[s][step]:0;
  return {name:depot?'Guarded depot':hospital?'Field hospital':regions[s].places[step],terrain:f.name,art:depot?'depot':boss?regions[s].art:f.art,
    rule:boss?regions[s].rule:f.rule,boss,variant:boss?v:null,
    defense:Math.max(6,(depot?3:0)+(escaped===2?6:0)+13+step*1.85+s*.85+(boss?10+v.def:f.def))|0,
    target:Math.max(6,depth+(depot?2:0)+(escaped===1?4:0)+10+step*1.27+s*.65+(boss?7+v.ground:f.ground))|0,
    limit:boss?5:4,base:extra+(depot?1:0)+4+Math.floor((step+1)/2)+Math.floor(s/3)+(step>=6?1:0)+(boss?1+v.pressure:0)};
}
function beginBattle(r,first=false){
  const s=spec(r),drawPile=shuffle(r,r.deck);
  if(r.priority){const i=drawPile.indexOf(r.priority);if(i>=0)drawPile.push(...drawPile.splice(i,1));r.priority=null;}
  r.phase='battle';
  r.b={...s,twoOrders:true,def:s.defense,ground:0,turn:1,squad:r.formation,gear:r.step>0&&(r.field?.issued||r.field?.status==='captured')?issuedGear[r.formation]:null,draw:drawPile,discard:[],hand:[],plan:[],carried:(r.field?.level>=3),contractMet:false,side:!s.boss&&r.step>0?r.route[r.step].mission:null,sideDone:false};
  if(r.field)r.b.push=false;
  draw(r,6,first&&r.step===0);
}
export function intent(r){
  const b=r.b,route=r.route[r.step],key=route.order[(b.turn-1+route.offset)%4],p=patterns[key];
  const battery=b.boss&&r.sector===0&&b.turn%3===0;
  const bridge=!b.boss&&route.terrain==='bridge'&&b.turn===1;
  const relief=b.twoOrders?(r.step<3?1:2):0;
  return {name:p.name,loss:Math.max(1,-relief+(b.boss&&b.turn<=2&&r.field?.status==='escaped'&&r.field.officer===0?2:0)+b.base+p.pressure+(battery?3:0)+(bridge?2:0)+(r.contract?2:0)),
    retreat:p.ground+(b.boss&&r.sector===1?2:0),repair:p.repair};
}
export function orders(r,plan=r.b.plan){return plan.reduce((a,i)=>a+cards[r.b.hand[i]].cost,0);}
export function capacity(r){return (r.b.twoOrders?2:3)+Number(!!r.b.carried);}
export function legal(r,plan){return r.phase==='battle'&&Array.isArray(plan)&&new Set(plan).size===plan.length&&plan.every(i=>Number.isInteger(i)&&i>=0&&i<r.b.hand.length)&&orders(r,plan)<=capacity(r);}
export function plans(r){
  const result=[];
  function visit(p){
    result.push(p);
    for(let i=0;i<r.b.hand.length;i++){const q=[...p,i];if(legal(r,q))visit(q);}
  }
  visit([]);return result;
}
export function setPlan(r,plan){if(!legal(r,plan))return false;r.b.plan=[...plan];if(r.field)r.b.push=false;return true;}
export function preview(r,plan=r.b.plan,pushOutcome=0,frames=null){
  if(!legal(r,plan))throw Error('Invalid plan');
  const b=r.b,enemy=intent(r),rank=id=>r.rank[id]||0;
  let squad=b.squad,gear=b.gear,hits=0,ground=0,cover=r.field?.level>=2?1:0,troops=r.troops,marked=false,spotted=false,
    movedAfterMark=false,hasSquad=false,orderedAfterSquad=false,moves=0,actions=0,extra=0;
  const holding=!!b.twoOrders&&plan.length===0;
  const combos=[];let reserveOrder=false;
  // Only the committed turn records frames. Forecasts and simulations share the same math.
  function recordFrame(kind,id,index=null){
    frames.push({kind,id,index,squad,gear,hits,ground,cover,troops,extra,marked});
  }
  if(frames)recordFrame('start',null);
  for(const i of plan){
    const id=b.hand[i],c=cards[id],level=rank(id);
    if(c.type==='Squad'){squad=id;hasSquad=true;}
    if(['Weapon','Vehicle','Gear'].includes(c.type))gear=id;
    if(c.type==='Order'){actions++;if(hasSquad)orderedAfterSquad=true;}
    if(c.type==='Move'){
      moves++;if(spotted)movedAfterMark=true;
      if(squad==='scout'){
        const bonus=1+rank('scout');ground+=bonus;
        combos.push('Scouts + '+c.name+' · +'+bonus+' ground');
      }
    }
    const mod=r.field?.mods?.[id];
    if(mod){
      const active=(mod==='follow'&&marked)||mod==='screen'||(mod==='leap'&&hasSquad)||(mod==='guide'&&gear)||
        (mod==='reserve'&&i===plan[plan.length-1])||(mod==='pivot'&&moves>0)||(mod==='aid'&&hasSquad)||
        (mod==='slip'&&moves>1)||mod==='radioNet'||(mod==='range'&&gear==='m1');
      if(active){
        switch(mod){
          case 'follow':ground+=4;break;
          case 'screen':cover+=2;break;
          case 'leap':cover+=3;break;
          case 'guide':ground+=2;break;
          case 'reserve':reserveOrder=true;break;
          case 'pivot':case 'range':hits+=4;break;
          case 'aid':troops=Math.min(r.max,troops+2);break;
          case 'slip':ground+=3;break;
          case 'radioNet':extra++;break;
        }
        combos.push(specializations[mod].name);
      }
    }
    switch(id){
      case 'rifle':case 'leader':hits+=2+level;break;
      case 'scout':case 'driver':ground+=2+level;break;
      case 'sapper':cover+=3+level;break;
      case 'medic':case 'radio':case 'cable':case 'halftrack':case 'colors':cover+=2+level;break;
      case 'm1':hits+=1+level;break;
      case 'boots':case 'scope':ground+=1+level;break;
      case 'atlas':ground+=2+level;break;
      case 'volley':hits+=4+level+(marked?4+rank('mark'):0);if(marked){combos.push('Spotter + Volley · +'+(4+rank('mark'))+' hits');marked=false;}break;
      case 'mark':marked=true;spotted=true;ground+=1+level;break;
      case 'move':ground+=3+level;break;
      case 'smoke':ground+=1;cover+=3+level;break;
      case 'brace':cover+=5+level;break;
      case 'rush':ground+=7+2*level;troops=Math.max(0,troops-2);break;
      case 'rally':cover+=2+level;if(hasSquad&&troops>0){troops=Math.min(r.max,troops+2+level);combos.push('Squad rally');}break;
      case 'relay':ground+=2+level;extra++;break;
      case 'twin':if(gear==='m1')hits+=9+level*2;else{cover+=5+level;ground+=3+level;}break;
    }
    if(frames)recordFrame('card',id,i);
    if(troops===0)break;
  }
  if(holding){
    cover+=4;
    if(frames)recordFrame('hold',null);
  }else{
    hits+=2+rank(squad);
    if(gear==='m1'){
      hits+=2+rank('m1');
      if(squad==='rifle'){hits+=2;combos.push('Rifle section + M1 · +2 hits');}
    }
    if(gear==='boots')ground+=2+rank('boots');
    if(gear==='scope'&&spotted){ground+=3+rank('scope');combos.push('Field glasses + Spotter · +'+(3+rank('scope'))+' ground');}
    if(gear==='halftrack'){hits+=3+rank(gear);cover+=2;}
    if(gear==='cable'&&cover>=3){ground+=3+rank(gear);combos.push('Bridge kit · +'+(3+rank(gear))+' ground');}
    if(gear==='colors'&&orderedAfterSquad){hits+=6;ground+=3;combos.push('Company colors · +6 hits, +3 ground');}
    if(gear==='atlas'&&movedAfterMark){ground+=6;combos.push('Pathfinder atlas · +6 ground');}
    if(squad==='sapper'&&cover){hits+=Math.min(3+rank(squad),cover);combos.push('Engineers · +'+Math.min(3+rank(squad),cover)+' hits');}
    if(squad==='radio'&&actions>=2){hits+=4+rank(squad);combos.push('Radio operator · +'+(4+rank(squad))+' hits');}
    if(squad==='driver'&&gear==='halftrack'){hits+=2;ground+=3+rank(squad);combos.push('Motor section + Half-track · +'+(3+rank(squad))+' ground, +2 hits');}
    if(squad==='leader'&&moves&&actions){ground+=3+rank(squad);cover+=3;combos.push('Lt. Vale · +'+(3+rank(squad))+' ground, +3 cover');}
    if(squad==='medic'&&moves&&actions&&troops>0&&troops<r.max){
      const healed=Math.min(2,r.max-troops);troops+=healed;combos.push('Field medics recovered '+healed+' troops');
    }
    if(marked)hits+=1+rank('mark');
    if(frames)recordFrame('formation',squad);
  }
  const assists=[];
  if(plan.length&&troops>0&&r.field?.support?.length){
    const played={gear,moves,actions,cover,hasSquad,orderedAfterSquad,extra};
    for(const id of r.field.support){
      const role=supportRoles[id];
      if(b.helped?.includes(id)||id===squad||!role.ready(played))continue;
      const amount=role.axis==='troops'?Math.min(role.amount,r.max-troops):role.amount;
      if(!amount)continue;
      switch(role.axis){
        case 'hits':hits+=amount;break;
        case 'ground':ground+=amount;break;
        case 'cover':cover+=amount;break;
        case 'troops':troops+=amount;break;
        case 'draw':extra+=amount;break;
      }
      assists.push({id,axis:role.axis,amount});
      if(frames)recordFrame('assist',id);
    }
  }
  if(b.boss&&r.sector===4){if(b.turn%2)hits=Math.max(0,hits-3);else ground=Math.max(0,ground-3);if(frames)recordFrame('boss',null);}
  if(pushOutcome){
    const risk=pushInfo(r,plan),delta=pushOutcome>0?4:-3;
    if(risk?.axis==='hits')hits=Math.max(0,hits+delta);
    if(risk?.axis==='ground')ground=Math.max(0,ground+delta);
    if(risk?.axis==='cover')cover=Math.max(0,cover+delta);
    if(frames&&risk)recordFrame('risk',risk.card);
  }
  const struck=Math.max(0,b.def-hits),advanced=Math.min(b.target,b.ground+ground);
  const win=troops>0&&(struck===0||advanced>=b.target);
  const replied=!win&&troops>0;
  const losses=replied?Math.min(troops,Math.max(0,enemy.loss-cover)):0;
  const hill=!b.boss&&r.route[r.step].terrain==='hill';
  const repair=replied?enemy.repair+(ground===0?(hill?2:b.boss&&r.sector===3?4:0):0):0;
  const retreat=replied?enemy.retreat+(losses&&b.boss&&r.sector===2?2:0):0;
  const def=Math.min(b.defense,struck+repair),endGround=Math.max(0,advanced-retreat),endTroops=troops-losses;
  const side=!b.sideDone&&endTroops>0&&((b.side==='escort'&&ground>=4&&cover>=3)||(b.side==='courier'&&win&&squad==='scout')||(b.side==='stores'&&win&&cover>=4))?b.side:null;
  const finalTroops=side==='escort'?Math.min(r.max,endTroops+2):endTroops;
  const earnsContract=!!r.contract&&(b.contractMet||(r.contract==='colors'?orderedAfterSquad:movedAfterMark));
  const bank=!win&&endTroops>0&&b.turn<b.limit&&(reserveOrder||capacity(r)-orders(r,plan)>=1);
  const defeat=endTroops===0?'Your company ran out of troops.':!win&&b.turn>=b.limit?'Time ran out before you took the position.':'';
  const rival=rivalAt(r);
  const officer=rival?(troops>0&&intercept(rival,{hits,ground,cover})?'captured':win||b.turn>=2?'escaped':null):null;
  return {holding,assists,officer,squad,gear,hits,ground,cover,combos,extra,struck,advanced,win,route:struck===0?'Defense broken':'Ground captured',replied,losses,repair:def-struck,retreat:advanced-endGround,def,endGround,endTroops:finalTroops,side,defeat,bank,earnsContract,spent:orders(r,plan),volunteers:troops-r.troops};
}
function record(r,lines){r.receipts=lines;}
export function resolve(r,frames=null,rememberLoss=true){
  if(r.phase!=='battle')return null;
  const b=r.b,risk=b.push?pushInfo(r):null,roll=risk?pushRoll(r):0;
  const steady=risk?preview(r,b.plan):null;
  const p=preview(r,b.plan,risk?(roll<=risk.odds?1:-1):0,frames);
  if(p.defeat&&rememberLoss)r.lastTurn=structuredClone(r);
  r.turns++;
  const change=p.endTroops-r.troops;
  record(r,[...p.assists.map(a=>cards[a.id].name+' assist · +'+a.amount+' '+(a.axis==='draw'?'next draw':a.axis)),...p.combos,p.hits+' hits · '+p.ground+' ground · '+p.cover+' cover',p.win?p.route+' before the enemy could reply.':p.defeat||('Enemy replied. '+(change<0?-change+' troops lost.':change>0?change+' troops recovered.':'All troops safe.'))]);
  if(p.holding)r.receipts.unshift('Held position · +4 cover in place of the squad attack.'+(p.bank?' Kept the hand for next turn.':''));
  if(risk){
    const delta=p[risk.axis]-steady[risk.axis];
    p.chance={...risk,roll,success:roll<=risk.odds,delta};
    r.receipts.unshift('Pushed '+cards[risk.card].name+' · rolled '+roll+' against '+risk.odds+'% · '+(delta>0?'+':'')+delta+' '+risk.axis);
  }
  if(p.officer){
    const rival=officers[r.field.officer];r.field.status=p.officer;
    if(p.officer==='captured'){r.supply+=2;const gear=issuedGear[r.formation];r.rank[gear]=Math.max(1,r.rank[gear]||0);r.receipts.unshift(rival.name+' captured · +2 supply. '+cards[gear].name+' starts equipped at rank '+(r.rank[gear]+1)+' from the next position.');}
    else r.receipts.unshift(rival.name+' escaped and '+rival.escape);
  }
  if(r.contract&&p.earnsContract&&!b.contractMet){r.receipts.unshift('Contract sequence completed');b.contractMet=true;}
  if(p.side){b.sideDone=true;if(p.side!=='escort')r.supply+=2;r.receipts.unshift(missions[p.side].name+(p.side==='escort'?' · replacements arrived':' · +2 supply'));}
  if(p.assists.length)b.helped=(b.helped||[]).concat(p.assists.map(a=>a.id));
  r.troops=p.endTroops;b.ground=p.endGround;b.def=p.def;b.squad=p.squad;b.gear=p.gear;b.plan=[];
  if(p.win){
    r.won++;const pay=3+(b.turn<=2?1:0);r.supply+=pay;r.lastPay=pay;
    if(r.contract){
      if(b.contractMet){r.deck.push(r.contract);r.priority=r.contract;r.spoils.push(r.contract);r.receipts.unshift(cards[r.contract].name+' earned');}
      else r.receipts.unshift('Contract missed · required sequence unplayed');
      r.contract=null;
    }
    if(r.step===5&&r.field?.route==='depot'){
      const id=r.field.issue;r.deck.push(id);r.rank[id]=Math.max(1,r.rank[id]||0);r.priority=id;
      r.receipts.unshift('Depot secured · '+cards[id].name+' issued at rank '+(r.rank[id]+1));
    }
    if(r.step===0&&r.field?.issued){
      const gear=issuedGear[r.formation];r.rank[gear]=Math.max(2,r.rank[gear]||0);r.rank[r.formation]=Math.max(1,r.rank[r.formation]||0);
      r.receipts.unshift('Veteran issue · rank '+(r.rank[r.formation]+1)+' '+cards[r.formation].name+' with rank '+(r.rank[gear]+1)+' '+cards[gear].name+' starts each remaining battle');
    }
    if(r.step===9)r.phase='victory';
    else{r.phase='shop';r.offers=market(r);r.purchases=[];}
  }else if(p.defeat){r.phase='defeat';r.reason=p.defeat;}
  else{
    if(r.field)b.push=false;
    b.carried=p.bank;
    b.turn++;
    if(!p.holding){
      b.discard.push(...b.hand);
      b.hand=[];
      draw(r,(b.twoOrders?6:5)+Math.min(2,p.extra));
    }
  }
  return p;
}
function market(r){
  const shuffled=shuffle(r,r.pool);
  const rare=shuffled.filter(id=>['twin','rush','halftrack','leader','driver','cable','radio'].includes(id));
  const stocked=shuffled.filter(id=>!rare.includes(id)).slice(0,3).concat(rare.slice(0,1));
  if(r.field){
    const hire=personnelOffer(r);
    if(!stocked.includes(hire)){
      const crewSlot=stocked.slice(0,3).findIndex(id=>cards[id].type==='Squad');
      stocked[crewSlot>=0?crewSlot:2]=hire;
    }
  }
  const unique=shuffle(r,[...new Set(r.deck)].filter(id=>(r.rank[id]||0)<3));
  const offers=[{kind:'heal',price:5},{kind:'trim',price:3},...stocked.map(id=>({kind:'card',id,price:rare.includes(id)?6:4})),
    ...unique.slice(0,3).map(id=>({kind:'rank',id,price:4+(r.rank[id]||0)*2}))];
  if(r.step>=1&&r.step<=7&&random(r)<.18){
    offers.push({kind:'contract',id:pick(r,['colors','atlas']),price:3});
  }else offers.push({kind:'rations',price:2});
  return offers.concat(workshop(r));
}
export function buyReason(r,n,remove){
  if(r.phase!=='shop')return 'Shop closed';
  const o=r.offers[n];if(!o)return 'Unavailable';if(o.sold)return 'Taken';
  if(o.kind==='mod'&&r.field?.mods?.[o.id])return 'Other path chosen';
  if(r.supply<o.price)return 'Need '+(o.price-r.supply)+' supply';
  if(o.kind==='mod'&&!r.deck.includes(o.id))return 'Card retired';
  if(o.kind==='heal'&&r.troops===r.max)return 'Roster full';
  if(o.kind==='trim'&&(r.deck.length<=6||(remove!==undefined&&!r.deck.includes(remove))))return 'Keep at least 6 cards';
  if(o.kind==='rations'&&r.troops===r.max)return 'Roster full';
  return '';
}
export function buy(r,n,remove,swap){
  if(buyReason(r,n,remove))return false;
  const o=r.offers[n];if(o.kind==='trim'&&!r.deck.includes(remove))return false;
  if(swap!==undefined&&(!r.field||o.kind!=='card'||swap===o.id||!r.deck.includes(swap)))return false;
  switch(o.kind){
    case 'heal':r.troops=Math.min(r.max,r.troops+5);break;
    case 'rations':r.troops=Math.min(r.max,r.troops+2);break;
    case 'trim':r.deck.splice(r.deck.indexOf(remove),1);if(r.priority===remove&&!r.deck.includes(remove))r.priority=null;break;
    case 'card':
      if(swap===undefined)r.deck.push(o.id);
      else r.deck.splice(r.deck.indexOf(swap),1,o.id);
      r.priority=o.id;
      if(r.field&&Object.hasOwn(supportRoles,o.id)){
        r.field.support??=[];
        if(!r.field.support.includes(o.id))r.field.support.push(o.id);
      }
      break;
    case 'mod':r.field.mods??={};r.field.mods[o.id]=o.mod;break;
    case 'rank':r.rank[o.id]=(r.rank[o.id]||0)+1;break;
    case 'contract':r.contract=o.id;break;
  }
  if((o.kind==='trim'||swap!==undefined)&&r.field?.support)
    r.field.support=r.field.support.filter(id=>r.deck.includes(id));
  r.supply-=o.price;o.sold=true;r.purchases.push(o.kind);return true;
}
export function march(r,path){
  if(r.phase!=='shop')return false;
  if(atFork(r)){
    if(path!=='hospital'&&path!=='depot')return false;
    r.field.route=path;
    if(path==='hospital')r.troops=Math.min(r.max,r.troops+5);
  }else if(path!==undefined)return false;
  r.step++;beginBattle(r);return true;
}
export function payout(r){return r.won+Number(r.turns>=2)+Number(r.phase==='victory')*5;}
export function settle(hq,r){
  if(r.paid||!['defeat','victory'].includes(r.phase))return false;
  const record=regionalRecord(hq,r.sector);
  hq.regions??={};hq.regions[r.sector]={...record,best:Math.max(record.best,r.won),runs:record.runs+1};
  r.score=payout(r);hq.marks+=r.score;hq.runs++;hq.best=Math.max(hq.best,r.won);
  if(r.phase==='victory'){hq.wins++;if(!hq.cleared.includes(r.sector))hq.cleared.push(r.sector);}
  hq.history.unshift({sector:r.sector,won:r.won,marks:r.score,victory:r.phase==='victory'});hq.history=hq.history.slice(0,12);
  r.paid=true;return true;
}
