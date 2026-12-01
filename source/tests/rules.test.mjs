import test from 'node:test';
import assert from 'node:assert/strict';
import { newCampaign, dispatch, ready, available, linked, friends, enemies, reachable, shot, line, preview, order, endTurn, retreat, regroup, extractPlan, treat, resolveGround, forecast } from '../dist/js/engine.mjs';
import { ROLES, INITIAL, RULES as R, distance, clone } from '../dist/js/content.mjs';
import { pack, unpack, loadGame, saveGame, restoreGame, PREFIX, oldCampaign } from '../dist/js/storage.mjs';
import { fight, runRoute } from './policies.mjs';
const fullRoster = () => {
  const s = newCampaign();
  s.roster=INITIAL.map(([id,first,name,role])=>({...s.roster[0],id,first,name,role}));
  s.muster=4;
  return s;
};
const open = () => {
  const s = fullRoster();
  dispatch(s, 'road');
  return s;
};
const memory = () => {
  const kv = new Map();
  return {
    getItem: k => kv.get(k) ?? null,
    setItem: (k, v) => kv.set(k, v),
    removeItem: k => kv.delete(k)
  };
};
test('256 seeded campaigns have stable layouts, reachable goals and safe deployment', () => {
  for (let seed = 0; seed < 256; seed++) {
    const s = newCampaign(seed, seed % 2 ? 'veteran' : 'regular');
    assert.deepEqual(s, newCampaign(seed, s.difficulty));
    for (const id of ['road', 'depot', 'ridge', 'battery']) {
      const t = clone(s);
      if (id !== 'road') t.sites.road.held = true;
      dispatch(t, id);
      const site = t.sites[id],
        units = t.battle.units;
      assert.equal(new Set(units.map(u => u.p)).size, units.length);
      assert(units.every(u => !['~', 'T'].includes(site.terrain[u.p])));
      for (const u of friends(t.battle)) {
        assert(!enemies(t.battle).some(e => shot(t, e, u).ok), 'arrival in immediate stationary firing line');
        const queue = [u.p],
          visited = new Set(queue);
        for (let i = 0; i < queue.length; i++) for (const q of [queue[i] - 8, queue[i] + 8, queue[i] - 1, queue[i] + 1]) if (q >= 0 && q < 64 && distance(queue[i], q) === 1 && !visited.has(q) && !['T', '~'].includes(site.terrain[q])) {
          visited.add(q);
          queue.push(q);
        }
        assert(visited.has(site.goal));
        assert([...visited].some(q => q >= 56));
      }
    }
  }
});
test('previews are free; AP, friendly occupancy, range and confirmation are enforced', () => {
  const s = open(),
    u = friends(s.battle)[0],
    other = friends(s.battle)[1],
    p = [...reachable(s, u).keys()][0],
    old = clone(s);
  for (let i = 0; i < 6; i++) assert(preview(s, u.id, 'move', p).ok);
  assert.deepEqual(s, old);
  assert(!preview(s, u.id, 'move', other.p).ok);
  assert.throws(() => order(s, u.id, 'move', other.p));
  order(s, u.id, 'move', p);
  assert.equal(u.ap, 1);
  order(s, u.id, 'move', [...reachable(s, u).keys()][0]);
  assert.equal(u.ap, 0);
  assert(!preview(s, u.id, 'smoke', u.p).ok);
});
test('cover is directional, smoke is symmetric and shot consumes remaining actions', () => {
  const s = open(),
    b = s.battle,
    u = friends(b)[0],
    e = enemies(b)[0];
  const site = s.sites.road;
  site.terrain.fill('.');
  u.p = 35;
  e.p = 19;
  site.terrain[19] = 's';
  assert.equal(shot(s, u, e).damage, 1);
  u.p = 3;
  assert.equal(shot(s, u, e).damage, 2);
  u.p = 35;
  site.terrain[27] = 'T';
  assert(!shot(s, u, e).ok);
  assert(!shot(s, e, u).ok);
  site.terrain[27] = '.';
  e.hp = 3;
  order(s, u.id, 'shoot', e.p);
  assert.equal(e.hp, 2);
  assert.equal(u.ap, 0);
  const sap = friends(b).find(x => x.role === 'sapper');
  sap.p = 34;
  order(s, sap.id, 'smoke', 27);
  assert(!shot(s, u, e).ok);
  assert(!shot(s, e, u).ok);
  assert.equal(sap.smoke, 0);
  endTurn(s);
  assert.equal(b.smoke.length, 0);
  for (let p = 0; p < 64; p++) for (let q = 0; q < 64; q++) assert.deepEqual([...line(p, q)].sort((a, b) => a - b), [...line(q, p)].sort((a, b) => a - b));
});
test('guided patrol, forecast, Pin, Mark and immediate last-defender victory', () => {
  const s = newCampaign();
  dispatch(s,'road');
  const b=s.battle;
  assert.equal(friends(b).length,1);
  order(s,'mercer','move',42);
  order(s,'mercer','pin',36);
  assert.equal(forecast(s)[1].type,'wait');
  const forecasted=forecast(s), before=clone(s);
  assert.deepEqual(forecast(s),forecasted);
  assert.deepEqual(s,before);
  const phase=endTurn(s);
  assert.deepEqual(phase.slice(0,2),forecasted);
  assert.equal(phase[2].type,'join');
  assert.equal(s.muster,2);
  assert(!preview(s,'mercer','pin',36).ok);
  order(s,'bell','mark',36);
  assert.equal(preview(s,'mercer','shoot',36).damage,3);
  const near=clone(s); near.battle.units.find(u=>u.id==='bell').p=43;
  assert.equal(preview(near,'bell','shoot',36).damage,2);
  order(s,'mercer','shoot',36);
  order(s,'bell','move',35);
  endTurn(s);
  order(s,'mercer','shoot',19);
  order(s,'bell','shoot',19);
  assert.equal(s.battle,null);
  assert(s.sites.road.held);
  assert.equal(s.report.turn,3);
  assert.equal(ready(s).length,2);
});
test('a contested flag resolves after its adjacent defender is pinned',()=>{
  const s=open(), b=s.battle, goal=s.sites.road.goal;
  s.sites.road.terrain.fill('.');
  const [holder,scout]=friends(b), [blocker,other]=enemies(b);
  holder.p=goal; scout.p=goal+1; blocker.p=goal-8; other.p=7;
  resolveGround(s,holder);
  assert.equal(b.armed,holder.id);
  endTurn(s);
  assert(s.battle);
  order(s,holder.id,'pin',blocker.p);
  endTurn(s);
  assert(s.sites.road.held);
});
test('gunner shows its intended tile, then misses an evacuated tile',()=>{
  const s=fullRoster();
  s.sites.road.held=true; dispatch(s,'battery');
  const b=s.battle, u=friends(b)[0], g=enemies(b)[0];
  s.sites.battery.terrain.fill('.');
  u.p=35; g.p=19; b.units=b.units.filter(x=>x===u||x===g);
  assert.equal(forecast(s)[0].type,'aim');
  endTurn(s);
  assert.equal(g.aim,35);
  assert.equal(forecast(s)[0].value,3);
  order(s,u.id,'move',36);
  assert.equal(forecast(s)[0].value,0);
  endTurn(s);
  assert.equal(u.hp,5);
});
test('weak and missing soldiers have an explicit recovery from a real full-squad defeat', () => {
  const s = open();
  s.supply = 0;
  for (let i = 0; i < 60 && s.battle; i++) endTurn(s);
  assert.equal(s.report.result, 'loss');
  assert.equal(ready(s).length, 0);
  assert(s.roster.every(p => p.status === 'missing'));
  const geom = clone(s.sites.road.terrain),
    day = s.day;
  regroup(s);
  assert.equal(s.day, day + 1);
  assert.equal(s.supply, 0);
  assert.equal(ready(s).length, 4);
  assert(ready(s).every(p => p.role === 'rifle'));
  assert.deepEqual(s.sites.road.terrain, geom);
  dispatch(s, 'road');
  const r = fight(s, 'advance');
  assert.equal(r.result, 'win');
  assert(s.roster.slice(0, 4).every(p => p.status === 'injured'));
  assert.equal(s.supply, 0);
  const day2 = s.day;
  regroup(s);
  assert.equal(s.day, day2 + 1);
  assert(s.roster.slice(0, 4).every(p => p.status === 'ready'));
});
test('retreat extracts adjacent downed allies; damaged kit and finite supplies cannot be reset by redispatch', () => {
  const s = open(),
    b = s.battle,
    [a, sc, sap, med] = friends(b);
  a.p = 48;
  a.hp = 0;
  sc.p = 49;
  sc.hp = 2;
  med.p = 7;
  med.hp = 0;
  sap.hp = 3;
  order(s, sap.id, 'smoke', sap.p);
  assert.equal(extractPlan(s).find(x => x.id === a.id).status, 'injured');
  assert.equal(extractPlan(s).find(x => x.id === med.id).status, 'missing');
  const supply = s.supply;
  retreat(s);
  assert.equal(s.supply, supply);
  assert(s.roster.find(x => x.id === a.id).status === 'injured');
  treat(s, a.id);
  assert.equal(s.supply, supply - 2);
  dispatch(s, 'road', true, [sap.id, a.id]);
  assert.equal(s.supply, 0);
  const u = friends(s.battle)[0];
  assert.equal(u.hp, 3);
  assert.equal(u.smoke, 1);
  retreat(s);
  regroup(s);
  assert.equal(s.supply, 0);
  dispatch(s, 'road', false, [sap.id]);
  assert.equal(friends(s.battle)[0].hp, 5);
});
test('depot extraction pays once, a missed warning cuts a route, and reconnection restores its benefit', () => {
  const s = open();
  fight(s);
  assert.equal(s.pressure, 2);
  dispatch(s, 'depot');
  const b = s.battle;
  assert.equal(s.pressure, 2);
  assert.equal(fight(s).result, 'win');
  assert.equal(s.supply, 7);
  assert.equal(s.sites.depot.cache, 0);
  assert(!available(s, 'depot'));
  assert.equal(s.pressure, 1);
  const store = clone(s.sites.depot);
  regroup(s);
  assert(s.sites.depot.held);
  assert(!s.sites.road.held);
  assert(!linked(s, 'depot'));
  assert.deepEqual(store, s.sites.depot);
  dispatch(s, 'road');
  assert.equal(fight(s).result, 'win');
  assert(linked(s, 'depot'));
  assert.equal(s.pressure, null);
  assert.equal(s.supply, 7);
  assert(!available(s, 'depot'));
});
test('the finite patrol can be defended; ridge changes battery deployment and victory persists', () => {
  const s = newCampaign();
  assert(runRoute(s, 'screen', ['road', 'road', 'ridge', 'battery']).won);
  assert.equal(s.pressure, null);
  assert(s.sites.ridge.held);
  assert.deepEqual(s.sites.road.counter, []);
  assert.equal(s.sites.battery.visits, 1);
  assert.equal(unpack(pack(s)).state.won, true);
  assert.throws(() => dispatch(s, 'road'));
  const a = newCampaign();
  a.sites.road.held = true;
  const f = clone(a);
  f.sites.ridge.held = true;
  dispatch(a, 'battery');
  dispatch(f, 'battery');
  assert(f.battle.forward);
  assert(Math.max(...friends(f.battle).map(u => u.p >> 3)) < Math.min(...friends(a.battle).map(u => u.p >> 3)));
});
test('depot retains its stores after partial pickup then withdrawal; surviving garrison and layout persist', () => {
  const s = newCampaign();
  s.sites.road.held = true;
  dispatch(s, 'depot');
  const site = s.sites.depot,
    b = s.battle,
    u = friends(b)[0],
    layout = clone(site.terrain);
  u.p = site.goal;
  resolveGround(s,u);
  assert.equal(b.carrier, u.id);
  assert.equal(s.supply, 3);
  const e = enemies(b)[0];
  e.hp = 1;
  retreat(s);
  assert.equal(site.cache, 4);
  dispatch(s, 'depot');
  assert.deepEqual(site.terrain, layout);
  assert.equal(s.battle.crate, site.goal);
  assert.equal(enemies(s.battle).find(v => v.source === e.source).hp, 1);
  assert.equal(s.supply, 3);
});
test('checkpoint corruption, stale-tab writes, unavailable writes, version gating and export/import', () => {
  const db = memory(),
    s = open(),
    u = friends(s.battle)[0];
  let rev = saveGame(db, s, 0);
  const before = clone(s);
  order(s, u.id, 'move', [...reachable(s, u).keys()][0]);
  rev = saveGame(db, s, rev);
  assert.deepEqual(loadGame(db).state, s);
  assert.throws(() => saveGame(db, before, 1), /Another tab/);
  assert.deepEqual(unpack(pack(s, rev)).state, s);
  const phase = clone(s),
    resume = unpack(pack(s)).state;
  endTurn(phase);
  endTurn(resume);
  assert.deepEqual(phase, resume);
  db.setItem('foothold.iv.0',pack(before,4));
  assert.deepEqual(oldCampaign(db),before);
  db.setItem(PREFIX+'0', 'truncated');
  assert.deepEqual(loadGame(db).state, before);
  assert.match(loadGame(db).notice, /Recovered/);
  assert.throws(() => unpack(pack(s).replace('foothold-iron-vale', 'bad')));
  assert.throws(() => pack({
    ...s,
    version: 9
  }), /unsupported/);
  const rep = restoreGame(db, s);
  assert.equal(loadGame(db).revision, rep);
  assert.deepEqual(loadGame(db).state, s);
  const blocked = {
    getItem: () => null,
    setItem: () => {
      throw Error('quota');
    }
  };
  assert.throws(() => saveGame(blocked, s, 0), /quota/);
});
test('injury rest, support spending, care and idle inspection have distinct time costs', () => {
  const s = fullRoster();
  s.roster[0].status = 'injured';
  s.roster[0].recoverAt = 2;
  const day = s.day;
  treat(s, 'mercer');
  assert.equal(s.day, day);
  assert.equal(s.supply, 1);
  assert.equal(ready(s).length, 4);
  dispatch(s, 'road', true);
  assert.equal(s.supply, 0);
  const before = pack(s);
  preview(s, 'mercer', 'move', 50);
  assert.equal(pack(s), before);
  retreat(s);
  assert.throws(() => dispatch(s, 'road', true));
  assert(available(s, 'road'));
  dispatch(s, 'road');
  assert.equal(s.supply, 0);
});
