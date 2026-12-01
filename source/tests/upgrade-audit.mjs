// Replay the exact same post-depot/ridge save with the free card and its paid alternative.
import { nextLegend } from '../dist/js/content.mjs';
import { friends, ready, regroup, chooseFind } from '../dist/js/engine.mjs';
import { dispatchCards } from '../dist/js/cards.mjs';
import { startFront } from '../dist/js/front.mjs';
import { pack, unpack } from '../dist/js/storage.mjs';
import { fresh } from './deck-policy.mjs';
import { fightPlays } from './play-policy.mjs';
const results={};
for(let seed=1944;seed<1956;seed++){
 const opening=fresh(seed,'boots');dispatchCards(opening,'road');startFront(opening);fightPlays(opening,'ground');
 const road=pack(opening);
 for(const doctrine of opening.sites.road.award.choices)for(const destination of ['depot','ridge']){
   const base=unpack(road).state;chooseFind(base,'road',doctrine);dispatchCards(base,destination);startFront(base);
   if(fightPlays(base,'ground')!=='win')continue;
   const save=pack(base),legend=nextLegend(base),offer=base.sites[destination].award.choices;
   if(!offer.includes(legend))throw Error('Missing upgrade option');
   for(const option of [offer[0],legend]){
     const s=unpack(save).state;chooseFind(s,destination,option);
     const name=legend+(option===legend?' upgraded':' free');
     const t=results[name]??={runs:0,wins:0,taps:0,critPlays:0,bonusHands:0};
     t.runs++;
     const trace={plays:0,ends:0,byName:{},pairs:0,critPlays:0,bonusHands:0};
     for(const id of ['road','battery']){
       if(!ready(s).length)regroup(s);dispatchCards(s,id);startFront(s);
       if(fightPlays(s,'chain',trace)!=='win')break;
     }
     t.wins+=Number(s.won);t.taps+=trace.plays+trace.ends;t.critPlays+=trace.critPlays;t.bonusHands+=trace.bonusHands;
   }
 }
}
console.log(JSON.stringify(results));
