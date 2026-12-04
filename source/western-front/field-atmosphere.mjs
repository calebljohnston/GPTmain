// All positions use the battlefield viewport, so the effects track the artwork
// at any phone aspect ratio and during the advance animation.
function placeFieldEffect(layer,box,kind,x,y){
  const effect=document.createElement('i');
  effect.className='rfContactFx '+kind;
  effect.setAttribute('aria-hidden','true');
  effect.style.left=(x-box.left)+'px';
  effect.style.top=(y-box.top)+'px';
  layer.append(effect);
  return effect;
}
export function fieldShotAtmosphere(world,source,target,sourceX){
  const layer=world.querySelector('.rfFireLayer');
  if(!layer||!source||!target)return;
  const w=world.getBoundingClientRect(),s=source.getBoundingClientRect();
  const t=target.getBoundingClientRect();
  // A momentary pool of light below the muzzle connects it to the road.
  const light=placeFieldEffect(layer,w,'rfRoadLight',sourceX+w.left,s.bottom-s.height*.06);
  light.style.setProperty('--rf-light-width',Math.max(13,Math.min(95,s.width*.99))+'px');
  const dirt=placeFieldEffect(layer,w,'rfKickUp',t.left+t.width*.52,t.bottom-t.height*.065);
  dirt.innerHTML='<i></i><i></i><i></i>';
}
export function fieldBootAtmosphere(world,actor,smoke){
  if(!actor)return;
  const a=actor.getBoundingClientRect(),w=world.getBoundingClientRect();
  // Smoke belongs to the patch of road where it was laid. Keep it through the
  // enemy reply. Other transient effects are removed between action beats.
  const layer=smoke?world:world.querySelector('.rfFireLayer');
  if(!layer)return;
  if(smoke&&world.querySelector('.rfScreenSmoke'))return;
  const effect=placeFieldEffect(layer,w,smoke?'rfScreenSmoke':'rfFootDust',a.left+a.width*.48,a.bottom-a.height*.06);
  if(smoke)effect.innerHTML='<i></i><i></i><i></i>';
}
