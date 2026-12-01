import { SQUADS, KIT, PERKS, SITES, JOBS, CARDS, REUSABLE } from './dicecontent.mjs';
import { LIMIT,newExpedition,defenders,jobAt,kitSlots,battleLimits,transport,pickSite,pack,deploy,buy,nextDay } from './dicegame.mjs';
import { readRun,saveRun,runIds,backup,restore,RUN_PREFIX } from './dicesave.mjs';
import { settleOrders,commandOptions,issueOrder } from './diceorders.mjs';
import { icon } from './icons.mjs';
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(key,body,cls='',attrs='')=>'<button type="button" data-dx="'+key+'" class="'+cls+'" '+attrs+'>'+body+'</button>';
const primary=(key,body)=>button(key,body,'dxPrimary');
const quiet=(key,body)=>button(key,body,'dxQuiet');
const unit=(n,one,many)=>n+' '+(n===1?one:many);
const truck='<svg viewBox="0 0 56 36" fill="none" aria-hidden="true"><path fill="currentColor" d="M3 8h30v18H3zm33 3h10l8 10v5H36z"/><path fill="#d5d8bd" d="M39 13h5l5 7H39z"/><path stroke="currentColor" stroke-width="3" d="M2 27h52"/><g fill="#303d33" stroke="#dece9e" stroke-width="2"><circle cx="12" cy="28" r="5"/><circle cx="42" cy="28" r="5"/></g></svg>';
function art(id){
  if(id.startsWith('soldier-'))return '<span aria-hidden="true" class="dxArt dxActor mini-'+id.slice(8)+'"></span>';
  if(id.startsWith('item-'))return '<span aria-hidden="true" class="dxArt dxItem art-'+id.slice(5)+'"></span>';
  return '<span aria-hidden="true" class="dxArt dxIcon">'+(id==='truck'?truck:icon(id,33))+'</span>';
}
const dots={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};
function pipFace(n){return Array.from({length:9},(_,i)=>'<i class="'+(dots[n]?.includes(i)?'pip':'')+'"></i>').join('');}
function itemCard(id){
  const c=CARDS[id];return art(c.art)+'<span class="dxCardBody"><small>'+c.kind+(Object.hasOwn(KIT,id)?(REUSABLE.includes(id)?' · each roll':' · once'):'')+'</small><b>'+c.name+'</b><span>'+c.text+'</span></span>';
}
function navigate(mode){
  const u=new URL(location.href);if(mode)u.searchParams.set('mode',mode);else u.searchParams.delete('mode');location.href=u.href;
}
function memoryStore(){
  const m=new Map();return {get length(){return m.size;},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v))};
}
export function mountDice(){
  const app=document.querySelector('#app'),modal=document.querySelector('#modal');
  document.body.classList.add('onDice');app.className='dxRoot';modal.className='dxDialog';document.title='Foothold · Road to Raven Ridge';
  let store,warning='',saveWarning='',id=0,rev=0,s=null,home=true,busy=false,dialogKey='',swapId='';
  const useMemory=()=>{
    const fallback=memoryStore();
    if(store)try{
      for(let i=0;i<store.length;i++){
        const key=store.key(i);
        if(key?.startsWith(RUN_PREFIX))fallback.setItem(key,store.getItem(key));
      }
    }catch{}
    store=fallback;saveWarning='This browser cannot save progress. Choose Copy this run in the menu before leaving.';
  };
  try{store=window.localStorage;store.getItem(RUN_PREFIX+'active');}catch{useMemory();}
  function record(slot,state,version){
    try{return saveRun(store,slot,state,version);}catch(error){
      if(!['QuotaExceededError','SecurityError','NS_ERROR_DOM_QUOTA_REACHED'].includes(error.name))throw error;
      useMemory();
      return saveRun(store,slot,state,readRun(store,slot)?.rev||0);
    }
  }
  function resume(slot){
    const row=readRun(store,slot);if(!row)throw Error('This run could not be found.');
    s=row.s;rev=row.rev;id=slot;
  }
  function remember(){try{store.setItem(RUN_PREFIX+'active',String(id));}catch{}}
  const slots=()=>runIds(store);
  try{const active=Number(store.getItem(RUN_PREFIX+'active'));for(const i of [...new Set([active,...slots()])]){if(!i)continue;try{resume(i);break;}catch{warning='One saved run could not be read. Open Saved runs for the other slots.';}}}catch(e){warning=e.message;}
  function close(){if(modal.open)modal.close();dialogKey='';}
  function popup(key,title,body){
    dialogKey=key;modal.innerHTML='<div class="dxDialogTop"><h2>'+esc(title)+'</h2>'+quiet('close','Close')+'</div>'+body;
    if(!modal.open)modal.showModal();modal.scrollTop=0;
  }
  async function locked(fn){
    if(busy)return;busy=true;
    try{if(navigator.locks?.request)await navigator.locks.request('foothold.dice.journal',fn);else fn();}
    catch(e){warning=e.message;if(id)try{resume(id);}catch{}}
    finally{busy=false;render();}
  }
  function write(fn,settled=false){
    const prev=s.phase;
    return locked(()=>{
      const next=JSON.parse(JSON.stringify(s));fn(next);if(!settled)settleOrders(next);const nextRev=record(id,next,rev);rev=nextRev;s=next;warning='';
      if(prev!==s.phase)window.scrollTo(0,0);
    });
  }
  function start(state){
    return locked(()=>{settleOrders(state);const n=(slots()[0]||0)+1,version=record(n,state,0);s=state;id=n;rev=version;remember();home=false;warning='';window.scrollTo(0,0);});
  }
  function header(){
    return '<header class="dxHeader"><div>'+button('menu',icon('crest',24)+' FOOTHOLD','dxBrand','aria-label="Foothold menu"')+'<span class="dxHdrMode">Dice campaign</span></div>'+quiet('guide','How to play')+'</header>';
  }
  function homePage(){
    const live=s&&s.phase!=='end';
    return '<main class="dxHome"><div class="dxHomePhoto"><div class="dxHomeTitle"><span>WESTERN FRONT · 1944</span><h1>Road to<br>Raven Ridge</h1></div></div><div class="dxHomeBody"><p>Take two positions to open the road to Raven Ridge. Capture the ridge by day five.</p>'+
      '<div class="dxHomeDice" aria-hidden="true"><span class="dxDie">'+pipFace(3)+'</span><span class="dxDie">'+pipFace(4)+'</span><i>vs</i><span class="dxDie dxRed">'+pipFace(6)+'</span></div>'+
      '<p class="dxExample">Your squad rolls and fights automatically. You decide when a reward is worth risking troops or spending supplies.</p>'+
      button(live?'resume':'new',live?'Continue day '+s.day:'Start with 10 troops','dxPrimary titleLaunch')+
      '<div class="dxHomeLinks">'+(s?quiet('new','New run'):'')+quiet('runs','Saved runs')+quiet('legacy','Earlier campaigns')+'</div></div></main>';
  }
  function ledger(){
    return '<div class="dxLedger"><span><small>Day</small><b>'+s.day+' <em>/ '+LIMIT+'</em></b></span><span><small>Troops</small><b>'+s.troops+'</b></span><span><small>Supplies</small><b>'+s.supplies+'</b></span>'+button('company',icon('squad',16)+' Company'+(s.perks.length?' · '+s.perks.length:''),'dxOutline')+'</div>';
  }
  function objective(id){
    const t=SITES[id],pay=t.pay+(s.perks.includes('payday')?2:0)+(s.perks.includes(t.perk)?2:0);
    const prize=t.perk&&!s.perks.includes(t.perk)?'<span class="dxPrize">'+art(PERKS[t.perk].art)+'<span><b>Gain '+PERKS[t.perk].name+'</b><em>'+PERKS[t.perk].text+'</em></span></span>':
      '<span class="dxPrize">'+icon('flag',25)+'<span><b>'+(id==='ridge'?'Win the campaign · one attempt'+(s.ridgeGuard?'. One enemy 6 each roll.':''):'Gain 2 extra supplies')+'</b></span></span>';
    const rare=s.find&&id!=='ridge'?JOBS[s.find]:null;
    const extra=rare?'<span class="dxFind"><b>Legendary side mission · '+rare.reward+'</b><span>'+(s.ridgeGuard?'Reinforced. One enemy shows a 6 every roll. ':'')+rare.text+' Win to keep it.</span><em>'+PERKS[rare.perk].text+'</em></span>':'';
    return button('site-'+id,'<span class="dxSitePhoto" style="background-image:url(art/'+t.art+'.webp)"><b>'+t.name+'</b></span><span class="dxSiteInfo"><b>'+defenders(s,id)+' enemies</b><span>3–4 rolls'+(pay?' · '+pay+' supplies':'')+'</span></span>'+prize+extra,'dxSiteCard');
  }
  function orders(){
    const count=s.taken.length;
    return '<div class="dxHeading"><h1>Choose a position</h1><p>'+(count>=2?'Take Raven Ridge to win. '+(s.day<5?'If you take a detour, one more enemy will be there tomorrow.':'This is your last day.'):'Capture '+(2-count)+' more '+(count===1?'position':'positions')+' to open the road to Raven Ridge.')+'</p></div>'+
      '<div class="dxMissionCards">'+s.sites.filter(id=>s.day<LIMIT||!s.sites.includes('ridge')||id==='ridge').map(objective).join('')+'</div>';
  }
  function packPage(){
    const p=s.plan,t=SITES[p.site],limit=kitSlots(s,p.n),job=JOBS[jobAt(s)];
    const card=(id,kind,chosen)=>button(kind+'-'+id,itemCard(id)+(chosen?'<i class="dxCheck">✓</i>':''),'dxLoadCard '+(chosen?'equipped':''),'aria-pressed="'+chosen+'"');
    return '<div class="dxHeading">'+(s.day===LIMIT&&p.site==='ridge'?'':quiet('backOrders','‹ Positions'))+'<h1>'+t.name+'</h1><p>Beat '+defenders(s,p.site)+' enemies in '+battleLimits(p.site,p.n).rounds+' rolls. '+(p.site==='ridge'?'This is your only attempt. '+(s.ridgeGuard?'One defender shows a 6 every roll.':'Enemy dice show 2–6.'):s.find&&s.ridgeGuard?'One defender shows a 6 every roll.':'Each troop rolls one die.')+'</p></div>'+
      '<section class="dxPack"><div class="dxSection"><h2>Troops to send</h2><b>'+p.n+' of '+s.troops+'</b></div><div class="dxSizes">'+Array.from({length:Math.min(4,s.troops)-Math.min(2,s.troops)+1},(_,i)=>{const n=Math.min(2,s.troops)+i;return button('size-'+n,'<b>'+unit(n,'troop','troops')+'</b><small>'+battleLimits(p.site,n).rounds+' rolls</small><small>Up to '+battleLimits(p.site,n).red+' enemy dice</small><small>'+unit(kitSlots(s,n),'gear space','gear spaces')+'</small><small>'+(transport(n)?'2 supplies':'Free')+'</small>',n===p.n?'chosen':'','aria-pressed="'+(n===p.n)+'" '+(s.supplies<transport(n)+Number(p.job)?'disabled':''));}).join('')+'</div>'+
      '<div class="dxSection"><h2>Choose your squad</h2></div><div class="dxLoadGrid">'+s.hand.squads.map(k=>card(k,'squad',k===p.squad)).join('')+'</div>'+
      '<div class="dxSection"><h2>Pack equipment</h2><b>'+p.kit.length+' / '+limit+' spaces</b></div><div class="dxLoadGrid kitGrid">'+s.hand.kit.map(k=>card(k,'kit',p.kit.includes(k))).join('')+'</div>'+
      (s.wins.pair<3?button('pairs','<span><b>'+(p.trainPairs?'✓ Practice pairs':'Practice pairs')+'</b><em>Use pairs when they defeat just as many enemies. '+s.wins.pair+'/3 pair wins. Earn Teamwork at 3. Your first winning pair each roll then returns a die.</em></span>','dxShopCard','aria-pressed="'+Boolean(p.trainPairs)+'"'):'')+
      ((p.site!=='ridge'||p.job)?button('job',art(job.art)+'<span class="dxJobCheck">'+(p.job?'✓':'+')+'</span><span><small>Optional mission · 1 supply</small><b>'+job.name+'</b><span>'+job.text+' Capture the position for '+job.reward+'.'+(job.perk?' '+PERKS[job.perk].text:'')+'</span></span>','dxJob '+(p.job?'equipped':''),'aria-pressed="'+p.job+'" '+(!p.job&&s.supplies<1+transport(p.n)?'disabled':'')):'')+
      '<div class="dxLaunch">'+primary('deploy','Roll '+p.n+' troop dice'+(transport(p.n)+Number(p.job)?' · pay '+unit(transport(p.n)+Number(p.job),'supply','supplies'):''))+'</div></section>';
  }
  function dieRow(dice,enemy){
    return dice.filter(Boolean).map(n=>'<span class="dxDie '+(enemy?'dxRed':'')+'" role="img" aria-label="Die showing '+n+'">'+pipFace(n)+'</span>').join('')||(enemy?'<small>Wave cleared</small>':'<small>All dice spent</small>');
  }
  function battlePage(){
    const b=s.battle,t=SITES[s.plan.site],offers=commandOptions(s);
    const buttons=offers.map(o=>button('order-'+o.key,'<span><b>'+esc(o.title)+'</b><em>'+esc(o.detail)+'</em></span>','dxShopCard')).join('');
    const mission=offers.some(o=>o.key==='mission'),cache=offers.some(o=>o.key==='escort');
    return '<div class="dxBattleTitle"><div><small>Roll '+b.round+' of '+battleLimits(s.plan.site,s.plan.n).rounds+'</small><h1>'+t.name+'</h1></div>'+button('battleHelp','Battle log','dxQuiet')+'</div>'+
      '<section class="dxTable"><div class="dxOpp"><div class="dxSides"><h2>Enemy squad</h2><b>'+b.left+' left</b></div><div class="dxDiceRow">'+dieRow(b.enemy,true)+'</div></div>'+
      '<div class="dxOwn"><div class="dxSides"><h2>'+SQUADS[s.plan.squad].name+'</h2><b>'+unit(b.live,'troop','troops')+'</b></div><div class="dxDiceRow">'+dieRow(b.mine,false)+'</div></div></section>'+
      '<p class="dxHint" role="status">'+esc(warning||(cache?'Your squad cleared the first wave and found a supply cache. Who brings it home?':mission?'The side mission needs dice your squad can use to fight.':!b.enemy.some(Boolean)?'Your squad cleared this wave. Spend equipment to try for the side mission, or save it.':'Your squad has taken its guaranteed wins. Choose how to handle the remaining defenders.'))+'</p>'+
      (b.orderResult||b.note?'<div class="dxLast">'+esc(b.orderResult||b.note)+'</div>':'')+
      '<div class="dxShop">'+buttons+'</div>';
  }
  function reportPage(){
    const r=s.report,t=SITES[r.site],won=s.ending==='victory',ended=s.phase==='end';
    return '<div class="dxReportHero" style="background-image:url(art/'+t.art+'.webp)"><div><span>'+esc(t.name)+'</span><h1>'+(won?'Raven Ridge is yours':ended?(s.ending==='time'?'Out of days':s.ending==='ridge'?'The ridge held':'Company lost'):r.captured?'Position taken':'Squad returned')+'</h1></div></div>'+
      '<div class="dxReport"><p>'+esc(r.captured?'Your squad defeated all '+defenders(s,r.site)+' defenders.':r.reason)+'</p><strong>'+unit(r.loss,'troop','troops')+' lost'+(r.paid?' · +'+unit(r.paid,'supply','supplies'):'')+'</strong>'+
      (r.captured&&s.battle?.note?'<p><b>Last defender</b> · '+esc(s.battle.note)+'</p>':'')+
      (s.battle?.firedStars?'<p>Twin stars returned both matching dice for another fight.</p>':'')+
      (s.battle?.firedCompass?'<p>Lucky compass brought back a spent die after a reroll of 6.</p>':'')+
      (s.battle?.training?.length?'<div class="dxEarn"><h2>Earned in combat</h2>'+s.battle.training.map(k=>'<div class="dxRewardCard">'+itemCard(k)+'</div>').join('')+'</div>':'')+
      (s.battle?.orderResult?'<p>'+esc(s.battle.orderResult)+'</p>':'')+
      (s.battle?.recent?.length?'<details class="dxMiniNote"><summary>How the battle unfolded</summary><ol>'+s.battle.recent.slice().reverse().map(v=>'<li>'+esc(v)+'</li>').join('')+'</ol></details>':'')+
      (s.battle?.cacheOrder==='escort'&&!s.battle.orderResult?.includes('escorted')?'<p>One troop brought 2 supplies back to camp.</p>':'')+
      (r.earn.length?'<div class="dxEarn">'+r.earn.map(name=>{const k=Object.keys(PERKS).find(id=>PERKS[id].name===name);return k?'<div class="dxRewardCard">'+itemCard(k)+'</div>':'';}).join('')+'</div>':'')+
      (r.job?'<p>Side mission '+(r.job==='paid'?'paid out.':'ended without a payout.')+'</p>':'')+'</div>'+
      (ended?'<div class="dxHeading"><p>'+s.taken.length+' positions captured in '+s.day+' days · '+s.troops+' troops survived.</p></div>'+primary('new','Start another expedition')+quiet('menu','Main menu'):campShop());
  }
  function campShop(){
    const sh=s.shop;
    const offer=(key,title,text,cost,visual)=>button('buy-'+key,art(visual)+'<span><b>'+title+'</b><em>'+text+'</em></span><strong>'+cost+'<small>supplies</small></strong>','dxShopCard',s.supplies<cost?'disabled':'');
    const c=CARDS[sh.pool],p=PERKS[sh.perk];
    const purchase=sh.bought==='troops'?'3 replacements joined.':sh.bought==='pool'?c.name+' added to your pool and tomorrow’s hand.':sh.bought==='perk'?p.name+' joined for the rest of the run.':'';
    return '<div class="dxSection"><h2>Night camp</h2><b>'+s.supplies+' supplies</b></div>'+
      (purchase?'<p class="dxCampNote">'+esc(purchase)+'</p>':'<p class="dxSub">Make one purchase, or save your supplies.</p><div class="dxShop">'+offer('troops','3 replacement troops','Join your reserve now.',2,'soldier-rifle')+(c?offer('pool',c.name,'Add to your draw pool. '+c.text,2,c.art):'')+(p?offer('perk',p.name,'For this run. '+p.text,5,p.art):'')+'</div>')+
      primary('day','Continue to day '+(s.day+1));
  }
  function render(){
    app.innerHTML='<div class="dxShell">'+header()+(saveWarning?'<p class="dxWarn">'+esc(saveWarning)+'</p>':'')+((warning&&(home||s?.phase!=='battle'))?'<p class="dxWarn" role="status">'+esc(warning)+'</p>':'')+
      (home||!s?homePage():'<main class="dxMain">'+ledger()+(s.phase==='orders'?orders():s.phase==='pack'?packPage():s.phase==='battle'?battlePage():reportPage())+'</main>')+'</div>';
  }
  function company(){
    const k=s.perks,history=s.history.map(r=>'<li>Day '+r.day+' · '+esc(SITES[r.site].name)+' · '+(r.captured?'captured':'withdrew')+'</li>').join('');
    const training=(kind,perk)=>s.perks.includes(perk)?'':('<p>'+Math.min(3,s.wins[kind])+' / 3 wins using '+(kind==='pair'?'two dice':'one die')+' · earn <b>'+PERKS[perk].name+'</b>. '+PERKS[perk].text+'</p>');
    popup('company','Your company','<h3>For this run</h3>'+(k.length?k.map(id=>'<div class="dxListCard">'+itemCard(id)+'</div>').join(''):'<p>Capture a position or win three fights the same way to earn your first card.</p>')+training('single','steady')+training('pair','team')+
      '<details><summary>Cards in your draw pool · '+(s.decks.squads.length+s.decks.kit.length)+'</summary>'+[...s.decks.squads,...s.decks.kit].map(id=>'<div class="dxListCard">'+itemCard(id)+'</div>').join('')+'</details>'+(history?'<details><summary>Positions visited</summary><ul>'+history+'</ul></details>':'')+quiet('copy','Copy save'));
  }
  function menu(){
    popup('menu','Foothold',(!home?primary('home','Return to title'):'')+(s?quiet('copy','Copy this run'):'')+quiet('runs','Saved runs')+quiet('legacy','Earlier campaigns'));
  }
  function guide(){
    popup('guide','How to play','<ol><li><b>Choose ground.</b> Take two positions, then capture Raven Ridge by day five.</li><li><b>Send a squad.</b> Each troop rolls a die. Small patrols carry more gear and get an extra roll.</li><li><b>Watch the fight.</b> Your squad combines dice and uses renewable gear to beat defenders automatically. Higher wins. Each red die left when you roll again costs one troop unless protected.</li><li><b>Give an order.</b> You can trade a guaranteed win for a mission reward, spend equipment or supplies, risk a volunteer, or withdraw. Paid support and the volunteer share one call per battle.</li><li><b>Build your company.</b> Take positions for lasting cards. At night buy a new card or replacement troops with supplies.</li></ol>');
  }
  function runs(){
    const list=slots().map(n=>{try{const v=readRun(store,n).s;return button('resume-'+n,'<b>Expedition '+n+'</b><span>Day '+v.day+' · '+v.troops+' troops · '+(v.ending||v.taken.length+' positions')+'</span>','dxSaveRow');}catch{return '<p>Expedition '+n+' needs its backup.</p>';}}).join('');
    popup('runs','Saved runs',(list||'<p>Your first expedition will appear here.</p>')+quiet('paste','Paste a backup')+quiet('legacy','Earlier campaigns'));
  }
  function cmd(key){
    if(busy)return;
    const [a,k]=key.split('-');
    switch(a){
      case 'close':close();return;
      case 'menu':menu();return;
      case 'guide':guide();return;
      case 'legacy':navigate('company');return;
      case 'new':close();start(newExpedition(crypto.getRandomValues(new Uint32Array(1))[0],slots().length>0));return;
      case 'home':close();home=true;warning='';render();window.scrollTo(0,0);return;
      case 'runs':runs();return;
      case 'resume':close();try{resume(k?Number(k):id);remember();home=false;warning='';if(s.phase==='battle'||s.phase==='orders'&&s.day===LIMIT&&s.sites.includes('ridge'))write(()=>{});else render();window.scrollTo(0,0);}catch(e){warning=e.message;render();}return;
      case 'company':company();return;
      case 'copy':popup('copy','Copy save','<p>Keep this text in Notes to restore the run on another browser.</p><textarea readonly aria-label="Expedition backup"></textarea>');{const t=modal.querySelector('textarea');t.value=backup(s);t.select();navigator.clipboard?.writeText(t.value).catch(()=>{});}return;
      case 'paste':popup('paste','Restore a run','<textarea aria-label="Expedition backup"></textarea><p role="status"></p>'+primary('import','Open as a separate run'));return;
      case 'import':try{const value=restore(modal.querySelector('textarea').value);close();start(value);}catch(e){modal.querySelector('[role=status]').textContent=e.message;}return;
      case 'site':write(t=>pickSite(t,k));return;
      case 'backOrders':write(t=>pack(t,'back'));return;
      case 'size':write(t=>pack(t,'troops',Number(k)));return;
      case 'pairs':case 'squad':case 'job':write(t=>pack(t,a,k));return;
      case 'kit':
        if(!s.plan.kit.includes(k)&&s.plan.kit.length>=kitSlots(s,s.plan.n)){
          swapId=k;popup('swap','Pack '+KIT[k].name,'<p>Choose a card to leave at camp.</p>'+s.plan.kit.map(v=>button('swap-'+v,itemCard(v),'dxLoadCard')).join(''));return;
        }
        write(t=>pack(t,'kit',k));return;
      case 'swap':if(dialogKey==='swap'){close();write(t=>{pack(t,'kit',k);pack(t,'kit',swapId);});}return;
      case 'deploy':write(deploy);return;
      case 'order':write(t=>issueOrder(t,key.slice(6)),true);return;
      case 'battleHelp':popup('hand','Your squad cards','<p>Binoculars, Service rifle and Change of plan refresh each roll. Other equipment can be used once per battle.</p>'+[s.plan.squad,...s.plan.kit].map(id=>'<div class="dxListCard">'+itemCard(id)+'</div>').join('')+'<h3>Recent actions</h3><ul>'+s.battle.recent.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>');return;
      case 'buy':write(t=>buy(t,k));return;
      case 'day':write(nextDay);return;
    }
  }
  function clicked(e){const b=e.target.closest('button[data-dx]');if(b&&!b.disabled)cmd(b.dataset.dx);}
  app.addEventListener('click',clicked);modal.addEventListener('click',clicked);
  window.addEventListener('storage',e=>{if(!e.key?.startsWith(RUN_PREFIX)||!id||e.key.endsWith('active'))return;try{const row=readRun(store,id);if(row&&row.rev>rev){close();resume(id);render();}}catch(err){warning=err.message;render();}});
  render();
}
