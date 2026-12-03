import {symbol,familyOf,familyTag,effectChip,cardEffects} from './display.mjs';
import {supportRoles,assistRule,specializations,issuedGear,fieldCourses,regionalRecord,trainRegion,officers,rivalAt,rivalGoal,atFork,openings,turnOpening,pushInfo,togglePush} from './campaign.mjs';
import {regions,fronts,variants,cards,hqItems,missions,rankText,contracts} from './content.mjs';
import {start,practicePosition,train,locked,spec,intent,orders,capacity,setPlan,preview,resolve,buyReason,buy,march,payout,settle} from './rules.mjs';
import {blank,decode,load,persist,saveKey} from './save.mjs';

const app=document.querySelector('#game'),dialog=document.querySelector('#dialog'),dialogBody=document.querySelector('#dialogBody'),notice=document.querySelector('#notice');
let entry,unavailable=false;
try{entry=load(localStorage);}catch{entry={data:blank(),raw:null};unavailable=true;}
let data=entry.data,raw=entry.raw,page='home',busy=false,warning=entry.recovered?'Recovered your last good autosave.':entry.broken?'The saved campaign could not be read. Restore a backup from the menu.':'';
let toastTimer,shopNote='',lastView=null;
let drill=null,practiceReturn='home',practiceResult=null,practiceRoutes=new Set(),orderDraft=null;
function activeBattle(){return page==='practice'?drill:data.r;}
function storePlan(){if(page!=='practice')save();}
function startPractice(){
  if(page!=='practice'){practiceReturn=page;practiceRoutes.clear();}
  close();drill=practicePosition();practiceResult=null;page='practice';render(true);
}
function leavePractice(){
  close();drill=null;practiceResult=null;page=practiceReturn;render(true);
}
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
function close(){orderDraft=null;if(dialog.open)dialog.close();}
function mast(){return '<header class="mast"><div class="brand"><i class="mark" aria-hidden="true"></i> Foothold <span>Western Front</span></div>'+(page==='practice'?btn('leavePractice','Leave practice','small quiet'):btn('menu','Menu','small quiet'))+'</header>';}
function home(){
  const r=data.r,active=r&&['shop','battle'].includes(r.phase),s=regions[data.sector];
  return '<section class="hero"><div class="heroInner"><div class="over">Normandy to the Bavarian Alps</div><h1>Western<br>Front</h1><p>Land in Normandy. Lead your company through France and into the Bavarian Alps.</p><div class="actions">'+
   (active?btn('resume','Resume '+esc(regions[r.sector].name),'primary')+'<span class="hint">Position '+(r.step+1)+' of 10 · '+r.troops+' troops · autosaved</span>':btn('start','Deploy to '+s.name,'primary'))+
   btn('hq','Headquarters · '+data.hq.marks+' merits','quiet')+btn('practice','Play a practice turn','quiet')+btn('help','How to play','quiet')+'</div></div></section><div class="homeFoot"><span class="hint">5 operations · 50 positions · turn-based</span><a class="btn quiet small" href="raven-ridge.html">Earlier campaigns</a></div>';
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
  const drawChange=Math.min(next.extra,2)-Math.min(previous.extra,2);
  if(drawChange)parts.push((drawChange>0?'+':'−')+Math.abs(drawChange)+' next draw');
  return parts.join(' · ')||'Plan changed';
}
function cardMod(r,id){return specializations[r.field?.mods?.[id]];}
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
  const verdict=p.win?'Position taken · no enemy reply':p.defeat?(p.endTroops===0?'Out of troops · operation lost':'Time runs out · operation lost'):p.losses?'Enemy reply costs '+p.losses+(p.losses===1?' troop':' troops'):'Cover prevents all troop losses';
  return '<strong class="'+(p.win||(!p.losses&&!p.defeat)?'good':'bad')+'">'+verdict+'</strong> · '+p.endTroops+' troops left';
}
function turnForecast(r,p,risk){
  if(!r.b.push||!risk)return resultSummary(r,p);
  const branch=(success)=>{
    const delta=success?4:-Math.min(p[risk.axis],3),chance=success?risk.odds:100-risk.odds;
    const result=preview(r,r.b.plan,success?1:-1);
    return '<div class="rollRange"><b class="'+(success?'good':'bad')+'">'+chance+'% · '+(delta>0?'+':'')+delta+' '+risk.axis+' · '+result[risk.axis]+' total</b><span>'+resultSummary(r,result)+'</span></div>';
  };
  return branch(true)+branch(false);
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
function handCard(r,id,i,left){
  const c=cards[id],k=r.b.plan.indexOf(i),queued=k>=0,disabled=!queued&&c.cost>left;
  return '<button type="button" class="card '+familyOf(id)+(queued?' picked':'')+'" data-act="card" data-i="'+i+'" aria-pressed="'+queued+'" '+(disabled?'disabled':'')+'>'+
    art(c.art,'art')+'<span class="cardTop">'+familyTag(id)+(rank(r,id)>1?'<small>R'+rank(r,id)+'</small>':'')+'</span><span class="name">'+c.name+'</span>'+
    cardEffects(id,r.rank)+(cardMod(r,id)?'<b class="modText">'+cardMod(r,id).text+'</b>':'')+
    '<span class="tap"><span>'+(queued?'✓ '+(k+1)+' · Undo':disabled?'Too few points':'+ Queue')+'</span><span>'+c.cost+(c.cost===1?' point':' points')+'</span></span></button>';
}
function battle(r,practice=false){
  const b=r.b,e=intent(r),p=preview(r),left=capacity(r)-p.spent,risk=pushInfo(r);
  const side=b.side?missions[b.side]:null;
  const early=!practice&&r.step===0&&data.hq.runs===0&&b.turn===1;
  const selected=b.plan.map(i=>cards[b.hand[i]].name);
  const scene='<div id="scene" class="scene '+b.art+'" style="--position:'+(8+45*b.ground/b.target)+'%">'+art(sprite(b.squad),'unit')+art(b.boss?'bunker':'house','target')+'<b class="flag">Objective</b><span class="caption">'+esc(b.terrain)+'</span></div>';
  const details=(b.boss?'<p><b>Boss rule</b> · '+esc(b.rule)+' '+b.variant.name+' · '+b.variant.note+'</p>':'')+
    officerLine(r)+(r.contract?'<p><b>'+cards[r.contract].name+' contract</b> · '+(b.contractMet?'Sequence complete. Win to claim it.':p.earnsContract?'This plan completes the sequence.':contracts[r.contract])+'</p>':'')+
    (side?'<p><b>Optional · '+side.name+'</b> · '+(b.sideDone?'Completed':side.text)+'</p>':'');
  return '<div class="battleHead"><div><div class="over">'+(practice?'Practice · one turn':regions[r.sector].name+' · '+(b.boss?'Boss':'Position '+(r.step+1)+' / 10'))+'</div><h1>'+esc(b.name)+'</h1></div><div class="troops"><strong>'+r.troops+'</strong><div class="hint">troops left</div></div></div>'+
    '<div class="battle"><div class="field">'+scene+'<div class="boardInfo"><div class="missionGoal"><b>Take the position</b><span>'+(b.turn===b.limit?'Last turn':'Turn '+b.turn+' of '+b.limit)+'</span></div>'+
    '<div class="objective">Break defense to <b>0</b> or take <b>'+b.target+' ground</b> by turn '+b.limit+'. Keep 1 troop alive.</div>'+
    '<div class="meters">'+meter(symbol('hits')+' Defense',b.def,b.defense,false,p.spent&&!b.push?p.def:b.def)+meter(symbol('ground')+' Ground',b.ground,b.target,true,p.spent&&!b.push?p.endGround:b.ground)+'</div>'+
    '<div class="kitline"><span>'+symbol('troop')+' '+cards[b.squad].name+' leads</span><span>'+symbol('equipment')+' '+(b.gear?cards[b.gear].name:'No equipment')+'</span>'+(r.field?.support?.length?btn('support','Support · '+r.field.support.length,'small quiet rosterButton'):'')+'</div></div>'+
    '<div class="threat"><strong>Enemy’s next move</strong> · '+e.name+'<br>If they hold, they threaten <b>'+e.loss+'</b> troop'+(e.loss===1?'':'s')+(e.retreat?' and retake '+e.retreat+' ground':'')+(e.repair?' and repair '+e.repair+' defense':'')+'. Each cover protects 1 troop.</div>'+
    (details?'<details class="fieldDetail" '+(b.boss||rivalAt(r)||r.contract?'open':'')+'><summary>Position details'+(b.boss?' · Boss':rivalAt(r)?' · Officer':r.contract?' · Contract':' · Bonus objective')+'</summary>'+details+'</details>':'')+
    (r.receipts.length&&b.turn>1?'<details class="fieldDetail"><summary>Last turn</summary><p>'+esc(r.receipts.join(' / '))+'</p></details>':'')+'</div>'+
    '<div class="handPanel"><div class="handHead"><h2>Your hand</h2>'+btn('intel','Card key & rules','small quiet')+'</div>'+
    (practice?'<p class="guide">Try to capture from this hand. Queue up to 3 cards. Tap a queued card to undo.</p>':early?'<p class="guide">'+(p.spent===0?'Tap cards in play order. Watch the forecast, then play your turn.':p.spent===1?'Add a second card to see how they work together.':'Tap a queued card to undo it.')+'</p>':'')+
    '<div class="cardGrid">'+b.hand.map((id,i)=>handCard(r,id,i,left)).join('')+'</div></div></div>'+
    '<div class="planDock"><div><div class="orders">Your plan · '+p.spent+'/'+capacity(r)+' command points</div><div class="queue">'+(selected.length>1?btn('order',esc(selected.join(' › '))+' <span>· Reorder</span>','queueOrder'):selected.length?esc(selected[0]):'Squad attacks automatically')+(p.bank?' · +1 point next turn':'')+'</div><div class="recap" aria-live="polite">'+
    (p.spent&&p.combos.length?'<div class="comboLine">'+esc(p.combos[p.combos.length-1])+'</div>':'')+(b.push?'':'<div class="turnTotals">'+effectChip('hits',p.hits)+effectChip('ground',p.ground)+effectChip('cover',p.cover)+'</div>')+turnForecast(r,p,risk)+(p.assists.length?'<div class="assistPreview">Assist · '+assistSummary(p.assists)+'</div>':'')+
    '</div></div><div class="dockActions">'+(risk?btn('risk',b.push?'Cancel risk':'Risk '+risk.axis+' · '+risk.odds+'%','small quiet',false,'aria-pressed="'+!!b.push+'"'):'')+btn('resolve',b.push?'Roll & play':'Play turn','primary')+'</div></div>';
}
function practiceEnding(){
  const {outcome:p,played}=practiceResult,b=drill.b;
  const pos=id=>played.indexOf(id);
  let tip='Try playing Spotter before Volley, or leading with Scouts before a Move.';
  if(pos('volley')>=0&&pos('volley')<pos('mark'))tip='Volley fired before Spotter marked the enemy. Try swapping their order and watch the hits.';
  else if(pos('scout')>=0&&played.slice(0,pos('scout')).some(id=>cards[id].type==='Move'))tip='A Move played before Scouts took the lead. Move Scouts earlier to gain extra ground.';
  else if(pos('smoke')>=0&&!p.win)tip='Smoke screen protects troops. Try leading with Scouts to make your movement cards take more ground.';
  const result=p.win?(p.struck===0?'You broke the defense':'You took the ground'):'The enemy held';
  const reply=p.win?'You captured before the enemy could reply.':p.losses?'The enemy reply cost '+p.losses+' troops. Time ran out.':'Your cover kept everyone safe. Time ran out.';
  const route=(key,name)=>'<span class="'+(practiceRoutes.has(key)?'good':'muted')+'">'+(practiceRoutes.has(key)?'✓ ':'○ ')+name+'</span>';
  return '<section class="endCard stack"><div class="over">Practice · Beach Exit</div><h1>'+result+'</h1><p>'+reply+'</p>'+
    '<div class="practiceStats"><span>Defense <b>'+p.def+'</b></span><span>Ground <b>'+p.endGround+'/'+b.target+'</b></span><span>Troops <b>'+p.endTroops+'/6</b></span></div>'+
    (played.length?'<p class="hint">You played '+esc(played.map(id=>cards[id].name).join(' › '))+'.</p>':'')+
    (p.combos.length?'<p class="feedback">'+esc(p.combos.join(' · '))+'</p>':'')+
    '<div class="practiceRoutes">'+route('defense','Defense broken')+route('ground','Ground taken')+'</div>'+
    '<p class="hint">'+(practiceRoutes.size===2?'You found both ways to capture.':practiceRoutes.has('ground')?'Can you break the defense with the same hand?':practiceRoutes.has('defense')?'Can you take all the ground with the same hand?':tip)+'</p>'+
    '<div class="buttons2">'+btn('practice','Retry this hand','quiet')+btn('leavePractice',practiceReturn==='run'?'Back to operation':'Back to title','primary')+'</div></section>';
}
function orderSheet(focusCard){
  const r=activeBattle(),before=preview(r),after=preview(r,orderDraft);
  const changed=orderDraft.some((id,i)=>id!==r.b.plan[i]);
  const rows=orderDraft.map((id,i)=>{
    const name=cards[r.b.hand[id]].name;
    return '<li><b>'+esc(name)+'</b>'+(i?btn('earlier','Move earlier','small quiet',false,'data-i="'+i+'" data-card="'+id+'" aria-label="Move '+esc(name)+' earlier"'):'')+'</li>';
  }).join('');
  const difference=effectChange(before,after);
  const carries=[];
  if(!after.win&&!after.defeat){
    if(after.squad!==before.squad)carries.push(cards[after.squad].name+' leads');
    if(after.gear!==before.gear&&after.gear)carries.push(cards[after.gear].name+' equipped');
    if(after.bank!==before.bank)carries.push(after.bank?'1 command point carried':'No command point carried');
  }
  showDialog('Play order','<p class="hint">The top card plays first.</p><ol class="orderList">'+rows+'</ol>'+
    '<div class="orderForecast" aria-live="polite"><p>'+effectChip('hits',after.hits)+' '+effectChip('ground',after.ground)+' '+effectChip('cover',after.cover)+'</p>'+
    '<p>'+resultSummary(r,after)+'</p>'+(carries.length?'<p class="hint">Next turn · '+esc(carries.join(' · '))+'</p>':'')+(changed&&difference!=='Plan changed'?'<p class="orderDifference">Change from current plan · '+esc(difference)+'</p>':'')+
    (after.combos.length?'<p class="hint">'+esc(after.combos.join(' / '))+'</p>':'')+'</div>'+
    (r.b.push?'<p class="hint">Forecast assumes steady play. Changing the order clears the risk on your last card.</p>':'')+
    btn('applyOrder','Use this order','primary',!changed));
  if(focusCard!==undefined)(dialogBody.querySelector('[data-card="'+focusCard+'"]')||dialogBody.querySelector('[data-act="applyOrder"]:not(:disabled)')||dialogBody.querySelector('[data-act="close"]')).focus({preventScroll:true});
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
        return [signed?'Company squad':'Squad recruit',c.name,signed?'Add a copy to draw this squad more often. ':'Adds its card and one assist per position. '+assistRule(id),signed?'Add copy':'Recruit squad'];
      }
      return ['Add to deck',c.name,'','Add card'];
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
    '<div class="shopGrid">'+r.offers.map((o,i)=>({o,i})).sort((a,b)=>offerOrder(a)-offerOrder(b)).map(({o,i})=>{const [tag,title,desc,verb]=offerInfo(r,o),reason=buyReason(r,i);return '<section class="offer '+(o.sold?'sold ':'')+(o.kind==='contract'?'rare':'')+'">'+(cards[o.id]?familyTag(o.id):'')+'<span class="badge">'+tag+'</span><h3>'+title+'</h3>'+(o.kind==='card'?cardEffects(o.id,r.rank):'')+(desc?'<p class="hint">'+desc+'</p>':'')+btn('buy',o.sold?'✓ Purchased':reason?reason+(reason==='Other path chosen'?'':' · '+o.price+' total'):verb+' · '+o.price+' supply','',!!reason,'data-i="'+i+'"')+(r.field&&o.kind==='card'&&!o.sold?btn('swap','Swap in · '+o.price+' supply','quiet small',!!reason,'data-i="'+i+'"'):'')+'</section>';}).join('')+'</div>'+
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
  const view=page==='practice'?(practiceResult?'practiceEnd':'battle'):page==='run'&&data.r?data.r.phase:page;
  const content=page==='practice'?(practiceResult?practiceEnding():battle(drill,true)):page==='hq'?hq():page!=='run'||!data.r?home():data.r.phase==='battle'?battle(data.r):data.r.phase==='shop'?shop():ending();
  app.className='shell '+(view==='home'?'titleLaunch':view==='battle'?'arena':'warroom');
  app.innerHTML=mast()+(warning?'<p class="feedback" role="alert">'+esc(warning)+'</p>':'')+'<div class="'+(lastView!==view?'slide':'')+'">'+content+'</div>';
  if(scroll||lastView!==view)window.scrollTo(0,0);
  else{if(f&&f.act){const el=[...app.querySelectorAll('[data-act]')].find(e=>e.dataset.act===f.act&&e.dataset.i===f.i&&e.dataset.id===f.id);el?.focus({preventScroll:true});}window.scrollTo(0,x);}
  lastView=view;
}
function deckBody(){
  const r=data.r,counts={};for(const id of r.deck)counts[id]=(counts[id]||0)+1;
  return rosterBody(r)+'<p class="hint">'+r.deck.length+' cards · ranks and purchases last for this operation.</p><div class="deckRows">'+Object.entries(counts).map(([id,n])=>'<div><b>'+familyTag(id)+' '+n+' × '+cards[id].name+'</b> · Rank '+rank(r,id)+'<br><span class="hint">'+cardEffects(id,r.rank)+(cardMod(r,id)?' '+cardMod(r,id).text:'')+'</span></div>').join('')+'</div>';
}
function help(active=false){
  const r=active?activeBattle():null;
  let position='';
  if(r){
    const b=r.b,p=preview(r),region=regions[r.sector],v=variants[r.variant];
    position='<details class="fieldDetail"><summary>This position &amp; risk odds</summary><p><b>'+esc(b.terrain)+'</b> · '+esc(b.rule)+'</p><p><b>'+region.boss+'</b> · '+region.rule+' '+v.note+'</p>'+
      (r.field?'<p><b>'+openings[turnOpening(r)]+'</b> · This turn, risking '+turnOpening(r)+' starts at 60% success. Other effects start at 40%. An earlier Spotter adds 15 percentage points for hits, Scouts for ground, or Engineers for cover. A success adds 4 to the effect. A miss removes up to 3.</p>':'')+
      (p.combos.length?'<p><b>Active combos</b> · '+esc(p.combos.join(' / '))+'</p>':'')+((r.field?.issued||r.field?.status==='captured')&&r.step>0?'<p>Your company starts each remaining position with '+cards[issuedGear[r.formation]].name+' equipped.</p>':'')+'</details>'+(page==='practice'?'':btn('deck','View company deck','quiet'));
  }
  const key=(id,meaning)=>'<div class="keyRow">'+familyTag(id)+'<span>'+meaning+'</span></div>';
  showDialog(active?'Card key & rules':'How to play','<div class="stack howTo"><p>Capture each position before the last turn ends. You lose the operation if time runs out or your troop count reaches zero.</p>'+
    '<div class="keyList">'+key('rifle','Leads until replaced. Your lead attacks for free every turn.')+key('boots','Stays with your lead until you equip another item.')+key('move','Moves and Orders work once, in the order you queue them.')+'</div>'+
    '<div class="keyList"><div class="keyRow">'+effectChip('hits',1)+'<span>Removes 1 enemy defense. Win at 0 defense.</span></div><div class="keyRow">'+effectChip('ground',1)+'<span>Advances 1 space. Win when the ground meter fills.</span></div><div class="keyRow">'+effectChip('cover',1)+'<span>Prevents 1 troop loss if the enemy replies this turn.</span></div></div>'+
    '<p><b>Try Scouts → Advance.</b> Scouts take 2 ground. Advance takes 3, plus 1 because Scouts lead. Together they take 6 ground before the enemy replies.</p>'+
    '<details class="fieldDetail"><summary>Costs, bonuses &amp; chances</summary><p>Spend command points to queue cards. Leave a point unused and you carry one to next turn. Troops and equipment stay in play for this position. Your deck reshuffles at the next position.</p><p>A + adds the printed amount. Bonuses stack when their conditions are met. A percentage shows the chance of a successful risk. Tap Risk to compare both outcomes before playing.</p></details>'+position+(page==='practice'?'':btn('practice','Play a practice turn','quiet'))+'</div>');
}
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
async function command(){
  const r=activeBattle(),old=r.b,oldTurn=old.turn,scene=document.querySelector('#scene');
  const steps=old.plan.map((id,i)=>({name:cards[old.hand[id]].name,change:effectChange(preview(r,old.plan.slice(0,i)),preview(r,old.plan.slice(0,i+1)))}));
  const practiceCards=page==='practice'?old.plan.map(i=>old.hand[i]):null;
  busy=true;const p=resolve(r);
  if(page==='practice'){
    practiceResult={outcome:p,played:practiceCards};
    if(p.win)practiceRoutes.add(p.struck===0?'defense':'ground');
  }else{settle(data.hq,r);save();shopNote='';}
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
  if(practiceResult)return;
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
  const act=el.dataset.act,i=Number(el.dataset.i),id=el.dataset.id,r=activeBattle();
  if(act==='practice'){startPractice();return;}
  if(act==='leavePractice'){leavePractice();return;}
  if(act==='order'&&r?.phase==='battle'&&r.b.plan.length>1){orderDraft=[...r.b.plan];orderSheet();return;}
  if(act==='earlier'&&orderDraft&&i>0&&i<orderDraft.length){
    const [card]=orderDraft.splice(i,1);orderDraft.splice(i-1,0,card);orderSheet(card);return;
  }
  if(act==='applyOrder'&&orderDraft&&r?.phase==='battle'){
    if(setPlan(r,orderDraft)){storePlan();close();render();toast('Play order updated');}return;
  }
  if(act==='help'){help();return;}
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
  if(act==='intel'){help(true);return;}
  if(act==='retire'){showDialog('End this operation?','<p>Return to headquarters with '+payout(r)+' merits. Your run deck and supply will be dismissed.</p><div class="buttons2">'+btn('close','Keep playing','quiet')+btn('retireYes','End operation','danger')+'</div>');return;}
  if(act==='retireYes'&&['battle','shop'].includes(r.phase)){
    if(!r.won&&r.turns<2){data.r=null;save();menuPage('home');return;}
    r.phase='defeat';r.reason='You recalled the company.';settle(data.hq,r);save();menuPage('run');return;
  }
  if(act==='card'&&r.phase==='battle'){
    const previous=preview(r),at=r.b.plan.indexOf(i),next=at<0?[...r.b.plan,i]:r.b.plan.filter(k=>k!==i);
    if(setPlan(r,next)){storePlan();render();toast((at<0?'Queued ':'Removed ')+cards[r.b.hand[i]].name+' · '+effectChange(previous,preview(r)));}return;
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
window.addEventListener('storage',e=>{if(e.key===saveKey&&(!busy||page==='practice')){const s=load(localStorage);raw=s.raw;data=s.data;if(page!=='practice'){close();render();toast('Campaign updated from another tab');}}});
if(unavailable)warning='Autosave unavailable. Use Menu to export a backup.';
render(true);
