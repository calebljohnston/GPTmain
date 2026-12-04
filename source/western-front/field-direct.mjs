// A station is measured on the same road as the formation. The road is
// camera-relative, so a taller phone UI never changes a soldier's stride.
function orderPoint(report,layout,key,advance){
  const progress=21*Math.min(1,Math.max(0,(report.beforeGround+advance)/Math.max(1,report.target)));
  const push=key==='push';
  return {
    x:Math.min(push?66:56,Math.max(push?27:10,layout.point+progress+(push?11:-7))),
    depth:Math.max(.025,(layout.depth+(push?5:1))/100)
  };
}
function orderStationStyle(location){
  return '--rf-order-x:'+location.x.toFixed(2)+'%;--rf-order-depth:'+location.depth.toFixed(3);
}
function battlefieldOrders(report){
  return (report?.fieldChoices||[]).filter(o=>o.key==='push'||o.key==='cover');
}
function orderSiteArt(key){
  return key==='cover'?'<i class="rfCompanyBags"><i class="rfCoverIntercept"></i></i>':
    '<i class="rfTrailStakes"><i></i><i></i></i>';
}
function orderSite(report,option,layout){
  const point=orderPoint(report,layout,option.key,option.advance??report.ground);
  return '<span class="rfOrderSite" data-key="'+option.key+'" data-active="'+(report.order?.key===option.key)+'" data-runner-index="'+option.actor+'" style="'+orderStationStyle(point)+'">'+orderSiteArt(option.key)+'</span>';
}
export function fieldOrderLandmarks(report,layout){
  const options=battlefieldOrders(report);
  return '<div class="rfOrderPlaces" aria-hidden="true" data-point="'+layout.point+'" data-depth="'+layout.depth+'">'+
    options.map(o=>orderSite(report,o,layout)).join('')+'</div>';
}
function orderEscaped(s){
  return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
export function fieldOrderTargets(report,layout){
  const options=battlefieldOrders(report);
  if(!options.length)return '';
  return '<div class="rfOrderView" role="group" aria-label="Choose a field position">'+options.map(o=>{
    const selected=report.order?.key===o.key;
    const location=orderPoint(report,layout,o.key,o.advance??report.ground);
    const label=o.name+', '+(o.cost||1)+' supply. '+(o.outcome||o.detail)+(selected?' Tap again to cancel.':'');
    return '<button class="rfOrderTarget" type="button" data-do="fieldOrder" data-id="'+o.key+'" aria-pressed="'+selected+'" aria-label="'+orderEscaped(label)+'" style="'+orderStationStyle(location)+'">'+
      '<span class="rfOrderSign"><b>'+(o.key==='push'?'Push':'Cover')+'</b><small>1 supply</small></span></button>';
  }).join('')+'</div>';
}

// Footprints are a preview of the order. Once play begins the actual
// character walks the line; only the physical destination stays behind.
export function markFieldRunner(world){
  const site=world?.querySelector('.rfOrderSite[data-active="true"]');
  if(!site)return;
  const runner=world.querySelector('.rfFriend.troop[data-face-index="'+site.dataset.runnerIndex+'"]');
  if(!runner)return;
  const places=world.querySelector('.rfOrderPlaces'),stage=world.getBoundingClientRect();
  if(!stage.width)return;
  const foot=runner.getBoundingClientRect();
  const startX=100*(foot.left+foot.width/2-stage.left)/stage.width;
  const endX=parseFloat(site.style.getPropertyValue('--rf-order-x'));
  const startZ=parseFloat(runner.style.getPropertyValue('--rf-z'));
  const endZ=parseFloat(site.style.getPropertyValue('--rf-order-depth'));
  if(![startX,endX,startZ,endZ].every(Number.isFinite))return;
  runner.classList.add('rfRouteActor');
  const distance=Math.abs(endX-startX);
  if(distance<4)return;
  const steps=Math.max(2,Math.min(7,Math.ceil(distance/3.5)));
  for(let i=1;i<=steps;i++){
    const fraction=i/(steps+1);
    const x=startX+(endX-startX)*fraction;
    const z=startZ+(endZ-startZ)*fraction+(i%2 ? .005 : -.005);
    const print=document.createElement('i');
    print.className='rfPlanStep';
    print.style.setProperty('--rf-step-x',x.toFixed(2)+'%');
    print.style.setProperty('--rf-step-z',z.toFixed(4));
    print.style.setProperty('--rf-step-turn',endX>=startX?'0deg':'180deg');
    places.append(print);
  }
}

export function performFieldOrder(world,report){
  const order=report.order;
  if(!order||!['push','cover'].includes(order.key))return null;
  const actor=world.querySelector('.rfFriend.troop[data-face-index="'+order.actor+'"]');
  const places=world.querySelector('.rfOrderPlaces');
  if(!actor||!places)return null;
  const layout={point:Number(places.dataset.point),depth:Number(places.dataset.depth)};
  // A held-only submission can differ from the whole-tray forecast. Register
  // the final station against the actual committed report before moving.
  places.innerHTML=orderSite(report,{...order,advance:report.ground},layout);
  const station=places.querySelector('.rfOrderSite');
  const destination=station.getBoundingClientRect();
  moveFieldActor(world,actor,destination.left,station.style.getPropertyValue('--rf-order-depth'),order.key,order.key==='cover' ? .97 : .90);
  return actor;
}

function moveFieldActor(world,actor,x,depth,stance,scale){
  const start=actor.getBoundingClientRect(),bounds=world.getBoundingClientRect();
  // Lift the actor out of the translating squad layer without changing a
  // screen pixel. Its next stride ends at an actual point on the new rank.
  actor.classList.remove('rfArriving','rfMarching','rfCrossingRoad');
  actor.classList.add('rfDirected');
  actor.dataset.directive=stance;
  actor.style.setProperty('--rf-direct-x0',(100*(start.left+start.width*.5-bounds.left)/bounds.width)+'%');
  actor.style.setProperty('--rf-direct-y0',(100*(bounds.bottom-start.bottom)/bounds.height)+'%');
  actor.style.setProperty('--rf-direct-w0',start.width+'px');
  actor.style.setProperty('--rf-direct-x',(100*(x-bounds.left)/bounds.width)+'%');
  actor.style.setProperty('--rf-direct-y','calc(var(--rf-camera-height) * '+depth+')');
  actor.style.setProperty('--rf-direct-scale',String(scale));
  world.insertBefore(actor,world.querySelector('.rfOrderPlaces'));
  const settle=event=>{
    if(event.target!==actor||event.animationName!=='rfGoToStation')return;
    actor.classList.remove('rfCrossingRoad');
    actor.removeEventListener('animationend',settle);
  };
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    actor.classList.add('rfCrossingRoad');
    actor.addEventListener('animationend',settle);
  }
}

export function completeFieldPosition(world,report){
  if(!report.win)return;
  const flag=world.querySelector('.rfFlag');
  if(!flag)return;
  const ground=report.route==='Ground taken',banner=flag.getBoundingClientRect();
  const poleX=banner.left+banner.width*.40;
  const soldiers=[...world.querySelectorAll('.rfFriend.troop')];
  const nearest=soldiers.sort((a,b)=>Math.abs(a.getBoundingClientRect().right-poleX)-Math.abs(b.getBoundingClientRect().right-poleX));
  // A troop-free roll can take the road. In that case only enemy withdrawal
  // and the captured flag play; no unrolled hero enters the scene.
  const runner=ground?nearest.find(a=>a.dataset.faceId==='scout')||nearest[0]:nearest[0];
  world.dataset.securing=ground?'ground':'damage';
  world.querySelectorAll('.rfFoe').forEach((opponent,index)=>{
    opponent.style.setProperty('--rf-exit-delay',(index*40)+'ms');
  });
  if(runner){
    const reach=runner.getBoundingClientRect().width;
    moveFieldActor(world,runner,poleX+reach*(ground ? .34 : -.17), 'var(--rf-flag-z)', 'secure', .76);
  }
}
