import { STARTERS } from '../dist/js/content.mjs';
import { fresh } from './deck-policy.mjs';
import { fightPlays } from './play-policy.mjs';
import { chooseFind, ready, regroup } from '../dist/js/engine.mjs';
import { dispatchCards } from '../dist/js/cards.mjs';
import { startFront } from '../dist/js/front.mjs';
const counts={runs:0,wins:0,battles:0,firstHandRoadWins:0,plays:0,pairs:0,ends:0,byName:{}};
for(let seed=1944;seed<1956;seed++)for(const kit of STARTERS)for(const route of ['depot','ridge'])for(const style of ['chain','ground']){
  counts.runs++;const s=fresh(seed,kit);
  for(const id of ['road',route,'road','battery']){
    if(!ready(s).length)regroup(s);
    dispatchCards(s,id);startFront(s);counts.battles++;
    const won=fightPlays(s,style,counts)==='win';
    if(id==='road'&&s.run.stage===1&&won&&s.report.turn===1)counts.firstHandRoadWins++;
    if(!won)break;
    const award=s.sites[id].award;
    if(award&&!award.chosen)chooseFind(s,id,award.choices[0]);
  }
  counts.wins+=Number(s.won);
}
console.log(JSON.stringify(counts));
