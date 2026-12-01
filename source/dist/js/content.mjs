export const RULES = Object.freeze({
  width: 8,
  height: 8,
  actionPoints: 2,
  squadCap: 4,
  soldierHealth: 5,
  openDamage: 2,
  coverReduction: 1,
  smokeRange: 3,
  smokeRadius: 1,
  startingSupply: 3,
  bonusSmokePrice: 1,
  treatmentPrice: 2,
  depotSupply: 4,
  defenseTurns: 3,
  pressureWindow: 2,
  woundedAt: 2,
  pinRecovery: 2,
  markRange: 5,
  firstAid: 2
});
export const ROLES = {
  rifle: {
    label: 'Rifleman',
    kit: 'Service rifle',
    move: 3,
    range: 4,
    damage: 2,
    icon: 'rifle'
  },
  scout: {
    label: 'Scout',
    kit: 'Scout carbine',
    move: 4,
    range: 3,
    damage: 2,
    icon: 'binoculars'
  },
  sapper: {
    label: 'Sapper',
    kit: 'Smoke canister',
    move: 3,
    range: 4,
    damage: 2,
    icon: 'smoke'
  },
  medic: {
    label: 'Medic',
    kit: 'Field dressing',
    move: 3,
    range: 4,
    damage: 2,
    icon: 'medical'
  },
  sentry: {
    label: 'Sentry',
    move: 1,
    range: 4,
    damage: 2,
    hp: 3,
    icon: 'shield'
  },
  patrol: {
    label: 'Patrol',
    move: 2,
    range: 3,
    damage: 2,
    hp: 4,
    icon: 'boot'
  },
  gunner: {
    label: 'Gunner',
    move: 1,
    range: 5,
    damage: 3,
    hp: 5,
    icon: 'target'
  }
};
export const INITIAL = [['mercer', 'Eli', 'Mercer', 'rifle'], ['bell', 'Ada', 'Bell', 'scout'], ['ellis', 'Tom', 'Ellis', 'sapper'], ['shaw', 'Ira', 'Shaw', 'medic']];
export const PLACES = {
  hq: {
    name: 'Westmere Camp',
    x: 17,
    y: 76,
    icon: 'tent',
    type: 'Headquarters',
    code: 'HQ',
    art: 'hq',
    desc: 'Your permanent foothold in the valley. Regroup here to treat injuries and call up basic replacements.',
    benefit: 'A fallback muster point in every campaign.',
    intent: 'Regroup the squad'
  },
  road: {
    name: 'Alder Crossing',
    x: 43,
    y: 56,
    icon: 'bridge',
    type: 'Road crossing',
    code: '01',
    art: 'road',
    desc: 'A single stone bridge carries the road into the valley. Secure the far bank to open the route east.',
    benefit: 'Opens routes to the depot, ridge and battery.',
    intent: 'Secure the crossing'
  },
  ridge: {
    name: 'Orne Ridge',
    x: 61,
    y: 24,
    icon: 'ridge',
    type: 'Observation post',
    code: '02',
    art: 'ridge',
    desc: 'The old signal post overlooks the eastern approach. Spotter lens earns an extra Ground here. Take the post to mark a forward starting line.',
    benefit: 'Recruit Shaw, a field medic, and unlock forward deployment.',
    intent: 'Reach the radio'
  },
  depot: {
    name: 'Bellamy Depot',
    x: 67,
    y: 76,
    icon: 'crate',
    type: 'Supply depot',
    code: '03',
    art: 'depot',
    desc: 'Stores are stacked in a railway shed. Fill the Ground track or clear the defenders to bring the stores home.',
    benefit: 'Recover four supplies and recruit Ellis, a sapper with smoke.',
    intent: 'Extract the cache'
  },
  battery: {
    name: 'Greywatch Battery',
    x: 85,
    y: 37,
    icon: 'bunker',
    type: 'Fortified battery',
    code: '04',
    art: 'battery',
    desc: 'The battery controls the eastern end of the valley. Its radio operator calls a salvo on odd hands. A Pin, a knockout, or a screened advance can stop it.',
    benefit: 'Ends the counterattack and wins the campaign.',
    intent: 'Capture the battery'
  }
};
export const LINKS = [['hq', 'road'], ['road', 'depot'], ['road', 'ridge'], ['road', 'battery']];
export const PATTERNS = {
  road: ['..T.....', '.n..n.T.', '...w....', '~~==~~==', '.w....e.', '..n..n..', '........', '........'],
  depot: ['....T...', '.T..n.T.', '..w...n.', '.....T..', '.n..e...', '..T...n.', '........', '........'],
  ridge: ['.T...T..', '..n...e.', '...T....', '.w...n..', '..T...w.', '...n.T..', '........', '........'],
  battery: ['T....T..', '..n..e..', '.T...T..', '...n....', '.w..TT..', '..n...n.', '........', '........']
};
export const SCENARIOS = {
  road: {
    goal: [3, 2],
    foes: [['sentry', 3, 1], ['patrol', 4, 4]]
  },
  depot: {
    goal: [5, 2],
    foes: [['sentry', 4, 2], ['patrol', 3, 3], ['patrol', 7, 1]]
  },
  ridge: {
    goal: [4, 1],
    foes: [['sentry', 5, 2], ['patrol', 2, 3], ['sentry', 0, 1]]
  },
  battery: {
    goal: [4, 1],
    foes: [['gunner', 4, 0], ['sentry', 2, 2], ['patrol', 6, 3]]
  }
};
export const COUNTER = [['patrol', 2, 1], ['patrol', 6, 2], ['gunner', 4, 1]];
export const gridId = (x, y) => y * RULES.width + x;
export const xy = p => [p % RULES.width, Math.floor(p / RULES.width)];
export const distance = (a, b) => Math.abs(a % 8 - b % 8) + Math.abs((a >> 3) - (b >> 3));
export const coords = p => String.fromCharCode(65 + p % 8) + (8 - (p >> 3));
export const clone = value => JSON.parse(JSON.stringify(value));
export function seeded(seed) {
  let n = seed >>> 0;
  return () => {
    n = Math.imul(1664525, n) + 1013904223 >>> 0;
    return n / 4294967296;
  };
}

