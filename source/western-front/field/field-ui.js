
(function () {
  'use strict';
  const E = window.FieldEngine;
  const C = window.FieldCatalog;
  const M = window.FieldMap;
  const $ = selector => document.querySelector(selector);
  const root = $('#game');
  const sheet = $('#sheet');
  const canvas = $('#terrain');
  const keys = {run:'foothold.field-bag.run.v1', meta:'foothold.field-bag.meta.v1'};
  const guideTabs = {how:'How to play',characters:'People',weapons:'Weapons',tactics:'Tactics',gear:'Equipment',links:'Links'};
  const typeNames = {weapon:'Weapon',field:'Field',supply:'Supply',tactic:'Tactic',gear:'Equipment'};
  const pipCells = [[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const storeRead = key => {try {return JSON.parse(localStorage.getItem(key));} catch {return null;}};
  const rawRun = () => {try {return localStorage.getItem(keys.run);} catch {return undefined;}};
  const parseRun = raw => {try {const value=JSON.parse(raw);return E.validate(value)?value:null;} catch {return null;}};
  const known = id => C.byId[id] || null;
  const nameOf = id => known(id)?.name || '';
  const descOf = id => known(id)?.description || '';
  const dName = die => nameOf(die.source) || (typeNames[die.type] || 'Field') + ' die';
  const button = (act, label, cls='secondary', opts={}) => {
    const id = opts.id != null ? ` data-id="${esc(opts.id)}"` : '';
    const val = opts.value != null ? ` data-value="${esc(opts.value)}"` : '';
    const extra = opts.aria ? ` aria-label="${esc(opts.aria)}"` : '';
    const pressed = opts.pressed != null ? ` aria-pressed="${Boolean(opts.pressed)}"` : '';
    return `<button data-act="${esc(act)}" class="${esc(cls)}"${id}${val}${extra}${pressed}${opts.disabled?' disabled':''}>${label}</button>`;
  };
  const chip = (label,cls='') => `<span class="pill ${esc(cls)}">${esc(label)}</span>`;
  const bar = (value,total,hazard=false) => `<div class="meter ${hazard?'danger':''}" aria-hidden="true"><i style="width:${Math.max(0,Math.min(100,100*value/Math.max(1,total)))}%"></i></div>`;
  const mug = char => {
    const index = Math.max(0,C.characters.findIndex(entry=>entry.id===char));
    return `<span aria-hidden="true" class="portrait" style="--px:${index%7*100/6}%;--py:${Math.floor(index/7)*50}%"></span>`;
  };
  const kit = (x,y) => `<span aria-hidden="true" class="inventory-art" style="--x:${x}%;--y:${y}%"></span>`;
  let saveIssue = false;
  let meta = storeRead(keys.meta) || {};
  let observedRun = rawRun();
  let state = parseRun(observedRun);
  let rollTipSeen = Boolean(storeRead('foothold.field-bag.guide.v1'));
  let home = true;
  let selectedRoute = null;
  let modal = null;
  let guideTab = 'how';
  let selectedDie = null;
  let selectedFace = 1;
  let bagFilter = 'all';
  let toastTimer;
  let demo = E.newRun(199408,meta);
  let lastGamePhase = '';
  function save() {
    const durableBest = storeRead(keys.meta)?.best || 0;
    state.meta.best = Math.max(state.meta.best || 0, state.depth, meta.best || 0, durableBest);
    meta = state.meta;
    try {
      const serialized = JSON.stringify(state);
      localStorage.setItem(keys.run,serialized);
      observedRun = serialized;
      localStorage.setItem(keys.meta,JSON.stringify(state.meta));
      saveIssue = false;
    } catch {
      saveIssue = true;
      tell('Auto-save unavailable. Copy your save from the menu.');
    }
  }
  function tell(message) {
    $('#toast').textContent = message;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(()=>$('#toast').textContent='',2300);
  }
  function syncAnotherTab() {
    const latest = rawRun();
    if (latest===undefined || latest===observedRun) return false;
    const next = parseRun(latest);
    if (latest && !next) return false;
    state=next;observedRun=latest;
    if(!state) home=true;
    meta={...meta,best:Math.max(meta.best||0,state?.meta.best||0,storeRead(keys.meta)?.best||0)};
    if(state)state.meta.best=meta.best;
    selectedRoute=null;closePanel();render();
    tell('Campaign updated from another tab.');
    return true;
  }
  function activeUnit() { return state.squad[state.actor] || state.squad[0]; }
  function usable() { return state && !home; }
  function statusText() { return `${state.depth} ground secured · ${state.squad.filter(u=>u.hp>0).length} in squad`; }
  function action(data) {
    if (!state || !E.act(state,data)) { tell('That action is unavailable.'); return false; }
    if (data.type==='enter' || data.type==='leave') selectedRoute = null;
    save();
    return true;
  }
  function selected() {
    const available = state.routes || [];
    return available.find(item=>item.id===selectedRoute) || available[0];
  }
  function openPanel(type,detail) {
    modal = {type,detail};
    renderModal(true);
    if (!sheet.open) sheet.showModal();
  }
  function closePanel() { modal=null; if (sheet.open) sheet.close(); }
  function ensureRendering(content) { return content.length ? content : '<p class="hint">Nothing here yet.</p>'; }
  function titlePanel() {
    const ongoing = state && state.phase!=='over';
    $('#start').innerHTML = `<div class="start-inner"><div class="title-lockup"><h1>FOOTHOLD</h1><p>Western Front</p></div>
      <p class="start-copy">Lead your squad across enemy territory. Take ground, build your dice bag, and see how far you can go.</p>
      <div class="start-buttons">${ongoing?button('continue','Continue campaign','primary'):''}${button('new','New campaign',ongoing?'secondary':'primary')}${!ongoing?button('guide','Field guide','secondary'):''}</div>
      ${state ? `<div class="start-foot">${esc((ongoing?'Saved run':'Last run')+' · '+statusText())}</div>`:''}</div>`;
  }
  function render() {
    const phase = home ? 'title' : state.phase;
    root.dataset.phase = phase;
    $('#location').textContent = home ? 'Western Front' : `Sector ${state.sector}  /  ${state.depth} secured`;
    $('#resources').innerHTML = home ? '' : `<span class="wallet">${esc(state.coins)} supply</span>`;
    $('#bagButton').hidden = $('#squadButton').hidden = home;
    $('#guideButton').hidden = home;
    $('#start').hidden = !home;
    $('#tray').innerHTML = '';
    $('#orders').innerHTML = '';
    $('#mapNote').innerHTML = '';
    const mainState = home ? (state?.phase==='route'?state:demo) : state;
    if (home) titlePanel();
    else if (phase==='route') renderRoute();
    else if (phase==='battle') renderBattle();
    else if (phase==='camp') renderCamp();
    else if (phase==='event') renderEvent();
    else if (phase==='over') renderEnd();
    if (M) M.render(canvas,mainState,{selectedId:(!home && phase==='route')?selected()?.id:null,onSelect:id=>{
      if (!home && state.phase==='route' && state.routes.some(route=>route.id===id)) {
        selectedRoute = id; render();
      }
    }});
    const toggle = $('#mapToggle');
    toggle.hidden = home || !M?.toggleOverview;
    toggle.textContent = M?.isOverview?.(canvas)?'Zoom in':'Sector map';
    if (lastGamePhase!==phase) $('#orders').scrollTop=0;
    lastGamePhase=phase;
    if (modal) renderModal();
  }
  function renderRoute() {
    const chosen = selected();
    if (!chosen) return;
    const riskText = route => route.objective?.kind==='event'?'Quiet stop':`Risk ${route.risk}`;
    const options = state.routes.map(route=>button('route',`<span class="card-top"><span class="card-name">${esc(route.name)}</span>${chip(riskText(route),route.risk>=3?'hot':'')}</span>
       <span class="card-sub">${esc((route.terrainName || route.terrain) + " · " + route.reward + " supply")}</span>`,
       'route-card'+(route.id===chosen.id?' selected':''),{id:route.id,pressed:route.id===chosen.id})).join('');
    $('#orders').innerHTML = `<div class="eyebrow">Sector ${esc(state.sector)} · Fork ${esc(state.step+1)}</div>
      <h2>Choose your route</h2><div class="route-list">${options}</div><div class="route-summary">
      ${esc(chosen.rival ? chosen.rival.name + ' · ' + chosen.rival.text : chosen.description || '')}
      ${chosen.objective?`<div>${esc(chosen.objective.text)}</div>`:''}</div>
      <div class="spacer"></div>${button('enter','Move to '+esc(chosen.name),'primary focus-primary',{id:chosen.id})}`;
  }
  function diceButton(die) {
    const bits = Array.from({length:9},(_,i)=>`<i class="${pipCells[die.value]?.includes(i)?'on':''}"></i>`).join('');
    return `<div class="die-wrap"><button class="die ${die.held?'held':''} ${die.level?'hot':''}" data-act="hold" data-id="${esc(die.id)}" data-type="${esc(die.type)}" data-power="✦${die.level}" aria-pressed="${Boolean(die.held)}" aria-label="${esc(dName(die))}, ${die.value}${die.level?', powered level '+die.level:''}. ${die.held?'Release':'Hold'} die"><span class="pips" aria-hidden="true">${bits}</span><span class="corner-pip" aria-hidden="true">${die.value}</span></button>
      <span class="die-label">${esc(dName(die).replace(/ die$/,''))}</span><span class="held-status">${die.held?'HELD':''}</span></div>`;
  }
  function displayForecast(f) {
    const hurt = Number(f.hurt)||0;
    return `<div class="battle-report"><div class="spread"><span class="hint">Your attack</span><b class="numbers">${esc(f.attack)} damage</b></div><div class="spread"><span class="hint">Their reply</span><b class="numbers ${hurt?'danger':''}">${hurt?`−${esc(hurt)} HP`:'0 HP lost'}</b></div></div>`;
  }
  function renderBattle() {
    const f = E.preview(state), e = state.enemy, unit = activeUnit();
    const target = state.squad[e.target] || unit;
    const loose = state.hand.filter(d=>!d.held).length;
    const reroll = button('reroll',`Reroll ${loose} · 1 order`,'small-btn',{disabled:state.orders<=0||!loose});
    $('#tray').innerHTML = `<div class="spread"><span class="eyebrow">Your roll</span><button class="rule-button" data-act="forecast">${esc(f.pattern?.name || 'Roll details')} <span aria-hidden="true">›</span></button></div>
       <div class="dice-row">${state.hand.map(diceButton).join('')}</div><div class="tray-tools"><span class="hint">${state.orders} ${state.orders===1?'order':'orders'} · Tap dice to hold</span>
       <div class="action-row">${button('loadout','Equip','small-btn',{disabled:state.orders<=0})}${reroll}</div></div>`;
    const obj = state.objective?.kind==='objective'?state.objective:null;
    const forecastObjective = f.objective;
    const hpBeforeReply = target===unit?Math.min(target.maxHp,target.hp+(f.heal||0)):target.hp;
    const falls = f.hurt>=hpBeforeReply && state.squad.filter(u=>u.hp>0).length===1;
    const securing = !falls && (forecastObjective?.complete || f.attack>=e.hp);
    const commitLabel = falls?'Commit · squad falls':securing?'Commit & secure ground':'Commit roll';
    $('#orders').innerHTML = `<div class="eyebrow">Clash ${esc(state.turn)} · ${esc(state.route?.name || 'Contact')}</div>
      <div class="spread"><h2>${esc(e.name)}</h2><span class="pill hot">${esc(e.hp)}/${esc(e.maxHp)} HP</span></div>${bar(e.hp,e.maxHp,true)}
      <div class="spread"><span class="tiny-label">Enemy roll</span><div class="enemy-row">${e.dice.map(d=>`<span class="enemy-die">${esc(d)}</span>`).join('')}</div></div>
      <p class="hint">Rerolling lets their lowest die roll again and keep the higher number.</p>${displayForecast(f)}
      <div class="spread"><div class="unit-mini">${mug(target.id)}<span class="hint">${esc(nameOf(target.id))}<br><b>${esc(target.hp)}/${esc(target.maxHp)} HP</b></span></div>${button('forecast','Breakdown','small-btn')}</div>
      ${state.route.rival?button('forecast',esc(state.route.rival.name)+' · fort rule ›','objective-strip'):''}
      ${obj?`<button class="objective-strip" data-act="objective"><b>${esc(obj.name)}</b><span>${esc(forecastObjective?.detail || `${obj.progress}/${obj.goal} ${obj.unit||''}`)} ${forecastObjective?.complete && !falls?'· secure now':'›'}</span></button>`:''}
      <div class="spacer"></div>${button('commit',commitLabel,'primary focus-primary'+(falls?' final-loss':''))}`;
    if (state.last && state.turn>1) $('#mapNote').innerHTML = button('last',`${esc(state.last.attack)} dealt · ${esc(state.last.hurt)} taken ›`,'map-chip clickable');
    if (!rollTipSeen && state.depth===0 && state.turn===1) {
      $('#mapNote').innerHTML = `<div class="opening-tip"><span>Your Garand’s powered 4 adds 2 attack. Commit now if you like the forecast.</span>${button('dismiss-tip','×','tip-close',{aria:'Dismiss first-roll tip'})}</div>`;
    }
  }
  function renderCamp() {
    const e = state.last;
    const units = state.squad.filter(u=>u.hp>0);
    const unlocked = state.newUnlocks?.length || 0;
    $('#orders').innerHTML = `<div class="eyebrow">Ground secured · ${esc(state.depth)} total</div>
       <h2>${esc(state.route?.name || 'Field camp')}</h2>
       ${e?.event?`<p class="hint">${esc(e.event)} · +${esc(e.captureReward||0)} supply</p>`:e?button('last',`${e.capturedBy==='objective'?'Objective secured':'Enemy defeated'} · +${esc(e.captureReward || 0)} supply ›`,'small-btn'):''}
       ${unlocked?button('progress',`${unlocked} new unlocks ›`,'unlock-button'):''}
       <div class="camp-squad">${units.map(u=>`<div class="unit-mini">${mug(u.id)}<span class="hint">${esc(nameOf(u.id))}<br><b>${u.hp}/${u.maxHp} HP</b></span></div>`).join('')}</div>
       <div class="controls-list">${button('camp-shop','Visit quartermaster','secondary')}${button('workshop','Upgrade a die face','secondary')}
       ${button('rest',`Rest squad · ${esc(E.restCost(state))} supply`,'subtle',{disabled:units.every(u=>u.hp>=u.maxHp)||state.coins<E.restCost(state)})}</div>
       <div class="spacer"></div>${button('leave','Return to the map','primary focus-primary')}`;
  }
  function renderEvent() {
    const obj = state.objective;
    $('#orders').innerHTML = `<div class="eyebrow">Field encounter</div><h2>${esc(obj.name)}</h2><p class="body-copy">${esc(obj.text)}</p>
      <div class="stack">${obj.choices.map(choice=>button('event',`<b class="card-name">${esc(choice.name)}</b><span class="card-sub">${esc(choice.text)}</span>`,'route-card',{id:choice.id,disabled:(choice.cost||0)>state.coins})).join('')}</div>`;
  }
  function renderEnd() {
    $('#orders').innerHTML = `<div class="eyebrow">Campaign record</div><h2>End of the line</h2><p class="body-copy">Your squad reached sector ${esc(state.sector)} and secured ${esc(state.depth)} ground.</p>
      <div class="paper"><div class="tiny-label">Farthest advance</div><h3>${esc(state.meta.best || state.depth)} ground</h3></div>
      ${state.last?button('last','Review the final exchange','secondary'):''}${button('progress','View campaign unlocks','secondary')}<div class="spacer"></div>${button('new','Start another run','primary')}`;
  }
  function panelShell(tag,title,content,reset) {
    const body = $('#sheetBody');
    const previous = reset?0:body.scrollTop;
    $('#sheetTag').textContent = tag; $('#sheetTitle').textContent = title;
    body.innerHTML = content; body.scrollTop = previous;
  }
  function rulesGuide() {
    return `<div class="stack">
      <div class="paper"><h3>Take ground</h3><p class="rule-line">Tap a road or destination to inspect it. Move your squad once you’ve compared the risks and rewards. Some landmarks can be secured by fulfilling a local objective.</p></div>
      <div class="paper"><h3>Read the exchange</h3><p class="rule-line">Both sides roll. Your 1s and 2s give guard, higher pips give attack, and matching enemy pips adds guard. Pairs, triples and runs add damage. Both sides resolve when you commit.</p></div>
      <div class="paper"><h3>Hold or commit</h3><p class="rule-line">Tap dice to hold them. A reroll costs one order and lets the enemy reroll its lowest die and keep the higher result. A rule that rewards holding a die triggers once it survives a reroll.</p></div>
      <div class="paper"><h3>Build your squad</h3><p class="rule-line">Spend a combat order to issue equipment from your bag. A soldier keeps their loadout across the run. Recruit more soldiers at camp and switch who acts from Squad.</p></div>
      <div class="paper"><h3>Shape your bag</h3><p class="rule-line">A new clash draws five dice. Each ✦ marks a powered face. Upgrade one face, commission a fresh copy, or store a die at camp. A smaller bag draws its strongest dice more often.</p></div></div>`;
  }
  function guidePanel(reset) {
    const tabs = Object.entries(guideTabs).map(([key,name])=>button('guide-tab',esc(name),'tab'+(guideTab===key?' selected':''),{id:key,pressed:key===guideTab})).join('');
    let cards = '';
    if (guideTab==='how') cards=rulesGuide();
    else {
      const entries = guideTab==='links' ? E.links : C[guideTab];
      cards = `<p class="sheet-note">${entries.length} ${esc(guideTabs[guideTab].toLowerCase())}</p><div class="card-grid">${entries.map(entry=>`<article class="catalog-item"><div class="mug-row">${guideTab==='characters'?mug(entry.id):''}<div class="mug-info"><b>${esc(entry.name)}</b>${entry.tag?`<span class="card-sub">${esc(entry.tag)}</span>`:''}</div></div><p class="rule-line">${esc(entry.description || entry.text)}</p></article>`).join('')}</div>`;
    }
    panelShell('Field guide','Rules & collection',`<div class="tab-row">${tabs}</div>${cards}`,reset);
  }
  function bagDetail(die,workshop) {
    const face = selectedFace;
    const level = die.levels[face-1];
    const diceType = typeNames[die.type]||die.type;
    const upgradeCost = E.upgradeCost(state,die.id,face);
    const faces = die.levels.map((n,i)=>button('face',`<b>${i+1}</b><small>${n?'✦ '+n:'BASIC'}</small>`,'face'+(face===i+1?' selected':''),{value:i+1,pressed:face===i+1,aria:`Face ${i+1}, ${n?'power '+n:'basic'}`})).join('');
    const allowed = state.phase==='camp';
    const strength = [0,2,5,10];
    const power = n => {
      const points = strength[n];
      if(die.type==='supply') return `${points} guard`;
      if(die.type==='tactic') return `${Math.floor(points/2)} attack + ${Math.ceil(points/2)} guard`;
      return `${points} attack`;
    };
    const chance = Math.round(Math.min(1,5/state.bag.length)*100);
    return `${button(workshop?'workshop':'bag','‹ All dice','small-btn')}<div class="group-title"><h3>${esc(dName(die))}</h3>${chip(diceType)}</div>
      <p class="hint">Die ${esc(die.id.replace(/^d/,''))} · Standard draw chance ${chance}%. ${die.source?'When equipped: '+esc(descOf(die.source)):''}</p><div class="faces">${faces}</div>
      <div class="paper"><div class="spread"><b>Face ${face}</b>${chip(level?'Power '+level:'Basic')}</div>
         <p class="rule-line">${level>=3?`Maximum power · Adds ${power(level)}.`:`${level?'Adds '+power(level):'No face bonus'} → ${power(level+1)} when upgraded. This face still rolls as a ${face}.`}</p></div>
      ${allowed&&level<3?`<div class="action-row" style="margin-top:9px">${button('upgrade',`Upgrade face ${face} · ${esc(upgradeCost)} supply`,'primary',{id:die.id,value:face,disabled:state.coins<upgradeCost})}</div>`:''}
      ${allowed?`<div class="group-title"><h3>Tune this bag</h3></div><p class="sheet-note">Copies start with their original powered face. Stored dice keep their upgrades outside the draw. At least five dice must stay in the bag.</p><div class="action-row">${die.source?button('copyDie','Commission copy · 5 supply','secondary',{id:die.id,disabled:state.coins<5}):''}${button('stow','Store die','secondary',{id:die.id,disabled:state.bag.length<=5})}</div>`:''}
      ${!allowed?'<p class="sheet-note">Upgrade individual faces after you secure ground.</p>':''}`;
  }
  function bagPanel(reset) {
    const workshop = modal.type==='workshop';
    const die = state.bag.find(d=>d.id===selectedDie);
    if (die) {panelShell(workshop?'Camp workshop':'Dice bag',`${state.coins} supply available`,bagDetail(die,workshop),reset);return;}
    const types = [...new Set(state.bag.map(d=>d.type))];
    const tabs = ['all',...types].map(key=>button('bag-filter',key==='all'?'All dice':esc(typeNames[key]||key),'tab'+(key===bagFilter?' selected':''),{id:key,pressed:key===bagFilter})).join('');
    const dice = state.bag.filter(d=>bagFilter==='all'||bagFilter===d.type);
    const reserve = state.reserve || [];
    const stored = reserve.length?`<div class="group-title"><h3>Stored dice</h3></div><div class="stack">${reserve.map(d=>`<div class="paper spread"><span><b>${esc(dName(d))}</b> · ${esc(d.id)}</span>${state.phase==='camp'?button('restoreDie','Return to bag','small-btn',{id:d.id}):chip('Stored')}</div>`).join('')}</div>`:'';
    const activeLinks = state.links.map(id=>E.links.find(link=>link.id===id)).filter(Boolean);
    const links = activeLinks.length?`<div class="group-title"><h3>Active links</h3></div>${activeLinks.map(l=>`<div class="paper"><b>${esc(l.name)}</b><p class="rule-line">${esc(l.text)}</p></div>`).join('')}`:'';
    panelShell(workshop?'Camp workshop':'Your inventory',workshop?'Upgrade a die face':'Dice bag',`<p class="sheet-note">Draw 5 of ${state.bag.length} active dice each clash · ${esc(state.coins)} supply. ${workshop?'Choose a die, then one of its six faces.':'Tap a die to inspect its six faces.'}</p><div class="tab-row">${tabs}</div><div class="bag-grid">${dice.map(d=>button('die',`<div class="card-top"><b>${esc(dName(d))}</b>${chip(typeNames[d.type]||d.type)}</div><div class="face-sequence">${d.levels.map((level,i)=>`<span class="${level?'powered':''}">${i+1}${level?'<sup>✦'+level+'</sup>':''}</span>`).join('')}</div>`,'die-pick',{id:d.id})).join('')}</div>${stored}${links}`,reset);
  }
  function squadCard(unit,index) {
    const selected = index===state.actor;
    const equipment = [['Weapon',unit.weapon],['Tactic',unit.tactic],['Equipment',unit.gear]].map(([label,id])=>`<div class="loadout-line"><span class="tiny-label">${label}</span><div><b>${esc(nameOf(id)||'Empty')}</b>${id?`<p class="rule-line">${esc(descOf(id))}</p>`:''}</div></div>`).join('');
    return `<div class="paper"><div class="mug-row">${mug(unit.id)}<div class="mug-info"><b>${esc(nameOf(unit.id))}</b><p class="hint">${esc(known(unit.id)?.role||'Soldier')} · ${unit.hp}/${unit.maxHp} HP</p></div>
      ${selected?chip('Active'):['battle','camp','route'].includes(state.phase)?button('actor','Make active','small-btn',{value:index,disabled:unit.hp<=0}):''}</div><p class="rule-line">${esc(descOf(unit.id))}</p>${equipment}</div>`;
  }
  function loadoutPanel(reset) {
    const unit = activeUnit();
    const knownRolls = state.hand.filter(d=>E.canEquip(state,d));
    const types = ['weapon','tactic','supply'].filter(type=>E.canIssue(state,type));
    const cards = knownRolls.map(d=>button('equip',`<b>${esc(dName(d))}</b>${chip(typeNames[d.type])}<div class="card-sub">${esc(descOf(d.source))}</div>`,'shop-card',{id:d.id,disabled:!state.orders})).join('');
    const hires = state.squad.filter(x=>x.hp>0).length>1 ? `<div class="tab-row">${state.squad.map((u,i)=>button('actor',esc(nameOf(u.id)),'tab'+(state.actor===i?' selected':''),{value:i,disabled:!u.hp})).join('')}</div>`:'';
    panelShell('Spend one order','Equip '+nameOf(unit.id),`${hires}<p class="sheet-note">Swap the item in its matching slot. The new equipment stays with ${esc(nameOf(unit.id))} for the run.</p>
      ${cards?`<div class="group-title"><h3>Shown in your roll</h3></div><div class="shop-grid">${cards}</div>`:''}
      ${types.length?`<div class="group-title"><h3>Issue from the bag</h3></div><p class="sheet-note">Draw and equip a matching die. An off-tray die rolls into your first unheld slot.</p><div class="tab-row">${types.map(t=>button('issue','Issue '+typeNames[t].toLowerCase(),'secondary',{id:t,disabled:!state.orders})).join('')}</div>`:''}
      ${!cards&&!types.length?`<div class="paper"><b>Your current kit is already issued.</b><p class="rule-line">Buy another equipment die at camp to add a new loadout choice.</p></div>`:''}`,reset);
  }
  function forecastPanel(last,reset) {
    const f = last?state.last:E.preview(state);
    if (!f) {closePanel();return;}
    const effects = Array.isArray(f.effects)?f.effects:[];
    const rival = state.route?.rival;
    const desc = effects.map(item=>`<div class="paper"><b>${esc(item.name||'Roll effect')}</b><p class="rule-line">${esc(item.text || item.description || '')}</p></div>`).join('');
    const stats = [['Attack',f.attack],['Enemy attack',f.incoming],['Guard',f.guard],['HP lost',f.hurt],['Healing',f.heal],['Supply gained',f.coins],['Next orders',f.nextOrders]];
    panelShell(last?'Resolved exchange':'Current forecast',last?'Last exchange':(f.pattern?.name || 'Roll breakdown'),`<div class="result-grid">${stats.filter(([label,value],i)=>i<4||value).map(([label,value])=>`<div><span class="tiny-label">${label}</span><b>${esc(value||0)}</b></div>`).join('')}</div>
       ${rival?`<div class="paper"><b>${esc(rival.name)}</b><p class="rule-line">${esc(rival.text)} ${esc(f.fortReply?.detail||'')}</p></div>`:''}
       ${desc?`<div class="group-title"><h3>What triggered</h3></div>${desc}`:'<p class="sheet-note">No additional loadout rules triggered on this roll.</p>'}`,reset);
  }
  function campShop(reset) {
    const cards = state.offers.map(offer=>{
      const source = known(offer.source);
      const art = source?.kind==='character'?mug(source.id):offer.kind==='link'?kit(0,0):offer.kind==='recruit'?mug(offer.source):'';
      return button('buy',`<div class="mug-row">${art}<div class="mug-info"><span class="tiny-label">${esc(offer.kind==='die'?(typeNames[source?.kind]||'Equipment')+' die':offer.kind)}</span><div class="spread"><b>${esc(offer.name)}</b><span class="cost">${esc(offer.cost)} supply</span></div></div></div><p class="rule-line">${esc(offer.text || source?.description)}</p>`,'shop-card',{id:offer.id,disabled:offer.cost>state.coins || (offer.kind==='recruit'&&state.squad.filter(u=>u.hp>0).length>=3)});
    }).join('');
    panelShell('Field camp','Quartermaster',`<p class="sheet-note">${state.coins} supply available · Purchases are yours for this run.</p><div class="shop-grid">${ensureRendering(cards)}</div>`,reset);
  }
  function progressPanel(reset) {
    const m = state?.meta || meta;
    const all = [...C.characters,...C.weapons,...C.tactics,...C.gear];
    const marks=[...new Set(all.map(e=>e.unlock))].sort((a,b)=>a-b);
    const rows=marks.map(mark=>{const pool=all.filter(e=>e.unlock===mark);return `<div class="paper"><div class="spread"><b>${mark?'Secure '+mark+' ground':'Starting pool'}</b>${chip(mark<=(m.best||0)?'Unlocked':'Locked')}</div><p class="rule-line">${esc(pool.map(e=>e.name).join(' · '))}</p></div>`;}).join('');
    panelShell('Campaign record','Milestones',`<div class="paper"><div class="tiny-label">Farthest advance</div><h3>${esc(m.best||0)} ground secured</h3></div>
       <p class="sheet-note">Each new milestone expands the pool for future runs.</p>
       ${rows}`,reset);
  }
  function exportText() { return JSON.stringify({format:'foothold-field-bag',version:1,run:state,meta:state?.meta||meta}); }
  function savePanel(reset) {
    panelShell('Campaign menu','Save & restore',`<p class="sheet-note">${saveIssue?'Auto-save unavailable on this device.':'Your field campaign saves automatically in this browser.'} Copy a backup to Notes to carry it between devices.</p>
       <div class="action-row">${button('copy','Copy current save','secondary',{disabled:!state})}</div>
       <div class="group-title"><h3>Restore a backup</h3></div><textarea id="pasteSave" aria-label="Paste exported campaign save" placeholder="Paste a Foothold dice-bag save"></textarea>
       <div class="action-row">${button('import','Check backup','secondary')}</div><p id="saveInfo" class="notice" role="status"></p>`,reset);
  }
  function menuPanel(reset) {
    panelShell('Western Front','Campaign menu',`<div class="menu-grid">${button('guide','Field guide')}${button('progress','Milestones')}${button('save-panel','Save & restore')}
       ${home?'':button('home','Title screen')}${button('new','New campaign')}</div>
       <a class="legacy-link" href="scorecard.html">Open previous campaign edition ↗</a>`,reset);
  }
  function renderModal(reset=false) {
    const key = modal?.type;
    if (key==='guide') guidePanel(reset);
    else if (key==='menu') menuPanel(reset);
    else if (key==='progress') progressPanel(reset);
    else if (key==='save') savePanel(reset);
    else if (key==='confirm-import') panelShell('Save & restore','Restore this campaign?',`<p class="body-copy">Restore the backup at sector ${esc(modal.detail.sector)}, ${esc(modal.detail.depth)} ground secured? This replaces the current dice-bag run on this device.</p><div class="action-row">${button('save-panel','Keep current save')}${button('restore','Restore backup','primary')}</div>`,reset);
    else if (key==='confirm-new') panelShell('New campaign','Start a fresh run?',`<p class="body-copy">Your current run ends when you deploy. Campaign milestones carry forward.</p><div class="action-row">${button('close','Keep current run')}${button('deploy','Start fresh','primary')}</div>`,reset);
    else if (key==='leader') leaderPanel(reset);
    else if (key==='bag'||key==='workshop') bagPanel(reset);
    else if (key==='shop') campShop(reset);
    else if (key==='squad') panelShell('Your squad',`${state.squad.filter(u=>u.hp>0).length} of 3 soldiers`,state.squad.map(squadCard).join(''),reset);
    else if (key==='loadout') loadoutPanel(reset);
    else if (key==='forecast'||key==='last') forecastPanel(key==='last',reset);
    else if (key==='objective') {const obj=state.objective;panelShell('Alternate way to secure ground',obj.name,`<p class="body-copy">${esc(obj.text)}</p><div class="paper"><b>Current forecast</b><p class="rule-line">${esc(E.preview(state).objective?.detail)}</p></div>`,reset);}
  }
  function leaderOptions() {
    if (E.availableCharacters) return E.availableCharacters(state?.meta || meta);
    const m = state?.meta || meta;
    return C.characters.filter(c=>c.id===C.characters[0].id || (Number.isFinite(c.unlock)&&c.unlock<=(m.best||0)));
  }
  function leaderPanel(reset) {
    const options = leaderOptions();
    panelShell('New campaign','Choose your leader',`<div class="card-grid">${options.map(c=>button('deploy-as',`<div class="mug-row">${mug(c.id)}<div class="mug-info"><b>${esc(c.name)}</b><span class="card-sub">${esc(c.role)}</span></div></div><p class="rule-line">${esc(c.description)}</p>`,'shop-card',{id:c.id})).join('')}</div>`,reset);
  }
  function deploy(charId) {
    closePanel(); state=E.newRun(Math.floor(Math.random()*0xffffffff),state?.meta||meta,charId);
    home=false; selectedRoute=null; save(); render();
  }
  function startNew(force=false) {
    if (!force && state && state.phase!=='over') {openPanel('confirm-new');return;}
    const choices = leaderOptions();
    if ((state?.meta.best || meta.best || 0)>0 && choices.length>1) openPanel('leader'); else deploy(choices[0]?.id);
  }
  async function copySave() {
    const data = exportText();
    try {await navigator.clipboard.writeText(data); $('#saveInfo').textContent='Copied. Paste into Notes.';}
    catch {const area=$('#pasteSave');area.value=data;area.focus();area.select();$('#saveInfo').textContent='Save selected. Use Copy, then paste into Notes.';}
  }
  function importSave() {
    try {
      const raw=JSON.parse($('#pasteSave').value.trim());
      if (raw.format!=='foothold-field-bag' || raw.version!==1 || !E.validate(raw.run)) throw new Error();
      openPanel('confirm-import',raw.run);
    } catch {$('#saveInfo').textContent='This backup could not be read. Paste the entire dice-bag campaign save.';}
  }
  function click(act,id,value) {
    switch (act) {
      case 'new': startNew(); return;
      case 'deploy': startNew(true); return;
      case 'deploy-as': deploy(id); return;
      case 'continue': if(state){home=false;closePanel();render();}return;
      case 'home': home=true;closePanel();render();return;
      case 'close': closePanel();return;
      case 'guide': guideTab='how';openPanel('guide');return;
      case 'guide-tab': guideTab=id;renderModal(true);return;
      case 'menu': openPanel('menu');return;
      case 'progress': openPanel('progress');return;
      case 'save-panel': openPanel('save');return;
      case 'copy': copySave();return;
      case 'import': importSave();return;
      case 'restore': state=modal.detail;save();home=false;selectedRoute=null;closePanel();render();tell('Campaign restored.');return;
    }
    if (!usable()) return;
    switch (act) {
      case 'overview': M?.toggleOverview?.(canvas);$('#mapToggle').textContent=M?.isOverview?.(canvas)?'Zoom in':'Sector map';return;
      case 'dismiss-tip': rollTipSeen=true;try{localStorage.setItem('foothold.field-bag.guide.v1','true');}catch{}break;
      case 'route': selectedRoute=id;break;
      case 'enter': if (!action({type:'enter',id})) return;break;
      case 'hold': if (!action({type:'hold',id}))return;break;
      case 'reroll': if (!action({type:'reroll'}))return;render();for (const die of document.querySelectorAll('.die:not(.held)')) die.classList.add('settle');return;
      case 'commit': if (!action({type:'commit'}))return;break;
      case 'event': if (!action({type:'event',id}))return;break;
      case 'leave': if (!action({type:'leave'}))return;break;
      case 'rest': if (!action({type:'rest'}))return;tell('Squad treated.');break;
      case 'actor': if (!action({type:'actor',index:Number(value)}))return;break;
      case 'equip': if (!action({type:'equip',id}))return;closePanel();tell('Loadout updated.');break;
      case 'issue': if (!action({type:'issue',kind:id}))return;closePanel();tell('Item issued to '+nameOf(activeUnit().id)+'.');break;
      case 'loadout': openPanel('loadout');return;
      case 'last':case 'forecast':case 'squad':case 'objective':openPanel(act);return;
      case 'bag':case 'workshop': selectedDie=null;selectedFace=1;bagFilter='all';openPanel(act);return;
      case 'die': selectedDie=id;selectedFace=1;renderModal(true);return;
      case 'face': selectedFace=Number(value);renderModal();return;
      case 'bag-filter': bagFilter=id;renderModal();return;
      case 'upgrade': if (!action({type:'upgrade',id,face:Number(value)}))return;tell('Face '+value+' upgraded.');break;
      case 'copyDie': if (!action({type:act,id}))return;tell('Fresh copy added to the bag.');break;
      case 'stow': if (!action({type:act,id}))return;selectedDie=null;tell('Die stored with its upgrades.');break;
      case 'restoreDie': if (!action({type:act,id}))return;tell('Die returned to the bag.');break;
      case 'camp-shop':openPanel('shop');return;
      case 'buy':{
        const offer=state.offers.find(o=>o.id===id);
        if (!action({type:'buy',id}))return;
        tell((offer?.name||'Purchase')+' acquired.');break;
      }
    }
    render();
  }
  const mutations = new Set(['new','deploy','deploy-as','restore','enter','hold','reroll','commit','event','leave','rest','actor','equip','issue','buy','upgrade','copyDie','stow','restoreDie']);
  document.addEventListener('click',event=>{
    const target = event.target.closest?.('[data-act]');
    if (!target || target.disabled) return;
    const keyboard = event.detail===0;
    const pending = observedRun;
    const act = target.dataset.act;
    const runAction = () => {
      if (mutations.has(act) && (syncAnotherTab() || observedRun!==pending)) return;
      click(act,target.dataset.id,target.dataset.value);
      if (keyboard && !document.contains(target) && !sheet.open) {
        const next = [...document.querySelectorAll('[data-act]')].find(el=>el.dataset.act===act&&el.dataset.id===target.dataset.id&&!el.disabled&&!el.hidden);
        next?.focus({preventScroll:true});
      }
    };
    if (mutations.has(act) && navigator.locks) {
      let acquired=false;
      navigator.locks.request(keys.run,()=>{acquired=true;runAction();}).catch(error=>{
        if(!acquired && document.contains(target)) runAction();
        else console.error(error);
      });
    } else {
      runAction();
    }
  });
  window.addEventListener('storage',event=>{if(event.key===keys.run || event.key===null)syncAnotherTab();});
  window.addEventListener('pageshow',syncAnotherTab);
  sheet.addEventListener('cancel',()=>{modal=null;});
  sheet.addEventListener('close',()=>{if(!sheet.open)modal=null;});
  sheet.addEventListener('click',event=>{if(event.target===sheet)closePanel();});
  render();
})();
