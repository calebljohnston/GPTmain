import { STARTERS } from '../dist/js/content.mjs';
import { handRun } from './hand-policy.mjs';
const totals={runs:0,wins:0,battles:0,hands:0,plays:0,comboPlays:0,firstHandWins:0,openers:0};
for(let seed=1944;seed<1956;seed++)for(const kit of STARTERS)for(const style of ['chain','ground'])for(const route of ['depot','ridge']){
  const r=handRun(seed,kit,style,route);
  totals.runs++;totals.wins+=Number(r.won);totals.plays+=r.record.plays;totals.comboPlays+=r.record.combos;
  totals.battles+=r.log.length;totals.hands+=r.log.reduce((n,l)=>n+l.turn,0);
  totals.firstHandWins+=r.log.filter(l=>l.result==='win'&&l.turn===1).length;
  totals.openers+=Number(r.log[0].result==='win'&&r.log[0].turn===1);
}
console.log(JSON.stringify(totals));
