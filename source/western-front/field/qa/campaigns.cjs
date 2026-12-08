/* Seeded black-box balance probe. Run in Node with no dependencies. */
'use strict';
const {nextBattleAction}=require('./battle-action.cjs');
const assert = require('node:assert/strict');
const engine = require('../field-engine.js');
const catalog = require('../field-catalog.js');

const median = values => percentile(values, .5);
function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * p)] ?? 0;
}
function metrics() { return { claims: 0, visits: 0, commits: 0, rerolls: 0, encounters: 0, buys: 0, upgraded: 0, recruits: 0, rests: 0, issues: 0, equips: 0, nearChoices: 0, rewardedRerolls: 0, weakRerolls: 0, adverseRerolls: 0, distinct: new Set(), formations: new Set(), purchases: new Set() }; }
function act(s, type, data = {}) { return engine.act(s, {type, ...data}); }
function strength(s,p) {
  const target = s.squad[p.targetIndex];
  const capture = p.attack >= s.enemy.hp || p.objective?.complete;
  const progress = p.objective ? p.objective.progress - s.objective.progress : 0;
  return Math.min(p.attack,s.enemy.hp) - p.hurt * 2.8 + (capture ? 8 : 0)
    + progress*1.3 + Math.min(p.heal,s.squad[s.actor].maxHp-s.squad[s.actor].hp)
    + p.carryGuard*.25 + p.nextOrders*.7 + p.coins*.65 - (target.hp <= p.hurt ? 14 : 0);
}
function chooseHolds(s, style) {
  const counts = [0,0,0,0,0,0,0];
  for (const die of s.hand) counts[die.value]++;
  const keep = die => style === 'risky' ? counts[die.value] >= 2 || die.value >= 5 : counts[die.value] >= 2 || die.level > 0 || die.value >= 4;
  for (const die of [...s.hand]) if (die.held !== keep(die)) assert.ok(act(s,'hold',{id:die.id}));
}
// Compare only visible outcomes. Each action gets the same independent 12 draws,
// none of which reads the run's RNG, so the planner cannot see its actual next roll.
function fieldOrder(s, m) {
  const clone = x=>JSON.parse(JSON.stringify(x));
  const value = run=>strength(run,engine.preview(run));
  let bestValue=value(s), action=null;
  for (const [index,soldier] of s.squad.entries()) {
    if(soldier.hp<=0||index===s.actor)continue;
    const c=clone(s);act(c,'actor',{index});const v=value(c);
    if(v>bestValue+.01){bestValue=v;action={type:'actor',index};}
  }
  if(action){act(s,'actor',{index:action.index});return true;}
  if(!s.orders)return false;
  for(const die of s.kitRoll.filter(d=>engine.canEquip(s,d))) {
    const c=clone(s);act(c,'equip',{id:die.id});
    const empty = die.type==='supply' ? !s.squad[s.actor].gear : die.type==='tactic' && !s.squad[s.actor].tactic;
    const v=value(c)+(empty?1.2:0);
    if(v>bestValue+.25){bestValue=v;action={type:'equip',id:die.id};}
  }
  const reps=12,counts=[0,0,0,0,0,0,0];
  for(const die of s.hand)counts[die.value]++;
  const masks=new Set();
  const selections=[d=>d.level>0||counts[d.value]>1,d=>d.level>0||d.value>=4,d=>d.level>0||d.value<=2,d=>d.level>0,d=>counts[d.value]>1];
  for(const k of selections) masks.add(s.hand.reduce((mask,d,i)=>mask | (k(d)?1<<i:0),0));
  for(const mask of masks){
    if(mask===(1<<s.hand.length)-1)continue;
    const c=clone(s);for(let i=0;i<c.hand.length;i++)c.hand[i].held=Boolean(mask & (1<<i));
    let total=0;
    for(let r=0;r<reps;r++){
      // FICTITIOUS future RNG; the real concealed state is never used.
      const x={...c,hand:c.hand.map(d=>({...d})),enemy:{...c.enemy,dice:[...c.enemy.dice]},rng:Math.imul(r+1,67493851)>>>0};
      if(!act(x,'reroll'))continue;
      total+=value(x);
    }
    const mean=total/reps-.65;
    if(mean>bestValue+.15){bestValue=mean;action={type:'reroll',mask};}
  }
  if(!action)return false;
  if(action.type==='equip'){act(s,'equip',{id:action.id});m.equips++;return true;}
  for(let i=0;i<s.hand.length;i++)if(s.hand[i].held!==Boolean(action.mask & (1<<i)))act(s,'hold',{id:s.hand[i].id});
  const before=value(s);assert.ok(act(s,'reroll'));m.rerolls++;
  const result=value(s)-before;if(result>0)m.rewardedRerolls++;else if(result<0)m.adverseRerolls++;else m.weakRerolls++;
  return true;
}
function battle(s, policy, m) {
  m.encounters++;
  for(let n = 0; s.phase === 'battle' && n < 100; n++) {
    const action=nextBattleAction(s);
    if(action!=='commit'){assert.ok(act(s,action),action);continue;}
    if(policy==='decisions' && fieldOrder(s,m))continue;
    const current = engine.preview(s);
    assert.ok(Number.isFinite(current.attack) && Number.isFinite(current.hurt), 'preview is finite');
    const reroll = policy === 'risky' || (policy === 'selective' && current.attack < s.enemy.hp && (current.hurt > 0 || strength(s,current) < 9));
    if (s.orders > 0 && reroll && s.rerolls < 2) {
      chooseHolds(s,policy);
      if (s.hand.some(d => !d.held)) {
        const before = strength(s,engine.preview(s));
        if (act(s, 'reroll')) {
          m.rerolls++;
          const delta = strength(s,engine.preview(s)) - before;
          if (delta > 0) m.rewardedRerolls++;
          else if(delta < 0) m.adverseRerolls++;
          else m.weakRerolls++;
          continue;
        }
      }
    }
    const p = engine.preview(s);
    for (const e of (p.effects || [])) m.distinct.add(e.id || e.name);
    m.formations.add(p.pattern?.name || p.pattern || 'none');
    m.commits++;
    assert.ok(act(s,'commit'),'valid commit');
  }
  assert.notEqual(s.phase, 'battle', 'encounter did not terminate');
}
function camp(s,m) {
  const rewards=engine.rewards(s);
  if(rewards.length) {
    const wounded=s.squad.some(member=>member.hp>0 && member.hp/member.maxHp<.5);
    const choice=(wounded && rewards.find(card=>card.kind==='heal')) || rewards[m.claims%rewards.length];
    assert.ok(act(s,'reward',{id:choice.id}));
    m.claims++;
  }
  if(engine.hasShop(s)) m.visits++;
  if (s.squad.some(c=>c.hp>0 && c.hp/c.maxHp < .6) && act(s,'rest')) m.rests++;
  const priority = o => {
    const label = `${o.type} ${o.kind} ${o.id} ${o.name}`.toLowerCase();
    if (/recruit|character/.test(label)) return 0;
    if (/combo|link|formation|tactic/.test(label)) return 1;
    if (/weapon|gear|supply|die/.test(label)) return 2;
    return 3;
  };
  const offers = [...s.offers].sort((a,b)=>priority(a)-priority(b));
  for (const offer of offers) {
    const size = s.squad.length;
    if (act(s,'buy',{id:offer.id})) {
      m.buys++; m.recruits += s.squad.length - size;
      m.purchases.add(offer.name || offer.id);
      break;
    }
  }
  if (m.upgraded < 4) {
    const candidates = s.bag.flatMap(d=>d.levels.map((level,i)=>({id:d.id,face:i+1,level,cost:engine.upgradeCost(s,d.id,i+1)})))
      .filter(d=>d.level < 3 && Number.isFinite(d.cost)).sort((a,b)=>a.cost-b.cost || b.face-a.face);
    if(candidates.length && act(s,'upgrade',candidates[0])) m.upgraded++;
  }
  assert.ok(act(s,'leave'), 'valid leave');
}
function simulate(seed, policy, cap, charId, meta) {
  const s = engine.newRun(seed,meta,charId);
  const m=metrics(); let last=0;
  for(let n=0; s.phase!=='over' && s.depth < cap && n<cap*10+10;n++) {
    if(s.phase==='route') {
      const route=s.routes[(seed + s.depth)%s.routes.length];
      assert.ok(route && act(s,'enter',{id:route.id}),'valid route');
    } else if(s.phase==='battle') battle(s,policy,m);
    else if(s.phase==='camp') camp(s,m);
    else if(s.phase==='event') { const pick=s.objective.choices.find(c=>act(s,'event',{id:c.id})); assert.ok(pick,'event has a valid choice'); }
    else throw Error('Unknown phase '+s.phase);
    assert.ok(engine.validate(s),'state survives validation after each phase');
    assert.ok(s.coins>=0 && s.squad.length<=5 && s.depth>=last,'run invariants'); last=s.depth;
  }
  assert.ok(s.phase==='over'||s.depth>=cap,'run terminated');
  return {...m, depth:s.depth, dice:s.bag.length, size:s.squad.length, capped:s.depth>=cap};
}
function summarize(rows) {
  const total=k=>rows.reduce((a,r)=>a+r[k],0), overall=k=>[...new Set(rows.flatMap(r=>[...r[k]]))];
  return {runs:rows.length,min:Math.min(...rows.map(r=>r.depth)),p10:percentile(rows.map(r=>r.depth),.1),p50:median(rows.map(r=>r.depth)),p90:percentile(rows.map(r=>r.depth),.9),max:Math.max(...rows.map(r=>r.depth)),milestone6:total('capped')===rows.length && rows[0].depth<6 ? null:rows.filter(r=>r.depth>=6).length,openingLosses:rows.filter(r=>r.depth===0).length,capReached:rows.filter(r=>r.capped).length,meanBag:+(total('dice')/rows.length).toFixed(2),maxSquad:Math.max(...rows.map(r=>r.size)),commits:total('commits'),rerolls:total('rerolls'),equips:total('equips'),better:total('rewardedRerolls'),worse:total('adverseRerolls'),tied:total('weakRerolls'),fights:total('encounters'),rewards:total('claims'),shops:total('visits'),buys:total('buys'),recruits:total('recruits'),upgrades:total('upgraded'),rests:total('rests'),formationNames:overall('formations'),distinctEffects:overall('distinct').length,purchases:overall('purchases').length};
}
if(require.main===module) {
  const n=Number(process.argv[2]||120), cap=Number(process.argv[3]||18);
  for(const policy of (process.argv[4] ? process.argv[4].split(',') : ['stop','selective','risky'])) {
    const rows=Array.from({length:n},(_,i)=>simulate(i+1,policy,cap));
    console.log(JSON.stringify({policy,cap,...summarize(rows)}));
  }
}
module.exports={simulate,summarize};
