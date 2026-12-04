// A deck entry is one equally weighted face on every command die.
function rollCard(name,family,art,line,rule,rarity='Basic'){
  return {name,family,art,line,rule,rarity};
}
export const rollCards={
  rifle:rollCard('Rifle section','troop','rifle','2 hits','Deals 2 hits. A rifle section in the set adds 1 hit to every crewed Garand.'),
  scout:rollCard('Scouts','troop','scout','2 ground','Takes 2 ground. Scouts add 1 ground to every crewed carbine.'),
  sapper:rollCard('Engineers','troop','engineer','1 hit · 2 cover','Deals 1 hit and gives 2 cover. Engineers improve smoke and make supply drops give cover.'),
  mark:rollCard('Spotter call','tactic','glasses','Crew · 2–4 hits','Needs a troop in the set. Deals 2 hits, or 4 if a weapon is crewed.'),
  smoke:rollCard('Smoke screen','tactic','smoke','2 cover solo','Gives 2 cover even alone. With a troop, also take 1 ground. Engineers add 1 cover.'),
  cache:rollCard('Supply drop','tactic','crate','1 supply solo','Earns 1 supply even alone. Engineers also give 1 cover. Spend supply in the field shop.'),
  m1:rollCard('M1 Garand','weapon','rifle','Crew · 4 hits','One troop operates one weapon. Deals 4 hits, plus 1 with a rifle section in the set.'),
  carbine:rollCard('M1 carbine','weapon','rifle','Crew · 2 hits, 2 ground','Needs a free troop. Deals 2 hits and takes 2 ground. Scouts add 1 ground.'),
  medic:rollCard('Field medics','troop','medic','2 healing · 1 cover','Recovers up to 2 troops and gives 1 cover. Can crew a weapon.','Rare'),
  radio:rollCard('Radio operator','troop','radio','1 ground · 1 cover','Takes 1 ground and gives 1 cover. Each tactic in the set adds 1 hit.','Rare'),
  driver:rollCard('Motor section','troop','engineer','2 ground · 1 hit','Takes 2 ground and deals 1 hit. If a half-track is crewed, also takes 2 ground.','Rare'),
  leader:rollCard('Lt. Vale','troop','scout','1 hit, ground & cover','Adds 1 hit, 1 ground and 1 cover. Each other troop adds 1 extra hit.','Unique'),
  halftrack:rollCard('Half-track','weapon','crate','Crew · 5 hits, 3 cover','Needs a free troop. Deals 5 hits and gives 3 cover.','Rare'),
  scope:rollCard('Field glasses','weapon','glasses','Crew · 3 ground','Needs a free troop. Takes 3 ground, or 6 with Spotter call.','Rare'),
  bridge:rollCard('Bridge kit','weapon','boots','Crew · 4 ground','Needs a free troop. Takes 4 ground. Engineers add 2 cover.','Rare'),
  relay:rollCard('Supply relay','tactic','radio','1 supply solo','Earns 1 supply even alone. A different tactic in the set also adds 3 ground.','Rare'),
  colors:rollCard('Company colors','tactic','helmet','Two troop types · 6 hits','With two different troop types, adds 6 hits and 3 cover.','Unique'),
  atlas:rollCard('Pathfinder atlas','tactic','map','Scout + weapon · 7 ground','With Scouts and a crewed weapon, takes 7 ground. Otherwise gives 1 cover.','Unique')
};
export const numberIds=Array.from({length:6},(_,i)=>'pip'+(i+1));
for(const [i,id] of numberIds.entries()){
  rollCards[id]={...rollCard('Number '+(i+1),'number','pips','Powers a symbol','The highest number adds damage to an active attack. A pair or triple can repeat a symbol. A straight doubles the symbols’ ground and cover.'),pip:i+1};
}
export const rollChoices={troop:['rifle','scout','sapper'],tactic:['mark','smoke','cache'],weapon:['m1','carbine']};
export const rollDefault={troop:'rifle',tactic:'mark',weapon:'m1'};
export function rollKitOK(kit){
  return !!kit&&Object.entries(rollChoices).every(([family,ids])=>ids.includes(kit[family]));
}
export function rollDeck(loadout=rollDefault){
  if(!rollKitOK(loadout))throw Error('Choose a troop, tactic and weapon.');
  const otherTactic={mark:'smoke',smoke:'cache',cache:'mark'};
  return [loadout.troop,loadout.troop,...rollChoices.troop,loadout.tactic,loadout.tactic,otherTactic[loadout.tactic],loadout.weapon,loadout.weapon];
}
// A rank adds one point to the face's primary effect when that effect activates.
export const rollRankAxis={rifle:'hits',scout:'ground',sapper:'cover',mark:'hits',smoke:'cover',cache:'supply',m1:'hits',carbine:'hits',medic:'heal',radio:'cover',driver:'ground',leader:'hits',halftrack:'hits',scope:'ground',bridge:'ground',relay:'supply',colors:'hits',atlas:'ground'};
export const rollTrainingOffers=[
  {id:'reserve',name:'Reserve roster',rule:'Start each run with 2 more troops per rank.',prices:[3,7,13],runs:0,legacy:true},
  {id:'fund',name:'Supply train',rule:'Start with 2 more supply per rank.',prices:[4,9],runs:1,legacy:true},
  {id:'radio',name:'Signal school',rule:'Radio operators can appear in field shops from the first position.',prices:[6],runs:2,legacy:true,specialist:true},
  {id:'motor',name:'Motor pool',rule:'Half-tracks and motor sections can appear in field shops from the first position.',prices:[9],best:5,legacy:true,specialist:true},
  {id:'leader',name:'Officer school',rule:'Add Lt. Vale to the unique faces that can appear from the third field shop.',prices:[12],best:8,legacy:true,specialist:true},
  {id:'reroll',name:'Third roll',rule:'Reroll loose dice a second time every turn.',prices:[16],runs:3,best:4},
  {id:'slot',name:'Fifth die',rule:'Roll and play five slots every turn.',prices:[28],runs:5,best:8,wins:1}
];

