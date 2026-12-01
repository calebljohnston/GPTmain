// Four sites per leg. Difficulty is based on territory reached, never time away.
export const ROUTE_RULES=Object.freeze({leg:4,trainingCap:3,capacity:24});
const legs=[
  ['Alder Bridge','Old Mill','West Orchard','Raven Ridge'],
  ['Low Ford','Signal Yard','Birch Cutting','Fort Ash'],
  ['East Locks','Foundry Lane','Slate Pass','Beacon Hill']
];
const contracts=[{goal:3,rounds:2,recruits:3},{goal:5,rounds:2,recruits:3},{goal:6,rounds:3,recruits:4},{goal:8,rounds:3,recruits:4}];
export const ROADS = {
  relay: {names: ['Old Mill Relay', 'Signal Yard Relay', 'Foundry Relay'], enemy: 3, icon: 'radio',
    benefit: 'Mark an enemy for a critical strike.'},
  hospital: {names: ['Field Hospital', 'Birch Aid Post', 'Canal Infirmary'], enemy: 2, icon: 'medical',
    benefit: 'Call in up to 4 replacement troops.'}
};
export function routeSite(sector,road){
  const chapter=Math.floor((sector-1)/ROUTE_RULES.leg);
  const names=legs[chapter%legs.length],index=(sector-1)%ROUTE_RULES.leg;
  const name=index===1&&road?ROADS[road].names[chapter%legs.length]:names[index];
  return {name,destination:names[3],chapter:chapter+1,index,checkpoint:index===3};
}
export function atRoadFork(s){
  return s.phase==='draft' && !!s.route?.result && routeSite(s.sector).index===0;
}
export function chooseRoad(s,road){
  if(!atRoadFork(s)||!Object.hasOwn(ROADS,road))throw Error('Choose a road at the first camp of the leg.');
  s.route.road=road;
  s.route.supportSpent=false;
}
export function roadSupport(s){
  const road=s.route?.road;
  if(!road||s.phase!=='fight'||s.orders!==2||routeSite(s.sector).index<2||s.route.supportSpent)return null;
  if(road==='relay')return {enabled:!s.mark,label:s.mark?'Already marked':'Call relay',effect:'Mark this enemy. Your next strike scores a critical, even if you wait a round.'};
  const gain=Math.min(4,ROUTE_RULES.capacity-s.troops);
  return {enabled:gain>0,label:gain?'Call +'+gain+' troops':'Company full',effect:'Bring '+gain+' troops back now ('+s.troops+' → '+(s.troops+gain)+').'};
}
export function useRoadSupport(s){
  const support=roadSupport(s);
  if(!support?.enabled)throw Error('This field support is unavailable.');
  if(s.route.road==='relay'){
    s.mark=true;
    s.last='Relay called. Your next strike scores a critical.';
  }else{
    const gain=Math.min(4,ROUTE_RULES.capacity-s.troops);
    s.troops+=gain;
    s.recruited+=gain;
    s.last='Hospital called. '+gain+' '+(gain===1?'troop joined':'troops joined')+' your company.';
  }
  s.route.supportSpent=true;
}
export function newRoute(){return {assault:0,escort:0,drill:0,screen:0,goal:0,progress:0,window:0,result:null,receipt:null,entry:null};}
export function openContract(s,maximum){
  const site=routeSite(s.sector),type=contracts[site.index],r=s.route;
  r.goal=Math.min(maximum,type.goal+2*(site.chapter-1));
  r.progress=0;r.window=type.rounds;
  r.result=null;r.receipt=null;
}
export function contractWindow(sector){return contracts[routeSite(sector).index].rounds;}
export function escortOpen(s){return !!s.route&&!s.route.result&&s.round<=s.route.window;}
export function forecastExit(s,f,incoming,casualties){
  if(f.damage>=s.enemy.hp)return 'assault';
  if(s.orders!==1||!escortOpen(s)||casualties.loss===s.troops)return null;
  return s.route.progress+Math.min(incoming,s.guard+f.guard)>=s.route.goal?'escort':null;
}
export function escortPay(s,loss=0){
  const seats=contracts[routeSite(s.sector).index].recruits;
  const troops=Math.min(seats,ROUTE_RULES.capacity-s.troops+loss);
  return {troops,credits:seats-troops};
}
export function awardSite(s,method,card,hit,warded,lost,first){
  const r=s.route,site=routeSite(s.sector),before=s.troops+lost;
  const {troops:enlisted,credits}=method==='escort'?escortPay(s):{troops:0,credits:0};
  s.scrip+=credits;
  if(enlisted){s.troops+=enlisted;s.recruited+=enlisted;}
  r[method]++;
  let training=null;
  if(site.checkpoint){
    const key=method==='assault'?'drill':'screen';
    if(r[key]<ROUTE_RULES.trainingCap){r[key]++;training=key;}
  }
  const kept=s.hand.length===1?s.hand[0]:null;
  r.result={method,card,first,hit,warded,lost,enlisted,credits,before,kept,training};
}
