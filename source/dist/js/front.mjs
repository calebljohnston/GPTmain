// Command-hand encounters use the same soldiers, deck, rewards and campaign journal.
// Spatial movement illustrates an earned advance. The decision is the card sequence.
import { RULES as R, KITS, distance, coords } from './content.mjs';
import { friends, enemies, finish, enlist, unitAt } from './engine.mjs';
import { cardInfo, refill, exchangeHand } from './cards.mjs';
import { closeEncounter } from './expedition.mjs';

export const FRONT_RULES={counterCap:3,salvoDamage:4,orders:3,road:9,ridge:11,depot:11,battery:18,defense:11};
export const PLAY_TEXT={
  volley:'3 damage. A Mark and a Pin add 2 each. Smoke can double a marked shot.',
  snapfire:'2 damage. A Mark adds 2 and a smoke critical doubles the total.',
  rush:'Gain Ground and mark a target, or spend a Mark or Screen for 2 extra Ground.',
  smoke:'Gain Guard and a smoke screen. Spend the screen on an advance or a marked shot.',
  pin:'Deal 1 and stop an enemy order. Aimed shot gains 2 against the pinned target.',
  brace:'Gain 3 protection. Once per hand, 1 of it becomes lasting Armor if there is room.',
  spot:'Mark and draw a card. A second signal spends an existing Mark for 2 damage.',
  rally:'Gain an order and draw a card. Free once per hand.',
  dressing:'Heal a wounded ally and gain Guard. At full health, gain 2 Guard and draw.'
};
export const FRONT_KITS={
  boots:'Quick march earns +1 Ground.',shove:'Pin also earns 1 Ground.',snap:'First Snap shot each battle is free.',
  relay:'First Spot each hand is free.',cover:'The first advance each hand is free.',tag:'Pin also marks the target.',
  guard:'Start each encounter with 2 Guard.',rally:'First knockout each hand restores 1 order.',veil:'First Smoke pot each hand is free.'
};
const trained=(s,id)=>s.gear?.includes(id)===true;
export function startFront(s,converting=false){
  const b=s.battle;if(!b||b.front)return;
  const remaining=converting?Math.min(3,friends(b).reduce((n,u)=>n+u.ap,0)):FRONT_RULES.orders;
  b.front={ground:b.armed||b.carrier?3:b.forward||b.weather==='headstart'?1:0,
    goal:b.raid?11+b.raid.number:b.defend?FRONT_RULES.defense:FRONT_RULES[b.id],orders:remaining,
    guard:(trained(s,'guard')?2:0)+(b.smoke.length?1:0),screen:!!b.smoke.length,pressed:false};
  if(trained(s,'ironclad'))b.front.plates=2;
  if(!converting && !b.defend && b.id==='battery'){
    const site=s.sites[b.id],foes=enemies(b);
    const caller=site.radioCrew?foes.find(e=>e.source===site.radioCrew):[...foes].sort((a,c)=>c.hp-a.hp||a.p-c.p)[0];
    if(caller){
      b.front.caller=caller.id;
      if(site.visits===1 && site.radioArmor===undefined){site.radioArmor=9;site.radioCrew=caller.source;}
    }
  }
  if(b.opening&&!converting&&b.cards.hand.includes('person-bell')){
    const index=b.cards.draw.indexOf('volley');
    if(index>=0)b.cards.draw.unshift(...b.cards.draw.splice(index,1));
  }
  b.armed=null;b.carrier=null;
  b.last='Play a card. The printed effect happens immediately.';
}
export function frontIntent(s,e) {
  const b=s.battle, phase=b.turn+(Number(e.source.match(/\d+$/)?.[0])||0);
  if(e.pinned)return {type:'wait',value:0,label:'Pinned'};
  if(e.role==='gunner' && phase%2===1)return {type:'aim',value:0,label:'Charging'};
  const value=(e.role==='gunner'?4:e.role==='sentry' && phase%2?1:2)+(b.raid?.bonus||Number(b.id==='battery'||s.difficulty==='veteran'));
  return {type:'shoot',value,label:(e.role==='patrol'?'Raid ':'Hit ')+value};
}
export function gunSignal(s){
  const b=s.battle,f=b.front;
  if(!f.caller)return null;
  const caller=b.units.find(u=>u.id===f.caller);
  if(!caller?.hp)return {caller,status:'silenced'};
  const status=f.encore?'delayed':b.turn%2===0?'reloading':f.jammed||caller.pinned?'disrupted':'armed';
  return {caller,status};
}
export function frontActors(s,actorId,targetId){
  const b=s.battle,team=friends(b),foes=enemies(b);
  const actor=team.find(u=>u.id===actorId)||team[0];
  const target=foes.find(u=>u.id===targetId)||[...foes].sort((a,c)=>Number(!!c.markedBy)-Number(!!a.markedBy)||frontIntent(s,c).value-frontIntent(s,a).value||a.hp-c.hp)[0];
  return {actor,target};
}
export function frontCard(s,key,actorId,targetId){
  const b=s.battle,f=b.front,{actor,target}=frontActors(s,actorId,targetId);
  if(!actor||!target || (key!=='field' && !b.cards.hand.includes(key)))return null;
  const info=cardInfo(s,key);if(!info)return null;
  const p={key,name:key==='field'?'Press on':info.name,kind:info.kind,actor:actor.id,target:target.id,cost:1,ground:0,damage:0,guard:0,draw:0,tags:[],role:info.role};
  const marked=!!target.markedBy;
  if(info.role){
    p.cost=s.career.flags.length>=2?0:1;p.draw=1;p.ground=1;
    if(s.career.flags.length>=2)p.guard=1;
    if(info.role==='scout')p.tags.push('Mark');else if(info.role==='medic')p.heal=2;else p.guard+=2;
  }else if(key==='field'||key==='rush'){
    p.ground=(key==='rush'?2+Number(trained(s,'boots')):1)+Number(key==='rush'&&actor.role==='scout')+(f.screen?2:0);
    if(f.screen)p.tags.push('Use screen');
    if(key==='rush' && !f.screen){
      if(marked){p.ground+=2;p.tags.push('Use mark');}
      else p.tags.push('Mark');
    }
    if(trained(s,'cover')&&!b.coverUsed)p.cost=0;
    if(key==='field'&&f.pressed)p.blocked='Used this hand';
  }else if(key==='smoke'||key==='stores'){
    p.guard=2+Number(actor.role==='sapper');p.tags.push('Screen');
    if(trained(s,'veil')&&!b.veilUsed)p.cost=0;
  }else if(key==='pin'){
    p.damage=1;p.tags.push('Pin');
    if(trained(s,'shove'))p.ground=1;
    if(trained(s,'tag'))p.tags.push('Mark');
  }else if(key==='spot'){
    p.tags.push('Mark');p.draw=1;
    if(b.id==='ridge')p.ground=1;
    if(trained(s,'relay')&&!b.relayUsed)p.cost=0;
    if(marked){p.damage=2;p.tags=p.tags.filter(t=>t!=='Mark');p.tags.push('Use mark');}
  }else if(key==='volley'||key==='snapfire'){
    p.damage=(key==='volley'?3:2)+(marked?2:0)+(key==='volley'&&target.pinned?2:0);
    if(marked)p.tags.push('Use mark');
    if(key==='snapfire'&&trained(s,'snap')&&!b.snapUsed)p.cost=0;
  }else if(key==='brace'){
    p.plate=Number(!f.plated&&(f.plates||0)<2);p.guard=3-p.plate;p.ground=Number(b.defend);
  }
  else if(key==='rally'){p.cost=0;p.orders=1;p.draw=1;if(f.rallied)p.blocked='Used this hand';}
  else if(key==='dressing'){
    p.patient=[...friends(b)].sort((a,c)=>a.hp-c.hp)[0].id;
    p.heal=Math.min(R.soldierHealth-b.units.find(u=>u.id===p.patient).hp,actor.role==='medic'?3:2);
    p.guard=1;
    if(!p.heal){p.guard=2;p.draw=1;}
  }
  const medic=p.role==='medic'||key==='dressing'&&actor.role==='medic';
  if(medic){
    const patient=[...friends(b)].sort((a,c)=>a.hp-c.hp)[0];p.patient=patient.id;
    p.heal=Math.min(p.heal||0,R.soldierHealth-patient.hp);
    if(p.heal>0&&!f.triaged)p.triage=1;
  }
  if(p.ground && !p.role && !f.screen && !f.checked && enemies(b).some(u=>u.role==='sentry'&&!u.pinned)){
    p.ground=Math.max(0,p.ground-1);
    p.checked=true;
    if(!p.ground){p.guard++;p.tags.push('Draw sentry');}
  }
  const shot=key==='volley'||key==='snapfire';
  if(shot && trained(s,'counterpunch') && f.counter){
    p.damage+=f.counter;p.counter=f.counter;
  }
  if(shot){
    const base=key==='volley'?3:2,bonuses=[];
    if(marked)bonuses.push(2);
    if(key==='volley'&&target.pinned)bonuses.push(2);
    if(p.counter)bonuses.push(p.counter);
    if(trained(s,'redline')){p.damage++;bonuses.push(1);}
    const crits=[];
    if(f.screen&&marked){crits.push('Sneak');p.tags.push('Use screen');}
    if(trained(s,'redline')&&actor.hp<=2)crits.push('Redline');
    if(trained(s,'ironclad')&&p.counter===FRONT_RULES.counterCap)crits.push('Ironclad');
    p.multiplier=2**crits.length;p.damage*=p.multiplier;
    if(crits.length||bonuses.length)p.math=[base,...bonuses].join('+');
    if(crits.length){p.math='('+p.math+') ×'+p.multiplier;p.critical=crits.join(' + ');}
  }
  const finiteArmor=s.sites[b.id].radioArmor;
  if(target.id===f.caller && finiteArmor!==undefined && p.damage>0 && finiteArmor>0){
    p.abrade=Math.min(finiteArmor,p.damage);p.damage-=p.abrade;
    p.tags.push('Strip '+p.abrade+' Armor');
    if(shot&&!p.damage&&!marked)p.tags.push('Mark');
  }else if(shot && target.id===f.caller && finiteArmor===undefined && !target.pinned && !marked){
    p.armor=Math.min(2,p.damage);p.damage-=p.armor;
    if(p.math)p.math+=' −'+p.armor;
    p.tags.push('Armor −'+p.armor);
    if(!p.damage)p.tags.push('Mark');
  }
  if(p.critical&&p.damage>target.hp){
    p.breach=Math.min(2,p.damage-target.hp);p.ground+=p.breach;
  }
  if(trained(s,'signalchain') && !f.linked && marked && p.damage>=target.hp){
    const other=enemies(b).filter(e=>e.id!==target.id).sort((a,c)=>Number(!!a.markedBy)-Number(!!c.markedBy)||frontIntent(s,c).value-frontIntent(s,a).value||a.hp-c.hp||a.p-c.p)[0];
    if(other){p.jump=other.id;p.draw=1;p.tags.push('Pass Mark');}
  }
  if(trained(s,'flyingcolumn') && !f.refunded && p.tags.includes('Use screen') && p.ground>=3){
    p.refund=p.cost;p.draw=Number(key!=='field'||b.cards.hand.length<3);p.tags.push('Flying Column');
    if(!p.draw)p.tags.push('Hand full');
    if(trained(s,'doubletime')&&!f.encoreSpent)p.encore=true;
  }
  const signal=gunSignal(s);
  p.jams=signal?.status==='armed' && ((key==='field'||key==='rush')&&p.tags.includes('Use screen') || target.id===signal.caller.id&&(p.tags.includes('Pin')||p.damage>=target.hp));
  if(p.jams)p.tags.push('Stop salvo');
  if(p.math)p.math+=' = '+(p.damage+(p.abrade||0));
  if(p.cost>f.orders)p.blocked='Orders spent';
  const effects=[];
  if(p.damage)effects.push(p.damage+' damage'+(p.damage>=target.hp?' · KO':''));
  if(p.ground)effects.push('+'+p.ground+' Ground');
  if(p.guard)effects.push('+'+p.guard+' Guard');
  if(p.heal)effects.push('Heal '+p.heal);
  if(p.plate)effects.push('+1 Armor');
  if(p.encore)effects.push('Bonus hand');
  if(p.critical)effects.push(p.critical+' ×'+p.multiplier);
  if(p.triage)effects.push('Triage +1 order');
  if(p.orders||p.refund)effects.push('+1 order');
  effects.push(...p.tags.filter(k=>!k.startsWith('Use')));
  if(p.draw)effects.push(p.role==='scout' && b.opening && b.cards.draw[0]==='volley'?'Draw Aimed shot':'Draw 1');
  p.effect=effects.join(' · ');
  return p;
}
// Choose a short, passable route for the miniature, biased toward the position just earned.
function advance(s,u,goal,amount){
  const b=s.battle,site=s.sites[b.id],paths=new Map([[u.p,[u.p]]]),queue=[u.p];
  for(const p of queue){
    if(paths.get(p).length>amount+1)continue;
    for(const q of [p-8,p+8,p-1,p+1]){
      if(q<0||q>63||distance(p,q)!==1||paths.has(q)||['~','T'].includes(site.terrain[q])||unitAt(b,q))continue;
      paths.set(q,[...paths.get(p),q]);queue.push(q);
    }
  }
  const dest=[...paths.keys()].sort((a,c)=>distance(a,goal)-distance(c,goal)||paths.get(a).length-paths.get(c).length)[0];
  const path=paths.get(dest);u.p=dest;
  return path.length>1?{type:'move',unit:u.id,path,text:u.name+' advances toward the objective.'}:null;
}
function resolve(s,b,events){
  const win=b.front.ground>=b.front.goal||!enemies(b).length;
  if(!win&&friends(b).length)return events;
  finish(s,win?'win':'loss',win?(b.front.ground>=b.front.goal?'The hand secured the position.':'The final defender fell. The field is yours.'):'The squad was overrun.');
  closeEncounter(s,b);return events;
}
function note(b,t){b.last=t;b.trail.unshift(t);b.trail=b.trail.slice(0,18);}
export function playFront(s,key,actorId,targetId){
  const b=s.battle,f=b.front,p=frontCard(s,key,actorId,targetId);
  if(!p||p.blocked)throw Error(p?.blocked||'Card unavailable.');
  const a=b.units.find(u=>u.id===p.actor),e=b.units.find(u=>u.id===p.target),events=[];
  f.orders-=p.cost;
  if(p.plate){f.plates=(f.plates||0)+1;f.plated=true;}
  if(p.triage){f.triaged=true;f.orders=Math.min(6,f.orders+1);}
  if(p.encore){f.encore=true;f.encoreSpent=true;}
  if(p.checked)f.checked=true;
  if(p.counter)delete f.counter;
  if(p.jams)f.jammed=true;
  if(p.refund!==undefined){f.refunded=true;f.orders+=p.refund;}
  if(key!=='field'){
    b.cards.hand.splice(b.cards.hand.indexOf(key),1);
    if(key===b.cards.kept&&!b.cards.hand.includes(key))delete b.cards.kept;
    if(!p.role&&key!=='stores')b.cards.discard.push(key);
  }else f.pressed=true;
  if(p.role){
    const i=b.cards.reserves.findIndex(u=>'person-'+u.id===key);
    const u=b.cards.reserves.splice(i,1)[0],site=s.sites[b.id];
    const cells=site.terrain.map((t,p)=>p).filter(p=>p>=32&&!['T','~'].includes(site.terrain[p])&&!unitAt(b,p));
    u.p=cells.sort((x,y)=>distance(x,a.p)-distance(y,a.p)||distance(x,site.goal)-distance(y,site.goal))[0];
    if(u.p===undefined)throw Error('No open deployment square.');
    if(!s.roster.some(r=>r.id===u.id))enlist(s,u.id);
    b.units.push(u);events.push({type:'join',unit:u.id,to:u.p,from:u.p,text:u.name+' joins the field.'});
  }
  if(p.abrade)s.sites[b.id].radioArmor-=p.abrade;
  if(p.damage||p.armor||p.abrade){
    e.hp=Math.max(0,e.hp-p.damage);
    events.push({type:key==='pin'?'pin':'shoot',unit:a.id,from:a.p,to:e.p,value:p.damage,guarded:!!(p.armor||p.abrade),text:(p.critical?p.critical+' crit · '+p.math:p.name)+' · '+e.name+' −'+p.damage+(p.abrade?' · Armor −'+p.abrade:'')+(e.hp?'':' · knockout')});
    if(!e.hp&&trained(s,'rally')&&!b.rallyUsed){b.rallyUsed=true;f.orders++;}
  }
  if(p.tags.includes('Use mark'))delete e.markedBy;
  if(p.tags.includes('Mark')&&e.hp){e.markedBy=p.role?key.slice(7):a.id;events.push({type:'mark',unit:a.id,to:e.p,from:a.p,text:e.name+' marked · next shot +2.'});}
  if(p.tags.includes('Pin'))e.pinned=true;
  if(p.jump){
    const next=b.units.find(u=>u.id===p.jump);
    next.markedBy=a.id;f.linked=true;
    events.push({type:'mark',unit:a.id,from:e.p,to:next.p,text:'Signal Chain · Mark passed to '+next.name+' '+coords(next.p)+'.'});
  }
  if(p.tags.includes('Screen')){f.screen=true;b.smoke=[{p:a.p}];events.push({type:'smoke',unit:a.id,from:a.p,to:a.p,text:'Screen · next advance +2 Ground.'});}
  if(p.tags.includes('Use screen')){f.screen=false;b.smoke=[];}
  f.guard+=p.guard;
  if(p.guard&&!p.tags.includes('Screen'))events.push({type:'brace',unit:a.id,from:a.p,to:a.p,text:'Squad gains '+p.guard+' Guard.'});
  if(p.heal){const u=b.units.find(u=>u.id===p.patient)||[...friends(b)].sort((x,y)=>x.hp-y.hp)[0];u.hp=Math.min(R.soldierHealth,u.hp+p.heal);events.push({type:'aid',unit:a.id,from:a.p,to:u.p,text:u.name+' treated.'});}
  const hadReward=b.recovered;
  if(p.ground){
    f.ground=Math.min(f.goal,f.ground+p.ground);
    if(!p.role){
      const step=advance(s,a,s.sites[b.id].goal,Math.min(3,p.ground));
      if(step)events.push(step);
    }
    if(p.ground>=3&&!b.defend&&['road','ridge','depot'].includes(b.id)&&!s.sites[b.id].award&&!s.sites[b.id].looted&&b.turn<=(b.weather==='courier'?4:3))b.recovered=true;
  }
  if((key==='field'||key==='rush')&&trained(s,'cover'))b.coverUsed=true;
  if(key==='snapfire')b.snapUsed=true;
  if(key==='spot')b.relayUsed=true;
  if(key==='smoke'||key==='stores')b.veilUsed=true;
  if(p.orders){f.rallied=true;f.orders=Math.min(6,f.orders+p.orders);}
  if(p.draw)refill(b.cards,Math.min(3,b.cards.hand.length+p.draw));
  const feedback=p.name+' · '+p.effect+(p.counter?' · Counterpunch +'+p.counter:'')+(p.tags.includes('Use mark')?' · Mark spent':'')+(p.tags.includes('Use screen')?' · Screen spent':'');
  note(b,feedback+(!hadReward&&b.recovered?' · rare draft secured':''));
  if(!events.length)events.push({type:'rally',unit:a.id,from:a.p,to:a.p,text:feedback});
  return resolve(s,b,events);
}
// Preview and resolution consume the same ordered events, including redirected hits
// after a casualty and Guard already spent on an earlier attack.
export function enemyReply(s){
  const b=s.battle,f=b.front,events=[],team=friends(b).map(u=>({...u})),signal=gunSignal(s);
  if(f.encore)return events;
  let guard=f.guard,plates=f.plates||0,ground=f.ground;
  function action(e,type,power,label,salvo=false,designated=null){
    const target=designated||team.filter(u=>u.hp).sort((x,y)=>distance(e.p,x.p)-distance(e.p,y.p)||x.hp-y.hp)[0];
    if(!target)return;
    const hit=type==='shoot'||type==='burst', blocked=hit?Math.min(guard,power):0, plate=Number(hit&&plates>0&&power>blocked),value=hit?power-blocked-plate:0;
    plates-=plate;
    guard-=blocked;target.hp=Math.max(0,target.hp-value);
    const stolen=hit&&!salvo&&value&&e.role==='patrol'&&ground?1:0;
    ground-=stolen;
    const source=salvo?'Battery salvo':e.name;
    const text=hit?source+' → '+target.name+' · '+value+' damage'+(blocked?' · '+blocked+' blocked':'')+(plate?' · Armor −1':'')+(stolen?' · lost 1 Ground':''):source+' · '+label;
    events.push({type,unit:e.id,target:target.id,from:e.p,to:hit||type==='aim'?target.p:e.p,value,blocked,plate,guarded:!!(blocked||plate),stolen,text,salvo});
  }
  if(signal?.status==='armed'){
    const exposed=[...team].sort((a,c)=>distance(signal.caller.p,a.p)-distance(signal.caller.p,c.p)||a.hp-c.hp);
    for(const ally of exposed.slice(0,2))action(signal.caller,'burst',FRONT_RULES.salvoDamage,'Salvo',true,ally);
  }
  for(const e of enemies(b)){const intent=frontIntent(s,e);action(e,intent.type,intent.value,intent.label);}
  return events;
}
export function endFront(s){
  const b=s.battle,f=b.front,events=enemyReply(s);
  for(const ev of events){
    const target=b.units.find(u=>u.id===ev.target);
    target.hp=Math.max(0,target.hp-ev.value);if(!target.hp)target.ap=0;
    f.ground-=ev.stolen;
    if(ev.plate)f.plates--;
    if((ev.blocked||ev.plate)&&trained(s,'counterpunch'))f.counter=Math.min(FRONT_RULES.counterCap,(f.counter||0)+ev.blocked+ev.plate);
  }
  if(!f.encore)for(const e of enemies(b))delete e.pinned;
  resolve(s,b,events);if(!s.battle)return events;
  b.phaseSummary=events.map(x=>x.text);b.turn++;
  f.guard=Math.min(2,Math.max(0,f.guard-events.reduce((n,e)=>n+e.blocked,0)));
  f.pressed=false;f.orders=FRONT_RULES.orders+Number(f.orders>0);
  for(const k of ['checked','rallied','linked','refunded','jammed','plated','triaged','encore'])delete f[k];
  for(const k of ['veilUsed','relayUsed','rallyUsed','coverUsed'])delete b[k];
  exchangeHand(b.cards,3);delete b.cards.kept;
  note(b,events.map(ev=>ev.text).join(' · '));
  return events;
}
