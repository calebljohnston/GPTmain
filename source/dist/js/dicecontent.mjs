const card = (name, kind, art, text) => ({name,kind,art,text});
export const SQUADS = {
  rifle: card('Rifle squad','Troops','soldier-rifle','Once each roll, raise one die by 1.'),
  scout: card('Scouts','Troops','soldier-scout','Once each roll, reroll one of your dice.'),
  engineer: card('Engineers','Troops','soldier-sapper','Add 1 whenever you attack with two dice.'),
  medic: card('Field medics','Troops','soldier-medic','Prevent your first troop loss each battle.'),
  driver: card('Motor crew','Troops','truck','Start every battle with one extra die.'),
  veteran: card('Veterans','Troops','soldier-rifle','A single die wins ties when it shows 4 or more.')
};
export const KIT = {
  glass: card('Binoculars','Gear','item-lens','Reroll one of your dice.'),
  riflekit: card('Service rifle','Weapon','rifle','Raise one of your dice by 2, up to 6.'),
  regroup: card('Regroup','Tactic','item-map','Reroll all your unused dice.'),
  jeep: card('Scout jeep','Vehicle','truck','Roll one extra die this round.'),
  turn: card('Change of plan','Tactic','route','Flip a die to its opposite face. A 1 becomes a 6.'),
  splint: card('Medical bag','Gear','medical','Prevent the next troop loss this battle.'),
  courier: card('Dispatch rider','Vehicle','truck','Bring back one die you already used this roll.'),
  restock: card('Spare kit','Gear','crate','Use a different spent equipment card again.'),
  signal: card('Field radio','Gear','radio','Set one of your dice to 5.'),
  wait: card('Diversion','Tactic','flag','Set aside one enemy die for this roll. That enemy stays at the position.')
};
export const PERKS = {
  vale: card('Sgt. June Vale','Hero','soldier-scout','Every friendly reroll gets +1, up to 6.'),
  truck: card('Supply truck','Vehicle','truck','Carry one extra equipment card into each battle.'),
  ward: card('Lt. Nell Ward','Hero','soldier-medic','Prevent the first troop loss in every battle.'),
  heavy: card('Match rifle','Weapon','rifle','Single dice win ties, even against a 6.'),
  team: card('Teamwork','Tactic','squad','Your first two-dice win each roll returns the lower die.'),
  steady: card('Steady hands','Tactic','target','Your first single-die win each roll raises your lowest unused die by 1.'),
  motor: card('Armored car','Vehicle','truck','Roll one extra die at the start of each battle.'),
  bell: card('Cpl. Tom Bell','Hero','soldier-rifle','Once each roll, a winning single 6 can be used again.'),
  payday: card('Supply convoy','Vehicle','crate','Earn 2 extra supplies each time you take a position.'),
  stars: card('Twin stars','Legendary tactic','squad','Once per roll, win with two matching dice to keep both.'),
  compass: card('Lucky compass','Legendary gear','item-lens','Once per roll, a reroll that lands on 6 brings back your highest spent die.'),
  fitter: card('Field workshop','Gear','settings','When your squad or equipment raises or sets a die, add 1 more, up to 6.')
};
export const SITES = {
  hill:{name:'Hill 24',art:'ridge',enemies:3,rounds:3,perk:'vale',pay:2},
  depot:{name:'Rail depot',art:'depot',enemies:4,rounds:3,perk:'truck',pay:3,red:3},
  ford:{name:'Alder Ford',art:'crossing',enemies:3,rounds:3,perk:'ward',pay:2},
  yard:{name:'Motor yard',art:'depot',enemies:4,rounds:3,perk:'motor',pay:3,red:3},
  post:{name:'Lookout post',art:'ridge',enemies:4,rounds:3,perk:'heavy',pay:3},
  station:{name:'Bellamy Station',art:'camp',enemies:4,rounds:3,perk:'bell',pay:3},
  relay:{name:'Mill relay',art:'battery',enemies:3,rounds:3,perk:'fitter',pay:2},
  road:{name:'East Road',art:'crossing',enemies:3,rounds:3,perk:'payday',pay:2},
  ridge:{name:'Raven Ridge',art:'battery',enemies:6,rounds:3,red:3,perk:null,pay:0}
};
export const JOBS = {
  crate:{name:'Collect the supply drop',art:'crate',need:4,text:'Set aside one die of 4 or higher.',reward:'4 supplies'},
  rescue:{name:'Bring back the stragglers',art:'medical',need:5,text:'Set aside one die of 5 or higher.',reward:'3 troops'},
  radio:{name:'Repair the relay',art:'radio',need:6,text:'Set aside a 6.',reward:'a permanent company card'},
  colors:{name:'Recover the colors',art:'flag',perk:'stars',text:'On roll 1, set aside two matching dice.',reward:'Twin stars'},
  case:{name:'Find the lost dispatch case',art:'item-lens',perk:'compass',text:'On roll 1, set aside a 1 and a 6.',reward:'Lucky compass'}
};
export const CARDS = {...SQUADS,...KIT,...PERKS};

export const REUSABLE = ['glass','riflekit','turn'];
