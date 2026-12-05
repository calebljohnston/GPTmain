// Anchor each short effect to the painted figure or the current defense.
// The calling beat clears this layer before the next effect begins.
function hxAnchor(actor,selector,bounds){
  if(!actor||actor.hidden)return null;
  const mark=actor.querySelector(selector)||actor;
  const rect=mark.getBoundingClientRect();
  return {x:rect.left-bounds.left+rect.width/2,y:rect.top-bounds.top+rect.height/2};
}
export function handFieldShot(world,{from,to,tone,weapon,label,speed=1}){
  const layer=world.querySelector('.tfFx');
  if(!layer)return 0;
  const reduced=world.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const bounds=layer.getBoundingClientRect();
  const impact=hxAnchor(to,tone==='armor'?'.tfIntercept':'.tfTarget',bounds);
  if(!impact)return 0;
  const muzzle=weapon&&from?.querySelector('.tfMuzzle')?hxAnchor(from,'.tfMuzzle',bounds):null;
  const doc=world.ownerDocument;
  let flight=0;
  if(muzzle&&!reduced){
    const shell=weapon==='mortar',heavy=weapon==='bazooka';
    const round=doc.createElement('i');
    flight=(shell?205:heavy?168:115)/speed;
    const arc=shell?' Q '+(muzzle.x+impact.x)/2+' '+Math.max(3,Math.min(muzzle.y,impact.y)-Math.abs(muzzle.x-impact.x)*.28):' L';
    round.className='hxProjectile';round.dataset.kind=shell?'shell':heavy?'rocket':'shot';
    round.style.offsetPath='path("M '+muzzle.x+' '+muzzle.y+arc+' '+impact.x+' '+impact.y+'")';
    round.style.animationDuration=flight+'ms';
    const flash=doc.createElement('i');
    flash.className='hxFlash';flash.style.left=muzzle.x+'px';flash.style.top=muzzle.y+'px';
    flash.style.setProperty('--hx-facing',impact.x>=muzzle.x?'1':'-1');
    layer.append(flash,round);
  }
  const hit=doc.createElement('i');
  hit.className='hxContact';hit.dataset.tone=tone;
  hit.style.left=impact.x+'px';hit.style.top=impact.y+'px';hit.style.animationDelay=flight+'ms';
  hit.style.animationDuration=235/speed+'ms';
  layer.append(hit);
  if(label){
    const number=doc.createElement('b');
    number.className='hxDamage';number.textContent=label;number.dataset.tone=tone;
    number.style.left='clamp(40px,'+impact.x+'px,calc(100% - 40px))';
    number.style.top='clamp(4px,'+(impact.y-32)+'px,calc(100% - 25px))';
    number.style.animationDelay=flight+'ms';
    layer.append(number);
  }
  return Math.round(flight*speed);
}
