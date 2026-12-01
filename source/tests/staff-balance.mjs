// Paired counterfactual: the same first camp and RNG for every loadout.
// Only the first officer/gear offers are controlled. Later drafts use the live offers.
import {newCompany,companyCopy,playCompanyCard,companyReward,companyPreview} from '../dist/js/company.mjs';
import {LEADERS,PERSONAL_GEAR} from '../dist/js/companycrew.mjs';
import {pickCard,pickReward} from './company-policy.mjs';
const samples=48,totals={};
for(let i=0;i<samples;i++){
  const first=newCompany(i*7919+13,'line',true);
  while(first.phase==='fight')playCompanyCard(first,pickCard(first,'pairs'));
  for(const leader of Object.keys(LEADERS))for(const gear of Object.keys(PERSONAL_GEAR)){
    const s=companyCopy(first),key=leader+'/'+gear,log=totals[key]??={depth:[],uses:0,spent:0};
    while(s.phase!=='lost'&&s.cleared<60){
      if(s.phase==='fight'){
        const id=pickCard(s,'pairs'),fx=companyPreview(s,id);
        log.spent+=fx.ammoSpent;if(id===LEADERS[leader].signature)log.uses++;
        playCompanyCard(s,id);continue;
      }
      let id;
      if(s.cleared===1||s.cleared===2){
        id=s.cleared===1?leader:gear;s.offers=[{id,cost:0},{id:'recruits',cost:0}];
      }else{
        const eligible=s.offers.filter(o=>!Object.hasOwn(LEADERS,o.id)&&!Object.hasOwn(PERSONAL_GEAR,o.id));
        id=pickReward({...s,offers:eligible},'pairs');
      }
      companyReward(s,id,leader);
    }
    if(s.phase!=='lost')throw Error('Run hit the audit limit');
    log.depth.push(s.cleared);
  }
}
for(const [key,x] of Object.entries(totals)){
  x.depth.sort((a,b)=>a-b);
  console.log(key,JSON.stringify({runs:x.depth.length,median:(x.depth[23]+x.depth[24])/2,min:x.depth[0],max:x.depth.at(-1),signatures:+(x.uses/samples).toFixed(1),ammoSpent:+(x.spent/samples).toFixed(1)}));
}
