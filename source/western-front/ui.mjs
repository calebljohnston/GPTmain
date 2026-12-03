import {readingPages} from './pages.mjs';
import {openReview,reviewOutcome,escapePlan} from './review.mjs';
import {battlefield,fieldSteps,playBattlefield} from './battlefield.mjs';
import {symbol,familyOf,familyTag,effectChip,cardEffects,pocketRule} from './display.mjs';
import {supportRoles,assistRule,specializations,issuedGear,fieldCourses,regionalRecord,trainRegion,officers,rivalAt,rivalGoal,atFork,openings,turnOpening,pushInfo,togglePush} from './campaign.mjs';
import {regions,fronts,variants,cards,hqItems,missions,rankText,contracts} from './content.mjs';
import {start,practicePosition,train,locked,spec,intent,orders,capacity,setPlan,preview,resolve,buyReason,buy,march,payout,settle} from './rules.mjs';
import {blank,decode,load,persist,saveKey} from './save.mjs';

const app=document.querySelector('#game'),dialog=document.querySelector('#dialog'),dialogBody=document.querySelector('#dialogBody'),notice=document.querySelector('#notice');
let entry,unavailable=false;
try{entry=load(localStorage);}catch{entry={data:blank(),raw:null};unavailable=true;}
let data=entry.data,raw=entry.raw,page='home',busy=false,warning=entry.recovered?'Recovered your last good autosave.':entry.broken?'The saved campaign could not be read. Restore a backup from the menu.':'';
const phoneLayout=matchMedia('(max-width:720px), (orientation:landscape) and (max-height:600px), (pointer:coarse)');
let toastTimer,shopNote='',lastView=null;
let drill=null,practiceReturn='home',practiceResult=null,practiceRoutes=new Set(),orderDraft=null;
let review=null;
function activeBattle(){return page==='practice'?drill:data.r;}
function storePlan(){if(page!=='practice')save();}
function startPractice(){
  if(page!=='practice'){practiceReturn=page;practiceRoutes.clear();}
  close();review=null;drill=practicePosition();practiceResult=null;page='practice';render(true);
}
function leavePractice(){
  close();review=null;drill=null;practiceResult=null;page=practiceReturn;render(true);
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(action,label,cls='',disabled=false,more='')=>'<button type="button" data-act="'+action+'" class="'+cls+'" '+(disabled?'disabled ':'')+more+'>'+label+'</button>';
const art=(name,cls='')=>'<i aria-hidden="true" class="sprite '+name+' '+cls+'"></i>';
const rank=(r,id)=>1+(r.rank[id]||0);
function toast(s){notice.textContent=s;notice.classList.remove('on');void notice.offsetWidth;notice.classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(()=>notice.classList.remove('on'),2350);}
function save(){
  if(unavailable){warning='Autosave is unavailable in this browser. Export a backup from Menu.';return;}
  try{raw=persist(localStorage,data,raw);}
  catch(e){warning=e.message.includes('Another tab')?e.message:'Autosave failed. Export a backup from Menu.';toast(warning);if(e.message.includes('Another tab')){const current=load(localStorage);data=current.data;raw=current.raw;page='home';}}
}
function showDialog(title,body){
  dialogBody.innerHTML='<div class="sheetHead">'+btn('close','Close','small dialogClose')+'<h2>'+esc(title)+'</h2></div><div class="sheetBody">'+body+'</div>';
  if(!dialog.open)dialog.showModal();
  fitReading();
}
function fitReading(){
  if(!phoneLayout.matches)return;
  if(dialog.open){
    const body=dialogBody.querySelector('.sheetBody'),head=dialogBody.querySelector('.sheetHead');
    if(body&&head)readingPages(body,window.innerHeight-head.offsetHeight-40);
  }else{
    const end=app.querySelector('.endCard');
    if(end)readingPages(end,window.innerHeight-end.getBoundingClientRect().top-12);
  }
}
function close(){orderDraft=null;if(dialog.open)dialog.close();}
function mast(){return '<header class="mast"><div class="brand"><i class="mark" aria-hidden="true"></i> Foothold <span>Western Front</span></div>'+(page==='practice'?btn('leavePractice','Leave<span class="longLeave">'+(review?' replay':' practice')+'</span>','small quiet',false,'aria-label="'+(review?'Leave replay':'Leave practice')+'"'):btn('menu','Menu','small quiet'))+'</header>';}
function home(){
  const r=data.r,active=r&&['shop','battle'].includes(r.phase),s=regions[data.sector];
  return '<section class="hero"><div class="heroInner"><div class="over">Normandy to the Bavarian Alps</div><h1>Western<br>Front</h1><p>Land in Normandy. Lead your company through France and into the Bavarian Alps.</p><div class="actions">'+
   (active?btn('resume','Resume '+esc(regions[r.sector].name),'primary')+'<span class="hint">Position '+(r.step+1)+' of 10 · '+r.troops+' troops · autosaved</span>':btn('start','Deploy to '+s.name,'primary'))+
   (r?.phase==='defeat'&&r.lastTurn?btn('review','Replay last defeat','quiet'):'')+btn('hq','Headquarters · '+data.hq.marks+' merits','quiet')+btn('practice','Practice battle','quiet')+btn('help','How to play','quiet')+'</div></div></section><div class="homeFoot"><span class="hint">5 operations · 50 positions · turn-based</span><a class="btn quiet small" href="game.html">Dice campaign</a></div>';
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
function trainingOffer(x){
  const h=data.hq,n=h.ranks[x.id]||0,cost=x.prices[n],lock=locked(x,h);
  const label=!cost?'Fully trained':lock||(h.marks<cost?'Need '+(cost-h.marks)+' more merits':'Train · '+cost+' merits');
  return '<section class="offer"><span class="badge">Rank '+n+' / '+x.prices.length+'</span><h3>'+x.name+'</h3><p class="hint">'+x.desc+'</p>'+btn('train',label,'',!cost||!!lock||h.marks<cost,'data-id="'+x.id+'"')+'</section>';
}
function compactHQ(){
  const h=data.hq,active=data.r&&['battle','shop'].includes(data.r.phase),rec=regionalRecord(h,data.sector),course=fieldCourses[rec.level];
  const tile=(action,name,note,id='')=>btn(action,'<b>'+name+'</b><small>'+note+'</small>','pickTile',false,id?'data-id="'+id+'"':'');
  return '<section class="phoneRoom"><header class="roomHead"><h1>Headquarters</h1><b>'+h.marks+' merits</b></header><div class="hqGrid roomGrid">'+
    tile('trainingInfo','Regional training',course?course.cost+' merits':'Complete','regional')+hqItems.map(x=>{
      const n=h.ranks[x.id]||0,cost=x.prices[n];return tile('trainingInfo',x.name,!cost?'Fully trained':locked(x,h)?'Locked · rank '+n:cost+' merits · rank '+n,x.id);
    }).join('')+tile('hqOperations','Operation',regions[data.sector].name)+tile('hqFormation','Formation',cards[data.formation].name)+'</div>'+
    '<footer class="roomFoot">'+btn('hqRecord','Service record','small quiet')+btn(active?'resume':'start',active?'Resume operation':'Deploy company','primary')+'</footer></section>';
}
function hqChoices(kind){
  const h=data.hq,active=data.r&&['shop','battle'].includes(data.r.phase);
  if(kind==='hqRecord'){
    showDialog('Service record','<div class="stack"><p>'+h.runs+' completed operations · '+h.wins+' victories.</p><p>Spend merits on permanent training. Earn one per cleared position, one for playing two turns and five more for winning.</p>'+
      h.history.slice(0,4).map(x=>'<p>'+regions[x.sector].name+' · '+x.won+'/10 · +'+x.marks+' merits</p>').join('')+'</div>');return;
  }
  const formationsView=kind==='hqFormation';
  const choices=formationsView?formations().map(id=>btn('formation',cards[id].name+(data.formation===id?' · Selected':''),'',data.formation===id||active,'data-id="'+id+'"')):
    regions.map((s,i)=>{const ok=i===0||h.cleared.includes(i-1);return btn('sector',s.name+(data.sector===i?' · Selected':ok?'':' · Locked'),'',!ok||active||i===data.sector,'data-i="'+i+'"');});
  showDialog(formationsView?'Starting formation':'Choose an operation','<div class="choiceGrid">'+choices.join('')+'</div>');
}
function hq(){
  if(phoneLayout.matches)return compactHQ();
  const h=data.hq,active=data.r&&['battle','shop'].includes(data.r.phase);
  return '<div class="sectionTitle"><div class="over">Between operations</div><h1 class="display" style="font-size:46px">Headquarters</h1><p class="muted">Merits buy permanent training. Earn one per cleared position, one for playing two turns, and five more for victory.</p></div>'+
    '<div class="spread"><strong class="balance">'+h.marks+' merits</strong><span class="hint">'+h.runs+' completed · '+h.wins+' victories</span></div>'+regionalTraining(h,data.sector)+'<div class="hqGrid">'+hqItems.map(trainingOffer).join('')+'</div>'+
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
  const lossLabel=review?'turn lost':page==='practice'?'practice lost':'operation lost';
  const verdict=p.win?'Position taken · no enemy reply':p.defeat?(p.endTroops===0?'Out of troops · '+lossLabel:'Time runs out · '+lossLabel):p.losses?'Enemy reply costs '+p.losses+(p.losses===1?' troop':' troops'):'Cover prevents all troop losses';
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
  const shortName={atlas:'Field atlas',colors:'Colors',driver:'Drivers',halftrack:'Half-track',rush:'March',smoke:'Smoke',relay:'Relay',twin:'Double issue'}[id];
  const title=shortName?'<span class="longTitle">'+c.name+'</span><span class="shortTitle">'+shortName+'</span>':c.name;
  return '<button type="button" class="card '+familyOf(id)+(queued?' picked':'')+'" data-act="card" data-i="'+i+'" aria-pressed="'+queued+'" '+(disabled?'disabled':'')+'>'+
    art(c.art,'art')+'<span class="cardTop">'+familyTag(id)+(rank(r,id)>1?'<small>R'+rank(r,id)+'</small>':'')+'</span><span class="name">'+title+'</span>'+
    cardEffects(id,r.rank)+'<span class="pocketRule">'+(id==='twin'?'<span class="longTitle">'+pocketRule(id,r.rank)+'</span><span class="shortTitle">M1 · '+(9+2*(r.rank.twin||0))+' hits</span>':pocketRule(id,r.rank))+'</span>'+(cardMod(r,id)?'<b class="modText">'+cardMod(r,id).text+'</b>':'')+
    '<span class="tap"><span>'+(queued?'✓ '+(k+1)+'<span class="undoLabel"> · Undo</span>':disabled?'<span class="portraitTap">Too few points</span><span class="wideOnly">Full</span>':'+<span class="queueWord"> Queue</span>')+'</span><span class="cardPrice">'+c.cost+'<span class="portraitTap">'+(c.cost===1?' point':' points')+'</span><span class="wideOnly">pt</span></span></span></button>';
}
function shortVerdict(p){
  if(p.win)return 'Capture · '+p.endTroops+' troops';
  if(p.defeat)return p.endTroops===0?'Out of troops':'Time runs out';
  if(p.losses)return 'Lose '+p.losses+(p.losses===1?' troop':' troops')+' · '+p.endTroops+' left';
  return 'All '+p.endTroops+' troops safe';
}
function compactForecast(r,p,risk){
  if(p.holding&&p.bank&&!p.defeat)return '<strong>Keep hand · '+(r.b.twoOrders?3:4)+' points next turn</strong><span>'+shortVerdict(p)+'</span>';
  if(!r.b.push||!risk)return '<span class="forecastTotals">'+effectChip('hits',p.hits)+effectChip('ground',p.ground)+effectChip('cover',p.cover)+'</span><strong>'+shortVerdict(p)+(p.assists.length?' · assist':'')+'</strong>';
  return [1,-1].map(sign=>'<span><b>'+(sign===1?risk.odds:100-risk.odds)+'%</b> '+shortVerdict(preview(r,r.b.plan,sign))+'</span>').join('');
}
function encounterNotes(r,p){
  const b=r.b,side=b.side?missions[b.side]:null;
  return (b.boss?'<p><b>Boss rule</b> · '+esc(b.rule)+' '+b.variant.name+' · '+b.variant.note+'</p>':'')+
    officerLine(r)+(r.contract?'<p><b>'+cards[r.contract].name+' contract</b> · '+(b.contractMet?'Sequence complete. Win to claim it.':p.earnsContract?'This plan completes the sequence.':contracts[r.contract])+'</p>':'')+
    (side?'<p><b>Optional · '+side.name+'</b> · '+(b.sideDone?'Completed':side.text)+'</p>':'');
}
function battle(r,practice=false){
  const b=r.b,e=intent(r),p=preview(r),left=capacity(r)-p.spent,risk=pushInfo(r);
  const early=!practice&&r.step===0&&data.hq.runs===0&&b.turn===1;
  const selected=b.plan.map(i=>cards[b.hand[i]].name);
  const key=(practice?'practice':'run')+'-'+r.seed+'-'+r.sector+'-'+r.step;
  const newEncounter=app.querySelector('.battle')?.dataset.encounter!==key;
  const entry=newEncounter?(lastView==='shop'?'fromCamp':'arriving'):'';
  const scene=battlefield(r,{forecast:p,entry,destination:practice||b.boss?'beyond':'camp'});
  const details=encounterNotes(r,p);
  return '<div class="battleHead"><div><div class="over">'+(review?'Final-turn replay · '+regions[r.sector].name:practice?'Practice battle':regions[r.sector].name+' · '+(b.boss?'Boss':'Position '+(r.step+1)+' / 10'))+'</div><h1>'+esc(b.name)+'</h1></div><div class="wideOnly turnClock">'+(b.turn===b.limit?'Last turn':'Turn '+b.turn+'/'+b.limit)+'</div>'+btn('briefing',b.boss?'Boss briefing':'Briefing','wideOnly small quiet')+'<div class="troops"><strong>'+r.troops+'</strong><div class="hint">troops left</div></div></div>'+
    '<div class="battle" data-encounter="'+key+'" data-turn="'+b.turn+'"><div class="field">'+scene+'<div class="boardInfo"><div class="missionGoal"><div class="objective">Reach <b>0 defense</b> or <b>'+b.target+' ground</b> by turn '+b.limit+'.</div><span>'+(b.turn===b.limit?'Last turn · '+b.limit+' of '+b.limit:'Turn '+b.turn+' of '+b.limit)+'</span></div>'+
    '<div class="meters">'+meter(symbol('hits')+' Defense<span class="wideOnly meterGoal"> to 0</span>',b.def,b.defense,false,p.spent&&!b.push?p.def:b.def)+meter(symbol('ground')+' Ground',b.ground,b.target,true,p.spent&&!b.push?p.endGround:b.ground)+'</div>'+
    (r.field?.support?.length?btn('support','Support · '+r.field.support.length,'small quiet rosterButton'):'')+'</div>'+
    '<div class="threat"><span class="fullThreat"><strong>'+e.name+'</strong> · Enemy threatens <b>'+e.loss+'</b> troop'+(e.loss===1?'':'s')+(e.retreat?' and retakes '+e.retreat+' ground':'')+(e.repair?' and repairs '+e.repair+' defense':'')+'. Each cover protects 1 troop.</span><span class="wideOnly enemyShort">Enemy threatens <b>'+e.loss+' troop'+(e.loss===1?'':'s')+'</b>'+(e.retreat?' · −'+e.retreat+' ground':'')+(e.repair?' · +'+e.repair+' defense':'')+'</span></div>'+
    (details?'<details class="fieldDetail" '+(b.boss||rivalAt(r)||r.contract?'open':'')+'><summary>Position details'+(b.boss?' · Boss':rivalAt(r)?' · Officer':r.contract?' · Contract':' · Bonus objective')+'</summary>'+details+'</details>':'')+
    (r.receipts.length&&b.turn>1?turnReport(r):'')+'</div>'+
    '<div class="handPanel"><div class="handHead"><h2>Your hand <small>'+b.hand.length+' cards</small></h2>'+btn('intel','Card key & rules','small quiet')+'</div>'+
    (review?'<p class="guide">Your original play · <b>'+esc(reviewPlanName(review.before,review.before.b.plan,review.before.b.push))+'</b>. Try a different play with the same hand and roll.</p>':'')+
    (!review&&(practice||early)&&b.twoOrders?'<p class="guide">'+(b.carried?'You saved a point. Spend up to 3 this turn.':'Spend 2 points on cards, or save one for next turn.')+'</p>':'')+
    '<div class="cardGrid '+(b.hand.length>6?'largeHand':'')+'" style="--hand-columns:'+Math.ceil(b.hand.length/2)+'">'+b.hand.map((id,i)=>handCard(r,id,i,left)).join('')+'</div></div></div>'+
    '<div class="planDock battleDock"><div class="wideOnly widePlan">'+btn('planInfo','Plan · '+p.spent+'/'+capacity(r),'small quiet')+'<div class="compactProjection" aria-live="polite">'+compactForecast(r,p,risk)+'</div></div><div class="planSummary"><div class="orders">'+p.spent+'/'+capacity(r)+' points</div><div class="queue">'+(selected.length>1?btn('order',esc(selected.join(' › '))+' <span>· Reorder</span>','queueOrder'):selected.length?esc(selected[0]):p.holding?(p.bank?'Keep hand · skip attack':'Skip attack'):'Squad attacks automatically')+(p.bank?(b.twoOrders&&!p.holding?' · fresh hand, ':' · ')+(b.twoOrders?3:4)+' points next turn':'')+'</div><div class="recap" aria-live="polite">'+
    (p.spent&&p.combos.length?'<div class="comboLine">'+esc(p.combos[p.combos.length-1])+'</div>':'')+(b.push?'':'<div class="turnTotals">'+effectChip('hits',p.hits)+effectChip('ground',p.ground)+effectChip('cover',p.cover)+'</div>')+turnForecast(r,p,risk)+(p.assists.length?'<div class="assistPreview">Assist · '+assistSummary(p.assists)+'</div>':'')+
    '</div></div><div class="dockActions">'+btn('readCard','Card info','wideOnly small quiet')+(risk?btn('risk',b.push?'Cancel risk':'Risk '+risk.axis+' · '+risk.odds+'%','small quiet',false,'aria-pressed="'+!!b.push+'"'):'')+btn('resolve',p.holding?'Hold position':b.push?'Roll & play':'Play turn','primary')+'</div></div>';
}
function briefing(r){
  const b=r.b,p=preview(r),e=intent(r);
  showDialog('Battle briefing','<div class="stack"><p><b>'+esc(b.name)+'</b> · '+esc(b.terrain)+'<br>Break defense to 0 or take '+b.target+' ground by turn '+b.limit+'. Keep at least one troop alive.</p>'+
    '<p><b>'+esc(e.name)+'</b> · Threatens '+e.loss+' troops.'+(e.retreat?' Retakes '+e.retreat+' ground.':'')+(e.repair?' Repairs '+e.repair+' defense.':'')+' Each cover protects one troop.</p>'+
    encounterNotes(r,p)+(review?'<p>Original play · '+esc(reviewPlanName(review.before,review.before.b.plan,review.before.b.push))+'</p>':'')+
    (b.turn>1&&r.receipts.length?turnReport(r):'')+(r.field?.support?.length?btn('support','Support roster','quiet'):'')+btn('intel','Card key & rules','quiet')+'</div>');
}
function readHand(r,i){
  const b=r.b,index=Number.isInteger(i)?Math.max(0,Math.min(i,b.hand.length-1)):0;
  const id=b.hand[index];if(!id)return;
  const chosen=b.plan.includes(index),blocked=!chosen&&cards[id].cost>capacity(r)-orders(r);
  showDialog(cards[id].name,'<div class="reader"><div>'+familyTag(id)+' · '+cards[id].cost+(cards[id].cost===1?' point':' points')+' · Rank '+rank(r,id)+'</div>'+
    cardEffects(id,r.rank)+(cardMod(r,id)?'<p class="feedback">'+esc(cardMod(r,id).text)+'</p>':'')+
    '<div class="readerPages">'+btn('readCard','Previous','small quiet',index===0,'data-i="'+(index-1)+'"')+'<b>'+(index+1)+' / '+b.hand.length+'</b>'+btn('readCard','Next','small quiet',index===b.hand.length-1,'data-i="'+(index+1)+'"')+'</div>'+
    btn('readerPlay',chosen?'Undo this card':blocked?'Too few points':'Queue this card','primary',blocked,'data-i="'+index+'"')+'</div>');
}
function planInfo(r){
  const b=r.b,p=preview(r),names=b.plan.map(i=>cards[b.hand[i]].name);
  showDialog('Your plan','<div class="stack"><p><b>'+esc(names.join(' → ')||(p.holding?'Hold position':'Squad attack'))+'</b> · '+p.spent+'/'+capacity(r)+' points</p>'+
    '<div>'+effectChip('hits',p.hits)+' '+effectChip('ground',p.ground)+' '+effectChip('cover',p.cover)+'</div><div>'+turnForecast(r,p,pushInfo(r))+'</div>'+
    (p.combos.length?'<p>'+esc(p.combos.join(' / '))+'</p>':'')+(p.assists.length?'<p>Assist · '+assistSummary(p.assists)+'</p>':'')+(p.bank?'<p>You carry 1 point into next turn.</p>':'')+(names.length>1?btn('order','Change play order','quiet'):'')+'</div>');
}
function turnReport(r){
  return '<details class="fieldDetail fieldReport"><summary>Last turn</summary><ol>'+r.receipts.map(line=>'<li>'+esc(line)+'</li>').join('')+'</ol></details>';
}
function retryReview(hint){
  close();drill=openReview(review.before);
  if(hint){setPlan(drill,hint.plan);if(hint.risk)togglePush(drill);}
  practiceResult=null;page='practice';render(true);
}
function reviewPlanName(r,plan,pushed){
  const names=plan.map(i=>cards[r.b.hand[i]].name);
  return (names.join(' → ')||(r.b.twoOrders?'Hold position':'Squad attack'))+(pushed?' · risk':'');
}
function reviewVerdict(p){
  if(p.win)return 'Position captured';
  if(!p.defeat)return 'Survived to next turn';
  return p.endTroops===0?'Out of troops':'Time ran out';
}
function chanceLine(p){
  return p.chance?'Rolled '+p.chance.roll+' against '+p.chance.odds+'% · '+(p.chance.success?'success':'miss'):'Steady play';
}
function reviewEnding(){
  const {before,original,hint}=review,{outcome,played,pushed}=practiceResult;
  const row=(name,a,b)=>'<tr><th scope="row">'+name+'</th><td>'+a+'</td><td>'+b+'</td></tr>';
  const stats='<table class="reviewStats"><thead><tr><td></td><th scope="col">Original</th><th scope="col">Replay</th></tr></thead><tbody>'+
    row('Result',reviewVerdict(original),reviewVerdict(outcome))+row('Troops left',original.endTroops,outcome.endTroops)+
    row('Defense left',original.def,outcome.def)+row('Ground',original.endGround+' / '+before.b.target,outcome.endGround+' / '+before.b.target)+
    (original.chance||outcome.chance?row('Risk',chanceLine(original),chanceLine(outcome)):'')+'</tbody></table>';
  let hintPanel=btn('reviewHint','Was there a way through?','quiet');
  if(hint===null)hintPanel='<p class="feedback">Every legal play lost from this hand, including risks with the same roll. The outcome was already decided before this turn began.</p>';
  else if(hint)hintPanel='<div class="panel stack"><p><b>'+esc(reviewPlanName(before,hint.plan,hint.risk))+'</b><br>'+reviewVerdict(hint.result)+' · '+hint.result.endTroops+' troops left.'+(hint.risk?' This play depends on the recorded roll.':'')+'</p>'+btn('tryHint','Try this plan','quiet')+'</div>';
  const playedName=played.map(id=>cards[id].name).join(' → ')||(before.b.twoOrders?'Hold position':'Squad attack');
  return '<section class="endCard stack"><div class="over">Final-turn replay · '+esc(before.b.name)+' · Turn '+before.b.turn+'</div><h1>'+reviewVerdict(outcome)+'</h1>'+
    '<p><b>Original</b> · '+esc(reviewPlanName(before,before.b.plan,before.b.push))+'<br><b>Replay</b> · '+esc(playedName)+(pushed?' · risk':'')+'</p>'+stats+
    '<p class="hint">This was a practice turn. Your operation and merits are saved.</p>'+hintPanel+
    '<div class="buttons2">'+btn('retryReview','Try another play','quiet')+btn('leavePractice',practiceReturn==='home'?'Back to title':'Back to debrief','primary')+'</div></section>';
}
function practiceEnding(){
  const {outcome:p,played}=practiceResult,b=drill.b;
  const pos=id=>played.indexOf(id);
  let tip='Try playing Spotter before Volley, or leading with Scouts before a Move.';
  if(pos('volley')>=0&&pos('volley')<pos('mark'))tip='Volley fired before Spotter marked the enemy. Try swapping their order and watch the hits.';
  else if(pos('scout')>=0&&played.slice(0,pos('scout')).some(id=>cards[id].type==='Move'))tip='A Move played before Scouts took the lead. Move Scouts earlier to gain extra ground.';
  else if(pos('smoke')>=0&&!p.win)tip='Smoke screen protects troops. Try leading with Scouts to make your movement cards take more ground.';
  const result=p.win?(p.struck===0?'You broke the defense':'You took the ground'):'The enemy held';
  const reply=p.win?'You captured before the enemy could reply.':p.defeat;
  const route=(key,name)=>'<span class="'+(practiceRoutes.has(key)?'good':'muted')+'">'+(practiceRoutes.has(key)?'✓ ':'○ ')+name+'</span>';
  return '<section class="endCard stack"><div class="over">Practice · Beach Exit</div><h1>'+result+'</h1><p>'+reply+'</p>'+
    '<div class="practiceStats"><span>Defense <b>'+p.def+'</b></span><span>Ground <b>'+p.endGround+'/'+b.target+'</b></span><span>Troops <b>'+p.endTroops+'/'+drill.max+'</b></span></div>'+
    (played.length?'<p class="hint">You played '+esc(played.map(id=>cards[id].name).join(' › '))+'.</p>':'')+
    (p.combos.length?'<p class="feedback">'+esc(p.combos.join(' · '))+'</p>':'')+
    turnReport(drill)+'<div class="practiceRoutes">'+route('defense','Defense broken')+route('ground','Ground taken')+'</div>'+
    '<p class="hint">'+(practiceRoutes.size===2?'You found both ways to capture.':practiceRoutes.has('ground')?'Can you break the defense with the same hand?':practiceRoutes.has('defense')?'Can you take all the ground with the same hand?':tip)+'</p>'+
    '<div class="buttons2">'+btn('practice','Replay battle','quiet')+btn('leavePractice',practiceReturn==='run'?'Back to operation':'Back to title','primary')+'</div></section>';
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
function offerContents(r,o,i){
  const [tag,title,desc,verb]=offerInfo(r,o),reason=buyReason(r,i);
  return (cards[o.id]?familyTag(o.id):'')+'<span class="badge">'+tag+'</span><h3>'+title+'</h3>'+
    (o.kind==='card'?cardEffects(o.id,r.rank):'')+(desc?'<p class="hint">'+desc+'</p>':'')+
    btn('buy',o.sold?'✓ Purchased':reason?reason+(reason==='Other path chosen'?'':' · '+o.price+' total'):verb+' · '+o.price+' supply','',!!reason,'data-i="'+i+'"')+
    (r.field&&o.kind==='card'&&!o.sold?btn('swap','Swap in · '+o.price+' supply','quiet small',!!reason,'data-i="'+i+'"'):'');
}
function compactShop(r,next,offers){
  return '<section class="phoneRoom shopRoom"><header class="roomHead"><h1>Field shop</h1><b>'+r.supply+' supply</b><span>'+r.troops+'/'+r.max+' troops</span></header>'+
    '<div class="shopGrid roomGrid">'+offers.map(({o,i})=>{
      const [,title,,verb]=offerInfo(r,o),reason=buyReason(r,i);
      return btn('inspectOffer','<small>'+esc(verb)+'</small><b>'+esc(title)+'</b><span>'+(o.sold?'✓ Purchased':o.price+' supply')+'</span>',
        'pickTile '+(cards[o.id]?familyOf(o.id)+' ':'')+(o.sold?'sold':reason?'unaffordable':o.kind==='contract'?'rare':''),false,'data-i="'+i+'" data-buyable="'+!reason+'"');
    }).join('')+'</div><footer class="roomFoot">'+btn('campNotes','Camp','small quiet')+btn('deck','Deck','small quiet')+
    btn('march',atFork(r)?'Choose route':'Enter '+esc(next.name),'primary')+'</footer></section>';
}
function shop(){
  const r=data.r,next=spec(r,r.step+1),offers=r.offers.map((o,i)=>({o,i})).sort((a,b)=>offerOrder(a)-offerOrder(b));
  if(phoneLayout.matches)return compactShop(r,next,offers);
  return '<section class="shopRoad">'+battlefield(r,{camp:true})+'<div class="shopBody"><div class="over">Position '+r.won+' secured · +'+r.lastPay+' supply</div><h1>'+esc(r.b.name)+'</h1>'+turnReport(r)+'</div></section>'+
    positionTrack(r)+'<div class="sectionTitle"><div class="spread"><h2>Field shop</h2>'+btn('deck','View deck','small quiet')+'</div><p class="hint">The last card you buy starts in your next hand. '+r.troops+'/'+r.max+' troops remain.</p></div>'+
    (atFork(r)?'<p class="guide"><b>Next · Route choice</b> · Recover at the field hospital or attempt the guarded depot for '+cards[r.field.issue].name+'.</p>':'<p class="guide"><b>Next · '+next.name+'</b> · '+esc(next.rule)+(next.variant?' '+next.variant.name+' · '+next.variant.note:'')+'</p>')+
    '<div class="shopGrid">'+offers.map(({o,i})=>'<section class="offer '+(o.sold?'sold ':'')+(o.kind==='contract'?'rare':'')+'">'+offerContents(r,o,i)+'</section>').join('')+'</div>'+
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
  return '<div class="endCard stack"><div class="over">'+region.name+' · Operation complete</div><h1>'+(!win?(r.lastTurn?(r.troops?'Time ran out':'Out of troops'):'Company recalled'):r.sector===4?'The front is won':region.name+' liberated')+'</h1><p>'+(!win?esc(r.reason):r.sector===4?'Your company reached the Alpine headquarters.':'The route to '+regions[r.sector+1].name+' is open.')+'</p><div class="row"><b>'+r.won+' / 10 positions</b> · <b class="gold">+'+r.score+' merits</b></div>'+turnReport(r)+(!win&&r.lastTurn?btn('review','Replay the final turn','quiet'):'')+nextLesson+'<div class="buttons2">'+btn('hq','Visit headquarters','primary')+(win&&r.sector<4?btn('advanceRegion','Deploy to '+regions[r.sector+1].name,'quiet'):btn('start','Replay '+regions[data.sector].name,'quiet'))+'</div></div>';
}
function render(scroll=false){
  const prev=app.querySelector(':focus'),f=prev?{act:prev.dataset.act,i:prev.dataset.i,id:prev.dataset.id}:null,x=window.scrollY;
  const previousBattle=app.querySelector('.battle')?.dataset;
  const handScroll=app.querySelector('.cardGrid')?.scrollLeft||0;
  const view=page==='practice'?(practiceResult?'practiceEnd':'battle'):page==='run'&&data.r?data.r.phase:page;
  const content=page==='practice'?(practiceResult?(review?reviewEnding():practiceEnding()):battle(drill,true)):page==='hq'?hq():page!=='run'||!data.r?home():data.r.phase==='battle'?battle(data.r):data.r.phase==='shop'?shop():ending();
  app.className='shell '+(view==='home'?'titleLaunch':view==='battle'?'arena':'warroom');
  app.innerHTML=mast()+(warning?'<p class="feedback" role="alert">'+esc(warning)+'</p>':'')+'<div class="viewBody '+(lastView!==view?'slide':'')+'">'+content+'</div>';
  if(scroll||lastView!==view)window.scrollTo(0,0);
  else{if(f&&f.act){const el=[...app.querySelectorAll('[data-act]')].find(e=>e.dataset.act===f.act&&e.dataset.i===f.i&&e.dataset.id===f.id);el?.focus({preventScroll:true});}window.scrollTo(0,x);}
  const nextBattle=app.querySelector('.battle')?.dataset;
  if(previousBattle&&nextBattle&&previousBattle.encounter===nextBattle.encounter&&previousBattle.turn===nextBattle.turn){
    app.querySelector('.cardGrid').scrollLeft=handScroll;
  }
  lastView=view;fitReading();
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
  const handRules=r&&!r.b.twoOrders?'This saved position uses its original three-point budget. Leave one point unused to carry it. The next position uses the new two-point budget.':'Draw six cards and spend two command points. A two-point card uses the whole turn. Spend just one point to draw a fresh hand with a third point. Hold position to keep your hand and gain 4 cover. Your squad skips its attack and you spend a turn to get that third point.';
  const key=(id,meaning)=>'<div class="keyRow">'+familyTag(id)+'<span>'+meaning+'</span></div>';
  showDialog(active?'Card key & rules':'How to play','<div class="stack howTo"><p>Capture each position before the last turn ends. You lose the operation if time runs out or your troop count reaches zero.</p>'+
    '<div class="keyList">'+key('rifle','Leads until replaced. Your lead attacks for free every turn.')+key('boots','Stays with your lead until you equip another item.')+key('move','Moves and Orders work once, in the order you queue them.')+'</div>'+
    '<div class="keyList"><div class="keyRow">'+effectChip('hits',1)+'<span>Removes 1 enemy defense. Win at 0 defense.</span></div><div class="keyRow">'+effectChip('ground',1)+'<span>Advances 1 space. Win when the ground meter fills.</span></div><div class="keyRow">'+effectChip('cover',1)+'<span>Prevents 1 troop loss if the enemy replies this turn.</span></div></div>'+
    '<p><b>Try Scouts → Advance.</b> Scouts take 2 ground. Advance takes 3, plus 1 because Scouts lead. Together they take 6 ground before the enemy replies.</p>'+
    '<details class="fieldDetail"><summary>Costs, bonuses &amp; chances</summary><p>'+handRules+' Troops and equipment stay in play for this position. Your deck reshuffles at the next position.</p><p>A + adds the printed amount. Bonuses stack when their conditions are met. A percentage shows the chance of a successful risk. Tap Risk to compare both outcomes before playing.</p></details>'+position+(page==='practice'?'':btn('practice','Practice battle','quiet'))+'</div>');
}
async function command(){
  const r=activeBattle(),b=r.b,practice=page==='practice',scene=document.querySelector('#scene');
  const before={def:b.def,defense:b.defense,ground:b.ground,target:b.target,turn:b.turn,enemy:intent(r).name};
  const played=b.plan.map(i=>b.hand[i]),pushed=!!b.push;
  const frames=[];
  busy=true;
  try{
    const p=resolve(r,frames,!practice),steps=fieldSteps(frames,p);
    r.receipts.push(...steps.filter(step=>step.frame.kind==='card').map(step=>step.title+' · '+step.detail));
    if(practice){
      if(review||p.win||p.defeat)practiceResult={outcome:p,played,pushed};
      if(!review&&p.win)practiceRoutes.add(p.struck===0?'defense':'ground');
    }else{settle(data.hq,r);save();shopNote='';}
    app.classList.add('resolving');
    app.querySelectorAll('button').forEach(button=>button.disabled=true);
    clearTimeout(toastTimer);notice.classList.remove('on');
    if(practice||(page==='run'&&r===data.r))await playBattlefield(scene,before,steps,p);
    if(!practice&&page==='run'&&r===data.r){
      if(p.win)toast(r.phase==='victory'?'Operation won · merits banked':'Position secured · field shop open');
      else if(r.phase==='battle')toast(p.holding?'Position held · same hand, 3 points':'Turn '+before.turn+' resolved · new hand drawn');
    }
  }finally{busy=false;render(true);}
}
function menu(){
  const r=data.r,active=r&&['battle','shop'].includes(r.phase);
  showDialog('Command menu','<div class="actions">'+(active?btn('resume','Resume operation','primary'):'')+btn('home','Title screen','quiet')+btn('hq','Headquarters','quiet')+btn('backup','Save backup','quiet')+(active?btn('retire','End this operation','danger'):'')+'<a class="btn quiet" href="game.html">Dice campaign</a><a class="btn quiet" href="raven-ridge.html">Earlier campaigns</a></div>');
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
  if(act==='review'&&data.r?.phase==='defeat'&&data.r.lastTurn){
    practiceReturn=page;
    review={before:data.r.lastTurn,original:reviewOutcome(data.r.lastTurn),hint:undefined};
    retryReview();return;
  }
  if(act==='retryReview'&&review){retryReview();return;}
  if(act==='reviewHint'&&review&&practiceResult){
    review.hint=escapePlan(review.before);render();return;
  }
  if(act==='tryHint'&&review?.hint){retryReview(review.hint);return;}
  if(act==='practice'){startPractice();return;}
  if(act==='leavePractice'){leavePractice();return;}
  if(act==='order'&&r?.phase==='battle'&&r.b.plan.length>1){orderDraft=[...r.b.plan];orderSheet();return;}
  if(act==='earlier'&&orderDraft&&i>0&&i<orderDraft.length){
    const [card]=orderDraft.splice(i,1);orderDraft.splice(i-1,0,card);orderSheet(card);return;
  }
  if(act==='applyOrder'&&orderDraft&&r?.phase==='battle'){
    if(setPlan(r,orderDraft)){storePlan();close();render();toast('Play order updated');}return;
  }
  if(act==='trainingInfo'){
    const item=hqItems.find(x=>x.id===id);
    showDialog('Training',item?trainingOffer(item):regionalTraining(data.hq,data.sector));return;
  }
  if(['hqOperations','hqFormation','hqRecord'].includes(act)){hqChoices(act);return;}
  if(act==='inspectOffer'&&r?.phase==='shop'){
    const o=r.offers[i];showDialog('Field shop · '+r.supply+' supply','<section class="offer">'+offerContents(r,o,i)+'</section>');return;
  }
  if(act==='campNotes'&&r?.phase==='shop'){
    const next=spec(r,r.step+1);
    showDialog('Field camp','<div class="stack"><p>'+esc(r.b.name)+' secured · +'+r.lastPay+' supply. '+r.won+'/10 positions.</p><p>The last card you buy starts in your next hand.</p><p><b>Next · '+esc(next.name)+'</b><br>'+esc(next.rule)+'</p>'+turnReport(r)+'</div>');return;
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
  if(act==='formation'&&formations().includes(id)){data.formation=id;close();save();render();toast(cards[id].name+' selected');return;}
  if(act==='sector'&&(i===0||data.hq.cleared.includes(i-1))){data.sector=i;close();save();render();toast(regions[i].name+' selected');return;}
  if(act==='regionTrain'){if(trainRegion(data.hq,data.sector)){close();save();render();toast('Regional training purchased for your next operation');}return;}
  if(act==='train'){if(train(data.hq,id)){close();save();render();toast('Permanent training purchased');}return;}
  if(!r)return;
  if(act==='support'){showDialog('Support roster',rosterBody(r));return;}
  if(act==='deck'){showDialog('Company deck',deckBody());return;}
  if(act==='readCard'){readHand(r,i);return;}
  if(act==='briefing'){briefing(r);return;}
  if(act==='planInfo'){planInfo(r);return;}
  if(act==='intel'){help(true);return;}
  if(act==='retire'){showDialog('End this operation?','<p>Return to headquarters with '+payout(r)+' merits. Your run deck and supply will be dismissed.</p><div class="buttons2">'+btn('close','Keep playing','quiet')+btn('retireYes','End operation','danger')+'</div>');return;}
  if(act==='retireYes'&&['battle','shop'].includes(r.phase)){
    if(!r.won&&r.turns<2){data.r=null;save();menuPage('home');return;}
    r.phase='defeat';r.reason='You recalled the company.';settle(data.hq,r);save();menuPage('run');return;
  }
  if((act==='card'||act==='readerPlay')&&r.phase==='battle'){
    if(act==='readerPlay')close();
    const previous=preview(r),at=r.b.plan.indexOf(i),next=at<0?[...r.b.plan,i]:r.b.plan.filter(k=>k!==i);
    if(setPlan(r,next)){storePlan();render();toast((at<0?'Queued ':'Removed ')+cards[r.b.hand[i]].name+' · '+effectChange(previous,preview(r)));}return;
  }
  if(act==='risk'&&r.phase==='battle'){
    if(togglePush(r)){
      storePlan();render();const risk=pushInfo(r);
      toast(r.b.push?cards[risk.card].name+' · '+openings[turnOpening(r)]+' · '+risk.odds+'% success':'Steady play selected');
    }
    return;
  }
  if(act==='resolve'&&r.phase==='battle'){
    const p=preview(r);
    if(p.holding&&p.defeat){
      const reason=p.endTroops===0?'The enemy will take your last troops even with the 4 cover from holding.':'This is your last turn. Holding spends it without taking the position.';
      showDialog('Holding will lose this '+(page==='practice'?'battle':'operation'),'<p>'+reason+'</p><div class="buttons2">'+btn('close','Choose cards','primary')+btn('holdAnyway','Hold anyway','quiet')+'</div>');
    }else void command();
    return;
  }
  if(act==='holdAnyway'&&r.phase==='battle'&&preview(r).holding){close();void command();return;}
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
document.fonts?.ready.then(fitReading);
window.addEventListener('resize',fitReading);
document.addEventListener('toggle',e=>{if(e.target.tagName==='DETAILS'&&(dialog.open||e.target.closest('.endCard')))fitReading();},true);
phoneLayout.addEventListener('change',()=>{if(!busy)render(true);});
window.addEventListener('storage',e=>{if(e.key===saveKey&&(!busy||page==='practice')){const s=load(localStorage);raw=s.raw;data=s.data;if(page!=='practice'){close();render();toast('Campaign updated from another tab');}}});
if(unavailable)warning='Autosave unavailable. Use Menu to export a backup.';
render(true);
