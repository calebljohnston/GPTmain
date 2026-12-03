// Each sector has ten positions. Its last position uses the sector's boss rule.
export const regions = [
  {name:'Normandy',boss:'The Long Battery',art:'battery',rule:'The battery adds 3 pressure every third turn.',places:['Beach Exit','Orchard Lane','Flooded Pasture','Stone Farm','Market Square','Mill Crossing','Signal Hill','Rail Siding','Cliff Road','The Long Battery']},
  {name:'Northern France',boss:'The Iron Convoy',art:'depot',rule:'The convoy takes back 2 ground after every surviving turn.',places:['Chalk Lane','Old Viaduct','Canal Locks','Apple Yard','Freight Depot','Abbey Road','River Road','North Station','Convoy Pass','The Iron Convoy']},
  {name:'The Ardennes',boss:'The Winter Line',art:'ridge',rule:'Each unshielded loss also costs 2 ground.',places:['Fir Hollow','Snow Road','Relay Post','Frozen Ford','Pine Ridge','Stone Chapel','East Wood','Forest Depot','White Pass','The Winter Line']},
  {name:'The Rhineland',boss:'The River Gate',art:'crossing',rule:'A surviving gate repairs 4 defense whenever you gain no ground.',places:['West Bank','Ferry Yard','Canal Bend','Watch Hill','Factory Gates','Signal House','Quarry Road','River Station','East Span','The River Gate']},
  {name:'Bavaria',boss:'The Alpine Redoubt',art:'battery',rule:'The redoubt alternates between absorbing 3 hits on odd turns and blocking 3 ground on even turns.',places:['Foothill Road','Old Town','Timber Yard','Mountain Rail','Slate Bridge','Hill Station','Alpine Lake','High Road','Summit Pass','The Alpine Redoubt']}
];
export const fronts = {
  farm:{name:'Open country',art:'pasture',rule:'Ground is easier to take here.',ground:-2,def:2},
  town:{name:'Built-up town',art:'depot',rule:'Less defense to break. More ground to take.',ground:2,def:-2},
  bridge:{name:'River crossing',art:'crossing',rule:'The first enemy reply each battle has 2 extra pressure.',ground:0,def:0},
  hill:{name:'High ground',art:'ridge',rule:'The enemy repairs 2 defense on a turn you gain no ground.',ground:0,def:0}
};
export const patterns = {
  push:{name:'Countermove',note:'Takes back 2 ground.',ground:2,pressure:-1,repair:0},
  fire:{name:'Heavy pressure',note:'Commits everything to troop losses.',ground:0,pressure:2,repair:0},
  mend:{name:'Regroup',note:'Repairs 3 defense.',ground:0,pressure:-2,repair:3},
  press:{name:'Steady pressure',note:'Holds the line.',ground:0,pressure:0,repair:0}
};
export const variants = [
  {name:'Deep reserves',note:'+4 starting defense.',def:4,ground:0,pressure:0},
  {name:'Long approach',note:'+3 ground to capture.',def:0,ground:3,pressure:0},
  {name:'Veteran garrison',note:'+1 pressure each turn.',def:0,ground:0,pressure:1}
];
// cost is the number of orders a card occupies in a turn.
export const cards = {
  rifle:{name:'Rifle section',type:'Squad',art:'rifle',cost:1,desc:'Deploy for 2 hits. With the M1, every volley hits twice more.'},
  scout:{name:'Scouts',type:'Squad',art:'scout',cost:1,desc:'Deploy for 2 ground. Every Move card takes 1 extra ground.'},
  sapper:{name:'Engineers',type:'Squad',art:'engineer',cost:1,desc:'Deploy for 3 cover. Convert up to 3 cover into extra hits each turn. Keep the cover.'},
  medic:{name:'Field medics',type:'Squad',art:'medic',cost:1,desc:'Deploy for 2 cover. While leading, play a Move and an Order together to recover 2 troops.'},
  m1:{name:'M1 Garand',type:'Weapon',art:'rifle',cost:1,desc:'Equip for 1 hit. Adds 2 hits to the squad volley every turn.'},
  boots:{name:'Marching kit',type:'Gear',art:'boots',cost:1,desc:'Equip for 1 ground. Takes 2 ground every turn. Replaces current gear.'},
  scope:{name:'Field glasses',type:'Gear',art:'glasses',cost:1,desc:'Equip for 1 ground. A marked enemy grants 3 ground at resolution.'},
  volley:{name:'Volley',type:'Order',art:'rifle',cost:1,desc:'Deal 4 hits. If marked first, deal 4 extra hits and consume the mark.'},
  mark:{name:'Spotter',type:'Order',art:'glasses',cost:1,desc:'Mark the enemy and take 1 ground. Volley or a squad volley can use the mark.'},
  move:{name:'Advance',type:'Move',art:'boots',cost:1,desc:'Take 3 ground. Scouts add 1 ground.'},
  smoke:{name:'Smoke screen',type:'Move',art:'smoke',cost:1,desc:'Gain 3 cover and take 1 ground. Scouts add 1 ground.'},
  brace:{name:'Dig in',type:'Order',art:'helmet',cost:1,desc:'Gain 5 cover for this turn.'},
  rush:{name:'Forced march',type:'Move',art:'map',cost:2,desc:'Take 7 ground. Lose 2 troops immediately. The cost can end the run.'},
  cable:{name:'Bridge kit',type:'Gear',art:'radio',cost:1,desc:'Gain 2 cover now. At 3 or more cover, take 3 ground each turn.'},
  rally:{name:'Rally',type:'Order',art:'medic',cost:1,desc:'Gain 2 cover. With a squad card earlier in this plan, recover 2 troops.'},
  radio:{name:'Radio operator',type:'Squad',art:'radio',cost:1,desc:'Deploy for 2 cover. Each turn with two Order cards, deal 4 extra hits.'},
  relay:{name:'Relay orders',type:'Order',art:'radio',cost:1,desc:'Take 2 ground and draw 1 extra card next turn.'},
  halftrack:{name:'Half-track',type:'Vehicle',art:'crate',cost:2,desc:'Equip for 2 cover. Each turn add 3 hits and 2 cover.'},
  driver:{name:'Motor section',type:'Squad',art:'engineer',cost:1,desc:'Deploy for 2 ground. With a vehicle, add 3 ground and 2 hits each turn.'},
  leader:{name:'Lt. Vale',type:'Squad',art:'scout',cost:1,desc:'Deploy for 2 hits. Each turn with both a Move and an Order, add 3 ground and 3 cover.'},
  twin:{name:'Double issue',type:'Order',art:'crate',cost:2,desc:'With a weapon, deal 9 hits. With other gear, gain 5 cover and 3 ground.'},
  colors:{name:'Company colors',type:'Gear',art:'helmet',cost:1,desc:'Legendary. Gain 2 cover now. Playing a squad before an Order grants 6 hits and 3 ground each turn.'},
  atlas:{name:'Pathfinder atlas',type:'Gear',art:'map',cost:1,desc:'Legendary. Take 2 ground now. A Move played after marking takes 6 extra ground each turn.'}
};
export const starters=['rifle','scout','m1','move','rush','volley','volley','smoke','brace','mark','sapper','boots'];
export const stock=['rifle','scout','sapper','m1','boots','scope','volley','mark','move','smoke','brace','rush','cable','rally','relay','twin'];
export const hqItems=[
  {id:'reserve',name:'Reserve roster',desc:'Start each operation with 2 more troops per rank.',prices:[3,7,13],runs:0},
  {id:'fund',name:'Supply train',desc:'Start each operation with 2 more supply per rank.',prices:[4,9],runs:1},
  {id:'radio',name:'Signal school',desc:'Unlock the Signal formation and Radio operators in shops.',prices:[6],runs:2},
  {id:'motor',name:'Motor pool',desc:'Unlock the Motor formation, Half-tracks and Motor sections.',prices:[9],best:5},
  {id:'leader',name:'Officer school',desc:'Unlock Vale’s formation and add her to shop stock.',prices:[12],best:8},
  {id:'drill',name:'Rifle drill',desc:'Your M1 Garand starts each operation at rank 2.',prices:[12],wins:1}
];
export const missions={
  escort:{name:'Bring them home',text:'Earn 2 troops by taking 4 ground with at least 3 cover in one turn.'},
  courier:{name:'Courier satchel',text:'Earn 2 supply by taking the position with Scouts deployed.'},
  stores:{name:'Recover the stores',text:'Earn 2 supply by winning with 4 cover or more.'}
};
export function rankText(id){
  if(cards[id].type==='Squad')return 'Stronger deployment and +1 to every squad volley.';
  const text={m1:'+1 equip hit and +1 hit every turn.',boots:'+1 equip ground and +1 ground every turn.',scope:'+1 equip ground and +1 marked ground.',volley:'+1 hit each play.',mark:'+1 ground and +1 marked volley bonus.',move:'+1 ground each play.',smoke:'+1 cover each play.',brace:'+1 cover each play.',rush:'+2 ground each play.',cable:'+1 equip cover and +1 crossing ground.',rally:'+1 cover and +1 troop on a squad rally.',relay:'+1 ground each play.',halftrack:'+1 equip cover and +1 hit each turn.',twin:'+2 weapon hits or +1 cover and +1 ground.',colors:'+1 cover when equipped.',atlas:'+1 ground when equipped.'};
  return text[id];
}

export const contracts={
  colors:'Play a squad card before an Order in the same turn.',
  atlas:'Play Spotter before a Move in the same turn.'
};
