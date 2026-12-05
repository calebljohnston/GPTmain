// A single projectile signals the attack. The health bars and the receipt
// carry the numbers, so the scene can stay legible on a small screen.
function hxAnchor(actor,selector,bounds){
  if(!actor||actor.hidden)return null;
  const mark=actor.querySelector(selector)||actor;
  const rect=mark.getBoundingClientRect();
  return {x:rect.left-bounds.left+rect.width/2,y:rect.top-bounds.top+rect.height/2};
}
export function handFieldShot(world,{from,to,tone,weapon}){
  const layer=world.querySelector('.tfFx');
  if(!layer||world.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  const bounds=layer.getBoundingClientRect();
  const impact=hxAnchor(to,tone==='armor'?'.tfIntercept':'.tfTarget',bounds);
  if(!impact)return;
  const muzzle=weapon&&from?.querySelector('.tfMuzzle')?hxAnchor(from,'.tfMuzzle',bounds):null;
  const doc=world.ownerDocument;
  let flight=40;
  if(muzzle){
    const shell=weapon==='mortar';
    const round=doc.createElement('i');
    flight=shell?200:128;
    const arc=shell?' Q '+(muzzle.x+impact.x)/2+' '+Math.max(5,Math.min(muzzle.y,impact.y)-Math.abs(muzzle.x-impact.x)*.32):' L';
    round.className='hxProjectile';round.dataset.kind=shell?'shell':'shot';
    round.style.offsetPath='path("M '+muzzle.x+' '+muzzle.y+arc+' '+impact.x+' '+impact.y+'")';
    round.style.animationDuration=flight+'ms';
    layer.append(round);
  }
  const dust=doc.createElement('i');
  dust.className='hxContact';dust.dataset.tone=tone;
  dust.style.left=impact.x+'px';dust.style.top=impact.y+'px';dust.style.animationDelay=flight+'ms';
  layer.append(dust);
}
