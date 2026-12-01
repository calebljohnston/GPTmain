// Twelve seeds × three kits × two route choices × two fixed decision policies.
// Stop at the first loss. Each policy takes the first draft and uses no redraws or holds.
import { STARTERS } from '../dist/js/content.mjs';
import { chooseFind, enemies, friends, ready, regroup, shot } from '../dist/js/engine.mjs';
import { dispatchCards, endCardTurn, FIND_CARD, hasCardTarget, playCard } from '../dist/js/cards.mjs';
import { fresh, choosePlay } from './deck-policy.mjs';

const totals={
  campaigns:0, wins:0, battles:0, enemyPhases:0, plays:0, phasesWithUnusableAP:0,
  subsequentDrafts:0, inOpeningHand:0, unseenAllBattle:0,
  ridgeVisits:0, firstTurnRidgeWins:0, watchedFirstTurnRidgeWins:0
};
function play(s,style,packed){
  const b=s.battle, ridge=b.id==='ridge';
  if(ridge)totals.ridgeVisits++;
  let seen=b.cards.hand.includes(packed), watchedFinish=false;
  if(packed){totals.subsequentDrafts++;if(seen)totals.inOpeningHand++;}
  for(let turnActions=0;s.battle && turnActions<150;turnActions++){
    if(b.cards.hand.includes(packed))seen=true;
    const action=choosePlay(s,style);
    if(action){
      const goal=s.sites[b.id].goal;
      watchedFinish=ridge && b.turn===1 && action.p===goal && ['field','rush'].includes(action.key)
        && enemies(b).some(e=>!e.pinned && shot(s,e,{p:goal}).ok);
      playCard(s,action.actor,action.key,action.p);
      totals.plays++;
    }else{
      const team=friends(b), keys=new Set(['field',...b.cards.hand]);
      if(team.some(u=>u.ap) && !team.some(u=>[...keys].some(k=>hasCardTarget(s,u.id,k))))totals.phasesWithUnusableAP++;
      endCardTurn(s);
      totals.enemyPhases++;
    }
  }
  if(s.battle)throw Error('Decision policy exceeded the encounter limit.');
  if(packed && !seen)totals.unseenAllBattle++;
  if(ridge && s.report.turn===1 && s.report.result==='win'){
    totals.firstTurnRidgeWins++;
    if(watchedFinish)totals.watchedFirstTurnRidgeWins++;
  }
  totals.battles++;
}
function campaign(seed,kit,style,branch){
  const s=fresh(seed,kit);
  let packed=null;
  for(const id of ['road',branch,'road','battery']){
    if(!ready(s).length)regroup(s);
    dispatchCards(s,id);
    if(!s.battle)continue;
    play(s,style,packed);
    if(s.report.result!=='win')break;
    const award=s.sites[id].award;
    packed=null;
    if(award && !award.chosen){
      chooseFind(s,id,award.choices[0]);
      packed=FIND_CARD[award.chosen];
    }
  }
  totals.campaigns++;totals.wins+=Number(s.won);
}
for(let seed=1944;seed<1956;seed++){
  for(const kit of STARTERS){
    for(const style of ['combined','objective']){
      for(const route of ['depot','ridge'])campaign(seed,kit,style,route);
    }
  }
}
console.log(JSON.stringify(totals,null,2));
