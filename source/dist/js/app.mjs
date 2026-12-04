import { startFront, endFront, PLAY_TEXT } from './front.mjs';
import { playChoice } from './plays.mjs';
import { frontView, frontIntel } from './frontview.mjs';
import { commission, newOpposition, nextRun, nextWave, depthInfo, draftWave } from './expedition.mjs';
import { FIELD_CARDS, FIND_CARD, withdrawRun, redraw, dispatchWave, equipDeck, dispatchCards, endCardTurn as endTurn, playCard, cardInfo, cardPreview, hasCardTarget, keepCard } from './cards.mjs';
import { RULES as R, PLACES, ROLES, KITS, STARTERS, coords, clone, distance } from './content.mjs';
import { newCampaign, ready, regroup, treat, extractPlan, retreat, order, preview, unitAt, friends, available, resolveGround, firstPatrol, loadout, chooseFind, catchUpFinds } from './engine.mjs';
import { loadGame, saveGame, restoreGame, pack, unpack, notesBackup, readNotesBackup, PREFIX, ORIGINAL, activeCampaign, campaignPrefix, campaignNumber, campaignLabel, savedCampaigns, addCampaign, openCampaign, oldCampaign } from './storage.mjs';
import { titleMenu, pileView, nav, campaign, roster, manual, battleView, esc, lesson, kitChoices, pendingFind, battleIntel, buildLabel } from './views.mjs';
import { drawBoard, prepareArtwork } from './board.mjs';
import { icon as I } from './icons.mjs';
import { mountCompany } from './companyui.mjs';
import { mountDice } from './diceui.mjs';
const gameMode=new URLSearchParams(location.search).get('mode');
if(gameMode==='company'){
  mountCompany();
}else if(gameMode!=='iron-vale'){
  mountDice();
}else{
document.title='Foothold · Operation Iron Vale';
const app = document.querySelector('#app'),
  dialog = document.querySelector('#modal'),
  toast = document.querySelector('#toast');
let state = newCampaign(),
  revision = 0,
  notice = '',
  damaged = false,
  memoryOnly = false,
  stale = false;
let storage, campaignId=ORIGINAL;
try {
  storage = window.localStorage;
  campaignId=activeCampaign(storage);
  let initialSeed=storage.getItem(PREFIX+'seed');
  if(initialSeed===null) {
    initialSeed=String(crypto.getRandomValues(new Uint32Array(1))[0]);
    storage.setItem(PREFIX+'seed',initialSeed);
  }
  ({
    state,
    revision,
    notice
  } = loadGame(storage,Number(initialSeed),campaignId));
} catch (e) {
  if (e.name === 'SecurityError' || e.name === 'QuotaExceededError') {
    memoryOnly = true;
    notice = 'Browser storage is unavailable. Export your campaign before closing this tab.';
  } else {
    damaged = true;
    notice = e.message + ' Import a backup in Settings to continue.';
  }
}
let pref = {
  speed: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'Instant' : 'Normal',
  quick:true,
  guide: true,
  sound: false
};
try {
  const p = JSON.parse(storage.getItem('foothold.preferences') || '{}');
  if (['Normal', 'Fast', 'Instant'].includes(p.speed)) pref.speed = p.speed;
  pref.sound = p.sound === true;
  pref.guide = p.guide !== false;
  pref.quick = p.quick !== false;
  pref.grid=p.grid===true;
} catch {}
const v = {
  guide: pref.guide,
  quick: pref.quick,
  page: 'title',
  loc: state.battle?.id || 'road',
  unit: null,
  mode: 'move',
  plan: null,
  inspect: null,
  hint: '',
  layers: true
};
let animation = null,
  busy = false,
  dialogKind = '',
  prepIDs = [],
  extra = false,
  forwardLine = true,
  imported = null,
  audio = null,
  toaster = null;
let previous = null;
try { previous = oldCampaign(storage); } catch {}

function hydrate(s) {
  commission(s);
  equipDeck(s);
  if (s.undo && !s.undo.battle?.cards) {
    s.undo.career ??= clone(s.career);
    s.undo.run ??= clone(s.run);
    equipDeck(s.undo);
  }
}
function dispatch(s,...args){
  dispatchCards(s,...args);
  if(s.battle&&!pref.grid)startFront(s);
}
function clearOrder() {
  v.plan = null;
  v.inspect = null;
  v.hint = '';
  v.mode = 'move';
  v.card = 'field';
  v.keeping=false;
}
function whichUnit() {
  const b = state.battle;
  if (!b) {
    v.unit = null;
    return;
  }
  if (!friends(b).some(p => p.id === v.unit)) v.unit = (friends(b).find(p => p.ap > 0) || friends(b)[0])?.id;
}
function beginCampaign(s){
  commission(s);
  newOpposition(s);
  loadout(s,STARTERS[s.seed%STARTERS.length]);
  dispatch(s,'road');
}
function showSavedCampaigns(){
  if(memoryOnly){say('This tab cannot save locally. Use Copy Save in Settings to keep this campaign.');return;}
  try{
    const rows=savedCampaigns(storage).sort((a,b)=>Number(b.id===campaignId)-Number(a.id===campaignId));
    const list=rows.map(({id,state:s,error})=>{
      const name=campaignLabel(id,s);
      if(error)return '<div class="campaignSlot"><b>'+esc(name)+'</b><small>'+esc(error)+'</small></div>';
      const location=s.battle?PLACES[s.battle.id].name+' · '+(s.battle.front?'Hand ':'Turn ')+s.battle.turn:s.won?'Greywatch secured':s.run?.ended?'Back at camp':'Campaign map';
      return '<button class="campaignSlot" data-open-campaign="'+esc(id)+'"><strong>'+esc(name)+'</strong><span>'+esc(location)+'</span><small>'+(s.campaignName?'Save '+campaignNumber(id)+' · ':'')+'Day '+s.day+' · Run '+(s.run?.number||1)+' · Seed '+s.seed+(id===campaignId?' · Current':'')+'</small></button>';
    }).join('');
    openModal('campaigns','Saved campaigns',(list?'<div class="campaignList">'+list+'</div>':'<p>Your first campaign will appear here when you start playing.</p>')+'<div class="btnrow"><button class="smallbtn" data-action="newAsk">New campaign</button><button class="smallbtn" data-action="close">Back</button></div>');
  }catch(e){say(e.message);}
}
async function changeCampaign(select){
  if(busy)return;
  if(memoryOnly){say('This tab cannot store another campaign. Copy your save in Settings first.');return;}
  busy=true;
  try{
    const chosen=await lock(()=>select());
    campaignId=chosen.id;state=chosen.state;revision=chosen.revision;notice=chosen.notice;
    hydrate(state);
    stale=damaged=false;imported=null;
    v.unit=null;v.loc=state.battle?.id||'road';v.page=campaignStarted()?'campaign':'title';
    clearOrder();close();render();
    window.scrollTo(0,0);
  }catch(e){say(e.message);}
  finally{busy=false;}
}
function campaignStarted() {
  return Boolean(state.battle || state.gear?.length || state.serial || state.day > 1 || state.won || state.sites.road.visits);
}
function render() {
  if (v.page === 'title') {
    app.innerHTML = '<main class="titlePage">' + titleMenu(state,campaignStarted(),pref.grid,campaignLabel(campaignId,state),campaignId!==ORIGINAL||revision>0||damaged) + (notice ? '<p class="titleNotice" role="status">' + esc(notice) + '</p>' : '') + '</main>';
    return;
  }
  whichUnit();
  const isBattle = v.page === 'campaign' && state.battle;
  app.innerHTML = (isBattle?'':nav(state, v)) + '<main class="' + (isBattle ? 'battlepage' : '') + '">' + (notice ? '<div class="notice" role="status">' + esc(notice) + '</div>' : '') + (v.page === 'squad' ? roster(state) : v.page === 'manual' ? manual() : isBattle ? (state.battle.front?frontView(state,v):battleView(state, v)) : campaign(state, v)) + '</main>';
  if (isBattle) drawBoard(document.querySelector('#battleboard'), state, {
    selected: v.unit,
    mode: v.mode,
    plan: v.plan,
    inspect: v.inspect,
    card:v.card || 'field',
    coach: state.battle.cards ? null : lesson(state,v)?.tile
  });
}
function say(t) {
  toast.textContent = t;
  toast.classList.add('show');
  clearTimeout(toaster);
  toaster = setTimeout(() => toast.classList.remove('show'), 3800);
}
function openModal(kind, title, body) {
  dialogKind = kind;
  dialog.innerHTML = '<div class="modalhead"><h2>' + esc(title) + '</h2><button data-action="close" aria-label="Close dialog">' + I('close', 18) + '</button></div><div class="modalbody">' + body + '</div>';
  dialog.setAttribute('aria-label', title);
  if (!dialog.open) dialog.showModal();
}
function close() {
  if (dialog.open) dialog.close();
  dialogKind = '';
}
function prefs() {
  try {
    storage.setItem('foothold.preferences', JSON.stringify(pref));
  } catch {}
}
function sound(kind) {
  if (!pref.sound) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume().catch(() => {});
    const o = audio.createOscillator(),
      g = audio.createGain();
    o.type = kind === 'shoot' ? 'sawtooth' : 'sine';
    o.frequency.setValueAtTime(kind === 'shoot' ? 100 : 440, audio.currentTime);
    o.frequency.exponentialRampToValueAtTime(kind === 'shoot' ? 35 : 330, audio.currentTime + .08);
    g.gain.setValueAtTime(.035, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .09);
    o.connect(g);
    g.connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + .1);
  } catch {}
}
async function lock(fn) {
  return navigator.locks?.request ? navigator.locks.request(PREFIX+'write', fn) : fn();
}
function persist(next, basis) {
  if (damaged || stale) throw Error(notice);
  if (memoryOnly) return;
  if (basis !== revision) throw Error('Another tab committed first. Review its latest order and try again.');
  try {
    revision = saveGame(storage, next, basis,campaignId);
  } catch (e) {
    if (e.name === 'SecurityError' || e.name === 'QuotaExceededError') {
      memoryOnly = true;
      notice = 'This tab cannot save to browser storage. Use Settings to export your current campaign.';
      return;
    }
    stale = true;
    notice = e.message;
    throw e;
  }
}
function complete(before) {
  document.getElementById('playback').hidden = true;
  animation = null;
  busy = false;
  const aimed=v.inspect;
  clearOrder();
  if(state.battle?.front && state.battle.units.some(u=>u.id===aimed && u.hp))v.inspect=aimed;
  if (before?.battle && state.battle?.units.some(u=>u.id==='bell') && !before.battle.units.some(u=>u.id==='bell')) v.unit='bell';
  if(state.battle && v.quick){
    const current=friends(state.battle).find(u=>u.id===v.unit);
    if(!current?.ap)v.unit=friends(state.battle).find(u=>u.ap)?.id || current?.id;
  }
  whichUnit();
  if(state.battle?.front && !before?.battle?.front) v.hint='Choose a card to play its printed effect.';
  if(before?.battle && state.battle?.turn===before.battle.turn) v.hint=state.battle.last;
  if(before?.battle && state.battle && state.battle.turn>before.battle.turn){
    const previous=new Map(before.battle.units.map(u=>[u.id,u]));
    const changes=[];
    let advanced=0;
    for(const unit of state.battle.units){
      const old=previous.get(unit.id);
      if(!old)continue;
      if(unit.side==='ally' && unit.hp<old.hp)changes.push(unit.name+(unit.hp?' −'+(old.hp-unit.hp)+' HP':' down'));
      if(unit.side==='enemy'){
        if(unit.p!==old.p)advanced++;
        if(Number.isInteger(unit.aim))changes.push(unit.name+' sighted '+coords(unit.aim));
      }
    }
    if(advanced)changes.push(advanced+' advanced');
    v.hint=changes.length?'Last enemy phase · '+changes.join(' · '):(state.battle.phaseSummary?.[0] || 'Enemy phase complete.');
  }
  const arrival=state.battle?.units.find(u=>u.side==='ally' && !before?.battle?.units.some(x=>x.id===u.id));
  if(arrival){
    v.unit=arrival.id;
    if(v.guide && !state.battle.front && state.battle.opening && state.battle.turn===1 && !state.battle.recovered)
      v.hint=arrival.name+' is ready. Tap a lit square to move. IF YOU END shows the enemy reply.';
  }
  render();
  if (before?.battle && !state.battle) {
    v.loc = before.battle.id;
    render();
    report();
  }
}
function animate(before, events, enemyPhase = false) {
  const canvas = document.querySelector('#battleboard');
  if (!canvas || !before.battle || !events?.length || pref.speed === 'Instant' || document.hidden) {
    complete(before);
    return;
  }
  app.inert = true;
  const playback = document.getElementById('playback');
  playback.hidden = false;
  playback.querySelector('span').textContent = enemyPhase ? 'Enemy phase' : 'Resolving order';
  const visual = clone(before),
    speed = (pref.speed === 'Fast' ? 0.4 : 1)*(before.battle.front?.65:1);
  const playing = {
    skip: () => {
      app.inert = false;
      complete(before);
    }
  };
  animation = playing;
  let index = 0,
    start = null;
  const frame = now => {
    if (animation !== playing) return;
    if (start === null) {
      start = now;
      sound(events[index].type);
      playback.querySelector('span').textContent = events[index].text || (enemyPhase ? 'Enemy phase' : 'Resolving order');
    }
    const e = events[index],
      time = (e.type === 'move' ? Math.min(630, 180 + e.path.length * 90) : 475) * speed,
      t = Math.min(1, (now - start) / time);
    drawBoard(canvas, visual, {
      selected: v.unit,
      anim: {
        event: e,
        t
      }
    });
    if (t === 1) {
      if(e.type==='join'){
        const reserve=visual.battle.cards?.reserves.find(u=>u.id===e.unit);
        if(reserve&&!visual.battle.units.some(u=>u.id===e.unit))visual.battle.units.push({...reserve,p:e.to});
      }
      if (e.type === 'move') {
        visual.battle.units.find(p => p.id === e.unit).p = e.path.at(-1);
      }
      if (['shoot','pin','burst'].includes(e.type)) {
        const target = unitAt(visual.battle, e.to);
        if (target) target.hp = Math.max(0, target.hp - e.value);
      }
      index++;
      start = null;
      if (index === events.length) {
        app.inert = false;
        complete(before);
        return;
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
async function mutate(fn, {
  combat = false,
  undoUnit = null,
  preserveUndo = false,
  after = null
} = {}) {
  if (busy) return;
  busy = true;
  const before = state,
    next = clone(state),
    basis = revision;
  try {
    if(!preserveUndo){delete next.undo;delete next.undoUnit;}
    const snapshot=undoUnit?clone(next):null;
    const events = fn(next);
    if(snapshot){next.undo=snapshot;next.undoUnit=undoUnit;}
    await lock(() => persist(next, basis));
    state = next;
    close();
    if (combat) {
      animate(before, events, fn === endTurn || fn === endFront);
      return;
    }
    busy = false;
    clearOrder();
    whichUnit();
    render();
    after?.();
  } catch (e) {
    busy = false;
    app.inert = false;
    say(e.message);
    render();
  }
}
function prepare(reset = true) {
  if(state.run?.ended){nextRunDialog();return;}
  if(!state.gear?.length){openModal('kit','Choose your starting kit',kitChoices(STARTERS));return;}
  const pending=pendingFind(state);
  if(pending){findDialog(pending);return;}
  if (!available(state, v.loc)) return;
  if (reset) {
    prepIDs = ready(state).slice(0, 4).map(p => p.id);
    extra = false;
    forwardLine = true;
  }
  const def = v.loc === 'road' && state.sites.road.held;
  openModal('prepare', def ? 'Prepare defense' : 'Prepare squad', '<div class="overline">' + esc(PLACES[v.loc].name.toUpperCase()) + '</div><p class="modalcopy">' + (v.loc === 'battery' && state.sites.ridge.held ? 'The ridge grants a forward start. ' : '') + 'Choose up to four ready soldiers. Basic dispatch is free.</p><div class="selectlist">' + ready(state).map(p => '<label class="selectrow"><input type="checkbox" data-prep="' + p.id + '" ' + (prepIDs.includes(p.id) ? 'checked' : '') + '>' + I(ROLES[p.role].icon, 17) + '<b>' + esc(p.name) + '</b><small>' + ROLES[p.role].label + (p.returnKit ? ' · ' + p.returnKit.hp + ' HP' : '') + '</small></label>').join('') + '</div><label class="checkrow"><input type="checkbox" id="extra" ' + (extra ? 'checked' : '') + ' ' + (state.supply < 1 ? 'disabled' : '') + '>Spare smoke card in opening hand · 1 supply</label>' + (v.loc === 'battery' && state.sites.ridge.held ? '<label class="checkrow"><input type="checkbox" id="forwardLine" checked>Use ridge approach · deploy on row 2</label>' : '') + '<p class="mutetext" style="margin-top:12px">Victory recovers downed soldiers. On retreat, a downed soldier needs a standing ally beside them to extract.</p>' + (state.pressure === 1 && !def ? '<p class="modalcopy"><b>Patrol deadline.</b> ' + (v.loc === 'battery' ? 'Win here to stop it. A withdrawal or loss cedes the crossing.' : 'The crossing will fall after this dispatch.') + '</p>' : '') + '<div class="btnrow"><button class="primary" data-action="dispatch" ' + (!prepIDs.length ? 'disabled' : '') + '>' + I('flag', 17) + 'Begin operation</button><button class="smallbtn" data-action="close">Cancel</button></div>');
}
function findDialog(id) {
  openModal('find',KITS[state.sites[id].award.choices[0]].doctrine?'Choose your doctrine':'Draft a command card','<p>Pack a card and a rule for this run. It works alongside '+esc(buildLabel(state))+'.</p>'+kitChoices(state.sites[id].award.choices,id,state.supply));
}
function nextRunDialog() {
  if(!state.run?.ended)return;
  const risk=state.pressure===1?' The warned patrol takes Alder Crossing on this day.':'';
  openModal('next','Begin run '+(state.run.number+1)+'?', '<p>A day at camp restores a fieldable squad. Pick a fresh starting deck. Held ground and HQ training carry forward. Greywatch can send one relief soldier to an unfinished fight.'+risk+'</p><p><b>HQ</b> · '+esc(depthInfo(state))+'</p>'+kitChoices(STARTERS).replaceAll('data-kit=','data-restart='));
}
function waveDialog() {
  if(!state.won || state.run.ended)return;
  if(state.run.offer){
    openModal('waveDraft','Draft a reserve card',waveRewards(state));return;
  }
  const r=nextWave(state);
  const forces=r.foes.map(f=>ROLES[f.role].label).join(' · ');
  openModal('column','Reserve column '+r.number, '<p><b>'+esc(r.name)+' at '+PLACES[r.id].name+'</b></p><p>'+esc(forces)+'. Incoming damage bonus +'+r.bonus+'. Fill the Ground track or clear the column.</p><p>Victory adds a card to this run. A defeat ends the run and costs this position.</p><div class="btnrow">'+(ready(state).length?'<button class="primary" data-action="waveStart">Face the column</button>':'<button class="primary" data-action="restCompany">Rest at camp · 1 day</button>')+'<button class="smallbtn" data-action="close">Stay at headquarters</button></div>');
}
function waveRewards(s) {
  if(KITS[s.run?.offer?.[0]]?.doctrine)return '<h3>Choose your doctrine</h3>'+kitChoices(s.run.offer).replaceAll('data-kit=','data-wavepick=');
  return '<div class="kitchoices">'+(s.run.offer||[]).map(k=>KITS[k]?.evolves?kitChoices([k],'',s.supply).replaceAll('data-kit=','data-wavepick='):'<button class="kitpick" data-wavepick="'+k+'">'+I(FIELD_CARDS[k].icon,24)+'<span><strong>'+FIELD_CARDS[k].name+'</strong><small>'+(pref.grid?FIELD_CARDS[k].text:PLAY_TEXT[k])+'</small></span></button>').join('')+'</div>';
}
function report() {
  const r = state.report;
  if (!r) return;
  const award=r.result==='win'?state.sites[r.id]?.award:null;
  const doctrineDraft=KITS[award?.choices[0]]?.doctrine;
  const picks=state.run?.offer?waveRewards(state):award && !award.chosen ? '<h3>'+(doctrineDraft?'Choose your doctrine':'Draft a command card')+'</h3><p>'+(doctrineDraft?'Choose one rule for this run. Its companion card is packed for your next fight.':'Pack one card for your next opening hand. Its squad bonus lasts this run.')+(award.choices.some(k=>KITS[k].rare)?' You secured a rare option.':'')+'</p>'+kitChoices(award.choices,r.id,state.supply):'';
  openModal('report',r.title,'<div class="overline">'+esc(PLACES[r.id].name)+' · DAY '+state.day+(r.turn?' · TURN '+r.turn:'')+'</div><ul>'+r.lines.map(l=>'<li>'+esc(l)+'</li>').join('')+'</ul>'+picks+(state.run?.ended?'<button class="primary" data-action="nextRunDialog">Prepare next run</button>':'')+'<div class="btnrow"><button class="smallbtn" data-action="returnMap">Campaign map</button>'+(state.undo?'<button class="smallbtn" data-action="undo">↶ Undo last order</button>':'')+(state.won?'<button class="primary" data-action="victory">Campaign record</button>':'')+'</div>');
}
function previewImport(next) {
  imported=next;
  const where=next.battle?PLACES[next.battle.id].name+' · turn '+next.battle.turn:'Campaign map';
  openModal('importConfirm','Restore this campaign?','<p>Run '+(next.run?.number||1)+' · Day '+next.day+' · Seed '+next.seed+'</p><p>'+esc(where)+'</p><p>Choose where to restore this backup.</p><div class="btnrow">'+(!memoryOnly?'<button class="primary" data-action="importSeparate">Save as separate campaign</button>':'')+'<button class="smallbtn" data-action="importConfirm">Replace '+esc(campaignLabel(campaignId,state))+'</button><button class="smallbtn" data-action="settings">Cancel</button></div>');
}
async function copyBackup() {
  if(damaged){say('Recover the damaged campaign from a backup first.');return;}
  const text=notesBackup(state,revision);
  try{await navigator.clipboard.writeText(text);say('Campaign copied. Paste it into an Apple note.');}
  catch{
    openModal('copyText','Copy Save','<p>Select and copy the full text, then paste it into Notes.</p><label for="saveText">Campaign backup</label><textarea id="saveText" class="saveText" readonly></textarea><button class="smallbtn" data-action="selectSave">Select all</button>');
    const box=document.getElementById('saveText');box.value=text;box.focus();box.select();
  }
}
function pasteBackup() {
  imported=null;
  openModal('pasteText','Paste Save','<p>Paste your backup from Notes. You can review the campaign before restoring it.</p><label for="saveText">Campaign backup</label><textarea class="saveText" id="saveText" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false"></textarea><p id="pasteError" role="status"></p><div class="btnrow"><button class="primary" data-action="reviewSave">Review backup</button><button class="smallbtn" data-action="settings">Cancel</button></div>');
  document.getElementById('saveText').focus();
}
function settings() {
  openModal('settings', 'Settings', (previous && !state.battle && revision===0 ? '<div class="settingsgroup"><h3>Earlier campaign</h3><p>Continue your original squad on the revised rules, or start the guided patrol from the map.</p><button class="smallbtn" data-action="previousAsk">Resume earlier campaign</button></div>' : '')+'<button class="settingrow" data-action="campaignSaves">Saved campaigns</button><button class="settingrow" data-action="toggleGuide">Field lessons<b>'+(v.guide?'On':'Off')+'</b></button><button class="settingrow" data-action="speed"><span>Animation speed</span><b>' + pref.speed + '</b></button><button class="settingrow" data-action="sound"><span>Audio</span><b>' + (pref.sound ? 'On' : 'Muted') + '</b></button><div class="settingsgroup"><h3>Campaign save</h3><p>Day ' + state.day + ' · Seed ' + state.seed + ' · ' + esc(state.difficulty) + '. Progress saves in this browser after each order. Copy a backup to Apple Notes or paste one here to restore it.</p><div class="btnrow"><button class="primary" data-action="copySave">Copy Save</button><button class="smallbtn" data-action="pasteSave">Paste Save</button></div><div class="btnrow"><button class="smallbtn" data-action="export">Export save</button><button class="smallbtn" data-action="import">Import save</button></div><input id="importFile" type="file" accept=".json,application/json" hidden></div>' + (damaged ? '<div class="btnrow"><button class="smallbtn" data-action="repairAsk">Replace damaged save</button></div>' : '') + '<div class="settingsgroup"><a href="https://github.com/calebljohnston/GPTmain/archive/refs/heads/foothold-iron-vale-v1.zip">Download game, source and tests (.zip)</a><br><a href="field-notes.html">Design and balance notes</a></div>');
}
function victory() {
  if (!state.won) return;
  openModal('victory', 'Iron Vale secured', '<div class="overline">CAMPAIGN RECORD</div><p class="modalcopy">Your squad secured Greywatch on day ' + state.day + ' with ' + Object.values(state.sites).filter(x => x.held).length + ' positions held and ' + state.supply + ' supplies in reserve.</p><p class="modalcopy">Squad kit · '+esc(buildLabel(state)||'Service issue')+'.</p><p class="modalcopy">Your completed valley is saved. You can start another campaign and return to this one from Saved campaigns.</p><div class="btnrow"><button class="smallbtn" data-action="export">Export campaign</button><button class="primary" data-action="newAsk">New campaign</button></div>');
}
function exportSave() {
  const blob = new Blob([pack(state, revision)], {
      type: 'application/json'
    }),
    url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = 'Foothold-' + state.seed + '-Day-' + state.day + '.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  say('Campaign export prepared.');
}
async function replace(next) {
  const oldBattle = next.battle;
  if(next.battle&&!next.battle.front)resolveGround(next);
  hydrate(next);
  if (busy) return;
  busy = true;
  try {
    if (!memoryOnly) await lock(() => {
      revision = restoreGame(storage, next,campaignId);
    });
    state = next;
    damaged = stale = false;
    notice = memoryOnly ? 'Browser storage is unavailable. Export before closing.' : '';
    v.loc = state.battle?.id || 'road';
    v.unit = null;
    v.page = 'campaign';
    clearOrder();
    close();
    render();
    if(oldBattle && !state.battle){v.loc=oldBattle.id;render();report();} else say('Campaign ready.');
  } catch (e) {
    say(e.message);
  } finally {
    busy = false;
  }
}
function selectTile(p, inspectOnly=false) {
  const b = state.battle;
  if (!b) return;
  const at = unitAt(b, p),
    u = b.units.find(x => x.id === v.unit);
  if (b.cards) {
    const key=v.card||'field';
    if (at?.side==='ally' && key==='field') {v.unit=at.id;clearOrder();render();return;}
    const a=cardPreview(state,v.unit,key,p);
    v.inspect=at?.side==='enemy'?at.id:null;
    if(a.ok && v.quick && !inspectOnly){issue(a);return;}
    v.plan=a.ok?a:null;v.hint=a.ok?'':a.why;render();return;
  }
  if (at?.side === 'ally' && v.mode !== 'aid' && v.mode !== 'smoke') {
    v.unit = at.id;
    clearOrder();
    render();
    return;
  }
  const type = ['smoke','aid','pin','mark'].includes(v.mode) ? v.mode : at?.side === 'enemy' ? 'shoot' : v.mode;
  v.inspect = at?.side === 'enemy' ? at.id : null;
  const a = preview(state, v.unit, type, p);
  if(a.ok && v.quick && !inspectOnly){issue(a);return;}
  v.plan = a.ok ? a : null;
  const terrain = state.sites[b.id].terrain[p];
  v.hint = a.ok ? '' : coords(p) + ' · ' + (terrain === 'T' ? 'Solid cover. ' : terrain === '~' ? 'Water. ' : '') + a.why + (at?.side === 'enemy' ? ' Shading shows current firing range.' : '');
  if (!u) v.hint = 'Select a standing soldier.';
  render();
}
function issue(a) {
  mutate(s=>a.card?playCard(s,a.unit,a.card,a.target):order(s,a.unit,a.type,a.target),{combat:true,undoUnit:a.unit});
}
function confirmEnd() {
  const left = friends(state.battle).reduce((n, u) => n + u.ap, 0);
  if (v.quick || !left) {
    mutate(endTurn, {
      combat: true
    });
    return;
  }
  openModal('end', 'End player phase?', '<p class="modalcopy">' + left + ' unused action point' + (left === 1 ? ' remains' : 's remain') + '. Visible defenders will act, then your squad receives fresh orders.</p><div class="btnrow"><button class="primary" data-action="end">End turn</button><button class="smallbtn" data-action="close">Keep planning</button></div>');
}
function retreatAsk() {
  const plan = extractPlan(state);
  openModal('retreat', 'Withdraw squad?', '<p class="modalcopy">Withdrawal ends this run and discards its field cards and kit. HQ unlocks and held ground carry forward. Standing soldiers extract from their current tiles. Downed allies need a standing soldier next to them. Ready survivors keep their remaining health and personal kit. Unextracted stores remain here.</p><ul>' + plan.map(p => '<li>' + esc(p.name) + ' · ' + {
    ready: 'extracts ready',
    injured: 'extracts injured',
    missing: 'will be missing here'
  }[p.status] + '</li>').join('') + '</ul>' + (state.battle.raid ? '<p class="modalcopy">The column takes '+esc(PLACES[state.battle.id].name)+'.</p>' : state.battle.defend || state.pressure === 1 ? '<p class="modalcopy">The warned patrol will take Alder Crossing.</p>' : '') + '<div class="btnrow"><button class="primary" data-action="retreat">Confirm retreat</button><button class="smallbtn" data-action="close">Stay</button></div>');
}
const actions = {
  companyMenu(){const u=new URL(location.href);u.searchParams.set('mode','company');location.href=u.href;},
  close,
  resumeGrid:()=>{v.page='campaign';clearOrder();render();},
  frontEnd:()=>mutate(endFront,{combat:true}),
  frontKeep:()=>{close();v.keeping=!v.keeping;render();},
  campaignSaves:showSavedCampaigns,
  startGame: () => {
    if (damaged) { settings(); return; }
    if(state.run?.ended){nextRunDialog();return;}
    if(state.battle&&!state.battle.front&&!pref.grid){
      mutate(s=>startFront(s,true),{undoUnit:friends(state.battle)[0].id,after:()=>{v.page='campaign';render();}});return;
    }
    if (!campaignStarted()) {
      mutate(beginCampaign,
        {after:()=>{v.page='campaign';v.loc='road';render();}});
      return;
    }
    v.page = 'campaign';
    clearOrder();
    render();
    if (state.battle && !state.gear?.length) openModal('kit','Equip your current squad',kitChoices(STARTERS));
  },
  mainMenu: () => { close(); v.page = 'title'; clearOrder(); render(); window.scrollTo(0,0); },
  nextRunDialog,
  waveDialog,
  waveStart: () => mutate(s=>{dispatchWave(s);if(!pref.grid)startFront(s);},{after:()=>{v.page='campaign';render();}}),
  restCompany: () => mutate(s=>{const done=s.won;s.won=false;regroup(s);s.won=done;},{after:waveDialog}),
  keep: () => {
    const key=v.card, name=cardInfo(state,key).name;
    mutate(s=>keepCard(s,key),{preserveUndo:true,after:()=>{
      v.hint=state.battle.cards.kept===key?name+' kept for your next hand.':name+' released.';
      render();
    }});
  },
  redraw: () => mutate(redraw,{undoUnit:v.unit}),
  deckList: () => openModal('piles','Command deck',pileView(state)),
  fieldGuide: () => openModal('manual', 'Field manual', manual(true)),

  settings,
  control: () => { v.quick=pref.quick=!v.quick; prefs(); close(); clearOrder(); render(); },
  intel: () => openModal('intel','Field intel',(state.battle.front?frontIntel(state)+(state.career.flags.length&&!state.battle.cards.redrawn?'<button class="smallbtn" data-action="redraw">Redraw hand</button>':''):battleIntel(state,v))+(!state.gear?.length?kitChoices(STARTERS):'')+'<div class="btnrow"><button class="primary" data-action="close">Back to battle</button><button class="smallbtn" data-action="mainMenu">Save &amp; exit to menu</button></div>'),
  undo: () => {
    const snapshot=state.undo, actor=state.undoUnit;
    if(snapshot)mutate(s=>Object.assign(s,clone(snapshot)),{after:()=>{v.unit=actor;v.hint='Last order undone.';render();}});
  },
  startPatrol: () => {
    if(state.run?.ended){nextRunDialog();return;}
  if(!state.gear?.length){openModal('kit','Choose your starting kit',kitChoices(STARTERS));return;}
    if (!available(state,'road') || !firstPatrol(state)) return;
    v.loc='road';
    mutate(s=>dispatch(s,'road'),{after:()=>{window.scrollTo(0,0);}});
  },
  tryLesson: () => {
    const tip=lesson(state,v);
    if (!tip?.type) return;
    v.unit=tip.unit; v.mode=tip.type;
    selectTile(tip.tile,true);
  },
  toggleGuide: () => { v.guide=pref.guide=!v.guide; prefs(); render(); if(dialog.open)settings(); },
  previousAsk: () => {
    if(previous && revision===0)openModal('previous','Continue earlier campaign?', '<p class="modalcopy">Bring forward your roster, territory and supplies from day '+previous.day+'. Your original copy stays available on the old link.</p><div class="btnrow"><button class="primary" data-action="previous">Continue campaign</button><button class="smallbtn" data-action="close">Cancel</button></div>');
  },
  previous: () => { if(previous && revision===0)replace(clone(previous)); },

  quickDispatch: () => {
    if(state.pressure===1 && v.loc!=='road' && v.loc!=='battery'){prepare();return;}
    const id=v.loc;
    mutate(s=>dispatch(s,id),{after:()=>{window.scrollTo(0,0);}});
  },
  prepare: () => prepare(),
  victory,
  export: exportSave,
  retreatAsk,
  endAsk: confirmEnd,
  returnMap: () => {
    close();
    v.page = 'campaign';
    if (!state.won && state.report?.result === 'win' && v.loc === 'road') v.loc = 'depot';
    render();
  },
  layers: () => {
    v.layers = !v.layers;
    render();
  },
  log: () => openModal('log', 'Field dispatches', (state.report ? '<h3>' + esc(state.report.title) + '</h3><ul>' + state.report.lines.map(l => '<li>' + esc(l) + '</li>').join('') + '</ul>' : '') + '<ul class="journal">' + state.log.map(l => '<li><small>DAY ' + l.day + '</small>' + esc(l.text) + '</li>').join('') + '</ul>'),
  dispatch: () => mutate(s => dispatch(s, v.loc, extra, prepIDs, forwardLine), {
    after: () => {
      v.unit = prepIDs[0];
      window.scrollTo(0, 0);
      render();
    }
  }),
  regroupAsk: () => openModal('regroup', 'Regroup at camp?', '<p class="modalcopy">Advance one campaign day. Injured soldiers recover and replacements fill the '+(state.muster??4)+' unlocked squad places. Supplies stay at ' + state.supply + '.</p>' + (state.pressure !== null ? '<p class="modalcopy">Patrol clock: ' + state.pressure + ' → ' + (state.pressure === 1 ? 'crossing lost' : state.pressure - 1) + '.</p>' : '') + '<div class="btnrow"><button class="primary" data-action="regroup">Regroup · 1 day</button><button class="smallbtn" data-action="close">Cancel</button></div>'),
  regroup: () => mutate(regroup, {
    after: report
  }),
  interact: () => {
    const u = state.battle.units.find(x => x.id === v.unit);
    v.plan = preview(state, v.unit, 'interact', u.p);
    v.hint = '';
    render();
  },
  confirm: () => {
    const a = v.plan;
    if (a?.ok)issue(a);
  },
  cancel: () => {
    clearOrder();
    render();
  },
  end: () => mutate(endTurn, {
    combat: true
  }),
  retreat: () => mutate(withdrawRun, {
    after: report
  }),
  speed: () => {
    pref.speed = {
      Normal: 'Fast',
      Fast: 'Instant',
      Instant: 'Normal'
    }[pref.speed];
    prefs();
    settings();
  },
  sound: () => {
    pref.sound = !pref.sound;
    prefs();
    sound('move');
    settings();
  },
  copySave:copyBackup,
  pasteSave:pasteBackup,
  selectSave:()=>{const box=document.getElementById('saveText');box.focus();box.select();},
  reviewSave:()=>{try{previewImport(readNotesBackup(document.getElementById('saveText').value));}catch(e){document.getElementById('pasteError').textContent=e.message;}},
  importSeparate:()=>{if(imported)changeCampaign(()=>addCampaign(storage,imported));},
  import: () => document.querySelector('#importFile').click(),
  importConfirm: () => {
    if (imported) {
      replace(imported);
      imported = null;
    }
  },
  repairAsk: () => openModal('repair', 'Replace damaged save?', '<p class="modalcopy">This will replace the unreadable campaign with a fresh Iron Vale campaign. You can import a backup instead.</p><div class="btnrow"><button class="primary" data-action="repair">Replace and restart</button><button class="smallbtn" data-action="settings">Cancel</button></div>'),
  repair: () => {
    if (damaged) replace(newCampaign());
  },
  newAsk: () => {
    if(memoryOnly){say('This tab cannot store a second campaign. Copy your save in Settings first.');return;}
    const seed=crypto.getRandomValues(new Uint32Array(1))[0];
    const next=Math.max(1,...savedCampaigns(storage).map(entry=>campaignNumber(entry.id)))+1;
    openModal('new','New campaign','<p>Start on day one at Alder Crossing with Mercer. Your current campaign stays in Saved campaigns.</p><label class="slotLabel" for="campaignName">Campaign name <input id="campaignName" type="text" maxlength="48" placeholder="Campaign '+next+'" autocomplete="off"></label><details class="campaignOptions"><summary>Campaign options</summary><label class="slotLabel">Seed <input type="number" min="0" max="4294967295" id="newseed" value="'+seed+'"></label><label class="slotLabel">Difficulty <select id="difficulty"><option value="regular">Regular</option><option value="veteran">Veteran · extra patrol</option></select></label>'+(state.won?'<label><input type="checkbox" id="carryTraining"> Carry over completed HQ training</label>':'')+'</details><div class="btnrow"><button class="primary" data-action="new">Start campaign</button><button class="smallbtn" data-action="close">Cancel</button></div>');
  },
  new: () => {
    const n=document.querySelector('#newseed'),seed=n.valueAsNumber;
    if(!n.checkValidity()||!Number.isInteger(seed)){say('Use a whole-number seed from 0 to 4294967295.');return;}
    const fresh=newCampaign(seed,document.querySelector('#difficulty').value);
    const name=document.querySelector('#campaignName').value.trim();
    if(name)fresh.campaignName=name;
    if(state.won&&document.querySelector('#carryTraining')?.checked)fresh.career=clone(state.career);
    beginCampaign(fresh);
    changeCampaign(()=>addCampaign(storage,fresh));
  }
};
document.addEventListener('click', event => {
  const el = event.target.closest('button');
  if (!el || el.disabled || busy) return;
  if(el.dataset.openCampaign){changeCampaign(()=>openCampaign(storage,el.dataset.openCampaign));return;}
  if(el.dataset.front){
    const key=el.dataset.front;
    if(v.keeping){mutate(s=>keepCard(s,key),{preserveUndo:true,after:()=>{v.hint=state.battle.cards.kept===key?'Card kept for the next hand.':'Card released.';render();}});return;}
    const actor=v.unit,target=v.inspect;
    mutate(s=>playChoice(s,key,actor,target),{combat:true,undoUnit:actor});return;
  }
  if(el.dataset.restart){
    mutate(s=>nextRun(s,el.dataset.restart),{after:()=>{v.page='campaign';v.loc=state.sites.road.held?'battery':'road';render();}});return;
  }
  if(el.dataset.wavepick){mutate(s=>draftWave(s,el.dataset.wavepick));return;}
  if(el.dataset.card){
    const key=el.dataset.card;
    clearOrder();
    v.card=key;
    const f=cardInfo(state,key);
    let possible=hasCardTarget(state,v.unit,key);
    let prefix='';
    if(!possible && key!=='field'){
      const alternate=friends(state.battle).find(u=>u.id!==v.unit && hasCardTarget(state,u.id,key));
      if(alternate){v.unit=alternate.id;prefix=alternate.name+' selected. ';possible=true;}
    }
    v.hint=possible?prefix+f.text:key==='field'?'Field order unavailable. Switch soldiers or play a drawn card.':f.role?f.text:'No legal target. Keep '+f.name+' for your next hand or choose another card.';
    render();return;
  }
  if(el.dataset.kit){
    const pick=el.dataset.kit,id=el.dataset.site;
    const start=!id && !state.battle && firstPatrol(state) && ready(state).length;
    mutate(s=>{
      if(id)chooseFind(s,id,pick);
      else {loadout(s,pick);catchUpFinds(s);if(start)dispatch(s,'road');}
    },{after:()=>{if(start){v.page='campaign';v.loc='road';window.scrollTo(0,0);}else if(id==='road')v.loc='depot';render();say(id?FIELD_CARDS[FIND_CARD[pick]].name+' packed for your next opening hand.':KITS[pick].name+' equipped.');}});
    return;
  }
  if (el.dataset.go) {
    v.page = el.dataset.go;
    clearOrder();
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (el.dataset.loc) {
    v.loc = el.dataset.loc;
    render();
    return;
  }
  if(el.dataset.unit && state.battle?.front){v.unit=el.dataset.unit;v.hint='';render();return;}
  if (el.dataset.unit) {
    const armed=v.card;
    clearOrder();
    v.unit=el.dataset.unit;
    if(state.battle?.cards?.hand.includes(armed)){
      v.card=armed;
      const f=cardInfo(state,armed);
      v.hint=hasCardTarget(state,v.unit,armed)?f.text:'This soldier has no target for '+f.name+'. Switch soldiers or keep the card.';
    }
    render();
    return;
  }
  if (el.dataset.tile !== undefined && state.battle?.front){
    const at=unitAt(state.battle,Number(el.dataset.tile));
    if(at?.side==='ally')v.unit=at.id;
    if(at?.side==='enemy')v.inspect=at.id;
    v.hint=at?at.name+' selected.':'';render();return;
  }
  if (el.dataset.tile !== undefined) {
    if(v.quick && event.detail>1)return;
    selectTile(Number(el.dataset.tile));
    return;
  }
  if (el.dataset.mode) {
    if (v.quick && el.dataset.direct!==undefined){
      const a=preview(state,v.unit,el.dataset.mode,Number(el.dataset.direct));
      if(a.ok)issue(a);
      return;
    }
    v.mode = v.mode===el.dataset.mode?'move':el.dataset.mode;
    v.plan = null;
    v.inspect = null;
    v.hint = {
      move: 'Tap a highlighted destination.',
      pin: 'Tap a defender. Pin deals 1 damage and cancels its next order.',
      mark: 'Tap a defender within five tiles. The next shot from another soldier gains 1 damage.',
      shoot: 'Tap an enemy to inspect sight and damage.',
      smoke: 'Tap a tile within three steps. Smoke fills a five-tile cross.',
      aid: 'Tap a wounded standing ally within one tile.'
    }[v.mode];
    render();
    return;
  }
  if (el.dataset.treat) {
    const id = el.dataset.treat,
      p = state.roster.find(x => x.id === id);
    openModal('treat', 'Treat ' + p.name + '?', '<p class="modalcopy">Spend two supplies to make this soldier immediately available. No time passes.</p><div class="btnrow"><button class="primary" data-treatconfirm="' + id + '">Treat · 2 supplies</button><button class="smallbtn" data-action="close">Cancel</button></div>');
    return;
  }
  if (el.dataset.treatconfirm) {
    mutate(s => treat(s, el.dataset.treatconfirm));
    return;
  }
  if (el.dataset.action && Object.hasOwn(actions, el.dataset.action)) actions[el.dataset.action]();
});
document.addEventListener('change', async event => {
  const el = event.target;
  if (el.dataset.prep) {
    const id = el.dataset.prep;
    if (el.checked && prepIDs.length >= 4) {
      el.checked = false;
      say('Four soldiers can deploy.');
      return;
    }
    prepIDs = el.checked ? [...prepIDs, id] : prepIDs.filter(x => x !== id);
    dialog.querySelector('[data-action=dispatch]').disabled = !prepIDs.length;
  }
  if (el.id === 'extra') extra = el.checked;
  if (el.id === 'forwardLine') forwardLine = el.checked;
  if (el.id === 'importFile' && el.files.length) {
    try {
      if (el.files[0].size > 8000000) throw Error('File is too large.');
      previewImport(unpack(await el.files[0].text()).state);
    } catch (e) {
      say(e.message);
      el.value = '';
    }
  }
});
document.querySelector('#playback button').addEventListener('click', () => animation?.skip());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && animation) animation.skip();
});
window.addEventListener('pagehide', () => {
  if (animation) animation.skip();
});
window.addEventListener('storage', e => {
  if(memoryOnly)return;
  const prefix=campaignPrefix(campaignId);
  if(e.key!==prefix+'0' && e.key!==prefix+'1'){
    if(e.key?.startsWith(PREFIX)&&dialogKind==='campaigns')showSavedCampaigns();
    return;
  }
  try {
    const loaded = loadGame(storage,1944,campaignId);
    if (loaded.revision > revision) {
      if (animation) animation.skip();
      state = loaded.state;
      hydrate(state);
      revision = loaded.revision;
      stale = damaged = false;
      notice = loaded.notice;
      clearOrder();
      close();
      render();
      say('Loaded the latest order from your other tab.');
    }
  } catch {
    notice = 'Another tab changed the save. Reload or import a verified backup.';
    stale = true;
    render();
  }
});
hydrate(state);
render();
prepareArtwork(() => { if (state.battle && v.page === 'campaign' && !busy) render(); });

}
