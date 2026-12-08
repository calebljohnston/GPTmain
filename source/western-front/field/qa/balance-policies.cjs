// Run against this release or pass an earlier release's field directory, e.g.
// node qa/balance-policies.cjs 256 ../old-field safe
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const count = Number(process.argv[2] || 128);
const dir = path.resolve(process.argv[3] || path.join(__dirname, '..'));
const routes = process.argv[4] || 'safe';
assert.ok(Number.isInteger(count) && count>0, 'Specify a positive number of seeds.');
assert.ok(['safe','patrol'].includes(routes), 'Choose safe or patrol routes.');
const E = require(path.join(dir, 'field-engine.js'));
const policies = ['fire', 'high', 'low', 'attentive'];
const act = (s,type,params={}) => assert.ok(E.act(s,{type,...params}),type+' during '+s.phase+'/'+s.battleStep);
function score(s) {
  const p=E.preview(s),target=s.squad[p.targetIndex],lead=s.squad[s.actor];
  const heal=Math.min(lead.maxHp-lead.hp,p.heal);
  const targetHealth=target.hp+(target===lead?heal:0)-p.hurt;
  const captured=p.attack>=s.enemy.hp || p.objective?.complete;
  return Math.min(s.enemy.hp,p.attack)*.65 + Number(captured)*8
    + (p.objective?.progress || 0)*2 - Math.min(p.hurt,target.maxHp)*2
    + heal*2 - Number(targetHealth<=0)*25;
}
// Evaluate the six equally likely faces of a single replacement, retaining the
// other four dice. Only the face table and current on-screen preview are used.
function attentive(s) {
  let best=score(s)+.35,choice=[];
  for(const [i,die] of s.hand.entries()) {
    const physical=s.bag.find(d=>d.id===die.id);
    const hand=s.hand.map(d=>({...d,held:true,kept:true}));
    const next={...s,hand,orders:s.orders-1,rerolls:s.rerolls+1};
    let sum=0;
    for(let pip=1;pip<=6;pip++){
      hand[i]={...die,value:pip,level:physical.levels[pip-1],held:false,kept:false};
      sum+=score(next);
    }
    if(sum/6>best){choice=[die.id];best=sum/6;}
  }
  // Also consider a high-pip chase and a defense-first reroll. These use fixed
  // independent samples so the decision cannot depend on the campaign RNG.
  const weapon=s.kitRoll.find(d=>d.type==='weapon')?.value;
  const bell=s.route.fort?Math.max(...s.enemy.dice):0;
  const fields=[
    s.hand.filter(d=>d.value<=3),
    s.hand.filter(d=>d.value>2 && d.value!==weapon && d.value!==bell),
    s.hand.filter(d=>d.value!==weapon && d.value!==bell)
  ];
  const seen=new Set();
  for(const candidates of fields){
    const ids=candidates.map(d=>d.id);
    if(ids.length<2 || seen.has(ids.join(',')))continue;
    seen.add(ids.join(','));
    let sum=0;
    const samples=24;
    for(let j=0;j<samples;j++){
      const sample={...s,rng:Math.imul(j+1,2246822519)>>>0,
        enemy:{...s.enemy,dice:[...s.enemy.dice]},
        hand:s.hand.map(d=>({...d,held:!ids.includes(d.id)}))};
      act(sample,'reroll');
      sum+=score(sample);
    }
    if(sum/samples>best){best=sum/samples;choice=ids;}
  }
  return choice;
}
function fight(s,policy) {
  let turns=0;
  do {
    act(s,'roll-gear');
    act(s,'roll-attack');
    while(s.orders && policy!=='fire'){
      let replace;
      if(policy==='high') replace=s.hand.filter(d=>d.value<=3).map(d=>d.id);
      else if(policy==='low') replace=s.hand.filter(d=>d.value>=4).map(d=>d.id);
      else replace=attentive(s);
      if(!replace.length)break;
      for(const d of s.hand)if(d.held===replace.includes(d.id))act(s,'hold',{id:d.id});
      act(s,'reroll');
    }
    act(s,'commit');
    if(++turns>40)throw Error('Encounter stalled');
  }while(s.battleOutcome==='continue');
  const won=s.battleOutcome==='secured';
  act(s,won?'claim-position':'end-battle');
  return {won,turns};
}
function route(s) {
  const key=r=>r.objective?.kind==='event'?(routes==='safe'?-10:10):r.risk;
  return [...s.routes].sort((a,b)=>key(a)-key(b))[0];
}
function camp(s){
  const rewards=E.rewards(s);
  if(rewards.length)act(s,'reward',{id:rewards[0].id,index:s.actor});
  const spare=E.recoveredWeapon(s);
  if(spare)act(s,'salvage-weapon',{id:spare});
  const recruit=s.offers.find(o=>o.kind==='recruit'&&o.cost<=s.coins);
  if(s.squad.length===1 && recruit)act(s,'buy',{id:recruit.id});
  if(E.hasShop(s)&&s.coins>=E.restCost(s)&&s.squad.some(m=>m.hp>0&&m.hp<m.maxHp))act(s,'rest');
  act(s,'leave');
}
function stats(){return {runs:0,clears:0,beach:0,boss:0,battles:0,wins:0,oneShot:0,turns:0};}
function record(row,result){
  ++row.battles;row.wins+=Number(result.won);row.turns+=result.turns;
  if(result.won&&result.turns===1)++row.oneShot;
}
const campaign=Object.fromEntries(policies.map(p=>[p,stats()]));
const paired=Object.fromEntries(policies.map(p=>[p,{battles:0,wins:0,oneShot:0,turns:0}]));
for(let i=0;i<count;i++){
  const seed=Math.imul(i+1,2654435761)>>>0;
  const lead=['char-lane','char-ortiz'][i%2],gun=['w-carbine','w-garand'][Math.floor(i/2)%2];
  for(const policy of policies){
    const s=E.newRun(seed,{},lead,gun,{basicLanding:true}),row=campaign[policy];
    ++row.runs;
    while(s.phase!=='over' && s.sector===1){
      if(s.phase==='route'){act(s,'enter',{id:route(s).id});}
      else if(s.phase==='event'){
        const options=s.objective.choices.filter(c=>!c.cost).sort((a,b)=>(b.reward||0)-(a.reward||0));
        act(s,'event',{id:options[0].id});
      }else if(s.phase==='camp')camp(s);
      else if(s.phase==='battle'){
        const beach=s.depth===0,boss=s.route.fort;
        if(boss)++row.boss;
        // Same actual encounter, random stream, HP, squad, upgrades and kit
        // before anyone sees their gear. Replay all policies from this snapshot.
        if(policy==='attentive'&&!beach){
          for(const other of policies.filter(p=>p!=='attentive'))record(paired[other],fight(structuredClone(s),other));
        }
        const result=fight(s,policy);record(row,result);
        if(policy==='attentive'&&!beach)record(paired[policy],result);
        if(beach&&result.won)++row.beach;
      }else throw Error(s.phase);
    }
    row.clears+=Number(s.sector>1);
    if(process.env.TRACE_SEEDS)console.error(JSON.stringify({seed,lead,gun,policy,depth:s.depth,cleared:s.sector>1}));
  }
}
console.log(JSON.stringify({count,routes,campaign,paired},null,2));
