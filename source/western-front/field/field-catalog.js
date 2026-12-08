// Field effects read the committed tray. Printed pips survive every pattern substitution.
(function (root, factory) {
  const catalog = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = catalog;
  root.FieldCatalog = catalog;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const roster = [];
  const rules = new Map();
  const shapes = new Map();
  const byId = Object.create(null);

  // The number is the farthest position captured in one run. Every sixth position is a fort.
  const discoveries=[
    [], ['char-wynn'], ['w-enfield'], ['t-false-papers','g-cycle'],
    ['char-keys'], ['w-bren'], ['char-noor','w-bar','t-defer','g-platoon'],
    ['t-cold-start'], ['char-ash'], ['w-thompson'], ['char-park','t-leapfrog'], ['w-m3'],
    ['char-ford','w-mas','t-night-shift','g-hauler'], ['t-requisition'], ['char-rook'],
    ['w-mosin'], ['char-moss','t-mirror'], ['w-welrod'],
    ['char-north','w-lewis','t-double-entry','g-halftrack'], ['t-salvage'], ['char-finch'],
    ['w-johnson','g-workbench'], ['char-graves','t-harbor'], ['w-vickers'],
    ['char-bell','w-springfield','t-reserve','g-car'], ['t-roll-call'], ['char-draper'],
    ['w-beretta'], ['char-chen','t-switchback'], ['w-ppsh'],
    ['char-long','w-chatellerault','t-recall','g-crew'], ['t-last-post'], [],
    ['char-basri'], ['w-fg42'], ['t-crossing'], ['char-march','w-scotti','t-counterweight']
  ];
  const positions=new Map(discoveries.flatMap((ids,depth)=>ids.map(id=>[id,depth])));
  // One new die category at each of the first two positions. Later unlocks widen the roster.
  const openingChanges={
    'g-dressing':1, 't-field-notes':2, 'char-wynn':4, 'w-enfield':5,
    'w-sten':7, 'w-webley':8, 'char-reed':9, 't-close-ranks':11,
    'char-pike':13, 'g-radio':14, 't-rest':15, 't-supply-line':17
  };
  const emptyStats = Object.freeze({attack:0,guard:0,heal:0});
  function itemStats(id) {
    return byId[id]?.stats || emptyStats;
  }
  function statLabel(id) {
    const {attack,guard,heal} = itemStats(id);
    return [attack && attack+' attack', guard && guard+' block', heal && 'Heal '+heal+' HP'].filter(Boolean).join(' · ');
  }
  function entry(kind, id, name, base, family, milestone, pip, text, rule, shape) {
    const legacyUnlock = [0,1,2,3,6,9,12][milestone];
    const v5Unlock = milestone===0 ? 0 : positions.get(id);
    const unlock = openingChanges[id] ?? v5Unlock;
    const tier = milestone >= 6 ? 3 : milestone >= 3 ? 2 : milestone >= 1 ? 1 : 0;
    const item = Object.freeze({
      id, name, kind, family, tag: family, role: family, unlock, v5Unlock, legacyUnlock, tier, pip,
      text, description: text, stats: base ? Object.freeze({...emptyStats,...base}) : emptyStats
    });
    roster.push(item);
    byId[id] = item;
    if (rule) rules.set(id, rule);
    if (shape) shapes.set(id, shape);
  }
  const ch = (id, role, ...args) => entry('character', id, role, null, role, ...args);
  const gun = (id, name, attack, ...args) => entry('weapon', id, name, {attack}, ...args);
  const tac = (...args) => entry('tactic', ...args);
  const kit = (...args) => entry('gear', ...args);

  function counts(values) {
    const histogram = Array(7).fill(0);
    for (const value of values) histogram[value]++;
    return histogram;
  }
  function overlap(left, right) {
    const a = counts(left);
    const b = counts(right);
    return a.reduce((total, frequency, pip) => total + Math.min(frequency, b[pip]), 0);
  }
  function longestSequence(histogram) {
    let run = 0;
    let longest = 0;
    for (let pip = 1; pip <= 6; pip++) {
      run = histogram[pip] ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    return longest;
  }
  function matchedRanks(histogram, n) {
    return [1, 2, 3, 4, 5, 6].filter(pip => histogram[pip] >= n);
  }
  function matchCrosses(left, right) {
    return overlap(left.map(d => d.value), right.map(d => d.value));
  }
  function replaceHeld(ctx, pips, from, to) {
    return pips.map((pip, i) => ctx.rolls[i].held && pip === from ? to : pip);
  }
  function changeFirst(pips, index, value) {
    return pips.map((pip, i) => i === index ? value : pip);
  }

  ch('char-lane', 'Scout', 0, 4,
    'Keep an order for 2 guard. Spend your last order for 3 attack.',
    c => c.actionsLeft ? {guard:2} : {attack:3});
  ch('char-ortiz', 'Field medic', 0, 1,
    'Each printed 1 heals 1. A pair of 1s also banks 3 guard for next exchange.',
    c => ({heal:c.raw[1], carryGuard:c.raw[1] >= 2 ? 3 : 0}));
  ch('char-reed', 'Interpreter', 0, 3,
    'Match every enemy die, one for one, to gain 4 guard and an extra order next exchange.',
    c => c.enemy.length && c.enemyMatches === c.enemy.length && {guard:4,nextActions:1});
  ch('char-pike', 'Lookout', 0, 5,
    'Commit without rerolling to bank 4 guard for next exchange. Reroll twice for 3 attack instead.',
    c => c.rerolls === 0 ? {carryGuard:4} : c.rerolls >= 2 && {attack:3});
  ch('char-keys', 'Code clerk', 1, 6,
    'Held 6s count as 1s for patterns. Each held printed 6 still grants 2 guard.',
    c => ({guard:2*c.held.filter(d => d.value === 6).length}),
    (c,p) => replaceHeld(c,p,6,1));
  ch('char-wynn', 'Sharpshooter', 1, 4,
    'Hold exactly one die. It adds its pip to attack if odd or twice its pip to guard if even.',
    c => {
      if (c.held.length !== 1) return;
      const pip = c.held[0].value;
      return pip % 2 ? {attack:pip} : {guard:2*pip};
    });
  ch('char-noor', 'Intelligence officer', 1, 3,
    'Repeat three printed pips from your previous exchange to heal 2. Repeat four for 5 attack as well.',
    c => c.repeated >= 3 && {heal:2, attack:c.repeated >= 4 ? 5 : 0});
  ch('char-ash', 'Sentry', 1, 2,
    'On odd exchanges each even pip adds 2 guard. On even exchanges each odd pip adds 2 attack.',
    c => c.turn % 2 ? {guard:2*c.evens} : {attack:2*c.odds});
  ch('char-park', 'Surveyor', 2, 5,
    'Five different attack numbers give 2 extra orders next turn.',
    c => c.rolls.length >= 4 && c.rawRanks.length === c.rolls.length && {nextActions:2});
  ch('char-ford', 'Paymaster', 2, 2,
    'Every 4 supply saved grants 2 guard, up to 6. At zero supply, gain 2 supply.',
    c => c.credits === 0 ? {credits:2} : {guard:Math.min(6,2*Math.floor(c.credits/4))});
  ch('char-rook', 'Decoder', 2, 1,
    'A printed 1 and 6 cancel incoming damage equal to the highest enemy pip.',
    c => c.raw[1] && c.raw[6] && {incoming:-c.enemyHigh});
  ch('char-moss', 'Pathfinder', 3, 5,
    'In woods or marsh, your lowest die copies your highest pip for patterns.',
    null, (c,p) => {
      if (!['woods','marsh'].includes(c.terrain) || !p.length) return p;
      return changeFirst(p,p.indexOf(Math.min(...p)), Math.max(...p));
    });
  ch('char-north', 'Mechanic', 3, 3,
    'Redraw a gear die for 3 block and 1 extra order next turn.',
    c => c.equips > 0 && {guard:3,nextActions:1});
  ch('char-finch', 'Signal operator', 3, 4,
    'Match two equipped dice with attack numbers. An odd attack total heals 2. An even total earns 2 supply.',
    c => c.gearRolls.filter(d=>c.raw[d.value]).length >= 2 && (c.sum % 2 ? {heal:2} : {credits:2}));
  ch('char-graves', 'Standard bearer', 3, 6,
    'At half health or lower, trade all base guard for twice that much attack.',
    c => c.hp*2 <= c.maxHp && {guard:-c.baseGuard,attack:2*c.baseGuard});
  ch('char-bell', 'Squad leader', 4, 2,
    'Each living squadmate after the first banks 2 guard. With three soldiers, matching any enemy pip also heals 2.',
    c => ({carryGuard:2*Math.max(0,c.squadSize-1),heal:c.squadSize >= 3 && c.enemyMatches ? 2 : 0}));
  ch('char-draper', 'Stretcher bearer', 4, 2,
    'After exactly one reroll, each unheld die absorbs 2 incoming damage, up to 6.',
    c => c.rerolls === 1 && {incoming:-Math.min(6,2*c.free.length)});
  ch('char-chen', 'Courier', 4, 5,
    'An unrerolled opener earns 3 supply. Later, hold two dice showing 1–3 to earn 1 supply.',
    c => c.turn === 1 ? c.rerolls === 0 && {credits:3}
      : c.held.filter(d => d.value <= 3).length >= 2 && {credits:1});
  ch('char-long', 'Armorer', 5, 4,
    'Power two kinds of dice among your attack dice and equipped items. Add their total power to attack and next turn’s guard.',
    c => c.powerTypes.size >= 2 && {attack:c.power,carryGuard:c.power});
  ch('char-basri', 'Cartographer', 6, 3,
    'On bridges and ridges, held dice score one pip higher for patterns. Six wraps to one.',
    null, (c,p) => ['bridge','ridge'].includes(c.terrain)
      ? p.map((v,i) => c.rolls[i].held ? v % 6 + 1 : v) : p);
  ch('char-march', 'Reservist', 6, 1,
    'If raw incoming would down you, gain 1 guard per different printed pip and heal 2.',
    c => c.targeted !== false && c.incoming >= c.hp && {guard:c.rawRanks.length,heal:2});

  gun('w-garand', 'M1 Garand', 6, 'Signature match', 0, 4,
    'On a powered Garand face, 2 or more matching attack dice add 6 attack. Fewer matches save 2 block for next turn.',
    c => {
      const faces = c.gearRolls.filter(d => d.source === 'w-garand' && d.level>0);
      if (!faces.length) return;
      return faces.some(d => c.raw[d.value] >= 2) ? {attack:6} : {carryGuard:2};
    });
  gun('w-carbine', 'M1 Carbine', 1, 'Singles', 0, 3,
    'Your highest unpaired printed pip adds its value to attack. With no singles, gain 4 guard.',
    c => {
      const singles = c.rawRanks.filter(v => c.raw[v] === 1);
      return singles.length ? {attack:Math.max(...singles)} : {guard:4};
    });
  gun('w-sten', 'Sten', 3, 'Split twos', 0, 2,
    'Held 2s score as 3s for patterns. An unheld printed 2 instead grants 2 attack.',
    c => ({attack:2*c.free.filter(d => d.value === 2).length}),
    (c,p) => replaceHeld(c,p,2,3));
  gun('w-webley', 'Webley Mk IV', 2, 'Quick draw', 0, 6,
    'Redraw a gear die this turn for 6 extra attack. Without a redraw, a kept 6 grants 3 block.',
    c => c.equips ? {attack:6} : c.held.some(d => d.value === 6) && {guard:3});
  gun('w-enfield', 'Lee–Enfield', 3, 'Split pairs', 1, 5,
    'Two different pattern pairs add both pair values to attack. If exactly one repeats, bank its value as guard.',
    c => c.pairs.length >= 2 ? {attack:c.pairs.at(-1)+c.pairs[0]} : c.pairs.length === 1 && {carryGuard:c.pairs[0]});
  gun('w-bren', 'Bren', 3, 'Hold line', 1, 4,
    'Hold a majority, leaving at least one die free. Each held die adds 2 attack.',
    c => c.held.length > c.free.length && c.free.length > 0 && {attack:2*c.held.length});
  gun('w-bar', 'Browning BAR', 2, 'Cadence', 1, 3,
    'Read dice from left to right. Each change from odd to even or even to odd adds 2 attack.',
    c => ({attack:2*c.values.slice(1).filter((v,i) => v % 2 !== c.values[i] % 2).length}));
  gun('w-thompson', 'Thompson', 4, 'Overflow', 1, 3,
    'Three or more equal pattern pips add 2 attack per outsider. Four or more equal pips add 4 more.',
    c => c.top >= 3 && {attack:2*(c.rolls.length-c.top)+(c.top >= 4 ? 4 : 0)});
  gun('w-m3', 'M3 Grease Gun', 3, 'Low draw', 2, 1,
    'When every printed pip is 4 or lower, add 7 attack. Every printed 1 also adds 1 guard.',
    c => ({attack:c.values.length && c.high <= 4 ? 7 : 0,guard:c.raw[1]}));
  gun('w-mas', 'MAS-36', 4, 'Exact sum', 2, 5,
    'Total 16, 17 or 18 for 6 attack. Exactly 17 also earns an order next exchange.',
    c => c.sum >= 16 && c.sum <= 18 && {attack:6,nextActions:c.sum === 17 ? 1 : 0});
  gun('w-mosin', 'Mosin–Nagant', 3, 'Enemy mirror', 2, 6,
    'Match the highest enemy pip. A held match adds its value to guard. A free match adds its value to attack.',
    c => {
      const pip = c.enemyHigh;
      return {guard:c.held.some(d => d.value === pip) ? pip : 0,attack:c.free.some(d => d.value === pip) ? pip : 0};
    });
  gun('w-welrod', 'Welrod', 2, 'Lone one', 3, 1,
    'Exactly one printed 1 cuts incoming damage in half, rounding in your favor. A second 1 breaks the effect.',
    c => c.raw[1] === 1 && {incoming:-Math.ceil(c.incoming/2)});
  gun('w-lewis', 'Lewis Gun', 3, 'Repeat fire', 3, 4,
    'Each die matching the previous exchange’s highest printed pip adds 3 attack.',
    c => c.previous.length && {attack:3*c.raw[Math.max(...c.previous)]});
  gun('w-johnson', 'Johnson M1941', 3, 'Overdrive', 3, 5,
    'Each reroll adds 4 attack and 2 incoming damage, up to two rerolls.',
    c => ({attack:4*Math.min(2,c.rerolls),incoming:2*Math.min(2,c.rerolls)}));
  gun('w-vickers', 'Vickers', 4, 'Supply feed', 3, 2,
    'Your equipped item’s die adds 3 attack per power level. A basic face saves 1 guard for next turn.',
    c => {
      const supply = c.gearRolls.filter(d => d.type === 'supply');
      return {attack:3*supply.reduce((sum,d) => sum+d.level,0), carryGuard:supply.filter(d => d.level === 0).length};
    });
  gun('w-springfield', 'Springfield M1903', 3, 'High mark', 4, 6,
    'Hold the unique highest printed die while every other die stays free to deal twice its pip in attack.',
    c => c.held.length === 1 && c.held[0].value === c.high && c.raw[c.high] === 1 && {attack:2*c.high});
  gun('w-beretta', 'Beretta M38', 3, 'Low ladder', 4, 2,
    'A pattern sequence beginning at 1 grants 2 attack per step, starting at three steps.',
    c => {
      let n = 0;
      while (n < 6 && c.scored[n+1]) n++;
      return n >= 3 && {attack:2*n};
    });
  gun('w-ppsh', 'PPSh-41', 4, 'One color', 4, 3,
    'Four or more printed dice of one parity deal 6 attack. A full hand of that parity earns 2 supply too.',
    c => Math.max(c.odds,c.evens) >= 4 && {attack:6,credits:!c.odds || !c.evens ? 2 : 0});
  gun('w-chatellerault', 'Châtellerault FM', 4, 'Brace', 5, 4,
    'On ridges and bridges, add your base guard to attack. Elsewhere, having an equipment item grants 2 guard.',
    c => ['ridge','bridge'].includes(c.terrain) ? {attack:c.baseGuard} : c.gearRolls.some(d=>d.type==='supply') && {guard:2});
  gun('w-fg42', 'FG 42', 5, 'Second chance', 6, 5,
    'With zero orders left, your first unheld die copies the highest held pip for patterns.',
    null, (c,p) => {
      if (c.actionsLeft || !c.held.length || !c.free.length) return p;
      return changeFirst(p,c.rolls.findIndex(d => !d.held), Math.max(...p.filter((_,i) => c.rolls[i].held)));
    });
  gun('w-scotti', 'Scotti M42', 4, 'Empty chamber', 6, 6,
    'Count powered attack and equipped faces. None gives 5 attack. Three or more give 8 guard.',
    c => !c.power ? {attack:5} : c.poweredFaces >= 3 && {guard:8});

  tac('t-field-notes', 'Field Notes', {guard:1}, 'Opening pay', 0, 3,
    'Open a fight without rerolling to earn 1 supply and bank 2 guard for the next exchange.',
    c => c.turn === 1 && !c.rerolls && {credits:1,carryGuard:2});
  tac('t-close-ranks', 'Close Ranks', {guard:2}, 'Divided pairs', 0, 2,
    'With two different pattern pairs, the larger pair adds attack equal to its pip. The smaller banks its pip as guard.',
    c => c.pairs.length >= 2 && {attack:c.pairs.at(-1),carryGuard:c.pairs[0]});
  tac('t-rest', 'Rest Rotation', {heal:1}, 'Spare order', 0, 1,
    'Commit with exactly one order remaining to heal 2 and gain 2 guard.',
    c => c.actionsLeft === 1 && {heal:2,guard:2});
  tac('t-supply-line', 'Supply Line', {guard:1}, 'Mixed bag', 0, 4,
    'Keep an attack die matching your equipment die. Gain 2 guard per equipped item die. A powered equipment face also earns 1 supply.',
    c => {
      const match=c.gearRolls.find(d=>d.type==='supply' && c.held.some(a=>a.value===d.value));
      return match && {guard:2*c.gearRolls.length,credits:match.level?1:0};
    });
  tac('t-false-papers', 'False Papers', {guard:1}, 'Borrowed pip', 1, 6,
    'Your first kept attack die copies the highest enemy number for combos.',
    null, (c,p) => c.enemy.length ? changeFirst(p,c.rolls.findIndex(d => d.held),c.enemyHigh) : p);
  tac('t-defer', 'Deferred Orders', {guard:1}, 'Bank orders', 1, 5,
    'Commit with at least two orders to carry two extra orders into your next exchange.',
    c => c.actionsLeft >= 2 && {nextActions:2});
  tac('t-cold-start', 'Cold Start', {attack:1}, 'Cheap opener', 1, 2,
    'On your first exchange, a printed total of 15 or less cancels up to 6 incoming damage and pays 1 supply.',
    c => c.turn === 1 && c.sum <= 15 && {incoming:-Math.min(6,c.incoming),credits:1});
  tac('t-leapfrog', 'Leapfrog', {attack:1}, 'Shared pair', 1, 4,
    'Match a held die with a free die of the same printed pip for 3 guard and an extra order next exchange.',
    c => matchCrosses(c.held,c.free) && {guard:3,nextActions:1});
  tac('t-night-shift', 'Night Shift', {attack:1}, 'Fresh faces', 2, 5,
    'Keep only pips absent last exchange. At least one kept die pays 4 attack and an order next exchange.',
    c => c.previous.length && c.held.length && c.held.every(d => !c.previous.includes(d.value)) && {attack:4,nextActions:1});
  tac('t-requisition', 'Requisition', {guard:1}, 'Swap rebate', 2, 3,
    'Blank faces cost 1 less supply to upgrade. Redrawing a gear die earns 1 supply once per turn.',
    c => c.equips && {credits:1});
  tac('t-mirror', 'Mirror Orders', {guard:1}, 'Reversed pips', 2, 1,
    'For patterns, held pips flip to their opposites (1↔6, 2↔5, 3↔4).',
    null, (c,p) => p.map((v,i) => c.rolls[i].held ? 7-v : v));
  tac('t-double-entry', 'Double Entry', {attack:1}, 'Cross-type pairs', 3, 2,
    'Match two different equipped numbers with attack dice. Each matched number earns 1 supply and 2 attack.',
    c => {
      const n=new Set(c.gearRolls.filter(d=>c.raw[d.value]).map(d=>d.value)).size;
      return n>=2 && {credits:n,attack:2*n};
    });
  tac('t-salvage', 'Salvage Rights', {attack:1}, 'Finisher', 3, 5,
    'If base attack alone would finish the enemy, take 3 supply. Otherwise a printed 1 adds 2 attack.',
    c => c.enemyHp > 0 && c.baseAttack >= c.enemyHp ? {credits:3} : c.raw[1] && {attack:2});
  tac('t-harbor', 'Harbor Lights', {guard:2}, 'Odd or even set', 3, 3,
    'Print 1, 3 and 5 to halve incoming damage, rounding in your favor. Print 2, 4 and 6 to bank 6 guard.',
    c => ({incoming:c.raw[1] && c.raw[3] && c.raw[5] ? -Math.ceil(c.incoming/2) : 0,
      carryGuard:c.raw[2] && c.raw[4] && c.raw[6] ? 6 : 0}));
  tac('t-reserve', 'Uncut Reserve', {attack:2}, 'Plain faces', 3, 1,
    'Keep a powered attack die through a reroll. Each basic die you rerolled adds 2 attack.',
    c => c.held.some(d => d.level > 0) && {attack:2*c.free.filter(d => d.level === 0).length});
  tac('t-roll-call', 'Roll Call', {guard:1}, 'Full squad', 4, 4,
    'Show a different attack number for each living soldier. Two or more soldiers heal the lead 2. Three or more also add 5 guard.',
    c => c.squadSize >= 2 && c.rawRanks.length >= c.squadSize && {heal:2,guard:c.squadSize >= 3 ? 5 : 0});
  tac('t-switchback', 'Switchback', {guard:1}, 'Road doubles', 4, 6,
    'On roads and bridges, every printed pip shared with the enemy banks 2 guard per matched die.',
    c => ['road','bridge'].includes(c.terrain) && {carryGuard:2*c.enemyMatches});
  tac('t-recall', 'Carbon Copy', {attack:1}, 'Previous high', 4, 4,
    'Your first powered die copies last exchange’s highest printed pip for patterns.',
    null, (c,p) => c.previous.length ? changeFirst(p,c.rolls.findIndex(d => d.level > 0),Math.max(...c.previous)) : p);
  tac('t-last-post', 'Last Post', {attack:2}, 'Final order', 5, 6,
    'At half health or lower, spending your last order grants 8 attack and adds 2 incoming damage.',
    c => c.hp*2 <= c.maxHp && !c.actionsLeft && {attack:8,incoming:2});
  tac('t-crossing', 'Crossing Window', {guard:2}, 'Four-step run', 6, 2,
    'A sequence of four pattern pips converts your base attack into guard and gives 2 orders next exchange.',
    c => c.straight >= 4 && {attack:-c.baseAttack,guard:c.baseAttack,nextActions:2});
  tac('t-counterweight', 'Counterweight', {attack:1}, 'Edge match', 6, 5,
    'When the first and last printed pips match, repeat their pip as attack and bank that much guard.',
    c => c.values.length >= 2 && c.values[0] === c.values.at(-1) && {attack:c.values[0],carryGuard:c.values[0]});

  kit('g-dressing', 'Field Dressing', {heal:1}, 'Medical kit', 0, 1,
    'With 2 odd attack dice, heal 1 extra HP, or 3 extra HP on a powered Dressing face.',
    c => c.odds >= 2 && {heal:c.gearRolls.some(d => d.type === 'supply' && d.level>0) ? 3 : 1});
  kit('g-radio', 'Pocket Radio', {guard:1}, 'Equipment', 0, 3,
    'Keep exactly 2 different attack numbers through a reroll for 1 extra order next turn.',
    c => c.held.length === 2 && c.held[0].value !== c.held[1].value && {nextActions:1});
  kit('g-cycle', 'Dispatch Motorcycle', {attack:1}, 'Vehicle', 1, 5,
    'On roads or bridges an unrerolled hand earns 2 supply. On other ground, keeping your first die grants 3 guard.',
    c => ['road','bridge'].includes(c.terrain) ? !c.rerolls && {credits:2} : c.rolls[0]?.held && {guard:3});
  kit('g-hauler', 'Supply Truck', {guard:2}, 'Vehicle', 2, 2,
    'Match the truck’s number with two attack dice for 2 supply. Each extra match saves 2 guard for next turn.',
    c => {
      const n = c.raw[c.gearRolls.find(d=>d.type==='supply')?.value] || 0;
      return n >= 2 && {credits:2,carryGuard:2*(n-2)};
    });
  kit('g-platoon', 'Support Section', {attack:2}, 'Support troops', 2, 4,
    'Your lowest two printed pips add to guard when different or to attack when equal.',
    c => {
      if (c.values.length < 2) return;
      const [a,b] = [...c.values].sort((x,y) => x-y);
      return a === b ? {attack:a+b} : {guard:a+b};
    });
  kit('g-halftrack', 'M3 Half-track', {guard:3}, 'Vehicle', 3, 6,
    'Keep an attack die matching the half-track. Block its number in damage, plus 2 per companion.',
    c => {
      const die=c.gearRolls.find(d=>d.type==='supply');
      return die && c.held.some(a=>a.value===die.value) && {incoming:-die.value-2*Math.max(0,c.squadSize-1)};
    });
  kit('g-workbench', 'Traveling Workshop', {guard:1}, 'Equipment', 3, 3,
    'Upgrading a powered die face costs 2 less supply. Keep all powered attack dice through a reroll for an extra order next turn.',
    c => c.powered.length && c.powered.every(d => d.held) && {nextActions:1});
  kit('g-car', 'Scout Car', {attack:2}, 'Vehicle', 4, 4,
    'On a ridge or in woods, a sequence of three pattern pips earns 2 supply and banks 3 guard.',
    c => ['ridge','woods'].includes(c.terrain) && c.straight >= 3 && {credits:2,carryGuard:3});
  kit('g-crew', 'Signal Crew', {guard:2}, 'Support troops', 5, 2,
    'Match your tactic die to your Signal Crew die to heal 2 and save 4 guard for next turn.',
    c => matchCrosses(c.gearRolls.filter(d => d.type === 'tactic'),c.gearRolls.filter(d => d.type === 'supply')) &&
      {heal:2,carryGuard:4});

  function asIds(value) {
    return (Array.isArray(value) ? value : [value]).map(item => typeof item === 'string' ? item : item?.id).filter(Boolean);
  }
  function selected(ctx) {
    // Shape order is visible and deterministic. Identical squad tactics share a single effect.
    return [...new Set([...asIds(ctx.character), ...asIds(ctx.weapon), ...asIds(ctx.gear), ...asIds(ctx.tactics)])];
  }
  function board(ctx) {
    const rolls = ctx.rolls || [];
    const values = rolls.map(d => d.value);
    const enemy = ctx.enemy || [];
    return {
      rerolls:0,actionsLeft:0,hp:1,maxHp:1,squadSize:1,terrain:'road',turn:1,
      previous:[],credits:0,enemyHp:0,enemyMaxHp:0,baseAttack:0,baseGuard:0,incoming:0,equips:0,
      ...ctx, rolls, gearRolls:ctx.gearRolls || rolls.filter(d=>d.type!=='field'), values, enemy, enemyHigh:enemy.length ? Math.max(...enemy) : 0,
      held:rolls.filter(d => d.held), free:rolls.filter(d => !d.held)
    };
  }
  function prepare(ctx, explain) {
    const c = board(ctx);
    const ids = selected(ctx);
    let pips = c.values;
    const shifts = {};
    for (const id of ids) {
      const transform = shapes.get(id);
      if (!transform) continue;
      const updated = transform(c,pips);
      if (explain) {
        const changes = [];
        updated.forEach((v,i) => { if (v !== pips[i]) changes.push('die '+(i+1)+' '+pips[i]+'→'+v); });
        if (changes.length) shifts[id] = changes.join(', ')+' for patterns';
      }
      pips = updated;
    }
    return {c,ids,pips,shifts};
  }
  function shape(ctx) { return prepare(ctx,false).pips.slice(); }

  const labels = {attack:'attack',guard:'guard',heal:'healing',credits:'supply',nextActions:'next orders',
    carryGuard:'next guard',incoming:'incoming'};
  function resolve(ctx) {
    const {c,ids,pips,shifts} = prepare(ctx,true);
    const raw = counts(c.values);
    const scored = counts(pips);
    const powered = c.rolls.filter(d => d.level > 0);
    const allPowered=[...new Map([...powered,...c.gearRolls.filter(d=>d.level>0)].map(d=>[d.id,d])).values()];
    const odds = c.values.filter(v => v % 2 === 1).length;
    Object.assign(c,{
      raw,scored,powered,rawRanks:matchedRanks(raw,1),pairs:matchedRanks(scored,2),top:Math.max(...scored),
      high:c.values.length ? Math.max(...c.values) : 0,straight:longestSequence(scored),odds,evens:c.rolls.length-odds,
      poweredFaces:allPowered.length,powerTypes:new Set(allPowered.map(d => d.type)),
      power:allPowered.reduce((sum,d) => sum+d.level,0),sum:c.values.reduce((sum,v) => sum+v,0),
      repeated:overlap(c.values,c.previous),enemyMatches:overlap(c.values,c.enemy)
    });
    const total = {attack:0,guard:0,heal:0,credits:0,nextActions:0,carryGuard:0,incoming:0,effects:[]};
    for (const id of ids) {
      const item = byId[id];
      if (!item) continue;
      const changes = rules.get(id)?.(c) || {};
      const details = shifts[id] ? [shifts[id]] : [];
      for (const [key,value] of Object.entries(changes)) {
        if (!value) continue;
        total[key] += value;
        details.push((value > 0 ? '+' : '')+value+' '+labels[key]);
      }
      if (details.length) {
        const effect={id,name:item.name,text:details.join(' · ')};
        if(ctx.includeStatDeltas && changes.attack) effect.attack=changes.attack;
        total.effects.push(effect);
      }
    }
    return total;
  }
  function forgeCost(base,die,face,ctx) {
    if (!Number.isFinite(base)) return base;
    const level = die.levels[face-1];
    const ids = selected(ctx);
    if (level === 0 && ids.includes('t-requisition')) return Math.max(1,base-1);
    if (level > 0 && ids.includes('g-workbench')) return Math.max(1,base-2);
    return base;
  }
  const group = kind => Object.freeze(roster.filter(card => card.kind === kind));
  const gear = group('gear');
  return Object.freeze({
    characters:group('character'),weapons:group('weapon'),tactics:group('tactic'),gear,supplies:gear,
    byId:Object.freeze(byId),all:Object.freeze(roster),itemStats,statLabel,shape,resolve,forgeCost
  });
});
