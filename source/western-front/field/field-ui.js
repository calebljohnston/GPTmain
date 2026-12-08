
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
  const guideTabs = {how:'How to play',characters:'Classes',weapons:'Weapons',tactics:'Tactics',gear:'Equipment',links:'Links'};
  const typeNames = {weapon:'Weapon',field:'Attack',supply:'Equipment',tactic:'Tactic',gear:'Equipment'};
  const pipCells = [[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const storeRead = key => {try {return JSON.parse(localStorage.getItem(key));} catch {return null;}};
  const rawRun = () => {try {return localStorage.getItem(keys.run);} catch {return undefined;}};
  const parseRun = raw => {try {const value=JSON.parse(raw);if(!E.validate(value))return null;E.adoptBattleFlow(value);return value;} catch {return null;}};
  const known = id => C.byId[id] || null;
  const nameOf = id => known(id)?.name || '';
  const descOf = id => known(id)?.description || '';
  // Each atlas cell is one painted item. Rows follow the armory sheet from top to bottom.
  const itemCells = [
    'w-garand','w-carbine','w-sten','w-webley','w-enfield',
    'w-bren','w-bar','w-thompson','w-m3','w-mas',
    'w-mosin','w-welrod','w-lewis','w-johnson','w-vickers',
    'w-springfield','w-beretta','w-ppsh','w-chatellerault','w-fg42',
    'w-scotti','g-dressing','g-radio','g-cycle','g-hauler',
    'g-platoon','g-halftrack','g-workbench','g-car','g-crew'
  ];
  function itemArt(id) {
    const index=itemCells.indexOf(id);
    if (index>=0) return `<span class="item-art" aria-hidden="true" style="--item-x:${index%5*25}%;--item-y:${Math.floor(index/5)*20}%"></span>`;
    return known(id)?.kind==='tactic' ? '<span class="item-art order-art" aria-hidden="true"></span>' : '';
  }
  function itemStat(id) {
    const label=C.statLabel(id);
    return label ? `<span class="item-stat">${esc(label)}</span>` : '';
  }
  const dName = die => nameOf(die.source) || 'Attack die '+die.id.slice(1);
  const button = (act, label, cls='secondary', opts={}) => {
    const id = opts.id != null ? ` data-id="${esc(opts.id)}"` : '';
    const val = opts.value != null ? ` data-value="${esc(opts.value)}"` : '';
    const extra = opts.aria ? ` aria-label="${esc(opts.aria)}"` : '';
    const pressed = opts.pressed != null ? ` aria-pressed="${Boolean(opts.pressed)}"` : '';
    return `<button data-act="${esc(act)}" class="${esc(cls)}"${id}${val}${extra}${pressed}${opts.disabled?' disabled':''}>${label}</button>`;
  };
  const chip = (label,cls='') => `<span class="pill ${esc(cls)}">${esc(label)}</span>`;
  function healthPreview(before,after,max) {
    const lower=Math.min(before,after)*100/max,change=Math.abs(before-after)*100/max;
    return `<div class="health-preview" aria-hidden="true"><i style="width:${lower}%"></i><em class="${after>before?'healed':''}" style="width:${change}%"></em></div>`;
  }
  const mug = char => {
    const index = Math.max(0,C.characters.findIndex(entry=>entry.id===char));
    return `<span aria-hidden="true" class="portrait" style="--px:${index%7*100/6}%;--py:${Math.floor(index/7)*50}%"></span>`;
  };
  const kit = (x,y) => `<span aria-hidden="true" class="inventory-art" style="--x:${x}%;--y:${y}%"></span>`;
  let saveIssue = false;
  let meta = storeRead(keys.meta) || {};
  let observedRun = rawRun();
  let state = parseRun(observedRun);
  meta=E.mergeMeta(meta,state?.meta);
  if(state) state.meta=meta;
  let playback=false;
  const rerollSelection = new Set();
  let rollFeedback = '';
  let home = true;
  let selectedRoute = null;
  let modal = null;
  let guideTab = 'how';
  let inspectedMember = 0;
  let rewardMember=null;
  let skillFace = 1;
  let selectedDie = null;
  let selectedFace = 1;
  let bagFilter = 'all';
  let toastTimer;
  let lastGamePhase = '';
  function save() {
    state.meta=E.mergeMeta(meta,state.meta,storeRead(keys.meta));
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
    rerollSelection.clear();rollFeedback='';
    state=next;observedRun=latest;
    if(!state) home=true;
    meta=E.mergeMeta(meta,state?.meta,storeRead(keys.meta));
    if(state)state.meta=meta;
    selectedRoute=null;closePanel();render();
    tell('Campaign updated from another tab.');
    return true;
  }
  function activeUnit() { return state.squad[state.actor] || state.squad[0]; }
  function usable() { return state && !home; }
  function statusText() { return `${state.depth} ground secured · ${state.squad.filter(u=>u.hp>0).length} in squad`; }
  function action(data) {
    if (!state || !E.act(state,data)) { tell('That action is unavailable.'); return false; }
    if(data.type==='enter' && state.phase==='event') {
      const options=availableStopChoices();
      if(options.length===1 && !options[0].cost)E.act(state,{type:'event',id:options[0].id});
    }
    if (state.phase==='camp' && ['claim-position','event','enter'].includes(data.type)) {
      const grant=introReward(E.rewards(state));
      if(grant)E.act(state,{type:'reward',id:grant.id});
    }
    if(state.phase==='camp' && state.rewardClaimed && !E.hasShop(state) && !E.recoveredWeapon(state) &&
       ['claim-position','event','enter','reward','recover-weapon','salvage-weapon'].includes(data.type)) {
      E.act(state,{type:'leave'});
    }
    if (data.type==='enter' || data.type==='leave' || state.phase==='route') selectedRoute = null;
    if (data.type==='issue' || data.type==='equip') {
      rollFeedback='';
      if (!state.orders) rerollSelection.clear();
    }
    save();
    return true;
  }
  function selected() {
    const available = state.routes || [];
    if(available.length===1) return available[0];
    return available.find(item=>item.id===selectedRoute) || null;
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
      <p class="start-copy">Land with one soldier. Build your squad and push inland.</p>
      <div class="start-buttons">${ongoing?button('continue','Continue campaign','primary'):''}${button('new','New campaign',ongoing?'secondary':'primary')}</div>
      ${state ? `<div class="start-foot">${esc((ongoing?'Saved run':'Last run')+' · '+statusText())}</div>`:''}</div>`;
  }
  function introReward(choices) {
    return choices.length===1 && choices[0].autoEquip ? choices[0] : null;
  }
  function showFieldTools() {
    return usable() && E.runFeatureUnlocked(state,'equipment');
  }
  // Hold the previous view for the short time it takes the dice tray to slide
  // in or out. The live canvas can immediately render at its final resolution.
  function holdTerrain(previous,phase) {
    if(previous===phase || !previous || previous==='title' || phase==='title' ||
       window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    if(previous==='battle' && phase==='camp') {
      const tray=$('#tray'),rect=tray.getBoundingClientRect(),outgoing=tray.cloneNode(true);
      outgoing.removeAttribute('id');outgoing.setAttribute('aria-hidden','true');outgoing.inert=true;
      outgoing.querySelectorAll('[data-act]').forEach(el=>el.removeAttribute('data-act'));
      outgoing.classList.add('departing-tray');
      Object.assign(outgoing.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
      document.body.append(outgoing);
      return () => {
        if(!outgoing.animate) {outgoing.remove();return;}
        const animation=outgoing.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(8px)'}],
          {duration:180,easing:'ease-out'});
        animation.onfinish=animation.oncancel=()=>outgoing.remove();
      };
    }
    const rect=canvas.getBoundingClientRect();
    if(!rect.width || !rect.height) return null;
    const image=document.createElement('canvas');
    image.width=canvas.width;image.height=canvas.height;
    image.getContext('2d').drawImage(canvas,0,0);
    image.className='terrain-handoff';image.setAttribute('aria-hidden','true');
    Object.assign(image.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
    document.body.append(image);
    return () => {
      const next=canvas.getBoundingClientRect();
      if(!image.animate || !next.height || Math.abs(next.height-rect.height)<2) {image.remove();return;}
      const cropped=Math.max(0,(rect.height-next.height)/2);
      const shift=next.top-rect.top+(next.height-rect.height)/2;
      const animation=image.animate([{opacity:1,transform:'none',clipPath:'inset(0)'},
        {opacity:0,transform:'translateY('+shift+'px)',clipPath:'inset('+cropped+'px 0)'}],
        {duration:290,easing:'ease-out'});
      animation.onfinish=animation.oncancel=()=>image.remove();
    };
  }
  function render() {
    const phase = home ? 'title' : state.phase;
    if(lastGamePhase!==phase) {$('#toast').textContent='';rewardMember=null;}
    const releaseTerrain=holdTerrain(lastGamePhase,phase);
    root.dataset.phase=phase;
    root.dataset.battleFlow=phase==='battle'?String(state.battleFlowVersion||0):'';
    root.dataset.battleStep=phase==='battle'?(state.battleStep||'aim'):'';
    $('#location').textContent = home ? 'Western Front' : state.depth===0 ? 'Beachhead' : `${M.regionName(state.sector)} · ${state.step}/6`;
    $('#resources').innerHTML = home || !state.depth ? '' : `<span class="wallet">${esc(state.coins)} supply</span>`;
    const firstGrant=phase==='camp' && introReward(E.rewards(state));
    $('#bagButton').hidden = $('#squadButton').hidden = !showFieldTools() || !state.depth || Boolean(firstGrant) || phase==='battle';
    $('#start').hidden = !home;
    if(lastGamePhase!==phase) {
      $('#tray').innerHTML = '';
      $('#orders').innerHTML = '';
    }
    $('#mapNote').innerHTML = '';
    if (home) titlePanel();
    else if (phase==='route') renderRoute();
    else if (phase==='battle') renderBattle();
    else if (phase==='camp') renderCamp();
    else if (phase==='event') renderEvent();
    else if (phase==='over') renderEnd();
    if (M && !home) M.render(canvas,state,{selectedId:phase==='route'?selected()?.id:null,onSelect:id=>{
      if (!home && state.phase==='route' && state.routes.some(route=>route.id===id)) {
        selectedRoute = id; render();
      }
    }});
    const toggle = $('#mapToggle');
    toggle.hidden = phase!=='route' || state.depth<2 || !M?.toggleOverview;
    releaseTerrain?.();
    toggle.textContent = M?.isOverview?.(canvas)?'Zoom in':'Sector map';
    if (lastGamePhase!==phase) $('#orders').scrollTop=0;
    lastGamePhase=phase;
    if (modal) renderModal();
  }
  function patrolAt(route) {
    return state.combatVersion===2 && route ? window.FieldObjectives.patrolRule(route) : null;
  }
  function renderRoute() {
    const chosen=selected();
    const step=state.step+1;
    const opening=state.landingRouteVersion===1 && state.depth===0 && chosen;
    if(opening) {
      const lead=activeUnit();
      $('#mapNote').innerHTML=`<span class="map-chip deployment-chip">${mug(lead.id)} <span>${esc(nameOf(lead.id))}<small>${esc(nameOf(lead.weapon))} · ${esc(C.statLabel(lead.weapon))}</small></span></span>`;
      $('#orders').innerHTML=`<div class="eyebrow">From the beachhead · Position 1 of 6</div>
        <h2>${esc(chosen.name)}</h2><p class="body-copy">Sentries guard the beach exit. A second group holds the roadblock inland.</p>
        <div class="spacer"></div>${button('enter-gear',(onlyStarterWeapon()?'Roll attack at ':'Roll gear at ')+esc(chosen.name),'primary focus-primary',{id:chosen.id})}`;
      return;
    }
    const firstFork=state.landingRouteVersion===1 && state.depth===1;
    const fort=state.routes.length===1 && state.routes[0].fort;
    const options=(fort?[]:state.routes).map(route=>{
      const quiet=route.objective?.kind==='event';
      const threat=quiet?'Quiet stop':route.fort?'Fort':patrolAt(route)?.name || 'Patrol';
      const highRisk=state.combatVersion===2 && !quiet && !route.fort && route.risk===3;
      const bounty=E.patrolReward(state,route);
      const payoff=bounty?bounty.name:E.rewardType(route,state.meta,state);
      return button('route',`<span class="card-top"><strong class="card-name">${esc(route.name)}</strong>${chip(highRisk?'High risk':threat,route.fort || highRisk?'hot':'')}</span>
        <small class="route-pay">${quiet?esc(route.objective.name):E.defenderHealth(state,route)+' enemy HP'} · +${route.reward} supply${firstFork?'':' · '+esc(payoff)}</small>`,
        'route-card'+(route.id===chosen?.id?' selected':''),{id:route.id,pressed:route.id===chosen?.id});
    }).join('');
    const shopDistance=state.step<3?3-state.step:6-state.step;
    const quiet=chosen?.objective?.kind==='event';
    const stops=quiet?availableStopChoices(chosen.objective):[];
    const location=quiet?(stops.length===1?stopEffect(stops[0]):stops.map(c=>c.name).join(' or ')):chosen?.rival?.text || patrolAt(chosen)?.text || chosen?.description;
    const bounty=chosen && E.patrolReward(state,chosen);
    const received=state.last?.reward;
    let receipt='';
    if(received && state.step%3!==0) {
      const last=state.last,unlocks=(state.newUnlocks||[]).map(known).filter(Boolean);
      const spare=last.recoveredWeapon?nameOf(last.recoveredWeapon)+' packed':last.salvagedWeapon?nameOf(last.salvagedWeapon)+' traded for 3 supply':'';
      const caption=received.name+(received.recipient?' · '+nameOf(received.recipient):'');
      receipt=`<details class="map-reward"><summary>Gained · ${esc(caption)}</summary><div>${esc(received.detail)}</div>
        ${unlocks.length?`<div>Unlocked · ${esc(unlocks.map(item=>item.name).join(', '))}</div>`:''}</details>
        <div class="route-pay capture-pay">${spare?esc(spare)+' · ':''}${esc(last.routeName || state.history.at(-1)?.name)} +${esc(last.captureReward || 0)} supply</div>${stopReceipt()}`;
    }
    $('#orders').innerHTML=`${chosen?'':receipt}<div class="eyebrow">${firstFork?'Beyond Beach Road':'Next position'} · ${step} of 6</div>
      <h2>${fort?'Attack the fort':'Choose a route'}</h2><div class="route-list">${options}</div>
      ${location?`<div class="route-summary">${esc(location)}${bounty?`<small class="patrol-prize"><b>${esc(bounty.name)}</b> · ${esc(bounty.text)}</small>`: ''}</div>`:''}<div class="spacer"></div>
      ${state.depth>=2?`<div class="shop-distance">${shopDistance===1?'Shop after this position':'Shop in '+shopDistance+' positions'}</div>`:''}
      ${button('enter',chosen?(quiet?'Visit ':'Fight at ')+esc(chosen.name):'Choose a destination','primary focus-primary',{id:chosen?.id,disabled:!chosen})}${chosen?receipt:''}`;
  }

  function gearStatsText(stats,bonus=false) {
    const plus=bonus?'+':'';
    return [stats.attack && plus+stats.attack+' attack',stats.guard && plus+stats.guard+' block',
      stats.heal && 'Heal '+stats.heal+' HP'].filter(Boolean).join(' · ');
  }
  function gearMatchText(die) {
    if(die.type==='weapon')return 'Each '+die.value+' on an attack die adds '+E.weaponMatchAttack+' attack.';
    return 'Match '+die.value+' for '+(die.type==='supply'?'2 block.':'2 attack.');
  }
  function gearFaceArt(die) {
    return `<span class="rolled-face ${esc(die.type)}">${itemArt(die.source)}
      <b aria-label="Rolled ${die.value}">${die.value}</b>${die.level?'<i aria-label="Powered face">★</i>':''}</span>`;
  }
  function gearRevealCard(die) {
    const points=E.diePoints(die);
    const bonus=gearStatsText({attack:points.bonusAttack,guard:points.bonusGuard},true);
    const label=typeNames[die.type]+' die showing '+die.value;
    return `<button data-act="loadout" data-id="${esc(die.type)}" class="gear-reveal-card" data-gear-source="${esc(die.source)}" aria-label="${esc(dName(die)+', '+label+', '+C.statLabel(die.source)+'. Inspect item.')}">
      ${gearFaceArt(die)}<div class="gear-card-copy"><small>${esc(typeNames[die.type])}</small>
      <h4>${esc(dName(die))}</h4><strong>${esc(C.statLabel(die.source))}</strong>
      ${bonus?`<span class="gear-face-bonus">★ ${esc(bonus)}</span>`:''}</div></button>`;
  }
  function fixedEquipment(gear) {
    const items=gear.filter(d=>d.type!=='weapon');
    if(!items.length)return '';
    return `<div class="fixed-equipment">${items.map(die=>`<button class="map-chip clickable" data-act="loadout" data-id="${esc(die.type)}" data-gear-source="${esc(die.source)}">
      ${gearFaceArt(die)}<span>${esc(dName(die))}<small>${esc(gearStatsText(E.itemRollStats(die)))}</small></span></button>`).join('')}</div>`;
  }
  function encounterHealth(name,before,after,max,side) {
    const values=before===null ? after+' / '+max : before+' → '+after;
    return `<div class="fight-vital ${side}"><div><span>${esc(name)}</span><b>${values}</b></div>
      ${healthPreview(before??after,after,max)}</div>`;
  }
  function writeEncounterVitals(forecast,last) {
    const enemy=state.enemy;
    const target=state.squad[last?.targetIndex ?? enemy.target];
    const before=last?last.targetBefore:target.hp;
    const health=forecast?Math.max(0,Math.min(target.maxHp,before+(target===activeUnit()?forecast.heal:0))-forecast.hurt):target.hp;
    const enemyHealth=forecast?Math.max(0,enemy.hp-forecast.attack):enemy.hp;
    const ready=!forecast && !last;
    return `<div class="fight-vitals" aria-label="${ready?'Starting health':last?'Health after exchange':'Health if you fire'}">
      ${encounterHealth(nameOf(target.id)+' HP',ready?null:before,last?last.targetAfter:health,target.maxHp,'ally')}
      ${encounterHealth(enemy.name+' HP',ready?null:(last?last.enemyBefore:enemy.hp),last?last.enemyAfter:enemyHealth,enemy.maxHp,'foe')}</div>`;
  }
  function attackDieControl(die,weapon,patrol) {
    const info=E.diePoints(die),chosen=rerollSelection.has(die.id), match=weapon?.value===die.value;
    const attack=info.attack+info.bonusAttack+(match?E.weaponMatchAttack:0),block=info.guard+info.bonusGuard;
    const parts=[attack && attack+' attack',block && block+' block'].filter(Boolean);
    const involved=patrol?.dice?.includes(die.id);
    const watched=involved && patrol.id==='overwatch';
    const tag=watched?'Watched':involved?(patrol.id==='rush'?(patrol.met?'Stops rush':'1 of 2'):'Breaks armor'):'';
    const action=rerollSelection.size?(chosen?'Reroll':'Keep'):tag || (match?'Match':'');
    const pips=pipCells[die.value];
    const dots=Array.from({length:9},(_,i)=>`<i class="${pips.includes(i)?'on':''}"></i>`).join('');
    const label='Attack die showing '+die.value+', '+parts.join(' and ')+(match?', weapon match':'')+(tag?', '+tag:'');
    return `<div class="fight-tile${involved?(watched?' watched':' answering'):''}${chosen?' picked':''}${match?' matched':''}">
      <button class="die${die.level?' hot':''}" data-act="select-reroll" data-id="${esc(die.id)}" data-type="field"
        aria-label="${esc(label)}. ${chosen?'Remove from':'Select for'} reroll" aria-pressed="${chosen}"${!state.orders?' disabled':''}>
        <span class="pips" aria-hidden="true">${dots}</span></button>
      <span class="fight-contribution">${parts.join(' + ')}</span><small>${action}</small></div>`;
  }
  function enemyFaces(values) {
    return '<span class="fight-enemy-faces" aria-label="Enemy roll '+values.join(', ')+'">'+values.map(v=>`<b aria-hidden="true">${v}</b>`).join('')+'</span>';
  }
  function battleTools(forecast) {
    const legacyGear=state.gearActor==null && (state.bag.some(d=>d.type==='supply'||d.type==='tactic') || state.squad.length>1 || E.canIssue(state,'weapon'));
    return `<div class="fight-extra">${button('forecast','Roll details','fight-link')}
      ${legacyGear?button('loadout','Gear dice','fight-link'):''}${forecast.objective?button('objective','Objective','fight-link'):''}</div>`;
  }
  function onlyStarterWeapon(index=state.actor) {
    return E.gearPool(state,'weapon',index).length===1 &&
      !['supply','tactic'].some(type=>E.gearPool(state,type,index).length);
  }
  function rollTurnGear(index) {
    if(!action({type:'roll-gear',index}))return false;
    const gear=E.equippedRolls(state);
    if(onlyStarterWeapon() || !gear.some(d=>E.canIssue(state,d.type)))return action({type:'roll-attack'});
    return true;
  }
  function gearRollControl(next=false) {
    const party=state.squad.filter(unit=>unit.hp>0);
    const label= (onlyStarterWeapon()?'Roll attack':'Roll gear')+(next?' · Turn '+(state.turn+1):' dice');
    const change=party.length>1?button('lead-picker','Change lead','fight-link'):'';
    return `<div class="gear-roll-actions">${button('roll-gear',label,'primary fight-primary fight-bench-roll')}${change}</div>`;
  }
  function leadPanel(reset) {
    const cards=state.squad.map((unit,index)=>unit.hp>0?button('roll-gear',mug(unit.id)+
      `<span><b>${esc(nameOf(unit.id))}</b><small>${unit.hp} / ${unit.maxHp} HP</small></span><strong>${onlyStarterWeapon(index)?'Roll attack':'Roll gear'} ›</strong>`,
      'gear-lead-option',{value:index,aria:'Roll for '+nameOf(unit.id)}):'').join('');
    panelShell(state.route.name,'Who takes this turn?',`<div class="gear-lead-list">${cards}</div>`,reset);
  }
  function renderBattle(beat=state.battleStep) {
    const last=state.last,unit=activeUnit(),enemy=state.enemy;
    const aim=beat==='aim', gearReady=beat==='gear', firing=beat==='fire',ready=beat==='ready';
    const forecast=aim?E.preview(state):null;
    const line=E.battleLine(state);
    const place=state.route.name;
    const crossed=last?.lineBefore?.index===0 && last?.lineAfter?.index===1 && last.enemyAfter>0;
    const group=line ? ' · Group '+((firing||beat==='result'?last?.lineBefore?.index:line.index)+1)+' of '+line.count : '';
    root.dataset.exchange=beat;
    $('#mapNote').innerHTML=`<div class="fight-map-title"><small>Turn ${state.turn||1}${esc(group)}</small><b>${esc(place)}</b></div>`;
    let title,controls,bench;
    if(ready) {
      title='Starting health';
      const mission=line?'Clear the beach sentries, then the crew at the roadblock.':state.route.fort?'Defeat the fort garrison to open the next sector.':state.objective?.kind==='objective'?state.objective.text:'Clear the patrol to take this position.';
      const guns=E.gearPool(state,'weapon');
      const source=guns.length===1?guns[0].source:null;
      const weaponLine=source?nameOf(source)+' · '+C.statLabel(source):guns.length+' weapon dice in bag';
      bench=`<div class="fight-arrival"><div class="fight-roster-art">${mug(unit.id)}${source?itemArt(source):''}</div>
        <div><span class="fight-kicker">${esc(weaponLine)}</span><h3>${esc(nameOf(unit.id))}</h3><p>${esc(mission)}</p></div></div>`;
      bench+=gearRollControl();
      controls='';
    } else if(gearReady) {
      const gear=E.equippedRolls(state),weapon=gear.find(d=>d.type==='weapon');
      const redraw=gear.some(d=>E.canIssue(state,d.type));
      const cards=gear.map(die=>{
        const reroll=E.canIssue(state,die.type)?button('issue','Reroll '+typeNames[die.type].toLowerCase(),'gear-quick-reroll',{id:die.type}):'';
        return `<div class="gear-choice">${gearRevealCard(die)}${reroll}</div>`;
      }).join('');
      const remaining=redraw?state.orders+' reroll'+(state.orders===1?'':'s')+' for gear or attack':'Gear locked in';
      bench=`<div class="fight-tray-heading"><h3>${esc(nameOf(unit.id))}’s gear</h3><span>${esc(remaining)}</span></div>
        <div class="gear-reveal-grid" data-count="${gear.length}">${cards}</div>`;
      if(rollFeedback)bench+=`<small class="gear-change" role="status">${esc(rollFeedback)}</small>`;
      title='Next · Attack dice';
      controls=`<p class="gear-match-instruction">${weapon?esc(gearMatchText(weapon)):'Roll five dice for attack and block.'}</p>`+
        button('roll-attack','Roll attack dice','primary fight-primary');
    } else if(aim) {
      const picked=rerollSelection.size, count=state.hand.length, available=state.orders;
      const gear=E.equippedRolls(state),weapon=gear.find(d=>d.type==='weapon');
      const staged=state.gearActor!=null;
      const match=weapon?.value;
      title=picked?'Current roll':'If you fire';
      const instruction=picked?('Keep '+(count-picked)+' · Reroll '+picked):(available?'Tap dice to reroll · '+available+' left':'Final roll');
      const matches=weapon?state.hand.filter(d=>d.value===weapon.value).length:0;
      const parts=[];
      if(matches)parts.push('Weapon match +'+matches*E.weaponMatchAttack);
      if(forecast.pattern.attack)parts.push(forecast.pattern.name+' +'+forecast.pattern.attack);
      const strongest=forecast.effects.filter(e=>e.attack>0).sort((a,b)=>b.attack-a.attack)[0];
      if(strongest)parts.push(strongest.name+' +'+strongest.attack);
      if(!parts.length)parts.push('Block '+Math.min(forecast.guard,forecast.incoming)+' of '+forecast.incoming+' incoming damage');
      const feedback=picked>1?'The enemy can reroll one die too.':picked===1?'Only the marked die will change.':rollFeedback || parts.join(' · ');
      if(staged)$('#mapNote').innerHTML+=fixedEquipment(gear);
      bench=`<div class="fight-tray-heading"><h3>Attack dice</h3><span>${esc(instruction)}</span></div>
        <div class="fight-roll">
          <div class="fight-weapon" data-gear-source="${esc(weapon?.source||unit.weapon)}" aria-label="${esc(weapon?dName(weapon):nameOf(unit.weapon))}">
            ${weapon?gearFaceArt(weapon):itemArt(unit.weapon)}
            <b class="fight-gun-name">${esc(weapon?dName(weapon):nameOf(unit.weapon))}</b>
            ${weapon && staged?`<small>${esc(gearStatsText(E.itemRollStats(weapon)))}</small>`:''}
          </div>
          <div class="fight-hand-area">${weapon?`<div class="fight-match-rule">Weapon rolled <b>${match}</b> · Each matching die adds <b>${E.weaponMatchAttack} damage</b></div>`:''}
            <div class="fight-hand">${state.hand.map(d=>attackDieControl(d,weapon,forecast.patrolReply)).join('')}</div></div>
        </div>
        <div class="fight-tray-foot"><small aria-live="polite">${esc(feedback)}</small>${battleTools(forecast)}</div>`;
      const target=state.squad[forecast.targetIndex];
      const hpAtImpact=Math.min(target.maxHp,target.hp+(target===unit?forecast.heal:0));
      const hit=Math.min(forecast.hurt,hpAtImpact);
      const counter=hit>=hpAtImpact?nameOf(target.id)+' falls':hit?'Take '+hit+' in return':forecast.incoming?'Block all return fire':'No return damage';
      const fireLabel=`<span>Fire · ${Math.min(forecast.attack,enemy.hp)} damage</span><small>${esc(counter)}</small>`;
      controls=picked?
        `<div class="fight-buttons">${button('reroll','Reroll '+picked+(picked===1?' die':' dice'),'primary fight-primary')}${button('clear-rerolls','Cancel','secondary fight-cancel')}</div>`:
        button('commit',fireLabel,'primary fight-primary exchange-fire'+(hit>=hpAtImpact?' lethal':''));
    } else {
      const won=state.battleOutcome==='secured', lost=state.battleOutcome==='defeat';
      title=firing?'Exchanging fire':lost?'Squad defeated':'Health after firing';
      const damage=last.enemyBefore-last.enemyAfter;
      const blocked=Math.min(last.guard,last.incoming);
      const actualHurt=Math.min(last.hurt,last.targetBefore+(last.targetIndex===last.actorIndex?last.appliedHeal:0));
      const paid=actualHurt?actualHurt+' damage taken':last.incoming?'All damage blocked':'No damage taken';
      const effect=last.effects.find(e=>e.id==='t-field-notes') || last.effects.find(e=>e.id.startsWith('skill-'))
        || last.effects.find(e=>e.id==='g-dressing') || last.effects.find(e=>e.id.startsWith('assist-'));
      const benefit=effect?.id==='g-dressing' && !last.appliedHeal?'Field Dressing · Already at full health':
        effect?effect.name+' · '+effect.text:'';
      const progress=crossed?'The roadblock crew rolls one die next turn.':last.capturedBy==='objective'?'Objective complete.':
        last.targetBefore>0 && last.targetAfter===0?last.targetName+' fell.':
        benefit || (last.appliedHeal?last.actorName+' healed '+last.appliedHeal+' HP.':'');
      const shot=state.gearActor!=null && state.gearActor===last.actorIndex?state.kitRoll?.find(die=>die.type==='weapon'):null;
      bench=`<div class="fight-receipt" aria-live="polite">
        <div class="fight-exchange-line your-shot"><span class="fight-mark" aria-hidden="true">›</span><span>${shot?esc(dName(shot))+' shot':'Your shot'}</span><strong>${damage} damage</strong></div>
        <div class="fight-exchange-line return-shot"><span class="fight-mark" aria-hidden="true">‹</span><span>Return fire ${enemyFaces(last.enemyRoll)}</span><strong>${esc(paid)}</strong></div>
        <div class="fight-tray-foot"><small>${esc(progress || (blocked?'You blocked '+blocked+' of '+last.incoming+' incoming damage.':''))}</small>${firing?'':button('last','Shot details','fight-link')}</div></div>`;
      controls=won?button('claim-position','Secure '+esc(place),'primary fight-primary'):
        lost?button('end-battle','End campaign','primary fight-primary'):'';
      if(!won && !lost && !firing)bench+=gearRollControl(true);
      if(firing) controls='';
    }
    const patrol=forecast?.patrolReply || ((beat==='result' || firing)?last?.patrolReply:null);
    const patrolText=patrol?patrol.name+' · '+patrol.detail:(ready || gearReady)?patrolAt(state.route)?.text:'';
    const objective=forecast?.objective;
    const goal=objective?(patrolText?objective.detail:state.objective.name+' · '+objective.detail)+(objective.complete?' · Captures position':''):'';
    const hints=[forecast?.fortReply?.detail || patrolText,goal].filter(Boolean);
    if(hints.length)$('#mapNote .fight-map-title').insertAdjacentHTML('beforeend',hints.map(hint=>`<span class="fight-map-rule">${esc(hint)}</span>`).join(''));
    const heading=aim?`<span class="fight-heading-inline"><small>Enemy roll</small>${enemyFaces(enemy.dice)}</span>`:null;
    $('#tray').setAttribute('aria-label',aim?'Attack dice and rerolls':gearReady?'Rolled gear':ready?'Your arriving squad':'Exchange result');
    $('#tray').innerHTML=bench;
    $('#orders').innerHTML=`<div class="fight-command-heading"><h3>${esc(title)}</h3>${heading||''}</div>
      ${gearReady?'':writeEncounterVitals(forecast,firing||beat==='result'?last:null)}
      ${controls}`;
  }
  function stopReceipt() {
    const result=state.last;
    if(!result?.event) return '';
    const changes=result.stopResult;
    const deltas=changes?Object.entries({supply:changes.supply,'squad HP':changes.hp,'extra orders next fight':changes.orders})
      .filter(([,value])=>value).map(([label,value])=>(value>0?'+':'')+value+' '+label):[];
    return `<div class="stop-receipt"><b>${esc(result.event)}</b>${changes?`<small>${esc(deltas.join(' · ') || 'Squad already at full strength')}</small>`:''}</div>`;
  }
  function renderCamp() {
    const index=Number.isInteger(rewardMember) && state.squad[rewardMember]?.hp?rewardMember:state.actor;
    const choices=E.rewards(state,index),shop=E.hasShop(state), gained=state.last?.captureReward || 0;
    const unit=state.squad[index], last=state.last?.reward;
    const issued=introReward(choices);
    if(issued) {
      const category=known(issued.source)?.kind==='tactic'?'tactic':'equipment';
      $('#orders').innerHTML=`<div class="eyebrow">Position ${state.depth} secured</div><h2>${esc(state.route.name)}</h2>
        ${stopReceipt()}<div class="first-grant"><span class="grant-art">${itemArt(issued.source)}</span><small>Your first ${category} die</small>
        <h3>${esc(issued.name)} ${itemStat(issued.source)}</h3><p>${esc(issued.detail)}</p></div><div class="spacer"></div>
        ${button('reward','Equip '+esc(issued.name),'primary focus-primary',{id:issued.id})}`;
      return;
    }
    const wasIssued=last?.kind==='item' && last.recipient && ['g-dressing','t-field-notes'].includes(last.source);
    if(wasIssued && !shop && !choices.length) {
      const recovered=E.recoveredWeapon(state), packed=state.last.recoveredWeapon;
      let spare='';
      if(recovered) {
        spare=button('recover-weapon',itemArt(recovered)+`<span><small>Recovered weapon</small><strong>${esc(nameOf(recovered))} ${itemStat(recovered)}</strong><b>Keep · either gun can roll</b></span>`,'spare-weapon',{id:recovered})+button('salvage-weapon','Trade for 3 supply · keep rolling '+esc(nameOf(unit.weapon)),'secondary',{id:recovered});
      } else if(state.last.salvagedWeapon) {
        spare='<p class="stop-receipt">Weapon traded · +3 supply</p>';
      } else if(packed) {
        spare=`<div class="spare-weapon packed" role="status">${itemArt(packed)}<span><small>Added to weapon bag</small><strong>${esc(nameOf(packed))} ${itemStat(packed)}</strong><span>Either weapon can roll next turn.</span></span></div>`;
      }
      $('#orders').innerHTML=`<div class="eyebrow">Position held · ${esc(state.route.name)}</div><h2>Equipped</h2>
        <div class="first-grant"><span class="grant-art">${itemArt(last.source)}</span><small>Carried by ${esc(nameOf(last.recipient))}</small>
        <h3>${esc(last.name)} ${itemStat(last.source)}</h3><p>${esc(last.detail)}</p></div>
        ${stopReceipt()}${spare}<div class="spacer"></div>${recovered?'':button('leave','Choose next route','primary focus-primary')}`;
      return;
    }
    const canChoose=choices.length && ["skill","weapon","health"].includes(choices[0].kind) && state.squad.filter(u=>u.hp>0).length>1;
    const cards=choices.map(card=>{
      const hero=card.kind==='skill'||card.kind==='health', type=hero?nameOf(unit.id):card.kind==='link'?'Squad combo':card.kind==='weapon'?nameOf(unit.id)+' · weapon':card.kind==='attack'?'Attack bag':card.kind==='item'?'Equipment die':'Squad';
      const art=hero?mug(unit.id):card.source && known(card.source)?itemArt(card.source):card.face?`<span class="reward-die">${card.face}</span>`:kit(0,0);
      const stat=card.kind==='weapon'||card.kind==='item'?itemStat(card.source):'';
      return button('reward',`<span class="reward-heading">${art}<span><small>${esc(type)}</small><strong>${esc(card.name)}</strong>${stat}</span></span><span class="card-sub">${esc(card.detail)}</span>`,
        'reward-card',{id:card.id});
    }).join('');
    const unlocked=(state.newUnlocks || []).map(known).filter(Boolean);
    const unlock=unlocked.find(item=>item.kind==='character' || item.kind==='weapon') || unlocked[0];
    const skillsJustUnlocked=state.depth===3 && (state.basicLanding || (!state.meta.legacyOpening && state.startingBest<3));
    let skillNotice='';
    if(skillsJustUnlocked) {
      const skill=E.skillInfo(state,index),face=known(unit.id).pip;
      skillNotice=`<p class="skill-discovery">Skill die unlocked · ${esc(skill.name)}<br>Roll a ${face} for ${esc(E.skillFaceInfo(state,index,face).current)}.</p>`;
    }
    const shopIn=3-state.step%3;
    $('#orders').innerHTML=`<div class="eyebrow">${state.route.fort?'Fort taken':'Position secured'} · +${gained} supply</div>
      <h2>${esc(state.route.name)}</h2>
      ${state.last?.casualties?.length?`<p class="camp-loss">${esc(state.last.casualties.map(nameOf).join(', '))} fell · ${esc(nameOf(activeUnit().id))} leads.</p>`:''}
      ${stopReceipt()}${choices.length?`<div class="reward-prompt-line"><h3 class="reward-prompt">Take one reward</h3>${canChoose?button('recipient','For '+esc(nameOf(unit.id))+' ›','recipient-btn'):''}</div><div class="reward-grid">${cards}</div>`:
        (last?`<div class="reward-receipt"><small>${last.recipient?esc(nameOf(last.recipient))+' upgraded':'Reward taken'}</small><strong>${esc(last.name)} ${last.kind==='weapon'||last.kind==='item'?itemStat(last.source):''}</strong><span>${esc(last.detail)}</span></div>`:'')}
      ${skillNotice || (unlock?button('progress','Unlocked '+esc(unlock.name)+(unlocked.length>1?' · '+(unlocked.length-1)+' more ›':' ›'),'unlock-button'):'')}
      ${choices.length?'':`<div class="spacer"></div>${shop?button('camp-shop','Visit shop · '+state.coins+' supply','secondary shop-entry'):''}
      ${button('leave',state.route.fort?'Advance to '+M.regionName(state.sector+1):'Return to map','primary focus-primary')}`}
      ${!shop?`<small class="shop-distance">Shop in ${shopIn} ${shopIn===1?'position':'positions'}</small>`:choices.length?'<small class="shop-distance">Shop open after your reward</small>':''}`;
  }
  function availableStopChoices(objective=state.objective) {
    return objective.choices.filter(c=>(c.cost||0)<=state.coins && (
      c.reward || (c.orders && state.openingOrders<3) ||
      (c.heal>0 && state.squad.some(u=>u.hp>0 && u.hp<u.maxHp))));
  }
  function stopEffect(choice) {
    const parts=[];
    if(choice.cost)parts.push('Pay '+choice.cost+' supply');
    if(choice.reward)parts.push('Gain '+choice.reward+' supply');
    if(choice.orders){
      const extra=Math.min(choice.orders,3-state.openingOrders);
      parts.push('Next fight · +'+extra+(extra===1?' order':' orders'));
    }
    if(choice.heal){
      const living=state.squad.filter(u=>u.hp>0);
      const hp=living.reduce((total,u)=>total+Math.max(1,Math.min(u.maxHp,u.hp+choice.heal))-u.hp,0);
      if(hp)parts.push((hp>0?'Heal ':'Lose ')+Math.abs(hp)+' HP'+(living.length>1?' across the squad':''));
    }
    return parts.join(' · ');
  }
  function renderEvent() {
    const obj=state.objective;
    const available=availableStopChoices();
    if(available.length===1) {
      const only=available[0];
      $('#orders').innerHTML=`<div class="eyebrow">Quiet stop · ${esc(state.route.name)}</div><h2>${esc(obj.name)}</h2>
        <p class="body-copy">${esc(stopEffect(only))}</p><div class="spacer"></div>
        ${button('event',esc(only.name),'primary focus-primary',{id:only.id})}`;
      return;
    }
    const choices=available.map(choice=>{
      const art=choice.heal>0?'g-dressing':choice.orders?'g-radio':'g-hauler';
      const detail=stopEffect(choice);
      return button('event',`<span class="reward-heading">${itemArt(art)}<strong>${esc(choice.name)}</strong></span><span class="card-sub">${esc(detail)}</span>`,
        'reward-card',{id:choice.id});
    }).join('');
    $('#orders').innerHTML=`<div class="eyebrow">Quiet stop · ${esc(state.route.name)}</div><h2>${esc(obj.name)}</h2>
      <div class="reward-grid">${choices}</div>`;
  }
  function renderEnd() {
    const best=state.meta.best, forts=Math.floor(state.depth/E.sectorLength);
    const startingProfile={...state.meta,best:state.startingBest};
    const earned=Number.isInteger(state.startingBest)?C.all.filter(item=>item.unlock<=state.depth && !E.isUnlocked(startingProfile,item) && E.isUnlocked(state.meta,item)):[];
    const next=C.all.filter(item=>!E.isUnlocked(state.meta,item)).sort((a,b)=>a.unlock-b.unlock)[0];
    const region=M?.regionName?.(state.sector)||'Front '+state.sector;
    $('#orders').innerHTML=`<div class="eyebrow">${esc(region)} · Campaign ended</div><h2>${esc(state.route?.name||region)}</h2>
      <div class="record-numbers"><div><b>${state.depth}</b><small>positions taken</small></div><div><b>${forts}</b><small>forts cleared</small></div><div><b>${best}</b><small>personal best</small></div></div>
      <div class="end-roster">${state.squad.map((unit,i)=>`<span>${mug(unit.id)}<b>${esc(nameOf(unit.id))}<small>${E.runFeatureUnlocked(state,'skills')?'Rank '+E.skillInfo(state,i).rank:nameOf(unit.weapon)}</small></b></span>`).join('')}</div>
      ${earned.length ? button('progress',`Unlocked for future runs · ${esc(nameOf(earned[0].id))}${earned.length>1?' +'+(earned.length-1):''} ›`,'unlock-button') : button('progress',next?`Next unlock at position ${next.unlock} ›`:'Your campaign unlocks ›','unlock-button')}
      ${state.last?button('last','Final exchange ›','rule-button'):''}<div class="spacer"></div>${button('new','Return to the beachhead','primary')}`;
  }
  function panelShell(tag,title,content,reset) {
    const body = $('#sheetBody');
    sheet.classList.toggle('campaign-setup',modal?.type==='setup');
    sheet.querySelector('.close-btn').setAttribute('aria-label',modal?.type==='setup'?'Cancel campaign setup':'Close panel');
    const previous = reset?0:body.scrollTop;
    $('#sheetTag').textContent = tag; $('#sheetTitle').textContent = title;
    body.innerHTML = content; body.scrollTop = previous;
  }
  function rulesGuide(unlocked) {
    const rules=[
      ['Roll gear','With only a weapon die, its face rolls alongside your attack dice. Otherwise draw and roll a die from each available gear bag. The pictured items are yours for this turn. Each has a printed power. A star adds the bonus on that face.'],
      ['Roll attack dice','Roll five dice with that gear. High numbers attack, low numbers block and each die matching your weapon number adds '+E.weaponMatchAttack+' attack. Pairs and longer runs can add more.'],
      ['Fire or reroll','Fire to use the result shown. To try again, tap the dice to change. Reroll two or more and the enemy can improve one die.']
    ];
    if(unlocked('equipment')) rules.push(['Equipment','The lead draws from their own loadout and spare items in your bag. Gear assigned to another living soldier stays with them. Rerolling attack dice keeps your rolled gear.']);
    if(unlocked('skills')) rules.push(['Build a squad','Recruit at a shop. Each living soldier contributes to the attack and rolls a skill die.']);
    return '<div class="stack">'+rules.map(([name,text])=>`<div class="paper"><h3>${name}</h3><p class="rule-line">${text}</p></div>`).join('')+'</div>';
  }
  function guidePanel(reset) {
    const profile=setupMeta();
    const unlocked=feature=>usable()?E.runFeatureUnlocked(state,feature):E.featureUnlocked(profile,feature);
    const collection={links:unlocked('skills')?E.links:E.links.filter(link=>state?.links?.includes(link.id))};
    for(const kind of ['characters','weapons','tactics','gear']) collection[kind]=C[kind].filter(item=>E.isUnlocked(profile,item));
    if(!unlocked('equipment')) collection.gear=[];
    if(!unlocked('tactics')) collection.tactics=[];
    const tabs=Object.entries(guideTabs).filter(([key])=>key==='how'||collection[key]?.length);
    if(!tabs.some(([key])=>key===guideTab)) guideTab='how';
    const navigation=tabs.map(([key,name])=>button('guide-tab',esc(name),'tab'+(guideTab===key?' selected':''),{id:key,pressed:key===guideTab})).join('');
    let cards='';
    if(guideTab==='how') cards=rulesGuide(unlocked);
    else {
      const entries=collection[guideTab];
      cards=`<div class="card-grid">${entries.map(entry=>`<article class="catalog-item"><div class="mug-row">${guideTab==='characters'?mug(entry.id):itemArt(entry.id)}<div class="mug-info"><b>${esc(entry.name)}</b>${itemStat(entry.id) || (entry.tag?`<span class="card-sub">${esc(entry.tag)}</span>`:'')}</div></div><p class="rule-line">${esc(entry.description || entry.text)}</p></article>`).join('')}</div>`;
    }
    panelShell('Field guide','Rules & collection',`<div class="tab-row">${navigation}</div>${cards}`,reset);
  }
  function bagDetail(die,workshop) {
    const face = selectedFace;
    const level = die.levels[face-1];
    const diceType = typeNames[die.type]||die.type;
    const upgradeCost = E.upgradeCost(state,die.id,face);
    const faces = die.levels.map((n,i)=>button('face',`<b>${i+1}</b><small>${n?'✦ '+n:'BASIC'}</small>`,'face'+(face===i+1?' selected':''),{value:i+1,pressed:face===i+1,aria:`Face ${i+1}, ${n?'power '+n:'basic'}`})).join('');
    const allowed = E.hasShop(state);
    const worn=state.squad.some(member=>member.hp && member.worn?.[die.type]===die.id);
    const power = n => {
      const points=E.diePoints({type:die.type,value:face,level:n});
      return [points.bonusAttack && '+'+points.bonusAttack+' attack',points.bonusGuard && '+'+points.bonusGuard+' block'].filter(Boolean).join(' · ') || 'No bonus';
    };
    const field=die.type==='field';
    const pool=field?state.bag.filter(d=>d.type==='field'):E.gearPool(state,die.type);
    const chance=pool.some(d=>d.id===die.id)?Math.round(Math.min(1,(field?5:1)/pool.length)*100):0;
    const draw=chance?chance+'% draw chance for '+nameOf(activeUnit().id):'Reserved for another soldier';
    const printed=E.diePoints({type:'field',value:face,level:0});
    const printedText=printed.attack?printed.attack+' attack':printed.guard+' block';
    return `${button(workshop?'workshop':'bag','‹ All dice','small-btn')}<div class="group-title"><div class="item-heading">${itemArt(die.source)}<div><h3>${esc(dName(die))}</h3>${itemStat(die.source)}</div></div>${chip(diceType)}</div>
      <p class="hint">${esc(draw)} · 1 in 6 to roll face ${face}.</p><div class="faces">${faces}</div>
      <div class="paper"><div class="spread"><b>Face ${face}</b>${chip(level?'Level '+level:'Basic')}</div>
         ${field?`<p class="rule-line">Printed face · ${printedText}</p>`:''}
         <p class="rule-line">Face bonus · ${power(level)}${level<3?' → '+power(level+1)+' after upgrade':' · Maximum level'}</p></div>
      ${allowed&&level<3?`<div class="action-row" style="margin-top:9px">${button('upgrade',`Upgrade face ${face} · ${esc(upgradeCost)} supply`,'primary',{id:die.id,value:face,disabled:state.coins<upgradeCost})}</div>`:''}
      ${allowed?`<div class="group-title"><h3>Tune this bag</h3></div><p class="sheet-note">Fresh copies start at base power. Store a spare die to draw the others more often.</p><div class="action-row">${button('copyDie','Commission copy · 5 supply','secondary',{id:die.id,disabled:state.coins<5})}${button('stow','Store die','secondary',{id:die.id,disabled:worn||state.bag.filter(d=>d.type===die.type).length<=(die.type==='field'?5:1)})}</div>`:''}
      ${!allowed?'<p class="sheet-note">Upgrade individual faces at a shop.</p>':''}`;
  }
  function bagPanel(reset) {
    const workshop = modal.type==='workshop';
    const die = state.bag.find(d=>d.id===selectedDie);
    if (die) {panelShell(workshop?'Camp workshop':'Dice bag',`${state.coins} supply available`,bagDetail(die,workshop),reset);return;}
    const types = [...new Set(state.bag.map(d=>d.type))];
    const tabs = types.map(key=>button('bag-filter',key==='all'?'All dice':esc(typeNames[key]||key),'tab'+(key===bagFilter?' selected':''),{id:key,pressed:key===bagFilter})).join('');
    const dice = state.bag.filter(d=>bagFilter==='all'||bagFilter===d.type);
    const reserve = (state.reserve || []).filter(d=>d.type===bagFilter);
    const bagHelp=bagFilter==='field'?'Roll five attack dice after rolling your gear.':
      'The gear roll draws one '+(bagFilter==='weapon'?'weapon':bagFilter==='supply'?'equipment die':'tactic')+' for your lead. Teammates keep their assigned dice.';
    const stored = reserve.length?`<div class="group-title"><h3>Stored dice</h3></div><div class="stack">${reserve.map(d=>`<div class="paper spread"><span><b>${esc(dName(d))}</b> · ${esc(d.id)} ${itemStat(d.source)}</span>${E.hasShop(state)?button('restoreDie','Return to bag','small-btn',{id:d.id}):chip('Stored')}</div>`).join('')}</div>`:'';
    const activeLinks = state.links.map(id=>E.links.find(link=>link.id===id)).filter(Boolean);
    const links = activeLinks.length?`<div class="group-title"><h3>Active links</h3></div>${activeLinks.map(l=>`<div class="paper"><b>${esc(l.name)}</b><p class="rule-line">${esc(l.text)}</p></div>`).join('')}`:'';
    panelShell(workshop?'Camp workshop':'Your inventory',workshop?'Upgrade a die face':'Dice bag',`<div class="tab-row">${tabs}</div><p class="sheet-note">${esc(bagHelp)} ${workshop?'Choose a die face to upgrade.':'Tap a die to see its faces.'}</p><div class="bag-grid">${dice.map(d=>button('die',`<div class="card-top"><span class="item-heading">${itemArt(d.source)}<span><b>${esc(dName(d))}</b>${itemStat(d.source)}</span></span>${chip(typeNames[d.type]||d.type)}</div><div class="face-sequence">${d.levels.map((level,i)=>`<span class="${level?'powered':''}">${i+1}${level?'<sup>✦'+level+'</sup>':''}</span>`).join('')}</div>`,'die-pick',{id:d.id})).join('')}</div>${stored}${links}`,reset);
  }
  const memberSlots=[['weapon','Weapon','weapon'],['supply','Equipment','gear'],['tactic','Tactic','tactic']];
  function squadPanel(reset) {
    const living=state.squad.filter(unit=>unit.hp>0).length;
    const unit=state.squad[inspectedMember] || activeUnit();
    const index=state.squad.indexOf(unit), skill=E.skillInfo(state,index), active=state.actor===index;
    const recruiting=E.runFeatureUnlocked(state,'skills') || state.squad.length>1;
    const trained=E.runFeatureUnlocked(state,'skills');
    const roster=recruiting?Array.from({length:E.squadLimit},(_,i)=>{
      const member=state.squad[i];
      if(!member)return '<span class="squad-vacancy" aria-label="Open squad slot">+</span>';
      return button('member',`${mug(member.id)}<span>${esc(nameOf(member.id))}</span><small>${member.hp?member.hp+' HP':'Fallen'}</small>`,'squad-seat'+(i===index?' selected':''),{value:i,pressed:i===index,aria:'Inspect '+nameOf(member.id)});
    }).join(''):'';
    const exposed=memberSlots.filter(([kind,,key])=>unit[key] || kind==='weapon' || E.runFeatureUnlocked(state,kind==='supply'?'equipment':'tactics'));
    const slots=exposed.map(([kind,label,key])=>{
      const canChange=state.bag.some(d=>d.type===kind && E.canOutfit(state,index,d.id));
      const art=itemArt(unit[key]) || '<span class="empty-item" aria-hidden="true">–</span>';
      const body=art+`<span><small>${label}</small><strong>${esc(nameOf(unit[key])||'Empty')}${canChange?' ›':''}</strong>${itemStat(unit[key])}</span>`;
      return canChange
        ? `<button class="gear-slot" data-gear-slot="${kind}" data-act="slot" data-id="${kind}" data-value="${index}">${body}</button>`
        : `<div class="gear-slot assigned-slot" data-gear-slot="${kind}">${body}</div>`;
    }).join('');
    const figureRow=(Math.max(0,C.characters.findIndex(c=>c.id===unit.id))%3)*25;
    const canLead=['route','camp'].includes(state.phase) && unit.hp>0;
    panelShell(recruiting?`Squad · ${living} of ${E.squadLimit}`:'Your soldier',nameOf(unit.id),`
      ${roster?`<div class="squad-seats">${roster}</div>`:''}
      <div class="member-detail"><section class="member-profile"><div class="member-figure" aria-hidden="true" style="background-position:0 ${figureRow}%"></div>
        <div class="member-vitals">${trained?`<b>Rank ${skill.rank}</b>`:''}<strong>${unit.hp}/${unit.maxHp} HP</strong></div>
        ${active?chip('Squad lead'):canLead?button('actor','Make squad lead','small-btn',{value:index}):''}</section>
        <div class="member-slots">${slots}
          ${trained?button('skill',`<span class="skill-cube" aria-hidden="true">${skill.value||'⚄'}</span><span><small>Skill die</small><strong>${esc(skill.name)} ›</strong></span>`,'gear-slot',{value:index,disabled:!unit.hp}):''}
        </div></div>
      <p class="member-class-rule"><b>Class ability</b> ${esc(descOf(unit.id))}</p>
      ${living>1 && !active && unit.hp?`<p class="member-class-rule"><b>Support · +${E.supportAttack} attack</b> Assigned dice add face bonuses. A matching weapon or tactic adds 2 attack. Matching equipment adds 2 block. Item stats apply when leading.</p>`:''}`,reset);
  }
  function skillPanel(reset) {
    const index=inspectedMember, unit=state.squad[index], skill=E.skillInfo(state,index);
    const info=E.skillFaceInfo(state,index,skillFace);
    const level=info.level,cost=E.skillCost(state,index,skillFace);
    const faces=skill.levels.map((n,i)=>button('skill-face',`<b>${i+1}</b><small>${n?'★ '+n:'Basic'}</small>`,'face'+(i+1===skillFace?' selected':''),{value:i+1,pressed:i+1===skillFace})).join('');
    const train=E.hasShop(state)&&unit.hp>0&&level<3 ? button('train-skill',`Train face ${skillFace} · ${cost} supply`,'primary',{disabled:state.coins<cost}) : '';
    panelShell(nameOf(unit.id)+' · rank '+skill.rank,skill.name,`<div class="skill-intro">${mug(unit.id)}<p>${esc(skill.effect)}</p></div>
      <div class="faces">${faces}</div><p class="skill-description"><b>Face ${skillFace}</b> · ${esc(info.current)}${level<3?' → '+esc(info.next)+' with training':''}</p>
      <div class="action-row">${button('squad-back','‹ Squad','small-btn')}${train}</div>`,reset);
  }
  function outfitPanel(reset) {
    const index=inspectedMember,unit=state.squad[index],kind=modal.detail;
    const [,label,key]=memberSlots.find(([type])=>type===kind);
    const options=state.bag.filter(die=>die.type===kind).map(die=>{
      const owner=state.squad.find(member=>member.hp && member.worn?.[kind]===die.id);
      const equipped=owner===unit || (!unit.worn?.[kind] && unit[key]===die.source && !owner);
      const powered=die.levels.flatMap((n,i)=>n?[i+1]:[]);
      return button('outfit',`${itemArt(die.source)}<span><b>${esc(dName(die))}</b> ${itemStat(die.source)}<small>${equipped?'Assigned here':owner?esc(nameOf(owner.id))+'’s die':E.hasShop(state)?'Assign die':'In bag'}${powered.length?' · ★ '+powered.join(', '):''}</small></span>`,'gear-slot',{id:die.id,disabled:!E.canOutfit(state,index,die.id)});
    }).join('');
    panelShell(nameOf(unit.id),label,`<div class="shop-grid">${options}</div><div class="action-row">${button('squad-back','‹ Squad','small-btn')}</div>`,reset);
  }
  function loadoutPanel(reset) {
    const unit = activeUnit();
    const filter=modal.detail;
    if(state.gearActor!=null) {
      const shown=E.equippedRolls(state).filter(d=>!filter || d.type===filter);
      const cards=shown.map(die=>{
        const points=E.diePoints(die),bonus=gearStatsText({attack:points.bonusAttack,guard:points.bonusGuard},true);
        const size=E.gearPool(state,die.type).length;
        const canDraw=state.battleStep==='gear' && E.canIssue(state,die.type);
        const bag=typeNames[die.type]+' bag · '+size+(size===1?' die':' dice');
        return `<article class="paper gear-detail"><div class="gear-detail-title">${gearFaceArt(die)}<div>
          <small class="tiny-label">${esc(bag)}</small><h3>${esc(dName(die))}</h3>
          <b>${esc(C.statLabel(die.source))}${bonus?' · ★ '+esc(bonus):''}</b></div></div>
          <p class="rule-line">${esc(gearMatchText(die))}</p><p class="rule-line">${esc(descOf(die.source))}</p>
          ${canDraw?button('issue','Reroll '+typeNames[die.type].toLowerCase()+' · Use 1 reroll','secondary',{id:die.type}):''}</article>`;
      }).join('');
      panelShell(nameOf(unit.id),state.battleStep==='gear'?'Gear for this turn':'Gear in use',
        `<div class="stack">${cards}</div>${shown.some(d=>E.canIssue(state,d.type))?`<p class="gear-budget">${state.orders} reroll${state.orders===1?'':'s'} left for gear or attack dice.</p>`:''}`,reset);
      return;
    }
    const knownRolls = (state.kitRoll||state.hand).filter(d=>(!filter||d.type===filter) && d.type!=='field');
    const types = ['weapon','tactic','supply'].filter(type=>(!filter||filter===type) && E.canIssue(state,type));
    const cards = knownRolls.map(die => {
      const physical = state.bag.find(d=>d.id===die.id);
      const powered = physical.levels.map((level,i)=>level ? i+1 : null).filter(Boolean);
      const {bonusAttack,bonusGuard} = E.diePoints(die);
      const rollBonus = [bonusAttack && `+${bonusAttack} attack`,bonusGuard && `+${bonusGuard} guard`].filter(Boolean).join(', ') || 'basic face';
      const current = unit[die.type==='supply'?'gear':die.type];
      if(unit.worn?.[die.type]===die.id || (!unit.worn?.[die.type] && current===die.source)) return `<div class="paper equipped-roll">${itemArt(die.source)}<span class="tiny-label">${esc(typeNames[die.type])} · Already equipped</span><h3>${esc(dName(die))}</h3><p>Rolled ${die.value} · ${rollBonus}</p><p class="rule-line">${esc(descOf(die.source))}</p></div>`;
      return button('equip',`${itemArt(die.source)}<span class="tiny-label">${esc(typeNames[die.type])} die · ${current?'Swap '+esc(nameOf(current)):'Empty slot'}</span>
        <div><b>${esc(dName(die))}</b></div><div class="card-sub">Rolled ${esc(die.value)} · ${rollBonus}</div>
        <div class="card-sub">✦ Powered ${powered.length===1?'face':'faces'} ${powered.join(', ')}</div>
        <p class="rule-line">${esc(descOf(die.source))}</p><b class="equip-prompt">${E.canEquip(state,die)?'Equip · 1 order':'Assigned to a squadmate'}</b>`,'shop-card',{id:die.id,disabled:!state.orders||!E.canEquip(state,die)});
    }).join('');
    const hires = state.squad.filter(x=>x.hp>0).length>1 ? `<div class="tab-row">${state.squad.map((u,i)=>button('actor',esc(nameOf(u.id)),'tab'+(state.actor===i?' selected':''),{value:i,disabled:!u.hp})).join('')}</div>`:'';
    panelShell('1 order per equip',nameOf(unit.id)+'’s gear',`${hires}${filter && unit[filter==='supply'?'gear':filter] && !knownRolls.some(d=>d.source===unit[filter==='supply'?'gear':filter]) ? `<div class="paper"><b>${esc(nameOf(unit[filter==='supply'?'gear':filter]))} · Equipped</b><p>${esc(descOf(unit[filter==='supply'?'gear':filter]))}</p></div>` : ''}
      ${cards?`<div class="group-title"><h3>Drawn this turn</h3></div><div class="shop-grid">${cards}</div>`:''}
      ${types.length?`<div class="group-title"><h3>Draw and equip by type</h3></div><p class="sheet-note">Costs 1 order. Your attack dice keep their roll.</p><div class="tab-row">${types.map(t=>button('issue','Draw & equip '+typeNames[t].toLowerCase(),'secondary',{id:t,disabled:!state.orders})).join('')}</div>`:''}
      ${!cards&&!types.length?`<div class="paper"><b>No eligible equipment</b><p class="rule-line">Buy a new die at camp to add another choice.</p></div>`:''}`,reset);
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
       ${f.base?`<div class="paper"><b>Starting totals</b><p class="rule-line">${f.base.gearAttack!=null?'Printed gear power adds '+esc(gearStatsText({attack:f.base.gearAttack,guard:f.base.gearGuard,heal:f.base.gearHeal}))+'. ':''}${f.base.squadAttack?'Squad support gives '+esc(f.base.squadAttack)+' attack. ':''}Attack dice add ${esc(f.base.printedAttack)} attack and ${esc(f.base.printedGuard)} guard. Each guard blocks 1 incoming damage.</p></div>`:''}
       ${desc?`<div class="group-title"><h3>What triggered</h3></div>${desc}`:'<p class="sheet-note">No additional loadout rules triggered on this roll.</p>'}`,reset);
  }
  function campShop(reset) {
    if(!E.hasShop(state)) {closePanel();return;}
    const cards=state.offers.map(offer=>{
      const recruit=offer.kind==='recruit', source=known(offer.source);
      const label=recruit?'Recruit · +'+E.supportAttack+' support attack':offer.kind==='link'?'Squad combo':(source?.kind==='gear'?'Equipment':typeNames[source?.kind])+' die';
      const art=recruit?mug(offer.source):offer.kind==='link'?kit(0,0):itemArt(offer.source);
      const rifle=recruit && E.recruitWeapon(offer.source);
      const detail=(recruit?'When leading · ':'')+offer.text;
      return button('buy',`<div class="mug-row">${art}<div class="mug-info"><small class="tiny-label">${esc(label)}</small><b>${esc(recruit?nameOf(offer.source):offer.name)}</b>${itemStat(offer.source)}</div></div>
        ${rifle?`<div class="recruit-rifle">${itemArt(rifle)}<span>${esc(nameOf(rifle))} · ${itemStat(rifle)} as lead</span></div>`: ''}<p class="card-sub">${esc(detail)}</p><strong class="shop-price">${offer.cost} supply</strong>`,
        'shop-card',{id:offer.id,disabled:offer.cost>state.coins || (recruit && state.squad.filter(u=>u.hp>0).length>=5)});
    }).join('');
    const recruitIndex=state.squad.findIndex(u=>u.hp>0 && u.id===modal.detail);
    const recruit=state.squad[recruitIndex];
    const receipt=recruit?button('inspect-recruit',`${mug(recruit.id)}<span><strong>${esc(nameOf(recruit.id))} joined your squad</strong><small>${esc(nameOf(recruit.weapon))} · ${esc(C.statLabel(recruit.weapon))} · ${esc(E.skillInfo(state,recruitIndex).name)}</small></span><b>›</b>`,'join-receipt',{value:recruitIndex}):'';
    const wounded=state.squad.some(u=>u.hp>0 && u.hp<u.maxHp);
    panelShell('Shop · '+state.coins+' supply','Outfit the squad',`${receipt}<div class="shop-grid">${cards || '<span class="hint">Stock cleared.</span>'}</div>
      <div class="shop-services">${button('squad','Equip & train','secondary')}${button('workshop','Upgrade dice','secondary')}${button('rest','Heal 5 HP · '+E.restCost(state)+' supply','secondary',{disabled:!wounded || state.coins<E.restCost(state)})}</div>`,reset);
  }
  function progressPanel(reset) {
    const profile=state?.meta||meta,best=profile.best||0;
    const ordered=[...C.all].sort((a,b)=>a.unlock-b.unlock);
    const next=ordered.find(item=>!E.isUnlocked(profile,item));
    const sectors=[...new Set(ordered.map(item=>Math.ceil(item.unlock/E.sectorLength)))];
    const groups=sectors.map(sector=>{
      const items=ordered.filter(item=>Math.ceil(item.unlock/E.sectorLength)===sector);
      const unlocked=items.filter(item=>E.isUnlocked(profile,item)).length;
      const heading=sector?'Positions '+((sector-1)*E.sectorLength+1)+'–'+(sector*E.sectorLength):'Starting choices';
      const active=next && Math.ceil(next.unlock/E.sectorLength)===sector;
      return `<details class="unlock-group"${active?' open':''}><summary><b>${heading}</b><span>${unlocked}/${items.length} unlocked</span></summary><div>${items.map(item=>`<span>${item.kind==='character'?mug(item.id):itemArt(item.id)}<span>${esc(nameOf(item.id))}${itemStat(item.id)}<small>${E.isUnlocked(profile,item)?'Unlocked':'Position '+item.unlock}</small></span></span>`).join('')}</div></details>`;
    }).join('');
    panelShell('Best advance · '+best+' positions','Campaign unlocks',`<p class="sheet-note">${next?'Next · '+esc(nameOf(next.id))+' at position '+next.unlock:'All classes and items unlocked.'}</p>${groups}`,reset);
  }
  function exportText() { return JSON.stringify({format:'foothold-field-bag',version:1,run:state,meta:state?.meta||meta}); }
  function savePanel(reset) {
    panelShell('Campaign menu','Save & restore',`<p class="sheet-note">${saveIssue?'Auto-save unavailable on this device.':'Your field campaign saves automatically in this browser.'} Copy a backup to Notes to carry it between devices.</p>
       <div class="action-row">${button('copy','Copy current save','secondary',{disabled:!state})}</div>
       <div class="group-title"><h3>Restore a backup</h3></div><textarea id="pasteSave" aria-label="Paste exported campaign save" placeholder="Paste a Foothold dice-bag save"></textarea>
       <div class="action-row">${button('import','Check backup','secondary')}</div><p id="saveInfo" class="notice" role="status"></p>`,reset);
  }
  function menuPanel(reset) {
    panelShell('Western Front','Campaign menu',`<div class="menu-grid">${showFieldTools()?button('squad','Squad')+button('bag','Dice bag'):''}${button('guide','How to play')}${button('progress','Milestones')}${button('save-panel','Save & restore')}
       ${home?'':button('home','Title screen')}${button('new','New campaign')}</div>
       <a class="legacy-link" href="scorecard.html">Open previous campaign edition ↗</a>`,reset);
  }
  function renderModal(reset=false) {
    const key = modal?.type;
    if(key==='recipient'){
      const options=state.squad.map((unit,index)=>unit.hp>0?button('pick-recipient',`${mug(unit.id)}<span><b>${esc(nameOf(unit.id))}</b><small>${esc(nameOf(unit.weapon))} · ${esc(C.statLabel(unit.weapon))} · rank ${E.skillInfo(state,index).rank}</small></span>`,'recipient-seat',{value:index}):'').join('');
      panelShell('Position reward','Upgrade which soldier?',`<div class="recipient-grid">${options}</div>`,reset);
    } else if (key==='guide') guidePanel(reset);
    else if (key==='menu') menuPanel(reset);
    else if (key==='progress') progressPanel(reset);
    else if (key==='save') savePanel(reset);
    else if (key==='confirm-import') panelShell('Save & restore','Restore this campaign?',`<p class="body-copy">Restore the backup at sector ${esc(modal.detail.sector)}, ${esc(modal.detail.depth)} ground secured? This replaces the current dice-bag run on this device.</p><div class="action-row">${button('save-panel','Keep current save')}${button('restore','Restore backup','primary')}</div>`,reset);
    else if (key==='setup') setupPanel(reset);
    else if (key==='bag'||key==='workshop') bagPanel(reset);
    else if (key==='shop') campShop(reset);
    else if (key==='squad') squadPanel(reset);
    else if (key==='skill') skillPanel(reset);
    else if (key==='outfit') outfitPanel(reset);
    else if (key==='lead-picker') leadPanel(reset);
    else if (key==='loadout') loadoutPanel(reset);
    else if (key==='forecast'||key==='last') forecastPanel(key==='last',reset);
    else if (key==='objective') {const obj=state.objective;panelShell('Alternate way to secure ground',obj.name,`<p class="body-copy">${esc(obj.text)}</p><div class="paper"><b>Current forecast</b><p class="rule-line">${esc(E.preview(state)?.objective?.detail)}</p></div>`,reset);}
  }
  const openingRules = {
    'char-lane':'Save a reroll to block 2. Spend the last for +3 damage.',
    'char-ortiz':'Each 1 heals 1 HP. Two 1s also block 3 next turn.',
    'char-reed':'Match every enemy die to block 4 and gain an extra reroll next turn.',
    'char-pike':'Fire the first roll to block 4 next turn. Reroll twice for +3 damage.',
    'w-garand':'When the weapon rolls a 4, two attack 4s add 6 damage.',
    'w-carbine':'Add your highest unpaired die to attack. No singles? Block 4.',
    'w-sten':'Keep a 2 through a reroll to count it as a 3 for combos. Other 2s add 2 damage.',
    'w-webley':'Redraw gear for 6 extra attack. Otherwise a kept 6 blocks 3.'
  };
  function setupMeta() {
    return E.mergeMeta(meta,state?.meta,storeRead(keys.meta));
  }
  function setupOptions(slot) {
    return slot==='soldier'?E.availableCharacters(setupMeta()):E.availableWeapons(setupMeta());
  }
  function setupOption(item,slot,selected) {
    const soldier=slot==='soldier';
    return button(soldier?'choose-soldier':'choose-weapon',
      `${soldier?mug(item.id):itemArt(item.id)}<span class="setup-option-body"><strong>${esc(item.name)} ${itemStat(item.id)}</strong><span>${esc(openingRules[item.id]||item.description)}</span></span><i class="choice-check" aria-hidden="true"></i>`,
      'setup-option',{id:item.id,pressed:selected===item.id});
  }
  function draftedRun(seed,draft) {
    return E.newRun(seed,setupMeta(),draft.soldier,draft.weapon,{basicLanding:!draft.bringEarnedGear});
  }
  function startingBag(run) {
    const extra=run.bag.filter(d=>d.type==='supply'||d.type==='tactic').map(d=>nameOf(d.source)+' ('+C.statLabel(d.source)+')');
    return ['1 weapon die',...extra,run.bag.filter(d=>d.type==='field').length+' attack dice'].join(' · ');
  }
  function setupGroup(slot,draft) {
    const available=setupOptions(slot),expanded=draft.expanded[slot];
    const current=available.find(item=>item.id===draft[slot]);
    const featured=available.slice(0,2);
    if(current && !featured.includes(current))featured[1]=current;
    const all=expanded?available:featured, page=draft.pages[slot], pages=Math.ceil(all.length/4);
    const heading=slot==='soldier'?'Soldier':'Weapon';
    const browse=available.length>2?button('setup-expand',expanded?'Show fewer':'All '+available.length+' ›','browse-loadouts',{id:slot,pressed:expanded,aria:(expanded?'Show fewer ':'Browse all unlocked ')+(slot==='soldier'?'classes':'weapons')}):'';
    const paging=pages>1?`<div class="setup-pager">${button('setup-page','‹','small-btn',{id:slot,value:page-1,disabled:page===0,aria:'Previous '+heading.toLowerCase()+' choices'})}<span>${page+1} / ${pages}</span>${button('setup-page','›','small-btn',{id:slot,value:page+1,disabled:page+1>=pages,aria:'More '+heading.toLowerCase()+' choices'})}</div>`:'';
    return `<section class="loadout-group" aria-labelledby="${slot}Choices"><div class="loadout-group-head"><h3 id="${slot}Choices">${heading}</h3>${browse}</div>${paging}
        <div class="setup-options">${all.slice(page*4,page*4+4).map(item=>setupOption(item,slot,draft[slot])).join('')}</div></section>`;
  }
  function updateLoadout(draft) {
    const ready=Boolean(draft.soldier && draft.weapon);
    for(const card of sheet.querySelectorAll('.setup-option')) {
      const slot=card.dataset.act==='choose-soldier'?'soldier':'weapon';
      card.setAttribute('aria-pressed',String(draft[slot]===card.dataset.id));
    }
    $('#loadoutStatus').textContent=ready?nameOf(draft.soldier)+' + '+nameOf(draft.weapon):
      draft.soldier?'Choose a weapon':draft.weapon?'Choose a soldier':'Choose one of each';
    $('#startingBagSummary').textContent=startingBag(draftedRun(0,draft));
    sheet.querySelector('[data-act="deploy"]').disabled=!ready;
  }
  function setupPanel(reset) {
    const draft=modal.detail;
    const canBringGear=E.featureUnlocked(setupMeta(),'equipment');
    const gearOption=canBringGear?`<details class="starting-equipment"><summary>Starting equipment</summary>
        <label><input type="checkbox" id="bringEarnedGear"${draft.bringEarnedGear?' checked':''}> Bring earned gear</label></details>`:'';
    const replace=state && state.phase!=='over'?'<p class="setup-replace">Deploying replaces your current run. Unlocks carry over.</p>':'';
    panelShell('New campaign','Beach landing',`<div class="loadout-scroll"><div class="loadout-groups">${setupGroup('soldier',draft)}${setupGroup('weapon',draft)}</div>${gearOption}${replace}</div>
      <div class="loadout-deploy"><div aria-live="polite"><strong id="loadoutStatus"></strong><small id="startingBagSummary"></small></div>
      ${button('deploy','Land at the beachhead','primary',{disabled:true})}</div>`,reset);
    updateLoadout(draft);
  }
  function changeSetup(act,id,value) {
    if(modal?.type!=='setup')return;
    const draft=modal.detail;
    if(act==='choose-soldier'||act==='choose-weapon'){
      const slot=act==='choose-soldier'?'soldier':'weapon';
      if(!setupOptions(slot).some(item=>item.id===id))return;
      draft[slot]=id;
      updateLoadout(draft);
      return;
    }
    if(id!=='soldier' && id!=='weapon')return;
    if(act==='setup-expand'){
      const next=!draft.expanded[id];
      const selected=setupOptions(id).findIndex(item=>item.id===draft[id]);
      draft.expanded[id]=next;
      draft.pages[id]=next?Math.max(0,Math.floor(selected/4)):0;
    }else if(act==='setup-page'){
      const page=Number(value);
      if(!draft.expanded[id] || !Number.isInteger(page) || page<0 || page>=Math.ceil(setupOptions(id).length/4))return;
      draft.pages[id]=page;
    }
    const group=sheet.querySelector('#'+id+'Choices').closest('.loadout-group');
    group.outerHTML=setupGroup(id,draft);
    const replaced=[...sheet.querySelectorAll('[data-act="'+act+'"]')].find(el=>el.dataset.id===id && !el.disabled);
    replaced?.focus({preventScroll:true});
  }
  function deploy() {
    if(modal?.type!=='setup')return;
    const draft=modal.detail;
    if(!setupOptions('soldier').some(item=>item.id===draft.soldier)||
       !setupOptions('weapon').some(item=>item.id===draft.weapon))return;
    const fresh=draftedRun(Math.floor(Math.random()*0xffffffff),draft);
    closePanel();state=fresh;home=false;selectedRoute=null;
    save();render();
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
      E.adoptBattleFlow(raw.run);
      raw.run.meta=E.mergeMeta(raw.run.meta,raw.meta);
      openPanel('confirm-import',raw.run);
    } catch {$('#saveInfo').textContent='This backup could not be read. Paste the entire dice-bag campaign save.';}
  }
  function click(act,id,value) {
    switch (act) {
      case 'new': openPanel('setup',{soldier:null,weapon:null,pages:{soldier:0,weapon:0},expanded:{soldier:false,weapon:false},bringEarnedGear:false}); return;
      case 'choose-soldier':case 'choose-weapon':case 'setup-page':case 'setup-expand': changeSetup(act,id,value); return;
      case 'deploy': deploy(); return;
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
      case 'restore': rerollSelection.clear();rollFeedback='';state=modal.detail;save();home=false;selectedRoute=null;closePanel();render();tell('Campaign restored.');return;
    }
    if (!usable()) return;
    switch (act) {
      case 'overview': M?.toggleOverview?.(canvas);$('#mapToggle').textContent=M?.isOverview?.(canvas)?'Zoom in':'Sector map';return;
      case 'route': selectedRoute=id;break;
      case 'enter':
        if(!action({type:'enter',id}))return;
        rerollSelection.clear();rollFeedback='';
        if(state.phase==='battle' && state.battleStep==='ready' && state.squad.filter(u=>u.hp>0).length===1)rollTurnGear();
        break;
      case 'enter-gear':
        if(!action({type:'enter',id}))return;
        rerollSelection.clear();rollFeedback='';
        if(state.battleStep==='ready')rollTurnGear();
        break;
      case 'lead-picker':openPanel('lead-picker');return;
      case 'roll-gear':case 'roll-attack':case 'claim-position':case 'end-battle':
        if(!(act==='roll-gear'?rollTurnGear(value==null?undefined:Number(value)):action({type:act})))return;
        if(modal?.type==='lead-picker')closePanel();
        rerollSelection.clear();rollFeedback='';render();
        if(act==='roll-attack')document.querySelectorAll('.fight-tile .die').forEach(d=>d.classList.add('settle'));
        if(act==='roll-gear')document.querySelectorAll('.gear-reveal-card .rolled-face').forEach(d=>d.classList.add('settle'));
        return;
      case 'clear-rerolls': rerollSelection.clear();renderBattle();return;
      case 'select-reroll': {
        if(state.phase!=='battle' || state.battleStep!=='aim' || !state.orders || !state.hand.some(d=>d.id===id))return;
        if(rerollSelection.has(id))rerollSelection.delete(id);
        else rerollSelection.add(id);
        rollFeedback='';
        renderBattle();
        return;
      }
      case 'reroll': {
        if(state.phase!=='battle' || !state.orders || !rerollSelection.size)return;
        const before=E.preview(state);
        const chosen=new Map(state.hand.filter(d=>rerollSelection.has(d.id)).map(d=>[d.id,d.value]));
        for(const d of state.hand){
          const keep=!rerollSelection.has(d.id);
          if(d.held!==keep)E.act(state,{type:'hold',id:d.id});
        }
        if(!action({type:'reroll'}))return;
        const after=E.preview(state);
        rerollSelection.clear();
        const target=state.squad[after.targetIndex];
        const remainingHp=out=>Math.max(0,Math.min(target.maxHp,target.hp+(state.actor===out.targetIndex?out.heal:0))-out.hurt);
        const deltas=[];
        const compare=(label,first,second)=>{if(first!==second)deltas.push(label+' '+first+' → '+second);};
        compare('Damage',Math.min(state.enemy.hp,before.attack),Math.min(state.enemy.hp,after.attack));
        compare(nameOf(target.id)+' HP',remainingHp(before),remainingHp(after));
        if(state.actor!==after.targetIndex){
          const lead=activeUnit();
          compare(nameOf(lead.id)+' HP',Math.min(lead.maxHp,lead.hp+before.heal),Math.min(lead.maxHp,lead.hp+after.heal));
        }
        if(before.objective && after.objective)compare('Objective',before.objective.progress,after.objective.progress);
        const enemyChange=before.enemyRoll.findIndex((pip,i)=>pip!==after.enemyRoll[i]);
        if(enemyChange>=0)compare('Enemy die',before.enemyRoll[enemyChange],after.enemyRoll[enemyChange]);
        if(!deltas.length){
          compare('Supply gained',before.coins,after.coins);
          compare('Next-turn rerolls gained',before.nextOrders,after.nextOrders);
          compare('Next-turn block',before.carryGuard,after.carryGuard);
        }
        rollFeedback=deltas.join(' · ') || 'Same damage and HP';
        render();
        for(const tile of document.querySelectorAll('.fight-tile')){
          const button=tile.querySelector('.die'),original=chosen.get(button.dataset.id);
          if(original===undefined)continue;
          const rolled=state.hand.find(d=>d.id===button.dataset.id);
          button.classList.add('settle');
          tile.querySelector('small').textContent=original+' → '+rolled.value;
        }
        return;
      }
      case 'commit': {
        if(rerollSelection.size)return;
        const scene=structuredClone(state);
        if(!action({type:'commit'}))return;
        rerollSelection.clear();rollFeedback='';
        if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)break;
        playback=true;root.setAttribute('aria-busy','true');
        scene.last=state.last;
        M.render(canvas,scene,{overview:false,beat:'fire'});
        renderBattle('fire');
        setTimeout(()=>{playback=false;root.removeAttribute('aria-busy');render();},1000);
        return;
      }
      case 'event':
        if(state.phase!=='event' || !availableStopChoices().some(option=>option.id===id) || !action({type:'event',id}))return;
        break;
      case 'leave': if (!action({type:'leave'}))return;break;
      case 'rest': if (!action({type:'rest'}))return;tell('Squad treated.');break;
      case 'actor': if (!action({type:'actor',index:Number(value)}))return;rollFeedback='';break;
      case 'equip': if (!action({type:'equip',id}))return;closePanel();tell('Loadout updated.');break;
      case 'issue': {
        const first=state.battleStep==='gear'?state.kitRoll.find(d=>d.type===id):null;
        if(!action({type:'issue',kind:id}))return;
        closePanel();
        if(first){
          const next=state.kitRoll.find(d=>d.type===id);
          rollFeedback=first.source!==next.source?dName(first)+' '+first.value+' → '+dName(next)+' '+next.value:
            dName(next)+(first.value===next.value?' · same face '+next.value:' · '+first.value+' → '+next.value);
        } else tell('Item issued to '+nameOf(activeUnit().id)+'.');
        break;
      }
      case 'slot': {
        inspectedMember=Number(value);
        if(E.hasShop(state)){openPanel('outfit',id);return;}
        if(state.phase==='battle' && state.battleStep==='aim'){
          if(inspectedMember===state.actor)openPanel('loadout',id);
          else openPanel('outfit',id);
        }
        else openPanel('outfit',id);
        return;
      }
      case 'loadout': openPanel('loadout',id);return;
      case 'inspect-recruit': inspectedMember=Number(value);openPanel('squad');return;
      case 'member': inspectedMember=Number(value);renderModal();return;
      case 'squad': inspectedMember=state.actor;openPanel('squad');return;
      case 'squad-back': openPanel('squad');return;
      case 'skill': inspectedMember=Number(value);skillFace=Math.max(1,E.skillInfo(state,inspectedMember).levels.findIndex(n=>n>0)+1);openPanel('skill');return;
      case 'skill-face': skillFace=Number(value);renderModal();return;
      case 'train-skill': if(!action({type:'train',index:inspectedMember,face:skillFace}))return;tell('Skill face '+skillFace+' improved.');break;
      case 'outfit': if(!action({type:'outfit',index:inspectedMember,id}))return;openPanel('squad');tell('Equipment updated.');render();return;
      case 'last':case 'forecast':case 'objective':openPanel(act);return;
      case 'bag':case 'workshop': selectedDie=null;selectedFace=1;bagFilter='field';openPanel(act);return;
      case 'inspect-face': selectedDie=id;selectedFace=Number(value);bagFilter='weapon';openPanel('workshop');return;
      case 'die': selectedDie=id;selectedFace=1;renderModal(true);return;
      case 'face': selectedFace=Number(value);renderModal();return;
      case 'bag-filter': bagFilter=id;renderModal();return;
      case 'upgrade': if (!action({type:'upgrade',id,face:Number(value)}))return;tell('Face '+value+' upgraded.');break;
      case 'copyDie': if (!action({type:act,id}))return;tell('Fresh copy added to the bag.');break;
      case 'stow': if (!action({type:act,id}))return;selectedDie=null;tell('Die stored with its upgrades.');break;
      case 'restoreDie': if (!action({type:act,id}))return;tell('Die returned to the bag.');break;
      case 'recipient': openPanel('recipient');return;
      case 'pick-recipient': rewardMember=Number(value);closePanel();break;
      case 'reward':
        if(!action({type:'reward',id,index:rewardMember??state.actor}))return;
        break;
      case 'salvage-weapon':case 'recover-weapon':
        if(!action({type:act,id}))return;
        break;
      case 'camp-shop':if(E.hasShop(state))openPanel('shop');return;
      case 'buy':{
        const offer=state.offers.find(o=>o.id===id);
        if (!action({type:'buy',id}))return;
        if(offer?.kind==='recruit' && modal?.type==='shop') modal.detail=offer.source;
        else tell((offer?.name||'Purchase')+' acquired.');
        break;
      }
    }
    render();
  }
  const mutations = new Set(['enter-gear','salvage-weapon','roll-gear','roll-attack','claim-position','end-battle','clear-rerolls','reward','recover-weapon','select-reroll','slot','outfit','train-skill','deploy','restore','enter','hold','reroll','commit','event','leave','rest','actor','equip','issue','buy','upgrade','copyDie','stow','restoreDie']);
  sheet.addEventListener('change',event=>{
    if(event.target.id!=='bringEarnedGear' || modal?.type!=='setup') return;
    modal.detail.bringEarnedGear=event.target.checked;
    updateLoadout(modal.detail);
  });
  let lastPointerChoice=null;
  // A touch can land on a new command where the previous command just stood.
  // Die holds and keyboard actions stay immediate.
  function repeatsPointerChoice(event,target) {
    if(!event.isTrusted || !event.detail)return false;
    const current={act:target.dataset.act,x:event.clientX,y:event.clientY,t:performance.now(),primary:target.classList.contains('primary')};
    const previous=lastPointerChoice;
    if(previous && previous.act!==current.act && (previous.primary || current.primary) &&
       current.t-previous.t<420 && Math.hypot(current.x-previous.x,current.y-previous.y)<18) return true;
    lastPointerChoice=current;
    return false;
  }
  document.addEventListener('click',event=>{
    const target = event.target.closest?.('[data-act]');
    if (!target || target.disabled || playback || repeatsPointerChoice(event,target)) return;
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
