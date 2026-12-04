import {fieldOrderLandmarks,fieldOrderTargets,performFieldOrder,completeFieldPosition} from './field-direct.mjs';
import {fieldShotAtmosphere,fieldBootAtmosphere} from './field-atmosphere.mjs';
import {damageLine} from './roll-rules.mjs';
import {rollCards,damageTerm} from './roll-catalog.mjs';

const fieldProps={
  rifle:'rifle',scout:'scout',sapper:'engineer',medic:'medic',radio:'operator',driver:'driver',leader:'officer',
  m1:'longGun',carbine:'carbine',mark:'glasses',smoke:'smoke',cache:'crate',halftrack:'halftrack',
  scope:'glasses',bridge:'bridge',relay:'radio',colors:'colors',atlas:'map'
};
// Coordinates are percentages of the visible road. Each station has a
// fore/aft rank as well as a horizontal position, including the objective.
const fieldStations={
  beach:    {point:22,wing:30,reserve:10,guards:[70,83,95],ranks:[0,1,2],poses:['aim','crouch','watch'],flag:58,flagDepth:22,cover:'bags'},
  pasture:  {point:30,wing:13,reserve:40,guards:[77,70,91],ranks:[0,1,2],poses:['watch','crouch','aim'],flag:92,flagDepth:26,cover:'wall'},
  crossing: {point:19,wing:32,reserve:9, guards:[67,84,94],ranks:[1,0,2],poses:['aim','crouch','watch'],flag:55,flagDepth:24,cover:'wall'},
  depot:    {point:35,wing:19,reserve:9, guards:[80,72,92],ranks:[1,0,2],poses:['watch','crouch','aim'],flag:60,flagDepth:26,cover:'bags'},
  ridge:    {point:26,wing:39,reserve:10,guards:[70,89,80],ranks:[0,1,2],poses:['crouch','watch','aim'],flag:58,flagDepth:24,cover:'wall'},
  battery:  {point:24,wing:10,reserve:38,guards:[73,82,93],ranks:[0,1,2],poses:['aim','crouch','watch'],flag:61,flagDepth:20,cover:'bags'}
};
const fieldPropsByFamily={troop:'rifle',weapon:'longGun',tactic:'map'};
const fieldEscape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fieldNumber=n=>Math.max(0,Number(n)||0);
function soloFieldCaption(faces){
  if(faces.length&&faces.every(f=>f.family==='number'))return 'Numbers need a symbol to boost.';
  if(faces.some(f=>f.id==='smoke'||f.id==='atlas')&&faces.some(f=>f.id==='cache'||f.id==='relay'))return 'Cover and supply still work.';
  if(faces.some(f=>f.id==='smoke'||f.id==='atlas'))return 'You can still gain cover.';
  if(faces.some(f=>f.id==='cache'||f.id==='relay'))return 'You can still earn supply.';
  return 'This set has no effect.';
}
const fieldProgress=(ground,target)=>21*Math.min(1,fieldNumber(ground)/Math.max(1,fieldNumber(target)));

function fieldBossSignal(run,report){
  const b=run?.b;
  if(!b?.boss)return null;
  if(run.sector===0){
    if(report?.interrupted)return {kind:'battery',title:'Barrage interrupted',detail:'4 damage diverted · 3 fewer troops threatened.'};
    const wait=(3-b.turn%3)%3;
    if(b.turn+wait>b.limit)return {kind:'battery',title:'Barrage spent',detail:'No more barrages this battle.'};
    return {kind:'battery',active:wait===0,title:wait?'Barrage on turn '+(b.turn+wait):'Barrage now',detail:wait?'Enemy will threaten 3 extra troops.':'Enemy threatens 3 extra troops.'};
  }
  if(run.sector===1)return {kind:'convoy',active:!report?.win,title:'Convoy pushback',detail:'Enemy reply takes up to 2 extra ground.'};
  if(run.sector===2){
    const active=report?.losses>0;
    return {kind:'winter',active,title:report?.win?'Line broken':active?'Line exposed':report?'Line protected':'Winter line',
      detail:'Lose a troop → lose up to 2 extra ground.'};
  }
  if(run.sector===3){
    const active=report?.ground===0&&!report.win&&report.repair>report.enemy.repair;
    return {kind:'gate',active,title:active?'Gate can repair':report?.ground>0||report?.win?'Gate repair denied':'Repair gate',
      detail:'No advance → repairs up to 4 extra defense.'};
  }
  if(run.sector===4){
    const odd=b.turn%2===1;
    return {kind:'redoubt',active:true,stance:odd?'damage':'ground',title:odd?'Damage shield':'Ground shield',
      detail:odd?'Blocks up to 3 damage. Ground is open.':'Blocks up to 3 ground. Damage is open.'};
  }
  return null;
}

