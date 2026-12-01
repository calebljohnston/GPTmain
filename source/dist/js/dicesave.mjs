import { defenders,battleLimits } from './dicegame.mjs';
import { SQUADS, KIT, PERKS, SITES, JOBS } from './dicecontent.mjs';

const PREFIX='foothold.dice.v1.';
const phases=['orders','pack','battle','camp','end'];
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const known=(obj,k)=>typeof k==='string'&&Object.hasOwn(obj,k);
const list=(value,obj,max)=>Array.isArray(value)&&value.length<=max&&new Set(value).size===value.length&&value.every(k=>known(obj,k));
const bad=()=>{throw Error('This expedition save is damaged or from a different version.');};
function valid(s){
  if(!s||s.version!==1||!phases.includes(s.phase)||!int(s.rng,0,4294967295)||!int(s.seed,0,4294967295)||!int(s.day,1,5)||!int(s.troops,0,100)||!int(s.supplies,0,100)||!int(s.losses,0,100))bad();
  if(!list(s.perks,PERKS,12)||!list(s.taken,SITES,5)||!list(s.sites,SITES,2)||s.sites.length!==2||!known(JOBS,s.job)||s.find&&!['colors','case'].includes(s.find)||!int(s.wins?.single,0,100)||!int(s.wins?.pair,0,100)||!Array.isArray(s.history)||s.history.length>5)bad();
  for(const [type,book] of [['squads',SQUADS],['kit',KIT]]){
    if(!list(s.decks?.[type],book,15)||!list(s.hand?.[type],book,4)||!list(s.bags?.[type],book,15))bad();
    if(!s.hand[type].length||[...s.hand[type],...s.bags[type]].some(k=>!s.decks[type].includes(k)))bad();
  }
  const p=s.plan,b=s.battle;
  if(s.phase!=='orders'){
    if(!p||!s.sites.includes(p.site)||!int(p.n,1,4)||!s.hand.squads.includes(p.squad)||!list(p.kit,KIT,5)||!p.kit.every(k=>s.hand.kit.includes(k))||typeof p.job!=='boolean')bad();
  }
  if(s.ridgeGuard!==undefined&&typeof s.ridgeGuard!=='boolean')bad();
  if(b?.training!==undefined&&(!Array.isArray(b.training)||b.training.length>2||b.training.some(k=>!['team','steady'].includes(k))))bad();
  if(p?.trainPairs!==undefined&&typeof p.trainPairs!=='boolean')bad();
  if(['battle','camp','end'].includes(s.phase)){
    const dice=(arr,max)=>Array.isArray(arr)&&arr.length<=max&&arr.every(n=>n===null||int(n,0,6));
    if(!b||!int(b.live,0,p.n)||!int(b.left,0,defenders(s,p.site))||!int(b.round,1,battleLimits(p.site,p.n).rounds)||!dice(b.mine,10)||!dice(b.used,10)||!dice(b.enemy,3)||!b.roundUses||!list(b.usedKit,KIT,6)||!int(b.shield,0,5)||typeof b.note!=='string'||!Array.isArray(b.recent)||b.recent.some(t=>typeof t!=='string'))bad();
    if(b.orderResult!==undefined&&(typeof b.orderResult!=='string'||b.orderResult.length>700))bad();
    if(b.cacheOrder!==undefined&&!['stay','escort'].includes(b.cacheOrder))bad();
    if(b.reserveLoss!==undefined&&!int(b.reserveLoss,0,1))bad();
    for(const k of ['supportUsed','firedStars','firedCompass'])if(b[k]!==undefined&&typeof b[k]!=='boolean')bad();
    if(s.phase==='battle'&&(b.live<1||b.left<1||s.troops<b.live))bad();
  }
  for(const h of [...s.history,...(s.report?[s.report]:[])]){
    if(!h||!known(SITES,h.site)||typeof h.captured!=='boolean'||typeof h.reason!=='string'||!Array.isArray(h.earn)||h.earn.some(n=>typeof n!=='string')||!int(h.paid,0,30)||!int(h.loss,0,5))bad();
  }
  if((s.phase==='camp'||s.phase==='end')&&!s.report)bad();
  if(s.phase==='end'&&!['victory','troops','time','ridge'].includes(s.ending))bad();
  if(s.phase==='camp'&&(!s.shop||s.shop.pool&&!known(SQUADS,s.shop.pool)&&!known(KIT,s.shop.pool)||s.shop.perk&&!known(PERKS,s.shop.perk)||!['','troops','perk','pool'].includes(s.shop.bought)))bad();
  return s;
}
function digest(t){let h=2166136261;for(let i=0;i<t.length;i++)h=Math.imul(h^t.charCodeAt(i),16777619);return (h>>>0).toString(36);}
function encode(s,rev){const data=JSON.stringify(valid(s));return JSON.stringify({data,rev,hash:digest(rev+'|'+data)});}
function decode(raw){
  const o=JSON.parse(raw);if(!int(o.rev,1,1000000)||typeof o.data!=='string'||o.hash!==digest(o.rev+'|'+o.data))bad();
  return {rev:o.rev,s:valid(JSON.parse(o.data))};
}
export function readRun(store,id){
  const entries=[];let corrupt=false;
  for(const slot of [0,1]){
    const raw=store.getItem(PREFIX+id+'.'+slot);
    if(raw)try{entries.push(decode(raw));}catch{corrupt=true;}
  }
  if(!entries.length&&corrupt)bad();
  return entries.sort((a,b)=>b.rev-a.rev)[0]||null;
}
export function runIds(store){
  const ids=new Set();
  for(let i=0;i<store.length;i++){
    const k=store.key(i);
    if(k?.startsWith(PREFIX)){const m=/^([1-9]\d*)\.[01]$/.exec(k.slice(PREFIX.length));if(m)ids.add(Number(m[1]));}
  }
  return [...ids].sort((a,b)=>b-a);
}
export function saveRun(store,id,s,rev){
  if((readRun(store,id)?.rev||0)!==rev)throw Error('This run changed in another tab. The latest turn has been loaded.');
  const next=rev+1;store.setItem(PREFIX+id+'.'+next%2,encode(s,next));return next;
}
export function backup(s){return 'FOOTHOLD DICE 1\n'+encode(s,1);}
export function restore(text){
  if(typeof text!=='string'||text.length>90000||!text.trim().startsWith('FOOTHOLD DICE 1\n'))bad();
  return decode(text.trim().slice('FOOTHOLD DICE 1\n'.length)).s;
}
export const RUN_PREFIX=PREFIX;
