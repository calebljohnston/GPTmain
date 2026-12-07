// All choreography is read from the committed attack. Timings are normal-speed
// milliseconds. The final projectile lands exactly when the field applies HP.
const hxShots={
  pistol:{kind:'shot',brace:55,travel:150,flash:.64,kick:.63},
  standard:{kind:'shot',brace:100,travel:185,flash:1,kick:1},
  carbine:{kind:'carbine',brace:70,travel:145,flash:.75,kick:.72},
  marksman:{kind:'precision',brace:165,travel:130,flash:1.12,kick:.86},
  automatic:{kind:'burst',brace:95,travel:155,interval:51,rounds:4,flash:.80,kick:1},
  burstRifle:{kind:'burst',brace:80,travel:148,interval:61,rounds:3,flash:.9,kick:.85},
  bazooka:{kind:'rocket',brace:120,travel:265,flash:1.13,kick:1.6},
  mortar:{kind:'shell',brace:110,travel:345,arc:.38,flash:.83,kick:1.25},
  support:{kind:'support',brace:20,travel:210,flash:0},
  throw:{kind:'throw',brace:90,travel:290,arc:.30,flash:0,kick:.8},
  reply:{kind:'reply',brace:80,travel:158,flash:.84,kick:.90},
  through:{kind:'through',brace:0,travel:155,flash:0,kick:0}
};
function hxAnchor(actor,selector,bounds){
  if(!actor||actor.hidden)return null;
  const mark=actor.querySelector(selector)||actor;
  const rect=mark.getBoundingClientRect();
  return {x:rect.left-bounds.left+rect.width/2,y:rect.top-bounds.top+rect.height/2};
}
function hxPlace(element,point){
  element.style.left=point.x+'px';element.style.top=point.y+'px';
}
function hxTiming(element,delay,duration,speed){
  element.style.animationDelay=delay/speed+'ms';element.style.animationDuration=duration/speed+'ms';
}
// Each sprite row has one registered origin across its four hand-painted cels.
function hxCel(layer,art,point,size,{delay=0,duration=290,speed=1,angle=0,flip=1,tone='' }={}){
  const root=layer.ownerDocument.createElement('i');
  root.className='hxCel';root.dataset.art=art;root.dataset.tone=tone;
  hxPlace(root,point);
  root.style.setProperty('--hx-size',size+'px');
  root.style.setProperty('--hx-angle',angle+'deg');
  root.style.setProperty('--hx-flip',String(flip));
  const sprite=layer.ownerDocument.createElement('i');
  hxTiming(sprite,delay,duration,speed);
  root.append(sprite);layer.append(root);
}
function hxPath(start,end,arc){
  const apex=Math.max(2,Math.min(start.y,end.y)-Math.abs(start.x-end.x)*(arc||0));
  const control=arc?' Q '+(start.x+end.x)/2+' '+apex:' L';
  return 'path("M '+start.x+' '+start.y+control+' '+end.x+' '+end.y+'")';
}
function hxProjectile(layer,spec,muzzle,impact,delay,speed){
  const round=layer.ownerDocument.createElement('i');
  round.className='hxProjectile';round.dataset.kind=spec.kind;
  round.style.offsetPath=hxPath(muzzle,impact,spec.arc);
  hxTiming(round,delay,spec.travel,speed);
  layer.append(round);
}
function hxCasing(layer,muzzle,facing,delay,speed){
  const brass=layer.ownerDocument.createElement('i');
  brass.className='hxCasing';hxPlace(brass,{x:muzzle.x-facing*9,y:muzzle.y});
  brass.style.setProperty('--hx-back',-facing+'');
  hxTiming(brass,delay,225,speed);layer.append(brass);
}
function hxInk(layer,impact,label,tone,lift,delay,speed){
  const number=layer.ownerDocument.createElement('b');
  number.className='hxDamage';number.textContent=label;number.dataset.tone=tone;
  number.style.left='clamp(40px,'+impact.x+'px,calc(100% - 40px))';
  number.style.top='clamp(3px,'+(impact.y-lift)+'px,calc(100% - 23px))';
  hxTiming(number,delay,145,speed);layer.append(number);
}
export function handFieldShot(world,{from,to,tone,weapon,label,speed=1,origin,impactPoint,packet,rememberImpact,shattered=false,cleared=false,wingmen=[]}){
  const layer=world.querySelector('.tfFx');
  if(!layer)return 0;
  const reduced=world.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const bounds=layer.getBoundingClientRect();
  const impact=impactPoint||hxAnchor(to,tone==='armor'?'.tfIntercept':'.tfTarget',bounds);
  if(!impact)return 0;
  const profile=origin?hxShots.through:(hxShots[weapon]||hxShots.standard);
  const support=weapon==='support';
  const spec=packet&&!support?{...profile,rounds:profile.kind==='burst'?3:1,interval:30,brace:35,travel:Math.min(profile.travel,profile.arc?235:175)}:profile;
  const heavy=support||spec.kind==='shell'||spec.kind==='rocket';
  const miss=tone==='miss'&&to&&!impactPoint;
  if(miss){
    const actor=to.getBoundingClientRect();
    impact.x=Math.min(bounds.width-5,impact.x+Math.max(12,actor.width*.80));
    impact.y=Math.min(bounds.height-7,impact.y+actor.height*.35);
  }
  rememberImpact?.(impact);
  const muzzle=support?{x:Math.max(4,impact.x-bounds.height*.42),y:-6}:
    origin||(weapon==='throw'?hxAnchor(from,'.tfTarget',bounds):
      weapon&&from?.querySelector('.tfMuzzle')?hxAnchor(from,'.tfMuzzle',bounds):null);
  const facing=muzzle&&muzzle.x>impact.x?-1:1;
  const unit=Math.max(25,Math.min(63,to?.getBoundingClientRect().width||32,bounds.height*.48));
  let arrival=0;
  if(muzzle&&!reduced){
    const angle=Math.atan2(impact.y-muzzle.y,impact.x-muzzle.x)*180/Math.PI;
    const launchAngle=spec.arc?(facing>0?-40:-140):angle;
    const count=spec.rounds||1;
    for(let i=0;i<count;i++){
      const launch=spec.brace+i*(spec.interval||0);
      hxProjectile(layer,spec,muzzle,impact,launch,speed);
      if(spec.flash){
        hxCel(layer,'muzzle',muzzle,unit*spec.flash*1.13,{delay:launch,duration:count>1?108:158,speed,angle:launchAngle});
        if(!heavy&&spec.kind!=='reply')hxCasing(layer,muzzle,facing,launch,speed);
      }
      // Separate burst rounds have distinct arrival times. Small hits bracket
      // the final, full-size impact without awarding extra damage.
      arrival=launch+spec.travel;
      if(i<count-1)hxCel(layer,'metal',impact,unit*.65,{delay:arrival,duration:82,speed,flip:facing});
    }
    // Other rolled soldiers participate in the same committed volley. Their
    // shots land before the scored impact and never apply separate damage.
    for(const [index,member] of wingmen.entries()){
      const barrel=hxAnchor(member,'.tfMuzzle',bounds);
      if(!barrel)continue;
      const launch=Math.max(45,arrival-140-54*(index+1));
      const round={...hxShots.standard,travel:140};
      hxProjectile(layer,round,barrel,impact,launch,speed);
      const bearing=Math.atan2(impact.y-barrel.y,impact.x-barrel.x)*180/Math.PI;
      hxCel(layer,'muzzle',barrel,unit*.84,{delay:launch,duration:114,speed,angle:bearing});
      member.style.setProperty('--hx-kick','-.78');
      member.style.setProperty('--hx-brace',launch+'ms');
      member.setAttribute('data-effect','firing');
    }
    if(from&&!origin){
      from.style.setProperty('--hx-brace',spec.brace+'ms');
      from.style.setProperty('--hx-kick',String(-facing*spec.kick));
      world.dataset.volley=facing>0?'company':'enemy';
    }
  }
  const protectedHit=tone==='armor'||tone==='cover';
  let art=protectedHit||tone==='pierce'?'metal':'dust';
  if(heavy||spec.kind==='throw')art='blast';
  else if(shattered)art='dust';
  const size=(packet?0.65+0.35*packet/10:1)*Math.min(114,unit*(art==='blast'?2.20:art==='metal'?1.77:(shattered||cleared)?2.05:1.59));
  const duration=art==='blast'?450:338;
  hxCel(layer,art,impact,size,{delay:arrival,duration,speed,flip:facing,tone});
  if(shattered&&!reduced)hxCel(layer,'metal',impact,size*.82,{delay:arrival,duration:220,speed,flip:facing,tone});
  if(label)hxInk(layer,impact,label,tone,Math.max(24,size*.55+12),arrival,speed);
  return arrival;
}

// A retiring figure carries its actual appearance into the impact effect while
// the live formation and meters immediately settle to the committed counts.
export function handRetireFigure(world,actor){
  const view=world.ownerDocument.defaultView;
  const piece=actor.querySelector('.tfPerson');
  const layer=world.querySelector('.tfFx');
  if(!piece||!layer||!view?.getComputedStyle||view.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  const visual=view.getComputedStyle(piece);
  const rect=piece.getBoundingClientRect(),bounds=layer.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const ghost=world.ownerDocument.createElement('i');
  ghost.className='hxRetiring';ghost.dataset.army=actor.dataset.enemySeat!=null?'enemy':'company';
  hxPlace(ghost,{x:rect.left-bounds.left,y:rect.top-bounds.top});
  ghost.style.width=rect.width+'px';ghost.style.height=rect.height+'px';
  ghost.style.backgroundImage=visual.backgroundImage;ghost.style.backgroundSize=visual.backgroundSize;
  ghost.style.backgroundPosition=visual.backgroundPosition;
  layer.append(ghost);
}
