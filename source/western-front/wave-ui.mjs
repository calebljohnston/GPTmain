import {waveBoxes,waveFaces,waveNew,waveSetPlan,waveHold,waveRoll,waveFile,waveFinal,wavePreview,waveScores,waveUpper,waveTotal,waveReserve,waveReserveStep,waveFire,waveRestore} from './wave-model.mjs';
import {waveMount} from './wave-field.mjs';
import {tdStamp} from './triad-dice.mjs';

const bwId=id=>document.getElementById(id);
const bwDialog=bwId('bwDialog');
const bwSlot='foothold.breakthrough.v1',bwSpdSlot='foothold.breakthrough.speed',bwChoiceSlot='foothold.breakthrough.choice';
const bwEsc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const bwCase=s=>s[0].toUpperCase()+s.slice(1);
const bwQty=(n,word)=>n+' '+word+(n===1?'':'s');
const bwBoxName=k=>waveBoxes.find(b=>b.key===k)?.name||'Box';
const bwBoxLabels={upper1:'Ones',upper2:'Twos',upper3:'Threes',upper4:'Fours',upper5:'Fives',upper6:'Sixes',triple:'3-kind',quads:'4-kind',fullHouse:'House',smallStraight:'Sm str',largeStraight:'Lg str',five:'Yahtzee',chance:'Chance'};
const bwRules={triple:'Three or more alike score the sum of all five dice.',quads:'Four or more alike score the sum of all five dice.',fullHouse:'Three alike plus a pair score 25.',smallStraight:'Four consecutive numbers score 30.',largeStraight:'Five consecutive numbers score 40.',five:'Five alike score 50.',chance:'Any five dice score their sum.'};
const bwPipPositions=[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
function bwRead(key){try{return window.localStorage.getItem(key)}catch{return null}}
function bwPut(key,value){try{window.localStorage.setItem(key,value);return true}catch{return false}}
function bwParse(text){try{return waveRestore(JSON.parse(text))}catch{return null}}
function bwNewRun(){return waveNew(crypto.getRandomValues(new Uint32Array(1))[0])}
let bwToken=bwRead(bwSlot);
const bwCurrent=bwParse(bwToken),bwPrevious=bwCurrent?null:bwParse(bwRead(bwSlot+'.previous'));
let bwRun=bwCurrent||bwPrevious||bwNewRun();
let bwMessage=bwPrevious?'Recovered previous autosave':bwToken&&!bwCurrent?'Save unreadable · restore a copy in Menu':null;
let bwBusy=false,bwPlaybackNumber=0,bwSpeed=Number(bwRead(bwSpdSlot))||1,bwChoice='',bwRestore=null;
if(![1,2,3].includes(bwSpeed))bwSpeed=1;
function bwLoadChoice(){
  bwChoice='';
  try{
    const p=JSON.parse(bwRead(bwChoiceSlot));
    if(p&&p.seed===bwRun.seed&&p.hand===bwRun.hand&&waveBoxes.some(b=>b.key===p.key)&&!Object.hasOwn(bwRun.boxes,p.key))bwChoice=p.key;
  }catch{}
}
bwLoadChoice();
function bwSave(next){
  const current=bwRead(bwSlot);
  if(current!==bwToken){
    const newer=bwParse(current)||bwParse(bwRead(bwSlot+'.previous'));
    if(newer){bwRun=newer;bwToken=current;bwLoadChoice();bwMessage='A newer saved hand is open';return false}
    bwToken=current;
  }
  const text=JSON.stringify(next);
  if(text===current)return true;
  if(current&&bwParse(current))bwPut(bwSlot+'.previous',current);
  if(bwPut(bwSlot,text))bwToken=text;
  else bwMessage='Storage unavailable · use Menu to copy a save';
  return true;
}
if(!bwToken&&bwSave(bwRun))bwToken=bwRead(bwSlot);
const bwMap=waveMount(bwId('bwMap'),{onRoute:value=>bwPlan(value,bwRun.order)});
function bwSelected(r=bwRun){
  if(bwChoice&&!Object.hasOwn(r.boxes,bwChoice))return bwChoice;
  if(!r.rolls||r.phase!=='play')return null;
  const scores=waveScores(r),open=waveBoxes.filter(b=>!Object.hasOwn(r.boxes,b.key));
  const combo=['five','largeStraight','fullHouse','quads','smallStraight','triple'].find(k=>scores[k]&&!Object.hasOwn(r.boxes,k));
  const upper=open.filter(b=>b.key.startsWith('upper')).sort((a,b)=>scores[b.key]/Number(b.key.slice(5))-scores[a.key]/Number(a.key.slice(5))||scores[b.key]-scores[a.key]);
  if(combo)return combo;
  if(upper[0]&&scores[upper[0].key]>=2*Number(upper[0].key.slice(5)))return upper[0].key;
  if(!Object.hasOwn(r.boxes,'chance'))return 'chance';
  return upper.find(b=>scores[b.key]>0)?.key||open[0]?.key||null;
}
function bwPips(n){return '<span class="bw-pips">'+bwPipPositions[n].map(cell=>'<i style="grid-area:'+(1+Math.floor(cell/3))+'/'+(1+cell%3)+'"></i>').join('')+'</span>'}
function bwDice(r,throwing=false){
  return [r.dice.slice(0,3),r.dice.slice(3)].map((ds,g)=>'<div class="bw-dice-group" style="--count:'+ds.length+'" role="group" aria-label="'+(g?'Number dice':'Squad dice')+'">'+ds.map((face,j)=>{
    const i=g?3+j:j,special=!g,def=special&&face?waveFaces[face]:null;
    const blank=face===null,caption=blank?(special?'Squad':'Number'):special?def.name:String(face);
    const graphic=blank?'<span class="bw-blankmark" aria-hidden="true">'+(special?'✦':'·')+'</span>':g?bwPips(face):tdStamp(face,def.kind,false);
    const state=bwBusy||blank||r.rolls>=3||r.phase!=='play';
    return '<button class="bw-die'+(special?' bw-special':'')+(blank?' bw-blank':'')+(throwing&&!r.held[i]?' bw-rolling':'')+'" data-wave="hold" data-index="'+i+'" aria-label="'+
      bwEsc((special?'Squad':'Number')+' die '+(j+1)+', '+(blank?'unrolled':caption)+(r.held[i]?', held':', free'))+'" aria-pressed="'+r.held[i]+'" aria-disabled="'+state+'"'+
      '><span class="bw-face" aria-hidden="true">'+graphic+'</span><small>'+caption+'</small></button>';
  }).join('')+'</div>').join('');
}
function bwCard(r,receipt){
  const n=Object.keys(r.boxes).length,scores=r.rolls?waveScores(r):{},picked=bwSelected(r),show=r.phase==='play'&&r.rolls>0;
  bwId('bwCount').textContent=n+'/13 filed';
  bwId('bwTotal').textContent=waveTotal(r)+' pts';
  bwId('bwUpper').textContent='Upper '+waveUpper(r)+'/63 · '+(waveUpper(r)>=63?'35 earned':'+35 bonus');
  const reserve=waveReserve(r);
  const projected=show&&picked?waveReserve({...r,boxes:{...r.boxes,[picked]:scores[picked]}}):reserve;
  bwId('bwReserve').textContent='Final push · '+(projected>reserve?reserve+' → ':'')+bwQty(projected,'section')+' ›';
  return [waveBoxes.slice(0,6),waveBoxes.slice(6)].map(list=>'<div class="bw-card-row" style="--count:'+list.length+'">'+list.map(b=>{
    const used=Object.hasOwn(r.boxes,b.key),value=used?r.boxes[b.key]:show?scores[b.key]:null;
    const pickedNow=!used&&b.key===picked&&r.phase==='play';
    const label=b.name+', '+(used?'filed for '+value:value!==null?'can score '+value+' points':'open')+(pickedNow?', selected':'');
    const justFiled=receipt?.kind==='file'&&receipt.key===b.key;
    return '<button class="bw-box'+(used?' bw-used':'')+(justFiled?' bw-just-filed':'')+'" data-wave="box" data-key="'+b.key+'" title="'+bwEsc(label)+'" aria-label="'+bwEsc(label)+'" aria-pressed="'+pickedNow+'"'+(bwBusy||r.phase!=='play'||used?' disabled':'')+'><small>'+bwBoxLabels[b.key]+'</small><b>'+(used?'✓ ':'')+(value===null?'–':value)+'</b></button>';
  }).join('')+'</div>').join('');
}
function bwAction(key,title,sub,primary,disabled=false,full=false){
  return '<button data-wave="'+key+'" class="'+(primary?'bw-primary':'bw-secondary')+(full?' bw-full':'')+'"'+(disabled?' disabled':'')+'><strong>'+bwEsc(title)+'</strong><small>'+bwEsc(sub)+'</small></button>';
}
function bwActions(r){
  if(bwBusy)return bwAction('busy','Wave advancing','Watch the field or tap Skip',false,true,true);
  if(r.phase==='won'||r.phase==='lost')return bwAction('debrief','Debrief',waveTotal(r)+' card points',false)+bwAction('new','New run','Fresh battlefield',true);
  if(r.phase==='final')return bwAction('final','Launch final push',bwQty(waveReserve(r),'section')+' · '+bwCase(r.route),true,bwBusy,true);
  const selected=bwSelected(r),scores=r.rolls?waveScores(r):{};
  const canRoll=r.rolls<3&&!r.held.every(Boolean),canFile=r.rolls>0&&!!selected;
  return bwAction('roll',r.rolls===3?'Throws used':r.held.every(Boolean)?'All dice held':r.rolls?'Reroll free dice':'Roll dice',
    r.rolls===3?'Choose your score':r.held.every(Boolean)?'Release a die to reroll':'Throw '+(r.rolls+1)+' of 3',!canFile,!canRoll)+
    bwAction('file','Score & send',canFile?bwBoxName(selected)+' · '+bwQty(scores[selected],'pt'):'Roll to build your wave',canFile,!canFile);
}
function bwPostName(id){return bwRun.posts.find(p=>p.id===id)?.name||'Post'}
function bwHit(p,short=false){
  if(!p)return '';
  const hits=p.events.filter(e=>e.type==='post'&&e.damage);
  if(p.depotDamage)return p.depotDamage+' depot damage';
  if(hits.length){const hit=hits.at(-1);return bwPostName(hit.id)+(hit.after===0?' cleared':' −'+hit.damage+(short?'':' HP'))}
  const stop=p.events.find(e=>e.type==='stop');
  if(stop)return 'Stopped at '+bwPostName(stop.id);
  return p.sections?'No depot damage':'Score filed';
}
function bwPlanLine(r){
  if(r.phase==='final'){
    const p=wavePreview(r);
    return 'Final push forecast · '+bwHit(p,true)+' · '+p.afterDepot+' HP left';
  }
  if(r.rolls&&r.phase==='play'){
    const p=wavePreview(r);
    return 'Forecast · '+p.force+' force → '+bwHit(p,true);
  }
  return (r.order==='assault'?'Assault clears posts':'Sprint passes posts under fire')+' · '+bwCase(r.route);
}
function bwResultHeadline(p){
  if(!p)return 'Reach the depot in 13 hands';
  if(p.kind==='final')return 'Final push · '+bwHit(p);
  if(p.kind==='file')return bwBoxName(p.key)+' filed for '+p.points+(p.bonus?' + '+p.bonus+' bonus':'')+(p.sections?' · '+bwHit(p,true):' points');
  return 'Wave '+p.hand+'.'+p.roll+' · '+bwHit(p);
}
function bwReport(r,receipt=null){
  let title=bwMessage||bwResultHeadline(r.last),line=bwPlanLine(r);
  if(r.phase==='won'){title='Depot captured';line=Object.keys(r.boxes).length+'/13 boxes filed · '+waveTotal(r)+' points';}
  if(r.phase==='lost'){title='The depot held · '+r.depot+' HP left';line='Card complete · '+waveTotal(r)+' points';}
  if(r.phase==='final'){title='Scorecard complete · choose your final route';}
  if(r.phase==='play'&&!bwMessage){
    if(r.rolls)title='Choose a score, then send your wave';
    else if(!r.last){title='Capture the enemy depot';line='Roll your dice. Score the hand to send your wave.';}
  }
  if(receipt&&bwBusy){
    title=receipt.kind==='final'?'Final reserve advancing':bwBoxName(receipt.key)+' · '+bwQty(receipt.points,'pt')+' · Wave advancing';
    line=bwCase(receipt.route)+' · '+bwCase(receipt.order)+' · '+receipt.force+' force';
  }
  bwId('bwReport').innerHTML='<strong>'+bwEsc(title)+'</strong><small>'+bwEsc(line)+'</small>';
}
function bwRender(displayRun=bwRun,receipt=null,rolling=false){
  const r=bwRun;
  const moving=bwBusy&&receipt;
  bwId('bwHand').textContent=(moving?receipt.kind==='final':r.phase==='final')?'Final push':'Hand '+(moving?receipt.hand:r.hand)+' / 13';
  const visibleDepot=bwBusy&&receipt?receipt.beforeDepot:r.depot;
  bwId('bwDepotText').textContent=visibleDepot+' / '+r.maxDepot;
  bwId('bwDepotBar').style.width=(100*visibleDepot/r.maxDepot)+'%';
  document.querySelector('[data-wave="menu"]').disabled=bwBusy;
  bwId('bwThrow').textContent=moving?bwQty(receipt.sections,'section')+' deployed':displayRun.phase==='play'?(displayRun.rolls===3?'Set complete · choose your score':displayRun.rolls?'Tap dice to hold · '+displayRun.rolls+'/3 thrown':'Up to 3 throws per hand'):'';
  bwId('bwRouteLabel').textContent=r.order==='sprint'?'Route · incoming fire':'Route · post health';
  for(const b of document.querySelectorAll('[data-wave="route"],[data-wave="order"]')){
    if(b.dataset.wave==='route'){
      const posts=displayRun.posts.filter(p=>p.route===b.dataset.value);
      const hp=posts.reduce((n,p)=>n+p.hp,0),fire=posts.reduce((n,p)=>n+waveFire(p),0);
      const label=bwCase(b.dataset.value)+' · '+(r.order==='sprint'?fire+' fire':hp+' HP');
      b.innerHTML=bwCase(b.dataset.value)+' <small>'+((r.order==='sprint'?fire:hp))+'</small>';
      b.setAttribute('aria-label',label);b.title=bwCase(b.dataset.value)+' · '+hp+' post HP · '+fire+' fire';
    }
    b.setAttribute('aria-pressed',String(r[b.dataset.wave]===b.dataset.value));
    b.disabled=bwBusy||!['play','final'].includes(r.phase);
  }
  const reserve=r.phase==='final'&&!bwBusy?wavePreview(r):receipt?.kind==='final'?receipt:r.last?.kind==='final'?r.last:null;
  bwId('bwTrayLabel').textContent=reserve?'Final reserve':'Dice';
  bwId('bwDice').classList.toggle('bw-reserve-tray',!!reserve);
  if(reserve){
    bwId('bwThrow').textContent=waveTotal(r)+' card points';
    bwId('bwDice').innerHTML='<div class="bw-muster"><b>'+bwQty(reserve.sections,'section')+'</b><span>'+reserve.perSection+' force each · '+reserve.evasion+' evasion</span></div>';
  }else bwId('bwDice').innerHTML=bwDice(displayRun,rolling);
  bwId('bwCard').innerHTML=bwCard(r,receipt);
  bwId('bwActions').innerHTML=bwActions(r);
  bwId('bwPlayback').innerHTML=bwBusy?'<button data-wave="speed" aria-label="Playback speed">'+bwSpeed+'×</button><button data-wave="skip">Skip ›</button>':'';
  bwReport(r,receipt);
  if(!bwBusy)bwMap.draw(r);
}
function bwPlan(route,order){
  if(bwBusy)return;
  const next=structuredClone(bwRun);
  if(waveSetPlan(next,route,order)&&bwSave(next)){bwRun=next;bwMessage=null}
  bwRender();
}
function bwSheet(title,html){
  bwId('bwDialogTitle').textContent=title;bwId('bwDialogBody').innerHTML=html;
  if(!bwDialog.open)bwDialog.showModal();
  bwId('bwDialogBody').scrollTop=0;
}
function bwClose(){if(bwDialog.open)bwDialog.close()}
function bwSheetBtn(key,title,primary=false){return '<button data-wave="'+key+'" class="'+(primary?'bw-primary':'bw-secondary')+'">'+bwEsc(title)+'</button>'}
function bwMenu(){bwSheet('Breakthrough','<div class="bw-sheet-actions">'+bwSheetBtn('help','How to play')+bwSheetBtn('guide','Dice & field guide')+
  bwSheetBtn('backup','Copy or restore save')+bwSheetBtn('new','New run')+'<a class="bw-link" href="game.html">Main game</a></div>')}
function bwHelp(){bwSheet('How to play','<p><b>Destroy the depot at the far end of either path.</b> Both routes lead to the same target.</p>'+
  '<h3>Build your hand</h3><p>Take up to three throws. Tap any squad or number dice you want to keep, then reroll the others. The troops wait while you roll.</p>'+
  '<h3>Score &amp; send</h3><p>Tap an open scorecard box and choose your route and orders. Press <b>Score &amp; send</b> to bank those points and launch all three sections together with this set of dice. You can send after any throw.</p>'+
  '<h3>Pick a route</h3><p>Assault spends force on the posts and permanently weakens them. Sprint runs past the posts and takes fire. Force that makes it through hits the depot.</p>'+
  '<h3>The final push</h3><p>Use a different box each hand, including a zero when you need one. Once all 13 are filled, your card score musters the final reserve. Choose its route and orders, check the forecast, then send it. You win if the depot falls.</p>')}
function bwDieInfo(index){
  const face=bwRun.dice[index];
  if(face===null){bwGuide();return}
  if(index<3){const f=waveFaces[face];bwSheet(f.name+' die','<p>'+bwEsc(f.detail)+'</p><div class="bw-sheet-actions">'+bwSheetBtn('guide','All squad faces')+'</div>');return}
  const scores=waveScores(bwRun),matches=waveBoxes.filter(b=>!Object.hasOwn(bwRun.boxes,b.key)&&scores[b.key]>0);
  bwSheet('Number die · '+face,'<p>This die counts toward the five-number hand. Tap it once to keep its face for the next throw.</p><div class="bw-list">'+matches.map(b=>'<div><b>'+b.name+'</b><span>'+scores[b.key]+' pts</span></div>').join('')+'</div>');
}
function bwGuide(){bwSheet('Dice & field guide','<p>A soldier can carry one weapon. Tap a die to hold or release it. Press and hold a face for its details. Squad faces and number combinations set a section’s force.</p>'+
  Object.values(waveFaces).map(f=>'<h3>'+bwEsc(f.name)+'</h3><p>'+bwEsc(f.detail)+'</p>').join('')+
  '<h3>Road and ridge</h3><p>Posts lose firepower as they take damage. The ridge costs extra force when assaulting. Sprinting trades force for a chance to bypass both posts.</p><div class="bw-list">'+bwRun.posts.map(p=>'<div><b>'+bwEsc(p.name)+'</b><span>'+bwCase(p.route)+' · '+p.hp+' HP · '+waveFire(p)+' fire</span></div>').join('')+'</div>')}
function bwCardInfo(){
  const count=Object.keys(bwRun.boxes).length,upper=waveUpper(bwRun);
  const k=bwSelected(),points=k&&bwRun.rolls?waveScores(bwRun)[k]:null;
  const chosen=k?'<h3>'+bwEsc(bwBoxName(k))+'</h3><p>'+bwEsc(bwRules[k]||'Score the sum of all dice showing this number.')+(points!==null?' This hand scores '+points+'.':'')+'</p>':'';
  bwSheet('Scorecard & reserve','<p>'+count+' of 13 boxes filed. Choose one open box per hand. A filled box, including a zero, stays used.</p>'+
    '<div class="bw-list"><div><b>Upper section</b><span>'+upper+' / 63 · '+(upper>=63?'35 bonus earned':'35 bonus at 63')+'</span></div><div><b>Total</b><span>'+waveTotal(bwRun)+' pts</span></div><div><b>Final reserve</b><span>'+bwQty(waveReserve(bwRun),'section')+'</span></div></div>'+
    '<p>Your final push starts with '+bwRun.reserveBase+' sections. Every '+waveReserveStep+' card points adds one more. The upper bonus counts toward the reserve.</p>'+chosen);
}
function bwReceiptInfo(){
  const r=bwRun,p=r.last,preview=wavePreview(r);
  if(!p&&!preview){bwHelp();return}
  function breakdown(report){
    const details=report.events.filter(e=>e.type!=='stop').map(e=>{
      const label=e.type==='depot'?'Depot':bwPostName(e.id);
      const outcome=e.type==='pass'?'Bypassed · '+e.loss+' force lost':e.before+' → '+e.after+' HP';
      return '<div><b>'+bwEsc(label)+'</b><span>'+bwEsc(outcome)+'</span></div>';
    }).join('');
    return '<p>'+bwCase(report.route)+' · '+bwCase(report.order)+' · '+bwQty(report.sections,'section')+'</p>'+
      (report.sections?'<p>'+report.terms.map(t=>bwEsc(t.name)+' '+t.value).join(' + ')+' = <b>'+report.perSection+' force per section</b>.</p>'+
      '<p>'+report.sections+' × ('+report.perSection+' force − '+report.travelCost+' travel) = <b>'+report.force+' force</b>.</p>':'')+
      '<div class="bw-list">'+details+'</div>';
  }
  bwSheet('Wave report',(preview?'<h3>'+(r.phase==='final'?'Final push forecast':'If you send this hand')+'</h3>'+breakdown(preview):'')+(p?'<h3>Last wave · '+bwEsc(bwResultHeadline(p))+'</h3>'+breakdown(p):''));
}
function bwDebrief(){bwSheet(bwRun.phase==='won'?'Depot captured':'Depot held','<div class="bw-list"><div><b>Depot</b><span>'+bwRun.depot+' / '+bwRun.maxDepot+' HP</span></div><div><b>Scorecard</b><span>'+Object.keys(bwRun.boxes).length+' / 13 filed · '+waveTotal(bwRun)+' pts</span></div><div><b>Posts cleared</b><span>'+bwRun.posts.filter(p=>p.hp===0).length+' / '+bwRun.posts.length+'</span></div></div>')}
function bwNewConfirm(){
  bwSheet('Start a new run?','<p>This replaces this battlefield and scorecard. To keep a copy, use the save option in the menu.</p><div class="bw-sheet-actions">'+bwSheetBtn('confirm-new','Start new run',true)+bwSheetBtn('close','Keep this run')+'</div>');
}
function bwBackup(){
  bwRestore=null;bwSheet('Breakthrough save','<p>Copy this save, or paste a Breakthrough save to restore it.</p><textarea id="bwBackupText" aria-label="Breakthrough backup text"></textarea><div class="bw-sheet-actions">'+bwSheetBtn('copy','Copy save')+bwSheetBtn('restore','Check pasted save')+'</div><p class="bw-status" role="status" id="bwBackupStatus"></p>');
  bwId('bwBackupText').value=JSON.stringify(bwRun);
}
function bwRestoreCheck(){
  const text=bwId('bwBackupText').value;
  const candidate=text.length<=16000?bwParse(text):null;
  if(!candidate){bwId('bwBackupStatus').textContent='This is not a valid Breakthrough save.';return}
  bwRestore=candidate;
  bwSheet('Restore this run?','<p>Hand '+candidate.hand+' · '+waveTotal(candidate)+' points · depot '+candidate.depot+' / '+candidate.maxDepot+'. Restoring replaces the current run.</p><div class="bw-sheet-actions">'+bwSheetBtn('confirm-restore','Restore run',true)+bwSheetBtn('close','Keep current run')+'</div>');
}
function bwPick(key){
  if(!waveBoxes.some(b=>b.key===key)||Object.hasOwn(bwRun.boxes,key)||bwRun.phase!=='play')return;
  bwChoice=key;bwPut(bwChoiceSlot,JSON.stringify({seed:bwRun.seed,hand:bwRun.hand,key}));bwMessage=null;bwRender();
}
async function bwDispatch(action){
  if(bwBusy)return;
  const prev=bwRun,next=structuredClone(prev),k=bwSelected();
  const report=action==='roll'?waveRoll(next):action==='final'?waveFinal(next):waveFile(next,k);
  if(!report)return;
  bwMessage=null;
  if(!bwSave(next)){bwRender();return}
  bwRun=next;
  if(action==='roll'){bwRender(next,null,true);return}
  if(action==='file')bwChoice='';
  if(!report.sections){bwRender();return}
  const seq=++bwPlaybackNumber;
  bwBusy=true;
  bwRender(prev,report);
  try{await bwMap.play(prev,next,report,{speed:bwSpeed})}
  finally{if(seq===bwPlaybackNumber){bwBusy=false;bwRender()}}
}
async function bwClick(event){
  const button=event.target.closest('[data-wave]');
  if(!button||button.disabled)return;
  const key=button.dataset.wave;
  if(key==='skip'){bwMap.finish();return}
  if(key==='speed'){bwSpeed=bwSpeed%3+1;bwPut(bwSpdSlot,String(bwSpeed));bwMap.setSpeed(bwSpeed);button.textContent=bwSpeed+'×';return}
  if(bwBusy)return;
  if(['roll','file','final'].includes(key)){await bwDispatch(key);return}
  if(key==='route'){bwPlan(button.dataset.value,bwRun.order);return}
  if(key==='order'){bwPlan(bwRun.route,button.dataset.value);return}
  if(key==='hold'){
    if(button.getAttribute('aria-disabled')==='true')return;
    bwMessage=null;
    const next=structuredClone(bwRun);
    if(waveHold(next,Number(button.dataset.index))&&bwSave(next))bwRun=next;
    bwRender();return;
  }
  if(key==='box'){bwPick(button.dataset.key);return}
  if(key==='menu'){bwMenu();return}
  if(key==='guide'){bwGuide();return}
  if(key==='help'){bwHelp();return}
  if(key==='cardinfo'){bwCardInfo();return}
  if(key==='receipt'){bwReceiptInfo();return}
  if(key==='debrief'){bwDebrief();return}
  if(key==='close'){bwClose();return}
  if(key==='new'){bwNewConfirm();return}
  if(key==='backup'){bwBackup();return}
  if(key==='restore'){bwRestoreCheck();return}
  if(key==='copy'){
    const box=bwId('bwBackupText');box.value=JSON.stringify(bwRun);box.select();
    try{await navigator.clipboard.writeText(box.value);bwId('bwBackupStatus').textContent='Save copied.'}
    catch{bwId('bwBackupStatus').textContent='Save selected. Use Copy to keep it.'}
    return;
  }
  if(key==='confirm-new'||key==='confirm-restore'){
    const next=key==='confirm-new'?bwNewRun():bwRestore;
    if(next&&bwSave(next)){bwRun=next;bwChoice='';bwRestore=null;bwMessage=null}
    bwClose();bwRender();
  }
}
// Keep a short tap for holding, and expose face details without adding eight more buttons.
let bwPress=null,bwSuppressUntil=0;
function bwCancelPress(){if(bwPress)clearTimeout(bwPress.timer);bwPress=null}
document.addEventListener('pointerdown',e=>{
  const die=e.target.closest('[data-wave="hold"]');
  if(!die||bwBusy||e.button!==0)return;
  bwCancelPress();
  const index=Number(die.dataset.index);
  bwPress={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
    bwSuppressUntil=performance.now()+700;bwPress=null;bwDieInfo(index);
  },500)};
});
document.addEventListener('pointermove',e=>{
  if(bwPress&&Math.hypot(e.clientX-bwPress.x,e.clientY-bwPress.y)>8)bwCancelPress();
});
for(const event of ['pointerup','pointercancel'])document.addEventListener(event,bwCancelPress);
document.addEventListener('contextmenu',e=>{
  const die=e.target.closest('[data-wave="hold"]');
  if(!die||bwBusy)return;
  e.preventDefault();bwCancelPress();bwSuppressUntil=performance.now()+700;bwDieInfo(Number(die.dataset.index));
});
document.addEventListener('click',e=>{
  if(performance.now()<bwSuppressUntil&&e.target.closest('[data-wave="hold"]')){e.preventDefault();return}
  bwClick(e);
});
window.addEventListener('storage',e=>{
  if(e.key!==bwSlot||e.newValue===bwToken)return;
  const current=bwParse(e.newValue);if(!current)return;
  bwPlaybackNumber++;bwMap.finish();bwBusy=false;bwRun=current;bwToken=e.newValue;bwMessage='Campaign updated in another tab';bwLoadChoice();bwClose();bwRender();
});
bwRender();
