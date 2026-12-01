// Replay the identical post-crossing save once for each genuinely offered doctrine.
import { STARTERS } from '../dist/js/content.mjs';
import { fresh } from './deck-policy.mjs';
import { pickHand, fightHand } from './hand-policy.mjs';
import { dispatchCards } from '../dist/js/cards.mjs';
import { startFront, playFront, endFront } from '../dist/js/front.mjs';
import { chooseFind } from '../dist/js/engine.mjs';
import { pack, unpack } from '../dist/js/storage.mjs';
const totals={};
for(let seed=1944;seed<1956;seed++)for(const kit of STARTERS)for(const style of ['chain','ground']){
 const crossing=fresh(seed,kit);dispatchCards(crossing,'road');startFront(crossing);
 if(fightHand(crossing,style)!=='win')continue;
 const checkpoint=pack(crossing);
 for(const route of ['depot','ridge'])for(const key of crossing.sites.road.award.choices){
   const s=unpack(checkpoint).state;
   chooseFind(s,'road',key);dispatchCards(s,route);startFront(s);
   const tally=totals[key]??={opportunities:0,usedInNextBattle:0,triggers:0,wins:0};tally.opportunities++;
   if(key==='flyingcolumn'){
     const hand=s.battle.cards.hand;
     tally.pairedOpeners=(tally.pairedOpeners||0)+Number(hand.includes('rush')&&hand.some(c=>c==='smoke'||c==='stores'));
   }
   let actor,uses=0;
   for(let i=0;s.battle&&i<150;i++){
     const action=pickHand(s,style,actor);
     if(!action){endFront(s);continue;}
     const p=action.p;
     if(p.counter||p.jump||p.refund!==undefined)uses++;
     playFront(s,action.k,p.actor,p.target);if(p.role)actor=action.k.slice(7);
   }
   if(s.battle)throw Error('Encounter stalled');
   tally.triggers+=uses;tally.usedInNextBattle+=Number(uses>0);tally.wins+=Number(s.report.result==='win');
 }
}
console.log(JSON.stringify(totals,null,2));
