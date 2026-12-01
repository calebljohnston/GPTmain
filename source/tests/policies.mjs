import { friends, enemies, reachable, shot, preview, order, endTurn, retreat, dispatch, ready, regroup } from '../dist/js/engine.mjs';
import { distance, RULES, ROLES } from '../dist/js/content.mjs';
function objective(s, u) {
  const b = s.battle,
    site = s.sites[b.id];
  if (b.id === 'depot') return b.carrier === u.id ? 56 + u.p % 8 : b.carrier ? b.units.find(v => v.id === b.carrier).p : b.crate;
  return site.goal;
}
function walkDistances(s, goal) {
  const t = s.sites[s.battle.id].terrain,
    steps = Array(64).fill(100),
    queue = [goal];
  steps[goal] = 0;
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    for (const q of [p - 8, p + 8, p - 1, p + 1]) if (q >= 0 && q < 64 && distance(p, q) === 1 && !['T', '~'].includes(t[q]) && steps[q] === 100) {
      steps[q] = steps[p] + 1;
      queue.push(q);
    }
  }
  return steps;
}
export function fight(s, policy = 'advance', trace = null) {
  const b = s.battle,
    counter = {
      move: 0,
      shoot: 0,
      aid: 0,
      smoke: 0,
      pin: 0,
      mark: 0
    };
  let turns = 0;
  const doOrder = (u, type, p) => {
    trace?.push([b.turn, u.id, type, p]);
    order(s, u.id, type, p);
    counter[type]++;
  };
  while (s.battle && b.turn <= 20) {
    turns = b.turn;
    for (const u of friends(b).sort((a,c)=>Number(c.role==='scout')-Number(a.role==='scout'))) {
      while (u.ap && s.battle) {
        const goal = objective(s, u),
          foes = enemies(b);
        const harm = (v, p) => foes.reduce((n, e) => n + (shot(s, e, {
          ...v,
          p
        }).damage || 0), 0);
        if (u.aid) {
          const v = friends(b).find(a => a.hp <= 3 && distance(u.p, a.p) <= 1);
          if (v) {
            doOrder(u, 'aid', v.p);
            continue;
          }
        }
        if (policy === 'screen' && u.smoke) {
          const exposed = friends(b).filter(a => distance(a.p, u.p) <= 3 && harm(a, a.p) >= 2).sort((a, c) => Number(c.id === b.armed) - Number(a.id === b.armed) || a.hp - c.hp);
          if (exposed.length) {
            doOrder(u, 'smoke', exposed[0].p);
            continue;
          }
        }
        const targets = foes.map(e => ({
          e,
          h: shot(s, u, e)
        })).filter(x => x.h.ok).sort((a, c) => a.e.hp - c.e.hp || c.h.damage - a.h.damage);
        if (policy!=='rush' && u.role==='scout' && u.ap===2) {
          const target=foes.find(e=>preview(s,u.id,'mark',e.p).ok && friends(b).some(v=>v.id!==u.id && v.ap && preview(s,v.id,'shoot',e.p).damage===e.hp-1));
          if (target) { doOrder(u,'mark',target.p); continue; }
        }
        if (policy!=='rush' && targets[0] && targets[0].e.hp>targets[0].h.damage &&
            preview(s,u.id,'pin',targets[0].e.p).ok && friends(b).some(v=>shot(s,targets[0].e,v).ok && (v.hp<=3 || targets[0].e.role==='gunner'))) {
          doOrder(u,'pin',targets[0].e.p); continue;
        }
        if (targets.length && (policy !== 'rush' && policy !== 'flank' || targets[0].e.hp <= targets[0].h.damage || u.p === goal || b.armed === u.id || policy === 'flank' && (u.ap === 1 || harm(u, u.p) <= 1))) {
          doOrder(u, 'shoot', targets[0].e.p);
          continue;
        }
        if (u.p === goal || b.armed === u.id) break;
        const steps = walkDistances(s, goal);
        function cost(p) {
          const danger = harm(u, p),
            canFire = foes.some(e => shot(s, {
              ...u,
              p
            }, e).ok);
          if (policy === 'flank') return steps[p] + danger * .7 + (canFire && u.ap === 2 ? -1.85 : 0);
          return steps[p] + (policy === 'rush' ? 0 : danger * .24) + (policy !== 'rush' && canFire && u.ap === 2 ? -.55 : 0);
        }
        const options = [...reachable(s, u).keys()].sort((a, c) => cost(a) - cost(c) || a - c);
        if (options.length && cost(options[0]) < cost(u.p)) {
          doOrder(u, 'move', options[0]);
          continue;
        }
        if (targets.length) {
          doOrder(u, 'shoot', targets[0].e.p);
          continue;
        }
        break;
      }
      if (!s.battle) break;
    }
    if (s.battle) endTurn(s);
  }
  if (s.battle) retreat(s);
  return {
    turns,
    result: s.report.result,
    counter,
    injured: s.roster.filter(v => v.status === 'injured').length,
    missing: s.roster.filter(v => v.status === 'missing').length
  };
}
export function runRoute(s, policy, route) {
  const missions = [];
  let smokeOffered = 0,
    supplyShortages = 0;
  for (const id of route) {
    if (!ready(s).length) {
      regroup(s);
    }
    if (id !== 'road' && !s.sites.road.held) break;
    if (s.supply > 0) smokeOffered++;else supplyShortages++;
    dispatch(s, id, policy === 'screen' && s.supply > 0);
    const result = fight(s, policy);
    missions.push({
      id,
      ...result
    });
    if (result.result !== 'win') break;
  }
  return {
    won: s.won,
    missions,
    smokeOffered,
    supplyShortages
  };
}
