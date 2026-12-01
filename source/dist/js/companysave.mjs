import { ROADS, atRoadFork, routeSite } from './companyroute.mjs';
import { LEADERS, PERSONAL_GEAR, STAFF_RULES } from './companycrew.mjs';
import { COMPANY_RULES, COMPANY_CARDS, COMPANY_STARTS, playCompanyCard, companyCopy } from './company.mjs';
export const COMPANY_PREFIX='foothold.company.v1.';
const integer=(v,min=0,max=1000000)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const validKey=v=>typeof v==='string'&&Object.hasOwn(COMPANY_CARDS,v);
const pile=v=>Array.isArray(v)&&v.length<=Object.keys(COMPANY_CARDS).length&&v.every(validKey);
const fail=()=>{throw Error('Incomplete or damaged company save.');};
function validate(s){
  if(s?.version!==1)throw Error('Unsupported company save version. Keep the original backup.');
  if(!integer(s.rng,0,4294967295)||!integer(s.seed,0,4294967295)||!COMPANY_STARTS.some(k=>k.id===s.kit))fail();
  if(s.record!==undefined&&!integer(s.record))fail();
  if(!integer(s.troops,0,COMPANY_RULES.capacity)||!integer(s.grit,0,COMPANY_RULES.gritCap)||!['fight','draft','lost'].includes(s.phase))fail();
  for(const k of ['fallen','recruited','cleared','scrip','guard','carry','lossHere','cardsPlayed','criticalHits','blocked'])if(!integer(s[k]))fail();
  for(const k of ['last','lastHand'])if(typeof s[k]!=='string'||s[k].length>500)fail();
  for(const k of ['mark','echo','tutorial'])if(typeof s[k]!=='boolean')fail();
  if(s.troops!==COMPANY_RULES.start+s.recruited-s.fallen||s.sector!==s.cleared+(s.phase==='draft'?0:1)||!integer(s.round,1)||!integer(s.orders,0,2))fail();
  if(!integer(s.enemy?.id,0,6)||!integer(s.enemy?.max,1)||!integer(s.enemy.hp,0,s.enemy.max)||((s.enemy.hp===0)!==(s.phase==='draft'&&s.route?.result?.method!=='escort'))||((s.troops===0)!==(s.phase==='lost')))fail();
  if(![s.deck,s.hand,s.draw,s.discard].every(pile)||s.deck.length<6||!s.levels||typeof s.levels!=='object')fail();
  const seen=[...s.hand,...s.draw,...s.discard];
  if(seen.length!==s.deck.length||new Set(seen).size!==seen.length||new Set(s.deck).size!==s.deck.length||!s.deck.every(k=>seen.includes(k)&&integer(s.levels[k],1,3))||Object.keys(s.levels).length!==s.deck.length)fail();
  if(s.phase==='fight'&&(s.orders<1||s.hand.length!==s.orders+1))fail();
  if(s.used!==null&&(!s.used||!validKey(s.used.id)||!integer(s.used.index,0,2)||!s.discard.includes(s.used.id)))fail();
  if(s.used&&(s.used.damage!==undefined&&!integer(s.used.damage)||s.used.block!==undefined&&!integer(s.used.block)))fail();
  if(s.held!==null&&!validKey(s.held))fail();
  const r=s.route;
  if(r!==undefined){
    if(!r||!integer(r.assault)||!integer(r.escort)||r.assault+r.escort>s.cleared||!integer(r.drill,0,3)||!integer(r.screen,0,3)
      ||!integer(r.goal,1)||!integer(r.window,1,3)||!integer(r.progress,0,r.goal)||![null,'assault','escort'].includes(r.entry))fail();
    if(r.road!==undefined){
      if(typeof r.road!=='string'||!Object.hasOwn(ROADS,r.road)||typeof r.supportSpent!=='boolean')fail();
      const index=routeSite(s.sector).index;
      if(index===0&&!atRoadFork(s)||index===1&&s.enemy.id!==ROADS[r.road].enemy||index<2&&r.supportSpent)fail();
    }else if(r.supportSpent!==undefined)fail();
    const outcome=r.result;
    if((s.phase==='draft')!==!!outcome)fail();
    if(outcome){
      if(!['assault','escort'].includes(outcome.method)||!validKey(outcome.card)||!(outcome.first===null||validKey(outcome.first))||!(outcome.kept===null||validKey(outcome.kept)&&s.hand.includes(outcome.kept))
        ||![null,'drill','screen'].includes(outcome.training)||!['credits','enlisted','warded','before','hit','lost'].every(k=>integer(outcome[k])))fail();
      if(outcome.method==='escort'&&(r.progress!==r.goal||s.enemy.hp===0)||outcome.enlisted>4||outcome.before+outcome.enlisted-outcome.lost!==s.troops)fail();
    }
    const event=r.receipt;
    if(event&&(!validKey(event.card)||!(event.first===null||validKey(event.first))||!['round','hit','blocked','gained','loss','saved'].every(k=>integer(event[k]))))fail();
  }
  const staff=s.staff;
  if(staff!==undefined){
    if(!staff||!Array.isArray(staff.roster)||staff.roster.length>STAFF_RULES.slots||!Array.isArray(staff.gear)||staff.gear.length>Object.keys(PERSONAL_GEAR).length
      ||new Set(staff.gear).size!==staff.gear.length||!staff.gear.every(k=>typeof k==='string'&&Object.hasOwn(PERSONAL_GEAR,k))
      ||!integer(staff.ammo,0,STAFF_RULES.ammoCap)||typeof staff.triage!=='boolean'||typeof staff.radioUsed!=='boolean')fail();
    const worn=new Set(),roster=new Set();
    for(const p of staff.roster){
      if(!p||typeof p.id!=='string'||!Object.hasOwn(LEADERS,p.id)||roster.has(p.id)||!integer(p.uses)||!(p.gear===null||staff.gear.includes(p.gear)&&!worn.has(p.gear)))fail();
      const tactic=LEADERS[p.id].signature;
      if(!s.deck.includes(tactic)||s.levels[tactic]!==Math.min(3,1+Math.floor(p.uses/STAFF_RULES.promotion)))fail();
      roster.add(p.id);if(p.gear)worn.add(p.gear);
    }
    if(staff.triage&&!roster.has('ward'))fail();
  }
  for(const [k,l] of Object.entries(LEADERS))if(s.deck.includes(l.signature)&&!staff?.roster.some(p=>p.id===k))fail();
  const validReward=id=>validKey(id)||id==='recruits'||staff&&Object.hasOwn(LEADERS,id)&&staff.roster.length<STAFF_RULES.slots&&!staff.roster.some(p=>p.id===id)
    ||staff?.roster.length&&Object.hasOwn(PERSONAL_GEAR,id)&&!staff.gear.includes(id);
  if(!Array.isArray(s.offers)||s.offers.length>3||s.offers.some(o=>!o||(typeof o.id!=='string'||!validReward(o.id))||!integer(o.cost,0,10))||new Set(s.offers.map(o=>o.id)).size!==s.offers.length)fail();
  if(s.phase==='draft'?!s.offers.some(o=>o.id==='recruits'):s.offers.length!==0)fail();
  if(s.beforeLead!==undefined){
    const b=s.beforeLead;
    if(!r||s.orders!==1||s.phase!=='fight'||!b||b.beforeLead!==undefined||b.phase!=='fight'||b.orders!==2||!s.used||b.seed!==s.seed)fail();
    validate(b);
    const replay=companyCopy(b);playCompanyCard(replay,s.used.id);
    const current={...s};delete current.beforeLead;delete replay.beforeLead;replay.record=current.record;
    if(JSON.stringify(current)!==JSON.stringify(replay))fail();
  }
  return s;
}
function digest(data){
  let h=2166136261;for(let i=0;i<data.length;i++)h=Math.imul(h^data.charCodeAt(i),16777619);
  return (h>>>0).toString(36);
}
function encode(s,revision){
  const data=JSON.stringify(validate(s));
  return JSON.stringify({format:'foothold-company',revision,data,checksum:digest(data)});
}
function decode(raw){
  if(typeof raw!=='string'||raw.length>75000)fail();
  const e=JSON.parse(raw);
  if(e.format!=='foothold-company'||!integer(e.revision)||typeof e.data!=='string'||digest(e.data)!==e.checksum)fail();
  return {s:validate(JSON.parse(e.data)),revision:e.revision};
}
const key=(id,i)=>COMPANY_PREFIX+id+'.'+i;
export function readCompany(store,id){
  const entries=[];let damaged=0;
  for(const i of [0,1]){
    const raw=store.getItem(key(id,i));if(raw===null)continue;
    try{entries.push(decode(raw));}catch{damaged++;}
  }
  if(!entries.length&&damaged)fail();
  const current=entries.sort((a,b)=>b.revision-a.revision)[0];
  return current?{...current,damaged:!!damaged}:null;
}
export function companySlots(store){
  const ids=new Set();
  for(let i=0;i<store.length;i++){
    const k=store.key(i);if(!k?.startsWith(COMPANY_PREFIX))continue;
    const match=/^(\d+)\.[01]$/.exec(k.slice(COMPANY_PREFIX.length));
    if(match&&integer(+match[1],1))ids.add(+match[1]);
  }
  return [...ids].sort((a,b)=>b-a).map(id=>{try{return {id,...readCompany(store,id)};}catch{return {id,damaged:true};}});
}
export function writeCompany(store,id,s,oldRevision){
  if(!integer(id,1))fail();
  const current=readCompany(store,id);
  if((current?.revision||0)!==oldRevision)throw Error('This company changed in another tab. Reopen it from Saved companies.');
  const n=oldRevision+1,raw=encode(s,n);
  store.setItem(key(id,n%2),raw);return n;
}
export function addCompany(store,s){
  const id=(companySlots(store)[0]?.id||0)+1;
  const revision=writeCompany(store,id,s,0);
  return {id,revision,s};
}
export function companyBackup(s,careerBest=s.record||0){
  const portable={...s,record:Math.max(s.record||0,careerBest)};
  const bytes=new TextEncoder().encode(encode(portable,0));
  return 'FOOTHOLD COMPANY 1\n'+btoa(String.fromCharCode(...bytes)).match(/.{1,72}/g).join('\n')+'\nEND FOOTHOLD COMPANY';
}
export function companyImport(text){
  if(typeof text!=='string'||text.length>120000)fail();
  if(text.includes('FOOTHOLD SAVE 1'))throw Error('This is an Iron Vale campaign. Open Iron Vale campaigns, then Settings and Paste Save.');
  const match=/FOOTHOLD COMPANY 1\s+([\s\S]+?)\s+END FOOTHOLD COMPANY/.exec(text);
  if(!match)throw Error('Paste the entire block from Copy Save.');
  try{return decode(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(match[1].replace(/\s+/g,'')),c=>c.charCodeAt(0)))).s;}
  catch{throw Error('This company backup could not be verified. Copy the complete block again.');}
}
