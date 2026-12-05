// Anchor each short effect to the painted figure or the current defense.
// The calling beat clears this layer before the next effect begins.
function hxAnchor(actor,selector,bounds){
  if(!actor||actor.hidden)return null;
  const mark=actor.querySelector(selector)||actor;
  const rect=mark.getBoundingClientRect();
  return {x:rect.left-bounds.left+rect.width/2,y:rect.top-bounds.top+rect.height/2};
}
export function handFieldShot(world,{from,to,tone,weapon,speed=1}){
  const layer=world.querySelector('.tfFx');
  if(!layer||world.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return 0;
  const bounds=layer.getBoundingClientRect();
  const impact=hxAnchor(to,tone==='armor'?'.tfIntercept':'.tfTarget',bounds);
  if(!impact)return 0;
  const muzzle=weapon&&from?.querySelector('.tfMuzzle')?hxAnchor(from,'.tfMuzzle',bounds):null;
  const doc=world.ownerDocument;
  let flight=0;
  if(muzzle){
    const shell=weapon==='mortar',heavy=weapon==='bazooka';
    const round=doc.createElement('i');
    flight=(shell?205:heavy?168:115)/speed;
    const arc=shell?' Q '+(muzzle.x+impact.x)/2+' '+Math.max(3,Math.min(muzzle.y,impact.y)-Math.abs(muzzle.x-impact.x)*.28):' L';
    round.className='hxProjectile';round.dataset.kind=shell?'shell':heavy?'rocket':'shot';
    round.style.offsetPath='path("M '+muzzle.x+' '+muzzle.y+arc+' '+impact.x+' '+impact.y+'")';
    round.style.animationDuration=flight+'ms';
    layer.append(round);
  }
  const hit=doc.createElement('i');
  hit.className='hxContact';hit.dataset.tone=tone;
  hit.style.left=impact.x+'px';hit.style.top=impact.y+'px';hit.style.animationDelay=flight+'ms';
  hit.style.animationDuration=235/speed+'ms';
  layer.append(hit);
  return Math.round(flight*speed);
}