// Every link uses one active copy of each named face, once per set.
export const rollLinks=[
  {key:'called',name:'Called shot',ids:['rifle','m1','mark'],source:'m1',from:'hits',axis:'hits',divisor:2,rule:'Add half the Garand’s hits again, rounded down.'},
  {key:'trail',name:'Covered advance',ids:['scout','carbine','smoke'],source:'scout',from:'ground',axis:'ground',divisor:1,rule:'Count one Scout’s ground a second time.'},
  {key:'crossing',name:'Supply crossing',ids:['sapper','bridge','cache'],source:'sapper',from:'cover',axis:'supply',divisor:2,rule:'Earn 1 extra supply per 2 cover on one Engineer.'}
];

// Faces are stored in die order; duplicate symbols occupy separate physical sides.
export const dieBases={
  line:{name:'Line',color:'#93a96b',faces:['rifle','rifle','rifle','sapper','m1','smoke']},
  arms:{name:'Arsenal',color:'#80a5c5',faces:['m1','m1','m1','carbine','rifle','cache']},
  signals:{name:'Signal',color:'#d6a961',faces:['mark','mark','mark','smoke','cache','scout']},
  recon:{name:'Recon',color:'#78b4a8',faces:['scout','scout','carbine','rifle','smoke','sapper']},
  works:{name:'Engineer',color:'#c1886d',faces:['sapper','sapper','sapper','smoke','cache','m1']},
  support:{name:'Supply',color:'#ae93bb',faces:['cache','cache','rifle','scout','smoke','carbine']}
};
dieBases.numbers={name:'Number die',color:'#ceb57e',faces:numberIds};
const mixedSides={
  line:['rifle','rifle','sapper','scout','pip4','pip2'],
  arms:['m1','m1','carbine','rifle','pip4','pip3'],
  signals:['mark','smoke','mark','smoke','pip4','pip5'],
  recon:['scout','scout','sapper','carbine','pip4','pip6'],
  works:['sapper','sapper','smoke','m1','pip4','pip1'],
  support:['cache','cache','scout','rifle','pip4','pip5'],
  numbers:numberIds
};
export function baseSides(id,mixed){return mixed?mixedSides[id]:dieBases[id].faces;}
export const issuedDice=['line','arms','signals','recon','works'];
export function dieFaces(r,i){return r.deck.slice(i*6,i*6+6);}
export const damageTerm=s=>String(s).replace(/\bhits?\b/gi,word=>word[0]==='H'?'Damage':'damage');
export function validBases(ids,width){return Array.isArray(ids)&&ids.length===width&&ids.every(id=>typeof id==='string'&&Object.hasOwn(dieBases,id));}

// Assign each ingredient to a different die, since only one side per die can land.
export function recipeFits(r,ingredients){
  if(!r.bases)return ingredients.every(id=>r.deck.includes(id));
  function assign(at,used){
    if(at===ingredients.length)return true;
    return r.bases.some((_,i)=>!(used&(1<<i))&&dieFaces(r,i).includes(ingredients[at])&&assign(at+1,used|(1<<i)));
  }
  return assign(0,0);
}
