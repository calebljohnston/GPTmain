import {supportRoles,assistRule,specializations,issuedGear,fieldCourses,regionalRecord,trainRegion,officers,rivalAt,rivalGoal,atFork,openings,turnOpening,pushInfo,togglePush} from './campaign.mjs';
import {regions,fronts,variants,cards,hqItems,missions,rankText,contracts} from './content.mjs';
import {start,train,locked,spec,intent,orders,capacity,setPlan,preview,resolve,buyReason,buy,march,payout,settle} from './rules.mjs';
import {blank,decode,load,persist,saveKey} from './save.mjs';

const app=document.querySelector('#game'),dialog=document.querySelector('#dialog'),dialogBody=document.querySelector('#dialogBody'),notice=document.querySelector('#notice');
let entry,unavailable=false;
try{entry=load(localStorage);}catch{entry={data:blank(),raw:null};unavailable=true;}
let data=entry.data,raw=entry.raw,page='home',busy=false,warning=entry.recovered?'Recovered your last good autosave.':entry.broken?'The saved campaign could not be read. Restore a backup from the menu.':'';
let toastTimer,shopNote='',lastView=null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(action,label,cls='',disabled=false,more='')=>'<button type="button" data-act="'+action+'" class="'+cls+'" '+(disabled?'disabled ':'')+more+'>'+label+'</button>';
const art=(name,cls='')=>'<i aria-hidden="true" class="sprite '+name+' '+cls+'"></i>';
const sprite=id=>cards[id].art;
const rank=(r,id)=>1+(r.rank[id]||0);
function toast(s){notice.textContent=s;notice.classList.remove('on');void notice.offsetWidth;notice.classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(()=>notice.classList.remove('on'),2350);}
function save(){
  if(unavailable){warning='Autosave is unavailable in this browser. Export a backup from Menu.';return;}
  try{raw=persist(localStorage,data,raw);}
  catch(e){warning=e.message.includes('Another tab')?e.message:'Autosave failed. Export a backup from Menu.';toast(warning);if(e.message.includes('Another tab')){const current=load(localStorage);data=current.data;raw=current.raw;page='home';}}
}
function showDialog(title,body){
  dialogBody.innerHTML=btn('close','Close','small dialogClose')+'<h2>'+esc(title)+'</h2>'+body;
  if(!dialog.open)dialog.showModal();
}
function close(){if(dialog.open)dialog.close();}
function mast(){return '<header class="mast"><div class="brand"><i class="mark" aria-hidden="true"></i> Foothold <span>Western Front</span></div>'+btn('menu','Menu','small quiet')+'</header>';}
function home(){
  const r=data.r,active=r&&['shop','battle'].includes(r.phase),s=regions[data.sector];
  return '<section class="hero"><div class="heroInner"><div class="over">Normandy to the Bavarian Alps</div><h1>Western<br>Front</h1><p>Land in Normandy. Lead your company through France and into the Bavarian Alps.</p><div class="actions">'+
   (active?btn('resume','Resume '+esc(regions[r.sector].name),'primary')+'<span class="hint">Position '+(r.step+1)+' of 10 · '+r.troops+' troops · autosaved</span>':btn('start','Deploy to '+s.name,'primary'))+
   btn('hq','Headquarters · '+data.hq.marks+' merits','quiet')+'</div></div></section><div class="homeFoot"><span class="hint">5 operations · 50 positions · turn-based</span><a class="btn quiet small" href="raven-ridge.html">Earlier campaigns</a></div>';
}
function formations(){const h=data.hq;return ['rifle','scout',...(h.ranks.radio?['radio']:[]),...(h.ranks.motor?['driver']:[]),...(h.ranks.leader?['leader']:[])];}
function regionalTraining(h,sector){
  const record=regionalRecord(h,sector),course=fieldCourses[record.level],region=regions[sector].name;
  const heading='<div class="spread"><div><span class="badge">'+region+' · permanent</span><h3>Regional training</h3></div><strong>'+record.level+'/3</strong></div>';
  if(!course)return '<section class="panel training">'+heading+'<p class="hint">All three courses complete.</p></section>';
  const locked=record.best<course.best,short=h.marks<course.cost;
  const label=locked?'Clear '+course.best+' positions here':short?'Need '+(course.cost-h.marks)+' more merits':'Train · '+course.cost+' merits';
  return '<section class="panel training">'+heading+'<p><b>'+course.name+'</b> · '+course.desc+'</p>'+btn('regionTrain',label,'small',locked||short)+'</section>';
}
function hq(){
  const h=data.hq,active=data.r&&['battle','shop'].includes(data.r.phase);
  return '<div class="sectionTitle"><div class="over">Between operations</div><h1 class="display" style="font-size:46px">Headquarters</h1><p class="muted">Merits buy permanent training. Earn one per cleared position, one for playing two turns, and five more for victory.</p></div>'+
    '<div class="spread"><strong class="balance">'+h.marks+' merits</strong><span class="hint">'+h.runs+' completed · '+h.wins+' victories</span></div>'+regionalTraining(h,data.sector)+'<div class="hqGrid">'+hqItems.map(x=>{
      const n=h.ranks[x.id]||0,cost=x.prices[n],lock=locked(x,h),unavailable=!cost||lock||h.marks<cost;
      return '<section class="offer"><span class="badge">Rank '+n+' / '+x.prices.length+'</span><h3>'+x.name+'</h3><p class="hint">'+x.desc+'</p>'+btn('train',!cost?'Fully trained':lock||(h.marks<cost?'Need '+(cost-h.marks)+' more merits':'Train · '+cost+' merits'),'',!!unavailable,'data-id="'+x.id+'"')+'</section>';}).join('')+'</div>'+
    '<div class="columns"><div class="panel"><h2>Operations</h2><ul class="routeList">'+regions.map((s,i)=>{const ok=i===0||h.cleared.includes(i-1);return '<li class="'+(data.sector===i?'selected':'')+'"><span><b>'+s.name+'</b><br><small class="muted">'+(h.cleared.includes(i)?'Liberated':ok?'10 positions':('Win '+regions[i-1].name+' to unlock'))+'</small></span>'+(ok?btn('sector',data.sector===i?'Selected':'Select','small',data.sector===i||active,'data-i="'+i+'"'):'')+'</li>';}).join('')+'</ul></div><div class="panel stack"><h2>Starting formation</h2><p class="hint">This squad is already deployed at the start of each battle.</p>'+formations().map(id=>btn('formation',cards[id].name+(data.formation===id?' · Selected':''),'',data.formation===id||active,'data-id="'+id+'"')).join('')+(h.history.length?'<h3>Recent operations</h3><ul class="history">'+h.history.slice(0,4).map(x=>'<li>'+regions[x.sector].name+' · '+x.won+'/10 · +'+x.marks+' merits</li>').join('')+'</ul>':'')+'</div></div>'+
    '<div class="planDock"><span>'+regions[data.sector].name+' · '+cards[data.formation].name+'</span>'+btn(active?'resume':'start',active?'Resume operation':'Deploy company','primary')+'</div>';
}
function effectChange(previous,next){
  const parts=[];
  for(const [key,label] of [['hits','hits'],['ground','ground'],['cover','cover'],['volunteers','troops']]){
    const n=next[key]-previous[key];if(n)parts.push((n>0?'+':'−')+Math.abs(n)+' '+label);
  }
  if(next.extra>previous.extra)parts.push('+1 next draw');
  return parts.join(' · ')||'Plan changed';
}
function outcome(r,p){
  if(p.defeat)return '<span class="bad resultWord">'+(p.endTroops===0?'Company lost':'Time expires')+'</span>';
  if(p.win)return '<span class="good resultWord">'+p.route+' · position won</span>';
  return 'Defense <b>'+p.def+'</b> · Ground <b>'+p.endGround+'/'+r.b.target+'</b>';
}
function cardMod(r,id){return specializations[r.field?.mods?.[id]];}
function simpleCard(r,id){
  const n=rank(r,id)-1,desc={
    medic:cards.medic.desc,rifle:'2 hits now. M1 adds 2 more to each squad volley.',scout:'2 ground now. Every Move gains extra ground.',sapper:'3 cover now. Cover also deals up to 3 hits.',m1:'1 hit now. +2 hits each turn. Rifle section adds 2 more.',boots:'1 ground now, then 2 ground every turn.',scope:'1 ground now. Spotter adds 3 ground this turn.',volley:'4 hits. After Spotter, 8 hits.',mark:'1 ground. Boosts your next Volley by 4 hits.',move:'3 ground. Scouts add 1 more.',smoke:'3 cover and 1 ground. Scouts add 1 ground.',brace:'5 cover against the next enemy reply.',rush:'7 ground now. Costs 2 troops, even on victory.',cable:'2 cover now. With 3 cover, gain 3 ground each turn.',rally:'2 cover. After a squad card, recover 2 troops.',radio:'2 cover now. Two Orders in a turn add 4 hits.',relay:'2 ground. Draw an extra card next turn.',halftrack:'2 cover now. Each turn, +3 hits and +2 cover.',driver:'2 ground now. A vehicle adds 3 ground and 2 hits.',leader:'2 hits now. Move + Order adds 3 ground and 3 cover.',twin:'With M1, 9 hits. Otherwise 5 cover and 3 ground.',colors:'2 cover. Squad then Order adds 6 hits and 3 ground.',atlas:'2 ground. Spotter then Move adds 6 ground.'};
  if(n===0)return desc[id];
  return adjusted(id,n);
}
function shorthand(r,id){
  const n=rank(r,id)-1;
  const text={medic:(2+n)+' cover · Move + Order heals 2',m1:(1+n)+' hit now · +'+(2+n)+'/turn · Rifle bonus',scout:(2+n)+' ground · boosts Moves',rifle:(2+n)+' hits · boosts M1',sapper:(3+n)+' cover · cover adds hits',boots:(1+n)+' ground now · +'+(2+n)+'/turn',scope:(1+n)+' ground · Spotter adds '+(3+n),volley:(4+n)+' hits · +4 or more if marked',mark:(1+n)+' ground · boosts next Volley',move:(3+n)+' ground · Scouts add more',smoke:(3+n)+' cover · 1 ground',brace:(5+n)+' cover this turn',rush:(7+2*n)+' ground · costs 2 troops',cable:(2+n)+' cover · 3+ cover adds ground',rally:(2+n)+' cover · squad first heals',radio:(2+n)+' cover · 2 Orders add hits',relay:(2+n)+' ground · draw 1 next turn',halftrack:(2+n)+' cover now · +hits & cover/turn',driver:(2+n)+' ground · boosts vehicle',leader:(2+n)+' hits · Move + Order bonus',twin:'M1: '+(9+2*n)+' hits · else cover & ground',colors:'Squad then Order: +6 hits, +3 ground',atlas:'Spotter then Move: +6 ground'};
  return text[id];
}
function adjusted(id,n){
  const descriptions={
    medic:(2+n)+' cover now. While leading, a Move and an Order together recover 2 troops.',
    rifle:(2+n)+' hits now. Stronger squad volley with M1.',scout:(2+n)+' ground now. Moves add '+(1+n)+' ground.',sapper:(3+n)+' cover now. Cover also deals up to '+(3+n)+' hits.',
    m1:(1+n)+' hits now. +'+(2+n)+' hits each turn. Rifle section adds 2 more.',boots:(1+n)+' ground now, then '+(2+n)+' each turn.',scope:(1+n)+' ground now. Spotter adds '+(3+n)+' ground.',
    volley:(4+n)+' hits. After Spotter, at least '+(8+n)+' hits.',mark:(1+n)+' ground. Boosts the next Volley by '+(4+n)+' hits.',move:(3+n)+' ground. Scouts add more.',smoke:(3+n)+' cover and 1 ground. Scouts add more.',brace:(5+n)+' cover this turn.',rush:(7+2*n)+' ground. Costs 2 troops.',cable:(2+n)+' cover now. With 3 cover, gain '+(3+n)+' ground.',rally:(2+n)+' cover. After a squad card, recover '+(2+n)+' troops.',radio:(2+n)+' cover now. Two Orders add '+(4+n)+' hits.',relay:(2+n)+' ground. Draw an extra card next turn.',halftrack:(2+n)+' cover now. Each turn, +'+(3+n)+' hits and +2 cover.',driver:(2+n)+' ground now. A vehicle adds '+(3+n)+' ground and 2 hits.',leader:(2+n)+' hits now. Move + Order adds '+(3+n)+' ground and 3 cover.',twin:'With M1, '+(9+2*n)+' hits. Otherwise '+(5+n)+' cover and '+(3+n)+' ground.',colors:(2+n)+' cover. Squad then Order adds 6 hits and 3 ground.',atlas:(2+n)+' ground. Spotter then Move adds 6 ground.'};
  return descriptions[id];
}
function meter(label,val,max,ground,projected){
  const shift=projected!==val;
  return '<div id="'+(ground?'groundMeter':'defMeter')+'"><div class="meterHead"><span>'+label+'</span><strong><span class="actual">'+val+'</span>'+(shift?'<em> to '+projected+'</em>':'')+(ground?' / '+max:'')+'</strong></div><div class="meter '+(ground?'ground':'')+'"><i style="width:'+Math.min(100,val/max*100)+'%"></i>'+(shift?'<s style="left:'+Math.min(val,projected)/max*100+'%;width:'+Math.abs(val-projected)/max*100+'%"></s>':'')+'</div></div>';
}
function officerLine(r){
  if(!r.field)return '';
  const o=officers[r.field.officer];
  if(rivalAt(r))return '<div class="special"><b>'+o.name+'</b> · Get '+rivalGoal(o)+' together by turn 2 to capture him. Win 2 supply and start future battles with upgraded '+cards[issuedGear[r.formation]].name+'. If he gets away, he '+o.escape+'.</div>';
  if(r.b.boss&&r.field.status==='escaped')return '<div class="special"><b>'+o.name+' returned</b> · He '+o.escape+'.</div>';
  if(r.step===r.field.meet&&r.field.status==='captured')return '<div class="details hint good">'+o.name+' captured · boss reinforcement prevented.</div>';
  return '';
}
function resultSummary(r,p){
  const troops=p.endTroops===r.troops?'Troops safe':p.endTroops+' troops left';
  return outcome(r,p)+' · <b class="'+(p.endTroops<r.troops?'bad':'good')+'">'+troops+'</b>'+(p.officer?' · Officer '+p.officer:'');
}
function turnForecast(r,p,risk){
  if(!r.b.push||!risk)return resultSummary(r,p);
  const loss=Math.min(p[risk.axis],3);
  return '<div class="rollRange"><b class="good">'+risk.odds+'% · +4 '+risk.axis+'</b> '+resultSummary(r,preview(r,r.b.plan,1))+'</div>'+
    '<div class="rollRange"><b class="bad">'+(100-risk.odds)+'% · '+(loss?'−'+loss:'0')+' '+risk.axis+'</b> '+resultSummary(r,preview(r,r.b.plan,-1))+'</div>';
}
function assistSummary(assists){
  return assists.map(a=>cards[a.id].name+' +'+a.amount+' '+(a.axis==='draw'?'next draw':a.axis)).join(' · ');
}
function rosterBody(r){
  const signed=r.field?.support||[];
  if(!signed.length)return '';
  const battle=r.phase==='battle';
  return '<section class="stack"><h3>Company support</h3><p class="hint">Each recruited squad can assist a different lead once per position. Keep a copy of its card in your deck.</p>'+
    signed.map(id=>{
      const status=battle?(r.b.helped?.includes(id)?'Used here':id===r.b.squad?'Leading':'Ready'):'Next position';
      return '<div class="receipt"><b>'+cards[id].name+'</b> · '+status+'<br>'+assistRule(id)+'</div>';
    }).join('')+'</section>';
}
function removalOption(r,id){
  const copies=r.deck.filter(card=>card===id).length;
  return '<option value="'+id+'">'+cards[id].name+' · '+copies+(copies===1?' copy':' copies')+
    (copies===1&&r.field?.support?.includes(id)?' · removes support':'')+'</option>';
}
function battle(){
  const r=data.r,b=r.b,e=intent(r),p=preview(r),left=capacity(r)-p.spent,risk=pushInfo(r);
  const side=b.side?missions[b.side]:null;
  const early=r.step===0&&data.hq.runs===0&&b.turn===1;
  const selected=b.plan.map(i=>cards[b.hand[i]].name);
  const scene='<div id="scene" class="scene '+b.art+'" style="--position:'+(8+45*b.ground/b.target)+'%">'+art(sprite(b.squad),'unit')+art(b.boss?'bunker':'house','target')+'<b class="flag">Objective</b><span class="caption">'+esc(b.terrain)+'</span></div>';
  return '<div class="battleHead"><div><div class="over">'+regions[r.sector].name+' · '+(b.boss?'Boss':'Position '+(r.step+1)+' / 10')+'</div><h1>'+esc(b.name)+'</h1></div><div class="troops"><strong>'+r.troops+'</strong><div class="hint">troops</div></div></div>'+
    '<div class="battle"><div class="field">'+scene+'<div class="boardInfo"><div class="meters">'+meter('Defense',b.def,b.defense,false,p.spent&&!b.push?p.def:b.def)+meter('Ground',b.ground,b.target,true,p.spent&&!b.push?p.endGround:b.ground)+'</div><div class="kitline"><b>In play</b> · '+cards[b.squad].name+(b.gear?' + '+cards[b.gear].name:' · No gear')+(r.field?.support?.length?btn('support','Support · '+r.field.support.length,'small quiet rosterButton'):'')+'</div></div>'+
    '<div class="threat"><strong>Turn '+b.turn+'/'+b.limit+' · '+e.name+'</strong><br>Enemy threatens <b>'+e.loss+' troops</b>'+(e.retreat?' · takes back '+e.retreat+' ground':'')+(e.repair?' · repairs '+e.repair+' defense':'')+'.</div>'+
    (b.boss?'<div class="feedback">'+esc(b.rule)+' '+b.variant.name+' · '+b.variant.note+'</div>':'')+
    officerLine(r)+(r.contract?'<div class="details hint gold"><b>'+cards[r.contract].name+' contract</b> · '+(b.contractMet?'Sequence complete. Win to claim it.':p.earnsContract?'This plan completes the sequence.':contracts[r.contract])+'</div>':'')+
    (side?'<div class="details hint"><b>'+side.name+(b.sideDone?' ✓':'')+'</b> · '+(b.sideDone?'Completed':side.text)+'</div>':'')+
    (r.receipts.length&&b.turn>1?'<div class="receipt details"><b>Last turn</b> · '+esc(r.receipts.join(' / '))+'</div>':'')+'</div>'+
    '<div class="handPanel"><div class="handHead"><h2>Your hand</h2>'+btn('intel','Field notes','small quiet')+'</div>'+
    (r.field?'<p class="openingHint"><b>'+openings[turnOpening(r)]+'</b> · +20% when risking '+turnOpening(r)+' this turn.</p>':'')+
    (early?'<p class="guide">'+(p.spent===0?'Win at 0 defense or '+b.target+' ground. Tap cards to plan.':p.spent===1?'Add a card to see how the outcome changes.':'Tap a queued card to undo it.')+'</p>':'')+
    '<div class="cardGrid">'+b.hand.map((id,i)=>{const c=cards[id],k=b.plan.indexOf(i),on=k>=0,no=!on&&c.cost>left;return '<button class="card '+(on?'picked ':'')+(['colors','atlas'].includes(id)?'isRare':'')+'" data-act="card" data-i="'+i+'" aria-pressed="'+on+'" '+(no?'disabled':'')+'>'+art(c.art,'art')+'<span class="type">'+c.type+(rank(r,id)>1?' · Rank '+rank(r,id):'')+'</span><span class="name">'+c.name+'</span><span class="blurb">'+simpleCard(r,id)+'</span><span class="shortBlurb">'+shorthand(r,id)+'</span>'+(cardMod(r,id)?'<b class="modText">'+cardMod(r,id).text+'</b>':'')+'<span class="tap"><span>'+(on?'✓ Queued '+(k+1)+' · Undo':no?'No orders left':'+ Add to plan')+'</span><span>'+c.cost+(c.cost===1?' order':' orders')+'</span></span></button>';}).join('')+'</div></div></div>'+
    '<div class="planDock"><div><div class="orders">Your plan · '+p.spent+'/'+capacity(r)+' orders</div><div class="queue">'+(selected.length?esc(selected.join(' › ')):'Squad’s free volley')+(p.bank?' · Bank 1 order':'')+(p.combos.length&&selected.length?' · '+esc(p.combos[p.combos.length-1]):'')+'</div><div class="recap" aria-live="polite">'+turnForecast(r,p,risk)+(p.assists.length?'<div class="assistPreview">Assist · '+assistSummary(p.assists)+'</div>':'')+'</div></div><div class="dockActions">'+(risk?btn('risk',b.push?'Cancel push':'Risk card · '+risk.odds+'%','small quiet',false,'aria-pressed="'+!!b.push+'"'):'')+btn('resolve',b.push?'Roll & resolve':'Resolve turn','primary')+'</div></div>';
}
function offerInfo(r,o){
  const id=o.id,c=cards[id];
  switch(o.kind){
    case 'mod':{const mod=specializations[o.mod];return [c.name+' · choose one path',mod.name,mod.text+' Applies to every copy this run.','Specialize'];}
    case 'heal':return ['Recovery','Replacements','Recover up to 5 troops. '+r.troops+'/'+r.max+' on the roster.','Restore troops'];
    case 'rations':return ['Recovery','Field rations','Recover up to 2 troops.','Recover'];
    case 'trim':return ['Deck service','Retire a card','Choose one copy to remove. A smaller deck draws your best cards more often.','Choose card'];
    case 'rank':return ['Rank '+rank(r,id)+' to '+(rank(r,id)+1),c.name,rankText(id)+' Improves every copy for this run.','Upgrade'];
    case 'card':
      if(r.field&&supportRoles[id]){
        const signed=r.field.support?.includes(id);
        return [signed?'Company squad':'Squad recruit',c.name,signed?'Add a copy to draw this squad more often. '+simpleCard(r,id):'Adds its card and one assist per position. '+assistRule(id),signed?'Add copy':'Recruit squad'];
      }
      return [c.type+' card',c.name,simpleCard(r,id),'Add card'];
    case 'contract':return ['Legendary contract',c.name,'Next battle: +2 pressure each turn. '+contracts[id]+' Win to earn it. '+c.desc,'Take contract'];
  }
}
function offerOrder({o,i}){
  if(o.kind==='contract')return -2;
  if(o.kind==='card'&&data.r.field&&supportRoles[o.id]&&!data.r.field.support?.includes(o.id))return -1.5;
  if(o.kind==='mod')return -1;
  if(o.kind==='card')return (i-2)*2;
  if(o.kind==='rank')return (i-6)*2+1;
  if(o.kind==='heal'&&data.r.troops<data.r.max-3)return -0.5;
  return 12+i;
}
function positionTrack(r){
  return '<div aria-label="'+r.won+' of 10 positions secured" class="track">'+Array.from({length:10},(_,i)=>'<i class="'+(i<r.won?'done':i===r.won?'next':'')+'">'+(i<r.won?'✓':i===9?'★':'')+'</i>').join('')+'</div>';
}
function shop(){
  const r=data.r,next=spec(r,r.step+1);
  return '<section class="shopHead"><div class="over">Position '+r.won+' secured · +'+r.lastPay+' supply</div><h1>'+esc(r.b.name)+'</h1><p class="receipt">'+esc(r.receipts.join(' / '))+'</p></section>'+
    positionTrack(r)+'<div class="sectionTitle"><div class="spread"><h2>Field shop</h2>'+btn('deck','View deck','small quiet')+'</div><p class="hint">The last card you buy starts in your next hand. '+r.troops+'/'+r.max+' troops remain.</p></div>'+
    (atFork(r)?'<p class="guide"><b>Next · Route choice</b> · Recover at the field hospital or attempt the guarded depot for '+cards[r.field.issue].name+'.</p>':'<p class="guide"><b>Next · '+next.name+'</b> · '+esc(next.rule)+(next.variant?' '+next.variant.name+' · '+next.variant.note:'')+'</p>')+
    '<div class="shopGrid">'+r.offers.map((o,i)=>({o,i})).sort((a,b)=>offerOrder(a)-offerOrder(b)).map(({o,i})=>{const [tag,title,desc,verb]=offerInfo(r,o),reason=buyReason(r,i);return '<section class="offer '+(o.sold?'sold ':'')+(o.kind==='contract'?'rare':'')+'"><span class="badge">'+tag+'</span><h3>'+title+'</h3><p class="hint">'+desc+'</p>'+btn('buy',o.sold?'✓ Purchased':reason?reason+(reason==='Other path chosen'?'':' · '+o.price+' total'):verb+' · '+o.price+' supply','',!!reason,'data-i="'+i+'"')+(r.field&&o.kind==='card'&&!o.sold?btn('swap','Swap in · '+o.price+' supply','quiet small',!!reason,'data-i="'+i+'"'):'')+'</section>';}).join('')+'</div>'+
    '<div class="planDock"><div><strong class="balance">'+r.supply+' supply</strong><div class="queue">'+esc(shopNote||'Unspent supply carries forward.')+'</div></div>'+btn('march',atFork(r)?'Choose next route':'Enter '+next.name,'primary')+'</div>';
}
function chooseRoute(){
  const r=data.r,id=r.field.issue;
  showDialog('Choose position six','<div class="stack"><p>Both routes rejoin at position seven.</p><div class="panel"><h3>Field hospital</h3><p>Recover '+Math.min(5,r.max-r.troops)+' troops on arrival (up to 5). Face the regular defenders.</p>'+btn('path','Take hospital road','primary',false,'data-id="hospital"')+'</div>'+
    '<div class="panel"><h3>Guarded depot</h3><p>+3 defense, +2 ground needed, +1 enemy pressure per turn. Win to issue <b>'+cards[id].name+'</b> at rank 2 or higher.</p><p class="hint">'+cards[id].desc+'</p>'+btn('path','Take depot road','',false,'data-id="depot"')+'</div></div>');
}
function ending(){
  const r=data.r,win=r.phase==='victory',region=regions[r.sector],record=regionalRecord(data.hq,r.sector),course=fieldCourses[record.level];
  const nextLesson=course&&record.best>=course.best?'<p class="feedback"><b>'+course.name+'</b> · '+course.desc+' '+course.cost+' merits at headquarters.</p>':'';
  return '<div class="endCard stack"><div class="over">'+region.name+' · Operation complete</div><h1>'+(!win?'Company recalled':r.sector===4?'The front is won':region.name+' liberated')+'</h1><p>'+(!win?esc(r.reason):r.sector===4?'Your company reached the Alpine headquarters.':'The route to '+regions[r.sector+1].name+' is open.')+'</p><div class="row"><b>'+r.won+' / 10 positions</b> · <b class="gold">+'+r.score+' merits</b></div><p class="receipt">'+esc(r.receipts.join(' / '))+'</p>'+nextLesson+'<div class="buttons2">'+btn('hq','Visit headquarters','primary')+(win&&r.sector<4?btn('advanceRegion','Deploy to '+regions[r.sector+1].name,'quiet'):btn('start','Replay '+regions[data.sector].name,'quiet'))+'</div></div>';
}
function render(scroll=false){
  const prev=app.querySelector(':focus'),f=prev?{act:prev.dataset.act,i:prev.dataset.i,id:prev.dataset.id}:null,x=window.scrollY;
  const view=page==='run'&&data.r?data.r.phase:page;
  const content=page==='hq'?hq():page!=='run'||!data.r?home():data.r.phase==='battle'?battle():data.r.phase==='shop'?shop():ending();
  app.className='shell '+(view==='home'?'titleLaunch':view==='battle'?'arena':'warroom');
  app.innerHTML=mast()+(warning?'<p class="feedback" role="alert">'+esc(warning)+'</p>':'')+'<div class="'+(lastView!==view?'slide':'')+'">'+content+'</div>';
  if(scroll||lastView!==view)window.scrollTo(0,0);
  else{if(f&&f.act){const el=[...app.querySelectorAll('[data-act]')].find(e=>e.dataset.act===f.act&&e.dataset.i===f.i&&e.dataset.id===f.id);el?.focus({preventScroll:true});}window.scrollTo(0,x);}
  lastView=view;
}
function deckBody(){
  const r=data.r,counts={};for(const id of r.deck)counts[id]=(counts[id]||0)+1;
  return rosterBody(r)+'<p class="hint">'+r.deck.length+' cards · ranks and purchases last for this operation.</p><div class="deckRows">'+Object.entries(counts).map(([id,n])=>'<div><b>'+n+' × '+cards[id].name+'</b> · Rank '+rank(r,id)+'<br><span class="hint">'+simpleCard(r,id)+(cardMod(r,id)?' '+cardMod(r,id).text:'')+'</span></div>').join('')+'</div>';
}
function intel(){
  const r=data.r,b=r.b,p=preview(r),s=regions[r.sector],v=variants[r.variant];
  showDialog('Field notes','<div class="stack"><p>Win by reducing defense to zero or reaching '+b.target+' ground. If the enemy survives, cover absorbs pressure one for one. You have until turn '+b.limit+'.</p><p><b>Squad and gear</b><br>Your squad gives a free volley every turn. One squad and one piece of gear can stay deployed for this battle. Playing another replaces the one in that slot. Leave an order unused to get 4 orders next turn. You can carry one. The full deck reshuffles at the next position.</p><p><b>Steady forecast</b><br>'+p.hits+' hits · '+p.ground+' ground · '+p.cover+' cover. '+(p.combos.length?esc(p.combos.join(' + '))+'. ':'')+(p.replied?'Enemy reply costs '+p.losses+' troops.':'You finish before the enemy reply.')+'</p><p><b>'+esc(b.terrain)+'</b><br>'+esc(b.rule)+'</p><p><b>Operation boss · '+s.boss+'</b><br>'+s.rule+' '+v.name+' · '+v.note+'</p>'+(r.field?'<p><b>Risk the last card</b><br>The base chance is 40%. The turn’s opening adds 20 percentage points to a matching effect. An earlier Spotter adds 15 points for hits, Scouts for ground, or Engineers for cover. A success adds 4 to the turn total. A miss subtracts up to 3.</p>':'')+((r.field?.issued||r.field?.status==='captured')&&r.step>0?'<p><b>Company equipment</b><br>'+cards[issuedGear[r.formation]].name+' starts equipped in each remaining battle.</p>':'')+btn('deck','Inspect deck','quiet')+'</div>');
}
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
async function command(){
  const r=data.r,old=r.b,oldTurn=old.turn,scene=document.querySelector('#scene');
  const steps=old.plan.map((id,i)=>({name:cards[old.hand[id]].name,change:effectChange(preview(r,old.plan.slice(0,i)),preview(r,old.plan.slice(0,i+1)))}));
  busy=true;const p=resolve(r);settle(data.hq,r);save();shopNote='';
  app.querySelectorAll('button').forEach(b=>b.disabled=true);
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(scene&&!reduced){
    scene.scrollIntoView({block:'nearest',behavior:'instant'});
    function signal(text,cls){scene.querySelector('.flash')?.remove();const f=document.createElement('b');f.className='flash';f.textContent=text;scene.append(f);scene.classList.remove('firing','reply');void scene.offsetWidth;scene.classList.add(cls);}
    for(const step of steps){signal(step.name+' · '+step.change,'firing');await sleep(330);}
    if(!steps.length){signal('Squad volley','firing');await sleep(250);}
    if(p.assists.length){signal('Assist · '+assistSummary(p.assists),'firing');await sleep(470);}
    if(p.chance){signal((p.chance.success?'Push succeeded':'Push missed')+' · rolled '+p.chance.roll+' / '+p.chance.odds,'reply');await sleep(470);}
    function boardMeter(id,value,max){const meter=document.querySelector(id);meter.querySelector('.actual').textContent=value;meter.querySelector('em')?.remove();meter.querySelector('s')?.remove();meter.querySelector('i').style.width=100*value/max+'%';}
    boardMeter('#defMeter',p.struck,old.defense);boardMeter('#groundMeter',p.advanced,old.target);
    const unit=scene.querySelector('.unit');unit.className='sprite '+sprite(p.squad)+' unit';unit.style.left=(8+45*p.advanced/old.target)+'%';
    signal(p.hits+' hits · +'+p.ground+' ground','firing');await sleep(400);
    boardMeter('#defMeter',p.def,old.defense);boardMeter('#groundMeter',p.endGround,old.target);
    document.querySelector('.troops strong').textContent=p.endTroops;
    if(p.win){scene.querySelector('.flag').textContent='Secured';scene.querySelector('.flag').classList.add('captured');}
    signal(p.win?'Position secured':p.defeat?'Operation ended':p.losses?'Enemy reply · −'+p.losses+' troops':'Enemy reply · troops protected','reply');await sleep(440);
  }
  busy=false;render(true);
  if(p.win)toast(r.phase==='victory'?'Operation won · merits banked':'Position secured · field shop open');
  else if(r.phase==='battle')toast('Turn '+oldTurn+' resolved · new hand drawn');
}
function menu(){
  const r=data.r,active=r&&['battle','shop'].includes(r.phase);
  showDialog('Command menu','<div class="actions">'+(active?btn('resume','Resume operation','primary'):'')+btn('home','Title screen','quiet')+btn('hq','Headquarters','quiet')+btn('backup','Save backup','quiet')+(active?btn('retire','End this operation','danger'):'')+'<a class="btn quiet" href="raven-ridge.html">Earlier campaigns</a></div>');
}
function backup(){
  showDialog('Save backup','<p class="hint">Copy this text to keep your headquarters and current operation. To restore a saved game, paste its backup below.</p><textarea aria-label="Campaign backup" id="backupText" autocapitalize="off" spellcheck="false"></textarea><div class="buttons2">'+btn('copy','Copy backup','primary')+btn('restore','Restore backup','quiet')+'</div>');document.querySelector('#backupText').value=JSON.stringify(data);
}
function newRun(){
  close();
  if(data.r&&['shop','battle'].includes(data.r.phase)){page='run';render(true);return;}
  const a=new Uint32Array(1);crypto.getRandomValues(a);
  data.r=start(data.hq,data.sector,a[0],data.formation);save();page='run';shopNote='';render(true);
}
function menuPage(to){close();page=to;render(true);}
function purchase(index,id,swap){
  const r=data.r,o=r.offers[index],name=offerInfo(r,o)[1];
  const joined=r.field&&o.kind==='card'&&supportRoles[o.id]&&!r.field.support?.includes(o.id);
  if(buy(r,index,id,swap)){shopNote=(swap?cards[swap].name+' → ':'')+name+(joined?' joined · support ready':'')+' · '+o.price+' supply spent';save();close();render();toast(shopNote);}
}
function handle(e){
  const el=e.target.closest('[data-act]');if(!el||busy||el.disabled)return;
  const act=el.dataset.act,i=Number(el.dataset.i),id=el.dataset.id,r=data.r;
  if(act==='close'){close();return;}
  if(act==='menu'){menu();return;}
  if(act==='home'||act==='hq'){menuPage(act);return;}
  if(act==='advanceRegion'&&r?.phase==='victory'&&r.sector<4){data.sector=r.sector+1;newRun();return;}
  if(act==='start'){newRun();return;}
  if(act==='resume'){menuPage('run');return;}
  if(act==='backup'){backup();return;}
  if(act==='copy'){const box=document.querySelector('#backupText');box.select();if(navigator.clipboard?.writeText)navigator.clipboard.writeText(box.value).then(()=>toast('Backup copied')).catch(()=>toast('Backup selected · use Copy'));else toast('Backup selected · use Copy');return;}
  if(act==='restore'){
    const rawBackup=document.querySelector('#backupText').value,other=decode(rawBackup);if(!other){toast('This backup could not be read.');return;}
    showDialog('Restore this campaign?','<p>This will replace the current Western Front save on this device. The backup has '+other.hq.marks+' merits and '+other.hq.runs+' finished operations.</p><div class="buttons2">'+btn('cancelImport','Keep current','quiet')+'<button class="primary" id="importNow">Restore campaign</button></div>');
    document.querySelector('#importNow').onclick=()=>{data=other;warning='';save();menuPage('home');toast('Campaign restored');};return;
  }
  if(act==='cancelImport'){close();return;}
  if(act==='formation'&&formations().includes(id)){data.formation=id;save();render();toast(cards[id].name+' selected');return;}
  if(act==='sector'&&(i===0||data.hq.cleared.includes(i-1))){data.sector=i;save();render();toast(regions[i].name+' selected');return;}
  if(act==='regionTrain'){if(trainRegion(data.hq,data.sector)){save();render();toast('Regional training purchased for your next operation');}return;}
  if(act==='train'){if(train(data.hq,id)){save();render();toast('Permanent training purchased');}return;}
  if(!r)return;
  if(act==='support'){showDialog('Support roster',rosterBody(r));return;}
  if(act==='deck'){showDialog('Company deck',deckBody());return;}
  if(act==='intel'){intel();return;}
  if(act==='retire'){showDialog('End this operation?','<p>Return to headquarters with '+payout(r)+' merits. Your run deck and supply will be dismissed.</p><div class="buttons2">'+btn('close','Keep playing','quiet')+btn('retireYes','End operation','danger')+'</div>');return;}
  if(act==='retireYes'&&['battle','shop'].includes(r.phase)){
    if(!r.won&&r.turns<2){data.r=null;save();menuPage('home');return;}
    r.phase='defeat';r.reason='You recalled the company.';settle(data.hq,r);save();menuPage('run');return;
  }
  if(act==='card'&&r.phase==='battle'){
    const previous=preview(r),at=r.b.plan.indexOf(i),next=at<0?[...r.b.plan,i]:r.b.plan.filter(k=>k!==i);
    if(setPlan(r,next)){save();render();toast((at<0?'Queued ':'Removed ')+cards[r.b.hand[i]].name+' · '+effectChange(previous,preview(r)));}return;
  }
  if(act==='risk'&&r.phase==='battle'){
    if(togglePush(r)){
      save();render();const risk=pushInfo(r);
      toast(r.b.push?cards[risk.card].name+' · '+openings[turnOpening(r)]+' · '+risk.odds+'% success':'Steady play selected');
    }
    return;
  }
  if(act==='resolve'&&r.phase==='battle'){void command();return;}
  if(act==='swap'&&r.phase==='shop'&&r.field){
    if(buyReason(r,i))return;
    const offer=r.offers[i],choices=[...new Set(r.deck)].filter(card=>card!==offer.id);
    showDialog('Swap in '+cards[offer.id].name,'<p>Replace one card in your deck. '+cards[offer.id].name+' starts in your next hand.</p><label>Card to replace <select id="swapCard">'+choices.map(card=>removalOption(r,card)).join('')+'</select></label>'+btn('confirmSwap','Swap · '+offer.price+' supply','primary',!choices.length,'data-i="'+i+'"'));
    return;
  }
  if(act==='confirmSwap'){purchase(i,undefined,document.querySelector('#swapCard').value);return;}
  if(act==='buy'&&r.phase==='shop'){
    if(buyReason(r,i))return;
    if(r.offers[i].kind==='trim'){
      const ids=[...new Set(r.deck)];showDialog('Retire one card','<p class="hint">Remove one copy for the rest of this operation.</p><select aria-label="Card to retire" id="trim">'+ids.map(k=>removalOption(r,k)).join('')+'</select>'+btn('trim','Retire · 3 supply','primary',false,'data-i="'+i+'"'));return;
    }
    purchase(i);return;
  }
  if(act==='trim'){purchase(i,document.querySelector('#trim').value);return;}
  if(act==='march'&&atFork(r)){chooseRoute();return;}
  if((act==='march'||act==='path')&&march(r,act==='path'?id:undefined)){close();shopNote='';save();render(true);toast('New position · '+r.b.name);}
}
document.addEventListener('click',handle);
dialog.addEventListener('click',e=>{if(e.target===dialog)close();});
window.addEventListener('storage',e=>{if(e.key===saveKey&&!busy){const s=load(localStorage);raw=s.raw;data=s.data;close();render();toast('Campaign updated from another tab');}});
if(unavailable)warning='Autosave unavailable. Use Menu to export a backup.';
render(true);
