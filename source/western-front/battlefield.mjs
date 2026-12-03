import {cards} from './content.mjs';

const leadArt={rifle:'rifle',scout:'scout',medic:'medic',sapper:'engineer',radio:'radioTrooper',driver:'engineer',leader:'scout'};
const locations={pasture:['farm','house'],depot:['depot','shed'],crossing:['crossing','shed'],ridge:['ridge','tree'],battery:['battery','bunker']};
const fieldSprite=(name,cls='')=>'<i class="sprite '+name+' '+cls+'"></i>';
const fieldX=(ground,target)=>15+51*Math.min(1,Math.max(0,ground)/target);
const roadPanel=(theme,contents='')=>'<div class="roadPanel '+theme+'">'+contents+'</div>';

export function battlefield(r,options={}){
  const b=r.b,{camp=false,forecast=null,entry='',destination='camp'}=options;
  const [terrain,landmark]=locations[b.art];
  const flag='<span class="fieldFlag"><i></i></span>';
  const garrison='<div class="garrison"><div class="defenderPair">'+fieldSprite('opponentRear','rear')+fieldSprite('opponent','front')+'</div><i class="targetRing"></i></div>';
  const props=fieldSprite(b.boss?'bunker':landmark,'landmark')+flag+garrison;
  const allied='<div class="companyGroup"><div class="formationFigures">'+fieldSprite('rifle','trail')+fieldSprite('scout','wing')+fieldSprite(leadArt[b.squad]||'rifle','lead')+'</div><i class="fieldCover"></i><i class="smokeCloud"></i><i class="aidPulse">+</i></div>';
  const predicted=forecast&&forecast.spent&&!b.push&&forecast.endGround!==b.ground;
  const cue=camp?'Position secured':forecast?.spent?(b.push?'Risk queued':forecast.win?'Capture forecast':forecast.retreat?'Enemy will push back':'Orders queued'):'';
  const kit=b.gear?cards[b.gear].name:'No equipment';
  const status=camp?cue:[kit,cue].filter(Boolean).join(' · ');
  return '<section id="scene" class="roadScene '+(camp?'atCamp ':'')+entry+'" aria-label="Side-view battlefield" data-destination="'+destination+'" style="--company-x:'+(camp?25:fieldX(b.ground,b.target))+'%">'+
    '<div class="roadWindow" aria-hidden="true"><div class="horizonRail">'+roadPanel('camp')+roadPanel(terrain)+roadPanel(destination)+'</div>'+
    '<div class="sceneryRail">'+roadPanel('camp',fieldSprite('crate','campCrate'))+roadPanel(terrain,props)+roadPanel(destination,destination==='camp'?fieldSprite('crate','campCrate'):flag)+'</div>'+
    (predicted?'<i class="projectedPost" style="left:'+fieldX(forecast.endGround,b.target)+'%"></i>':'')+
    allied+'<i class="battleTracer"></i><i class="hitBurst"></i></div>'+
    '<div class="fieldHeading"><span class="terrainTab">'+(camp?'Field camp':b.terrain)+'</span><button type="button" class="skipField" hidden>Skip playback</button></div>'+
    '<div class="fieldCaption" aria-live="polite"><strong>'+(camp?'Field shop':cards[b.squad].name)+'</strong><span>'+status+'</span></div></section>';
}

function changeLabel(key,n){
  const unit=key==='extra'?'next draw':key==='hits'&&Math.abs(n)===1?'hit':key==='troops'&&Math.abs(n)===1?'troop':key;
  return (n>0?'+':'−')+Math.abs(n)+' '+unit;
}
export function fieldSteps(frames,outcome){
  return frames.slice(1).map((frame,index)=>{
    const previous=frames[index],diff={};
    for(const key of ['hits','ground','cover','troops','extra']){
      const change=frame[key]-previous[key];
      if(change)diff[key]=change;
    }
    const detail=Object.entries(diff).map(([key,n])=>changeLabel(key,n));
    let title;
    switch(frame.kind){
      case 'card':
        title=cards[frame.id].name;
        if(frame.id==='mark')detail.push('Target marked');
        if(frame.id==='volley'&&previous.marked)detail.push('Spotter bonus');
        if(frame.gear!==previous.gear)detail.push('Equipped');
        break;
      case 'hold':title='Holding position';break;
      case 'formation':title=frame.gear?cards[frame.squad].name+' + '+cards[frame.gear].name:'Squad volley';break;
      case 'assist':title=cards[frame.id].name+' assist';break;
      case 'boss':title='Alpine defenses';break;
      case 'risk':title=outcome.chance.success?'Risk succeeded':'Risk missed';break;
    }
    return {frame,diff,title,detail:detail.join(' · ')||'No change'};
  });
}

