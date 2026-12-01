import { distance, STARTERS, clone } from '../dist/js/content.mjs';
import { newCampaign, ready, friends, enemies, unitAt, reachable, shot, loadout, chooseFind, regroup } from '../dist/js/engine.mjs';
import { commission, newOpposition, draftWave } from '../dist/js/expedition.mjs';
import { dispatchCards, cardPreview, playCard, endCardTurn, dispatchWave } from '../dist/js/cards.mjs';

export function fresh(seed=1944,starter='shove'){
  const s=newCampaign(seed);commission(s);newOpposition(s);loadout(s,starter);return s;
}
function goalFor(s,u) {
  const b=s.battle,site=s.sites[b.id];
  if(b.carrier===u.id)return 56+(u.p%8);
  return b.id==='depot'&&!b.defend?b.crate:site.goal;
}
export function choosePlay(s,style='combined'){
  const b=s.battle, team=friends(b), hostiles=enemies(b);
  let best=null;
  const add=(n,u,k,p)=>{if(n>(best?.score||.01) && cardPreview(s,u.id,k,p).ok)best={score:n,actor:u.id,key:k,p};};
  const damageAt=(p)=>hostiles.filter(e=>!e.pinned).reduce((n,e)=>n+(shot(s,e,{p}).damage||0),0);
  for(const k of [...new Set([...b.cards.hand,'field'])]){
    if(k.startsWith('person-')){
      for(let p=32;p<64;p++)add(65-distance(p,s.sites[b.id].goal)*.4-damageAt(p)*2,team[0],k,p);
      continue;
    }
    for(const u of team){
      const goal=goalFor(s,u), d=distance(u.p,goal);
      if(k==='rally'){if(!u.ap)add(29,u,k,u.p);continue;}
      if(!u.ap)continue;
      if(k==='dressing'){for(const a of team)if(a.hp<=3)add(44-a.hp,u,k,a.p);continue;}
      if(k==='field' && u.fieldUsed)continue;
      if(['field','volley','snapfire','pin','spot'].includes(k))for(const e of hostiles){
        const a=cardPreview(s,u.id,k,e.p);
        if(!a.ok)continue;
        if(k==='spot'){
          if(team.some(v=>v!==u && v.ap && shot(s,v,e).ok))add(31,u,k,e.p);
        }else{
          const ko=a.damage>=e.hp, dodge= k==='pin' && team.some(v=>shot(s,e,v).ok);
          add((ko?55:18)+(dodge?15:0)+a.damage*2+(k==='snapfire'&&u.ap===2?6:0)-e.hp*.4+(style==='objective'?-6:0),u,k,e.p);
        }
      }
      if(k==='field'||k==='rush'){
        for(const p of reachable(s,u,k==='rush'?2:0).keys()){
          const dist=distance(p,goal),gain=d-dist;
          if(gain<=0)continue;
          const special=p===goal && (b.id==='ridge'||u.id===b.carrier||b.id==='depot');
          const objective=p===goal && !b.defend && !b.armed;
          const canFire=hostiles.some(e=>shot(s,{...u,p},e).ok);
          const score=(special?95:0)+(objective?32:0)+gain*4+(canFire&&u.ap===2?6:0)+ (k==='rush'?1:0)-damageAt(p)*(style==='objective'?.4:2.6)+(style==='objective'?8:0);
          add(score,u,k,p);
        }
      }
      if(k==='brace' && damageAt(u.p)>0)add(9,u,k,u.p);
      if(k==='smoke'||k==='stores')for(const a of team)if(damageAt(a.p)>=a.hp||b.armed===a.id&&damageAt(a.p)>0)add(38,u,k,a.p);
    }
  }
  return best;
}
export function fightCards(s,style='combined',trace=null){
  let guards=0;
  while(s.battle && guards++<150){
    const move=choosePlay(s,style);
    if(move){trace?.push(move);playCard(s,move.actor,move.key,move.p);}
    else {trace?.push({end:true});endCardTurn(s);}
  }
  if(s.battle)throw Error('Policy turn limit');
  return s.report.result;
}
export function runCards(seed,starter,style,ceiling=0){
  const s=fresh(seed,starter),missions=[];
  for(const id of ['road','depot','road','battery']){
    if(!ready(s).length)regroup(s);
    dispatchCards(s,id);const result=s.battle?fightCards(s,style):s.report.result;
    missions.push({id,result,turn:s.report.turn});
    if(result!=='win')break;
    const a=s.sites[id].award;if(a&&!a.chosen)chooseFind(s,id,a.choices[0]);
  }
  let waves=0;
  while(s.won&&!s.run.ended&&waves<ceiling &&ready(s).length){
    dispatchWave(s);if(fightCards(s,style)!=='win')break;
    draftWave(s,s.run.offer[0]);waves++;
  }
  return {s,missions,waves};
}