// Campaign kit is shared by the deployed squad. Each entry changes a tactical rule.
export const KITS = {
  counterpunch:{name:'Counterpunch',icon:'shield',doctrine:true,text:'Bank blocked damage, up to 3. Your next shot spends it as bonus damage.'},
  signalchain:{name:'Signal Chain',icon:'radio',doctrine:true,text:'Once per hand, a marked knockout marks another enemy and draws a card.'},
  flyingcolumn:{name:'Flying Column',icon:'boot',doctrine:true,text:'Once per hand, a screened advance of 3+ Ground refunds its order and draws a card.'},
  ironclad:{name:'Ironclad',icon:'shield',evolves:'counterpunch',price:2,text:'Start each battle with 2 Armor. A fully banked Counterpunch doubles your shot.'},
  redline:{name:'Redline',icon:'bolt',evolves:'signalchain',price:2,text:'All shots gain +1 damage. At 2 HP or lower the shooter deals double damage.'},
  doubletime:{name:'Double Time',icon:'boot',evolves:'flyingcolumn',price:2,text:'Your first Flying Column each battle grants a whole extra hand before the enemy can reply.'},
  boots: {name:'Courier boots', icon:'boot', text:'Move one tile farther on every order.'},
  shove: {name:'Heavy sling', icon:'shield', text:'Pin pushes its target back one open tile.'},
  snap: {name:'Fast bolt', icon:'bolt', text:'Your first Fire each battle uses just 1 AP and leaves remaining actions.'},
  relay: {name:'Signal flags', icon:'radio', text:'Your first Mark each turn costs 0 AP.'},
  cover: {name:'Fieldcraft', icon:'ridge', text:'Your first move onto sandbags each turn costs 0 AP.'},
  tag: {name:'Spotter lens', icon:'binoculars', text:'Pin also marks its target for another soldier’s next shot.'},
  guard: {name:'Helmet liner', icon:'shield', text:'Absorb the first incoming damage point each battle.'},
  rally: {name:'Second wind', icon:'medal', rare:true, text:'Your first knockout each turn returns 1 AP to its soldier.'},
  veil: {name:'Smoke pouch', icon:'smoke', rare:true, text:'The lead soldier carries smoke. Your first smoke each turn costs 0 AP.'}
};
export const KIT_CARDS = {ironclad:'brace',redline:'volley',doubletime:'rush',counterpunch:'brace',signalchain:'volley',flyingcolumn:'rush',boots:'rush',shove:'pin',snap:'snapfire',veil:'smoke',guard:'brace',cover:'rush',relay:'spot',tag:'volley',rally:'rally'};
export function nextLegend(s){
  return Object.keys(KITS).find(k=>KITS[k].evolves&&s.gear.includes(KITS[k].evolves)&&!s.gear.includes(k));
}
export function buyLegend(s,k){
  if(!KITS[k]?.evolves)return;
  if(k!==nextLegend(s)||s.supply<KITS[k].price)throw Error('This upgrade needs its doctrine and '+KITS[k].price+' supplies.');
  s.supply-=KITS[k].price;
}
export function doctrineChoices(s,rare=false){
  const rng=seeded(s.run.seed^0x79ad19);
  const picks=Object.keys(KITS).filter(k=>KITS[k].doctrine).map(k=>({key:k,n:rng()}));
  return picks.sort((a,b)=>a.n-b.n).slice(0,rare?3:2).map(item=>item.key);
}
export const STARTERS = ['boots','shove','snap'];
export const CONDITIONS = {
  mist:{name:'Morning mist', text:'A smoke screen covers the approach through enemy phase one.'},
  headstart:{name:'Head start', text:'Your squad moves one extra tile per order on turn one.'},
  courier:{name:'Late courier', text:'The rare satchel stays on the field through turn four.'}
};
