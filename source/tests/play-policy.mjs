import { choices, playChoice } from '../dist/js/plays.mjs';
import { endFront } from '../dist/js/front.mjs';

export function pickPlay(s,style,actor){
  const offered=choices(s,actor);
  const value=p=>Number(p.finish)*100+(style==='ground'?4.5:1.7)*p.ground+
    (style==='ground'?.8:1.8)*p.damage+Number(p.ko)*4+p.prevented*2+
    Number(p.deploy)*4+Number(p.mark)+p.heal*1.6+p.draws*.65+p.orders*2-p.cost*.9;
  return offered.sort((a,b)=>value(b)-value(a))[0];
}
export function fightPlays(s,style,record){
  let actor;
  for(let n=0;s.battle&&n<90;n++){
    const pick=pickPlay(s,style,actor);
    if(!pick){if(record&&s.battle.front.encore)record.bonusHands=(record.bonusHands||0)+1;endFront(s);if(record)record.ends++;continue;}
    const b=s.battle;playChoice(s,pick.key,actor);actor=pick.actor;
    if(record){
      record.plays++;record.byName[pick.name]=(record.byName[pick.name]||0)+1;
      if(pick.steps.length>1)record.pairs++;
      if(pick.math.includes('×'))record.critPlays=(record.critPlays||0)+1;
    }
    if(!b.units.some(u=>u.id===actor&&u.hp))actor=undefined;
  }
  if(s.battle)throw Error('Stalled hand');
  return s.report.result;
}
