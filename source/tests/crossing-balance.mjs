// Force each opening on each seed, then use the same visible-hand policy and reward choices.
import {newCompany, companyCopy, playCompanyCard, companyReward} from '../dist/js/company.mjs';
import {pickCard,pickReward,recipientFor} from './company-policy.mjs';
const totals={assaultFarther:0,escortFarther:0,tied:0,companies:0,ended:0,assaultClears:0,escortClears:0,rounds:0,liveForks:0,expired:0,overflow:0};
const depths={assault:[],escort:[]};
function exits(s){
  const results=new Set();
  for(const card of s.hand){
    const t=companyCopy(s);playCompanyCard(t,card);
    if(t.phase==='draft'){results.add(t.route.result.method);continue;}
    for(const next of t.hand){
      const u=companyCopy(t);playCompanyCard(u,next);
      if(u.phase==='draft')results.add(u.route.result.method);
    }
  }
  return results;
}
for(let i=0;i<120;i++){
  const outcome={};
  for(const method of ['assault','escort']){
    const s=newCompany(i*7919+13,'line',true);
    playCompanyCard(s,'scout');playCompanyCard(s,method==='assault'?'rifles':'guard');
    while(s.phase!=='lost'&&s.cardsPlayed<1500){
      if(s.phase==='draft'){
        const win=s.route.result;totals[win.method+'Clears']++;if(win.credits)totals.overflow++;
        const o=pickReward(s,'pairs');companyReward(s,o,recipientFor(s,o));
      }else{
        if(s.orders===2){totals.rounds++;if(exits(s).size===2)totals.liveForks++;if(s.round===s.route.window+1)totals.expired++;}
        playCompanyCard(s,pickCard(s,'pairs'));
      }
    }
    totals.companies++;if(s.phase==='lost')totals.ended++;
    depths[method].push(s.cleared);outcome[method]=s.cleared;
  }
  totals[outcome.assault===outcome.escort?'tied':outcome.assault>outcome.escort?'assaultFarther':'escortFarther']++;
}
console.log(JSON.stringify({totals,medians:Object.fromEntries(Object.entries(depths).map(([k,x])=>[k,x.sort((a,b)=>a-b)[x.length/2]]))},null,2));
