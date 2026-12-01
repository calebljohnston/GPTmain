import { FRONT_KITS } from './front.mjs';
import { depthInfo } from './expedition.mjs';
import { FIELD_CARDS, FIND_CARD, cardInfo, cardPreview, hasCardTarget, canRedraw, playCard } from './cards.mjs';
import { RULES as R, ROLES, PLACES, LINKS, KITS, STARTERS, CONDITIONS, coords, distance, clone } from './content.mjs';
import { linked, available, ready, goalText, radioWatchers, defenseZone, preview, enemies, unitAt, friends, forecast, order, firstPatrol, satchel, conditions } from './engine.mjs';
import { icon as I } from './icons.mjs';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[c]);
const pad = n => String(n).padStart(2, '0');
const imageName = {
  hq: 'camp',
  road: 'crossing',
  ridge: 'ridge',
  depot: 'depot',
  battery: 'battery'
};
export function status(s, id) {
  if (id === 'road' && s.pressure !== null) return 'Threatened';
  if (s.sites[id].held) return linked(s, id) ? 'Allied' : 'Isolated';
  return available(s, id) ? 'Open objective' : 'Enemy held';
}
export function titleMenu(s, started,grid=false,name='Campaign 1',hasSave=false) {
  const held = Object.values(s.sites).filter(site => site.held).length;
  const location = s.battle ? PLACES[s.battle.id].name + ' · Turn ' + s.battle.turn
    : 'Day ' + s.day + ' · ' + held + (held === 1 ? ' position held' : ' positions held');
  const convert=!!s.battle&&!s.battle.front&&!grid;
  const label = convert?'Continue with card combat':s.run?.ended?'Begin next run':s.won ? 'View completed campaign' : started ? 'Continue campaign' : hasSave?'Begin campaign':'New campaign';
  const detail = s.run?.ended?'Run '+s.run.number+' ended · HQ retained':started ? (s.won ? 'Iron Vale secured' : location) : 'Alder Crossing · First patrol';
  return '<section class="titleScene" aria-label="Main menu"><div class="titleArt" aria-hidden="true"></div><div class="titleGrain" aria-hidden="true"></div>' +
    '<div class="titleStamp" aria-label="Operation Iron Vale">' + I('crest',29) + '<span>OPERATION<br>IRON VALE</span></div>' +
    '<div class="titlePanel"><div class="titlePlace"><i></i> WESTERN FRONT　/　SEPT. 1944</div><h1>Foothold</h1>' +
    '<p class="titlePremise">Play your hand. Mark a target, spend the mark, or turn a smoke screen into a breakthrough.</p>' +
    '<div class="titleButtons"><button class="titleLaunch" data-action="startGame"><span><b>' + label + '</b><small>' + esc(started?name+' · '+detail:detail) +
    '</small></span>' + I('chevron',24) + '</button>'+(convert?'<button class="smallbtn" data-action="resumeGrid">Finish saved grid battle</button>':'')+'<div class="campaignMenu">'+(started||hasSave?'<button data-action="newAsk">New campaign</button>':'')+'<button data-action="campaignSaves">Saved campaigns</button></div>'+'<div class="titleLinks"><button data-action="fieldGuide">' + I('book',17) +
    ' Field manual</button><button data-action="companyMenu">Company Run</button><button data-action="settings">' + I('settings',17) + ' Settings</button></div></div></div></section>';
}
export function nav(s, v) {
  const tab = v.page === 'campaign' && s.battle ? 'battle' : v.page;
  return '<header class="mast"><div class="mastin"><button class="brand" data-go="title" aria-label="Main menu"><span class="insignia">' + I('crest', 30) + '</span><span>FOOTHOLD</span></button><nav aria-label="Command views">' + [['campaign', s.battle ? 'Battlefield' : 'Campaign', s.battle ? 'target' : 'map'], ['squad', 'Squad', 'squad'], ['manual', 'Field manual', 'book']].map(([id, n, ic]) => '<button aria-label="' + n + '" data-go="' + id + '" class="' + (tab === id || tab === 'battle' && id === 'campaign' ? 'active' : '') + '">' + I(ic, 17) + '<span>' + n + '</span></button>').join('') + '</nav><button class="gear" data-action="settings" aria-label="Settings and save files">' + I('settings', 20) + '</button></div></header>';
}
function stats(s) {
  return '<div class="statblock"><div>' + I('date') + '<span><small>CAMPAIGN DAY</small><b>' + pad(s.day) + '</b></span></div><div>' + I('crate') + '<span><small>SUPPLIES</small><b>' + pad(s.supply) + '</b></span></div><div>' + I('squad') + '<span><small>READY</small><b>' + pad(ready(s).length) + '</b></span></div></div>';
}
export function titleBlock(kicker, title, subtitle, side = '') {
  return '<div class="headline"><div><div class="eyebrow"><span></span>' + kicker + '</div><h1>' + title + '</h1>' + (subtitle ? '<div class="subhead">' + subtitle + '</div>' : '') + '</div>' + side + '</div>';
}
const routePaths = {
  'hq-road': 'M170 760 Q235 727 277 683 T430 560',
  'road-depot': 'M430 560 Q483 627 544 659 T670 760',
  'road-ridge': 'M430 560 Q482 480 506 402 T610 240',
  'road-battery': 'M430 560 Q536 552 611 508 T850 370'
};
function map(s, v) {
  const nodes = Object.entries(PLACES).map(([id, p]) => {
    const stat = status(s, id),
      sel = v.loc === id;
    const kind = s.sites[id].held ? 'held' : id === 'battery' ? 'final' : 'hostile';
    return '<button data-loc="' + id + '" class="mapnode ' + kind + ' ' + (sel ? 'chosen' : '') + ' ' + (stat === 'Threatened' ? 'threat' : '') + '" style="--x:' + p.x + '%;--y:' + p.y + '%" aria-label="' + p.name + ', ' + stat + '" aria-pressed="' + sel + '"><span class="pin"><span>' + I(p.icon, 23) + '</span></span><span class="pinlabel">' + p.name + '</span></button>';
  }).join('');
  const routes = LINKS.map(([a, b]) => {
    const key = a + '-' + b,
      secure = linked(s, a) && linked(s, b),
      open = linked(s, a);
    return '<path d="' + routePaths[key] + '" class="routehalo"/><path d="' + routePaths[key] + '" class="' + (secure ? 'secure' : open ? 'open' : 'cut') + '"/>';
  }).join('');
  return '<section class="mapframe" aria-label="Operational map"><div class="panelhead"><h2>' + I('map', 19) + 'Operational map</h2><span class="mapmeta">SECTOR IV <i></i> 1:25,000</span></div><div class="mapfield ' + (v.layers ? '' : 'clean') + '"><div class="cartography"></div><div class="graticule"></div><div class="cornermarks"></div><div class="compass" aria-hidden="true"><b>N</b><svg width="23" height="36" viewBox="0 0 24 40"><path d="m12 0 8 30-8-7z" fill="#363c31"/><path d="M12 0 4 30l8-7z" fill="#e7dabb" stroke="#363c31"/></svg></div><span class="rivername" aria-hidden="true">R. ALDER</span><svg class="routes" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">' + routes + '</svg>' + nodes + '<div class="mapscale"><span></span>0 &nbsp; 1 &nbsp; 2 KM</div><button class="layerbtn" data-action="layers" aria-label="Toggle route overlay" aria-pressed="' + v.layers + '">' + I('layers', 18) + '</button></div><div class="mapfoot"><div class="legend"><span><i class="key held"></i>Allied</span><span><i class="key foe"></i>Enemy</span><span><i class="key objective"></i>Selected</span></div><span class="heldcount">' + Object.values(s.sites).filter(p => p.held).length + ' / 5 held</span></div></section>';
}
function mission(s, v) {
  const id = v.loc,
    p = PLACES[id],
    defend = id === 'road' && s.pressure !== null,
    open = available(s, id),
    owned = s.sites[id].held;
  const label = defend ? 'Defend the crossing' : p.intent,
    icon = id === 'hq' ? 'tent' : defend ? 'shield' : 'flag';
  const disabled = s.won || id !== 'hq' && (!open || !ready(s).length);
  let cta = disabled ? s.won ? 'Campaign complete' : owned ? 'Position secured' : !open ? 'Secure Alder Crossing first' : 'Regroup at camp' : id === 'hq' ? 'Regroup squad' : defend ? 'Prepare defense' : id==='road' && firstPatrol(s) ? 'Play first patrol' : 'Deploy squad';
  const desc = defend ? 'A patrol is approaching from Greywatch. Dig in earns Guard and 1 Ground here. Repel the attack to keep the road open.' : p.desc;
  let benefit = defend ? 'Protects the road and exhausts the battery patrol.' : p.benefit;
  if (owned && id === 'depot') benefit = 'Stores recovered. The cache has been emptied.';
  const garrison = id === 'hq' ? [] : (defend ? s.sites[id].counter : s.sites[id].foes).filter(f => f.hp > 0);
  if (s.gear?.length && !owned && conditions(s,id)) {
    const weather=CONDITIONS[conditions(s,id)]; benefit+=' '+weather.name+' · '+({headstart:'Start with 1 Ground.',courier:'Rare draft deadline extends to hand four.',mist:'Begin with a smoke screen and 1 Guard.'})[conditions(s,id)];
  }
  const intel = '<dl class="dossierintel"><div><dt>Control</dt><dd>' + (owned ? 'Allied' + (linked(s, id) ? ' · connected' : ' · isolated') : 'Enemy held') + '</dd></div><div><dt>' + (id === 'hq' ? 'Force' : defend ? 'Incoming' : 'Garrison') + '</dt><dd>' + (id === 'hq' ? ready(s).length + ' ready' : owned && !defend ? 'Secure' : garrison.length + ' defenders') + '</dd></div></dl>';
  return '<aside class="mission"><div class="panelhead"><h2>' + I('file') + 'Mission dossier</h2><span class="mapmeta">' + (id === 'hq' ? 'BASE' : 'OBJ. ' + p.code) + '</span></div><div class="plate"><img src="art/' + imageName[id] + '.webp" alt="' + esc(p.type) + ' field illustration"><span class="platetag">' + I(icon, 13) + ' ' + (defend ? 'COUNTERATTACK' : id === 'hq' ? 'HEADQUARTERS' : 'FIELD OBJECTIVE') + '</span></div><div class="missionbody"><div class="subtype"><span class="shortline"></span>' + esc(p.type) + '</div><h2>' + p.name + '</h2><p>' + desc + '</p><div class="gain"><span>' + I('route', 18) + '</span><div><small>' + (defend ? 'IF DEFENDED' : owned ? 'POSITION BENEFIT' : 'ON CAPTURE') + '</small>' + benefit + '</div></div>' + intel + '<button class="primary dispatch" data-action="' + (id === 'hq' ? 'regroupAsk' : id==='road' && firstPatrol(s) ? 'startPatrol' : 'prepare') + '" ' + (disabled ? 'disabled' : '') + '>' + I(id === 'hq' ? 'tent' : defend ? 'shield' : 'flag', 19) + cta + '</button></div></aside>';
}
function launchBar(s,id) {
  if(!s.gear?.length || !available(s,id) || !ready(s).length || pendingFind(s))return '';
  const count=Math.min(4,ready(s).length);
  const risk=s.pressure===1 && id!=='road' && id!=='battery';
  return '<div class="launchBar"><span><small>'+count+' ready · '+(risk?'road at risk':'basic kit')+'</small><b>'+esc(PLACES[id].name)+'</b></span><button class="smallbtn" data-action="prepare">Plan</button><button class="primary" data-action="quickDispatch">'+(risk?'Review risk':id==='road'&&s.sites.road.held?'Defend':'Deploy')+'</button></div>';
}
function dispatchLog(s) {
  return '<section class="dispatchlog"><div class="radioicon">' + I('radio', 26) + '</div><div class="logcopy"><h3>Field dispatch</h3><p>' + esc(s.log[0]?.text) + '</p></div><button data-action="log" class="smallbtn">View log ' + I('chevron', 14) + '</button></section>';
}
export function kitChoices(keys,site='',supply=0) {
  return '<div class="kitchoices">'+keys.map(id=>{
    const k=KITS[id], card=FIELD_CARDS[FIND_CARD[id]];
    if(k.evolves)return '<button data-kit="'+id+'" data-site="'+site+'" class="kitpick doctrinePick legendaryPick" '+(supply<k.price?'disabled':'')+'><span class="kiticon">'+I(k.icon,22)+'</span><span><strong>'+k.name+'</strong><small>Legendary · '+KITS[k.evolves].name+' II · '+k.text+'</small><em>'+k.price+' supplies · You have '+supply+' · lasts this run</em></span></button>';
    if(k.doctrine)return '<button data-kit="'+id+'" data-site="'+site+'" class="kitpick doctrinePick"><span class="kiticon">'+I(k.icon,22)+'</span><span><strong>'+k.name+'</strong><small>Unique · '+k.text+'</small><em>'+((id==='flyingcolumn')?'Opening hand · Smoke pot + Quick march':'Opening card · '+card.name)+'</em></span></button>';
    return '<button data-kit="'+id+'" data-site="'+site+'" class="kitpick '+(k.rare?'rare':'')+'"><span class="kiticon">'+I(k.icon,22)+'</span><span><strong>'+card.name+'</strong><small>'+(k.rare?'Rare · ':'')+k.name+' · '+FRONT_KITS[id]+'</small></span>'+I('chevron',16)+'</button>';
  }).join('')+'</div>';
}
export function pendingFind(s) {
  return ['road','ridge','depot'].find(id=>s.sites[id].award && !s.sites[id].award.chosen);
}
export function buildLabel(s) {
  return (s.gear||[]).map(k=>KITS[k].name).join(' + ');
}
function kitBanner(s) {
  if(s.run?.ended)return '<section class="squadkit"><small>RUN '+s.run.number+' COMPLETE</small><h2>Back at Westmere</h2><p>'+s.run.stage+' victories · Best '+s.career.best+'. Your field deck was lost. HQ · '+esc(depthInfo(s))+'.</p><button class="primary" data-action="nextRunDialog">Prepare next run</button></section>';
  if(s.won)return '';
  if(!s.gear?.length) return '<section class="squadkit"><small>SQUAD KIT</small><h2>Choose your starting kit</h2><p>'+(firstPatrol(s)?'Equip Mercer and start the crossing.':'Equip your current squad.')+' Each capture offers another find to combine with it.</p>'+kitChoices(STARTERS)+'</section>';
  const pending=pendingFind(s);
  if(pending) return '<section class="squadkit"><small>'+esc(PLACES[pending].name)+'</small><h2>'+(KITS[s.sites[pending].award.choices[0]].doctrine?'Choose your doctrine':'Draft a command card')+'</h2>'+kitChoices(s.sites[pending].award.choices,pending,s.supply)+'</section>';
  return '<div class="buildline">'+I('crate',16)+'<strong>Run '+(s.run?.number||1)+'</strong> '+esc(buildLabel(s))+' · HQ level '+(s.career?.flags.length||0)+' · '+esc(depthInfo(s))+'</div>';
}
export function campaign(s, v) {
  return titleBlock('CAMPAIGN COMMAND', 'Operation Iron Vale', '<span class="frontmark">' + I('star', 13) + '</span> Western Front <i></i> September 1944', stats(s)) + (s.won ? '<div class="pressure success">' + I('medal') + '<span><b>Greywatch secured.</b> Face the next reserve column when ready.</span><button class="smallbtn" data-action="victory">Record</button><button class="primary" data-action="waveDialog">'+(s.run?.offer?'Draft card':'Next column')+'</button></div>' : s.pressure !== null ? '<div class="pressure">' + I('radio') + '<span><b>Patrol approaching Alder Crossing.</b> ' + s.pressure + ' operation' + (s.pressure === 1 ? '' : 's') + ' remaining. Defend the road or take Greywatch.</span></div>' : '') + kitBanner(s) + '<div class="warroom">' + map(s, v) + mission(s, v) + '</div>' + dispatchLog(s) + launchBar(s,v.loc);
}
export function roster(s) {
  return titleBlock('PERSONNEL', 'Squad roster', 'Soldiers and equipment assigned to Iron Vale.', stats(s)) + '<div class="roster">' + s.roster.map(p => '<article class="rosterrow"><div class="rolebox">' + I(ROLES[p.role].icon, 25) + '</div><div><h3>' + esc(p.first + ' ' + p.name) + '</h3><p>' + ROLES[p.role].label + ' · ' + ROLES[p.role].kit + (p.returnKit ? ' · ' + p.returnKit.hp + ' HP, field kit carried over' : '') + '</p></div><div class="record">' + p.service + ' objective' + (p.service === 1 ? '' : 's') + ' secured</div><b class="condition ' + p.status + '">' + esc(p.status) + '</b>' + (p.status === 'injured' && !s.battle && !s.won ? '<button class="smallbtn" data-treat="' + p.id + '" ' + (s.supply < 2 ? 'disabled' : '') + '>Treat · 2 supply</button>' : '') + '</article>').join('') + '</div>';
}
export function manual(embedded=false) {
  const topics = [
    ['Playing a command hand','Tap a play once. The names underneath are the actual cards it spends. Two-card plays resolve in sequence for their displayed cost. You have three shared orders per hand. A personnel card costs one order, deploys a soldier and draws a card. Drilled reserves deploy free after two HQ milestones. Tap a friendly miniature to choose who acts, or an enemy to choose the target. End hand lets the enemy act and deals three cards. Keeping an unused order starts your next hand with four orders.'],
    ['Combinations','Bell marks an enemy when she enters. A shot spends Mark for +2 damage. Pin cancels one enemy order and adds another +2 to Aimed shot. A shot into a marked target from Screen doubles the total and spends the Screen. Outflank marks a target or spends its existing Mark for +2 Ground. Smoke grants Guard and adds 2 Ground to your next advance. Fill the Ground track or clear the field to win immediately. Earn 3 Ground in one card before the satchel deadline for a rare draft.'],
    ['Greywatch','The radio operator calls a salvo on odd hands. Pin or defeat that enemy, or spend a Screen on an advance to interrupt it. The squad health preview shows who would fall if you ended the hand now. An armored radio operator loses Armor before HP. The armor total persists after withdrawal.'],
    ['Run doctrines','The first new capture draft of a command run offers two doctrines. Earn the extra draft choice to see all three. A Unique doctrine changes how cards work together until the run ends. At your next new capture or column draft, 2 supplies can buy a Legendary level II. Standard and rare finds are free. Its companion card joins the next opening hand.'],
    ['Enemies and Guard','Incoming totals the damage currently threatened. A sentry blunts the first unscreened advance. Pin it or screen your advance. A patrol takes 1 Ground when its raid deals damage. Gunners alternate between charging and firing. Up to 2 unspent Guard and unused Screen carry over. Dig in adds a lasting Armor plate. Each plate stops one point that gets past Guard. Shaw’s healing restores one order once per hand.'],
    ['Keep and redraw','Played cards cycle through the discard pile. Unplayed personnel stay in hand. Intel → Keep a card reserves one other card through the next deal. Your first named capture unlocks a redraw in Intel that exchanges unplayed, unkept orders and equipment once per battle.'],
    ['The map and your deck','The crossing opens the valley. The depot holds finite supplies and recruits Ellis. The ridge recruits Shaw and gives a forward start against the battery. The card you draft appears in the next opening hand with its squad bonus active. Secure Greywatch to win the valley, then choose whether to challenge increasingly strong reserve columns.'],
    ['Losing a run','Defeat or withdrawal ends the run and discards its drafted cards and equipment bonuses. Named positions, remaining supplies, roster, headquarters training and best push carry forward. A warned patrol or a lost defense can cost a position. Start the next run at camp with a fresh kit. Two distinct captures train free reserves with +1 Guard. Three add a Dressing to future decks.'],
    ['Backing up','New campaign starts a separate day-one valley. Saved campaigns on the main menu opens any earlier game at its saved hand or map. From a battle, use Intel to save and exit to the menu. Each committed play saves before its animation. In Settings, Copy Save creates a text backup for Notes. Paste Save checks the backup and shows its seed, day and current battle before you choose Restore campaign.'],
    ['Earlier grid battles','An unfinished grid battle can still be completed from the title screen. Tap an order and a tile, or use Inspect orders to preview before committing. Continue with card combat carries the active hand, surviving enemies, injuries, turn and earned territory into the new encounter rules.']
  ];
  return (embedded?'':titleBlock('FIELD REFERENCE', 'Field manual', 'Rules of engagement for Operation Iron Vale.')) + '<div class="manual">' + topics.map(([h, p], i) => '<details ' + (i === 0 ? 'open' : '') + '><summary>' + h + I('down', 17) + '</summary><p>' + p + '</p></details>').join('') + '</div>';
}
export function lesson(s, v) {
  const b=s.battle;
  if (!b?.opening || !v.guide) return null;
  const allies=friends(b), troop=allies.find(u=>u.role==='rifle'), bell=allies.find(u=>u.role==='scout');
  const foe=enemies(b).find(e=>e.role==='patrol');
  if (b.turn===1 && troop?.ap===2) {
    const tile = s.sites.road.goal % 8 === 4 ? 45 : 42;
    if (preview(s,troop.id,'move',tile).ok) return {title:'Get Mercer into cover', text:'The sandbags at '+coords(tile)+' protect from the north. Preview the move, then confirm. You will still have one action.',button:'Preview move',unit:troop.id,type:'move',tile};
  }
  if (b.turn===1 && troop?.ap && foe && preview(s,troop.id,'pin',foe.p).ok) return {title:'Deny the patrol its shot',text:'Fire does more damage. Pin costs you some damage to cancel the patrol’s next order. Try either.',button:'Preview Pin',unit:troop.id,type:'pin',tile:foe.p};
  if (b.turn===1) return {title:'Hand over the turn',text:'Read the enemy orders below the map. End turn to watch them act. Scout Bell is on her way.'};
  const marked=enemies(b).find(e=>e.markedBy);
  if (b.turn===2 && marked && troop?.ap && preview(s,troop.id,'shoot',marked.p).ok)
    return {title:'Let Mercer use Bell’s mark',text:'His shot gets one extra damage on the marked target. The preview shows whether that will finish it.',button:'Preview Mercer’s shot',unit:troop.id,type:'shoot',tile:marked.p};
  const pick=bell && enemies(b).filter(e=>preview(s,bell.id,'mark',e.p).ok).sort((a,c)=>Number(c.role==='patrol')-Number(a.role==='patrol'))[0];
  if (b.turn===2 && pick && !marked && troop?.ap) return {title:'Bell has joined you',text:'Bell can move farther or mark a defender. Mark costs one action and gives Mercer an extra point of damage on his next shot.',button:'Preview Mark',unit:bell.id,type:'mark',tile:pick.p};
  return {title:'Take the crossing',text:goalText(s)+' A standing enemy next to the flag contests it. Pin cancels that enemy’s contest for the phase.'};
}
function predicted(s, plan) {
  if (!plan?.ok) return {orders:forecast(s), summary:''};
  const next=clone(s);
  if(plan.card)playCard(next,plan.unit,plan.card,plan.target);
  else order(next,plan.unit,plan.type,plan.target);
  if (!next.battle) return {orders:[],summary:'Secures this objective immediately.'};
  const before=forecast(s), orders=forecast(next);
  const changes=orders.filter(a=>before.find(old=>old.unit===a.unit)?.text!==a.text);
  const shoots=orders.filter(a=>a.type==='shoot' || (a.type==='burst' && a.value>0));
  const summary=changes[0]?.text || (shoots.length?'Incoming orders include '+shoots[0].text:'No incoming damage forecast.');
  return {orders,summary};
}
function enemyPanel(s, orders, planned) {
  const b=s.battle;
  return '<section class="intentpanel"><h3>Enemy orders <small>'+(planned?'AFTER PREVIEWED ORDER':'IF YOU END TURN NOW')+'</small></h3>'+
    orders.map(a=>'<div class="intentline">'+I(a.type==='shoot'||a.type==='burst'?'target':a.type==='move'?'boot':'radio',15)+'<span>'+esc(a.text)+'</span></div>').join('')+
    (b.phaseSummary?.length?'<details><summary>Last enemy phase</summary><p>'+esc(b.phaseSummary.join(' '))+'</p></details>':'')+'</section>';
}
export function pileView(s) {
  const d=s.battle.cards;
  const list=keys=>{
    const counts=new Map();
    for(const key of keys){const name=cardInfo(s,key)?.name||key;counts.set(name,(counts.get(name)||0)+1);}
    return [...counts].sort((a,b)=>a[0].localeCompare(b[0])).map(([name,n])=>'<li>'+esc(name)+' × '+n+'</li>').join('')||'<li>Empty</li>';
  };
  return '<p>Draw three each turn. Unplayed personnel stay in hand. Keep can reserve one more card through the next draw. Redraw exchanges only cards still in hand.</p><h3>In hand · '+d.hand.length+'</h3><ul>'+list(d.hand)+'</ul><h3>Draw pile · '+d.draw.length+'</h3><ul>'+list(d.draw)+'</ul><h3>Discard · '+d.discard.length+'</h3><ul>'+list(d.discard)+'</ul>';
}
export function battleIntel(s,v) {
  const b=s.battle, current=predicted(s,v.plan);
  const w=CONDITIONS[b.weather];
  return '<p>'+esc(goalText(s))+'</p>'+enemyPanel(s,current.orders,!!v.plan)+
    (w?'<h3>'+w.name+'</h3><p>'+w.text+'</p>':'')+
    (satchel(s)!==null?'<p>Reach the gold satchel by the end of turn '+(b.weather==='courier'?4:3)+' and win here to draft a rare find.</p>':'')+
    '<h3>Squad kit</h3><p>'+(s.gear||[]).map(k=>'<b>'+KITS[k].name+'</b> · '+KITS[k].text).join('<br>')+'</p>'+
    '<details><summary>Battle log</summary><p>'+esc(b.trail.join(' / ') || b.last)+'</p></details>'+
    '<div class="btnrow"><button class="smallbtn" data-action="control">'+(v.quick?'Quick orders · change':'Inspect orders · change')+'</button><button class="smallbtn" data-action="settings">Settings</button><button class="smallbtn" data-action="retreatAsk">Retreat</button></div>';
}
function handView(s,v,unit,crew) {
  const deck=s.battle.cards, keys=['field',...new Set(deck.hand)], active=v.card||'field';
  const hint=v.plan?.ok ? v.plan.label+' · '+v.plan.cost+' AP · '+v.plan.detail : v.hint || (active!=='field'?cardInfo(s,active)?.text:null) ||
    (v.guide && s.battle.opening && s.battle.turn===1 && deck.hand.includes('person-bell')?'Play Bell, then tap a lit square to deploy your scout.':
    unit?.fieldUsed && unit.ap?'Field order spent. Play a drawn card or switch soldiers.':unit?.ap?'Field order moves or fires once per soldier. Or play a card.':'Select a ready soldier, play a free card, or end turn.');
  const cards=keys.map(key=>{
    const f=cardInfo(s,key);
    const kind=f.kind.toLowerCase();
    const illustrations={field:'map',smoke:'can',stores:'can',rush:'boots',spot:'lens',dressing:'cloth',brace:'helmet',rally:'helmet'};
    const art=f.role?miniature(f.role):illustrations[key]?'<i class="gearArt art-'+illustrations[key]+'"></i>':miniature(key==='pin'?'sapper':'rifle');
    const possible=hasCardTarget(s,unit?.id,key);
    const alternate=!possible && key!=='field' && friends(s.battle).find(u=>u.id!==unit?.id && hasCardTarget(s,u.id,key));
    const count=deck.hand.filter(k=>k===key).length;
    const tag=deck.kept===key?'Kept':count>1?'×'+count:'';
    const caption=alternate?alternate.name+' can play':!possible && key!=='field'?'No target':key==='field' && unit?.fieldUsed?'Used this turn':f.role?'Deploy · free':f.verb;
    return '<button class="handCard '+kind+(possible||alternate?'':' noTarget')+'" data-card="'+esc(key)+'" aria-label="'+esc(f.name+' · '+caption+(tag?' · '+tag:''))+'" aria-pressed="'+(active===key)+'"><small>'+f.kind+'</small>'+(tag?'<em class="handTag">'+tag+'</em>':'')+'<i class="cardImage">'+art+'</i><b>'+esc(f.name)+'</b><span>'+esc(caption)+'</span></button>';
  }).join('');
  const keep=deck.hand.includes(active) && !active.startsWith('person-');
  return '<div class="arenaDeck cardDock">'+crew+'<div class="arenaHint" role="status">'+esc(hint)+'</div><div class="cardHand" aria-label="Cards in hand">'+cards+'</div><div class="arenaActions">'+(keep?'<button class="keepCard" data-action="keep">'+(deck.kept===active?'Release':'Keep')+'</button>':'<button class="deckCount" data-action="deckList" aria-label="Inspect draw and discard piles">'+I('layers',15)+' '+deck.draw.length+' / '+deck.discard.length+'</button>')+(canRedraw(s)?'<button data-action="redraw">Redraw</button>':'')+
    (v.plan?.ok?'<button class="primary" data-action="confirm">Play card</button><button data-action="cancel">Cancel</button>':'<button class="undo" data-action="undo" '+(!s.undo?'disabled':'')+'>↶ Undo</button><button class="endturn" data-action="endAsk">'+I('play',14)+'End turn</button>')+'</div></div>';
}
function miniature(role) {
  return '<i aria-hidden="true" class="miniPortrait mini-' + role + '"></i>';
}
export function battleView(s,v) {
  const b=s.battle,site=s.sites[b.id],u=friends(b).find(p=>p.id===v.unit);
  const squad=b.units.filter(x=>x.side==='ally'), plan=v.plan, loot=satchel(s);
  const zone=b.defend?defenseZone(s):[],watchers=radioWatchers(s);
  const grid = Array.from({
    length: 64
  }, (_, p) => {
    const at = unitAt(b, p);
    return '<button aria-label="' + coords(p) + ' ' + esc(at ? at.name + (b.carrier===at.id?' carrying cache':'') : p===satchel(s) ? 'rare satchel' : b.id==='depot' && p>=56 && b.carrier ? 'extraction' : p === (b.id==='depot'?b.crate:site.goal) && !b.carrier ? 'objective' : site.terrain[p] === 'T' ? 'solid cover' : site.terrain[p] === '~' ? 'water' : 'terrain') + (zone.includes(p)?' · hold zone':'') + (watchers.some(e=>e.p===p)?' · watching radio':'') + '" data-tile="' + p + '"></button>';
  }).join('');
  const squadBar='<div class="crewbar">'+squad.map(x=>'<button data-unit="'+x.id+'" aria-label="'+esc(x.name)+' '+x.ap+' AP" aria-pressed="'+(x.id===v.unit)+'" '+(!x.hp?'disabled':'')+'>'+miniature(x.role)+'<span><b>'+esc(x.name)+'</b><small>'+(x.hp?'♥ '+x.hp+'　'+x.ap+' AP':'DOWN')+'</small></span></button>').join('')+'</div>';
  const activeMode=['pin','mark','smoke','aid'].includes(v.mode);
  const types=[...(u?.role==='rifle'?[['pin','shield','Pin']]:[]),...(u?.role==='scout'?[['mark','binoculars','Mark']]:[]),...(u?.smoke?[['smoke','smoke','Smoke']]:[]),...(u?.aid?[['aid','medical','Treat']]:[])];
  const specials=types.map(([id,ic,label])=>{
    const moves=id==='mark'||id==='pin'?enemies(b).filter(e=>preview(s,u.id,id,e.p).ok):[];
    const direct=v.quick&&moves.length===1;
    const cool=id==='pin'&&u.pinReady>b.turn;
    return '<button class="belttool '+(v.mode===id?'chosen':'')+'" data-mode="'+id+'" '+(direct?'data-direct="'+moves[0].p+'"':'')+' '+(!u.ap||cool?'disabled':'')+'>'+I(ic,16)+'<span>'+label+(direct?' '+coords(moves[0].p):cool?' T'+u.pinReady:'')+'</span></button>';
  }).join('');
  const tip=b.cards?null:lesson(s,v), selectedEnemy=b.units.find(x=>x.id===v.inspect && x.hp);
  let hint=v.hint;
  if(!hint && activeMode)hint='Choose a '+(v.mode==='aid'?'wounded ally':v.mode==='smoke'?'smoke tile':'defender')+' · tap the skill again to cancel.';
  if(!hint && tip?.button)hint=({move:'Tap '+coords(tip.tile)+' to move into cover.',pin:'Try Pin to cancel the patrol’s next order.',mark:'Bell can Mark the patrol for Mercer.',shoot:'Mercer can finish the marked patrol.'})[tip.type];
  if(!hint && b.turn===1 && b.weather)hint=CONDITIONS[b.weather].name+' · '+CONDITIONS[b.weather].text;
  if(!hint)hint=u?.ap?(v.quick?'Tap a lit tile to move or a ringed enemy to fire.':'Preview a tile or enemy, then confirm.'):'All orders spent. End turn to watch the enemy.';
  if(!u?.ap && friends(b).some(x=>x.ap))hint='Select a soldier with actions remaining.';
  if(!v.hint && !friends(b).some(x=>x.ap)) hint='Orders spent · end turn to see the enemy response.';
  const info=plan?.ok?plan.label+' · '+plan.cost+' AP · '+plan.detail:'';
  const previewLine=plan?.ok?'<div class="arenaHint previewHint"><b>'+esc(info)+'</b><small>'+esc(predicted(s,plan).summary)+'</small></div>':'<div class="arenaHint" role="status">'+esc(hint)+(selectedEnemy?' · '+selectedEnemy.hp+' HP':'')+'</div>';
  const tools=plan?.ok?'<button class="primary" data-action="confirm">Confirm order</button><button class="smallbtn" data-action="cancel">Cancel</button>':
    specials+'<button class="undo" data-action="undo" '+(!s.undo?'disabled':'')+'>↶ Undo</button><button class="endturn" data-action="endAsk">'+I('play',14)+'End turn</button>';
  const holding=friends(b).some(u=>zone.includes(u.p));
  const goal=b.defend?(holding?'In hold zone':'Enter gold hold zone')+' · hold through T'+R.defenseTurns:b.id==='depot'?(b.carrier?'Carry stores to row 1':'Extract the marked crate'):b.id==='ridge'?(watchers.length?'Radio watched ×'+watchers.length+' · pin or smoke':'Radio clear · reach '+coords(site.goal)):b.armed?(goalText(s).includes('contested')?'Flag contested · Pin or clear its neighbor':'Flag held · survive enemy phase'):'Hold flag for 1 phase or clear the field';
  const intents=(plan?.ok?predicted(s,plan).orders:forecast(s)).map(a=>{
    const who=b.units.find(x=>x.id===a.unit)?.name||'Enemy';
    if(a.type==='shoot'||a.type==='burst')return a.value?(a.targetName||coords(a.to))+' −'+a.value:(a.guarded||a.braced?'Blocked ':'Miss ')+coords(a.to);
    if(a.type==='aim')return 'Aim '+coords(a.to);
    if(a.type==='move')return who+' → '+coords(a.to);
    return who+(a.text.includes('pinned')?' pinned':' holds');
  });
  const upcoming='<div class="arenaForecast"><b>'+(plan?.ok?'AFTER ORDER':'IF YOU END')+'</b><span>'+esc(intents.join(' · ')||'Ground secured')+'</span></div>';
  const scene='<div class="arenaBoard"><div class="fieldwrap"><canvas id="battleboard" aria-label="Tactical battlefield"></canvas><div class="tilegrid">'+grid+'</div></div></div>';
  return '<section class="arena"><header class="arenaTop"><div><small>RUN '+(s.run?.number||1)+(b.raid?'　/　COLUMN '+b.raid.number:'　/　IRON VALE')+'　/　TURN '+pad(b.turn)+'</small><h1>'+esc(PLACES[b.id].name)+'</h1></div><button class="intelButton" data-action="intel">'+I('radio',18)+' Intel</button></header><div class="arenaGoal">'+I('flag',16)+'<strong>'+goal+'</strong><span>'+enemies(b).length+' hostile</span></div>'+upcoming+scene+(b.cards?handView(s,v,u,squadBar)+'</section>':
    '<div class="arenaDeck"><div class="arenaMeta"><span>'+I(loot!==null||b.recovered?'crate':'medal',15)+(b.recovered?'Satchel secured':loot!==null?'Rare satchel '+coords(loot)+' · through T'+(b.weather==='courier'?4:3):esc(buildLabel(s)||'Field squad'))+'</span><button data-action="control" aria-label="'+(v.quick?'Switch to inspect orders':'Switch to quick orders')+'">'+(v.quick?'Quick orders':'Inspect orders')+' ⇄</button></div>'+squadBar+previewLine+'<div class="arenaActions">'+tools+'</div></div></section>');
}
