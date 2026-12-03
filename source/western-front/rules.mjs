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
function draw(r,count,opening){
  const b=r.b;
  if(opening){
    const fixed=['m1','scout','move','volley','smoke'];
    for(const id of fixed){const i=b.draw.indexOf(id);if(i>=0){b.hand.push(id);b.draw.splice(i,1);}}
  }
  while(b.hand.length<count){
    if(!b.draw.length){if(!b.discard.length)break;b.draw=shuffle(r,b.discard);b.discard=[];}
    b.hand.push(b.draw.pop());
  }
}
export function spec(r,step=r.step){
  const route=r.route[step],f=fronts[route.terrain],boss=step===9,s=r.sector,v=variants[r.variant];
  return {name:regions[s].places[step],terrain:f.name,art:boss?regions[s].art:f.art,
    rule:boss?regions[s].rule:f.rule,boss,variant:boss?v:null,
    defense:Math.max(6,13+step*1.85+s*.85+(boss?10+v.def:f.def))|0,
    target:Math.max(6,10+step*1.27+s*.65+(boss?7+v.ground:f.ground))|0,
    limit:boss?5:4,base:4+Math.floor((step+1)/2)+Math.floor(s/3)+(step>=6?1:0)+(boss?1+v.pressure:0)};
}
function beginBattle(r,first=false){
  const s=spec(r),drawPile=shuffle(r,r.deck);
  if(r.priority){const i=drawPile.indexOf(r.priority);if(i>=0)drawPile.push(...drawPile.splice(i,1));r.priority=null;}
  r.phase='battle';
  r.b={...s,def:s.defense,ground:0,turn:1,squad:r.formation,gear:null,draw:drawPile,discard:[],hand:[],plan:[],carried:false,contractMet:false,side:!s.boss&&r.step>0?r.route[r.step].mission:null,sideDone:false};
  draw(r,5,first&&r.step===0);
}
export function intent(r){
  const b=r.b,route=r.route[r.step],key=route.order[(b.turn-1+route.offset)%4],p=patterns[key];
  const battery=b.boss&&r.sector===0&&b.turn%3===0;
  const bridge=!b.boss&&route.terrain==='bridge'&&b.turn===1;
  return {name:p.name,loss:Math.max(1,b.base+p.pressure+(battery?3:0)+(bridge?2:0)+(r.contract?2:0)),
    retreat:p.ground+(b.boss&&r.sector===1?2:0),repair:p.repair};
}
export function orders(r,plan=r.b.plan){return plan.reduce((a,i)=>a+cards[r.b.hand[i]].cost,0);}
export function capacity(r){return r.b.carried?4:3;}
export function legal(r,plan){return r.phase==='battle'&&Array.isArray(plan)&&new Set(plan).size===plan.length&&plan.every(i=>Number.isInteger(i)&&i>=0&&i<r.b.hand.length)&&orders(r,plan)<=capacity(r);}
export function setPlan(r,plan){if(!legal(r,plan))return false;r.b.plan=[...plan];return true;}
export function preview(r,plan=r.b.plan){
  if(!legal(r,plan))throw Error('Invalid plan');
  const b=r.b,enemy=intent(r),rank=id=>r.rank[id]||0;
  let squad=b.squad,gear=b.gear,hits=0,ground=0,cover=0,troops=r.troops,marked=false,spotted=false,
    movedAfterMark=false,hasSquad=false,orderedAfterSquad=false,moves=0,actions=0,extra=0;
  const combos=[];
  for(const i of plan){
    const id=b.hand[i],c=cards[id],level=rank(id);
    if(c.type==='Squad'){squad=id;hasSquad=true;}
    if(['Weapon','Vehicle','Gear'].includes(c.type))gear=id;
    if(c.type==='Order'){actions++;if(hasSquad)orderedAfterSquad=true;}
    if(c.type==='Move'){moves++;if(spotted)movedAfterMark=true;if(squad==='scout')ground+=1+rank('scout');}
    switch(id){
      case 'rifle':case 'leader':hits+=2+level;break;
      case 'scout':case 'driver':ground+=2+level;break;
      case 'sapper':cover+=3+level;break;
      case 'radio':case 'cable':case 'halftrack':case 'colors':cover+=2+level;break;
      case 'm1':hits+=1+level;break;
      case 'boots':case 'scope':ground+=1+level;break;
      case 'atlas':ground+=2+level;break;
      case 'volley':hits+=4+level+(marked?4+rank('mark'):0);if(marked){combos.push('Spotted volley');marked=false;}break;
      case 'mark':marked=true;spotted=true;ground+=1+level;break;
      case 'move':ground+=3+level;break;
      case 'smoke':ground+=1;cover+=3+level;break;
      case 'brace':cover+=5+level;break;
      case 'rush':ground+=7+2*level;troops=Math.max(0,troops-2);break;
      case 'rally':cover+=2+level;if(hasSquad&&troops>0){troops=Math.min(r.max,troops+2+level);combos.push('Squad rally');}break;
      case 'relay':ground+=2+level;extra++;break;
      case 'twin':if(gear==='m1')hits+=9+level*2;else{cover+=5+level;ground+=3+level;}break;
    }
    if(troops===0)break;
  }
  hits+=2+rank(squad);
  if(gear==='m1'){
    hits+=2+rank('m1');
    if(squad==='rifle'){hits+=2;combos.push('Rifle section + M1');}
  }
  if(gear==='boots')ground+=2+rank('boots');
  if(gear==='scope'&&spotted){ground+=3+rank('scope');combos.push('Field glasses + Spotter');}
  if(gear==='halftrack'){hits+=3+rank(gear);cover+=2;}
  if(gear==='cable'&&cover>=3){ground+=3+rank(gear);combos.push('Covered crossing');}
  if(gear==='colors'&&orderedAfterSquad){hits+=6;ground+=3;combos.push('Rally to the colors');}
  if(gear==='atlas'&&movedAfterMark){ground+=6;combos.push('Charted passage');}
  if(squad==='sapper'&&cover){hits+=Math.min(3+rank(squad),cover);combos.push('Engineer cover');}
  if(squad==='radio'&&actions>=2){hits+=4+rank(squad);combos.push('Radio coordination');}
  if(squad==='driver'&&gear==='halftrack'){hits+=2;ground+=3+rank(squad);combos.push('Motor column');}
  if(squad==='leader'&&moves&&actions){ground+=3+rank(squad);cover+=3;combos.push('Vale’s mixed orders');}
  if(marked)hits+=1+rank('mark');
  if(b.boss&&r.sector===4){if(b.turn%2)hits=Math.max(0,hits-3);else ground=Math.max(0,ground-3);}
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
  const bank=!win&&endTroops>0&&b.turn<b.limit&&capacity(r)-orders(r,plan)>=1;
  const defeat=endTroops===0?'Your company ran out of troops.':!win&&b.turn>=b.limit?'Time ran out before you took the position.':'';
  return {squad,gear,hits,ground,cover,combos,extra,struck,advanced,win,route:struck===0?'Defense broken':'Ground captured',replied,losses,repair:def-struck,retreat:advanced-endGround,def,endGround,endTroops:finalTroops,side,defeat,bank,earnsContract,spent:orders(r,plan),volunteers:troops-r.troops};
}
function record(r,lines){r.receipts=lines;}
export function resolve(r){
  if(r.phase!=='battle')return null;
  const b=r.b,p=preview(r);r.turns++;
  const change=p.endTroops-r.troops;
  record(r,[...p.combos,p.hits+' hits · '+p.ground+' ground · '+p.cover+' cover',p.win?p.route+' before the enemy could reply.':p.defeat||('Enemy replied. '+(change<0?-change+' troops lost.':change>0?change+' troops recovered.':'All troops safe.'))]);
  if(r.contract&&p.earnsContract&&!b.contractMet){r.receipts.unshift('Contract sequence completed');b.contractMet=true;}
  if(p.side){b.sideDone=true;if(p.side!=='escort')r.supply+=2;r.receipts.unshift(missions[p.side].name+(p.side==='escort'?' · replacements arrived':' · +2 supply'));}
  r.troops=p.endTroops;b.ground=p.endGround;b.def=p.def;b.squad=p.squad;b.gear=p.gear;b.plan=[];
  if(p.win){
    r.won++;const pay=3+(b.turn<=2?1:0);r.supply+=pay;r.lastPay=pay;
    if(r.contract){
      if(b.contractMet){r.deck.push(r.contract);r.priority=r.contract;r.spoils.push(r.contract);r.receipts.unshift(cards[r.contract].name+' earned');}
      else r.receipts.unshift('Contract missed · required sequence unplayed');
      r.contract=null;
    }
    if(r.step===9)r.phase='victory';
    else{r.phase='shop';r.offers=market(r);r.purchases=[];}
  }else if(p.defeat){r.phase='defeat';r.reason=p.defeat;}
  else{b.discard.push(...b.hand);b.hand=[];b.carried=p.bank;b.turn++;draw(r,5+Math.min(2,p.extra));}
  return p;
}
function market(r){
  const shuffled=shuffle(r,r.pool);
  const rare=shuffled.filter(id=>['twin','rush','halftrack','leader','driver','cable','radio'].includes(id));
  const stocked=shuffled.filter(id=>!rare.includes(id)).slice(0,3).concat(rare.slice(0,1));
  const unique=shuffle(r,[...new Set(r.deck)].filter(id=>(r.rank[id]||0)<3));
  const offers=[{kind:'heal',price:5},{kind:'trim',price:3},...stocked.map(id=>({kind:'card',id,price:rare.includes(id)?6:4})),
    ...unique.slice(0,3).map(id=>({kind:'rank',id,price:4+(r.rank[id]||0)*2}))];
  if(r.step>=1&&r.step<=7&&random(r)<.18){
    offers.push({kind:'contract',id:pick(r,['colors','atlas']),price:3});
  }else offers.push({kind:'rations',price:2});
  return offers;
}
export function buyReason(r,n,remove){
  if(r.phase!=='shop')return 'Shop closed';
  const o=r.offers[n];if(!o)return 'Unavailable';if(o.sold)return 'Taken';if(r.supply<o.price)return 'Need '+(o.price-r.supply)+' supply';
  if(o.kind==='heal'&&r.troops===r.max)return 'Roster full';
  if(o.kind==='trim'&&(r.deck.length<=6||(remove!==undefined&&!r.deck.includes(remove))))return 'Keep at least 6 cards';
  if(o.kind==='rations'&&r.troops===r.max)return 'Roster full';
  return '';
}
export function buy(r,n,remove){
  if(buyReason(r,n,remove))return false;
  const o=r.offers[n];if(o.kind==='trim'&&!r.deck.includes(remove))return false;
  switch(o.kind){
    case 'heal':r.troops=Math.min(r.max,r.troops+5);break;
    case 'rations':r.troops=Math.min(r.max,r.troops+2);break;
    case 'trim':r.deck.splice(r.deck.indexOf(remove),1);if(r.priority===remove&&!r.deck.includes(remove))r.priority=null;break;
    case 'card':r.deck.push(o.id);r.priority=o.id;break;
    case 'rank':r.rank[o.id]=(r.rank[o.id]||0)+1;break;
    case 'contract':r.contract=o.id;break;
  }
  r.supply-=o.price;o.sold=true;r.purchases.push(o.kind);return true;
}
export function march(r){if(r.phase!=='shop')return false;r.step++;beginBattle(r);return true;}
export function payout(r){return r.won+Number(r.turns>=2)+Number(r.phase==='victory')*5;}
export function settle(hq,r){
  if(r.paid||!['defeat','victory'].includes(r.phase))return false;
  r.score=payout(r);hq.marks+=r.score;hq.runs++;hq.best=Math.max(hq.best,r.won);
  if(r.phase==='victory'){hq.wins++;if(!hq.cleared.includes(r.sector))hq.cleared.push(r.sector);}
  hq.history.unshift({sector:r.sector,won:r.won,marks:r.score,victory:r.phase==='victory'});hq.history=hq.history.slice(0,12);
  r.paid=true;return true;
}
