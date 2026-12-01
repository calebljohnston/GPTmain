// Each offer spends actual cards. Run the same steps for the displayed outcome,
// the committed order, and Undo. Undealt cards never choose a hidden combination.
import { clone } from './content.mjs';
import { friends } from './engine.mjs';
import { cardInfo } from './cards.mjs';
import { frontActors, frontCard, playFront, enemyReply } from './front.mjs';

function followUp(s,key,actor,target){
  const b=s.battle,hand=b.cards.hand;
  const shot=['volley','snapfire'].find(c=>hand.includes(c));
  if(key==='smoke'||key==='stores'){
    if(target.markedBy&&shot)return shot;
    if(hand.includes('rush'))return 'rush';
    if(s.battle.front.caller||s.battle.front.goal-s.battle.front.ground<=3)return 'field';
  }
  if(key==='person-bell'||key==='spot'&&!target.markedBy){
    if(key==='person-bell'&&b.opening&&b.cards.draw[0]==='volley')return 'volley';
    if(shot)return shot;
  }
  // A single shot already gets the knockout, so keep Pin for another threat.
  if(key==='volley'&&hand.includes('pin')&&!target.pinned&&frontCard(s,key,actor.id,target.id).damage<target.hp)return 'pin-first';
  return null;
}
const playNames={smoke:'Smoke screen',stores:'Smoke screen',pin:'Pin down',volley:'Aimed shot',snapfire:'Snap shot',brace:'Dig in',spot:'Spotter lens',rally:'Rally'};
function nameFor(key,steps,first,target,win){
  if(steps.length===2){
    if(key==='smoke'||key==='stores')return 'Smoke run';
    if(key==='volley')return 'Pin & strike';
    return key==='person-bell'?'Ambush':'Called shot';
  }
  if(key==='field')return win?'Take position':'Break through';
  if(key==='rush')return first.tags.includes('Use screen')?'Break through':target.markedBy?'Exploit mark':'Outflank';
  if(key==='dressing')return first.heal?'First aid':'Resupply';
  if(key==='spot'&&target.markedBy)return 'Signal strike';
  return playNames[key]||'Deploy '+first.name;
}
function forecast(s){
  if(!s.battle)return {harm:0,carry:0};
  const reply=enemyReply(s);
  const harm=friends(s.battle).reduce((n,u)=>n+Math.min(u.hp,reply.filter(e=>e.target===u.id).reduce((v,e)=>v+e.value,0)),0);
  const used=reply.reduce((n,e)=>n+e.blocked,0);
  return {harm,carry:Math.min(2,s.battle.front.guard-used)};
}
function resolveChoice(s,key,actorId,targetId){
  const b=s.battle,f=b.front,{actor,target}=frontActors(s,actorId,targetId);
  if(!actor||!target)return null;
  const initial=frontCard(s,key,actor.id,target.id);
  if(!initial||initial.blocked)return null;
  // The standing advance is offered only when it spends a screen or wins.
  if(key==='field' && ((!f.screen && initial.ground+f.ground<f.goal)||b.cards.hand.includes('rush')&&f.screen&&!initial.jams&&initial.ground+f.ground<f.goal))return null;
  const beforeGround=f.ground,before=forecast(s),priorScreen=f.screen,wasMarked=!!target.markedBy;
  if((key==='smoke'||key==='stores')&&priorScreen&&before.harm===0&&before.carry===2)return null;
  const oldHealth=new Map(friends(b).map(u=>[u.id,u.hp]));
  const follow=followUp(s,key,actor,target);
  let keys=[key];
  if(follow==='pin-first'){
    const pin=frontCard(s,'pin',actor.id,target.id);
    if(pin&&!pin.blocked && pin.cost+initial.cost<=f.orders && pin.damage<target.hp)keys=['pin','volley'];
  }else if(follow)keys.push(follow);
  const events=[],steps=[],played=[];let lead=actor.id,cost=0;
  for(const k of keys){
    if(!s.battle)break;
    const p=frontCard(s,k,lead,target.id);
    if(!p||p.blocked)break;
    if(k==='field'&&steps.length && p.ground<3)break;
    events.push(...playFront(s,k,lead,target.id));steps.push(k);played.push(p);
    cost+=p.cost-(p.refund||0);
    if(p.role)lead=k.slice(7);
  }
  const after=forecast(s),finish=!s.battle,ground=f.ground-beforeGround,blocked=Math.max(0,before.harm-after.harm);
  const damage=events.filter(e=>e.type==='shoot'||e.type==='pin').reduce((n,e)=>n+e.value,0);
  const ko=!target.hp,mark=!ko&&played.some(p=>p.tags.includes('Mark'))&&!!target.markedBy;
  const pin=!ko&&played.some(p=>p.tags.includes('Pin'));
  
  const draws=played.filter(p=>p.draw).length;
  const heal=friends(b).reduce((n,u)=>n+Math.max(0,u.hp-(oldHealth.get(u.id)??u.hp)),0);
  const cover=played.reduce((n,p)=>n+p.guard,0),screen=f.screen&&!priorScreen;
  const bankGuard=after.carry-before.carry;
  const deploy=played.some(p=>p.role),orders=played.reduce((n,p)=>n+(p.orders||0),0);
  const plate=played.some(p=>p.plate),triage=played.some(p=>p.triage),encore=played.some(p=>p.encore),attack=played.find(p=>p.math);
  const reserve=cover>0 && bankGuard>0;
  if(!finish&&!ground&&!damage&&!mark&&!pin&&!blocked&&!heal&&!screen&&!deploy&&!orders&&!draws&&!reserve&&!plate&&!encore&&!played.some(p=>p.abrade))return null;
  const foe=target.name;
  const results=[];
  const stripped=played.reduce((n,p)=>n+(p.abrade||0),0);
  if(stripped)results.push('Strip '+stripped+' Armor');
  if(finish)results.push('Win this fight');
  if(attack?.critical)results.push(attack.critical+' ×'+attack.multiplier);
  if(ko)results.push('KO '+foe);
  else if(damage)results.push('Hit '+foe+' for '+damage);
  if(ground)results.push('+'+ground+' Ground');
  if(played.some(p=>p.jams))results.push('Stop salvo');
  if(mark)results.push('Mark '+foe);
  if(pin&&!blocked)results.push('Pin '+foe);
  if(heal)results.push('Heal '+heal);
  if(triage)results.push('+1 order');
  if(encore)results.push('Bonus hand');
  if(plate)results.push('+1 Armor');
  if(blocked&&!finish)results.push('Save '+blocked+' HP');
  if(after.harm>before.harm&&!finish)results.push('Risk +'+(after.harm-before.harm)+' HP');
  if(played.some(p=>p.jump))results.push('Pass Mark');
  if(screen)results.push('Screen next advance');
  if(!blocked&&reserve)results.push('Bank '+bankGuard+' Guard');
  if(orders)results.push('+1 order');
  if(!results.length&&cover)results.push('+'+cover+' Guard');
  if(played.some(p=>p.refund!==undefined))results.push(draws?'Refund + draw':'Order refunded');
  else if(draws&&steps.length===1&&!ko)results.push('Draw 1');
  if(!results.length&&deploy)results.push('Add '+initial.name);
  const names=steps.map(k=>k==='field'?'Advance':cardInfo(s,k)?.name||k);
  // Personnel lookup normally uses reserves, which have been deployed by now.
  if(initial.role)names[0]=initial.name;
  return {key,math:attack?.math||'',name:attack?.critical?.includes('Sneak')?'Sneak strike':nameFor(key,steps,initial,{markedBy:wasMarked},finish),steps,ingredients:names.join(' + '),cost,refund:played.reduce((total,p)=>total+(p.refund||0),0),results,ground,damage,ko,prevented:blocked,heal,draws,orders,mark,pin,deploy,finish,events,actor:lead};
}

function trial(s){return clone({...s,undo:undefined});}
export function choices(s,actor,target){
  if(!s.battle?.front)return [];
  const result=[];
  for(const key of new Set([...s.battle.cards.hand,'field'])){
    const offer=resolveChoice(trial(s),key,actor,target);
    if(!offer)continue;
    if(key==='field' && result.some(p=>p.finish || p.steps.includes('rush') && p.cost<=offer.cost && p.ground>=offer.ground && p.prevented>=offer.prevented))continue;
    result.push(offer);
  }
  return result;
}
export function playChoice(s,key,actor,target){
  const offer=resolveChoice(trial(s),key,actor,target);
  if(!offer)throw Error('This play is no longer available.');
  const selected=frontActors(s,actor,target);
  let lead=selected.actor.id;
  const events=[];
  for(const step of offer.steps){
    events.push(...playFront(s,step,lead,selected.target.id));
    if(step.startsWith('person-'))lead=step.slice(7);
  }
  if(s.battle)s.battle.last=offer.name+' · '+offer.results.join(' · ');
  return events;
}
