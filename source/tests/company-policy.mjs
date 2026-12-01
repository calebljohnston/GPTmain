import { companyCopy, playCompanyCard, companyPreview, companyReward, newCompany, attackIntent, COMPANY_CARDS } from '../dist/js/company.mjs';

export function recipientFor(s,id){return s.staff?.roster.find(p=>!p.gear)?.id||s.staff?.roster[0]?.id;}
export function pickCard(s,policy){
  if(policy==='left')return s.hand[0];
  if(policy==='damage')return s.hand.reduce((a,b)=>companyPreview(s,b).damage>companyPreview(s,a).damage?b:a);
  function score(t){
    const hp=t.phase==='draft'?0:t.enemy.hp;
    return (t.phase==='lost'?-500:0)+(t.phase==='draft'?12:0)-hp+2.7*t.troops+
      .65*t.grit+(t.mark?1.4:0)+(t.echo?3:0)+.55*Math.min(t.guard,attackIntent(t))+.3*t.carry;
  }
  let best=s.hand[0],value=-Infinity;
  for(const id of s.hand){
    const t=companyCopy(s);playCompanyCard(t,id);let v=score(t);
    // Look ahead only within the visible hand; the policy never selects against a hidden future draw.
    if(s.orders===2&&t.phase==='fight'){
      v=Math.max(...t.hand.map(next=>{const u=companyCopy(t);playCompanyCard(u,next);return score(u);}));
    }
    if(v>value){value=v;best=id;}
  }
  return best;
}
export function pickReward(s,policy){
  if(policy==='left')return s.offers[0].id;
  if(s.troops<=(policy==='pairs'?13:11))return 'recruits';
  const pref=['ward','vale','pike','lens','satchel','dial','lucky','ace','vanguard','repeat','ambush','carbine','halftrack','runner','repris','corporal','wire','corps','counter','rifles','scout'];
  return pref.find(id=>s.offers.some(o=>o.id===id&&o.cost<=s.scrip))||s.offers[0].id;
}
export function simulateCompany(seed,policy,tutorial=false){
  const s=newCompany(seed,'line',tutorial),history=[],stats={};
  for(let i=0;i<3500&&s.phase!=='lost'&&s.cleared<80;i++){
    if(s.phase==='draft'){const id=pickReward(s,policy);history.push([s.cleared,s.troops,id]);companyReward(s,id,recipientFor(s,id));}
    else{const id=pickCard(s,policy);stats[id]=(stats[id]||0)+1;playCompanyCard(s,id);}
  }
  return {s,history,stats};
}
