import { newCampaign, regroup, dispatch, linked, ready } from '../dist/js/engine.mjs';
import { fight } from './policies.mjs';
const summary = {
  seeds: 24,
  crossings: 0,
  reconnections: 0,
  batteries: 0,
  freeSupport: 0
};
for (let i = 0; i < 24; i++) {
  const state = newCampaign(i === 0 ? 1944 : i * 7919);
  state.supply = 0;
  for (const u of state.roster) {
    u.status = 'missing';
    u.missingAt = 'road';
  }
  regroup(state);
  dispatch(state, 'road');
  if (fight(state, 'flank').result !== 'win') continue;
  summary.crossings++;
  // Begin from exhausted forward stores. An earlier patrol can cut their route.
  state.sites.depot.held = true;
  state.sites.depot.cache = 0;
  regroup(state);
  regroup(state);
  if (linked(state, 'depot')) throw Error('Patrol failed to isolate depot');
  const basic = ready(state).filter(u => u.role === 'rifle').slice(0, 4).map(u => u.id);
  dispatch(state, 'road', false, basic);
  if (fight(state, 'flank').result !== 'win') continue;
  summary.reconnections++;
  const fit = ready(state).filter(u => u.role === 'rifle').slice(0, 4).map(u => u.id);
  if (!fit.length) regroup(state);
  dispatch(state, 'battery', false, ready(state).filter(u => u.role === 'rifle').slice(0, 4).map(u => u.id));
  if (fight(state, 'flank').result === 'win') summary.batteries++;
  if (state.supply !== 0) summary.freeSupport++;
}
console.log(JSON.stringify(summary));
if (summary.freeSupport) throw Error('Unexpected supply income');
