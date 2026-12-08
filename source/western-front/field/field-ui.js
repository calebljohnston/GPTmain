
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
  const parseRun = raw => {try {const value=JSON.parse(raw);return E.validate(value)?value:null;} catch {return null;}};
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
    if (data.type==='enter' || data.type==='leave') selectedRoute = null;
    if (data.type==='issue' || data.type==='equip') {
      rollFeedback='';
      if (!state.orders) rerollSelection.clear();
    }
    save();
    return true;
  }
  function selected() {
    const available = state.routes || [];
    const defaultRoute = state.depth === 0 && available.length
      ? available.reduce((best,route)=>route.risk < best.risk ? route : best)
      : available[0];
    return available.find(item=>item.id===selectedRoute) || defaultRoute;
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
    root.dataset.phase = phase;
    $('#location').textContent = home ? 'Western Front' : state.depth===0 ? 'Beachhead' : `${M.regionName(state.sector)} · ${state.step}/6`;
    $('#resources').innerHTML = home || state.depth<2 ? '' : `<span class="wallet">${esc(state.coins)} supply</span>`;
    const firstGrant=phase==='camp' && introReward(E.rewards(state));
    $('#bagButton').hidden = $('#squadButton').hidden = !showFieldTools() || !state.depth || Boolean(firstGrant);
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
  function renderRoute() {
    const chosen=selected(); if(!chosen) return;
    const step=state.step+1;
    const opening=state.landingRouteVersion===1 && state.depth===0;
    if(opening) {
      const lead=activeUnit();
      $('#mapNote').innerHTML=`<span class="map-chip deployment-chip">${mug(lead.id)} <span>${esc(nameOf(lead.id))}<small>${esc(nameOf(lead.weapon))} equipped</small></span></span>`;
      $('#orders').innerHTML=`<div class="eyebrow">From the beachhead · Position 1 of 6</div>
        <h2>${esc(chosen.name)}</h2><p class="body-copy">A patrol holds the road inland. Clear it to take your first position.</p>
        <div class="spacer"></div>${button('enter','Advance to '+esc(chosen.name),'primary focus-primary',{id:chosen.id})}`;
      return;
    }
    const firstFork=state.landingRouteVersion===1 && state.depth===1;
    const options=state.routes.map(route=>{
      const quiet=route.objective?.kind==='event';
      const threat=quiet?'Quiet stop':route.fort?'Fort':'Patrol';
      const payoff=E.rewardType(route,state.meta,state);
      return button('route',`<span class="card-top"><strong class="card-name">${esc(route.name)}</strong>${chip(threat,route.fort?'hot':'')}</span>
        <small class="route-pay">${quiet?esc(route.objective.name):E.defenderHealth(state,route)+' enemy HP'} · +${route.reward} supply${firstFork?'':' · '+esc(payoff)}</small>`,
        'route-card'+(route.id===chosen.id?' selected':''),{id:route.id,pressed:route.id===chosen.id});
    }).join('');
    const shopDistance=state.step<3?3-state.step:6-state.step;
    const quiet=chosen.objective?.kind==='event';
    const location=quiet?chosen.objective.choices.map(c=>c.name).join(' or '):chosen.rival?.text || chosen.description;
    $('#orders').innerHTML=`<div class="eyebrow">${firstFork?'Beyond Beach Road':'Next position'} · ${step} of 6</div>
      <h2>${chosen.fort?'Attack the fort':'Choose a route'}</h2><div class="route-list">${options}</div>
      <div class="route-summary">${esc(location)}</div><div class="spacer"></div>
      ${state.depth>=2?`<div class="shop-distance">${shopDistance===1?'Shop after this position':'Shop in '+shopDistance+' positions'}</div>`:''}
      ${button('enter',quiet?'Visit '+esc(chosen.name):'Advance to '+esc(chosen.name),'primary focus-primary',{id:chosen.id})}`;
  }

  function diceButton(die,weaponDie) {
    const points=E.diePoints(die);
    const attack=points.attack+points.bonusAttack, guard=points.guard+points.bonusGuard;
    const amounts=[attack && attack+' attack', guard && 'Block '+guard].filter(Boolean).join(' + ');
    const match=weaponDie?.value===die.value;
    const picked=rerollSelection.has(die.id);
    const bits=Array.from({length:9},(_,i)=>`<i class="${pipCells[die.value].includes(i)?'on':''}"></i>`).join('');
    return `<div class="die-wrap${picked?' picked':''}${match?' matched':''}"><button class="die ${die.level?'hot':''}" data-act="select-reroll" data-id="${esc(die.id)}" data-type="${esc(die.type)}" data-power="✦${die.level}" aria-pressed="${picked}" ${!state.orders?'disabled':''} aria-label="${esc(dName(die))}, ${die.value}, ${amounts}${match?', plus '+E.weaponMatchAttack+' weapon damage':''}. ${picked?'Remove from':'Select for'} reroll"><span class="pips" aria-hidden="true">${bits}</span><span class="corner-pip" aria-hidden="true">${die.value}</span></button>
      <span class="die-impact">${amounts}</span><span class="die-mark">${picked?'↻ Reroll':match?'+'+E.weaponMatchAttack+' match':''}</span></div>`;
  }

  function openingGear(unit,forecast) {
    if(!state.basicLanding || ![1,2].includes(state.depth)) return '';
    const notes=state.depth===2 && state.turn===1 && unit.tactic==='t-field-notes';
    const kind=notes?'tactic':'supply', id=notes?'t-field-notes':'g-dressing';
    if(!notes && unit.gear!==id) return '';
    const rolled=E.equippedRolls(state,state.actor).find(d=>d.source===id);
    if(!rolled) return '';
    const triggered=forecast.effects.some(effect=>effect.id===id);
    const heal=rolled.level?3:1;
    let detail;
    if(notes) detail=triggered?'Fire now · +1 supply, block 2 next turn':'Rerolled · first-roll bonus lost';
    else if(!triggered) detail='Two odd dice heal '+heal+' HP';
    else if(unit.hp===unit.maxHp) detail='Two odd dice · already at full HP';
    else detail='Two odd dice · heals '+Math.min(heal,unit.maxHp-unit.hp)+' HP';
    return button('slot',itemArt(id)+`<span>${esc(nameOf(id))}<small>${esc(detail)}</small></span>`,'map-chip clickable squad-overlay opening-gear',{id:kind,value:state.actor});
  }
  function renderBattle() {
    const f=E.preview(state), e=state.enemy, unit=activeUnit(), target=state.squad[e.target];
    const count=rerollSelection.size, opening=state.depth===0;
    const hpAfter=Math.max(0,Math.min(target.maxHp,target.hp+(target===unit?f.heal:0))-f.hurt);
    const enemyAfter=Math.max(0,e.hp-f.attack);
    const falls=hpAfter===0 && state.squad.filter(u=>u.hp>0).length===1;
    const secured=!falls && (f.objective?.complete || enemyAfter===0);
    const obj=state.objective?.kind==='objective'?state.objective:null;
    const weapon=E.equippedRolls(state,state.actor).find(d=>d.type==='weapon');
    const matches=weapon ? state.hand.filter(d=>d.value===weapon.value).length : 0;
    const matchValue=E.weaponMatchAttack;
    const support=state.squad.reduce((sum,member,i)=>i!==state.actor && member.hp>0?sum+E.assist(state,i).attack:sum,0);
    const budget=opening ? state.orders+' reroll'+(state.orders===1?'':'s')+' left' : state.orders+' '+(state.orders===1?'order':'orders')+' left · 1 per reroll';
    const risk=count>1 ? 'The enemy can reroll one die too.' : count===1 ? 'Only your selected die will change.' : 'Tap dice to reroll, or fire this roll.';
    const instruction=state.orders ? risk : 'Fire to finish this turn.';
    const boss=state.route.fort && state.route.rival;
    const result=falls?'Your squad will fall.':!hpAfter?'This soldier will fall.':secured?(boss?'Fort captured.':'This shot takes the position.'):boss?'Reduce fort HP to 0 to advance.':'';
    const otherKit=state.bag.some(d=>d.type!=='field' && (d.type!=='weapon'||d.source!==unit.weapon)) || E.canIssue(state,'weapon');
    const gearButton=(!opening || otherKit)?button('loadout','Gear dice ›','gear-link'):'';
    const breakdown=button('forecast','Damage breakdown ›','rule-button')+(obj?button('objective','Objective ›','rule-button'):'');
    const detailsOpen=$('.battle-details')?.open && opening;
    const enemyDice=e.dice.map(d=>`<span class="enemy-die">${d}</span>`).join('');
    const enemyRoll=`<div class="enemy-strip"><span class="hint">Enemy roll</span><div class="enemy-row">${enemyDice}</div></div>`;
    $('#tray').innerHTML=`<div class="weapon-callout">
      ${itemArt(unit.weapon)}${weapon?`<b class="weapon-cube" aria-label="Weapon die ${weapon.value}">${weapon.value}${weapon.level?'<sup>✦</sup>':''}</b><div class="weapon-caption"><span>${esc(nameOf(unit.weapon))} · weapon die</span><strong>Each matching ${weapon.value} adds ${matchValue} attack</strong></div>`:`<div class="weapon-caption"><span>${esc(nameOf(unit.weapon))} equipped</span><strong>No weapon die this turn</strong></div>`}
      ${opening?'':gearButton}</div>
      <div class="hand-heading"><span>Attack dice</span><b>${opening?(matches?matches+' weapon '+(matches===1?'match':'matches'):''):(f.pattern.attack?esc(f.pattern.name)+' · +'+f.pattern.attack+' attack':'')}</b></div>
      <div class="dice-row">${state.hand.map(d=>diceButton(d,weapon)).join('')}</div>
      <div class="tray-tools"><div class="roll-instructions"><b>${esc(instruction)}</b><small aria-live="polite">${esc(rollFeedback||budget)}</small></div>
      ${button('reroll',count?'Reroll '+count+(count===1?' die':' dice'):'Reroll dice','secondary reroll-control',{disabled:!state.orders||!count})}</div>`;
    $('#orders').innerHTML=`<div class="eyebrow">${boss?'Sector boss':esc(state.route.name)} · Turn ${state.turn}</div>
      <h2>${esc(boss?state.route.name:e.name)}</h2>
      ${opening?'':enemyRoll}
      <section class="fire-preview"><h3>If you fire</h3>
        <div class="health-line"><span>${boss?'Fort HP':'Enemy HP'}</span><strong>${e.hp} → ${enemyAfter}</strong></div>${healthPreview(e.hp,enemyAfter,e.maxHp)}
        <div class="health-line"><span>${esc(nameOf(target.id))} HP</span><strong class="${hpAfter<target.hp?'danger':''}">${target.hp} → ${hpAfter}</strong></div>${healthPreview(target.hp,hpAfter,target.maxHp)}
        ${boss && f.fortReply?`<div class="fort-intent"><strong>${esc(boss.name)}</strong> · ${esc(f.fortReply.detail)}</div>`:''}
        ${result?`<div class="shot-result${hpAfter===0?' danger':''}">${result}</div>`:''}</section>
      ${opening?`<details class="battle-details"${detailsOpen?' open':''}><summary><span class="enemy-strip"><span>Enemy roll</span><span class="enemy-row">${enemyDice}</span></span><small>Details</small></summary><div class="forecast-tools">${breakdown}${gearButton}</div></details>`:`<div class="forecast-tools">${breakdown}</div>`}
      <div class="spacer"></div>${button('commit','Fire · '+f.attack+' damage','primary focus-primary'+(falls?' final-loss':''))}`;
    const skill=E.skillInfo(state,state.actor);
    const skillLine=!opening && E.runFeatureUnlocked(state,'skills') && skill.value ? skill.name+' '+skill.value+(skill.level?' · '+(skill.kind==='heal' && unit.hp===unit.maxHp?'Full HP':skill.trigger):'') : unit.hp+' HP';
    const info=mug(unit.id)+`<span>${esc(nameOf(unit.id))}${support?' · +'+support+' squad attack':''}<small>${esc(skillLine)}</small></span>`;
    $('#mapNote').innerHTML=opening?`<span class="map-chip squad-overlay">${info}</span>`:(openingGear(unit,f) || button('squad',info,'map-chip clickable squad-overlay'));
    if(state.last && state.turn>1 && !opening){
      const loss=state.last.targetBefore>0 && state.last.targetAfter===0;
      const label=loss?state.last.targetName+' fell · '+nameOf(unit.id)+' leads':'Last turn ›';
      $('#mapNote').innerHTML+=button('last',esc(label),'map-chip clickable last-turn'+(loss?' casualty':''));
    }
  }
  function renderCamp() {
    const index=Number.isInteger(rewardMember) && state.squad[rewardMember]?.hp?rewardMember:state.actor;
    const choices=E.rewards(state,index),shop=E.hasShop(state), gained=state.last?.captureReward || 0;
    const unit=state.squad[index], last=state.last?.reward;
    const issued=introReward(choices);
    if(issued) {
      const category=known(issued.source)?.kind==='tactic'?'tactic':'equipment';
      $('#orders').innerHTML=`<div class="eyebrow">Position ${state.depth} secured</div><h2>${esc(state.route.name)}</h2>
        <div class="first-grant"><span class="grant-art">${itemArt(issued.source)}</span><small>Your first ${category} die</small>
        <h3>${esc(issued.name)}</h3><p>${esc(issued.detail)}</p></div><div class="spacer"></div>
        ${button('reward','Equip &amp; continue','primary focus-primary',{id:issued.id})}`;
      return;
    }
    const canChoose=choices.length && ["skill","weapon","health"].includes(choices[0].kind) && state.squad.filter(u=>u.hp>0).length>1;
    const cards=choices.map(card=>{
      const hero=card.kind==='skill'||card.kind==='health', type=hero?nameOf(unit.id):card.kind==='link'?'Squad combo':card.kind==='weapon'?nameOf(unit.id)+' · weapon':card.kind==='attack'?'Attack bag':card.kind==='item'?'Equipment die':'Squad';
      const art=hero?mug(unit.id):card.source && known(card.source)?itemArt(card.source):card.face?`<span class="reward-die">${card.face}</span>`:kit(0,0);
      return button('reward',`<span class="reward-heading">${art}<span><small>${esc(type)}</small><strong>${esc(card.name)}</strong></span></span><span class="card-sub">${esc(card.detail)}</span>`,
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
      ${choices.length?`<div class="reward-prompt-line"><h3 class="reward-prompt">Choose one reward</h3>${canChoose?button('recipient','For '+esc(nameOf(unit.id))+' ›','recipient-btn'):''}</div><div class="reward-grid">${cards}</div>`:
        (last?`<div class="reward-receipt"><small>${last.recipient?esc(nameOf(last.recipient))+' upgraded':'Reward taken'}</small><strong>${esc(last.name)}</strong><span>${esc(last.detail)}</span></div>`:'')}
      ${skillNotice || (unlock?button('progress','Unlocked '+esc(unlock.name)+(unlocked.length>1?' · '+(unlocked.length-1)+' more ›':' ›'),'unlock-button'):'')}
      ${choices.length?'':`<div class="spacer"></div>${shop?button('camp-shop','Visit shop · '+state.coins+' supply','secondary shop-entry'):''}
      ${button('leave',state.route.fort?'Advance to '+M.regionName(state.sector+1):'Return to map','primary focus-primary')}`}
      ${!shop?`<small class="shop-distance">Shop in ${shopIn} ${shopIn===1?'position':'positions'}</small>`:choices.length?'<small class="shop-distance">Shop open after your reward</small>':''}`;
  }
  function renderEvent() {
    const obj = state.objective;
    $('#orders').innerHTML = `<div class="eyebrow">Field encounter</div><h2>${esc(obj.name)}</h2><p class="body-copy">${esc(obj.text)}</p>
      <div class="stack">${obj.choices.map(choice=>button('event',`<b class="card-name">${esc(choice.name)}</b><span class="card-sub">${esc(choice.text)}</span>`,'route-card',{id:choice.id,disabled:(choice.cost||0)>state.coins})).join('')}</div>`;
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
      ['Weapon die','Your equipped weapon rolls its own number each turn. Every attack die that matches it adds 3 attack. A star means that face has extra power.'],
      ['Attack dice','Your bag supplies five dice. High numbers deal damage. Low numbers block it. Matching groups and runs can add attack.'],
      ['Fire or reroll','Fire to use the result shown. To try again, tap the dice to change. Reroll two or more and the enemy can improve one die.']
    ];
    if(unlocked('equipment')) rules.push(['Equipment','Equipped items stay on a soldier and roll separately from attack dice. Inspect their faces in the dice bag.']);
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
      cards=`<div class="card-grid">${entries.map(entry=>`<article class="catalog-item"><div class="mug-row">${guideTab==='characters'?mug(entry.id):itemArt(entry.id)}<div class="mug-info"><b>${esc(entry.name)}</b>${entry.tag?`<span class="card-sub">${esc(entry.tag)}</span>`:''}</div></div><p class="rule-line">${esc(entry.description || entry.text)}</p></article>`).join('')}</div>`;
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
    const strength = [0,2,5,10];
    const power = n => {
      const points = strength[n];
      if(die.type==='supply') return `${points} guard`;
      if(die.type==='tactic') return `${Math.floor(points/2)} attack + ${Math.ceil(points/2)} guard`;
      return `${points} attack`;
    };
    const chance = Math.round(Math.min(1,(die.type==='field'?5:1)/state.bag.filter(d=>d.type===die.type).length)*100);
    return `${button(workshop?'workshop':'bag','‹ All dice','small-btn')}<div class="group-title"><div class="item-heading">${itemArt(die.source)}<h3>${esc(dName(die))}</h3></div>${chip(diceType)}</div>
      <p class="hint">${worn?'Equipped · rolls each turn':chance+'% draw chance'} · 1 in 6 to roll face ${face}.</p><div class="faces">${faces}</div>
      <div class="paper"><div class="spread"><b>Face ${face}</b>${chip(level?'Power '+level:'Basic')}</div>
         <p class="rule-line">${level>=3?`Maximum power · Adds ${power(level)}.`:`${level?'Adds '+power(level):'No face bonus'} → ${power(level+1)} when upgraded. This face still rolls as a ${face}.`}</p></div>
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
    const bagHelp=bagFilter==='field'?'Draw five attack dice each turn.':bagFilter==='weapon'?'Your equipped weapon rolls once per turn. Match it with your attack dice.':'Equipped '+(bagFilter==='supply'?'equipment':'tactics')+' roll separately from your attack dice.';
    const stored = reserve.length?`<div class="group-title"><h3>Stored dice</h3></div><div class="stack">${reserve.map(d=>`<div class="paper spread"><span><b>${esc(dName(d))}</b> · ${esc(d.id)}</span>${E.hasShop(state)?button('restoreDie','Return to bag','small-btn',{id:d.id}):chip('Stored')}</div>`).join('')}</div>`:'';
    const activeLinks = state.links.map(id=>E.links.find(link=>link.id===id)).filter(Boolean);
    const links = activeLinks.length?`<div class="group-title"><h3>Active links</h3></div>${activeLinks.map(l=>`<div class="paper"><b>${esc(l.name)}</b><p class="rule-line">${esc(l.text)}</p></div>`).join('')}`:'';
    panelShell(workshop?'Camp workshop':'Your inventory',workshop?'Upgrade a die face':'Dice bag',`<div class="tab-row">${tabs}</div><p class="sheet-note">${esc(bagHelp)} ${workshop?'Choose a die face to upgrade.':'Tap a die to see its faces.'}</p><div class="bag-grid">${dice.map(d=>button('die',`<div class="card-top"><span class="item-heading">${itemArt(d.source)}<b>${esc(dName(d))}</b></span>${chip(typeNames[d.type]||d.type)}</div><div class="face-sequence">${d.levels.map((level,i)=>`<span class="${level?'powered':''}">${i+1}${level?'<sup>✦'+level+'</sup>':''}</span>`).join('')}</div>`,'die-pick',{id:d.id})).join('')}</div>${stored}${links}`,reset);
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
    const slots=exposed.map(([kind,label,key])=>button('slot',`${itemArt(unit[key])||'<span class="empty-item" aria-hidden="true">+</span>'}<span><small>${label}</small><strong>${esc(nameOf(unit[key])||'Empty')} ›</strong></span>`,
      'gear-slot',{id:kind,value:index,disabled:!unit.hp})).join('');
    const figureRow=(Math.max(0,C.characters.findIndex(c=>c.id===unit.id))%3)*25;
    const canLead=['route','camp','battle'].includes(state.phase) && unit.hp>0;
    panelShell(recruiting?`Squad · ${living} of ${E.squadLimit}`:'Your soldier',nameOf(unit.id),`
      ${roster?`<div class="squad-seats">${roster}</div>`:''}
      <div class="member-detail"><section class="member-profile"><div class="member-figure" aria-hidden="true" style="background-position:0 ${figureRow}%"></div>
        <div class="member-vitals">${trained?`<b>Rank ${skill.rank}</b>`:''}<strong>${unit.hp}/${unit.maxHp} HP</strong></div>
        ${active?chip('Squad lead'):canLead?button('actor','Make squad lead','small-btn',{value:index}):''}</section>
        <div class="member-slots">${slots}
          ${trained?button('skill',`<span class="skill-cube" aria-hidden="true">${skill.value||'⚄'}</span><span><small>Skill die</small><strong>${esc(skill.name)} ›</strong></span>`,'gear-slot',{value:index,disabled:!unit.hp}):''}
        </div></div>
      <p class="member-class-rule"><b>Class ability</b> ${esc(descOf(unit.id))}</p>`,reset);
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
      return button('outfit',`${itemArt(die.source)}<span><b>${esc(dName(die))}</b><small>${equipped?'Equipped':owner?esc(nameOf(owner.id))+'’s die':E.hasShop(state)?'Equip':'In bag'} · ★ ${die.levels.map((n,i)=>n?i+1:null).filter(Boolean).join(', ')||'–'}</small></span>`,'gear-slot',{id:die.id,disabled:!E.canOutfit(state,index,die.id)});
    }).join('');
    panelShell(nameOf(unit.id),label,`<div class="shop-grid">${options}</div><div class="action-row">${button('squad-back','‹ Squad','small-btn')}</div>`,reset);
  }
  function loadoutPanel(reset) {
    const unit = activeUnit();
    const filter=modal.detail;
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
       ${f.base?`<div class="paper"><b>Starting totals</b><p class="rule-line">Squad grants ${esc(f.base.squadAttack)} attack. Printed dice add ${esc(f.base.printedAttack)} attack and ${esc(f.base.printedGuard)} guard. Each guard blocks 1 incoming damage.</p></div>`:''}
       ${desc?`<div class="group-title"><h3>What triggered</h3></div>${desc}`:'<p class="sheet-note">No additional loadout rules triggered on this roll.</p>'}`,reset);
  }
  function campShop(reset) {
    if(!E.hasShop(state)) {closePanel();return;}
    const cards=state.offers.map(offer=>{
      const recruit=offer.kind==='recruit', source=known(offer.source);
      const label=recruit?'Recruit · +'+E.supportAttack+' support attack':offer.kind==='link'?'Squad combo':(source?.kind==='gear'?'Equipment':typeNames[source?.kind])+' die';
      const art=recruit?mug(offer.source):offer.kind==='link'?kit(0,0):itemArt(offer.source);
      const rifle=recruit && E.recruitWeapon(offer.source);
      const detail=(recruit?'When leading: ':'')+offer.text;
      return button('buy',`<div class="mug-row">${art}<div class="mug-info"><small class="tiny-label">${esc(label)}</small><b>${esc(recruit?nameOf(offer.source):offer.name)}</b></div></div>
        ${rifle?`<div class="recruit-rifle">${itemArt(rifle)} ${esc(nameOf(rifle))}</div>`: ''}<p class="card-sub">${esc(detail)}</p><strong class="shop-price">${offer.cost} supply</strong>`,
        'shop-card',{id:offer.id,disabled:offer.cost>state.coins || (recruit && state.squad.filter(u=>u.hp>0).length>=5)});
    }).join('');
    const recruitIndex=state.squad.findIndex(u=>u.hp>0 && u.id===modal.detail);
    const recruit=state.squad[recruitIndex];
    const receipt=recruit?button('inspect-recruit',`${mug(recruit.id)}<span><strong>${esc(nameOf(recruit.id))} joined your squad</strong><small>${esc(nameOf(recruit.weapon))} · ${esc(E.skillInfo(state,recruitIndex).name)}</small></span><b>›</b>`,'join-receipt',{value:recruitIndex}):'';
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
      return `<details class="unlock-group"${active?' open':''}><summary><b>${heading}</b><span>${unlocked}/${items.length} unlocked</span></summary><div>${items.map(item=>`<span>${item.kind==='character'?mug(item.id):itemArt(item.id)}<span>${esc(nameOf(item.id))}<small>${E.isUnlocked(profile,item)?'Unlocked':'Position '+item.unlock}</small></span></span>`).join('')}</div></details>`;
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
      const options=state.squad.map((unit,index)=>unit.hp>0?button('pick-recipient',`${mug(unit.id)}<span><b>${esc(nameOf(unit.id))}</b><small>${esc(nameOf(unit.weapon))} · rank ${E.skillInfo(state,index).rank}</small></span>`,'recipient-seat',{value:index}):'').join('');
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
    else if (key==='loadout') loadoutPanel(reset);
    else if (key==='forecast'||key==='last') forecastPanel(key==='last',reset);
    else if (key==='objective') {const obj=state.objective;panelShell('Alternate way to secure ground',obj.name,`<p class="body-copy">${esc(obj.text)}</p><div class="paper"><b>Current forecast</b><p class="rule-line">${esc(E.preview(state).objective?.detail)}</p></div>`,reset);}
  }
  const openingRules = {
    'char-lane':'Save a reroll to block 2 damage. Spend the last one for +3 attack.',
    'char-ortiz':'Each 1 heals 1 HP. Two 1s help protect you next turn.',
    'char-reed':'Match the enemy’s dice to block 4 damage and earn an extra order.',
    'char-pike':'Fire immediately to block 4 damage next turn. Reroll twice for +3 attack.',
    'w-garand':'When its powered face rolls, a matching pair adds 6 attack.',
    'w-carbine':'Your highest unpaired number adds that much attack.',
    'w-sten':'Keep a 2 through a reroll to count it as a 3 for combos. Other 2s add 2 attack.',
    'w-webley':'Equip something this turn for 6 extra attack. Otherwise a held 6 gives 3 guard.'
  };
  function setupMeta() {
    return E.mergeMeta(meta,state?.meta,storeRead(keys.meta));
  }
  function setupOptions(step) {
    return step==='soldier'?E.availableCharacters(setupMeta()):E.availableWeapons(setupMeta());
  }
  function setupOption(item,step,current) {
    const soldier=step==='soldier',selected=item.id===current;
    const art=soldier?mug(item.id):itemArt(item.id);
    const label=soldier?'':`★ Powered ${item.pip}`;
    return button(soldier?'choose-soldier':'choose-weapon',
      `${art}<span class="setup-option-body">${label?`<small>${esc(label)}</small>`: ''}<strong>${esc(item.name)}</strong><span>${esc(openingRules[item.id]||item.description)}</span></span>`,
      'setup-option'+(selected?' selected':''),{id:item.id,pressed:selected});
  }
  function draftedRun(seed,draft) {
    return E.newRun(seed,setupMeta(),draft.soldier,draft.weapon,{basicLanding:!draft.bringEarnedGear});
  }
  function startingBag(run) {
    const bag=run.bag;
    const extra=bag.filter(d=>d.type==='supply'||d.type==='tactic').map(d=>nameOf(d.source));
    return [bag.filter(d=>d.type==='field').length+' attack dice','1 weapon die',...extra].join(' · ');
  }
  function setupPanel(reset) {
    const draft=modal.detail,step=draft.step;
    const person=known(draft.soldier),weapon=known(draft.weapon);
    if (step==='review') {
      const preview=draftedRun(0,draft);
      const canBringGear=E.featureUnlocked(setupMeta(),'equipment');
      const gearOption=canBringGear?`<details class="starting-equipment"${draft.bringEarnedGear?' open':''}><summary>Starting equipment</summary>
          <label><input type="checkbox" id="bringEarnedGear"${draft.bringEarnedGear?' checked':''}> Bring earned gear</label></details>`:'';
      const unit=preview.squad[0];
      const summary=`
        <div class="setup-review-grid">
          <section class="setup-summary">${mug(unit.id)}<div><small>Your soldier</small><strong>${esc(person.name)}</strong><span>${unit.maxHp} HP</span></div></section>
          <section class="setup-summary">${itemArt(weapon.id)}<div><small>Equipped weapon</small><strong>${esc(weapon.name)}</strong><span>★ Powered face ${weapon.pip}</span></div></section>
        </div>
        <p class="starting-bag" aria-live="polite"><b>Starting bag</b> <span id="startingBagSummary">${esc(startingBag(preview))}</span></p>
        ${gearOption}
        ${state && state.phase!=='over'?'<p class="setup-replace">Deploying replaces your current run. Your milestone unlocks carry over.</p>':''}
        <div class="setup-footer">${button('setup-back','‹ Change weapon','small-btn')}${button('deploy','Land at the beachhead','primary')}</div>`;
      panelShell('New campaign · 3 of 3','Ready to land?',summary,reset);
      return;
    }
    const soldier=step==='soldier';
    const available=setupOptions(step), expanded=draft.expanded?.[step];
    const options=expanded?available:available.slice(0,2),pageCount=Math.ceil(options.length/4);
    const page=Math.min(pageCount-1,Math.max(0,draft.pages[step]));
    const cards=options.slice(page*4,page*4+4).map(item=>setupOption(item,step,draft[step])).join('');
    const pages=pageCount>1?`<div class="setup-pager">
      ${button('setup-page','‹','small-btn',{value:page-1,disabled:page===0,aria:'Previous options'})}
      <span>${page+1} / ${pageCount}</span>
      ${button('setup-page','›','small-btn',{value:page+1,disabled:page===pageCount-1,aria:'More options'})}</div>`:'';
    const catalog=available.length>2?button('setup-expand',expanded?'Show starting choices':'All '+available.length+' unlocked '+(soldier?'classes':'weapons')+' ›','small-btn'):'';
    const intro=soldier?'':`<p class="setup-instruction">${esc(person.name)}’s starting weapon</p>`;
    const back=soldier?button('close','Cancel','small-btn',{aria:'Cancel campaign setup'}):button('setup-back','‹ Change class','small-btn');
    panelShell(`New campaign · ${soldier?1:2} of 3`,soldier?'Choose your class':'Choose your weapon',
      `${intro}<div class="setup-options">${cards}</div><div class="setup-footer">${back}${catalog}${pages}</div>`,reset);
  }
  function changeSetup(act,id,value) {
    if(modal?.type!=='setup')return;
    const draft=modal.detail;
    if(act==='setup-back'){
      draft.step=draft.step==='review'?'weapon':'soldier';
    }else if(act==='setup-expand'){
      draft.expanded ||= {};
      draft.expanded[draft.step]=!draft.expanded[draft.step];
      draft.pages[draft.step]=0;
    }else if(act==='setup-page'){
      const page=Number(value);
      if(!Number.isInteger(page)||page<0||page>=Math.ceil(setupOptions(draft.step).length/4))return;
      draft.pages[draft.step]=page;
    }else{
      const step=act==='choose-soldier'?'soldier':'weapon';
      if(step!==draft.step || !setupOptions(step).some(item=>item.id===id))return;
      draft[step]=id;
      draft.step=step==='soldier'?'weapon':'review';
    }
    renderModal(true);
    const heading=$('#sheetTitle');
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
  }
  function deploy() {
    if(modal?.type!=='setup' || modal.detail.step!=='review')return;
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
      raw.run.meta=E.mergeMeta(raw.run.meta,raw.meta);
      openPanel('confirm-import',raw.run);
    } catch {$('#saveInfo').textContent='This backup could not be read. Paste the entire dice-bag campaign save.';}
  }
  function click(act,id,value) {
    switch (act) {
      case 'new': openPanel('setup',{step:'soldier',soldier:null,weapon:null,pages:{soldier:0,weapon:0}}); return;
      case 'choose-soldier':case 'choose-weapon':case 'setup-page':case 'setup-expand':case 'setup-back': changeSetup(act,id,value); return;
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
      case 'enter': if (!action({type:'enter',id})) return;rerollSelection.clear();rollFeedback='';break;
      case 'select-reroll': {
        if(state.phase!=='battle' || !state.orders || !state.hand.some(d=>d.id===id))return;
        if(rerollSelection.has(id))rerollSelection.delete(id);
        else rerollSelection.add(id);
        rollFeedback='';
        renderBattle();
        return;
      }
      case 'reroll': {
        if(state.phase!=='battle' || !state.orders || !rerollSelection.size)return;
        const before=E.preview(state);
        const chosen=[...rerollSelection];
        for(const d of state.hand){
          const keep=!rerollSelection.has(d.id);
          if(d.held!==keep)E.act(state,{type:'hold',id:d.id});
        }
        if(!action({type:'reroll'}))return;
        const after=E.preview(state);
        rerollSelection.clear();
        rollFeedback=`Damage ${before.attack} → ${after.attack} · ${state.orders} ${state.depth===0?(state.orders===1?'reroll':'rerolls'):(state.orders===1?'order':'orders')} left`;
        render();
        for(const die of document.querySelectorAll('.die'))if(chosen.includes(die.dataset.id))die.classList.add('settle');
        return;
      }
      case 'commit': {
        const scene=structuredClone(state);
        if(!action({type:'commit'}))return;
        rerollSelection.clear();rollFeedback='';
        if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)break;
        playback=true;root.setAttribute('aria-busy','true');
        scene.last=state.last;
        M.render(canvas,scene,{overview:false});
        document.querySelector('[data-act="commit"]').textContent=state.phase==='camp'?'Taking '+state.route.name+'…':'Exchanging fire…';
        setTimeout(()=>{playback=false;root.removeAttribute('aria-busy');render();},950);
        return;
      }
      case 'event': if (!action({type:'event',id}))return;break;
      case 'leave': if (!action({type:'leave'}))return;break;
      case 'rest': if (!action({type:'rest'}))return;tell('Squad treated.');break;
      case 'actor': if (!action({type:'actor',index:Number(value)}))return;rollFeedback='';break;
      case 'equip': if (!action({type:'equip',id}))return;closePanel();tell('Loadout updated.');break;
      case 'issue': if (!action({type:'issue',kind:id}))return;closePanel();tell('Item issued to '+nameOf(activeUnit().id)+'.');break;
      case 'slot': {
        inspectedMember=Number(value);
        if(E.hasShop(state)){openPanel('outfit',id);return;}
        if(state.phase==='battle'){
          if(inspectedMember===state.actor)openPanel('loadout',id);
          else openPanel('outfit',id);
        }
        else openPanel('outfit',id);
        return;
      }
      case 'loadout': openPanel('loadout');return;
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
      case 'reward': {
        const index=rewardMember??state.actor, grant=introReward(E.rewards(state,index));
        if(grant) {
          if(!E.act(state,{type:'reward',id,index}))return;
          E.act(state,{type:'leave'});
          selectedRoute=null;save();render();tell(grant.name+' equipped.');return;
        }
        if(!action({type:'reward',id,index}))return;
        break;
      }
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
  const mutations = new Set(['reward','select-reroll','slot','outfit','train-skill','deploy','restore','enter','hold','reroll','commit','event','leave','rest','actor','equip','issue','buy','upgrade','copyDie','stow','restoreDie']);
  sheet.addEventListener('change',event=>{
    if(event.target.id!=='bringEarnedGear' || modal?.type!=='setup' || modal.detail.step!=='review') return;
    modal.detail.bringEarnedGear=event.target.checked;
    $('#startingBagSummary').textContent=startingBag(draftedRun(0,modal.detail));
  });
  document.addEventListener('click',event=>{
    const target = event.target.closest?.('[data-act]');
    if (!target || target.disabled || playback) return;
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
