import {handPoints} from './hand-points.mjs';

// One transient layer per beat. The field controller owns the clock, Skip, and
// final actor state. All coordinates come from the rendered camera and sprites.
function hxNode(parent,tag,className){
  const node=parent.ownerDocument.createElement(tag);
  node.className=className;parent.append(node);
  return node;
}
function hxLayer(world){
  const parent=world.querySelector('.tfFx');
  if(!parent||world.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return null;
  const layer=hxNode(parent,'div','hxBeat');
  layer.setAttribute('aria-hidden','true');
  layer.addEventListener('animationend',event=>{if(event.target===layer)layer.remove();});
  return layer;
}
function hxPoint(actor,anchor,bounds){
  if(!actor||actor.hidden)return null;
  const mark=actor.querySelector(anchor)||actor;
  const rect=mark.getBoundingClientRect();
  return {x:rect.left-bounds.left+rect.width/2,y:rect.top-bounds.top+rect.height/2};
}
function hxPlace(node,p){
  node.style.left=p.x+'px';node.style.top=p.y+'px';
}
function hxStrength(multiplier){
  return multiplier>=2.5?2:multiplier>=1.5?1:0;
}
export function handFieldCue(world,kind,report){
  const layer=hxLayer(world);if(!layer)return;
  const bounds=layer.getBoundingClientRect();
  const lead=world.querySelector('.hfLead');
  let selected=[lead];
  if(kind==='counter')selected=[...world.querySelectorAll('.hfEnemy:not([hidden])')].slice(0,3);
  if(kind==='ready')selected=[lead,...world.querySelectorAll('.hfWing:not([hidden])')];
  layer.dataset.strength=String(hxStrength(report.multiplier));
  for(const actor of selected){
    const p=hxPoint(actor,'.tfTarget',bounds);if(!p)continue;
    const cue=hxNode(layer,'span','hxCue');cue.dataset.kind=kind;hxPlace(cue,p);
    if(kind==='ground'||kind==='counter'||kind==='ready'){
      for(let i=0;i<3;i++)hxNode(cue,'i','hxChevron');
    }
  }
  if(kind==='ready'){
    const first=report.strikes.find(s=>s.absorbed||s.damage);
    const target=first?.absorbed?world.querySelector('.hfArmor'):first?world.querySelector('.hfEnemy[data-enemy-id="'+first.enemyId+'"]'):null;
    const point=hxPoint(target,first?.absorbed?'.tfIntercept':'.tfTarget',bounds);
    if(point)hxPlace(hxNode(layer,'i','hxSight'),point);
  }
}
function hxWake(layer,route,flight){
  const doc=layer.ownerDocument,ns='http://www.w3.org/2000/svg';
  if(!doc.createElementNS)return;
  const svg=doc.createElementNS(ns,'svg');
  svg.setAttribute('class','hxWake');svg.style.setProperty('--hx-flight',flight+'ms');
  for(const name of ['hxWakeShade','hxWakeLight']){
    const path=doc.createElementNS(ns,'path');
    path.setAttribute('class',name);path.setAttribute('d',route);
    path.setAttribute('pathLength','100');svg.append(path);
  }
  layer.append(svg);
}
function hxTrail(layer,a,b,weapon,incoming,flight){
  const dx=b.x-a.x,dy=b.y-a.y;
  const arc=weapon==='mortar';
  const route=arc
    ? 'M '+a.x+' '+a.y+' Q '+(a.x+b.x)/2+' '+Math.max(4,Math.min(a.y,b.y)-Math.abs(dx)*.39)+' '+b.x+' '+b.y
    : 'M '+a.x+' '+a.y+' L '+b.x+' '+b.y;
  hxWake(layer,route,flight);
  const flash=hxNode(layer,'i','hxFlash');hxPlace(flash,a);
  flash.style.setProperty('--hx-heading',Math.atan2(dy,dx)+'rad');
  const count=weapon==='automatic'?3:1;
  for(let i=0;i<count;i++){
    const round=hxNode(layer,'i','hxRound');
    round.dataset.shape=arc?'shell':weapon==='bazooka'?'heavy':incoming?'reply':'tracer';
    round.style.offsetPath='path("'+route+'")';
    round.style.animationDelay=i*33+'ms';
    round.style.animationDuration=flight+'ms';
  }
}
function hxImpact(layer,point,tone,strength,flight,major){
  const impact=hxNode(layer,'span','hxBurst');
  impact.dataset.tone=tone;hxPlace(impact,point);
  impact.style.setProperty('--hx-arrive',flight+'ms');
  const shield=tone==='armor'||tone==='blocked';
  hxNode(impact,'i','hxBloom');
  hxNode(impact,'i','hxRing');
  if(tone==='pierce')hxNode(impact,'i','hxBreach');
  const count=shield?5:3+strength+Number(major);
  for(let i=0;i<count;i++){
    const shard=hxNode(impact,'i',shield?'hxSpark':'hxDust');
    const rebound=tone==='blocked'?-14-i*24:-166+i*24;
    const angle=shield?rebound*Math.PI/180:Math.PI*(1.07+.92*i/Math.max(1,count-1));
    const length=shield?13+(i%3)*6:9+strength*4+(i%2)*9;
    shard.style.setProperty('--hx-dx',Math.cos(angle)*length+'px');
    shard.style.setProperty('--hx-dy',Math.sin(angle)*length+'px');
    shard.style.setProperty('--hx-tilt',angle+'rad');
    shard.style.setProperty('--hx-i',String(i));
  }
}
export function handFieldShot(world,{from,to,tone,weapon,amount=0,multiplier=1,defeated=false,broken=false}){
  const layer=hxLayer(world);if(!layer)return;
  const bounds=layer.getBoundingClientRect(),incoming=tone==='reply'||tone==='blocked';
  const armed=incoming||!!(weapon&&from?.querySelector('.tfMuzzle'));
  const a=hxPoint(from,armed?'.tfMuzzle':'.tfTarget',bounds);
  const b=hxPoint(to,tone==='armor'?'.tfIntercept':'.tfTarget',bounds);
  if(!a||!b){layer.remove();return;}
  const strength=incoming?0:hxStrength(multiplier);
  layer.dataset.tone=tone;layer.dataset.strength=String(strength);
  const flight=incoming?95:weapon==='mortar'?175:130;
  if(armed)hxTrail(layer,a,b,weapon,incoming,flight);
  else hxPlace(hxNode(layer,'i','hxSignal'),a);
  hxImpact(layer,b,tone,strength,flight,defeated||broken);

  // The reply's loss marker comes from the company actor that is actually
  // removed. Only blocked hits need an additional label on that side.
  if(tone==='reply')return;
  const tag=hxNode(layer,'span','hxValue');
  const caption=tone==='blocked'?'Covered':tone==='armor'?(broken?'Armor broken':'Armor'):tone==='pierce'?'Pierced':defeated?'Defeated':'';
  tag.dataset.tone=tone;
  const value=tone==='blocked'?'':'−'+handPoints(amount);
  if(value)hxNode(tag,'b','hxDigits').textContent=value;
  if(caption)hxNode(tag,'small','hxCaption').textContent=caption;
  const margin=caption?40:24;
  hxPlace(tag,{x:Math.max(margin,Math.min(bounds.width-margin,b.x)),y:Math.max(36,b.y-7)});
  tag.style.setProperty('--hx-arrive',flight+'ms');
}
