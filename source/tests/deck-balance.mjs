import { STARTERS } from '../dist/js/content.mjs';
import { runCards } from './deck-policy.mjs';
const totals=[];
for(const style of ['combined','objective']){
  for(const starter of STARTERS){
    let wins=0,cleared=0,turns=0,encounters=0,losses=0;
    for(let seed=1944;seed<1956;seed++){
      const {s,missions}=runCards(seed,starter,style);
      wins+=Number(s.won);cleared+=missions.filter(m=>m.result==='win').length;
      turns+=missions.reduce((n,m)=>n+m.turn,0);encounters+=missions.length;losses+=s.roster.filter(u=>u.status!=='ready').length;
    }
    totals.push({style,starter,wins,runs:12,encounters,cleared,meanTurns:+(turns/encounters).toFixed(2),unavailableAtEnd:losses});
  }
}
console.log(JSON.stringify(totals,null,2));
