import {handRecordFor} from './hand-record.mjs';

// A service ribbon licenses the first order. The others are bought once and
// are equipped one at a time when a new company deploys.
export const hqOrders=[
  {id:'quartermaster',name:'Quartermaster',icon:'supply',price:0,effect:'Start each operation with 3 extra Supply.'},
  {id:'dugIn',name:'Prepared positions',icon:'shield',price:3,effect:'Block one extra hit on the first hand at each position.'},
  {id:'openingSalvo',name:'Opening salvo',icon:'burst',price:5,effect:'Your first hand at each position gains 10 damage before the multiplier if you roll a soldier.'}
];
const hqDecorations=[
  {name:'Service ribbon',key:'service',goal:'Finish an operation.',earned:s=>s.finished>0},
  {name:'Campaign ribbon',key:'patrol',goal:'Secure three positions in one operation.',earned:s=>s.best>=3},
  {name:'Victory medal',key:'victory',goal:'Clear all six positions.',earned:s=>s.wins>0}
];
function hqOrder(id){return hqOrders.find(card=>card.id===id);}
function hqOwns(summary,card){return card.price===0?summary.finished>0:summary.owned.includes(card.id);}

export function handHQSummary(run){
  const record=handRecordFor(run);
  const results=Object.values(record.finished);
  const wins=results.filter(Boolean).length;
  const earned=results.length*3+wins*2+record.best;
  const owned=run?.headquarters?.owned||[];
  const balance=earned-owned.reduce((sum,id)=>sum+hqOrder(id).price,0);
  return {best:record.best,finished:results.length,wins,earned,owned,balance,
    equipped:run?.headquarters?.equipped||(results.length?'quartermaster':null)};
}
export function handHQValid(run){
  const locker=run.headquarters;
  if(locker!==undefined){
    if(!locker||!Array.isArray(locker.owned)||locker.owned.length>hqOrders.length-1||
      locker.owned.some((id,i)=>!hqOrder(id)?.price||locker.owned.indexOf(id)!==i)||
      !hqOrder(locker.equipped))return false;
    const summary=handHQSummary(run);
    if(!summary.finished||!hqOwns(summary,hqOrder(locker.equipped)))return false;
  }
  if(run.hqCard===undefined)return true;
  const card=hqOrder(run.hqCard);
  return !!card&&hqOwns(handHQSummary(run),card);
}
// Purchases are entitlements. Restoring another branch keeps both sets. If
// two devices spent the same merits, their union counts against future earnings.
export function handHQMerge(incoming,existing){
  if(!incoming&&!existing)return undefined;
  const owned=hqOrders.filter(x=>x.price&&(incoming?.owned.includes(x.id)||existing?.owned.includes(x.id))).map(x=>x.id);
  return {owned,equipped:incoming?.equipped||existing.equipped};
}
export function handHQBuy(run,id){
  if(!run)return false;
  const card=hqOrder(id),summary=handHQSummary(run);
  if(!card||!summary.finished||hqOwns(summary,card)||card.price>summary.balance)return false;
  run.headquarters=handHQMerge({owned:[id],equipped:id},run.headquarters);
  return true;
}
export function handHQEquip(run,id){
  if(!run)return false;
  const card=hqOrder(id),summary=handHQSummary(run);
  if(!card||!hqOwns(summary,card)||summary.equipped===id)return false;
  run.headquarters={owned:[...summary.owned],equipped:id};
  return true;
}
function hqCardMarkup(card,summary){
  const owned=hqOwns(summary,card),equipped=summary.equipped===card.id;
  const buyable=summary.finished>0&&summary.balance>=card.price;
  const label=equipped?'Equipped':owned?'Equip':!card.price?'Earn service ribbon':card.price+' merits';
  const button='<button type="button" class="hqOrderButton" data-do="'+(owned?'huHQEquip':'huHQBuy')+'" data-id="'+card.id+'"'+
    (equipped||!owned&&!buyable?' disabled':'')+' aria-label="'+label+' · '+card.name+'">'+label+'</button>';
  return '<article class="hqOrder"><i class="hqOrderArt hqArt-'+card.icon+'" aria-hidden="true"></i><div><b>'+card.name+'</b>'+
    '<p>'+card.effect+'</p></div>'+button+'</article>';
}
export function handHQView(run){
  const s=handHQSummary(run),ended=run?.phase==='defeat'||run?.phase==='victory';
  const ribbons=hqDecorations.map(d=>{
    const earned=d.earned(s);
    return '<li class="hqMedal" data-earned="'+earned+'"><i class="hqRibbon hqRibbon-'+d.key+'" aria-hidden="true"></i><b>'+d.name+'</b><small>'+
      (earned?(d.key==='service'?'Unlocks Quartermaster':'Awarded'):run?.supplyRun&&d.key==='victory'?'Clear all three positions.':d.goal)+'</small></li>';
  }).join('');
  return '<section class="hqPanel" aria-label="Headquarters"><header><h3>Headquarters</h3><strong>'+Math.max(s.balance,0)+' merits</strong></header>'+
    (ended?'<p class="hqPay">This operation earned '+(run.phase==='victory'?5:3)+' merits for finishing. Each new personal-best position earns 1 more.</p>':
      '<p class="hqPay">Earn 3 merits for finishing an operation, 2 more for victory and 1 for each new personal-best position.</p>')+
    (s.balance<0?'<p>'+(-s.balance)+' future merits cover purchases combined from restored operations.</p>':'')+
    '<ul class="hqMedals" aria-label="Medals">'+ribbons+'</ul>'+
    '<h4>Order cards</h4><p>Equip one permanent ability for your next operation.</p>'+
    hqOrders.map(c=>hqCardMarkup(c,s)).join('')+'</section>';
}