// Report the part of the actual reply attributable to the boss, including
// caps on casualties, retreat and repair. The enemy order can add its own.
export function fieldBossReply(kind,report){
  const enemy=report.enemy;
  if(!enemy||report.win||report.interrupted)return '';
  let extra;
  if(kind==='battery'){
    extra=report.losses-Math.max(0,enemy.loss-3-report.cover);
    return extra>0?'Barrage cost '+extra+(extra===1?' extra troop':' extra troops'):'';
  }
  if(kind==='convoy'||kind==='winter'){
    extra=report.retreat-Math.max(0,enemy.retreat-(kind==='convoy'?2:0));
    return extra>0?'Took '+extra+' extra ground':'';
  }
  if(kind==='gate'){
    extra=report.repair-enemy.repair;
    return extra>0?'Restored '+extra+' extra defense':'';
  }
  return '';
}

function fieldModel(run,report){
  const b=run?.b||{};
  const faces=report?.faces||((b.slots||[]).map(id=>({id,...rollCards[id]})));
  const enemy=report?.enemy||b.enemy||{};
  const art=run?.sector===0&&run.step===0?'beach':Object.hasOwn(fieldStations,b.art)?b.art:'ridge';
  const guarded=fieldNumber(report?.beforeDef??b.def);
  const guards=[{art:'enemyRifle',role:'rifleman'}];
  if(fieldNumber(enemy.loss)>=4||guarded>=12)guards.push({art:'enemyHeavy',role:'support gunner'});
  if(b.boss||guarded>=25)guards.push({art:'enemyRifle',role:'rear guard'});
  return {faces,enemy,art,guards,held:b.held||[],target:report?.target??b.target,ground:report?.beforeGround??b.ground};
}
const soldierRows={rifle:0,scout:1,engineer:2,medic:3,operator:4,driver:5,officer:6,enemyRifle:7,enemyHeavy:8};
function fieldStance(kind){
  return 'style="--rf-row-soldier:'+(soldierRows[kind]*12.5)+'%;"';
}
function soldierMarkup(kind){
  return '<i class="rfSoldier" '+fieldStance(kind)+'></i><i class="rfMuzzleOrigin"></i>';
}
// Feet run on the traversable foreground strip. A rear rank sits nearer
// the far edge and uses a smaller silhouette, leaving the front rank readable.
function bootHeight(art,x,rank){
  const near={beach:5,ridge:9}[art]??7;
  const far={crossing:23,depot:23,ridge:22,battery:21}[art]??21;
  const lane=rank===0?near:rank===1?far:(near+far)*.5;
  return art==='crossing'?lane+2-.025*x:lane+1.4*Math.cos((x+11)*Math.PI/58);
}
function groundPlacement(art,x,rank){
  const depth=bootHeight(art,x,rank);
  // On an inclined camera plane the distance from a boot to the horizon
  // determines both the projected height and apparent walking speed.
  const horizon={beach:49,crossing:50,pasture:53,ridge:55}[art]??52;
  const perspective=(horizon-depth)/(horizon-6);
  return '--rf-x:'+x+'%;--rf-depth:'+depth.toFixed(2)+'%;--rf-z:'+(depth/100).toFixed(4)+
    ';--rf-perspective:'+perspective.toFixed(3)+';--rf-layer:'+(rank===0?4:rank===1?2:3);
}
function propMarkup(kind){
  if(kind==='longGun'||kind==='carbine')return '<i class="rfRack"><i class="sprite crate rfGunCrate"></i><i class="rfGun '+kind+'"></i></i>';
  if(kind==='halftrack')return '<i class="rfVehicle"><i class="rfTracks"></i><i class="rfHood"></i><i class="rfCab"></i><i class="rfWheel"></i></i>';
  if(kind==='bridge')return '<i class="rfBridge"><i></i><i></i><i></i></i>';
  if(kind==='colors')return '<i class="rfColors"><i></i></i>';
  return '<i class="sprite '+fieldEscape(kind)+' rfArt"></i>';
}
function fieldCrews(faces){
  const people=faces.map((face,index)=>face.family==='troop'?index:null).filter(index=>index!==null);
  const pairs=[];
  faces.forEach((face,index)=>{if(face.family==='weapon'&&face.crew&&pairs.length<people.length)pairs.push({troop:people[pairs.length],weapon:index});});
  return pairs;
}
function rolledActors(faces,held,art){
  const crew=fieldCrews(faces), placements=new Map();
  // A crewed rifle is carried by its soldier. Its die keeps an anchor at
  // the same location for bonuses and held indicators during playback.
  const carried=new Map(crew.filter(pair=>['m1','carbine'].includes(faces[pair.weapon].id))
    .map(pair=>[pair.weapon,pair.troop]));
  const indexed=faces.map((face,index)=>({face,index}));
  const troopLine=indexed.filter(f=>f.face.family==='troop');
  const pointTroop=troopLine.find(f=>crew.some(c=>c.troop===f.index))||troopLine[0];
  const spotter=troopLine.find(f=>f.face.id==='scout'||f.face.id==='radio')||pointTroop;
  // A working pair of field glasses belongs in someone's hands.
  for(const {face,index} of indexed){
    if(spotter && face.id==='mark' && face.active)carried.set(index,spotter.index);
    if(face.id==='scope' && face.crew)carried.set(index,crew.find(c=>c.weapon===index).troop);
  }
  const stores=indexed.filter(f=>f.face.family!=='troop'&&f.face.family!=='number'&&!carried.has(f.index));
  const {point,wing,reserve}=fieldStations[art];
  const stations=[{x:point,rank:0},{x:wing,rank:1},{x:reserve,rank:2},
    {x:Math.max(7,Math.min(wing,point)-5),rank:0},{x:Math.min(46,Math.max(point,wing)+12),rank:1}];
  const ordered=pointTroop?[pointTroop,...troopLine.filter(f=>f!==pointTroop)]:[];
  ordered.forEach(({index,face},i)=>{
    let post=stations[i];
    if(troopLine.length>=4 && i===3)post={x:point>25?10:40,rank:0};
    // A second scout is deployed ahead of the crew in the flank lane.
    if(i===1 && face.id==='scout')post={x:Math.min(43,point+11),rank:1};
    placements.set(index,post);
  });
  const looseKit=troopLine.length?[Math.max(6,wing-4),point-7,reserve+4,7]:[point,wing,reserve,45,29];
  stores.forEach(({index,face},i)=>{
    const pair=crew.find(c=>c.weapon===index),owner=pair&&placements.get(pair.troop);
    const site=owner?{x:owner.x+(face.id==='halftrack'?-8:5),rank:2}:
       {x:looseKit[i],rank:i%2===0?1:0};
    placements.set(index,site);
  });
  for(const [tool,troop] of carried)placements.set(tool,placements.get(troop));
  return faces.map((face,index)=>{
    if(!placements.has(index))return '';
    const family=face.family,kind=fieldProps[face.id]||fieldPropsByFamily[family];
    const {x,rank}=placements.get(index),person=family==='troop',issued=carried.has(index);
    const paired=crew.find(pair=>pair.troop===index),armed=paired&&['m1','carbine'].includes(faces[paired.weapon].id);
    const idle=family==='weapon'&&face.crew===false;
    const carriedHeld=person&&[...carried].some(([tool,owner])=>owner===index&&held[tool]);
    const classes='rfActor rfFriend '+family+(rank===1?' rfBack':'')+(held[index]||carriedHeld?' rfHeld':'')+
      (idle?' rfUnstaffed':'')+(issued?' rfIssued':'')+(armed?' rfArmed':'');
    return '<div data-face-index="'+index+'" data-face-id="'+fieldEscape(face.id)+'" data-family="'+family+'"'+(issued?' data-carrier="'+carried.get(index)+'"':'')+' class="'+classes+'" style="'+groundPlacement(art,x,rank)+'">'+
      '<i class="rfShadow"></i>'+(person?'<i class="rfCast rfSoldier" '+fieldStance(kind)+'></i>':'')+
      '<div class="rfFigure">'+(person?soldierMarkup(kind):issued?'':propMarkup(kind))+'</div>'+(person?'<i class="rfGroundTarget"></i>':'')+'<i class="rfHeldMark"></i><i class="rfEffect"></i></div>';
  }).join('');
}
export function rollField(run,report=null){
  const {faces,enemy,art,guards,held,target,ground}=fieldModel(run,report);
  const posts=fieldStations[art];
  const layout={point:posts.point,wing:posts.wing,reserve:posts.reserve,cover:posts.cover,depth:bootHeight(art,posts.point,0)};
  const repair=fieldNumber(enemy.repair)>0;
  const mechanic=repair?guards.length-1:-1;
  const guardMarkup=guards.map((g,i)=>{
    const rank=posts.ranks[i];
    const post=i===mechanic?'repair':i===0&&fieldNumber(enemy.retreat)>0?'counter':posts.poses[i];
    return '<div class="rfActor rfFoe'+(i===0?' rfFrontGuard':' rfSheltered')+(rank===1?' rfBack':'')+'" data-role="'+g.art+'" data-post="'+post+'" style="'+groundPlacement(art,posts.guards[i],rank)+'"><i class="rfShadow"></i><i class="rfCast rfSoldier" '+fieldStance(g.art)+'></i><div class="rfFigure">'+soldierMarkup(g.art)+'</div></div>';
  }).join('');
  const crew=faces.filter(f=>f.family==='troop').length;
  const title=faces.length?(crew===1?'1 troop rolled':crew?crew+' troops rolled':'No troop rolled'):'Awaiting first roll';
  const caption=faces.length?(crew===0?soloFieldCaption(faces):faces.filter(f=>f.family==='troop').map(f=>f.name).join(' · ')):'';
  const options=report?.fieldChoices||[],selected=options.find(o=>o.key===report?.order?.key);
  const orderTitle=selected?faces[selected.actor].name:options.length?'Field orders':'';
  const orderCaption=selected?selected.name+' · '+selected.outcome:options.length?'Tap a sign to preview the move.':'';
  const source=faces.map(f=>f.name).join(', ');
  const boss=fieldBossSignal(run,report);
  const accessible='Rolled company: '+(source||'none yet')+'. Opposing line: '+guards.map(g=>g.role).join(', ')+'.'+(boss?' '+boss.title+'. '+boss.detail:'');
  const landmark=boss?'<div aria-hidden="true" class="rfBossPiece rfBoss-'+boss.kind+'" data-ready="'+Boolean(boss.active)+'"'+(boss.stance?' data-stance="'+boss.stance+'"':'')+'><i class="rfBossBody"></i><i class="rfBossTrim"></i><i class="rfBossLamp"></i></div>':'';
  const paintedObjective=boss&&['battery','gate','redoubt'].includes(boss.kind);
  const coverX=posts.guards[0]-1.4;
  const coverDepth=bootHeight(art,posts.guards[0],posts.ranks[0])-1.2;
  const coverRank=posts.ranks[0]?'far':'near';
  const defenseCover='<i class="rfDressing" data-kind="'+posts.cover+'" data-rank="'+coverRank+'" aria-hidden="true" style="'+
    groundPlacement(art,coverX,posts.ranks[0])+';--rf-z:'+(coverDepth/100).toFixed(4)+'"></i>';
  const kit=repair?'<i class="sprite crate rfRepairKit" aria-hidden="true" style="'+
    groundPlacement(art,Math.min(96,posts.guards[mechanic]+4.3),posts.ranks[mechanic])+'"></i>':'';
  const defense=fieldNumber(run?.b?.defense),wear=defense?Math.max(0,Math.min(3,Math.floor(4*(1-fieldNumber(report?.beforeDef??run.b.def)/defense)))):0;
  return '<section class="rollField'+(boss?' rfBossField':'')+'" aria-label="Battlefield" style="--rf-advance:'+fieldProgress(ground,target)+'%;--rf-flag-x:'+posts.flag+'%;--rf-flag-depth:'+posts.flagDepth+'%;--rf-flag-z:'+posts.flagDepth/100+'">'+
    '<div class="rfWorld rfTerrain-'+art+'" data-wear="'+wear+'" role="img" aria-label="'+fieldEscape(accessible)+'">'+
      '<div class="rfSkyPlane"><i class="rfPanorama"></i></div><div class="rfFarPlane"><div class="rfPanorama">'+(paintedObjective?landmark:'')+'</div></div><div class="rfAtmosphere"></div><div class="rfMidDress"><i></i></div><div class="rfNearPlane"><i class="rfPanorama"></i></div>'+
      (paintedObjective?'':landmark)+'<div class="rfFlag"><i></i></div><i class="rfRearLine"></i><div class="rfAllies">'+rolledActors(faces,held,art)+'</div>'+guardMarkup+defenseCover+
      kit+fieldOrderLandmarks(report,layout)+'<div class="rfNearDress"><i></i></div><div class="rfFieldLight"></div><div class="rfFireLayer"></div></div>'+
    fieldOrderTargets(report,layout)+'<div class="rfCaption" aria-live="polite" aria-atomic="true"><strong>'+fieldEscape(boss?.title||orderTitle||title)+'</strong><span>'+fieldEscape(boss?.detail||orderCaption||caption)+'</span></div>'+
    '<button class="rfSkip" type="button" hidden>Skip</button></section>';
}

