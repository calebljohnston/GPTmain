import { newCampaign } from '../dist/js/engine.mjs';
import { runRoute } from './policies.mjs';
const seeds = Array.from({
  length: 24
}, (_, i) => i === 0 ? 1944 : i * 7919);
const strategies = ['rush', 'flank', 'advance', 'screen'];
const routes = {
  direct: ['road', 'battery'],
  stores: ['road', 'depot', 'road', 'battery'],
  ridge: ['road', 'ridge', 'battery']
};
for (const policy of strategies) {
  const summary = {
    policy,
    attempts: 0,
    wins: 0,
    missions: 0,
    outcomes: {},
    actions: {},
    injuredAtFinish: 0,
    missingAtFinish: 0,
    smokeOffered: 0,
    supplyShortages: 0,
    turns: []
  };
  for (const seed of seeds) for (const [route, sites] of Object.entries(routes)) {
    const r = runRoute(newCampaign(seed), policy, sites);
    summary.attempts++;
    summary.wins += Number(r.won);
    summary.outcomes[route] = (summary.outcomes[route] || 0) + Number(r.won);
    summary.smokeOffered += r.smokeOffered;
    summary.supplyShortages += r.supplyShortages;
    for (const m of r.missions) {
      summary.missions++;
      summary.turns.push(m.turns);
      summary.injuredAtFinish += m.injured;
      summary.missingAtFinish += m.missing;
      for (const [k, v] of Object.entries(m.counter)) summary.actions[k] = (summary.actions[k] || 0) + v;
    }
  }
  summary.turns.sort((a, b) => a - b);
  summary.turnRange = [summary.turns[0], summary.turns[Math.floor(summary.turns.length / 2)], summary.turns.at(-1)];
  delete summary.turns;
  console.log(JSON.stringify(summary));
}
