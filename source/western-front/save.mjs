import {rollProfileOK} from './roll-save.mjs';
import {supportRoles,specializations,officers,depotIssues} from './campaign.mjs';
import {cards,fronts,patterns,hqItems,missions} from './content.mjs';
import {legal,spec,resolve} from './rules.mjs';
export const saveKey='foothold.western-front.v1';
const previous=saveKey+'.previous';
const count=(x,max=10000000)=>Number.isInteger(x)&&x>=0&&x<=max;
const member=(table,id)=>typeof id==='string'&&Object.hasOwn(table,id);
const card=id=>member(cards,id);
const cardList=a=>Array.isArray(a)&&a.length<=160&&a.every(card);
const ints=(a,max)=>Array.isArray(a)&&a.every(i=>count(i,max));
const phases=['battle','shop','defeat','victory'];
export function blank(){return {version:1,hq:{marks:0,runs:0,wins:0,best:0,cleared:[],ranks:{},history:[]},r:null,sector:0,formation:'rifle'};}
export function valid(s){
  try{
    if(!s||s.version!==1||!rollProfileOK(s)||!count(s.sector,4)||!['rifle','scout','radio','driver','leader'].includes(s.formation))return false;
    const h=s.hq,r=s.r;
    if(!h||!['marks','runs','wins','best'].every(k=>count(h[k]))||!ints(h.cleared,4)||!h.ranks||Object.entries(h.ranks).some(([id,n])=>!hqItems.some(i=>i.id===id&&count(n,i.prices.length)))||!Array.isArray(h.history)||h.history.length>12||!h.history.every(x=>count(x.sector,4)&&count(x.won,10)&&count(x.marks)&&typeof x.victory==='boolean'))return false;
    if(h.regions!==undefined&&(!h.regions||typeof h.regions!=='object'||Object.entries(h.regions).some(([s,v])=>!['0','1','2','3','4'].includes(s)||!v||!count(v.best,10)||!count(v.level,3)||!count(v.runs))))return false;
    if(r===null)return true;
    if(!r||!phases.includes(r.phase)||!count(r.sector,4)||!count(r.step,9)||!count(r.won,10)||!count(r.troops,r.max)||!count(r.max,60)||!count(r.supply)||!count(r.rng,0xffffffff)||!count(r.seed,0xffffffff)||!count(r.variant,2)||!count(r.turns)||!card(r.formation)||!cardList(r.deck)||r.deck.length<6||!cardList(r.pool)||!cardList(r.spoils)||!r.rank||!Object.entries(r.rank).every(([id,v])=>card(id)&&count(v,3))||!Array.isArray(r.receipts)||!r.receipts.every(x=>typeof x==='string'&&x.length<500)||!Array.isArray(r.route)||r.route.length!==10)return false;
    if(r.field!==undefined){
      const f=r.field;
      if(!f||typeof f.issued!=='boolean'||!count(f.level,3)||!count(f.officer,officers.length-1)||![2,3].includes(f.meet)||!['ahead','captured','escaped'].includes(f.status)||!depotIssues.includes(f.issue)||![null,'depot','hospital'].includes(f.route))return false;
      if(f.support!==undefined&&(!Array.isArray(f.support)||new Set(f.support).size!==f.support.length||
          !f.support.every(id=>member(supportRoles,id)&&r.deck.includes(id))))return false;
      const helped=r.b?.helped;
      if(helped!==undefined&&(!Array.isArray(helped)||new Set(helped).size!==helped.length||
          !helped.every(id=>member(supportRoles,id)&&(r.phase!=='battle'||f.support?.includes(id)))))return false;
      if(f.mods!==undefined&&(!f.mods||typeof f.mods!=='object'||Array.isArray(f.mods)||!Object.entries(f.mods).every(([card,id])=>specializations[id]?.card===card)))return false;
      if((r.step>=5)!==(f.route!==null))return false;
      if(typeof r.b?.push!=='boolean'||(r.phase==='battle'&&r.b.push&&!r.b.plan.length))return false;
    }
    if(!r.route.every(x=>member(fronts,x.terrain)&&member(missions,x.mission)&&count(x.offset,3)&&Array.isArray(x.order)&&x.order.length===4&&x.order.every(y=>member(patterns,y))))return false;
    if(r.contract!==null&&!['colors','atlas'].includes(r.contract)||r.priority!==null&&!card(r.priority))return false;
    if(['victory','defeat'].includes(r.phase))return r.paid===true&&count(r.score,30);
    const b=r.b;
    if(!b||!card(b.squad)||(b.gear!==null&&!card(b.gear))||!cardList(b.hand)||!cardList(b.draw)||!cardList(b.discard)||!['def','defense','turn','limit','target','base','ground'].every(k=>count(b[k],200))||!['pasture','crossing','depot','ridge','battery'].includes(b.art)||!(b.side===null||member(missions,b.side)))return false;
    if(b.twoOrders!==undefined&&b.twoOrders!==true)return false;
    const expected=spec(r);
    if(!['name','terrain','rule','art','boss','target','defense','limit','base'].every(k=>b[k]===expected[k])||JSON.stringify(b.variant)!==JSON.stringify(expected.variant))return false;
    if(r.phase==='battle')return legal(r,b.plan)&&b.hand.length<=(b.twoOrders?8:7);
    return r.phase==='shop'&&Array.isArray(r.purchases)&&Array.isArray(r.offers)&&r.offers.length<=12&&r.offers.every(o=>['card','rank','contract','heal','trim','rations','mod'].includes(o.kind)&&(o.kind!=='mod'||(r.field&&member(specializations,o.mod)&&specializations[o.mod].card===o.id))&&count(o.price,50)&&(!['card','contract','rank'].includes(o.kind)||card(o.id)));
  }catch{return false;}
}
function matchesLostTurn(ended,before){
  if(ended?.phase!=='defeat'||before?.phase!=='battle'||before.lastTurn!==undefined||
    before.seed!==ended.seed||before.sector!==ended.sector||before.step!==ended.step||before.turns+1!==ended.turns)return false;
  try{
    if(!valid({...blank(),r:before}))return false;
    const copy=structuredClone(before),p=resolve(copy,null,false);
    return !!p.defeat&&p.defeat===ended.reason&&p.endTroops===ended.troops&&p.def===ended.b.def&&p.endGround===ended.b.ground&&copy.b.turn===ended.b.turn;
  }catch{return false;}
}
export function decode(raw){
  try{
    const s=JSON.parse(raw);
    if(!valid(s))return null;
    if(s.r?.lastTurn&&!matchesLostTurn(s.r,s.r.lastTurn))delete s.r.lastTurn;
    return s;
  }catch{return null;}
}
export function load(storage){
  const raw=storage.getItem(saveKey),s=decode(raw);
  if(s){
    if(s.r?.phase==='defeat'&&!s.r.lastTurn){
      const before=decode(storage.getItem(previous))?.r;
      if(matchesLostTurn(s.r,before))s.r.lastTurn=before;
    }
    return {data:s,raw};
  }
  const old=decode(storage.getItem(previous));
  return {data:old||blank(),raw,recovered:!!old,broken:!!raw&&!old};
}
export function restartCampaign(storage,expected){
  if(storage.getItem(saveKey)!==expected)throw Error('Another tab updated this campaign.');
  const fresh=blank(),raw=JSON.stringify(fresh);
  storage.setItem(saveKey,raw);
  try{storage.removeItem(previous);}
  catch(error){
    if(expected===null)storage.removeItem(saveKey);else storage.setItem(saveKey,expected);
    throw error;
  }
  return {data:fresh,raw};
}
export function persist(storage,data,expected){
  if(storage.getItem(saveKey)!==expected)throw Error('Another tab updated this campaign. Reload to resume it.');
  const raw=JSON.stringify(data);
  if(decode(expected))storage.setItem(previous,expected);
  storage.setItem(saveKey,raw);return raw;
}
