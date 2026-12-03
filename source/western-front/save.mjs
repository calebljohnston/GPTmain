import {cards,fronts,patterns,hqItems,missions} from './content.mjs';
import {legal,spec} from './rules.mjs';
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
    if(!s||s.version!==1||!count(s.sector,4)||!['rifle','scout','radio','driver','leader'].includes(s.formation))return false;
    const h=s.hq,r=s.r;
    if(!h||!['marks','runs','wins','best'].every(k=>count(h[k]))||!ints(h.cleared,4)||!h.ranks||Object.entries(h.ranks).some(([id,n])=>!hqItems.some(i=>i.id===id&&count(n,i.prices.length)))||!Array.isArray(h.history)||h.history.length>12||!h.history.every(x=>count(x.sector,4)&&count(x.won,10)&&count(x.marks)&&typeof x.victory==='boolean'))return false;
    if(r===null)return true;
    if(!r||!phases.includes(r.phase)||!count(r.sector,4)||!count(r.step,9)||!count(r.won,10)||!count(r.troops,r.max)||!count(r.max,60)||!count(r.supply)||!count(r.rng,0xffffffff)||!count(r.seed,0xffffffff)||!count(r.variant,2)||!count(r.turns)||!card(r.formation)||!cardList(r.deck)||r.deck.length<6||!cardList(r.pool)||!cardList(r.spoils)||!r.rank||!Object.entries(r.rank).every(([id,v])=>card(id)&&count(v,3))||!Array.isArray(r.receipts)||!r.receipts.every(x=>typeof x==='string'&&x.length<500)||!Array.isArray(r.route)||r.route.length!==10)return false;
    if(!r.route.every(x=>member(fronts,x.terrain)&&member(missions,x.mission)&&count(x.offset,3)&&Array.isArray(x.order)&&x.order.length===4&&x.order.every(y=>member(patterns,y))))return false;
    if(r.contract!==null&&!['colors','atlas'].includes(r.contract)||r.priority!==null&&!card(r.priority))return false;
    if(['victory','defeat'].includes(r.phase))return r.paid===true&&count(r.score,30);
    const b=r.b;
    if(!b||!card(b.squad)||(b.gear!==null&&!card(b.gear))||!cardList(b.hand)||!cardList(b.draw)||!cardList(b.discard)||!['def','defense','turn','limit','target','base','ground'].every(k=>count(b[k],200))||!['pasture','crossing','depot','ridge','battery'].includes(b.art)||!(b.side===null||member(missions,b.side)))return false;
    const expected=spec(r);
    if(!['name','terrain','rule','art','boss','target','defense','limit','base'].every(k=>b[k]===expected[k])||JSON.stringify(b.variant)!==JSON.stringify(expected.variant))return false;
    if(r.phase==='battle')return legal(r,b.plan)&&b.hand.length<=7;
    return r.phase==='shop'&&Array.isArray(r.purchases)&&Array.isArray(r.offers)&&r.offers.length<=12&&r.offers.every(o=>['card','rank','contract','heal','trim','rations'].includes(o.kind)&&count(o.price,50)&&(!['card','contract','rank'].includes(o.kind)||card(o.id)));
  }catch{return false;}
}
export function decode(raw){try{const s=JSON.parse(raw);return valid(s)?s:null;}catch{return null;}}
export function load(storage){
  const raw=storage.getItem(saveKey),s=decode(raw);
  if(s)return {data:s,raw};
  const old=decode(storage.getItem(previous));
  return {data:old||blank(),raw,recovered:!!old,broken:!!raw&&!old};
}
export function persist(storage,data,expected){
  if(storage.getItem(saveKey)!==expected)throw Error('Another tab updated this campaign. Reload to resume it.');
  const raw=JSON.stringify(data);
  if(decode(expected))storage.setItem(previous,expected);
  storage.setItem(saveKey,raw);return raw;
}
