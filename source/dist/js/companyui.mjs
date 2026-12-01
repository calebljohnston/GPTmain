import { crossingTrack, crossingPanel, crossingHint, crossingReport } from './crossingview.mjs';
import { ROADS, routeSite, atRoadFork, chooseRoad, roadSupport, useRoadSupport } from './companyroute.mjs';
import { troopCount, lossForecast, enemyWarning, playExplanation, explainEffects } from './companyhand.mjs';
import { LEADERS, PERSONAL_GEAR, STAFF_RULES, leaderFor, casualtyForecast, gearToLeader } from './companycrew.mjs';
import { COMPANY_RULES as R, COMPANY_CARDS as C, COMPANY_STARTS, newCompany, companyEnemy, companyUpcoming, attackIntent, companyPreview, previewEquipment, playCompanyCard, rethinkLead, companyReward, companyCopy, companyCardText } from './company.mjs';
import { COMPANY_PREFIX, readCompany, writeCompany, companySlots, addCompany, companyBackup, companyImport } from './companysave.mjs';
import { icon } from './icons.mjs';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const label=(text)=>'<span class="ccLabel">'+text+'</span>';
const btn=(a,t,style='')=>'<button type="button" class="ccBtn '+style+'" data-command="'+a+'">'+t+'</button>';
const tag=(id)=>C[id].family.toLowerCase();
function memoryStore(){
  const entries=new Map();
  return {get length(){return entries.size;},key:i=>[...entries.keys()][i],getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,String(v))};
}
export function mountCompany(){
  const app=document.querySelector('#app'),dialog=document.querySelector('#modal');
  app.className='companyRoot';dialog.classList.add('ccDialog');document.body.classList.add('onCompany');
  document.title='Foothold · Company Run';
  let lastTouch=null,practice=null,practiceReturn='title';
  let store,notice='',slots=[],id=0,revision=0,s=null,page='title',busy=false,kind='',temporary=false;
  try{store=window.localStorage;slots=companySlots(store);}catch{store=memoryStore();temporary=true;notice='Browser saving is unavailable. Use Copy Save before closing.';}
  const best=()=>slots.reduce((v,x)=>Math.max(v,x.s?.cleared||0,x.s?.record||0),0);
  const rec=()=>slots.find(x=>x.id===id&&x.s)||slots.find(x=>x.s);
  function remember(){try{store.setItem(COMPANY_PREFIX+'active',String(id));}catch{}}
  function refreshList(){slots=companySlots(store);}
  function openSlot(n){
    const loaded=readCompany(store,n);if(!loaded)throw Error('This company could not be opened.');
    id=n;s=loaded.s;revision=loaded.revision;if(loaded.damaged)notice='Recovered the last readable order. Copy Save for a backup.';
    remember();
  }
  if(slots.some(x=>x.s)){
    const prior=Number(store.getItem(COMPANY_PREFIX+'active'));
    openSlot((slots.find(x=>x.id===prior&&x.s)||slots.find(x=>x.s)).id);
  }else if(slots.length)notice='A saved company needs a backup. It is listed under Saved companies.';
  const lock=fn=>navigator.locks?.request?navigator.locks.request('foothold-company-journal',fn):Promise.resolve().then(fn);
  function useTemporary(){
    if(temporary)return;
    const temp=memoryStore();
    if(s&&id){writeCompany(temp,id,s,0);revision=1;}
    store=temp;temporary=true;notice='Browser saving is unavailable. Use Copy Save before closing.';
  }
  function storageError(e){return ['QuotaExceededError','SecurityError','InvalidStateError'].includes(e.name);}
  async function committed(fn){
    if(busy)return;busy=true;
    try{await lock(()=>{try{fn();}catch(e){if(!storageError(e))throw e;useTemporary();fn();}refreshList();});}
    catch(e){notice=e.message;if(id){try{openSlot(id);}catch{}}}
    finally{busy=false;render();}
  }
  function create(state){
    state.record=Math.max(best(),state.record||0);
    const slot=addCompany(store,state);({id,revision,s}=slot);remember();page='run';
  }
  function newRun(kit){
    const unlocked=COMPANY_STARTS.find(k=>k.id===kit&&best()>=k.at);if(!unlocked)return;
    close();committed(()=>{const seed=crypto.getRandomValues(new Uint32Array(1))[0];create(newCompany(seed,kit,!slots.some(x=>x.s)));});
  }
  function advance(fn){
    return committed(()=>{const next=companyCopy(s);fn(next);const n=writeCompany(store,id,next,revision);s=next;revision=n;});
  }
  function close(){if(dialog.open)dialog.close();kind='';}
  function popup(key,title,body){
    kind=key;dialog.innerHTML='<div class="ccDialogHead"><h2>'+title+'</h2>'+btn('close','Close')+'</div>'+body;
    if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
  }
  const slotName=n=>'Company '+pad(n);
  function startChoice(){
    if(best()<3){newRun('line');return;}
    popup('new','Enlist a company','<p>Your earlier companies stay in Saved companies.</p>'+COMPANY_STARTS.filter(k=>best()>=k.at).map(k=>btn('kit-'+k.id,'<b>'+k.name+'</b><small>'+(k.card?'Starts with '+C[k.card].name+' in hand.':'Six issue cards and 16 troops.')+'</small>','ccRow')).join(''));
  }
  function stakes(state){
    return state.phase==='lost'?'Lost in sector '+state.sector:state.troops+' troops · '+(state.phase==='draft'?'sector '+state.cleared+' cleared':'sector '+state.sector+', hand '+state.round);
  }
  function header(t){
    const help=page==='run'&&s?.phase==='fight'||page==='practice'&&practice?.phase==='fight'&&practice.round===1?'Explain hand':page==='run'&&s?.phase==='draft'?'Explain choices':'How to play';
    return '<header class="ccHeader"><button class="ccBrand" data-command="menu">'+icon('crest',23)+' FOOTHOLD</button>'+(page==='run'&&s&&supportAction(s)||'<span>'+t+'</span>')+btn('guide',help)+'</header>';
  }
  function title(){
    const recent=rec(),live=recent?.s.phase!=='lost'&&!!recent;
    return '<div class="ccShell ccHome">'+header('Company Run')+'<main class="ccHomeMain"><div class="ccKicker">WESTERN FRONT &nbsp; / &nbsp; 1944</div><h1>Company Run</h1><p class="ccLead">Reach Raven Ridge in four crossings. You start with 16 troops. Keep at least one alive to push on.</p>'+
      '<div class="ccRecord">'+label('SERVICE RECORD')+'<b>'+best()+' '+(best()===1?'sector':'sectors')+' cleared</b></div>'+
      '<div class="ccHomeActions">'+btn(live?'resume':'new',live?'Continue '+slotName(recent.id):'Start a new company','ccPrimary titleLaunch')+
      btn('practice','Practice one round')+(live?btn('new','Start a new company'):'')+btn('saves','Saved companies'+(slots.length?' · '+slots.length:''))+
      '</div><div class="ccHomeFoot">'+btn('dice','Dice campaign')+btn('legacy','Iron Vale campaigns')+btn('paste','Paste Save')+'</div></main></div>';
  }
  function ribbon(state){
    const wallet=state.phase==='draft'?'<span class="ccWallet">'+state.scrip+' credits</span>':'';
    const button=page==='practice'?btn('exitPractice','Exit practice'):btn('deck',state.staff?.roster.length?'Crew &amp; deck':'Deck');
    return '<div class="ccLedger ccSimpleLedger"><strong class="ccTroopsLeft">'+state.troops+' <span>troops left</span></strong>'+(state.route?crossingTrack(state):'')+wallet+button+'</div>';
  }
  function terms(t){return String(t).replace(/\bGrit\b/g,'counter power').replace(/\bscrip\b/g,'credits').replace(/\bcover\b/gi,'block');}
  function cardRule(id,lv){return terms(companyCardText(id,lv)).replace(/Protect (\d+)/gi,'Block $1 damage').replace(/Deal (\d+)\./g,'Deal $1 damage.');}
  function effect(f,id){
    const bits=[];
    if(f.damage||f.raw){
      const factors=f.critical||f.repeat||f.armor;
      const hit=f.base+(f.mult>1?'×'+f.mult:'')+(f.armor?'−'+f.armor:'');
      const formula=f.times>1?(f.armor?'('+hit+')':hit)+'×'+f.times:hit;
      bits.push((f.critical?'Crit ':'')+f.damage+' damage'+(factors?' ('+formula+')':''));
    }
    if(f.guard)bits.push('Protect '+f.guard);
    if(f.mark)bits.push('Mark for crit');
    if(f.carry)bits.push('Bank '+f.carry+' cover');
    if(f.grit)bits.push('+'+f.grit+' Grit');
    if(f.echo)bits.push('Repeat next');
    if(f.ammoSpent)bits.push('−'+f.ammoSpent+' ammo');
    if(f.ammoGain)bits.push('+'+f.ammoGain+' ammo');
    return terms(bits.join(' · '));
  }
  function handCard(state,id,used=false){
    const c=C[id];
    if(used){
      const result=[state.used.damage?'Dealt '+state.used.damage+' damage':'',state.used.block?'Added '+state.used.block+' block':''].filter(Boolean).join(' · ');
      const reversible=!!state.beforeLead;
      return '<button type="button" '+(reversible?'data-command="rethink"':'disabled')+' class="ccCard ccUsed"><span class="ccPlayedCheck" aria-hidden="true">✓</span><span class="ccCardBody"><b>'+c.name+'</b><span>'+esc((result||'Played this round')+(reversible?' · Change card':''))+'</span></span></button>';
    }
    const read=playExplanation(state,id);
    const detail=[read.cost,read.note].filter(Boolean).join(' · ');
    return '<button type="button" data-card="'+id+'" class="ccCard '+tag(id)+'"><span class="ccSuit" aria-hidden="true">'+c.symbol+'</span><span class="ccCardBody"><b>'+c.name+'</b><span>'+read.action+'</span></span>'+(detail?'<span class="ccCardFoot '+read.tone+'">'+detail+'</span>':'')+'</button>';
  }
  function roundRecap(state){
    if(!state.lastHand||state.round<2)return '';
    const previous=state.lastHand.match(/^Hand (\d+) · (All troops safe|\d+ lost)/);
    if(!previous)return '';
    const lost=Number.parseInt(previous[2],10)||0;
    return lost?'Last round cost '+troopCount(lost)+'.':'All troops survived last round.';
  }
  function fight(state){
    const enemy=companyEnemy(state),cards=state.hand.map(k=>handCard(state,k));
    if(state.used)cards.splice(state.used.index,0,handCard(state,state.used.id,true));
    const first=state.orders===2;
    const shared=[];
    if(state.mark)shared.push('Your next strike hits harder.');
    if(state.echo)shared.push(state.hand.some(k=>k==='repeat'||k==='ace')?'Your next non-relay card plays twice.':'Your next card plays twice.');
    const roundCopy=shared.length?shared.join(' '):first?(roundRecap(state)||'Play two cards. The enemy stays hurt between rounds.'):'Your other card stays if the fight continues.';
    if(state.route){
      const heading=first?'Choose your opening':'Choose your finish';
      const handHead='<div class="ccHandHead"><h2>'+heading+'</h2><span class="ccPips">'+(first?'1 of 2':'2 of 2')+'</span></div>'+
        '<p class="ccHandMeta" role="status">'+crossingHint(state)+'</p>';
      return crossingPanel(state)+handHead+'<div class="ccHand">'+cards.join('')+'</div>';
    }
    const goal='Deal '+state.enemy.hp+' more damage to win';
    return '<section class="ccEnemy"><div class="ccEnemyTop">'+label(enemy.name)+'</div><h2>'+goal+'</h2><div class="ccMeter" aria-hidden="true"><i style="width:'+100*state.enemy.hp/state.enemy.max+'%"></i></div>'+
      '<p class="ccThreat" role="status">'+enemyWarning(state)+'</p></section>'+
      '<div class="ccHandHead"><h2>'+(first?'Play your first card':'Play your last card')+'</h2><span class="ccPips" aria-label="'+state.orders+(state.orders===1?' play':' plays')+' left">'+(first?'● ●':'○ ●')+'</span></div><p class="ccHandMeta" role="status">'+roundCopy+'</p>'+
      '<div class="ccHand">'+cards.join('')+'</div>';
  }
  function forkOptions(){
    const destination=routeSite(s.sector).destination;
    return '<div class="ccHandHead"><h2>Which position will you take?</h2></div>'+
      '<p class="ccSub">Secure either site. Use its support once before you clear '+destination+'.</p>'+
      '<div class="roadChoices">'+Object.entries(ROADS).map(([key,road])=>{
        const next=companyUpcoming(s,key),name=routeSite(s.sector+1,key).name;
        return '<button class="roadChoice '+key+'" data-command="road-'+key+'"><span class="roadStamp">'+icon(road.icon,26)+'</span><span class="roadCopy"><b>'+name+'</b><strong>'+road.benefit+'</strong><small>'+next.name+' · '+next.hp+' health · '+(next.armor?next.armor+' armor':'no armor')+' · attacks for '+next.attack+'</small></span></button>';
      }).join('')+'</div>';
  }
  function supportAction(state){
    const support=roadSupport(state);
    if(!support?.enabled)return '';
    const road=ROADS[state.route.road];
    return '<button type="button" class="ccBtn roadCall" data-command="support">'+icon(road.icon,15)+support.label+'</button>';
  }
  function draft(){
    const n=Math.min(R.recruits,R.capacity-s.troops),next=companyUpcoming(s);
    const isPosting=s.offers.some(o=>Object.hasOwn(LEADERS,o.id)),isGear=s.offers.some(o=>Object.hasOwn(PERSONAL_GEAR,o.id));
    const heading=isPosting?'Leader or more troops?':isGear?'Gear or more troops?':'Card or more troops?';
    const instructions=isPosting?'A leader adds a special card to your next hand.':isGear?'Equipment improves one leader’s special card.':'Your chosen card starts in the next hand.';
    const milestone=COMPANY_STARTS.find(k=>k.at===s.cleared&&k.at>(s.record||0));
    const report=s.route?.result?crossingReport(s):null;
    const headline=report?'<section class="ccReport crossReport"><h1>'+report.title+'</h1><p class="crossCause">'+report.cause+'</p><strong>'+report.gain+'</strong>'+(report.support?'<p class="roadEarned">'+report.support+'</p>':'')+(report.training?'<p>'+report.training+'</p>':'')+(s.record&&s.cleared===s.record+1?'<p>New best · '+s.cleared+' crossings.</p>':'')+(milestone?'<p>'+milestone.name+' unlocked.</p>':'')+'</section>':'<section class="ccReport"><h1>Sector '+s.cleared+' cleared</h1><p>'+(s.lossHere?troopCount(s.lossHere)+' lost in this fight.':'Every troop made it through.')+(milestone?' '+milestone.name+' unlocked.':'')+'</p></section>';
    if(atRoadFork(s)&&!s.route.road)return headline+forkOptions();
    const change=atRoadFork(s)?btn('roads','Change road','roadChange'):'';
    return headline+'<div class="ccHandHead"><h2>'+heading+'</h2>'+change+'</div><p class="ccSub"><span class="ccCampHelp">'+instructions+'<br></span>Next: '+(s.route?routeSite(s.sector+1,s.route.road).name+' · ':'')+next.name+' attacks for '+next.attack+'.</p><div class="ccHand">'+s.offers.map(o=>{
        if(o.id==='recruits')return '<button class="ccChoice ccRecruit" data-reward="recruits"><b>'+(n?'Call in '+n+' troops':'Bank the allowance')+'</b><span>Also gain 1 credit.</span></button>';
        if(Object.hasOwn(LEADERS,o.id)){
          const l=LEADERS[o.id];return '<button class="ccChoice ccOfficer" data-reward="'+o.id+'">'+label('Leader · '+l.role)+'<b>'+l.name+'</b><span>'+l.pitch+'</span></button>';
        }
        if(Object.hasOwn(PERSONAL_GEAR,o.id)){
          const g=PERSONAL_GEAR[o.id],solo=s.staff.roster.length===1?LEADERS[s.staff.roster[0].id].short:'Choose wearer';
          
          return '<button class="ccChoice ccGear" data-reward="'+o.id+'">'+label(g.kind+' · '+solo)+'<b>'+g.name+'</b><span>'+g.pitch+'</span></button>';
        }
        const c=C[o.id],lv=(s.levels[o.id]||0)+1,extra=Math.min(2,R.capacity-s.troops);
        return '<button class="ccChoice '+tag(o.id)+'" data-reward="'+o.id+'" '+(s.scrip<o.cost?'disabled':'')+'>'+label(c.rarity+' · '+(o.cost?o.cost+' credits':'Free')+(lv>1?' · Level '+lv:''))+'<b>'+c.name+(o.cost&&extra?' <em>+'+extra+' troops</em>':'')+'</b><span>'+cardRule(o.id,lv)+'</span></button>';
      }).join('')+'</div>';
  }
  function lost(){
    const next=COMPANY_STARTS.find(k=>k.at>best());
    return '<section class="ccReport ccEnd">'+label('FINAL MUSTER')+'<h1>Company lost</h1><p>'+slotName(id)+' reached '+(s.route?routeSite(s.sector,s.route.road).name+' (sector '+s.sector+')':'sector '+s.sector)+' before the last troops fell to '+companyEnemy(s).name+'.'+(s.record?' Previous best: '+s.record+' clears.':'')+'</p></section>'+
      '<div class="ccEndStats"><div>'+label('CLEARED')+'<b>'+s.cleared+' sectors</b></div><div>'+label('SERVICE RECORD')+'<b>'+best()+' sectors</b></div><div>'+label('CRITICALS')+'<b>'+s.criticalHits+'</b></div><div>'+label('LOSSES BLOCKED')+'<b>'+s.blocked+'</b></div></div><p class="ccSub">'+(next?'Clear '+next.at+' sectors to unlock '+next.name+'.':'All three starting companies unlocked.')+'</p>'+btn('new','Enlist a new company','ccPrimary')+btn('saves','Saved companies');
  }
  function render(){
    if(page==='practice'){
      const ended=practice.phase!=='fight'||practice.round>1;
      app.innerHTML='<div class="ccShell">'+header('Practice round')+'<main class="ccMain">'+ribbon(practice)+(ended?practiceResult():fight(practice))+'</main></div>';
    }else{
      const section=s?'Sector '+s.sector+(s.phase==='fight'?' · Round '+s.round:''):'';
      app.innerHTML=page==='title'||!s?title():'<div class="ccShell">'+header(section)+'<main class="ccMain">'+ribbon(s)+(s.phase==='fight'?fight(s):s.phase==='draft'?draft():lost())+'</main></div>';
    }
    if(notice){const p=document.createElement('p');p.className='ccNotice';p.setAttribute('role','status');p.textContent=notice;app.prepend(p);}
  }
  function list(){
    refreshList();
    popup('saves','Saved companies',(slots.length?slots.map(v=>v.s?btn('slot-'+v.id,'<b>'+slotName(v.id)+'</b><small>'+stakes(v.s)+' · '+v.s.cleared+' cleared</small>','ccRow'):'<p>'+slotName(v.id)+' · Backup needed</p>').join(''):'<p>Your first company appears here after enlistment.</p>')+'<div class="ccDialogActions">'+(s?btn('copy','Copy Save · '+slotName(id)):'')+btn('paste','Paste Save')+'</div>');
  }
  function disclosure(title,body){
    return '<details class="ccExplain"><summary>'+title+'</summary>'+body+'</details>';
  }
  function guide(){
    const state=page==='practice'?practice:page==='run'?s:null;
    const inFight=state?.phase==='fight'&&!(page==='practice'&&state.round>1);
    const basic=(!state||state.route)?'<p>Reach Raven Ridge in four crossings. Each crossing has two exits. When your troops reach zero the run ends.</p><ol class="ccHow"><li><b>Break through.</b> Reduce enemy health to zero to cross immediately. The next enemy starts marked for a critical strike.</li><li><b>Escort the convoy.</b> Block the listed damage before the convoy departs. Only damage you actually stop counts. The survivors join you. At full strength each extra seat brings one credit.</li><li><b>Choose two cards.</b> The enemy attacks after the second. Each unblocked damage can cost a troop. You can change the first card until the attack or a crossing resolves. If one card remains, you carry it forward.</li><li><b>Reach the ridge.</b> Every fourth crossing trains strikes or block for the rest of this run, up to three of each.</li></ol>':'<p>Clear as many sectors as you can. You lose the run when your last troop falls.</p><ol class="ccHow"><li><b>Play two cards.</b> Each hit reduces the enemy’s health. At zero health you win immediately.</li><li><b>Block to save troops.</b> A surviving enemy attacks after your second card. Each unblocked damage costs one troop, unless your medic saves them.</li><li><b>Keep going.</b> Keep the card you didn’t play and draw two. After a win, choose an upgrade or more troops.</li></ol>';
    let here='';
    if(inFight){
      const forecast=lossForecast(state);
      const breakdown='The enemy attacks for '+attackIntent(state)+'. Your cards block '+forecast.blocked+'.'+(forecast.saved?' Ward saves '+troopCount(forecast.saved)+'.':'')+' You would lose '+troopCount(forecast.loss)+'.';
      here=(state.route?'<p>Deal <b>'+state.enemy.hp+' damage</b> to break through.'+(state.round<=state.route.window?' Or block <b>'+(state.route.goal-state.route.progress)+' more</b> by the end of round '+state.route.window+' to escort the convoy.':' The convoy has departed.')+'</p>':'<p>Deal <b>'+state.enemy.hp+' damage</b> to defeat '+companyEnemy(state).name+'. You have '+state.orders+' '+(state.orders===1?'play':'plays')+' left this round.</p>')+
        disclosure('What happens if the enemy survives?','<p>'+breakdown+'</p>')+state.hand.map(k=>{
        const f=companyPreview(state,k),owner=leaderFor(state,k),worn=PERSONAL_GEAR[owner?.gear];
        const bonus=f.bonuses.length?'<p>'+esc(terms(f.bonuses.join(' · ')))+'</p>':'';
        const ownerText=owner?'<p>'+LEADERS[owner.id].name+(worn?' carries '+worn.name: ' leads this card')+'.</p>':'';
        return disclosure(C[k].name+' · '+C[k].family,'<p>'+explainEffects(state,k)+'</p>'+ownerText+bonus);
      }).join('');
    }
    const isCamp=state?.phase==='draft'&&page==='run';
    if(isCamp){
      if(atRoadFork(state)&&!state.route.road){
        popup('guide','Choose a position','<p>Either road advances one crossing. The relay faces armor and lets you mark a later enemy. The hospital faces more enemy health and can send replacements. Secure your choice by breakthrough or convoy. You can change roads until you pick a camp reward.</p>');
        return;
      }
      const next=companyUpcoming(state);
      here='<p>Choose one reward before fighting '+next.name+'. You have '+troopCount(state.troops)+' and '+state.scrip+' credits.</p>'+state.offers.map(o=>{
        const id=o.id;
        if(id==='recruits')return disclosure('Replacement troops','<p>Gain '+troopCount(Math.min(R.recruits,R.capacity-state.troops))+' and one credit. Your company can hold '+R.capacity+' troops.</p>');
        if(Object.hasOwn(LEADERS,id)){
          const l=LEADERS[id];return disclosure(l.name,'<p>'+terms(l.ability)+'</p><p>Starts next fight with '+C[l.signature].name+'. '+cardRule(l.signature,1)+'</p>');
        }
        if(Object.hasOwn(PERSONAL_GEAR,id)){
          const g=PERSONAL_GEAR[id];return disclosure(g.name,'<p>'+terms(g.rule)+'</p><p>The wearer’s special card starts in your next hand.</p>');
        }
        const c=C[id];return disclosure(c.name,'<p>'+cardRule(id,(state.levels[id]||0)+1)+'</p><p>'+(o.cost?'Costs '+o.cost+' credits and brings up to two troops.':'Free.')+'</p>');
      }).join('');
    }
    const glossary=disclosure('Card terms','<dl class="ccTerms"><dt>Strike and mark</dt><dd>A strike is a card that can score a critical. A mark doubles its damage, or triples Night Raiders. The card already shows the boosted total.</dd><dt>Block</dt><dd>Each point stops one enemy damage this round. Banked block applies next round in the same fight.</dd><dt>Counter power (Grit)</dt><dd>Blocking enemy damage stores up to eight bonus damage. Counterstroke or Reprisal spends it all.</dd><dt>Repeat</dt><dd>The next card plays twice, unless it is Signal Relay or The Pathfinder. You spend one play and pay its ammo cost once.</dd><dt>Armor</dt><dd>Reduces damage from each hit. The number on your card includes armor.</dd></dl>');
    const camp=disclosure('Upgrades and resources','<p>Credits pay for cards at camp. Clear a sector for one credit, or two if no troops fell. Replacements add up to four troops and one credit.</p><p>Ammo powers bonus effects on certain cards. Carry up to three rounds and receive one per sector, plus one with Pike. Empty weapons still work.</p><p>A leader adds a company ability and a special card. Play that card three or six times to improve it. Personal gear improves only its wearer’s card. You can reassign gear at camp through Crew &amp; deck.</p>');
    const record=disclosure('What carries over?','<p>Your best sector count unlocks new starters at three and six clears. Troops, crew and gear belong to that particular company. Saved companies and Notes backups let you resume it.</p>');
    popup('guide',inFight?'Explain this hand':isCamp?'Explain these choices':'How to play', (inFight||isCamp?here+disclosure('How a round works',basic):basic)+glossary+camp+record+(page==='practice'?'':btn('practice','Practice one round','ccRow')));
  }
  function startPractice(){
    if(page!=='practice')practiceReturn=page;
    close();practice=newCompany(1,'line',true);page='practice';render();
  }
  function exitPractice(){close();page=practiceReturn;practice=null;render();}
  function practiceResult(){
    const won=practice.phase==='draft',fallen=R.start-practice.troops;
    const report=won&&practice.route?.result?crossingReport(practice):null;
    const result=report?report.title:won?'You cleared the sector':fallen?'The enemy hit back':'You blocked the attack';
    const message=report?report.cause+' '+report.gain+(practice.route.result.kept?' You carry '+C[practice.route.result.kept].name+' into the next fight.':''):won?'You dealt all 10 damage before the enemy could attack. All 16 troops survived.':
      (fallen?'You lost '+troopCount(fallen)+'. ':'All 16 troops survived. ')+'The enemy has '+practice.enemy.hp+' health left. In a run, you would keep '+C[practice.held].name+' and draw two cards.';
    const back=practiceReturn==='run'?'Return to my company':rec()?.s&&rec().s.phase!=='lost'?'Continue my company':'Start a company';
    return '<section class="ccPracticeEnd"><h1>'+result+'</h1><p>'+message+'</p>'+btn('finishPractice',back,'ccPrimary')+btn('practice','Try another pair')+'</section>';
  }
  function staffView(){
    if(!s.staff?.roster.length)return '';
    const team=s.staff.roster.map(p=>{
      const l=LEADERS[p.id],lv=s.levels[l.signature],next=lv<3?' · '+(lv*STAFF_RULES.promotion-p.uses)+' plays to promote':' · fully promoted';
      const worn=PERSONAL_GEAR[p.gear];
      return '<div class="ccEntry ccOfficerEntry">'+label(l.role+' · '+(worn?worn.name:'No personal gear'))+'<b>'+l.name+'</b><small>'+terms(l.ability)+'</small><small>'+C[l.signature].name+' '+['','I','II','III'][lv]+next+'</small>'+(worn?'<small>'+terms(worn.rule)+'</small>':'')+'</div>';
    }).join('');
    const issue=s.phase==='draft'&&s.staff.gear.length?'<h3>Personal equipment</h3>'+s.staff.gear.map(g=>{
      const wearer=s.staff.roster.find(p=>p.gear===g);
      return btn('assign-'+g,'<b>'+PERSONAL_GEAR[g].name+'</b><small>'+(wearer?'With '+LEADERS[wearer.id].short:'In company stores')+' · Choose wearer</small>','ccRow');
    }).join(''):'';
    return '<h3>Your leaders</h3>'+team+issue;
  }
  function assign(gear,isReward){
    const g=PERSONAL_GEAR[gear];
    popup('assign','Issue '+g.name,'<p>'+terms(g.rule)+'</p><p>Choose a wearer. Each preview uses the next enemy and ammo issue.</p>'+s.staff.roster.map(p=>{
      const l=LEADERS[p.id],old=PERSONAL_GEAR[p.gear];
      const preview=previewEquipment(s,gear,p.id);
      const subtitle=C[l.signature].name+' · '+(preview.marked?'vs. mark · ':'')+effect(preview.fx,l.signature);
      const release=old&&p.gear!==gear?'<small>'+old.name+' returns to stores.</small>':'';
      return btn((isReward?'give-':'wear-')+gear+'-'+p.id,'<b>'+l.name+'</b><small>'+subtitle+'</small>'+release,'ccRow');
    }).join(''));
  }
  function deck(){
    popup('deck','Company deck',(s.route?'<p>'+s.route.assault+' breakthroughs · '+s.route.escort+' convoys escorted.<br>Run training: +'+s.route.drill+' strike damage, +'+s.route.screen+' block on defense cards.</p>':'')+staffView()+'<h3>Field cards</h3><p>Draw '+s.draw.length+' · Discard '+s.discard.length+' · Counter power '+s.grit+'/'+R.gritCap+(s.staff?' · Ammo '+s.staff.ammo+'/3':'')+' · Credits '+s.scrip+'</p>'+s.deck.map(k=>'<div class="ccEntry"><b>'+C[k].name+(s.levels[k]>1?' · Level '+s.levels[k]:'')+'</b><small>'+cardRule(k,s.levels[k])+'</small></div>').join('')+'<div class="ccDialogActions">'+btn('copy','Copy Save')+btn('menu','Main menu')+'</div>');
  }
  function copySave(){
    if(!s)return;
    const b=companyBackup(s,best());
    popup('copy','Copy Save','<p>Keep this company in Apple Notes. You can also select and copy the text below.</p><textarea id="ccBackup" aria-label="Company backup" readonly></textarea><p role="status" id="ccCopyStatus"></p>');
    const area=dialog.querySelector('textarea');area.value=b;area.select();
    try{if(!navigator.clipboard?.writeText)throw Error();navigator.clipboard.writeText(b).then(()=>{const p=dialog.querySelector('#ccCopyStatus');if(p)p.textContent='Copied. Paste into Notes.';}).catch(()=>{if(kind==='copy')area.select();});}catch{area.select();}
  }
  function pasteSave(){
    popup('paste','Paste Save','<p>Paste your backup from Notes to open it as a separate company.</p><textarea id="ccPaste" autocomplete="off" spellcheck="false" aria-label="Paste company backup"></textarea><p role="status" id="ccPasteError"></p>'+btn('import','Open saved company','ccPrimary'));dialog.querySelector('textarea').focus();
  }
  function command(k){
    if(k==='close'){close();return;}
    if(k==='roads'&&atRoadFork(s))return popup('roads','Roads ahead',forkOptions());
    if(k.startsWith('road-')&&atRoadFork(s)){
      close();
      return advance(t=>chooseRoad(t,k.slice(5)));
    }
    if(k==='support'&&page==='run'){
      const call=roadSupport(s);
      if(!call?.enabled)return;
      const name=routeSite(s.sector-routeSite(s.sector).index+1,s.route.road).name;
      popup('support',name,'<p>'+call.effect+'</p><p>This uses your one support call through '+routeSite(s.sector).destination+'. Both card plays stay available.</p>'+btn('useSupport',call.label,'ccPrimary')+btn('close','Hold for later'));
      return;
    }
    if(k==='useSupport'&&kind==='support'&&page==='run'){
      close();
      return advance(useRoadSupport);
    }
    if(k==='finishPractice'){
      if(practiceReturn==='run')return exitPractice();
      exitPractice();
      return rec()?.s&&rec().s.phase!=='lost'?command('resume'):startChoice();
    }
    if(k==='rethink'){
      if(page==='practice'&&practice.beforeLead){rethinkLead(practice);render();}
      else if(page==='run'&&s.beforeLead)return advance(rethinkLead);
      return;
    }
    if(k==='practice')return startPractice();if(k==='exitPractice')return exitPractice();
    if(k==='menu'){close();practice=null;page='title';refreshList();render();return;}
    if(k==='dice'){const u=new URL(location.href);u.searchParams.delete('mode');location.href=u.href;return;}
    if(k==='legacy'){const u=new URL(location.href);u.searchParams.set('mode','iron-vale');location.href=u.href;return;}
    if(k==='guide')return guide();if(k==='deck')return deck();if(k==='saves')return list();if(k==='new')return startChoice();
    if(k==='copy')return copySave();if(k==='paste')return pasteSave();
    if(k.startsWith('assign-'))return assign(k.slice(7),false);
    if(k.startsWith('give-')||k.startsWith('wear-')){
      const [mode,g,p]=k.split('-');close();
      if(mode==='give')return advance(t=>companyReward(t,g,p));
      return advance(t=>gearToLeader(t,g,p)).then(deck);
    }
    if(k.startsWith('kit-'))return newRun(k.slice(4));
    if(k==='import'){try{const state=companyImport(dialog.querySelector('#ccPaste').value);close();committed(()=>create(state));}catch(e){dialog.querySelector('#ccPasteError').textContent=e.message;}return;}
    if(k==='resume'||k.startsWith('slot-')){
      try{openSlot(k==='resume'?rec().id:Number(k.slice(5)));page='run';close();render();}catch(e){notice=e.message;close();render();}
    }
  }
  function clicked(ev){
    const b=ev.target.closest('button');if(!b||busy||b.disabled)return;
    if(ev.detail>0&&(b.dataset.card||b.dataset.reward||b.dataset.command==='rethink'||b.dataset.command?.startsWith('road-')||b.dataset.command==='useSupport')){
      const now=performance.now(),prior=lastTouch;
      if(prior&&now-prior.at<290&&Math.hypot(ev.clientX-prior.x,ev.clientY-prior.y)<14)return;
      lastTouch={at:now,x:ev.clientX,y:ev.clientY};
    }
    if(b.dataset.command)command(b.dataset.command);
    else if(b.dataset.card){if(page==='practice'){playCompanyCard(practice,b.dataset.card);render();}else advance(t=>playCompanyCard(t,b.dataset.card));}
    else if(b.dataset.reward){
      const id=b.dataset.reward;
      if(Object.hasOwn(PERSONAL_GEAR,id)&&s.staff.roster.length>1)assign(id,true);
      else advance(t=>companyReward(t,id));
    }
  }
  app.addEventListener('click',clicked);dialog.addEventListener('click',clicked);dialog.addEventListener('close',()=>{if(!dialog.open)kind='';});
  window.addEventListener('storage',ev=>{
    if(temporary||!ev.key?.startsWith(COMPANY_PREFIX)||ev.key.endsWith('active'))return;
    try{refreshList();if(id&&slots.find(x=>x.id===id)?.revision>revision)openSlot(id);if(kind==='saves')list();else if(kind==='deck')deck();render();}catch(e){notice=e.message;render();}
  });
  render();
}
