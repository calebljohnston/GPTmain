import { RULES as R, ROLES, INITIAL, PLACES, PATTERNS, SCENARIOS, COUNTER, KITS, KIT_CARDS, buyLegend, nextLegend, doctrineChoices, STARTERS, CONDITIONS, gridId, xy, distance, coords, clone, seeded } from './content.mjs';
const adjacent = p => [p - 8, p + 8, p - 1, p + 1].filter(q => q >= 0 && q < 64 && distance(p, q) === 1);
const placed = (row, mirror) => row.map(([role, x, y], i) => ({
  id: role + i,
  role,
  home: gridId(mirror ? 7 - x : x, y),
  hp: ROLES[role].hp
}));
const kitSites = ['road','depot','ridge'];
const hasKit = (s,id) => s.gear?.includes(id) === true;
export function loadout(s, id) {
  if (s.gear?.length || !STARTERS.includes(id) || s.won && !s.run) throw Error('Choose one starting kit.');
  s.gear=[id];
  log(s, 'Squad equipped ' + KITS[id].name + '.');
}
export function conditions(s,id) {
  if (!['ridge','depot','battery'].includes(id)) return null;
  const shift={ridge:0,depot:1,battery:2}[id];
  const pattern=(Math.floor(seeded(s.seed ^ 0x51fb19)()*3)+(s.run?.number||1)-1)%3;
  return Object.keys(CONDITIONS)[(pattern+shift)%3];
}
function satchelTile(s,id) {
  const site=s.sites[id], mirrored=site.goal%8!==SCENARIOS[id].goal[0];
  const candidates={road:[45,38],depot:[26,33],ridge:[29,35]}[id];
  const offset=Math.floor(seeded(s.seed ^ site.goal*109)()*candidates.length);
  for(let i=0;i<candidates.length;i++){
    const v=candidates[(offset+i)%candidates.length], tile=mirrored?(v&56)+7-v%8:v;
    if (!['T','~'].includes(site.terrain[tile]) && !site.foes.some(f=>f.home===tile)) return tile;
  }
  return null;
}
export function satchel(s) {
  const b=s.battle;
  if (!b || !s.gear?.length || b.defend || !kitSites.includes(b.id) || s.sites[b.id].award || s.sites[b.id].looted || b.recovered) return null;
  if (b.turn > (b.weather==='courier'?4:3) || !Object.keys(KITS).some(k=>KITS[k].rare && !s.gear.includes(k))) return null;
  return satchelTile(s,b.id);
}
function grantOffer(s,id,rare) {
  const site=s.sites[id];
  if (!kitSites.includes(id) || site.award || !s.gear?.length) return;
  const rng=seeded((s.run?.seed??s.seed) ^ ((kitSites.indexOf(id)+1)*44357));
  if(s.battle?.front && s.run && !s.gear.some(k=>KITS[k].doctrine) && !Object.values(s.sites).some(t=>t.award?.choices.some(k=>KITS[k].doctrine))){
    site.award={choices:doctrineChoices(s,rare),chosen:null};return;
  }
  const ordered=Object.keys(KITS).filter(k=>!KITS[k].doctrine&&!KITS[k].evolves).map(k=>[k,rng()]).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
  const pool=ordered.filter(k=>!s.gear.includes(k));
  const choices=pool.filter(k=>!KITS[k].rare).slice(0,2);
  if (rare) {const special=pool.find(k=>KITS[k].rare); if(special)choices.push(special);}
  const upgrade=s.battle?.front&&nextLegend(s);
  if(upgrade)choices.splice(1,1,upgrade);
  site.award={choices,chosen:null};
}
export function chooseFind(s, id, pick) {
  const award=s.sites[id]?.award;
  if (s.battle || !award || award.chosen || s.gear?.includes(pick) || !award.choices.includes(pick)) throw Error('That find is unavailable.');
  buyLegend(s,pick);
  award.chosen=pick;
  s.gear.push(pick);
  if(s.run)s.run.nextCard=KIT_CARDS[pick];
  for(const [otherId, other] of Object.entries(s.sites)){
    if(other.award && !other.award.chosen && other.award.choices.includes(pick)){
      const rare=other.award.choices.some(k=>KITS[k].rare);
      delete other.award; grantOffer(s,otherId,rare);
    }
  }
  log(s,KITS[pick].name+' added to the squad kit.');
}
// Old campaigns keep their ownership and get their first kit when the player chooses it.
export function catchUpFinds(s) {
  if(s.won) return;
  for(const id of kitSites) if(s.sites[id].held && !s.sites[id].award) grantOffer(s,id,false);
}
function pushTile(s,u,enemy) {
  const [x,y]=xy(enemy.p), [ax,ay]=xy(u.p);
  const dx=x-ax,dy=y-ay,horizontal=Math.abs(dx)>Math.abs(dy);
  const nx=x+(horizontal?Math.sign(dx):0),ny=y+(horizontal?0:Math.sign(dy));
  if(nx<0||nx>7||ny<0||ny>7)return null;
  const q=gridId(nx,ny);
  return unitAt(s.battle,q)||['T','~'].includes(s.sites[s.battle.id].terrain[q])?null:q;
}
export function newCampaign(seed = 1944, difficulty = 'regular') {
  const rand = seeded(seed),
    sites = {
      hq: {
        held: true
      }
    };
  for (const [id, spec] of Object.entries(SCENARIOS)) {
    const mirror = seed === 1944 ? false : rand() < 0.5;
    const cells = PATTERNS[id].join('').split('');
    for (let i = 0; i < 3; i++) {
      const p = 16 + Math.floor(rand() * 32);
      if (cells[p] === '.') cells[p] = ['n', 'e', 'w'][Math.floor(rand() * 3)];
    }
    const terrain = Array.from({
      length: 64
    }, (_, p) => {
      if (!mirror) return cells[p];
      const c = cells[(p & 56) + 7 - p % 8];
      return c === 'e' ? 'w' : c === 'w' ? 'e' : c;
    });
    const [gx, gy] = spec.goal;
    const goal = gridId(mirror ? 7 - gx : gx, gy);
    const roster = clone(spec.foes);
    if (seed !== 1944 && id !== 'road' && rand() < .5) roster[1][0] = roster[1][0] === 'sentry' ? 'patrol' : 'sentry';
    if (difficulty === 'veteran') roster.push(['patrol', 7, 0]);
    sites[id] = {
      held: false,
      terrain,
      goal,
      foes: placed(roster, mirror),
      counter: id === 'road' ? placed(COUNTER, mirror) : [],
      cache: id === 'depot' ? R.depotSupply : 0,
      visits: 0
    };
  }
  return {
    version: 1,
    gear: [],
    seed: seed >>> 0,
    difficulty,
    day: 1,
    supply: R.startingSupply,
    sites,
    muster: 1,
    roster: [person('mercer')],
    pressure: null,
    pressureUsed: false,
    won: false,
    battle: null,
    serial: 0,
    report: null,
    log: [{
      day: 1,
      text: 'Westmere Camp established. First objective: Alder Crossing.'
    }]
  };
}
function person(id) {
  const [, first, name, role] = INITIAL.find(entry => entry[0] === id);
  return {id, first, name, role, status: 'ready', recoverAt: 0, service: 0, missingAt: null};
}
export function enlist(s, id) {
  if (s.roster.some(u => u.id === id)) return null;
  const recruit = person(id);
  s.roster.push(recruit);
  s.muster = Math.min(R.squadCap, (s.muster ?? R.squadCap) + 1);
  log(s, recruit.first + ' ' + recruit.name + ' joined the squad.');
  return recruit;
}
export function firstPatrol(s) {
  return !s.sites.road.held && !s.pressureUsed && s.muster === 1;
}
export function ready(s) {
  return s.roster.filter(u => u.status === 'ready');
}
export function linked(s, id) {
  return id === 'hq' || s.sites[id].held && (id === 'road' || s.sites.road.held);
}
export function available(s, id) {
  if (s.battle || id === 'hq' || s.run?.ended || s.won && (!s.run || s.sites[id].held)) return false;
  if (id === 'road') return !s.sites.road.held || s.pressure !== null;
  return s.sites.road.held && !s.sites[id].held;
}
function log(s, text) {
  s.log.unshift({
    day: s.day,
    text
  });
  s.log = s.log.slice(0, 100);
}
function refit(p) {
  delete p.returnKit;
}
function refresh(s) {
  for (const p of s.roster) if (p.status === 'injured' && p.recoverAt <= s.day) {
    p.status = 'ready';
    refit(p);
  }
}
export function dispatch(s, id, extra = false, ids = ready(s).slice(0, R.squadCap).map(u => u.id), useRidge = true, raid = null) {
  if (!raid && !available(s, id)) throw Error('This position is unavailable.');
  if (!Array.isArray(ids) || !ids.length || ids.length > R.squadCap || new Set(ids).size !== ids.length || ids.some(k => !ready(s).some(p => p.id === k))) throw Error('Choose one to four ready soldiers.');
  if (extra && s.supply < R.bonusSmokePrice) throw Error('Insufficient supplies.');
  const site = s.sites[id],
    defend = !!raid || id === 'road' && site.held,
    forward = useRidge && id === 'battery' && linked(s, 'ridge');
  s.day++;
  s.supply -= extra ? R.bonusSmokePrice : 0;
  site.visits++;
  s.serial++;
  const opening = id === 'road' && firstPatrol(s);
  const startRow = opening ? 6 : defend ? 4 : forward ? 6 : 7;
  const spawn = i => {
    const base = gridId(opening ? (site.goal % 8 === 4 ? 6 : 1) : [2, 4, 1, 6][i], startRow);
    return base;
  };
  const units = ids.map((key, i) => {
    const p = s.roster.find(v => v.id === key);
    return {
      id: key,
      name: p.name,
      role: p.role,
      p: spawn(i),
      hp: p.returnKit?.hp ?? R.soldierHealth,
      ap: R.actionPoints,
      side: 'ally',
      smoke: (p.returnKit?.smoke ?? (p.role === 'sapper' || (hasKit(s,'veil') && i===0) ? 1 : 0)) + (extra && i === 0 ? 1 : 0),
      aid: p.returnKit?.aid ?? (p.role === 'medic' ? 1 : 0)
    };
  });
  const foes = raid ? raid.foes : defend ? site.counter : site.foes;
  for (const f of foes.filter(f => f.hp > 0)) units.push({
    id: 'e-' + f.id,
    source: f.id,
    name: ROLES[f.role].label,
    role: f.role,
    p: f.home,
    hp: f.hp,
    ap: 0,
    side: 'enemy'
  });
  if(raid || s.won)s.won=false;
  s.battle = {
    ...(raid?{raid}:{}),
    id,
    defend,
    forward,
    opening,
    weather:s.gear?.length?conditions(s,id):null,
    phaseSummary: [],
    turn: 1,
    units,
    smoke: [],
    armed: null,
    carrier: null,
    crate: site.goal,
    trail: [],
    last: 'Squad deployed. Select a soldier and preview an order.'
  };
  // A forward party starts on passable unoccupied squares near its insertion line.
  const taken = new Set(units.filter(u => u.side === 'enemy').map(u => u.p));
  for (const u of units.filter(u => u.side === 'ally')) {
    const candidates = Array.from({
      length: 64
    }, (_, i) => i).filter(p => !['T', '~'].includes(site.terrain[p]) && !taken.has(p) && p !== site.goal);
    candidates.sort((a, b) => distance(a, u.p) - distance(b, u.p) || b - a);
    const line = forward ? candidates.filter(p => p >> 3 === startRow) : candidates;
    const sheltered = line.find(p => !enemies(s.battle).some(e => shot(s, e, {
      ...u,
      p
    }).ok));
    u.p = defend || opening ? candidates[0] : sheltered ?? line[0];
    taken.add(u.p);
  }
  if (s.battle.weather==='mist') {
    const mid = (site.goal%8)+32;
    s.battle.smoke.push({p:mid});
  }
  s.report = null;
  refresh(s);
  log(s, (defend ? 'Defending ' : 'Dispatched to ') + PLACES[id].name + '.');
  resolveGround(s);
  return s;
}
export const friends = b => b.units.filter(u => u.side === 'ally' && u.hp > 0);
export const enemies = b => b.units.filter(u => u.side === 'enemy' && u.hp > 0);
export const unitAt = (b, p) => b.units.find(u => u.p === p && u.hp > 0);
export function reachable(s, u, extraSteps = 0) {
  const b = s.battle,
    terrain = s.sites[b.id].terrain,
    paths = new Map([[u.p, [u.p]]]),
    queue = [u.p];
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i],
      path = paths.get(p);
    const stride=u.side==='ally' ? Number(hasKit(s,'boots'))+Number(b.weather==='headstart' && b.turn===1) : 0;
    if (path.length - 1 >= ROLES[u.role].move + stride + extraSteps) continue;
    for (const q of adjacent(p)) {
      if (paths.has(q) || ['T', '~'].includes(terrain[q]) || unitAt(b, q)) continue;
      paths.set(q, [...path, q]);
      queue.push(q);
    }
  }
  paths.delete(u.p);
  return paths;
}
export function line(a, b) {
  // Supercover of tile centers. A shot grazing the intersection of two walls is blocked.
  let [x, y] = xy(a);
  const [ex, ey] = xy(b),
    dx = ex - x,
    dy = ey - y,
    sx = Math.sign(dx),
    sy = Math.sign(dy),
    ax = Math.abs(dx),
    ay = Math.abs(dy);
  const points = [a];
  let ix = 0,
    iy = 0;
  while (ix < ax || iy < ay) {
    const cmp = (1 + 2 * ix) * ay - (1 + 2 * iy) * ax;
    if (cmp === 0) {
      points.push(gridId(x + sx, y), gridId(x, y + sy));
      x += sx;
      y += sy;
      ix++;
      iy++;
    } else if (cmp < 0) {
      x += sx;
      ix++;
    } else {
      y += sy;
      iy++;
    }
    points.push(gridId(x, y));
  }
  return [...new Set(points)];
}
export function shot(s, attacker, target, range = ROLES[attacker.role].range) {
  const b = s.battle,
    t = s.sites[b.id].terrain,
    role = ROLES[attacker.role];
  if (distance(attacker.p, target.p) > range) return {
    ok: false,
    why: 'Outside range ' + range
  };
  const path = line(attacker.p, target.p);
  if (path.some(p => t[p] === 'T')) return {
    ok: false,
    why: 'Solid cover blocks sight'
  };
  if (path.some(p => b.smoke.some(f => distance(p, f.p) <= R.smokeRadius))) return {
    ok: false,
    why: 'Smoke blocks sight'
  };
  const [ax, ay] = xy(attacker.p),
    [tx, ty] = xy(target.p),
    dx = ax - tx,
    dy = ay - ty;
  const c = t[target.p];
  const protectedSide = c === 'n' && dy < 0 && -dy >= Math.abs(dx) || c === 's' && dy > 0 && dy >= Math.abs(dx) || c === 'w' && dx < 0 && -dx >= Math.abs(dy) || c === 'e' && dx > 0 && dx >= Math.abs(dy);
  return {
    ok: true,
    damage: role.damage - (protectedSide ? R.coverReduction : 0),
    covered: !!protectedSide,
    path
  };
}
export function exposure(s, u, p) {
  return enemies(s.battle).filter(e => shot(s, e, {
    ...u,
    p
  }).ok);
}
export function radioWatchers(s) {
  const b = s.battle;
  if (!b || b.id !== 'ridge' || b.defend) return [];
  const goal = {p:s.sites.ridge.goal};
  return enemies(b).filter(e => !e.pinned && shot(s,e,goal).ok);
}
export function defenseZone(s) {
  const b=s.battle, site=s.sites[b.id];
  return Array.from({length:64},(_,p)=>p).filter(p=>distance(p,site.goal)<=1 && !['~','T'].includes(site.terrain[p]));
}
export function takeSatchel(s, u, events) {
  if(u.p!==satchel(s))return false;
  s.battle.recovered=true;
  events.push({type:'loot',unit:u.id,to:u.p,text:u.name+' secured the satchel · win for a rare draft.'});
  return true;
}
export function goalText(s) {
  const b = s.battle;
  if (b.defend) return 'Keep a standing soldier inside the gold outline through phase ' + R.defenseTurns + ', or clear the attackers.';
  if (b.id === 'depot') return b.carrier ? 'Bring the cache carrier to row 1, or clear the defenders.' : 'Reach the crate and carry it to row 1, or clear the depot.';
  if (b.id === 'ridge') {
    const guards=radioWatchers(s);
    return guards.length?'Reach the radio and break sight from '+guards.map(e=>e.name+' '+coords(e.p)).join(', ')+'. Pin, defeat or screen the watchers.':'The radio is clear. Reach it to transmit immediately.';
  }
  const blockers = enemies(b).filter(e => distance(e.p, s.sites[b.id].goal) <= 1 && !e.pinned);
  if (b.armed && blockers.length) return 'Flag contested by ' + blockers.map(e=>e.name).join(' and ') + '. Pin or clear adjacent defenders.';
  return b.armed ? 'Flag occupied. Keep its holder standing through this enemy phase.' : 'Occupy the flag through one enemy phase, or clear the defenders.';
}
export function preview(s, id, type, target, card = null) {
  const b = s.battle,
    u = b?.units.find(v => v.id === id && v.side === 'ally' && v.hp > 0);
  const fail = why => ({
    ok: false,
    why
  });
  if (!u) return fail('Select a fit soldier.');
  if (u.ap < 1) return fail('No action points remaining.');
  const at = unitAt(b, target),
    site = s.sites[b.id],
    base = {
      ok: true,
      type,
      target,
      unit: id,
      cost: 1
    };
  if (!Number.isInteger(target) || target < 0 || target >= 64) return fail('Outside the battlefield.');
  if (type === 'move') {
    const path = reachable(s, u, card === 'rush' ? 2 : 0).get(target);
    if (!path) return fail('No clear route within movement range.');
    const threats = exposure(s, u, target);
    const cover = {
      n: 'North cover',
      e: 'East cover',
      s: 'South cover',
      w: 'West cover'
    }[site.terrain[target]] || 'Open ground';
    return {
      ...base,
      path,
      cost: card==='rush' && b.smoke.some(f=>distance(target,f.p)<=R.smokeRadius)?0:hasKit(s,'cover') && !b.coverUsed && 'nesw'.includes(site.terrain[target]) ? 0 : 1,
      label: 'Move to ' + coords(target),
      detail: path.length - 1 + ' tile' + (path.length === 2 ? '' : 's') + ' · ' + cover + ' · ' + (threats.length ? threats.length + ' current enemy firing line' + (threats.length === 1 ? '' : 's') : 'Outside current enemy fire')
    };
  }
  if (['shoot', 'pin', 'mark'].includes(type)) {
    if (!at || at.side !== 'enemy') return fail('Choose a defender.');
    if (type === 'mark' && u.role !== 'scout' && card !== 'spot') return fail('Scouts can mark targets.');
    if (type === 'pin' && u.role !== 'rifle' && card !== 'pin') return fail('Riflemen can pin targets.');
    const result = shot(s, u, at, type === 'mark' ? R.markRange : undefined);
    if (!result.ok) return fail(result.why);
    if (type === 'mark') {
      if (at.markedBy) return fail('Already marked this turn.');
      return {...base, cost:hasKit(s,'relay') && !b.relayUsed?0:1, label:'Mark ' + at.name, detail:'Another soldier’s next Fire deals +1 damage this turn. The marking soldier keeps any remaining AP.'};
    }
    if (type === 'pin') {
      if (card !== 'pin' && (u.pinReady ?? 0) > b.turn) return fail('Pin is ready on turn ' + u.pinReady + '.');
      if (at.pinned) return fail('Already pinned this phase.');
      const push=hasKit(s,'shove') ? pushTile(s,u,at) : null;
      return {...base, cost:u.ap, push, label:'Pin ' + at.name, damage:1, ends:true, detail:'1 damage · cancels next order'+(push!==null?' · pushes to '+coords(push):'')+(hasKit(s,'tag')?' · marks target':'')};
    }
    const marked = at.markedBy && at.markedBy !== id;
    const chain=card==='volley' && at.pinned;
    const bonus = Number(Boolean(marked)) + Number(card==='volley') + Number(Boolean(chain));
    const snap=(hasKit(s,'snap')&&!b.snapUsed)||card==='snapfire';
    return {...base, ...result, cost:snap?1:u.ap, damage:result.damage + bonus, ends:!snap,
      label:'Fire at ' + at.name, detail:(result.damage + bonus) + ' damage · ' +
      (marked ? '+1 from Mark · ' : '') + (card==='volley' ? '+1 from Aimed shot · ' : '') + (chain ? '+1 against pinned · ' : '') + (result.covered ? 'cover absorbs 1' : 'exposed target') + (snap?' · Fast bolt keeps remaining AP':' · ends actions')};
  }
  if (type === 'smoke') {
    if (!u.smoke && card!=='smoke') return fail('No smoke remaining.');
    if (distance(u.p, target) > R.smokeRange) return fail('Smoke range is three tiles.');
    return {
      ...base,
      cost:hasKit(s,'veil')&&!b.veilUsed?0:1,
      label: 'Place smoke at ' + coords(target),
      detail: 'Blocks all fire through the marked area for one enemy phase.'
    };
  }
  if (type === 'aid') {
    if ((!u.aid && card!=='dressing') || !at || at.side !== 'ally' || at.hp >= R.soldierHealth || distance(u.p, target) > 1) return fail('Choose a wounded, standing ally within one tile.');
    return {
      ...base,
      label: 'Treat ' + at.name,
      detail: 'Restore ' + Math.min(R.firstAid, R.soldierHealth - at.hp) + ' health · one dressing.'
    };
  }
  return fail('Unknown order.');
}
function message(b, t) {
  b.last = t;
  b.trail.unshift(t);
  b.trail = b.trail.slice(0, 18);
}
function hurt(s, u, d) {
  u.hp = Math.max(0, u.hp - d);
  if (!u.hp) {
    u.ap = 0;
    const b = s.battle;
    if (b.armed === u.id) b.armed = null;
    if (b.carrier === u.id) {
      b.carrier = null;
      b.crate = u.p;
    }
  }
}
export function order(s, id, type, target, card = null) {
  const a = preview(s, id, type, target, card);
  if (!a.ok) throw Error(a.why);
  const b = s.battle,
    u = b.units.find(v => v.id === id),
    events = [];
  u.ap = a.ends ? 0 : u.ap - a.cost;
  const effects=[];
  if (!a.cost && card==='rush' && b.smoke.some(f=>distance(target,f.p)<=R.smokeRadius))effects.push('Screened march · free move');
  else if (!a.cost) {
    const key={move:'cover',smoke:'veil',mark:'relay'}[type];
    b[key+'Used']=true; effects.push(KITS[key].name+' · free order');
  }
  if(type==='shoot' && !a.ends){if(card!=='snapfire')b.snapUsed=true;effects.push(card==='snapfire'?'Snap shot':'Fast bolt');}
  if (type === 'move') {
    events.push({
      type,
      unit: id,
      path: a.path
    });
    u.p = target;
    if(takeSatchel(s,u,events))effects.push('Rare satchel secured');
    if (b.armed === id) b.armed = null;
  }
  if (type === 'shoot' || type === 'pin') {
    const v = unitAt(b, target);
    if (type === 'pin') { v.pinned = true; u.pinReady = b.turn + R.pinRecovery; }
    else if (v.markedBy !== id) delete v.markedBy;
    events.push({
      type,
      unit: id,
      from: u.p,
      to: target,
      value: a.damage
    });
    hurt(s, v, a.damage);
    if (v.hp && type==='pin' && hasKit(s,'tag')) v.markedBy=id;
    if (v.hp && Number.isInteger(a.push)) {
      events.push({type:'move',unit:v.id,path:[v.p,a.push],text:'Heavy sling · pushed to '+coords(a.push)});
      effects.push('pushed to '+coords(a.push));v.p=a.push;
    }
    if (!v.hp && hasKit(s,'rally') && !b.rallyUsed) {
      b.rallyUsed=true;u.ap=Math.min(R.actionPoints,u.ap+1);effects.push('Second wind · +1 AP');
    }
  }
  if (type === 'mark') {
    unitAt(b, target).markedBy = id;
    events.push({type, unit:id, from:u.p, to:target});
  }
  if (type === 'smoke') {
    if(card!=='smoke')u.smoke--;
    b.smoke.push({
      p: target
    });
    events.push({
      type,
      from: u.p,
      to: target
    });
  }
  if (type === 'aid') {
    if(card!=='dressing')u.aid--;
    const v = unitAt(b, target);
    v.hp = Math.min(R.soldierHealth, v.hp + R.firstAid);
    events.push({
      type,
      from: u.p,
      to: target
    });
  }
  message(b, u.name + ' · ' + a.label + (type === 'shoot' ? ' · ' + a.damage + ' damage' : '') + (effects.length?' · '+effects.join(' · '):'') + '.');
  resolveGround(s, u, events);
  return events;
}
function patrolSteps(s, targets) {
  const terrain = s.sites[s.battle.id].terrain,
    steps = Array(64).fill(Infinity),
    queue = [...targets];
  for (const p of queue) steps[p] = 0;
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    for (const q of adjacent(p)) if (steps[q] === Infinity && !['T', '~'].includes(terrain[q])) {
      steps[q] = steps[p] + 1;
      queue.push(q);
    }
  }
  return steps;
}
// Every route resolves the instant the contested part of the operation is over.
export function resolveGround(s, actor, events = []) {
  const b = s.battle;
  if (!b) return;
  if (!enemies(b).length && friends(b).length) { finish(s, 'win', 'Area clear. The squad secured the ground.'); return; }
  if (b.defend) return;
  const goal = s.sites[b.id].goal;
  if (b.id === 'depot') {
    if (!b.carrier && actor?.p === b.crate) {
      b.carrier = actor.id;
      message(b, actor.name + ' picked up the cache.');
      events.push({type:'interact', unit:actor.id, from:actor.p, to:actor.p});
    }
    const carrier = friends(b).find(u => u.id === b.carrier);
    if (carrier && (carrier.p >> 3) === 7) finish(s, 'win', carrier.name + ' extracted the cache.');
    return;
  }
  const holder = friends(b).find(u => u.p === goal);
  if (b.id === 'ridge') {
    b.armed=null;
    if(holder && !radioWatchers(s).length)finish(s,'win',holder.name+' transmitted the coordinates from the ridge.');
    return;
  }
  b.armed = holder?.id ?? null;
}
function baseEnemyOrder(s, e) {
  const b = s.battle, goal = s.sites[b.id].goal;
  const base = {unit:e.id, from:e.p};
  if (e.pinned) return {...base, type:'wait', to:e.p, text:e.name + ' is pinned and loses its order.'};
  if (Number.isInteger(e.aim)) {
    const hit = shot(s, e, {p:e.aim});
    const target = unitAt(b, e.aim);
    const value = hit.ok && target?.side === 'ally' ? hit.damage : 0;
    return {...base, type:'burst', to:e.aim, value, text:e.name + ' fires at ' + coords(e.aim) + (value ? ' · ' + target.name + ' takes ' + value + '.' : ' · no hit.')};
  }
  const visible = friends(b).map(u => ({u,hit:shot(s,e,u)})).filter(x => x.hit.ok);
  visible.sort((a,c) => Number(c.u.id === b.armed) - Number(a.u.id === b.armed) || a.u.hp-c.u.hp || c.hit.damage-a.hit.damage || distance(e.p,a.u.p)-distance(e.p,c.u.p));
  if (visible.length) {
    const {u,hit} = visible[0];
    if (e.role === 'gunner') return {...base, type:'aim', to:u.p, text:'Gunner sights ' + coords(u.p) + '. Move off the marked tile before its next shot.'};
    return {...base, type:'shoot', to:u.p, value:hit.damage, text:e.name + ' fires on ' + u.name + ' · ' + hit.damage + ' damage.'};
  }
  const goals = b.defend && e.role === 'patrol' && e.p !== goal ? [goal] : friends(b).map(u => u.p);
  const steps = patrolSteps(s, goals);
  const score = p => steps[p] + .03 * distance(p, goal);
  const options = [...reachable(s, e)].sort((a,c) => score(a[0])-score(c[0]) || a[0]-c[0]);
  if (options.length && score(options[0][0]) < score(e.p)) {
    const [to,path] = options[0];
    return {...base, type:'move', to, path, text:e.name + ' advances ' + coords(e.p) + ' → ' + coords(to) + '.'};
  }
  return {...base, type:'wait', to:e.p, text:e.name + ' holds ' + coords(e.p) + ' · approach blocked.'};
}
export function enemyOrder(s,e) {
  const action=baseEnemyOrder(s,e);
  if(action.value>0){
    action.targetName=unitAt(s.battle,action.to)?.name;
    if(s.battle.raid?.bonus){action.value+=s.battle.raid.bonus;action.text=e.name+' fires on '+action.targetName+' · '+action.value+' damage.';}
  }
  if (hasKit(s,'guard') && !s.battle.guardUsed && action.value>0) {
    action.value--;action.guarded=true;
    const target=unitAt(s.battle,action.to);
    action.text=e.name+' fires on '+target.name+' · '+action.value+' damage after Helmet liner.';
  }
  const target = Number.isInteger(action.to) && unitAt(s.battle,action.to);
  if (action.value > 0 && target?.dugIn) {
    action.value = Math.max(0,action.value - 2);
    action.braced = true;
    action.text = e.name + ' fires on ' + target.name + ' · ' + action.value + ' damage after Dig in.';
  }
  return action;
}
function executeEnemy(s, e, a) {
  const b = s.battle;
  if(a.guarded)b.guardUsed=true;
  if(a.braced)delete unitAt(b,a.to).dugIn;
  if (a.type === 'shoot' || a.type === 'burst') {
    const target = unitAt(b, a.to);
    if (target?.side === 'ally' && a.value) hurt(s, target, a.value);
    delete e.aim;
  }
  if (a.type === 'aim') e.aim = a.to;
  if (a.type === 'move') e.p = a.to;
  if (e.pinned) { delete e.pinned; delete e.aim; }
  delete e.markedBy;
}
export function forecast(s) {
  const next = clone(s), b = next.battle, actions = [];
  for (const e of enemies(b)) {
    if (!friends(b).length) break;
    const a = enemyOrder(next, e);
    actions.push(a);
    executeEnemy(next, e, a);
  }
  return actions;
}
function arrival(s, events) {
  const b = s.battle;
  if (b.cards || !b.opening || b.turn !== 1 || s.roster.some(p => p.id === 'bell')) return;
  const p = enlist(s, 'bell');
  const anchor = friends(b)[0].p;
  const site = s.sites.road;
  const choices = Array.from({length:64},(_,i)=>i).filter(t=>t!==site.goal && !unitAt(b,t) && !['~','T'].includes(site.terrain[t]));
  choices.sort((a,c)=>distance(a,anchor)-distance(c,anchor) || (c>>3)-(a>>3) || a-c);
  const tile=choices[0];
  b.units.push({id:p.id, name:p.name, role:p.role, side:'ally', p:tile, hp:R.soldierHealth, ap:R.actionPoints, smoke:0, aid:0});
  events.push({type:'join', unit:p.id, to:tile, from:tile, text:'Scout Bell joins at ' + coords(tile) + '. She can mark a target for Mercer.'});
}
export function endTurn(s) {
  const b = s.battle;
  if (!b) throw Error('No battle in progress.');
  const events = [], goal = s.sites[b.id].goal;
  resolveGround(s);
  if (!s.battle) return events;
  const unableToContest = new Set(enemies(b).filter(e=>e.pinned).map(e=>e.id));
  for (const e of enemies(b)) {
    if (!friends(b).length) break;
    const a = enemyOrder(s, e);
    executeEnemy(s, e, a);
    events.push(a);
    message(b, a.text);
  }
  b.smoke = [];
  if (!friends(b).length) {
    finish(s, 'loss');
    return events;
  }
  if(!b.defend && b.id==='ridge'){
    resolveGround(s);
    if(!s.battle)return events;
  }
  const contested = enemies(b).some(e => distance(e.p, goal) <= 1 && !unableToContest.has(e.id));
  if (b.armed && !contested && friends(b).some(u => u.id === b.armed && u.p === goal)) {
    finish(s, 'win');
    return events;
  }
  if (b.defend && (b.turn >= R.defenseTurns || enemies(b).length === 0)) {
    const held=friends(b).some(u=>defenseZone(s).includes(u.p)) || !enemies(b).length;
    finish(s,held?'win':'loss',held?'Your squad held the position.':'The attackers took the flag. No standing soldier was inside the gold outline after phase '+b.turn+'.');
    return events;
  }
  arrival(s, events);
  b.phaseSummary = events.map(e => e.text);
  b.turn++;
  for (const key of ['rallyUsed','coverUsed','relayUsed','veilUsed']) delete b[key];
  for (const u of friends(b)) { u.ap = R.actionPoints; delete u.dugIn; }
  message(b, 'Turn ' + b.turn + ' · orders ready.');
  return events;
}
function loseRoad(s) {
  const road = s.sites.road;
  road.held = false;
  road.foes = clone(road.counter);
  s.pressure = null;
  log(s, 'The battery patrol took Alder Crossing. Forward routes are cut.');
}
function advancePressure(s, lines) {
  if (s.pressure === null) return;
  s.pressure--;
  if (s.pressure <= 0) {
    loseRoad(s);
    lines.push('The warned patrol took Alder Crossing. Recapture it to reconnect the road.');
  }
}
export function extractPlan(s) {
  const b = s.battle,
    up = friends(b);
  return b.units.filter(u => u.side === 'ally').map(u => ({
    id: u.id,
    name: u.name,
    status: u.hp > 0 ? u.hp <= R.woundedAt ? 'injured' : 'ready' : up.some(a => distance(a.p, u.p) <= 1) ? 'injured' : 'missing'
  }));
}
export function finish(s, result, reason = '') {
  const b = s.battle,
    site = s.sites[b.id],
    win = result === 'win',
    lines = [];
  const records = b.raid ? b.raid.foes : b.defend ? site.counter : site.foes;
  for (const e of b.units.filter(u => u.side === 'enemy')) records.find(v => v.id === e.source).hp = e.hp;
  for (const x of extractPlan(s)) {
    const p = s.roster.find(v => v.id === x.id),
      status = win && x.status === 'missing' ? 'injured' : x.status;
    p.status = status;
    if (status === 'missing') {
      p.missingAt = b.id;
      lines.push(p.name + ' is missing here until the position is secured.');
    }
    if (status === 'injured') {
      p.recoverAt = s.day + 1;
      lines.push(p.name + ' is injured and returns after the next dispatch or regroup.');
    }
    if (win) {
      p.service++;
      refit(p);
    } else if (status === 'ready') {
      const u = b.units.find(v => v.id === p.id);
      p.returnKit = {
        hp: u.hp,
        smoke: p.role === 'sapper' || hasKit(s,'veil') ? Math.min(1, u.smoke) : 0,
        aid: u.aid
      };
    }
  }
  if(b.raid){
    if(!win){site.held=false;site.foes=clone(b.raid.foes);lines.push(PLACES[b.id].name+' fell to the reserve column.');}
    s.won=s.sites.battery.held && s.sites.road.held;
    lines.unshift(win?'Reserve column '+b.raid.number+' repelled at '+PLACES[b.id].name+'.':'The reserve column broke through.');
  } else if (b.defend) {
    if (win) {
      s.pressure = null;
      site.counter = [];
      lines.unshift('Alder Crossing is secure. The battery has spent its only patrol.');
    } else {
      loseRoad(s);
      lines.unshift('The patrol took Alder Crossing. Westmere Camp remains available.');
    }
  } else if (win) {
    site.held = true;
    grantOffer(s,b.id,b.recovered);
    if (b.id === 'road') {
      lines.unshift('The crossing opens the depot, ridge and battery routes.');
    }
    if (b.id === 'depot') {
      s.supply += site.cache;
      lines.unshift('Recovered ' + site.cache + ' supplies. The depot cache is empty.');
      site.cache = 0;
    }
    if (b.id === 'ridge') lines.unshift('The ridge opens a forward starting line at the battery while the road is connected.');
    if (b.id === 'battery') {
      s.won = true;
      s.pressure = null;
      lines.unshift('Greywatch has fallen. The Iron Vale corridor is open.');
    }
    for (const p of s.roster) if (p.status === 'missing' && p.missingAt === b.id) {
      p.status = 'injured';
      p.missingAt = null;
      p.recoverAt = s.day + 1;
      lines.push(p.name + ' recovered from the position.');
    }
  } else if (result==='loss') lines.unshift('The operation was lost. Regroup at Westmere to field replacements.');
  else lines.unshift('Standing soldiers extracted. Remaining health and personal kit carry forward until a regroup or victory.');
  if (!b.defend && !s.won) advancePressure(s, lines);
  if (win && b.id === 'road' && !b.defend && !s.pressureUsed) {
    s.pressureUsed = true;
    s.pressure = R.pressureWindow;
    lines.push('A patrol is leaving Greywatch. Defend the crossing or capture the battery within two more operations.');
  }
  if (win && !b.defend) {
    const join = {road:'bell', depot:'ellis', ridge:'shaw'}[b.id];
    const recruit = join && enlist(s, join);
    if (recruit) lines.push(recruit.first + ' ' + recruit.name + ' joins as your ' + ROLES[recruit.role].label.toLowerCase() + '.');
  }
  if (reason) lines.unshift(reason);
  if(win && s.sites.battery.held && s.sites.road.held)s.won=true;
  const title = b.raid ? (win?'Column repelled':'Line broken') : s.won ? 'The valley is yours' : win ? b.defend ? 'Crossing defended' : 'Objective secured' : result === 'retreat' ? 'Squad withdrawn' : 'Operation lost';
  s.report = {
    title,
    id: b.id,
    turn: b.turn,
    result,
    lines
  };
  log(s, title + ' · ' + PLACES[b.id].name + '.');
  s.battle = null;
}
export function retreat(s) {
  if (!s.battle) throw Error('No active dispatch.');
  finish(s, 'retreat');
}
export function regroup(s) {
  if (s.battle || s.won) throw Error('Regroup at the campaign map.');
  s.day++;
  refresh(s);
  for (const p of ready(s)) refit(p);
  const lines = [];
  const needed = Math.max(0, (s.muster ?? R.squadCap) - ready(s).length);
  for (let i = 0; i < needed; i++) {
    const n = ++s.serial;
    s.roster.push({
      id: 'reserve' + n,
      first: 'Pvt.',
      name: ['Price', 'West', 'Reed', 'Lane', 'Vale', 'Ames'][n % 6] + ' ' + n,
      role: 'rifle',
      status: 'ready',
      recoverAt: 0,
      service: 0,
      missingAt: null
    });
  }
  lines.push(needed ? 'Mustered ' + needed + ' basic replacements.' : 'The squad has regrouped.');
  advancePressure(s, lines);
  s.report = {
    title: 'Squad regrouped',
    id: 'hq',
    turn: 0,
    result: 'regroup',
    lines
  };
  log(s, lines.join(' '));
  return s;
}
export function treat(s, id) {
  if (s.battle || s.won) throw Error('Treatment unavailable.');
  const p = s.roster.find(v => v.id === id);
  if (!p || p.status !== 'injured' || s.supply < R.treatmentPrice) throw Error('Treatment requires an injured soldier and two supplies.');
  p.status = 'ready';
  p.recoverAt = 0;
  refit(p);
  s.supply -= R.treatmentPrice;
  log(s, p.name + ' treated and ready for the next dispatch.');
}
