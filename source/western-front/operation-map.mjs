import {regions} from './content.mjs';
import {officers} from './campaign.mjs';
import {intent} from './rules.mjs';
import {rollSpec} from './roll-rules.mjs';

export function mapFrontier(run){
  return Math.min(9,run.won);
}

export function positionIntel(run,index){
  if(!Number.isInteger(index)||index<0||index>=10)return null;
  const current=run.phase==='battle'&&index===run.step;
  const captured=index<run.won;
  const fork=index===5&&!run.field?.route;
  const snapshot={...run,step:index};
  const spec=current?run.b:rollSpec(snapshot);
  const status=captured?'Captured':current?'Fighting here':index===mapFrontier(run)?'Up next':'Ahead';
  const details=[];
  if(fork){
    details.push('Field hospital · recover up to 5 troops on arrival.','Guarded depot · harder fight. Capture it to upgrade a weapon or earn 4 supply.');
  }else if(!captured){
    const enemyAt=turn=>intent({...snapshot,b:{...spec,twoOrders:true,turn}});
    const turn=current?run.b.turn:1;
    const enemy=current?run.b.enemy:enemyAt(1);
    const reply=e=>e.loss+' troops threatened'+(e.retreat?' · −'+e.retreat+' ground':'')+(e.repair?' · repairs '+e.repair:'');
    details.push((current?'This reply':'Opening reply')+' · '+reply(enemy));
    if(turn<spec.limit)details.push('If still fighting · '+reply(enemyAt(turn+1)));
    if(index===9&&run.field?.status==='ahead')details.push('Forecast can change if '+officers[run.field.officer].name+' escapes.');
  }else{
    details.push(index===5&&run.field?.route==='hospital'?'Your company took the hospital road.':index===5&&run.field?.route==='depot'?'Your company secured the depot road.':'The road ahead is open.');
  }
  return {name:fork?'Road fork':spec.name,status,captured,current,fork,boss:spec.boss,
    terrain:spec.terrain,details,goal:fork?'Choose your road after position 5.':captured?'Position secured':(current?run.b.def:spec.defense)+' defense or '+(current?Math.max(0,spec.target-run.b.ground):spec.target)+' more ground',
    rule:spec.boss?regions[run.sector].rule:''};
}

const mapEscape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function operationMapScreen(run,index,backLabel){
  const item=positionIntel(run,index);
  const nodes=Array.from({length:10},(_,n)=>{
    const p=positionIntel(run,n),mark=p.captured?'✓':p.current?'●':p.fork?'⑂':p.boss?'★':'';
    return '<button type="button" data-do="mapPosition" data-n="'+n+'" aria-pressed="'+(index===n)+'" aria-label="'+mapEscape('Position '+(n+1)+', '+p.name+', '+p.status)+'" class="omPin'+(p.captured?' secured':'')+(p.current?' fighting':'')+'"><span>'+String(n+1).padStart(2,'0')+'</span><i aria-hidden="true">'+mark+'</i></button>';
  }).join('');
  return '<header class="omHeader"><div><span>Operation map · '+run.won+'/10 captured</span><h1>'+mapEscape(regions[run.sector].name)+'</h1></div><button type="button" class="quiet" data-do="mapBack">'+mapEscape(backLabel)+'</button></header>'+
    '<div class="omChart"><nav class="omRoute" aria-label="Inspect a position">'+nodes+'</nav>'+
    '<section class="omIntel" aria-live="polite"><small>Position '+(index+1)+' · '+item.status+'</small><h2>'+mapEscape(item.name)+'</h2><b>'+mapEscape(item.goal)+'</b>'+
    item.details.map(line=>'<p>'+mapEscape(line)+'</p>').join('')+(item.rule?'<p class="omRule">'+mapEscape(item.rule.replace(/hits/g,'damage'))+'</p>':'')+'</section></div>';
}
