import { ROADS, routeSite, ROUTE_RULES, newRoute, openContract, contractWindow, escortOpen, forecastExit, awardSite, escortPay } from './companyroute.mjs';
import { LEADERS, PERSONAL_GEAR, STAFF_RULES, MOTOR_POOL, newStaff, leaderFor, hasLeader, enterStaffSector, casualtyForecast, staffOffers, staffReward } from './companycrew.mjs';
// Company Run. All randomness lives in the saved state. Previews never advance the deck.
export const COMPANY_RULES = Object.freeze({start:16,capacity:ROUTE_RULES.capacity,plays:2,hand:3,gritCap:8,recruits:4,contract:4});
const card = (name, family, symbol, rarity, rules) => ({name,family,symbol,rarity,rules});
export const COMPANY_CARDS = {
  ghost:card('Ghost Signal','Recon','◎','Signature','Deal 2, mark and bank 1 cover.'),
  stretchers:card('Litter Team','Strike','✚','Signature','Deal 2 and protect 3. Can critically hit.'),
  carrier:card('Scout Carrier','Strike','⬡','Signature','Vehicle. Deal 3 and protect 1. Spend 1 ammo for +2 damage.'),
  runner:card('Munitions Runner','Support','▤','Rare','Deal 1, protect 2 and deliver 2 ammo.'),
  halftrack:card('Half-track','Strike','⬡','Rare','Vehicle. Deal 3, protect 1. With 1 ammo add 2 damage and 2 cover.'),
  carbine:card('Lantern Carbine','Strike','✦','Unique','Deal 3. With 1 ammo add 3 damage and ignore armor.'),
  scout:card('Forward Observer','Recon','◎','Issue','Deal 2. Mark the enemy for a critical.'),
  rifles:card('Rifle Section','Strike','↗','Issue','Deal 2, plus 1 per 6 troops. A mark doubles the hit.'),
  guard:card('Shield Detail','Cover','▣','Issue','Protect 4 troops. Prevented losses become Grit.'),
  counter:card('Counterstroke','Strike','↶','Issue','Deal 3 plus all stored Grit. A mark doubles the total.'),
  feint:card('Fighting Retreat','Recon','◇','Issue','Deal 1, protect 2 and mark the enemy.'),
  rush:card('Last Stand','Strike','✦','Issue','Deal 3. At 8 troops or fewer, deal 7. Can critically hit.'),
  corps:card('Aid Station','Cover','✚','Rare','Protect 4. Carry 2 extra cover into the next hand here.'),
  ambush:card('Night Raiders','Strike','☾','Rare','Deal 4. A marked enemy takes triple damage.'),
  corporal:card('Corporal','Support','⌃','Rare','Protect 2. Add 3 Grit for Counterstroke or Reprisal.'),
  repeat:card('Signal Relay','Support','▤','Unique','Deal 1. Repeat your next non-relay card this sector.'),
  repris:card('Reprisal','Strike','✷','Rare','Deal 2 plus this hand’s cover and all Grit. Can critically hit.'),
  vanguard:card('Armored Column','Strike','⬡','Legendary','Protect 4 and strike for 5. A mark doubles the hit.'),
  wire:card('Signal Intercept','Recon','⌁','Unique','Deal 2, mark the enemy and carry 3 cover into the next hand here.'),
  ace:card('The Pathfinder','Recon','★','Legendary','Deal 3, mark the enemy and repeat your next non-relay card this sector.')
};
const baseDeck=['scout','rifles','guard','counter','feint','rush'];
export const COMPANY_STARTS=[
  {id:'line',name:'Line Company',at:0,card:null},
  {id:'signals',name:'Signal Company',at:3,card:'repeat'},
  {id:'medical',name:'Medical Company',at:6,card:'corps'}
];
const opposition = [
  {name:'Picket Line',type:'Pickets',hp:0,armor:0,pattern:[3,4]},
  {name:'Night Patrol',type:'Patrol',hp:1,armor:0,pattern:[2,5]},
  {name:'Reserve Company',type:'Reserves',hp:3,armor:0,pattern:[2,3,5]},
  {name:'Steel Convoy',type:'Armored',hp:-2,armor:1,pattern:[3,4]},
  {name:'Signal Post',type:'Signals',hp:0,armor:0,pattern:[1,6,3]},
  {name:'Iron Battalion',type:'Elite',hp:3,armor:1,pattern:[4,6,3]},
  {name:'Black Pennant',type:'Elite',hp:5,armor:0,pattern:[5,3,6]}
];
const copy=s=>JSON.parse(JSON.stringify(s));
function random(s){s.rng=(Math.imul(1664525,s.rng)+1013904223)>>>0;return s.rng/4294967296;}
function shuffle(s,x){for(let i=x.length-1;i>0;i--){const j=Math.floor(random(s)*(i+1));[x[i],x[j]]=[x[j],x[i]];}return x;}
function fillHand(s){
  while(s.hand.length<COMPANY_RULES.hand){
    if(!s.draw.length){if(!s.discard.length)break;s.draw=shuffle(s,s.discard);s.discard=[];}
    s.hand.push(s.draw.pop());
  }
}
function selectEnemy(s,sector){
  let pool=sector%4===0?[5,6]:sector===1?[0,1]:[0,1,2,3,4];
  if(pool.length>1)pool=pool.filter(i=>i!==s.enemy?.id);
  return pool[Math.floor(random(s)*pool.length)];
}
function sectorContact(s,sector,drawn,road){
  const forkEnemy=road&&routeSite(sector).index===1;
  const id=forkEnemy?ROADS[road].enemy:drawn;
  const e=opposition[id];
  return {id,name:e.name,armor:e.armor,attack:e.pattern[0]+Math.floor((sector-1)/3),
    hp:8+2*sector+e.hp+(sector%4===0?2:0)};
}
export function companyUpcoming(s,road=s.route?.road){
  const sector=s.cleared+1,forecast={rng:s.rng,enemy:s.enemy};
  return sectorContact(s,sector,selectEnemy(forecast,sector),road);
}
// The training encounter is repeatable in Practice. Returning companies draw an authored opening.
const openingContacts=[
  {id:0,hp:9,line:['scout','rifles','guard']},
  {id:1,hp:7,line:['feint','counter','guard']},
  {id:2,hp:8,line:['scout','rush','guard']},
  {id:3,hp:6,line:['scout','rifles','guard']}
];
function openingContact(s,tutorial){
  if(tutorial&&s.kit==='line')return {...openingContacts[0],hp:10};
  return openingContacts[s.seed%openingContacts.length];
}
function enter(s,priority=[],tutorial=false){
  s.sector=s.cleared+1;
  s.staff??=newStaff();enterStaffSector(s);
  const drawn=selectEnemy(s,s.sector),opening=s.route&&s.sector===1?openingContact(s,tutorial):null;
  if(s.route && routeSite(s.sector).index===0){
    delete s.route.road;
    delete s.route.supportSpent;
  }
  const contact=sectorContact(s,s.sector,drawn,s.route?.road);
  const id=opening?.id??contact.id,hp=opening?.hp??contact.hp;
  s.enemy={id,hp,max:hp};s.phase='fight';s.orders=2;s.round=1;s.guard=0;s.carry=0;s.mark=false;s.echo=false;s.lossHere=0;s.offers=[];
  s.used=null;s.held=null;
  const previous=s.route?.result;
  const kept=previous?.kept;
  if(s.route){
    s.mark=previous?.method==='assault';
    s.route.entry=previous?previous.method:null;
    let maximum=0;
    for(let round=1;round<=contractWindow(s.sector);round++)maximum+=attackIntent(s,round);
    openContract(s,opening?attackIntent(s,1):maximum);
  }
  if(opening){
    s.hand=s.kit==='medical'?['corps','scout','rifles']:s.kit==='signals'?['repeat','rifles','guard']:[...opening.line];
  }else{
    s.hand=tutorial?['scout','rifles','guard']:[...new Set([...priority,...(kept?[kept]:[])])].slice(0,3);
  }
  s.draw=shuffle(s,s.deck.filter(k=>!s.hand.includes(k)));s.discard=[];fillHand(s);
}
export function newCompany(seed=1,kit='line',tutorial=false){
  const start=COMPANY_STARTS.find(x=>x.id===kit);if(!start)throw Error('Unknown company type.');
  const deck=[...baseDeck,...(start.card?[start.card]:[])];
  const s={version:1,seed:seed>>>0,rng:seed>>>0,kit,route:newRoute(),staff:newStaff(),deck,record:0,levels:Object.fromEntries(deck.map(k=>[k,1])),troops:COMPANY_RULES.start,
    cleared:0,scrip:0,grit:0,fallen:0,recruited:0,cardsPlayed:0,criticalHits:0,blocked:0,last:'',lastHand:'',tutorial};
  enter(s,start.card?[start.card]:[],tutorial);return s;
}
export function companyEnemy(s){return opposition[s.enemy.id];}
export function attackIntent(s,round=s.round){
  const p=companyEnemy(s).pattern;
  return p[(round-1)%p.length]+Math.floor((s.sector-1)/3)+Math.floor((round-1)/2);
}
export function resolveCard(s,id){
  const rank=s.levels[id]-1;
  const fx={damage:0,guard:0,carry:0,grit:0,spent:0,mark:false,echo:false,critical:false,repeat:s.echo&&id!=='repeat'&&id!=='ace',raw:0};
  const staff=s.staff,officer=leaderFor(s,id),ammo=staff?.ammo||0;
  const vehicle=['carrier','vanguard','halftrack'].includes(id);
  let strike=false,base=0;
  fx.ammoSpent=0;fx.ammoGain=0;fx.ignoreArmor=false;fx.radio=false;
  fx.bonuses=[];

  switch(id){
    case 'ghost':base=2+rank;fx.mark=true;fx.carry=1;break;
    case 'stretchers':base=2+rank;fx.guard=3;strike=true;break;
    case 'carrier':case 'halftrack':
      base=3+rank;fx.guard=1;strike=true;
      if(ammo){fx.ammoSpent=1;base+=2;if(id==='halftrack')fx.guard+=2;}
      break;
    case 'carbine':
      base=3+rank;strike=true;
      if(ammo){fx.ammoSpent=1;base+=3;fx.ignoreArmor=true;}
      break;
    case 'runner':base=1+rank;fx.guard=2;fx.ammoGain=2;break;
    case 'scout':base=2+rank;fx.mark=true;break;
    case 'rifles':base=2+Math.floor(s.troops/6)+rank;strike=true;break;
    case 'guard':fx.guard=4+rank;break;
    case 'counter':base=3+s.grit+rank;fx.spent=s.grit;strike=true;break;
    case 'feint':base=1+rank;fx.guard=2;fx.mark=true;break;
    case 'rush':base=(s.troops<=8?7:3)+rank;strike=true;break;
    case 'corps':fx.guard=4+rank;fx.carry=2;break;
    case 'ambush':base=4+rank;strike=true;break;
    case 'corporal':fx.guard=2+rank;fx.grit=3;break;
    case 'repeat':base=1+rank;fx.echo=true;break;
    case 'repris':base=2+s.guard+s.grit+rank;fx.spent=s.grit;strike=true;break;
    case 'vanguard':fx.guard=4;base=5+rank;strike=true;break;
    case 'wire':base=2+rank;fx.mark=true;fx.carry=3;break;
    case 'ace':base=3+rank;fx.mark=true;fx.echo=true;break;
    default:throw Error('Unknown card.');
  }
  if(vehicle&&hasLeader(s,'pike')){fx.guard++;fx.bonuses.push('Pike +1 cover');}
  if(officer?.gear==='satchel'){fx.guard+=2;fx.carry++;fx.bonuses.push('Satchel cover');}
  if(officer?.gear==='lucky'&&ammo>fx.ammoSpent){fx.ammoSpent++;base+=3;fx.bonuses.push('Lucky Six +3');}
  if(officer?.gear==='lens'){
    if(id==='ghost'&&s.mark){base+=2;fx.bonuses.push('Glass +2 before crit');}
    strike=true;fx.mark=true;fx.bonuses.push('Glass marks');
  }
  if(officer?.gear==='dial'&&!staff.radioUsed){fx.echo=true;fx.radio=true;fx.bonuses.push('Echo Set');}
  fx.critical=strike&&s.mark;
  if(fx.critical&&hasLeader(s,'vale')){base++;fx.bonuses.push('Vale +1 before crit');}
  if(s.route?.drill&&strike){base+=s.route.drill;fx.bonuses.push('Assault training +'+s.route.drill);}
  if(s.route?.screen&&fx.guard){fx.guard+=s.route.screen;fx.bonuses.push('Escort training +'+s.route.screen+' block');}
  const mult=fx.critical?(id==='ambush'?3:2):1;
  const times=fx.repeat?2:1;
  fx.raw=base*mult*times;fx.base=base;fx.mult=mult;fx.times=times;fx.armor=fx.ignoreArmor?0:companyEnemy(s).armor;
  fx.damage=Math.max(0,base*mult-fx.armor)*times;
  for(const key of ['guard','carry','grit'])fx[key]*=times;
  fx.ammoGain=Math.min(STAFF_RULES.ammoCap-ammo+fx.ammoSpent,fx.ammoGain*times);
  return fx;
}
// A camp comparison uses next sector's enemy and ammo issue without drawing a hand.
export function previewEquipment(s,gear,recipient){
  if(s.phase!=='draft'||!Object.hasOwn(PERSONAL_GEAR,gear))throw Error('Compare equipment at a requisition.');
  const forecast=companyUpcoming(s),next=copy(s),owner=next.staff?.roster.find(p=>p.id===recipient);
  if(!owner)throw Error('Choose an enlisted leader.');
  next.enemy.id=forecast.id;next.guard=0;next.echo=false;
  next.mark=s.route?.result?.method==='assault'||gear==='lens';enterStaffSector(next);
  owner.gear=gear;
  return {fx:resolveCard(next,LEADERS[recipient].signature),marked:next.mark};
}
export function companyPreview(s,id){
  if(s.phase!=='fight'||!s.hand.includes(id))throw Error('That card is outside the current hand.');
  const fx=resolveCard(s,id);
  const incoming=attackIntent(s),casualties=casualtyForecast(s,incoming,s.guard+fx.guard);
  const exit=forecastExit(s,fx,incoming,casualties),victory=!!exit;
  const loss=exit==='assault'?0:casualties.loss;
  const {troops:enlisted,credits}=exit==='escort'?escortPay(s,loss):{troops:0,credits:0};
  return {...fx,victory,exit,loss,enlisted,credits,blocked:casualties.blocked};

}
function reward(s){
  s.phase='draft';s.cleared++;s.scrip+=s.lossHere===0?2:1;
  s.staff??=newStaff();
  const posting=staffOffers(s,shuffle);
  if(posting){s.offers=[...posting,'recruits'].map(id=>({id,cost:0}));return;}
  const rare=['corps','ambush','corporal','repris','wire','repeat',...MOTOR_POOL];
  const motor=n=>MOTOR_POOL.filter(k=>(s.levels[k]||0)<3&&k!==n);

  const options=shuffle(s,rare.filter(k=>(s.levels[k]||0)<3));
  const standard=(s.cleared%4===3?shuffle(s,motor())[0]:null)||options[0]||shuffle(s,s.deck.filter(k=>!leaderFor(s,k)&&s.levels[k]<3))[0];
  const price=s.cleared%3===0?COMPANY_RULES.contract:2;
  const cost=s.scrip>=price?price:0;
  const candidate=s.cleared%3===0&&cost?['vanguard','ace']:[...rare,...s.deck];
  const second=shuffle(s,[...new Set(candidate)].filter(k=>k!==standard&&!leaderFor(s,k)&&(s.levels[k]||0)<3))[0];
  s.offers=[];
  if(standard)s.offers.push({id:standard,cost:0});
  if(second)s.offers.push({id:second,cost});
  s.offers.push({id:'recruits',cost:0});
}
export function playCompanyCard(s,id){
  const f=companyPreview(s,id),name=COMPANY_CARDS[id].name;
  // No draw, enemy reaction or other hidden information occurs on this reversible play.
  const before=s.route&&s.orders===2&&!f.victory?copy(s):null;
  delete s.beforeLead;
  const first=s.orders===1?s.used?.id||null:null;
  s.used={id,index:s.hand.indexOf(id),damage:f.damage,block:f.guard};s.hand.splice(s.used.index,1);s.discard.push(id);s.orders--;s.cardsPlayed++;
  const officer=leaderFor(s,id);
  let promotion='';
  if(s.staff){
    s.staff.ammo+=f.ammoGain-f.ammoSpent;
    if(f.radio)s.staff.radioUsed=true;
    if(officer){
      officer.uses++;
      const level=Math.min(3,1+Math.floor(officer.uses/STAFF_RULES.promotion));
      if(level>s.levels[id]){s.levels[id]=level;promotion=LEADERS[officer.id].short+' promoted · signature '+['','I','II','III'][level];}
    }
  }
  s.enemy.hp=Math.max(0,s.enemy.hp-f.damage);s.guard+=f.guard;s.carry+=f.carry;
  s.grit=Math.min(COMPANY_RULES.gritCap,s.grit-f.spent+f.grit);
  if(f.critical){s.mark=false;s.criticalHits++;}
  if(f.mark)s.mark=true;
  if(f.repeat)s.echo=false;
  if(f.echo)s.echo=true;
  const text=[f.critical?'critical '+f.damage:f.damage?f.damage+' damage':'',f.guard?f.guard+' cover':'',f.mark?'marked':'',f.carry?'banked '+f.carry+' cover':'',f.grit?'+'+f.grit+' Grit':'',f.echo?'repeat ready':''].filter(Boolean).join(' · ');
  s.last=[name+(f.repeat?' ×2':''),text,...f.bonuses,promotion].filter(Boolean).join(' · ');
  if(f.exit==='assault'){
    if(s.route)awardSite(s,'assault',id,f.damage,0,0,first);
    reward(s);s.lastHand='Sector cleared before return fire.';return;}
  if(s.orders>0){if(before)s.beforeLead=before;return;}
  const {blocked,saved,loss}=casualtyForecast(s,attackIntent(s),s.guard);
  if(saved)s.staff.triage=false;
  s.grit=Math.min(COMPANY_RULES.gritCap,s.grit+blocked);s.blocked+=blocked;
  s.troops-=loss;s.fallen+=loss;s.lossHere+=loss;
  s.lastHand='Hand '+s.round+' · '+(loss?loss+' lost':'All troops safe')+(blocked?' · '+blocked+' blocked':'')+(saved?' · Ward saved '+saved:'')+'.';
  if(s.route){
    const r=s.route,oldProgress=r.progress;
    if(escortOpen(s))r.progress=Math.min(r.goal,r.progress+blocked);
    r.receipt={round:s.round,card:id,first,hit:f.damage,blocked,gained:r.progress-oldProgress,loss,saved};
  }
  if(!s.troops){s.phase='lost';return;}
  if(f.exit==='escort'){
    awardSite(s,'escort',id,f.damage,blocked,loss,first);
    reward(s);s.lastHand='Convoy escorted.';return;
  }
  s.round++;s.orders=2;s.used=null;s.held=s.hand[0];s.guard=s.carry;s.carry=0;fillHand(s);
}
export function companyReward(s,id,recipient){
  if(s.phase!=='draft')throw Error('No field requisition is open.');
  const offer=s.offers.find(o=>o.id===id);
  if(!offer||s.scrip<offer.cost)throw Error('That requisition is unavailable.');
  let opening=id==='recruits'?[]:[id];
  if(Object.hasOwn(LEADERS,id)||Object.hasOwn(PERSONAL_GEAR,id)){
    opening=[staffReward(s,id,recipient)];
  }else if(id==='recruits'){
    const n=Math.min(COMPANY_RULES.recruits,COMPANY_RULES.capacity-s.troops);
    s.troops+=n;s.recruited+=n;s.scrip++;s.last='Replacements · +'+n+' troops and +1 scrip.';
  }else{
    if(!s.levels[id])s.deck.push(id);
    s.levels[id]=(s.levels[id]||0)+1;
    const escort=offer.cost?Math.min(2,COMPANY_RULES.capacity-s.troops):0;
    s.troops+=escort;s.recruited+=escort;
    s.last=COMPANY_CARDS[id].name+' joined your opening hand.'+(escort?' +'+escort+' troops.':'');
  }
  s.scrip-=offer.cost;
  s.route??=newRoute();s.lastHand='';enter(s,opening);return s;
}
export function rethinkLead(s){
  if(s.phase!=='fight'||s.orders!==1||!s.beforeLead)throw Error('Only an unresolved first card can be taken back.');
  const prior=s.beforeLead,record=s.record;
  delete s.beforeLead;Object.assign(s,prior);s.record=record;
}
export function companyCopy(s){return copy(s);}
export function companyCardText(id,level=1){
  const r=level-1;
  if(!r)return COMPANY_CARDS[id].rules;
  const changed={
    ghost:'Deal '+(2+r)+', mark and bank 1 cover.',
    stretchers:'Deal '+(2+r)+' and protect 3. Can critically hit.',
    carrier:'Vehicle. Deal '+(3+r)+' and protect 1. Spend 1 ammo for +2 damage.',
    runner:'Deal '+(1+r)+', protect 2 and deliver 2 ammo.',
    halftrack:'Vehicle. Deal '+(3+r)+', protect 1. With 1 ammo add 2 damage and 2 cover.',
    carbine:'Deal '+(3+r)+'. With 1 ammo add 3 damage and ignore armor.',
    scout:'Deal '+(2+r)+'. Mark the enemy for a critical.',
    rifles:'Deal '+(2+r)+', plus 1 per 6 troops. A mark doubles the hit.',
    guard:'Protect '+(4+r)+' troops. Prevented losses become Grit.',
    counter:'Deal '+(3+r)+' plus all stored Grit. A mark doubles the total.',
    feint:'Deal '+(1+r)+', protect 2 and mark the enemy.',
    rush:'Deal '+(3+r)+'. At 8 troops or fewer, deal '+(7+r)+'. Can critically hit.',
    corps:'Protect '+(4+r)+'. Carry 2 extra cover into the next hand here.',
    ambush:'Deal '+(4+r)+'. A marked enemy takes triple damage.',
    corporal:'Protect '+(2+r)+'. Add 3 Grit for Counterstroke or Reprisal.',
    repeat:'Deal '+(1+r)+'. Repeat your next non-relay card this sector.',
    repris:'Deal '+(2+r)+' plus this hand’s cover and all Grit. Can critically hit.',
    vanguard:'Protect 4 and strike for '+(5+r)+'. A mark doubles the hit.',
    wire:'Deal '+(2+r)+', mark the enemy and carry 3 cover into the next hand here.',
    ace:'Deal '+(3+r)+', mark the enemy and repeat your next non-relay card this sector.'
  };return changed[id];
}
