import { SQUADS, KIT, PERKS, SITES, JOBS, REUSABLE } from './dicecontent.mjs';

export const LIMIT = 5;
const starterTroops=['rifle','scout','engineer'];
const starterKit=['glass','riflekit','regroup','jeep','turn'];
const salePerks=['ward','heavy','motor','bell','payday','fitter','truck','vale'];
function requireRule(ok,reason){if(!ok)throw Error(reason);}
function random(s,n){
  s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;
  return Math.floor(s.rng/4294967296*n);
}
function shuffle(s,items){
  const arr=[...items];
  for(let i=arr.length-1;i>0;i--){const j=random(s,i+1);[arr[i],arr[j]]=[arr[j],arr[i]];}
  return arr;
}
function draw(s,kind,count){
  const deck=s.decks[kind],bag=s.bags[kind],hand=[];
  while(hand.length<count&&hand.length<deck.length){
    if(!bag.length)bag.push(...shuffle(s,deck.filter(k=>!hand.includes(k))));
    const id=bag.shift();
    if(!hand.includes(id))hand.push(id);
  }
  return hand;
}
function dailyOffers(s){
  const free=Object.keys(SITES).filter(id=>id!=='ridge'&&!s.taken.includes(id));
  const sites=shuffle(s,free);
  s.sites=s.day===1?['hill','depot']:s.taken.length>=2?['ridge',sites[0]]:sites.slice(0,2);
  s.hand={squads:draw(s,'squads',2),kit:draw(s,'kit',s.perks.includes('truck')?4:3)};
  s.job=['crate','rescue','radio'][random(s,3)];
  s.find='';
  if(s.day<LIMIT&&s.taken.length>=2){
    const finds=['colors','case'].filter(key=>!s.perks.includes(JOBS[key].perk));
    const hardSite=sites.find(k=>SITES[k].enemies>=4);
    if(hardSite&&finds.length&&random(s,100)<(s.ridgeGuard&&finds.length===1?12:32)){
      s.find=finds[random(s,finds.length)];s.sites[1]=hardSite;
    }
  }
  s.phase='orders';s.plan=null;s.battle=null;s.report=null;
}
export function newExpedition(seed,returning=false){
  const s={version:1,ridgeGuard:true,seed:seed>>>0,rng:seed>>>0,day:1,troops:10,supplies:2,
    decks:{squads:[...starterTroops],kit:[...starterKit]},bags:{squads:[],kit:[]},
    taken:[],perks:[],wins:{single:0,pair:0},losses:0,history:[],ending:''};
  dailyOffers(s);
  if(returning){
    const first=shuffle(s,Object.keys(SITES).filter(k=>k!=='ridge'&&SITES[k].enemies===3))[0];
    const second=shuffle(s,Object.keys(SITES).filter(k=>k!=='ridge'&&SITES[k].enemies===4))[0];
    s.sites=[first,second];return s;
  }
  // The first draw always contains one reroll and one direct way to change a die.
  s.hand.squads=['rifle','scout'];s.hand.kit=['glass','riflekit','jeep'];
  for(const key of ['squads','kit'])s.bags[key]=shuffle(s,s.decks[key].filter(k=>!s.hand[key].includes(k)));
  s.job='crate';return s;
}
export function defenders(s,site){
  return SITES[site].enemies+Number(!!s.find&&site!=='ridge'&&s.ridgeGuard)+(site==='ridge'?Math.max(0,s.day-3):0);
}
export function jobAt(s,site=s.plan?.site){return s.find&&site!=='ridge'?s.find:s.job;}
export function jobOpen(s){
  return s.plan.job&&!s.battle.jobDone&&(!JOBS[jobAt(s)].perk||s.battle.round===1);
}
export function kitSlots(s,n){return 5+(s.perks.includes('truck')?1:0)-n;}
export function battleLimits(site,troops){
  const position=SITES[site];
  return troops<=2?{rounds:position.rounds+1,red:2}:{rounds:position.rounds,red:position.red||2};
}
export function transport(n){return n===4?2:0;}
export function pickSite(s,id){
  requireRule(s.phase==='orders'&&s.sites.includes(id),'Choose an available position.');
  const n=Math.min(3,s.troops);
  s.phase='pack';s.plan={site:id,n,squad:s.hand.squads[0],kit:s.hand.kit.slice(0,kitSlots(s,n)),job:false};
}
export function pack(s,key,id){
  requireRule(s.phase==='pack','Finish the current battle first.');
  const p=s.plan;
  if(key==='back'){s.phase='orders';s.plan=null;return;}
  if(key==='troops'){
    requireRule(Number.isInteger(id)&&id>=Math.min(2,s.troops)&&id<=Math.min(4,s.troops),'Choose an available squad size.');
    requireRule(s.supplies>=transport(id)+Number(p.job),'A fourth troop needs 2 supplies for transport.');
    p.n=id;p.kit=p.kit.slice(0,kitSlots(s,id));return;
  }
  if(key==='pairs'){p.trainPairs=!p.trainPairs;return;}
  if(key==='squad'){requireRule(s.hand.squads.includes(id),'Choose troops from your hand.');p.squad=id;return;}
  if(key==='job'){requireRule(p.job||p.site!=='ridge'||!s.ridgeGuard,'The ridge is your final objective.');requireRule(p.job||s.supplies>=1+transport(p.n),'A side mission costs 1 supply.');p.job=!p.job;return;}
  requireRule(key==='kit'&&s.hand.kit.includes(id),'Choose equipment from your hand.');
  if(p.kit.includes(id))p.kit=p.kit.filter(x=>x!==id);
  else{requireRule(p.kit.length<kitSlots(s,p.n),'Remove an equipped card to make room.');p.kit.push(id);}
}
function die(s){return 1+random(s,6);}
function roll(s){
  const b=s.battle;b.round++;b.roundUses={};b.usedKit=b.usedKit.filter(k=>!REUSABLE.includes(k));b.mine=[];b.used=[];b.enemy=[];
  const bonus=b.round===1?Number(s.perks.includes('motor'))+Number(s.plan.squad==='driver'):0;
  for(let i=0;i<b.live+bonus;i++)b.mine.push(die(s));
  for(let i=0;i<Math.min(b.left,battleLimits(s.plan.site,s.plan.n).red);i++)b.enemy.push(s.ridgeGuard&&i===0&&(s.plan.site==='ridge'||s.find)?6:s.plan.site==='ridge'?2+random(s,5):die(s));
}
export function deploy(s){
  requireRule(s.phase==='pack','Choose a position and squad.');
  const p=s.plan;
  requireRule(p.n<=s.troops&&p.kit.length<=kitSlots(s,p.n)&&s.supplies>=transport(p.n)+Number(p.job),'Check your squad and supplies.');
  s.supplies-=transport(p.n)+Number(p.job);
  s.battle={live:p.n,left:defenders(s,p.site),round:0,usedKit:[],shield:Number(s.perks.includes('ward'))+Number(p.squad==='medic'),
    jobDone:false,roundUses:{},note:'',recent:[]};
  s.phase='battle';roll(s);tell(s,'Rolled '+s.battle.mine.join(', ')+' against '+s.battle.enemy.join(', ')+'.');
}
function tell(s,msg){const b=s.battle;b.note=msg;b.recent=[msg,...b.recent].slice(0,24);}
function checkBattle(s){requireRule(s.phase==='battle','The battle has ended.');return s.battle;}
function ownDice(b,ids){return Array.isArray(ids)&&ids.length>0&&ids.length<=2&&new Set(ids).size===ids.length&&ids.every(i=>Number.isInteger(i)&&b.mine[i]>0);}
function enemyAt(b,i){return Number.isInteger(i)&&b.enemy[i]>0;}
export function duel(s,ids,target){
  const b=checkBattle(s);
  requireRule(ownDice(b,ids)&&enemyAt(b,target),'Pick one or two of your dice and one enemy die.');
  const faces=ids.map(i=>b.mine[i]),bonus=ids.length===2&&s.plan.squad==='engineer'?1:0;
  const total=faces.reduce((a,n)=>a+n,bonus),enemy=b.enemy[target];
  const tie=ids.length===1&&(s.perks.includes('heavy')||s.plan.squad==='veteran'&&total>=4);
  return {faces,total,bonus,enemy,win:total>enemy||(total===enemy&&tie),tie};
}
function spendDie(b,i){b.used[i]=b.mine[i];b.mine[i]=0;}
function addPerk(s,key){if(key&&!s.perks.includes(key)){s.perks.push(key);return PERKS[key].name;}return '';}
function hurt(s,n){
  const b=s.battle,prevented=Math.min(b.shield,n);b.shield-=prevented;
  const loss=Math.min(b.live,n-prevented);b.live-=loss;s.troops-=loss;s.losses+=loss;
  return {loss,prevented};
}
function applyWin(s,ids,faces){
  const b=s.battle,kind=ids.length===2?'pair':'single',earned=kind==='pair'?'team':'steady';
  const notes=[];
  // Newly earned training starts on the next duel.
  if(kind==='pair'&&s.perks.includes('team')&&!b.roundUses.team){
    const ix=faces[1]<faces[0]?1:0,i=ids[ix];b.mine[i]=faces[ix];b.used[i]=0;b.roundUses.team=true;notes.push('Teamwork returned your '+faces[ix]+'.');
  }
  if(kind==='pair'&&faces[0]===faces[1]&&s.perks.includes('stars')&&!b.roundUses.stars){
    for(const i of ids){b.mine[i]=faces[0];b.used[i]=0;}
    b.roundUses.stars=true;b.firedStars=true;notes.push('Twin stars returned both dice.');
  }
  if(kind==='single'&&s.perks.includes('steady')&&!b.roundUses.steady){
    b.roundUses.steady=true;
    const values=b.mine.filter(n=>n>0&&n<6);
    if(values.length){const i=b.mine.indexOf(Math.min(...values)),old=b.mine[i];b.mine[i]++;notes.push('Steady hands raised '+old+' to '+b.mine[i]+'.');}
  }
  if(kind==='single'&&faces[0]===6&&s.perks.includes('bell')&&!b.roundUses.bell){
    b.mine[ids[0]]=6;b.used[ids[0]]=0;b.roundUses.bell=true;notes.push('Bell returned your 6.');
  }
  s.wins[kind]++;
  if(s.wins[kind]===2)notes.push('One more '+(kind==='pair'?'two-dice':'single-die')+' win earns '+PERKS[earned].name+'.');
  if(s.wins[kind]===3){addPerk(s,earned);b.training=[...(b.training||[]),earned];notes.push('Earned '+PERKS[earned].name+'. '+PERKS[earned].text);}
  return notes.join(' ');
}
function nextPoolOffer(s){
  const keys=[...Object.keys(SQUADS).filter(k=>!s.decks.squads.includes(k)),...Object.keys(KIT).filter(k=>!s.decks.kit.includes(k))];
  return keys.length?keys[random(s,keys.length)]:null;
}
function sparePerk(s){return shuffle(s,salePerks.filter(k=>!s.perks.includes(k)))[0]||null;}
function finish(s,captured,reason){
  const b=s.battle,p=s.plan,site=SITES[p.site],earn=[],before=s.supplies;
  if(captured){
    s.taken.push(p.site);s.supplies+=site.pay+(s.perks.includes('payday')?2:0);
    if(site.perk){const gained=addPerk(s,site.perk);if(gained)earn.push(gained);else s.supplies+=2;}
    if(b.jobDone){
      const job=jobAt(s),prize=JOBS[job].perk;
      if(prize){const gained=addPerk(s,prize);if(gained)earn.push(gained);}
      if(job==='crate')s.supplies+=4;
      if(job==='rescue')s.troops+=3;
      if(job==='radio'){const extra=sparePerk(s);if(extra)earn.push(addPerk(s,extra));else s.supplies+=4;}
    }
  }
  const report={site:p.site,captured,reason,loss:p.n-b.live+(b.reserveLoss||0)-Number(b.cacheOrder==='escort'),paid:s.supplies-before,earn,job:p.job?(b.jobDone&&captured?'paid':'failed'):null};
  s.history.push({...report,day:s.day});s.report=report;
  s.ending=captured&&p.site==='ridge'?'victory':s.troops===0?'troops':p.site==='ridge'?'ridge':s.day>=LIMIT?'time':'';
  s.phase=s.ending?'end':'camp';
  if(!s.ending)s.shop={pool:nextPoolOffer(s),perk:sparePerk(s),bought:''};
}
export function attack(s,ids,target,hold=false){
  const d=duel(s,ids,target),b=s.battle;
  ids.forEach(i=>spendDie(b,i));b.enemy[target]=0;
  const math=d.faces.join(' + ')+(d.bonus?' + 1':'')+' vs '+d.enemy+'. ';
  if(d.win){b.left--;const perks=applyWin(s,ids,d.faces);tell(s,math+'One enemy down. '+perks);}
  else{const hit=hurt(s,1);tell(s,math+(d.total===d.enemy?'Defender won the tie. ':'')+(hit.loss?'One troop lost.':'Your medic prevented the loss.'));}
  if(!b.left)finish(s,true,b.note);else if(!b.live)finish(s,false,b.note);else if(!hold)advanceIfFinished(s);
}
function advanceIfFinished(s){
  const b=s.battle;
  if(b.enemy.some(Boolean)||jobOpen(s))return;
  // A bag can bank protection and a spare kit can refresh it before camp.
  const canBank=s.plan.kit.includes('splint')&&(!b.usedKit.includes('splint')||s.plan.kit.includes('restock')&&!b.usedKit.includes('restock'));
  if(canBank)return;
  const last=b.note;
  if(b.round===battleLimits(s.plan.site,s.plan.n).rounds){finish(s,false,last+' The position held through the final roll.');return;}
  roll(s);tell(s,last+' '+b.left+' '+(b.left===1?'enemy remains.':'enemies remain.')+' New dice rolled.');
}
export function nextRollCost(s){
  const b=checkBattle(s),unanswered=b.enemy.filter(Boolean).length;
  return {unanswered,loss:Math.min(b.live,Math.max(0,unanswered-b.shield)),last:b.round>=battleLimits(s.plan.site,s.plan.n).rounds};
}
export function endRoll(s){
  const b=checkBattle(s),cost=nextRollCost(s),hit=hurt(s,cost.unanswered);
  const prefix=cost.unanswered?'Unanswered dice cost '+hit.loss+' '+(hit.loss===1?'troop':'troops')+'. ':'';
  if(!b.live||cost.last){finish(s,false,prefix+(!b.live?'The deployed squad was lost.':'Time ran out at this position.'));return;}
  roll(s);tell(s,prefix+'Rolled again. '+b.left+(b.left===1?' enemy remains.':' enemies remain.'));
}
export function withdraw(s,reason='You withdrew with your surviving troops.'){checkBattle(s);finish(s,false,reason);}
export function gearReason(s,id,ids=[],target=null){
  const b=s.battle;
  if(s.phase!=='battle')return 'The battle has ended.';
  if(id==='scout'||id==='rifle'){
    if(s.plan.squad!==id)return 'That squad is not deployed.';
    if(b.roundUses[id])return 'Already used.';
  }else if(!s.plan.kit.includes(id)||b.usedKit.includes(id))return 'Unavailable this battle.';
  if(id==='courier')return b.used.some(Boolean)?'':'Use a die first.';
  if(id==='restock')return b.usedKit.some(k=>k!=='restock')?'':'Use another equipment card first.';
  if(id==='jeep')return '';
  if(id==='regroup')return b.mine.some(Boolean)?'':'No unused dice.';
  if(id==='splint')return '';
  if(id==='wait')return enemyAt(b,target)?'':'Pick an enemy die.';
  if(ids.length!==1||!ownDice(b,ids))return 'Pick one of your dice.';
  if(['rifle','riflekit'].includes(id)&&b.mine[ids[0]]===6)return 'That die is already a 6.';
  return '';
}
export function gear(s,id,ids=[],target=null){
  const reason=gearReason(s,id,ids,target);requireRule(!reason,reason);
  const b=s.battle,i=ids[0],old=b.mine[i],work=s.perks.includes('fitter')?1:0,vale=s.perks.includes('vale')?1:0;
  const reroll=()=>Math.min(6,die(s)+vale);
  let msg='';
  if(id==='scout'||id==='rifle')b.roundUses[id]=true;else b.usedKit.push(id);
  switch(id){
    case 'scout':case 'glass':b.mine[i]=reroll();msg=old+' rerolled to '+b.mine[i]+(vale?' with Vale.':'.');break;
    case 'rifle':case 'riflekit':case 'signal':
      b.mine[i]=Math.min(6,(id==='signal'?5:old+(id==='rifle'?1:2))+work);msg=old+' became '+b.mine[i]+(work?' with Field workshop.':'.');break;
    case 'turn':b.mine[i]=7-old;msg=old+' flipped to '+b.mine[i]+'.';break;
    case 'regroup':b.mine=b.mine.map(n=>n?reroll():0);msg='Unused dice rerolled'+(vale?' with Vale.':'.');break;
    case 'jeep':{const n=die(s);b.mine.push(n);msg='Jeep rolled an extra '+n+'.';break;}
    case 'splint':b.shield++;msg='Medical bag will prevent one loss.';break;
    case 'courier':{const n=Math.max(...b.used.filter(Boolean)),j=b.used.indexOf(n);b.mine[j]=n;b.used[j]=0;msg='Dispatch rider returned your '+n+'.';break;}
    case 'restock':{const k=b.usedKit.filter(x=>x!=='restock').at(-1);b.usedKit=b.usedKit.filter(x=>x!==k);msg=KIT[k].name+' is ready again.';break;}
    case 'wait':b.enemy[target]=0;msg='One enemy die set aside until the next roll.';break;
    default:throw Error('Unknown equipment.');
  }
  const rerolledSix=(id==='regroup'&&b.mine.includes(6))||(['scout','glass'].includes(id)&&b.mine[i]===6);
  if(rerolledSix&&s.perks.includes('compass')&&!b.roundUses.compass&&b.used.some(Boolean)){
    const top=Math.max(...b.used.filter(Boolean)),slot=b.used.indexOf(top);
    b.mine[slot]=top;b.used[slot]=0;b.roundUses.compass=true;b.firedCompass=true;msg+=' Lucky compass returned your '+top+'.';
  }
  const source=SQUADS[id]||KIT[id];tell(s,source.name+' · '+msg);
  if(id==='wait')advanceIfFinished(s);
}
export function jobAccepts(s,ids){
  if(!ownDice(s.battle,ids))return false;
  const key=jobAt(s),faces=ids.map(i=>s.battle.mine[i]);
  if(key==='colors')return faces.length===2&&faces[0]===faces[1];
  if(key==='case')return faces.length===2&&faces.includes(1)&&faces.includes(6);
  return faces.length===1&&faces[0]>=JOBS[key].need;
}
export function completeJob(s,ids,hold=false){
  const b=checkBattle(s),job=JOBS[jobAt(s)];
  requireRule(jobOpen(s)&&jobAccepts(s,ids),job.text);
  ids.forEach(i=>spendDie(b,i));b.jobDone=true;
  tell(s,job.name+' complete. Take this position to collect '+job.reward+'.');
  if(!hold)advanceIfFinished(s);
}
export function buy(s,offer){
  requireRule(s.phase==='camp'&&!s.shop.bought,'Choose one purchase per night.');
  const cost={troops:2,pool:2,perk:5}[offer];
  requireRule(cost&&s.supplies>=cost&&(offer==='troops'||s.shop[offer]),'This purchase is unavailable.');
  if(offer==='troops')s.troops+=3;
  if(offer==='perk')addPerk(s,s.shop.perk);
  if(offer==='pool'){
    const key=s.shop.pool,kind=Object.hasOwn(SQUADS,key)?'squads':'kit';s.decks[kind].push(key);s.bags[kind].unshift(key);
  }
  s.supplies-=cost;s.shop.bought=offer;
}
export function nextDay(s){
  requireRule(s.phase==='camp'&&s.day<LIMIT,'The expedition has ended.');
  s.day++;dailyOffers(s);
}
