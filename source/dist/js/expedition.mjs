import { RULES as R, ROLES, PLACES, KITS, KIT_CARDS, buyLegend, nextLegend, doctrineChoices, STARTERS, seeded, distance } from './content.mjs';
import { regroup, loadout, ready } from './engine.mjs';

const sites=['road','depot','ridge','battery'];
const companies=[
  {name:'Outriders',roles:['patrol','patrol','sentry']},
  {name:'Watch company',roles:['sentry','patrol','sentry']},
  {name:'Heavy section',roles:['gunner','sentry','patrol']}
];
export function commission(s) {
  if(!s.career)s.career={flags:sites.filter(id=>s.sites[id].held),best:0,bestWave:0,starts:0};
  if(!s.run)openRun(s);
}
function openRun(s) {
  const number=++s.career.starts;
  s.run={number,seed:(s.seed^Math.imul(number,2654435761))>>>0,stage:0,wave:0,ended:false,lastBuild:[],cardFinds:[]};
}
export function company(s,id) {
  const rank=(s.seed%3+s.run.number-1+Math.max(0,sites.indexOf(id)))%3;
  return companies[rank];
}
export function newOpposition(s) {
  // Only previously unvisited, enemy-held sites receive a new formation.
  for(const id of sites){
    const site=s.sites[id];
    if(site.held||site.visits||id==='road' && s.run.number===1)continue;
    const team=company(s,id);
    site.foes=site.foes.map((foe,i)=>{
      const role=team.roles[i%team.roles.length];
      return {...foe,role,hp:ROLES[role].hp};
    });
  }
}
export function nextRun(s,starter) {
  if(!s.run?.ended || s.battle || !STARTERS.includes(starter))throw Error('Finish this push before starting the next.');
  const heldValley=s.won;s.won=false;regroup(s);s.won=heldValley;
  openRun(s);loadout(s,starter);newOpposition(s);
  // A damaged garrison keeps its survivors. One visible relief unit can arrive from Greywatch.
  if(!s.sites.battery.held){
    const id=sites.find(k=>!s.sites[k].held && s.sites[k].visits>0);
    if(id){
      const site=s.sites[id],live=site.foes.filter(f=>f.hp>0);
      const role=company(s,id).roles[0];
      const spots=site.terrain.map((t,p)=>p).filter(p=>p<24 && p!==site.goal && !['T','~'].includes(site.terrain[p]) && !live.some(f=>f.home===p));
      if(live.length<3 && spots.length){
        const home=spots[Math.floor(seeded(s.run.seed)()*spots.length)];
        site.foes=live.concat({id:'relief'+s.run.number,role,hp:ROLES[role].hp,home});
        s.log.unshift({day:s.day,text:PLACES[id].name+' received one '+ROLES[role].label.toLowerCase()+' from Greywatch.'});
      }
    }
  }
  s.report=null;
}
export function depthInfo(s) {
  const n=s.career?.flags.length||0;
  return n>=3?'Redraw · drilled reserves · reserve dressing':n>=2?'Redraw · drilled reserves':n===1?'Redraw once per battle':'First capture unlocks Redraw';
}
export function nextWave(s) {
  const number=(s.run?.wave||0)+1;
  const targets=['road','ridge','depot','battery'].filter(id=>s.sites[id].held);
  const seed=(s.run.seed ^ Math.imul(number,31337))>>>0, rng=seeded(seed);
  const id=targets[(number-1)%targets.length],team=companies[(s.run.seed%3+number-1)%3];
  const site=s.sites[id],count=Math.min(7,3+Math.floor(number/2)),bonus=Math.min(4,Math.floor(number/3));
  const home=site.terrain.map((t,p)=>({t,p,k:rng()})).filter(o=>o.p<24 && o.p!==site.goal && !['T','~'].includes(o.t)).sort((a,b)=>a.k-b.k);
  const foes=home.slice(0,count).map((a,i)=>{const role=team.roles[i%team.roles.length];return {id:'wave'+number+'x'+i,home:a.p,role,hp:ROLES[role].hp};});
  return {id,number,name:team.name,bonus,foes};
}
export function closeEncounter(s,b) {
  const r=s.report;if(!r||!s.run)return;
  if(r.result==='win'){
    s.run.stage++;s.career.best=Math.max(s.career.best,s.run.stage);
    if(!s.career.flags.includes(b.id)){
      s.career.flags.push(b.id);
      const reward=['','Signals desk · redraw once per battle.','Training yard · personnel bring +1 Guard in card combat and 2 AP in grid battles.','Aid station · add a Dressing to each operation deck.','Greywatch · escalating reserve columns unlocked.'][s.career.flags.length];
      r.lines.push('Permanent HQ unlock · '+reward);
    }
    if(b.raid){
      s.run.wave=b.raid.number;s.career.bestWave=Math.max(s.career.bestWave,s.run.wave);
      if(b.front && !s.gear.some(k=>KITS[k].doctrine) && !Object.values(s.sites).some(t=>t.award&&!t.award.chosen&&t.award.choices.some(k=>KITS[k].doctrine))){
        s.run.offer=doctrineChoices(s);r.lines.push('Choose a doctrine for the rest of this run.');return;
      }
      const rng=seeded(s.run.seed^Math.imul(s.run.wave,8933));
      const pool=['rally','snapfire','volley','spot','rush','dressing','pin','smoke','brace'];
      const first=pool.splice(Math.floor(rng()*pool.length),1)[0],second=pool[Math.floor(rng()*pool.length)];
      s.run.offer=[first,(b.front&&nextLegend(s))||second];r.lines.push('Draft another card for this run.');
    }
    return;
  }
  s.run.ended=true;delete s.run.nextCard;s.run.lastBuild=[...(s.gear||[])];
  const lost=s.run.lastBuild.map(k=>KITS[k].name).join(', ')||'service issue';
  s.gear=[];s.run.cardFinds=[];delete s.run.offer;
  for(const site of Object.values(s.sites))if(site.award){site.looted=true;delete site.award;}
  r.lines.push('Run '+s.run.number+' ended after '+s.run.stage+' victories. Field kit lost · '+lost+'.',
    'Your HQ training, roster, surviving garrisons and held ground carry forward.');
}
export function draftWave(s,key) {
  if(s.battle||!s.run.offer?.includes(key))throw Error('This draft is unavailable.');
  buyLegend(s,key);
  if(KITS[key]?.doctrine||KITS[key]?.evolves){s.gear.push(key);s.run.nextCard=KIT_CARDS[key];}
  else{s.run.cardFinds.push(key);s.run.nextCard=key;}
  delete s.run.offer;
}
