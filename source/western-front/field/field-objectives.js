/* Landmark rules. Route previews, combat forecasts and committed turns share these functions. */
(function (root, build) {
  const api = build();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FieldObjectives = api;
})(globalThis, function () {
  'use strict';

  const missions = {
    bridge: {
      id: 'convoy', name: 'Bring the convoy across', goal: 3, unit: 'trucks',
      text: 'Each 3 guard escorts one truck. Get three across to take the bridge.',
      gain: turn => Math.floor(turn.guard / 3)
    },
    ridge: {
      id: 'relay', name: 'Reconnect the relay', goal: 3, unit: 'signals',
      text: 'Each different powered number sends a signal. Send three to secure the ridge.',
      gain: turn => new Set((turn.allFaces || turn.rolls).filter(die => die.level > 0).map(die => die.value)).size
    },
    village: {
      id: 'evacuation', name: 'Bring the village home', goal: 3, unit: 'groups',
      text: 'Each reserved order brings one group home when you commit. Bring home three.',
      gain: turn => Math.max(0, turn.orders)
    },
    marsh: {
      id: 'causeway', name: 'Mark the causeway', goal: 4, unit: 'markers',
      text: 'Each die showing 1, 2 or 3 places a marker. Place four to open the causeway.',
      gain: turn => turn.rolls.filter(die => die.value <= 3).length
    },
    depot: {
      id: 'manifest', name: 'Recover the manifests', goal: 3, unit: 'crates',
      text: 'Each matching number shared by two die types recovers one crate. Recover three.',
      gain(turn) {
        const types = new Map();
        for (const die of turn.allFaces || turn.rolls) {
          if (!types.has(die.value)) types.set(die.value, new Set());
          types.get(die.value).add(die.type);
        }
        return [...types.values()].filter(group => group.size > 1).length;
      }
    }
  };

  const stops = [
    {id:'aid-post', name:'Orchard aid post', text:'A covered wagon waits under the trees. Choose what to carry on.',
     choices:[
       {id:'rest',name:'Rest the squad',text:'Each living soldier heals 5 HP.',heal:5},
       {id:'take',name:'Take the spare crates',text:'Gain 4 supply.',reward:4}
     ]},
    {id:'switchboard',name:'Telephone exchange',text:'The field exchange has one working line. Choose who gets the call.',
     choices:[
       {id:'signal',name:'Call ahead',text:'Gain one extra order on the first turn of the next fight.',orders:1},
       {id:'request',name:'Request provisions',text:'Gain 3 supply.',reward:3}
     ]},
    {id:'ferry',name:'Last ferry',text:'The ferryman has room for either the squad or its cargo on the first crossing.',
     choices:[
       {id:'berth',name:'Take the covered berths',text:'Each living soldier heals 3 HP. Gain 1 supply.',heal:3,reward:1},
       {id:'salvage',name:'Salvage the cargo',text:'Gain 6 supply. Each soldier loses 2 HP, down to a minimum of 1.',heal:-2,reward:6}
     ]},
    {id:'courier',name:'Courier at the mill',text:'A courier has maps of the next sector. You can buy them or carry his dispatches.',
     choices:[
       {id:'maps',name:'Buy the marked maps',text:'Pay 2 supply. Gain two extra orders on the first turn of the next fight.',cost:2,orders:2},
       {id:'dispatch',name:'Carry the dispatches',text:'Gain 4 supply.',reward:4}
     ]}
  ];

  // Each fork has at most one quiet stop; the two scheduled stops use different lanes.
  function forRoute(route, step, seed) {
    if (!route || route.boss || route.fort || route.kind === 'fort') return null;
    const rank = Number(step) || 0;
    const index = ((rank - 1) % 6 + 6) % 6;
    if (index === 5) return null;
    const sector = Math.floor(Math.max(0,rank-1)/6);
    const salt = (Number(seed) >>> 0) + sector;
    if ((index === 1 || index === 3) && route.lane === (salt + index) % 3) {
      const stop = stops[(salt + (index === 3 ? 1 : 0)) % stops.length];
      return {kind:'event', ...stop, choices:stop.choices.map(choice => ({...choice}))};
    }
    const mission = missions[route.terrain];
    if (!mission) return null;
    const {id,name,text,goal,unit} = mission;
    return {kind:'objective',id,name,text,goal,unit,progress:0};
  }

  function advance(objective, turn) {
    if (!objective || objective.kind !== 'objective') return null;
    const mission = Object.values(missions).find(rule => rule.id === objective.id);
    if (!mission) return null;
    const before = Math.max(0,Math.min(objective.goal,objective.progress || 0));
    const progress = Math.min(objective.goal,before+mission.gain(turn));
    return {progress, complete:progress >= objective.goal, detail:`${before} → ${progress}/${objective.goal} ${objective.unit}`};
  }

  const patrols = {
    armor:{id:'armor',name:'Armored car',text:'Two attack dice totaling 9 break its armor. Otherwise it blocks 6 damage.'},
    overwatch:{id:'overwatch',name:'Overwatch',text:'The highest enemy die is watched. Each of your first two matches adds 3 incoming damage.'},
    rush:{id:'rush',name:'Rush',text:'Stop the rush with two attack dice showing 1 or 2. Otherwise the patrol adds 5 damage.'}
  };
  const patrolByTerrain = {
    road:patrols.armor,ridge:patrols.armor,bridge:patrols.armor,
    woods:patrols.overwatch,village:patrols.overwatch,
    marsh:patrols.rush,depot:patrols.rush
  };

  function patrolRule(route) {
    if(!route || route.fort || route.objective?.kind==='event' || (route.sector===1 && route.step===1))return null;
    return patrolByTerrain[route.terrain] || null;
  }

  function patrolReply(rule,hand,enemy) {
    if(!rule || !enemy.length)return null;
    let contributing=[],attack=0,incoming=0,detail;
    switch(rule.id){
      case 'armor': {
        for(let i=0;i<hand.length;i++){
          const other=hand.slice(i+1).find(d=>d.value+hand[i].value===9);
          if(other){contributing=[hand[i],other];break;}
        }
        if(contributing.length)detail=contributing[0].value+' + '+contributing[1].value+' = 9 · Armor broken';
        else{attack=-6;detail='Blocks 6 damage · Need two dice totaling 9';}
        break;
      }
      case 'overwatch': {
        const watched=Math.max(...enemy);
        contributing=hand.filter(d=>d.value===watched).slice(0,2);
        incoming=3*contributing.length;
        detail='Watching '+watched+' · '+(incoming?'+'+incoming+' incoming':'No matches, no extra damage');
        break;
      }
      case 'rush':
        contributing=hand.filter(d=>d.value<=2).slice(0,2);
        if(contributing.length===2)detail='Two low dice · Rush stopped';
        else{incoming=5;detail=contributing.length+'/2 low dice (1 or 2) · +5 incoming';}
        break;
      default:return null;
    }
    return {id:rule.id,name:rule.name,met:attack===0 && incoming===0,attack,incoming,detail,
      dice:contributing.map(d=>d.id)};
  }

  const forts = [
    {id:'bells',name:'The alarm bell',text:'Match the highest enemy die to block 3. An unanswered bell adds 2 incoming.'},
    {id:'gears',name:'The clock escapement',text:'Odd turns ask for odd pips, even turns ask for even. Three of the right parity add 5 attack. A miss adds 2 incoming.'},
    {id:'gates',name:'The twin gates',text:'Match the lowest and highest enemy dice with two separate dice for 7 attack. A sealed gate adds 2 incoming.'},
    {id:'rail',name:'The station clock',text:'Meet the sum of the first two enemy dice with any two of yours for 4 guard. A miss adds 2 incoming.'},
    {id:'tide',name:'The tide gauge',text:'Keep exactly one die through a reroll to block its pip. Keeping three or more through a reroll adds 3 incoming.'}
  ];

  function fortRule(sector,guidedLanding=false) {
    if(guidedLanding && sector===1) return {
      id:'landing-bell',name:'Alarm bell',
      text:'Match the highest enemy die to block 6. If you miss, the garrison adds 10 damage.'
    };
    return {...forts[(Math.max(1,sector)-1)%forts.length]};
  }

  function fortReply(rule, hand, enemy, turn) {
    if (!rule || !enemy.length) return null;
    const pips=hand.map(die => die.value);
    const low=Math.min(...enemy), high=Math.max(...enemy);
    let attack=0, guard=0, incoming=0, detail='';
    switch (rule.id) {
      case 'landing-bell':
        if(pips.includes(high)){guard=6;detail='Matched '+high+' · Bell silent · 6 extra block';}
        else {incoming=10;detail='Alarm: +10 incoming. Match '+high+' to silence it.';}
        break;
      case 'bells':
        if (pips.includes(high)) {guard=3; detail='Answered '+high+' · +3 guard';}
        else {incoming=2; detail='Match '+high+' · +2 incoming until answered';}
        break;
      case 'gears': {
        const parity=turn%2, needed=parity?'odd':'even';
        if(pips.filter(pip=>pip%2===parity).length>=3){attack=5; detail='Three '+needed+' pips · +5 attack';}
        else {incoming=2; detail='Need three '+needed+' pips · +2 incoming';}
        break;
      }
      case 'gates':
        if (pips.some((a,i)=>a===low && pips.some((b,j)=>i!==j && b===high))) {
          attack=7; detail='Both gates open · +7 attack';
        } else {incoming=2; detail='Match '+low+' and '+high+' separately · +2 incoming';}
        break;
      case 'rail': {
        const sum=enemy[0]+enemy[1];
        if(pips.some((a,i)=>pips.slice(i+1).some(b=>a+b===sum))){guard=4; detail='Pair totals '+sum+' · +4 guard';}
        else {incoming=2; detail='Need two dice totaling '+sum+' · +2 incoming';}
        break;
      }
      case 'tide': {
        const kept=hand.filter(die=>die.kept);
        if(kept.length===1){guard=kept[0].value; detail='One kept die · +'+guard+' guard';}
        else if(kept.length>=3){incoming=3; detail='Crowded dock · +3 incoming';}
        else detail='Keep exactly one die through a reroll for guard';
        break;
      }
      default: return null;
    }
    return {attack,guard,incoming,detail};
  }

  return {forRoute, advance, patrolRule, patrolReply, fortRule, fortReply};
});
