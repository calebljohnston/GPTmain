// Compare purchases on identical campaign seeds with one formation and one combat policy.
import {freshHQ,start,preview,buy,buyReason} from './rules.mjs';
import {plans,simulate,purchaseStyles} from './playtest.mjs';

const count=Number(process.argv[2]||160),offset=Number(process.argv[3]||0),turnSamples=[],shopSamples=[];
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor((values.length-1)/2)];
function outcome(p){
  const common=[p.endTroops,p.side,p.officer,p.earnsContract];
  if(p.win||p.defeat)return JSON.stringify([p.win?'win':'loss',...common]);
  return JSON.stringify(['battle',...common,p.def,p.endGround,p.squad,p.gear,p.bank,p.extra,p.assists.map(a=>a.id)]);
}
function handOptions(r){
  const sequences=plans(r);
  return {sequences:sequences.length-1,states:new Set(sequences.map(p=>outcome(preview(r,p)))).size};
}
function build(r){
  return [r.deck.slice().sort().join(','),Object.entries(r.rank).sort().join('|'),Object.entries(r.field.mods).sort().join('|'),(r.field.support||[]).slice().sort().join('|')].join('/');
}
// Group basket orders that leave exactly the same deck, rank, selected gear, supply and next draw.
function shopOptions(r){
  const seen=new Set(),baskets=new Set();
  function visit(state){
    const key=[build(state),state.supply,state.troops,state.priority,state.contract].join(':');
    const visited=key+'/'+state.offers.map(o=>Number(!!o.sold)).join('');
    if(seen.has(visited))return;
    seen.add(visited);baskets.add(key);
    for(const [i,o] of state.offers.entries()){
      if(buyReason(state,i))continue;
      const removals=o.kind==='trim'?[...new Set(state.deck)]:[undefined];
      for(const id of removals){
        const swaps=o.kind==='card'?[undefined,...new Set(state.deck.filter(k=>k!==o.id))]:[undefined];
        for(const swap of swaps){
          const next=structuredClone(state);if(buy(next,i,id,swap))visit(next);
        }
      }
    }
  }
  visit(r);return baskets.size;
}
const totals=Object.fromEntries(purchaseStyles.map(s=>[s,{wins:0,cleared:0}]));
const paired={personnelOnly:0,recoveryOnly:0,both:0,neither:0};
const decks=new Set();let differentWinners=0,minOnly=0,example;
for(let i=0;i<count;i++){
  const seed=Math.imul(i+1313+offset,0x9e3779b1)>>>0;
  const outcomes=[];
  for(const store of purchaseStyles){
    const observe=store==='specialize'&&i<24?(r)=>{
      if(r.phase==='battle')turnSamples.push(handOptions(r));
      if(r.phase==='shop'&&r.step===0)shopSamples.push(shopOptions(r));
    }:null;
    const run=simulate(freshHQ(),seed,'adaptive',0,'adaptive','rifle',store,observe);
    totals[store].wins+=Number(run.won===10);totals[store].cleared+=run.won;
    decks.add(build(run.r));outcomes.push(run.won);
  }
  const personnelWin=outcomes[purchaseStyles.indexOf('personnel')]===10,recoveryWin=outcomes[purchaseStyles.indexOf('sustain')]===10;
  paired[personnelWin?(recoveryWin?'both':'personnelOnly'):(recoveryWin?'recoveryOnly':'neither')]++;
  if(outcomes.some(x=>x===10)&&outcomes.some(x=>x<10)){differentWinners++;if(!example)example={seed,outcomes};}
  if(outcomes.filter(x=>x===10).length===1)minOnly++;
}
const opening=handOptions(start(freshHQ(),0,77));
console.log(JSON.stringify({seeds:count,offset,paired,styles:purchaseStyles,opening,hands:turnSamples.length,medianSequences:median(turnSamples.map(x=>x.sequences)),medianStates:median(turnSamples.map(x=>x.states)),firstShopBaskets:median(shopSamples),distinctFinalBuilds:decks.size,sameSeedChangedWin:differentWinners,onlyOneShopStrategyWon:minOnly,example,totals},null,2));