export function enterFieldRoll(world,loose){
  if(!world||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  for(const actor of world.querySelectorAll('.rfFriend')){
    if(!loose.includes(Number(actor.dataset.faceIndex))||actor.classList.contains('rfIssued'))continue;
    const step=actor.dataset.family==='troop'?'rfArriving':'rfUnpacked';
    actor.classList.add(step);
    const end=event=>{
      if(event.target!==actor)return;
      actor.classList.remove(step);
      actor.removeEventListener('animationend',end);
    };
    actor.addEventListener('animationend',end);
  }
}

function fieldShot(world,source,target,incoming){
  if(!source||!target)return;
  const w=world.getBoundingClientRect(),a=source.getBoundingClientRect(),b=target.getBoundingClientRect();
  const muzzle=source.querySelector('.rfMuzzleOrigin')?.getBoundingClientRect();
  const sx=(muzzle?.left??(a.left+a.width*(incoming?.15:.85)))-w.left,sy=(muzzle?.top??(a.top+a.height*.37))-w.top;
  const tx=b.left-w.left+b.width*.5,ty=b.top-w.top+b.height*.50;
  const dx=tx-sx,dy=ty-sy,length=Math.hypot(dx,dy);
  if(!length)return;
  // Anchor at the muzzle, point at the other actor, then move a short dash
  // along the local positive X axis. Returning fire naturally points left.
  const layer=world.querySelector('.rfFireLayer'),ray=document.createElement('div');
  ray.className='rfRay '+(incoming?'rfIncoming':'rfOutgoing');
  ray.style.left=sx+'px';ray.style.top=sy+'px';
  ray.style.width=length+'px';ray.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
  ray.style.setProperty('--rf-travel',length+'px');
  ray.innerHTML='<i class="rfMuzzle"></i><i class="rfBolt"></i><i class="rfImpact"></i>';
  layer.append(ray);
  fieldShotAtmosphere(world,source,target,sx);
}
function faceDetail(face,healed){
  const parts=[];
  for(const [key,label] of [['hits','hits'],['ground','ground'],['cover','cover'],['heal','troops'],['supply','supply']]){
    const amount=key==='heal'?healed:Number(face[key])||0;
    if(amount)parts.push((amount>0?'+':'−')+Math.abs(amount)+' '+(key==='hits'&&amount===1?'hit':key==='heal'&&amount===1?'troop':label));
  }
  if(parts.length)return parts.join(' · ');
  if(face.family==='weapon')return 'Needs a free troop';
  if(face.id==='colors')return 'Needs 2 different troops';
  return face.id==='mark'?'Needs a troop':'No effect';
}
export async function playRollField(scene,run,report,onBeat){
  if(!scene||!report)return;
  const world=scene.querySelector('.rfWorld'),skip=scene.querySelector('.rfSkip'),caption=scene.querySelector('.rfCaption');
  if(!world||!caption)return;
  const allies=world.querySelector('.rfAllies'),layer=world.querySelector('.rfFireLayer');
  // The rules may already have advanced to the next roll. Playback always
  // represents the submitted dice, including any duplicate people or weapons.
  allies.innerHTML=rolledActors(report.faces||[],[],fieldModel(run,report).art);
  const actors=[...allies.querySelectorAll('.rfFriend')];
  const troops=actors.filter(a=>a.dataset.family==='troop');
  const pairs=fieldCrews(report.faces||[]);
  const enemy=world.querySelector('.rfFrontGuard');
  const supportGunner=world.querySelector('.rfFoe[data-role="enemyHeavy"]');
  const enemyShooter=fieldNumber(report.enemy?.loss)>=5&&supportGunner?supportGunner:enemy;
  let skipped=document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches,finishWait;
  const skipNow=()=>{skipped=true;finishWait?.();};
  const visibility=()=>{if(document.hidden)skipNow();};
  function pause(ms){
    if(skipped)return Promise.resolve();
    return new Promise(done=>{
      function finish(){clearTimeout(timer);finishWait=null;done();}
      const timer=setTimeout(finish,ms);finishWait=finish;
    });
  }
  function beat(kind,title,detail,index=null,members=[],source=null){
    caption.children[0].textContent=title;caption.children[1].textContent=damageTerm(detail||'');
    scene.dataset.beat=kind;
    onBeat?.({kind,title,detail,index,members,source,face:index===null?null:report.faces[index]});
  }
  function scoreBurst(text,boost=false,anchor=enemy,tone='damage'){
    const pop=document.createElement('span');
    pop.className='rfScoreBurst'+(boost?' boost':'');pop.dataset.tone=tone;pop.textContent=text;
    if(anchor){
      const a=anchor.getBoundingClientRect(),w=world.getBoundingClientRect();
      pop.style.setProperty('--rf-pop-x',((a.left+a.width*.5-w.left)*100/Math.max(1,w.width))+'%');
    }
    layer.append(pop);
  }
  function scrub(){
    world.querySelectorAll('[data-effect]').forEach(el=>el.removeAttribute('data-effect'));
    troops.forEach(t=>t.classList.remove('rfMarching'));
    layer.replaceChildren();
  }
  function moveLine(next){
    if(next===ground)return;
    troops.forEach(t=>t.classList.add('rfMarching'));
    const distance=fieldProgress(next,report.target)-fieldProgress(ground,report.target);
    const seconds=Math.min(.55,Math.max(.23,Math.abs(distance)*.055));
    scene.style.setProperty('--rf-step-time',seconds+'s');
    scene.style.setProperty('--rf-advance',fieldProgress(next,report.target)+'%');
    ground=next;
  }
  // Give the viewer a visible preparation, a definite source and an impact.
  // Shots blocked by cover kick dirt beside the ducking company.
  async function exchange(shooter,target,incoming,impact){
    if(!shooter||!target||skipped)return;
    shooter.setAttribute('data-effect','aiming');
    await pause(95);
    if(skipped)return;
    shooter.setAttribute('data-effect','firing');
    fieldShot(world,shooter.querySelector('.rfFigure'),target,incoming);
    await pause(115);
    if(skipped)return;
    if(impact)target.closest('.rfActor')?.setAttribute('data-effect',impact);
  }
  const result=report.win?'Position taken':report.defeat?'Position lost':'Turn resolved';
  const boss=fieldBossSignal(run,report);
  const reply=report.enemy||run?.b?.enemy||{};
  const replyDetail=[report.losses?report.losses+(report.losses===1?' troop lost':' troops lost'):'Troops protected',
    ...(report.retreat?['−'+report.retreat+' ground']:[]),...(report.repair?['+'+report.repair+' defense']:[])].join(' · ');
  let ground=fieldNumber(report.beforeGround),healing=fieldNumber(report.heal),directedTroop=null;
  scene.classList.add('rfPlaying');
  if(skip){skip.hidden=skipped;skip.disabled=false;skip.addEventListener('click',skipNow);}
  document.addEventListener('visibilitychange',visibility);
  try{
    for(const [index,face] of (report.faces||[]).entries()){
      if(skipped)break;
      if(face.family==='number')continue;
      scrub();
      const actor=actors.find(a=>Number(a.dataset.faceIndex)===index);
      const flags=[face.active===false?'idle':'active'];
      if(face.cover>0)flags.push(face.id==='smoke'?'smoke':'cover');
      if(face.supply>0)flags.push('supply');
      const healed=Math.min(healing,fieldNumber(face.heal));healing-=healed;
      if(healed)flags.push('heal');
      if(face.ground>0)flags.push('advance');
      if(face.active!==false&&(face.id==='mark'||face.id==='scope'))enemy?.setAttribute('data-effect','spotted');
      actor?.setAttribute('data-effect',flags.join(' '));
      const carrier=actor?.dataset.carrier===undefined?null:actors.find(a=>a.dataset.faceIndex===actor.dataset.carrier);
      if(carrier && (face.id==='mark'||face.id==='scope'))carrier.setAttribute('data-effect','spotting');
      if(actor&&face.active!==false&&(face.id==='smoke'||face.family==='troop'&&face.ground>0))fieldBootAtmosphere(world,actor,face.id==='smoke');
      beat('face',face.name,faceDetail(face,healed),index);
      if(face.family==='tactic'&&face.active!==false&&!face.hits&&!face.ground){
        const helper=troops.find(t=>t.dataset.faceId==='sapper'||t.dataset.faceId==='radio')||troops[0];
        helper?.setAttribute('data-effect','work');
      }
      if(face.hits>0){
        if(report.damage)scoreBurst('+'+face.hits+' damage');
        // Weapons fire from a person in the roll. A support-only effect
        // without a person is illustrated at its own marker.
        const pair=pairs.find(p=>p.weapon===index);
        const assigned=pair&&actors.find(a=>Number(a.dataset.faceIndex)===pair.troop);
        const pairShooter=face.id==='mark'&&pairs.length?actors.find(a=>Number(a.dataset.faceIndex)===pairs[0].troop):null;
        const shooter=face.family==='troop'||face.id==='halftrack'?actor:assigned||pairShooter||troops[index%Math.max(1,troops.length)];
        if(carrier&&face.id==='mark')await pause(180);
        if(shooter){
          await exchange(shooter,enemy?.querySelector('.rfFigure'),false,face.id==='mark'?'spotted hit':'hit');
        }
      }else if(face.ground)scoreBurst('+'+face.ground+' ground',false,actor,'ground');
      else if(healed)scoreBurst('+'+healed+(healed===1?' troop':' troops'),false,actor,'heal');
      else if(face.supply)scoreBurst('+'+face.supply+' supply',false,actor,'supply');
      else if(face.cover)scoreBurst('+'+face.cover+' cover',false,actor,'cover');
      if(face.ground>0)moveLine(ground+face.ground);
      await pause(face.active===false?180:face.hits&&!face.ground?235:410);
    }
    const power=report.impact;
    if(!skipped&&power&&(power.hits||power.cover||power.ground)){
      scrub();
      const faces=report.faces,values=faces.map(f=>rollCards[f.id].pip||0);
      const highest=Math.max(...values);
      const repeat=values.find(v=>v&&values.filter(x=>x===v).length>=2);
      const straight=values.find(v=>v&&values.includes(v+1)&&values.includes(v+2));
      const target=faces.findIndex(f=>f.id===power.key);
      const members=faces.flatMap((f,i)=>{
        if(values[i]){
          const uses=power.key==='high'?values[i]===highest:power.key==='straight'?values[i]>=straight&&values[i]<=straight+2:values[i]===repeat;
          return uses?[i]:[];
        }
        return (power.key==='high'?f.hits>0:power.key==='straight'?f.ground||f.cover:i===target)?[i]:[];
      });
      actors.filter(a=>members.includes(Number(a.dataset.faceIndex))).forEach(a=>a.setAttribute('data-effect','linked'));
      const gain=faceDetail(power,0),powered=actors.find(a=>members.includes(Number(a.dataset.faceIndex)));
      scoreBurst(damageTerm(gain),true,power.hits?enemy:powered,power.hits?'damage':power.ground?'ground':'cover');
      moveLine(ground+power.ground);
      beat('link',power.name,gain,null,members,'number');await pause(680);
    }
    if(!skipped&&report.specialty){
      const specialty=report.specialty;
      scrub();
      const members=report.faces.flatMap((face,index)=>{
        if(specialty.hits)return face.family==='troop'||face.crew?[index]:[];
        if(specialty.ground)return face.id==='scout'||face.family==='number'?[index]:[];
        return face.cover||face.id==='medic'||(report.impact?.cover&&face.family==='number')?[index]:[];
      });
      const sources=actors.filter(a=>members.includes(Number(a.dataset.faceIndex)));
      sources.forEach(a=>a.setAttribute('data-effect','linked'));
      const gain=specialty.text||faceDetail(specialty,specialty.heal||0);
      if(specialty.hits&&troops.length){
        troops.at(-1).setAttribute('data-effect','linked firing');
        fieldShot(world,troops.at(-1).querySelector('.rfFigure'),enemy?.querySelector('.rfFigure'),false);
        enemy?.setAttribute('data-effect','hit');
      }
      scoreBurst(damageTerm(gain),true,specialty.hits?enemy:sources[0]||troops[0],specialty.hits?'damage':specialty.ground?'ground':'heal');
      moveLine(ground+fieldNumber(specialty.ground));
      beat('link',specialty.name,gain,null,members,'specialty');await pause(545);
    }
    for(const link of report.links||[]){
      if(skipped)break;
      scrub();
      actors.filter(a=>link.members.includes(Number(a.dataset.faceIndex))).forEach(a=>a.setAttribute('data-effect','linked'));
      if(link.axis==='ground')moveLine(ground+link.amount);
      if(report.damage&&link.key==='called'){
        const firingTroop=troops.find(t=>link.members.includes(Number(t.dataset.faceIndex)));
        scoreBurst('×1.5 Called shot',true);
        beat('link',link.name,damageLine(report),null,link.members,link.key);
        await exchange(firingTroop,enemy?.querySelector('.rfFigure'),false,'hit');
      }else{
        beat('link',link.name,'+'+link.amount+' '+link.axis+' from the three marked dice',null,link.members,link.key);
      }
      await pause(770);
    }
    const otherBonuses=(report.combos||[]).filter(text=>!(report.interrupted&&text.startsWith('Barrage interrupted'))&&text!==report.specialty?.text&&text!==report.impact?.name&&!(report.links||[]).some(l=>l.text===text));
    if(!skipped&&otherBonuses.length){
      scrub();scene.classList.add('rfCombo');
      moveLine(report.beforeGround+(report.beforeProtection?.ground??report.ground)-(report.order?.ground||0));
      if(report.damage?.colors>1)scoreBurst('×1.25 Company colors',true);
      beat('combo','Combination',otherBonuses.join(' · '));await pause(485);
      scene.classList.remove('rfCombo');
    }
    if(!skipped && report.order){
      scrub();moveLine(report.beforeGround+(report.beforeProtection?.ground??report.ground));
      directedTroop=performFieldOrder(world,report);
      beat('order',report.order.name,report.order.detail+' · −'+report.order.cost+' supply',null,report.order.members,report.order.key);
      await pause(640);
    }
    let shieldDetail='';
    if(boss?.stance==='damage'&&report.damage?.blocked)shieldDetail='Stopped '+report.damage.blocked+' damage';
    if(boss?.stance==='ground'){
      if(report.ground>0)shieldDetail='Stopped 3 ground';
      else if(report.faces.some(f=>f.ground>0)||report.impact?.ground||report.specialty?.ground)shieldDetail='Stopped your advance';
    }
    if(!skipped&&report.interrupted){
      scrub();
      const battery=world.querySelector('.rfBossPiece');
      battery?.setAttribute('data-effect','interrupted');
      const source=troops.at(-1);
      if(source&&battery){
        source.setAttribute('data-effect','firing');
        fieldShot(world,source.querySelector('.rfFigure'),battery,false);
      }
      beat('boss','Barrage interrupted','4 damage diverted · 3 fewer troops threatened');await pause(540);
    }
    if(!skipped&&shieldDetail){
      scrub();
      world.querySelector('.rfBossPiece')?.setAttribute('data-effect','shield');
      if(boss.stance==='ground')moveLine(report.beforeGround+report.ground);
      beat('boss',boss.title,shieldDetail);await pause(485);
    }
    if(!skipped){
      scrub();
      if(report.win){
        completeFieldPosition(world,report);
        scene.classList.add('rfCaptured');
        scoreBurst('Position taken',true,world.querySelector('.rfFlag'),'capture');beat('capture',result,'Road secured');await pause(795);
      }else{
        enemy?.setAttribute('data-effect',report.retreat?'counter':'active');
        const protectedTroop=report.order?.key==='cover'?directedTroop:null;
        const front=protectedTroop&&!report.losses?protectedTroop:
          troops.find(t=>t!==protectedTroop&&!t.classList.contains('rfBack'))||troops.find(t=>t!==protectedTroop)||troops[0];
        const intercept=protectedTroop&&!report.losses&&world.querySelector('.rfOrderSite[data-key="cover"] .rfCoverIntercept');
        const destination=intercept||front?.querySelector(report.losses?'.rfFigure':'.rfGroundTarget')||world.querySelector('.rfRearLine');
        if(fieldNumber(reply.loss)||report.losses){
          troops.filter(t=>!report.losses||t!==front).forEach(t=>t.setAttribute('data-effect','cover'));
          beat('reply',reply.name||'Enemy reply',replyDetail,null,[],'incoming');
          await exchange(enemyShooter,destination,true,report.losses?'loss':'cover');
        }
        const penalty=report.retreat?'−'+report.retreat+' ground':'';
        const losses=report.losses?'−'+report.losses+(report.losses===1?' troop':' troops'):'';
        const allyResult=[losses||(fieldNumber(reply.loss)?'Cover held':''),penalty].filter(Boolean).join(' · ');
        if(allyResult){
          front?.setAttribute('data-effect',report.losses?'loss':'cover');
          scoreBurst(allyResult,false,front||world.querySelector('.rfRearLine'),report.losses?'loss':'cover');
        }
        if(report.retreat){
          enemy?.setAttribute('data-effect','counter');
          const counterStep=Math.min(5,fieldProgress(report.retreat,report.target));
          world.style.setProperty('--rf-counter-step',counterStep+'%');
        }
        if(report.repair){
          const repairer=world.querySelector('.rfFoe[data-post="repair"]')||enemy;
          repairer?.setAttribute('data-effect','work');
          scoreBurst('+'+report.repair+' defense',false,repairer,'repair');
        }
        moveLine(report.endGround);
        const extra=boss?.active?fieldBossReply(boss.kind,report):'';
        if(extra){
          world.querySelector('.rfBossPiece')?.setAttribute('data-effect','reply');
          beat('reply',boss.title,extra+' · '+replyDetail,null,[],'resolved');
        }else beat('reply',report.interrupted?'Barrage interrupted':reply.name||'Enemy reply',replyDetail,null,[],'resolved');
        await pause(640);
      }
    }
    scene.style.setProperty('--rf-advance',fieldProgress(report.endGround,report.target)+'%');
    scene.classList.toggle('rfCaptured',!!report.win);
    const supplyChange=report.supply-(report.order?.cost||0);
    beat('result',result,[report.endTroops+' troops left',...(supplyChange?[(supplyChange>0?'+':'−')+Math.abs(supplyChange)+' supply']:[])].join(' · '));
  }finally{
    world.querySelector('.rfScreenSmoke')?.remove();
    scrub();scene.classList.remove('rfPlaying','rfCombo');document.removeEventListener('visibilitychange',visibility);
    if(skip){skip.hidden=true;skip.removeEventListener('click',skipNow);}
  }
}
