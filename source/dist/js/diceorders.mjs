import { KIT,JOBS } from './dicecontent.mjs';
import { LIMIT,pickSite,defenders,duel,attack,gear,gearReason,jobOpen,jobAt,jobAccepts,completeJob,nextRollCost,endRoll,withdraw } from './dicegame.mjs';

function trial(s){
  const b=s.battle;
  return {...s,taken:[...s.taken],history:[...s.history],wins:{...s.wins},perks:[...s.perks],
    battle:{...b,mine:[...b.mine],used:[...b.used],enemy:[...b.enemy],usedKit:[...b.usedKit],roundUses:{...b.roundUses}}};
}
function groups(dice){
  const all=[],seen=new Set();
  for(let i=0;i<dice.length;i++)if(dice[i]){
    for(let j=i;j<dice.length;j++)if(dice[j]){
      const ids=i===j?[i]:[i,j],key=ids.map(k=>dice[k]).sort().join('/');
      if(!seen.has(key)){seen.add(key);all.push(ids);}
    }
  }
  return all;
}
// Compare only this visible roll. Forecasts never inspect a future random result.
function plan(s,memo){
  const b=s.battle;
  let best={score:b.mine.filter(Boolean).length*10+b.mine.reduce((a,n)=>a+n,0)/10,kills:0};
  if(s.phase!=='battle')return best;
  const key=[b.mine.join(''),b.enemy.join(''),Math.min(s.wins.single,4),Math.min(s.wins.pair,4),Number(!!b.roundUses.steady),Number(!!b.roundUses.team),Number(!!b.roundUses.bell),Number(!!b.roundUses.stars)].join('/');
  if(memo.has(key))return memo.get(key);
  const targets=new Set();
  for(const [j,red] of b.enemy.entries()){
    if(!red||targets.has(red))continue;
    targets.add(red);
    for(const ids of groups(b.mine)){
      if(!duel(s,ids,j).win)continue;
      const t=trial(s);attack(t,ids,j,true);
      const training=s.plan.trainPairs&&ids.length===2&&s.wins.pair<3?100:0;
      const tail=plan(t,memo),score=1000+training+tail.score;
      if(score>best.score)best={score,kills:1+tail.kills,ids,j};
    }
  }
  memo.set(key,best);return best;
}
// Legal deterministic gear can work in sequence, including a flip before a boost.
function boostVariants(s){
  const queue=[{state:s,boosts:[]}],seen=new Set();
  for(let cursor=0;cursor<queue.length;cursor++){
    const {state,boosts}=queue[cursor];
    for(const k of ['rifle','riflekit','turn']){
      if(boosts.some(step=>step.k===k))continue;
      const faces=new Set();
      for(const [i,face] of state.battle.mine.entries()){
        if(!face||faces.has(face)||gearReason(state,k,[i]))continue;
        faces.add(face);
        const t=trial(state);gear(t,k,[i]);
        if(t.battle.mine[i]===face)continue;
        const next=[...boosts,{k,i}];
        const key=t.battle.mine.join('')+'/'+next.map(step=>step.k).sort().join('/');
        if(!seen.has(key)){seen.add(key);queue.push({state:t,boosts:next});}
      }
    }
  }
  return queue;
}
function route(s,mission=false,memo=new Map()){
  let best=null;
  for(const {state,boosts} of boostVariants(s)){
    const jobs=mission?groups(state.battle.mine).filter(p=>jobAccepts(state,p)):[null];
    for(const job of jobs){
      const after=job?trial(state):state;
      if(job)completeJob(after,job,true);
      const p=plan(after,memo),score=p.score-boosts.length;
      if(!best||score>best.score)best={score,kills:p.kills,boosts,job,attack:p.ids,target:p.j};
    }
  }
  return best;
}
function applyRoute(s,r){
  for(const {k,i} of r.boosts)gear(s,k,[i]);
  if(r.job)completeJob(s,r.job,true);
  else if(r.attack)attack(s,r.attack,r.target,true);
}
function fork(s){
  const memo=new Map(),direct=route(s,false,memo),mission=jobOpen(s)&&!s.battle.roundUses.fightFirst?route(s,true,memo):null;
  return {direct,mission};
}
function cacheFound(s){
  const b=s.battle;
  return s.plan.site!=='ridge'&&s.day<5&&b.round===1&&!b.cacheOrder&&!b.enemy.some(Boolean)&&b.live>=2&&defenders(s,s.plan.site)-b.left>=2;
}
function choices(s,consider){
  const b=s.battle,cost=nextRollCost(s),job=JOBS[jobAt(s)];
  if(cacheFound(s))return [
    {key:'escort',title:'Bring the supplies back',detail:'Gain 2 supplies now. One troop returns to camp safely, leaving '+(b.live-1)+' to finish the fight.'},
    {key:'stay',title:'Keep the squad together',detail:'Roll with all '+b.live+' troops. Leave the supplies behind.'}
  ];
  if(consider?.mission&&consider.direct.kills>consider.mission.kills){
    const n=consider.direct.kills,m=consider.mission.kills;
    return [{key:'fight',title:'Fight first',detail:'Defeat '+n+' now. Leave the side mission for later if time allows.'},
      {key:'mission',title:job.name,detail:'Defeat '+m+' now. Earn '+job.reward+' if you take the position.'}];
  }
  const options=[];
  const add=(key,title,detail)=>options.push({key,title,detail});
  const red=b.enemy.filter(Boolean),weak=b.mine.findIndex(n=>n>0);
  for(const k of s.plan.kit){
    if(['glass','turn','riflekit'].includes(k))continue;
    if(!red.length&&(!jobOpen(s)||!['signal','courier','jeep','regroup'].includes(k)))continue;
    const target=b.enemy.indexOf(Math.max(...red));
    if(!KIT[k]||gearReason(s,k,weak<0?[]:[weak],target))continue;
    if(k==='signal'||k==='courier'){
      let best=null;
      const indices=k==='signal'?groups(b.mine).filter(a=>a.length===1):[[]];
      for(const ids of indices){
        const t=trial(s);gear(t,k,ids);const gain=route(t).kills,canJob=jobOpen(t)&&route(t,true);
        if((gain||canJob)&&(!best||gain>best.gain))best={gain,ids};
      }
      if(best)options.push({key:'kit-'+k,title:KIT[k].name,detail:'Use once this battle. '+(best.gain?'Defeat '+best.gain+' now.':'Make the side mission possible.'),ids:best.ids,kills:best.gain});
    }else if(k==='splint'&&cost.loss)add('kit-'+k,KIT[k].name,'Prevent one troop loss. Use once this battle.');
    else if(k==='wait'&&cost.loss)add('kit-'+k,KIT[k].name,'Set aside the strongest red die. Its defender stays for the next roll.');
    else if(k==='jeep')add('kit-'+k,KIT[k].name,'Roll an extra die. The jeep is then spent for this battle.');
    else if(k==='restock')add('kit-'+k,KIT[k].name,'Recover '+KIT[b.usedKit.filter(id=>id!=='restock').at(-1)].name+' for another use.');
    else if(k==='regroup')add('kit-'+k,KIT[k].name,'Reroll all remaining dice. Use once this battle.');
  }
  if(red.length&&!b.supportUsed&&b.mine.length<8){
    // Evaluate each possible reserve roll. A 6 is not automatically a win.
    let good=0,sixKills=0;
    for(let face=1;face<=6;face++){
      const t=trial(s);t.battle.mine.push(face);const n=route(t).kills;
      if(n)good++;if(face===6)sixKills=n;
    }
    if(sixKills&&s.supplies>=2)add('supply','Call for supplies','Spend 2 supplies for a 6. Defeat '+sixKills+' now.');
    if(good&&s.troops>b.live)add('reserve','Send a volunteer',good+' in 6 rolls beat a defender. A 1 or 2 costs one reserve troop.');
  }
  if(!red.length&&jobOpen(s)){
    add('roll','Pass on the mission this roll',cost.last?'Finish this position without the mission payout.':'Keep your equipment and roll again.');
    return options;
  }
  if(!cost.last&&cost.loss<b.live)add('roll','Hold the position',cost.loss?'Lose '+cost.loss+' '+(cost.loss===1?'troop':'troops')+' now and roll again.':'Roll again with your surviving troops.');
  add('leave',s.plan.site==='ridge'?'Concede the ridge':'Withdraw',s.plan.site==='ridge'?'End this campaign.':'Bring '+b.live+' troops back safely. Lose this day and its rewards.');
  return options;
}
export function commandOptions(s){
  if(s.phase!=='battle')return [];
  return cacheFound(s)?choices(s):choices(s,fork(s));
}
export function settleOrders(s){
  if(s.phase==='orders'&&s.day===LIMIT&&s.sites.includes('ridge'))pickSite(s,'ridge');
  while(s.phase==='battle'){
    const b=s.battle,{direct,mission}=fork(s);
    if(mission&&mission.kills<direct.kills)return;
    if(mission){applyRoute(s,mission);continue;}
    if(direct.attack||direct.boosts.length){applyRoute(s,direct);continue;}
    const red=b.enemy.filter(Boolean);
    if(!red.length){
      if(cacheFound(s))return;
      // Preserve the chance to use gear to finish an agreed contract.
      if(jobOpen(s)&&b.mine.some(Boolean)){
        const reroll=['glass','scout'].find(k=>!gearReason(s,k,[b.mine.findIndex(Boolean)]));
        if(reroll){gear(s,reroll,[b.mine.findIndex(Boolean)]);continue;}
      }
      if(jobOpen(s)&&choices(s).some(o=>o.key.startsWith('kit-')))return;
      endRoll(s);continue;
    }
    const low=Math.min(...b.mine.filter(Boolean)),i=b.mine.indexOf(low);
    const free=['scout','glass'].find(k=>i>=0&&!gearReason(s,k,[i]));
    if(free){gear(s,free,[i]);continue;}
    const offers=choices(s);
    // A certain capture with expiring equipment cannot improve by waiting.
    const finish=offers.find(o=>o.kills===b.left&&o.key.startsWith('kit-'));
    if(finish&&!jobOpen(s)){gear(s,finish.key.slice(4),finish.ids||[]);continue;}
    if(offers.length===1){withdraw(s,'The defenders held. Your surviving troops returned to camp.');continue;}
    if(offers.length===2&&offers[0].key==='roll'&&!nextRollCost(s).loss){endRoll(s);continue;}
    return;
  }
}
export function issueOrder(s,key){
  const o=commandOptions(s).find(a=>a.key===key);
  if(!o)throw Error('That order is no longer available.');
  const b=s.battle,before=s.troops,left=b.left,supplies=s.supplies,losses=s.losses;
  let decision=o.title;
  if(key==='escort'||key==='stay'){
    b.cacheOrder=key;
    if(key==='escort'){b.live--;s.supplies+=2;}
    b.note=key==='escort'?'One troop returned to camp with 2 supplies.':'Squad stayed together and left the supplies.';
    b.recent=[b.note,...b.recent].slice(0,24);
  }else if(key==='fight')b.roundUses.fightFirst=true;
  else if(key==='mission')applyRoute(s,route(s,true));
  else if(key==='roll')endRoll(s);
  else if(key==='leave')withdraw(s);
  else if(key.startsWith('kit-'))gear(s,key.slice(4),o.ids||[],b.enemy.indexOf(Math.max(...b.enemy)));
  else{
    b.supportUsed=true;
    let face=6;
    if(key==='reserve'){
      s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;face=1+Math.floor(s.rng/4294967296*6);
      if(face<=2){s.troops--;s.losses++;b.reserveLoss=1;}
    }else s.supplies-=2;
    b.mine.push(face);
    const msg=o.title+' gave a '+face+'. '+(key==='supply'?'Spent 2 supplies.':before>s.troops?'One reserve troop lost.':'Volunteer returned safely.');
    decision=msg;
    b.note=msg;b.recent=[msg,...b.recent].slice(0,24);
  }
  settleOrders(s);
  const defeated=left-b.left,lost=s.losses-losses;
  const result=[];
  if(defeated)result.push(defeated+' '+(defeated===1?'defender':'defenders')+' defeated');
  if(lost)result.push(lost+' '+(lost===1?'troop':'troops')+' lost');
  if(key==='escort')result.push('one troop escorted 2 supplies home');
  if(key==='mission')result.push('side mission secured for capture');
  if(key==='supply'&&s.supplies>supplies)result.push('position paid out');
  b.orderResult=decision+(result.length?' · '+result.join(' · '):'');
}
