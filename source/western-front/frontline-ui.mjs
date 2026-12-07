import {signaturePath} from './frontline-signatures.mjs';
import {doctrines,boons,positions,positionFor,rewardPosition,rewardIntent,newRun,roll,order,undo,preview,commit,choose,valid} from './frontline-model.mjs';

const ftRoot=document.getElementById('frontline');
const ftDialog=document.getElementById('ftDialog');
const ftStore='foothold.frontline.dice.v1';
const ftNames={fire:'Fire',guard:'Guard',maneuver:'Maneuver'};
const ftMarks={fire:'✹',guard:'⬟',maneuver:'»'};
const ftArt=['pasture','depot','crossing','ridge','battery'];
const ftPips=[[],[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]];
const ftEscape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ftBoon=id=>boons.find(b=>b.id===id);
const ftDoctrine=id=>doctrines.find(d=>d.id===id);
let ftVeteran=false,ftUnlocked=false,ftSpeed=1;
let ftRun=null,ftPage='home',ftPick=doctrines[0].id,ftDie=-1,ftPlaying=false,ftSkip=false,ftSaveError='';
try{
  ftSpeed=[1,2,0].includes(Number(localStorage.getItem(ftStore+'.speed')))&&localStorage.getItem(ftStore+'.speed')!==null?Number(localStorage.getItem(ftStore+'.speed')):1;
  ftUnlocked=localStorage.getItem(ftStore+'.veteran')==='yes';
  const saved=JSON.parse(localStorage.getItem(ftStore));
  if(saved&&valid(saved)){ftRun=saved;if(saved.phase==='victory')ftUnlocked=true;}
  else if(saved)ftSaveError='This saved operation could not be opened.';
}catch{ftSaveError='Saved operation unavailable.';}
function ftSave(){
  try{localStorage.setItem(ftStore,JSON.stringify(ftRun));ftSaveError='';}
  catch{ftSaveError='This browser could not save your operation.';}
}
const ftNote=text=>{document.getElementById('ftLive').textContent=text;};
function ftPanel(title,html){
  ftDialog.querySelector('h2').textContent=title;
  ftDialog.querySelector('.ft-dialog-body').innerHTML=html;
  if(!ftDialog.open)ftDialog.showModal();
}
function ftButton(action,label,classes='',attrs=''){
  return '<button type="button" data-do="'+action+'" class="'+classes+'" '+attrs+'>'+label+'</button>';
}
function ftBrand(){
  return '<span class="ft-brand"><i aria-hidden="true">≋</i>FOOTHOLD</span>';
}
function ftHeader(right=''){
  return '<header class="ft-header">'+ftBrand()+'<span class="ft-edition">Frontline Dice</span><div class="ft-head-right">'+right+ftButton('menu','☰','ft-menu','aria-label="Open menu"')+'</div></header>';
}
function ftPipFace(value){
  return '<i aria-hidden="true" class="ft-pipface">'+(ftPips[value]||[]).map(pos=>'<i style="grid-area:'+Math.ceil(pos/3)+'/'+((pos-1)%3+1)+'"></i>').join('')+'</i>';
}
function ftHome(){
  const active=ftRun&&['battle','reward'].includes(ftRun.phase);
  return ftHeader()+'<section class="ft-landing"><div class="ft-cover-art"></div><div class="ft-landing-body"><h1>Frontline<br><em>Dice</em></h1><p>Read the enemy’s next move. Choose which orders to give with five dice.</p><div class="ft-landing-buttons">'+
    (active?ftButton('resume','Resume operation','ft-primary'):'')+ftButton('start',active?'New operation':'Start operation',active?'':'ft-primary')+'</div>'+
    (active?'<small>'+ftEscape(positionFor(ftRun).name)+' · '+ftRun.hp+' squad health</small>':'')+'</div></section>';
}
function ftSetup(){
  return ftHeader()+'<section class="ft-choice-page"><h1>Choose a doctrine</h1>'+ (ftUnlocked?'<div class="ft-row ft-mode">'+ftButton('standard','Standard','','aria-pressed="'+!ftVeteran+'"')+ftButton('veteran','Veteran · marked dice','','aria-pressed="'+ftVeteran+'"')+'</div>':'')+'<div class="ft-picker">'+doctrines.map((d,i)=>ftButton('doctrine','<i class="ft-medal" aria-hidden="true">'+['✹','⬟','»','✦'][i%4]+'</i><span><b>'+ftEscape(d.name)+'</b><small>'+ftEscape(d.description)+'</small></span>','ft-choice','data-id="'+d.id+'" aria-pressed="'+(ftPick===d.id)+'"')).join('')+'</div><div class="ft-row">'+ftButton('home','Back')+ftButton('deploy',ftRun&&['battle','reward'].includes(ftRun.phase)?'Replace run & deploy':'Deploy squad','ft-primary')+'</div></section>';
}
function ftHealth(name,value,max,foe){
  return '<div class="ft-hp '+(foe?'ft-foe':'')+'"><span>'+ftEscape(name)+'</span><b>'+value+'<small> / '+max+'</small></b><i><u style="width:'+Math.min(100,100*value/max)+'%"></u></i></div>';
}
function ftTroops(hp,max,foe){
  const n=Math.ceil(4*hp/max);
  return '<div class="ft-formation '+(foe?'ft-enemies':'ft-company')+'" aria-hidden="true">'+Array.from({length:n},(_,i)=>'<i class="ft-soldier" style="--j:'+i+';--kit:'+([2,3,0,1][i]*100/6)+'%;--uniform:'+((foe?5:([0,3,1,2][i]))*20)+'%"></i>').join('')+'</div>';
}
function ftField(p){
  const r=ftRun;
  const site=positionFor(r);
  const art=site.art||({bastion:'battery',tollhouse:'depot'})[site.id]||ftArt[r.stage%ftArt.length];
  return '<div class="ft-field" style="--terrain:url(art/sidefront-'+art+'.webp)"><div class="ft-battle-sky"></div><div class="ft-field-title"><span>Position '+(r.stage+1)+' / '+positions.length+'</span><h2>'+ftEscape(site.name)+'</h2>'+(site.rule?'<small class="ft-field-rule">'+ftEscape(site.rule)+'</small>':'')+'</div><div class="ft-cover"></div>'+ftTroops(r.hp,r.maxHp,false)+ftTroops(r.enemyHp,r.enemyMax,true)+'<div class="ft-fx" aria-hidden="true"></div><div class="ft-callout" hidden></div></div>'+
    '<div class="ft-vitals">'+ftHealth('Your squad',r.hp,r.maxHp,false)+ftHealth('Enemy force',r.enemyHp,r.enemyMax,true)+'</div>';
}
function ftDice(p){
  const r=ftRun;
  return '<div class="ft-rack" role="group" aria-label="Available dice">'+Array.from({length:5},(_,i)=>{
    const val=r.dice[i],marked=val&&val===p.intent.marked,assigned=r.orders.find(o=>o.index===i);
    return '<button data-die="'+i+'" class="ft-die '+(assigned?'ft-spent':'')+(marked?' ft-marked':'')+'" '+(!val||assigned||ftPlaying||r.orders.length>=2+Number(r.command>0)?'disabled':'')+' aria-label="Die '+(i+1)+(val?', '+val:' unrolled')+(marked?', marked die adds 4 to reply':'')+(assigned?', assigned to '+ftNames[assigned.key]:'')+'" aria-pressed="'+(i===ftDie)+'">'+
      (val?ftPipFace(val):'<span class="ft-blank">·</span>')+(assigned?'<i class="ft-die-order">'+ftMarks[assigned.key]+'</i>':'')+'</button>';
  }).join('')+'</div>';
}
function ftPossible(key){
  if(ftDie<0)return null;
  const r={...ftRun,orders:ftRun.orders.map(o=>({...o})),dice:[...ftRun.dice]};
  if(!order(r,key,ftDie))return null;
  return preview(r);
}
function ftOrders(p){
  return '<div class="ft-orders" role="group" aria-label="Assign selected die">'+Object.entries(ftNames).map(([key,name])=>{
    const assigned=ftRun.orders.find(o=>o.key===key),after=ftPossible(key);
    let detail=({fire:'Deal damage',guard:'Block reply',maneuver:ftRun.orders.some(o=>o.key==='fire')?'Flip · bank attack':'Flip die · set up Fire'})[key];
    if(assigned)detail='Die '+ftRun.dice[assigned.index]+' · order '+(ftRun.orders.indexOf(assigned)+1);
    else if(after){const step=after.steps.at(-1);detail=step?.detail||detail;}
    return '<button data-order="'+key+'" class="ft-command ft-'+key+'" '+(assigned||!after||ftPlaying?'disabled':'')+'><span><i aria-hidden="true">'+ftMarks[key]+'</i>'+name+'</span><small>'+ftEscape(detail)+'</small></button>';
  }).join('')+'</div>';
}
function ftQueue(p){
  const r=ftRun;
  const slots=Array.from({length:3},(_,i)=>{
    const s=p.steps[i];
    return s?'<div class="ft-queued ft-'+s.key+'"><b>'+ftEscape(ftNames[s.key])+' <strong>'+s.die+'</strong></b><small>'+ftEscape(s.link?(s.link==='match'?'Match':'Step')+' +'+(s.link==='match'?(r.doctrine==='echo'?6:3):(r.kit.includes('cadence')?5:2)):'')+'</small></div>':'<div class="ft-empty"><span>'+(i===2&&!r.command?'1 Command':['First','Second','Third'][i])+'</span></div>';
  });
  return '<div class="ft-queuehead"><b>Order sequence <em>· '+r.command+(p.nextCommand!==r.command?' → '+p.nextCommand:'')+' Command</em></b>'+ftButton('undo','Undo','ft-undo',r.orders.length>r.locked&&!ftPlaying?'':'disabled')+'</div><div class="ft-queue">'+slots.join('<i aria-hidden="true">›</i>')+'</div>';
}
function ftBattle(){
  const r=ftRun,p=preview(r),intent=p.intent;
  const started=r.rolls>0;
  const triggers=[...p.steps.flatMap(s=>s.procs||[]),...(p.procs||[])];
  const tally=new Map();
  for(const t of triggers)tally.set(t.name,(tally.get(t.name)||0)+1);
  const summary=[...tally].map(([name,n])=>name+(n>1?' ×'+n:'')).join(' · ');
  const triggered=triggers.length?ftButton('procs',ftEscape(summary)+' ›','ft-trigger','aria-label="Triggered effects · '+ftEscape(summary)+'"'):'';
  const flags=[r.stage===positions.length-1&&intent.name==='Close the gates'?(p.bellInterrupted?'Bell interrupted · next attack −6':'Link consecutive dice to cut the next attack by 6'):'',intent.watched?'Open with '+ftNames[intent.watched]+' again: +5 reply':'',intent.marked?'Die '+intent.marked+' adds 4 reply':''].filter(Boolean);
  const limit=2+Number(r.command>0);
  const canReroll=r.rolls===1&&r.orders.length<limit;
  const previous=r.orders.length?r.dice[r.orders.at(-1).index]:0;
  const selectedPower=ftDie>=0&&previous?Math.abs(previous-r.dice[ftDie]):null;
  const selectedLink=selectedPower===0?'Match +'+(r.doctrine==='echo'?6:3):selectedPower===1?'Step +'+(r.kit.includes('cadence')?5:2):'';

  return ftHeader(ftButton('kit',ftEscape(ftDoctrine(r.doctrine).name)+' · '+r.kit.length,'ft-kit')+'<span class="ft-round">Turn '+r.turn+'</span>')+'<div class="ft-battle"><section class="ft-theatre">'+ftField(p)+
    '<div class="ft-intent"><div><small>Incoming · '+ftEscape(intent.name)+'</small><b>'+intent.attack+' attack <em>·</em> '+intent.armor+' armor</b></div><div class="ft-upnext"><small>Next · '+ftEscape(p.nextIntent.name)+'</small><b>'+p.nextIntent.attack+' attack · '+p.nextIntent.armor+' armor</b></div></div>'+
    (flags.length?'<div class="ft-watch">'+ftEscape(flags.join(' · '))+'</div>':'')+ftQueue(p)+'</section><section class="ft-command-desk"><div class="ft-tray"><div class="ft-tray-head"><b>Order dice</b><span class="ft-tray-reserve">Bank '+r.carry+' → '+p.nextCarry+'</span>'+ftButton('rules','?','ft-help','aria-label="How orders and links work"')+'</div>'+ftDice(p)+
    '<div class="ft-status">'+(!started?'Roll to plan this turn.':ftPlaying?'Resolving orders…':r.orders.length&&p.enemyAfter===0?'Position clears · execute now.':r.orders.length===limit?'Orders ready · '+(p.commandCost?'spend 1 Command':p.nextCommand>r.command?'gain 1 Command':'execute to finish')+'.':ftDie>=0?(selectedLink?selectedLink:'Die '+r.dice[ftDie])+' · tap an order.':r.orders.length&&p.nextCommand>r.command?'Execute for +1 Command, or tap a die.':'Tap a die, then an order.')+'</div></div>'+
    ftOrders(p)+triggered+'<div class="ft-forecast"><div><small>Enemy health</small><b>'+r.enemyHp+' <i>→</i> <strong>'+p.enemyAfter+'</strong></b></div><div><small>Squad health</small><b>'+r.hp+' <i>→</i> <strong>'+p.hpAfter+'</strong></b></div></div>'+
    '<div class="ft-actions">'+(ftPlaying?ftButton('skip','Finish sequence','ft-primary'):!started?ftButton('roll','Roll five dice','ft-primary'):ftButton('roll',r.rolls===2?'Reroll used':'Reroll loose dice','','title="Keep assigned orders. This turn earns no Command." '+(canReroll?'':'disabled'))+ftButton('commit',(r.orders.length===1?'Execute 1 order':r.orders.length?'Execute '+r.orders.length+' orders':'Execute orders'),'ft-primary',r.orders.length?'':'disabled'))+'</div></section></div>';
}
function ftReward(){
  const r=ftRun;
  return ftHeader()+'<section class="ft-choice-page"><small class="ft-kicker">'+ftEscape(positionFor(r).name)+' secured</small><h1>Field supplies</h1><p>Choose your reward and next position together.</p><div class="ft-picker">'+r.offers.filter(id=>id!=='rest'||r.hp<r.maxHp).map((id,i)=>{
    const b=ftBoon(id),opening=rewardIntent(r,id),site=rewardPosition(r,id);
    const path=r.stage<positions.length-2?signaturePath(r.kit,id):null;
    const sources=b?.signature?r.kit.filter(g=>b.prerequisites.includes(g)).map(g=>ftBoon(g)?.name).join(' + '):'';
    return ftButton('choose','<i class="ft-medal" aria-hidden="true">'+(id==='rest'?'✚':['✹','⬟','»'][i%3])+'</i><span><b>'+ftEscape(b?.name||id)+'</b>'+(sources?'<small class="ft-signature">Signature · '+ftEscape(sources)+'</small>':'')+'<small>'+ftEscape(id==='rest'?'Squad health '+r.hp+' → '+Math.min(r.maxHp,r.hp+9):b?.description||'')+'</small>'+(path?'<small class="ft-path">'+ftEscape(path.name)+' path · '+path.count+'/'+path.needed+'</small>':'')+'<span class="ft-destination"><b>↗ '+ftEscape(site.name)+'</b>'+(site.rule?'<small>'+ftEscape(site.rule)+'</small>':'')+'<small>'+ftEscape(opening.name)+' · '+opening.attack+' attack / '+opening.armor+' armor</small></span></span>','ft-choice','data-id="'+id+'"');
  }).join('')+'</div></section>';
}
function ftEnd(){
  const r=ftRun,won=r.phase==='victory';
  return ftHeader()+'<section class="ft-landing"><div class="ft-cover-art"></div><div class="ft-landing-body"><small>Operation complete</small><h1>'+ (won?'Frontline<br><em>secured</em>':'Squad<br><em>withdrawn</em>')+'</h1><p>'+ (won?'All '+positions.length+' positions secured.':ftEscape(positionFor(r).name)+' held on turn '+r.turn+'.')+' '+ftEscape(ftDoctrine(r.doctrine)?.name||'')+' · '+r.kit.length+' upgrades.</p><div class="ft-landing-buttons">'+ftButton('start','New operation','ft-primary')+'<a href="game.html">Main game</a></div></div></section>';
}
function ftRender(){
  ftRoot.innerHTML=ftPage==='home'?ftHome():ftPage==='setup'?ftSetup():ftRun.phase==='battle'?ftBattle():ftRun.phase==='reward'?ftReward():ftEnd();
  if(ftSaveError){const msg=document.createElement('div');msg.className='ft-save-warning';msg.setAttribute('role','status');msg.textContent=ftSaveError;ftRoot.prepend(msg);}
}
function ftRules(){
  ftPanel('Field manual','<ol class="ft-rules"><li><b>Read the enemy intent.</b> Each turn ends with the displayed attack unless you defeat the position.</li><li><b>Roll, then assign.</b> Tap one die and one order. Use two different orders, or spend one Command to use all three.</li><li><b>Link your dice.</b> Equal neighbors add 3 power to the later die. Values one apart add 2. Fire deals attack, Guard blocks hits. Guard after Fire gains 2 block.</li><li><b>Flip a die with Maneuver.</b> A 1 becomes 6 power, a 6 becomes 1. Links still use the rolled number. Before Fire, it adds power to this attack. After Fire, it banks power +2 for your next hand.</li><li><b>Reroll or save Command.</b> Rerolling locks assigned orders and changes the loose dice. Execute up to two orders on the first roll to gain 1 Command, up to 2.</li></ol>'+ftBuild());
}
function ftBuild(){
  if(!ftRun)return '';
  const kit=ftRun.kit,rows=[ftDoctrine(ftRun.doctrine),...kit.map(ftBoon)].filter(Boolean).map(item=>{
    const path=signaturePath(kit,item.id);
    return '<p><b>'+ftEscape(item.name)+'</b> · '+ftEscape(item.description)+(path?'<small class="ft-path">'+ftEscape(path.name)+' path · '+path.count+'/'+path.needed+'</small>':'')+'</p>';
  });
  return '<div class="ft-build"><h3>Your doctrine &amp; kit</h3>'+rows.join('')+(kit.length?'<p>Two pieces on a signature path qualify your squad for that upgrade before the Bell Tower. One signature is offered.</p>':'')+'</div>';
}
function ftMenu(){
  ftPanel('Command menu','<div class="ft-menu-list">'+(ftPage!=='home'?ftButton('home','Frontline home'):'')+ftButton('rules','Field manual & kit')+ftButton('speed','Playback · '+(ftSpeed?ftSpeed+'×':'instant'))+(ftRun?.last?ftButton('receipt','Previous turn'):'')+'<a href="game.html">Main game · Supply Run</a></div>');
}
function ftProcText(procs){
  return (procs||[]).map(t=>t.name+' '+t.effect).join(' · ');
}
function ftReceipt(){
  const p=ftRun?.last;
  if(!p)return;
  ftPanel('Previous turn','<h3>'+ftEscape(p.enemy)+' · Turn '+p.turn+'</h3><ol class="ft-rules">'+p.steps.map(s=>'<li><b>'+ftEscape(ftNames[s.key])+' '+s.die+'</b> · '+ftEscape(s.detail)+(s.procs?.length?'<small class="ft-trigger">'+ftEscape(ftProcText(s.procs))+'</small>':'')+'</li>').join('')+'</ol><p>'+p.attack+' attack · '+(p.absorbed??Math.min(p.attack,p.intent.armor))+' absorbed'+(p.bypass?' · '+p.bypass+' piercing':'')+' · '+p.damage+' damage dealt.</p><p>'+p.block+' block against '+p.reply+' reply · '+p.loss+' health lost'+(p.procs?.length?' · '+ftEscape(ftProcText(p.procs)):'')+(p.counter?' · counter dealt '+p.counter:'')+(p.heal?' · recovered '+p.heal:'')+'.</p><p>Next hand · '+p.nextCarry+' attack banked, '+p.nextCommand+' Command.</p>');
}
async function ftExecute(){
  const old=ftRun,p=preview(old),snapshot=JSON.parse(JSON.stringify(old));
  if(!commit(old))return;
  if(old.phase==='victory'){
    ftUnlocked=true;try{localStorage.setItem(ftStore+'.veteran','yes');}catch{}
  }
  ftSave();ftPlaying=true;ftSkip=false;
  const finalState=old;
  ftRun=snapshot;ftRender();
  const field=ftRoot.querySelector('.ft-field'),caption=field.querySelector('.ft-callout'),fx=field.querySelector('.ft-fx');
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function stageHealth(value,foe){
    const vital=ftRoot.querySelector(foe?'.ft-hp.ft-foe':'.ft-hp:not(.ft-foe)'),max=foe?snapshot.enemyMax:snapshot.maxHp;
    vital.querySelector('b').firstChild.textContent=value;
    vital.querySelector('u').style.width=100*value/max+'%';
    const pieces=field.querySelector(foe?'.ft-enemies':'.ft-company');
    pieces.outerHTML=ftTroops(value,max,foe);
  }
  async function beat(kind,title,detail,effect,hit=null){
    if(ftSkip||!ftSpeed)return;
    field.dataset.beat=kind;caption.hidden=false;caption.innerHTML='<b>'+ftEscape(title)+'</b><span>'+ftEscape(detail)+'</span>';
    fx.innerHTML='<i class="ft-effect ft-fx-'+kind+'"></i>';
    if(hit){
      const number=document.createElement('b');
      number.className='ft-hit-number '+(hit.foe?'ft-outgoing':'ft-incoming');
      number.textContent='−'+hit.amount;
      fx.append(number);
    }
    ftNote(title+' '+detail);
    const now=performance.now(),duration=(hit?.followup?430:reduced?460:760)/ftSpeed;
    let applied=false;
    while(!ftSkip&&performance.now()-now<duration){
      if(!applied&&performance.now()-now>duration*.35){effect?.();applied=true;}
      await new Promise(resolve=>setTimeout(resolve,40));
    }
    if(!applied)effect?.();
    field.removeAttribute('data-beat');
  }
  async function damageBeats(kind,title,detail,before,after,foe){
    if(before<=after){await beat(kind,title,detail);return;}
    let hp=before;
    while(hp>after&&!ftSkip&&ftSpeed){
      const amount=Math.min(10,hp-after);
      const followup=hp!==before;
      hp-=amount;
      await beat(kind,title,detail,()=>stageHealth(hp,foe),{amount,foe,followup});
    }
  }
  try{
    let enemyHp=snapshot.enemyHp;
    const queued=ftRoot.querySelectorAll('.ft-queued');
    for(const [i,step] of p.steps.entries()){
      queued[i]?.classList.add('ft-resolving');
      const resolved=preview({...snapshot,orders:snapshot.orders.slice(0,i+1)});
      const names=(step.procs||[]).map(t=>t.name).join(' + ');
      const title=ftNames[step.key]+' '+step.die+(names?' · '+names:'');
      const nextHp=snapshot.enemyHp-resolved.directDamage;
      await damageBeats(step.key,title,step.detail,enemyHp,nextHp,true);
      enemyHp=nextHp;
      queued[i]?.classList.remove('ft-resolving');
    }
    if(p.reply>0)await damageBeats('reply',p.intent.name,Math.min(p.block,p.reply)+' of '+p.reply+' blocked',snapshot.hp,snapshot.hp-p.loss,false);
    if(p.counter)await damageBeats('fire','Shield Company · Counter','Through armor',enemyHp,p.enemyAfter,true);
    if(p.heal)await beat('guard','Field Dressing','Recover '+p.heal+' health',()=>stageHealth(p.hpAfter,false));
    if(p.enemyAfter===0)await beat('clear','Position secured',p.enemy);
  }finally{
    ftRun=finalState;ftPlaying=false;ftSkip=false;ftDie=-1;ftRender();
    ftNote(p.damage+' damage dealt, '+p.loss+' health lost.');
  }
}
document.addEventListener('click',async event=>{
  const el=event.target.closest('button');if(!el||el.disabled)return;
  const action=el.dataset.do;
  if(ftPlaying){if(action==='skip')ftSkip=true;return;}
  if(action==='close'){ftDialog.close();return;}
  if(action==='menu'){ftMenu();return;}
  if(action==='rules'){ftRules();return;}
  if(action==='kit'){ftPanel('Company kit',ftBuild());return;}
  if(action==='speed'){ftSpeed=ftSpeed===1?2:ftSpeed===2?0:1;try{localStorage.setItem(ftStore+'.speed',String(ftSpeed));}catch{}ftMenu();return;}
  if((action==='veteran'||action==='standard')&&ftPage==='setup'&&ftUnlocked){ftVeteran=action==='veteran';ftRender();return;}
  if(action==='receipt'){ftReceipt();return;}
  if(action==='procs'&&ftRun?.phase==='battle'){
    const p=preview(ftRun);
    const rows=p.steps.filter(s=>s.procs?.length).map(s=>'<li><b>'+ftNames[s.key]+' '+s.die+'</b><br>'+ftEscape(ftProcText(s.procs))+'</li>');
    if(p.procs?.length)rows.push('<li><b>Turn result</b><br>'+ftEscape(ftProcText(p.procs))+'</li>');
    ftPanel('Triggered effects','<ul class="ft-rules">'+rows.join('')+'</ul>');return;
  }
  if(action==='home'){ftDialog.close();ftPage='home';ftRender();return;}
  if(action==='resume'){ftPage='run';ftDie=-1;ftRender();return;}
  if(action==='start'){ftPage='setup';ftVeteran=false;ftPick=doctrines[0].id;ftRender();return;}
  if(action==='doctrine'){
    if(!ftDoctrine(el.dataset.id))return;
    ftPick=el.dataset.id;for(const b of ftRoot.querySelectorAll('[data-do=doctrine]'))b.setAttribute('aria-pressed',b===el);return;
  }
  if(action==='deploy'){
    ftRun=newRun(crypto.getRandomValues(new Uint32Array(1))[0],ftPick,ftVeteran);
    ftPage='run';ftDie=-1;ftSave();ftRender();return;
  }
  if(!ftRun||ftPage!=='run')return;
  if(action==='choose'&&choose(ftRun,el.dataset.id)){ftDie=-1;ftSave();ftRender();return;}
  if(ftRun.phase!=='battle')return;
  if(el.hasAttribute('data-die')){
    const index=Number(el.dataset.die);
    ftDie=ftDie===index?-1:index;ftRender();
    ftRoot.querySelector('[data-die="'+index+'"]')?.focus({preventScroll:true});return;
  }
  if(el.dataset.order&&ftDie>=0&&order(ftRun,el.dataset.order,ftDie)){ftDie=-1;ftSave();ftRender();return;}
  if(action==='undo'&&undo(ftRun)){ftDie=-1;ftSave();ftRender();return;}
  if(action==='roll'&&roll(ftRun)){ftDie=-1;ftSave();ftRender();ftRoot.querySelector('.ft-rack').classList.add('ft-rolling');return;}
  if(action==='commit'&&ftRun.orders.length)await ftExecute();
});
ftDialog.addEventListener('click',e=>{if(e.target===ftDialog)ftDialog.close();});
ftRender();