function fillMeter(id,value,max){
  const meter=document.getElementById(id);
  meter.querySelector('.actual').textContent=value;
  meter.querySelector('em')?.remove();meter.querySelector('s')?.remove();
  meter.querySelector('i').style.width=Math.min(100,100*value/max)+'%';
}
export async function playBattlefield(scene,b,steps,p){
  if(!scene||document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const caption=scene.querySelector('.fieldCaption'),skip=scene.querySelector('.skipField');
  const company=scene.querySelector('.companyGroup');
  const lead=scene.querySelector('.formationFigures .lead'),troops=document.querySelector('.troops strong');
  let skipped=false,finishWait=null;
  function finish(){skipped=true;finishWait?.();}
  function visibility(){if(document.hidden)finish();}
  function pause(ms){
    if(skipped)return Promise.resolve();
    return new Promise(done=>{
      const timer=setTimeout(end,ms);
      function end(){clearTimeout(timer);finishWait=null;done();}
      finishWait=end;
    });
  }
  function say(title,detail){
    caption.firstElementChild.textContent=title;caption.lastElementChild.textContent=detail;
  }
  function stats(def,ground,count){
    fillMeter('defMeter',def,b.defense);fillMeter('groundMeter',ground,b.target);
    troops.textContent=count;
    const previous=company.offsetLeft;
    scene.style.setProperty('--company-x',fieldX(ground,b.target)+'%');
    const distance=previous-company.offsetLeft;
    if(distance&&company.animate){
      company.animate([{transform:'translateX(calc(-50% + '+distance+'px))'},{transform:'translateX(-50%)'}],{duration:420,easing:'ease-out'});
    }
  }
  function animate(kinds){
    scene.dataset.fx='';void scene.offsetWidth;scene.dataset.fx=kinds.join(' ');
  }
  skip.disabled=false;skip.hidden=false;skip.addEventListener('click',finish);
  document.addEventListener('visibilitychange',visibility);
  scene.classList.remove('fromCamp','arriving');
  scene.classList.add('playing');
  scene.querySelector('.projectedPost')?.remove();
  scene.scrollIntoView({block:'nearest',behavior:'instant'});
  try{
    for(const {frame,diff,title,detail} of steps){
      if(skipped)break;
      say(title,detail);
      if(frame.kind==='card'){
        const shelf=document.querySelector('.cardGrid');
        shelf.querySelector('.nowPlaying')?.classList.remove('nowPlaying');
        const card=shelf.querySelector('[data-i="'+frame.index+'"]');
        card.classList.add('nowPlaying');
        if(shelf.scrollWidth>shelf.clientWidth){
          const offset=card.getBoundingClientRect().left-shelf.getBoundingClientRect().left;
          shelf.scrollTo({left:shelf.scrollLeft+offset,behavior:'smooth'});
        }
      }
      lead.className='sprite '+(leadArt[frame.squad]||'rifle')+' lead';
      scene.classList.toggle('marked',frame.marked&&frame.kind==='card');
      scene.classList.toggle('covered',frame.cover>0);
      const effects=[];
      if(diff.ground>0)effects.push('advance');
      if(diff.hits>0)effects.push('fire');
      if(diff.troops>0)effects.push('heal');
      if(frame.id==='smoke'&&frame.kind==='card')effects.push('smoke');
      if(frame.gear===frame.id&&frame.kind==='card')effects.push('equip');
      animate(effects);
      stats(Math.max(0,b.def-frame.hits),Math.min(b.target,b.ground+frame.ground),frame.troops);
      await pause(frame.kind==='card'?680:530);
    }
    if(skipped)return;
    stats(p.def,p.endGround,p.endTroops);
    scene.classList.remove('marked');
    if(p.win){
      say(p.route,'Position secured');animate(['advance']);scene.classList.add('overrun');
      await pause(470);
      if(skipped)return;
      const camp=scene.dataset.destination==='camp';
      say(camp?'Moving to field camp':'Road secured',camp?'Resupply ahead':'Position taken');
      scene.classList.add('passing');await pause(920);
    }else if(p.replied){
      const reply=[p.losses?p.losses+(p.losses===1?' troop lost':' troops lost'):'Cover held'];
      if(p.retreat)reply.push('−'+p.retreat+' ground');
      if(p.repair)reply.push('+'+p.repair+' defense');
      say(b.enemy,reply.join(' · '));animate(['reply',p.losses?'loss':'block']);await pause(890);
    }else{say('Company depleted','The advance stops');await pause(550);}
  }finally{
    skip.removeEventListener('click',finish);
    document.removeEventListener('visibilitychange',visibility);
    skip.hidden=true;
  }
}
