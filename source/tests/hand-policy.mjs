import { STARTERS } from '../dist/js/content.mjs';
import { chooseFind, enemies, friends, ready, regroup } from '../dist/js/engine.mjs';
import { dispatchCards, dispatchWave } from '../dist/js/cards.mjs';
import { draftWave } from '../dist/js/expedition.mjs';
import { frontCard,frontIntent,frontActors,startFront,playFront,endFront } from '../dist/js/front.mjs';
import { fresh } from './deck-policy.mjs';
export function pickHand(s,style='chain',actorId){
  const b=s.battle,f=b.front;const {actor,target}=frontActors(s,actorId);
  const risk=enemies(b).reduce((n,e)=>n+frontIntent(s,e).value,0)-f.guard;
  let best=null;
  for(const k of new Set([...b.cards.hand,'field'])){
    const p=frontCard(s,k,actor.id,target.id);
    if(!p||p.blocked)continue;
    const ko=p.damage>=target.hp?1:0;
    let score=p.ground*(style==='ground'?4:1.75)+p.damage*1.8+ko*6+(p.ground+f.ground>=f.goal?40:0);
    score+=Math.min(Math.max(risk,0),p.guard)*1.3+Number(p.tags.includes('Screen')&&!f.screen)*2.5;
    score+=Number(p.tags.includes('Mark')&&!target.markedBy)*2.5+Number(p.tags.includes('Pin')&&!target.pinned)*frontIntent(s,target).value*1.5;
    score+=(p.heal||0)+p.draw*2+(p.orders||0)*4+(p.role?15:0)-p.cost*.2;
    if(!best||score>best.score)best={k,p,score};
  }
  return best;
}
export function fightHand(s,style,record){
  let actor;
  for(let i=0;s.battle&&i<150;i++){
    const a=pickHand(s,style,actor);
    if(a){
      const b=s.battle;playFront(s,a.k,a.p.actor,a.p.target);if(a.p.role)actor=a.k.slice(7);
      if(!friends(b).some(u=>u.id===actor))actor=undefined;
      if(record){record.plays++;if(a.p.tags.some(t=>t.startsWith('Use'))||a.k==='volley'&&b.units.find(e=>e.id===a.p.target)?.pinned)record.combos++;}
    }else endFront(s);
  }
  if(s.battle)throw Error('Encounter exceeded limit.');
  return s.report.result;
}
export function handRun(seed,kit,style,branch,waves=0){
  const s=fresh(seed,kit),log=[],record={plays:0,combos:0};
  for(const id of ['road',branch,'road','battery']){
    if(!ready(s).length)regroup(s);dispatchCards(s,id);startFront(s);
    const result=s.battle?fightHand(s,style,record):s.report.result;
    log.push({id,result,turn:s.report.turn});
    if(result!=='win')break;
    const a=s.sites[id].award;if(a&&!a.chosen)chooseFind(s,id,a.choices[0]);
  }
  const won=s.won;
  for(let i=0;i<waves&&s.won&&!s.run.ended&&ready(s).length;i++){
    dispatchWave(s);startFront(s);if(fightHand(s,style,record)!=='win')break;draftWave(s,s.run.offer[0]);
  }
  return {s,won,log,record};
}
