import {fieldOrdersFor} from './field-order.mjs';
import {fieldGear} from './field-gear.mjs';
import {companies} from './companies.mjs';
import {rollCards,rollKitOK,rollChoices,rollLinks,validBases} from './roll-catalog.mjs';
import {fronts,patterns,missions,regions} from './content.mjs';
import {rollSpec} from './roll-rules.mjs';

const rollNumberOK=(n,max=1e7)=>Number.isInteger(n)&&n>=0&&n<=max;
const rollID=id=>typeof id==='string'&&Object.hasOwn(rollCards,id);
function rollRanksOK(obj,max,ids=Object.keys(rollCards)){
  return !!obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.entries(obj).every(([k,n])=>ids.includes(k)&&rollNumberOK(n,max));
}
function validNumberEffect(effect){
  return effect&&typeof effect.name==='string'&&effect.name.length<=100&&
    (['high','straight'].includes(effect.key)||(rollID(effect.key)&&rollCards[effect.key].family!=='number'))&&
    ['hits','cover','ground'].every(k=>rollNumberOK(effect[k],100));
}
function validReportOrder(faces,order){
  if(order===undefined)return true;
  if(!order||!Array.isArray(faces))return false;
  const expected=fieldOrdersFor({mixed:true,supply:1},faces).find(option=>option.key===order.key);
  return !!expected && ['name','detail','cost','ground','cover','actor','source'].every(k=>order[k]===expected[k]) &&
    Array.isArray(order.members)&&order.members.length===expected.members.length&&order.members.every((n,i)=>n===expected.members[i]);
}
function rollReportOK(p,width){
  return !p||((p.impact===undefined&&p.choices===undefined||
    validNumberEffect(p.impact)&&Array.isArray(p.choices)&&p.choices.length<=width+2&&p.choices.every(validNumberEffect)&&p.choices.some(o=>o.key===p.impact.key))&&
    (p.gear===undefined||Object.hasOwn(fieldGear,p.gear))&&
    Array.isArray(p.faces)&&p.faces.length<=width&&p.faces.every(f=>rollID(f.id)&&typeof f.crew==='boolean'&&typeof f.active==='boolean'&&['hits','ground','cover','heal','supply'].every(k=>rollNumberOK(f[k],200)))&&
    validReportOrder(p.faces,p.order)&&
    (p.links===undefined||(Array.isArray(p.links)&&p.links.length<=rollLinks.length&&p.links.every(l=>l&&rollLinks.some(x=>x.key===l.key&&x.name===l.name&&x.axis===l.axis)&&rollNumberOK(l.amount,50)&&rollNumberOK(l.base,50)&&typeof l.text==='string'&&l.text.length<=90&&Array.isArray(l.members)&&l.members.length===3&&l.members.every(n=>rollNumberOK(n,p.faces.length-1)))))&&
    (p.damage===undefined||(p.damage&&rollNumberOK(p.damage.base,200)&&rollNumberOK(p.damage.flat,50)&&[1,1.5].includes(p.damage.called)&&[1,1.25].includes(p.damage.colors)&&rollNumberOK(p.damage.blocked,3)))&&
    Array.isArray(p.combos)&&p.combos.length<=20&&p.combos.every(x=>typeof x==='string'&&x.length<=180)&&
    ['endDef','endGround','endTroops','hits','ground','cover','heal','supply','losses','retreat','repair'].every(k=>rollNumberOK(p[k],200))&&
    typeof p.win==='boolean'&&typeof p.strikeout==='boolean'&&typeof p.defeat==='string');
}
export function rollRunOK(r,allowSnapshot=true){
  if(r?.company!==undefined&&(!r.mixed||!Object.hasOwn(companies,r.company)))return false;
  if(r?.paceVersion!==undefined&&(!r.company||r.paceVersion!==2))return false;
  if(r?.b?.turned!==undefined&&(!r.company||r.b.turned!==true))return false;
  if(r?.b?.order!==undefined&&(!r.mixed||!['push','cover'].includes(r.b.order)))return false;
  if(r?.mixed!==undefined&&(r.mixed!==true||!r.bases))return false;
  if(!r||r.mode!=='dice'||!rollNumberOK(r.sector,4)||!rollNumberOK(r.step,9)||!rollNumberOK(r.won,10)||!['battle','shop','victory','defeat'].includes(r.phase)||
    !rollKitOK(r.loadout)||!Array.isArray(r.deck)||(r.bases===undefined?(r.deck.length<10||r.deck.length>14):(!validBases(r.bases,r.width)||r.deck.length!==6*r.width))||!r.deck.every(rollID)||!rollRanksOK(r.rank,3)||
    ![4,5].includes(r.width)||![2,3].includes(r.rolls)||!rollNumberOK(r.max,60)||!rollNumberOK(r.troops,r.max)||!rollNumberOK(r.supply)||
    !rollNumberOK(r.turns)||!rollNumberOK(r.seed,0xffffffff)||!rollNumberOK(r.rng,0xffffffff)||!r.rng||!rollNumberOK(r.variant,2)||r.contract!==null)return false;
  const f=r.field;
  if(!f||!rollNumberOK(f.level,3)||!rollNumberOK(f.officer,2)||![2,3].includes(f.meet)||!['ahead','captured','escaped'].includes(f.status)||![null,'hospital','depot'].includes(f.route)||(r.step>=5)!==(f.route!==null))return false;
  if(!Array.isArray(r.unlocks)||!r.unlocks.every(x=>['radio','motor','leader'].includes(x))||!Array.isArray(r.route)||r.route.length!==10||
    !r.route.every(x=>Object.hasOwn(fronts,x.terrain)&&Object.hasOwn(missions,x.mission)&&rollNumberOK(x.offset,3)&&Array.isArray(x.order)&&x.order.length===4&&x.order.every(k=>Object.hasOwn(patterns,k))))return false;
  const b=r.b;
  if(!b||!Array.isArray(b.slots)||b.slots.length!==r.width||!b.slots.every(rollID)||(r.phase==='battle'&&!b.slots.every(id=>r.deck.includes(id)))||
    !Array.isArray(b.held)||b.held.length!==r.width||!b.held.every(x=>typeof x==='boolean')||!(b.prefer===null||(rollNumberOK(b.prefer,r.width-1)&&rollCards[b.slots[b.prefer]].family==='weapon'))||
    !rollNumberOK(b.rollsLeft,r.rolls-1)||!rollNumberOK(b.rollNumber,r.rolls)||b.rollNumber+b.rollsLeft!==r.rolls||!rollNumberOK(b.turn,b.limit)||b.turn<1)return false;
  if(r.mixed&&!(b.power==='high'||b.power==='straight'||(rollID(b.power)&&rollCards[b.power].family!=='number')))return false;
  if(!r.mixed&&r.deck.some(id=>rollCards[id].family==='number'))return false;
  if(r.bases&&(!Array.isArray(b.sides)||b.sides.length!==r.width||!b.sides.every((n,i)=>rollNumberOK(n,5)&&(r.phase!=='battle'||b.slots[i]===r.deck[6*i+n]))))return false;
  const s=rollSpec(r);
  if(!['name','terrain','art','target','defense','base','limit','boss'].every(k=>b[k]===s[k])||!rollNumberOK(b.def,b.defense)||!rollNumberOK(b.ground,b.target)||!b.enemy||!['name','loss','retreat','repair'].every(k=>typeof b.enemy[k]===(k==='name'?'string':'number')))return false;
  if(r.phase==='battle'&&(!r.troops||!b.def||b.ground>=b.target||r.paid||r.won!==r.step))return false;
  if(b.gearUsed!==undefined&&(!r.fieldGear||b.gearUsed!==true))return false;
  if(r.fieldGear!==undefined&&(!r.company||!Object.hasOwn(fieldGear,r.fieldGear)))return false;
  if(r.phase==='shop'&&(r.won!==r.step+1||!Array.isArray(r.offers)||r.offers.length>12||!r.offers.every(o=>o&&['face','rank','ration','heal','gear'].includes(o.kind)&&(o.kind!=='gear'||(r.company&&Object.hasOwn(fieldGear,o.id)))&&rollNumberOK(o.price,20)&&(!['face','rank'].includes(o.kind)||rollID(o.id))&&(o.sold===undefined||o.sold===true))))return false;
  if(r.shopRestock!==undefined&&(!r.shopRestock||r.shopRestock.price!==1||typeof r.shopRestock.used!=='boolean'||!Array.isArray(r.offers)||r.offers.length!==4))return false;
  if(['victory','defeat'].includes(r.phase)&&(!r.paid||!rollNumberOK(r.score,20)))return false;
  return rollReportOK(r.report,r.width)&&(!r.lastTurn||(allowSnapshot&&r.phase==='defeat'&&r.lastTurn.phase==='battle'&&rollRunOK(r.lastTurn,false)));
}
export function rollProfileOK(p){
  const t=p.diceTraining;
  return (p.company===undefined||Object.hasOwn(companies,p.company))&&(!p.dieLoadout||validBases(p.dieLoadout,5))&&(!t||(typeof t==='object'&&!Array.isArray(t)&&[t.slot,t.reroll].every(v=>v===undefined||rollNumberOK(v,1))&&(!t.faces||rollRanksOK(t.faces,1,Object.values(rollChoices).flat()))))&&
    (!p.diceKit||rollKitOK(p.diceKit))&&(p.diceRun==null||rollRunOK(p.diceRun));
}
