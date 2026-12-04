import {triFaces} from './triad-rules.mjs';

const triFieldTerrains=['beach','pasture','crossing','depot','ridge','battery'];
const triFieldArt=['rifle','scout','engineer','medic','operator','officer'];
const triFieldKits=['none','rifle','carbine','marksman','automatic','bazooka','mortar'];
// Muzzle positions in each person's 96px loadout cel, by row and issued kit.
const triFieldMuzzles=[
  [[0,0],[93,34],[90,32],[93,33],[93,34],[92,32],[62,55]],
  [[0,0],[93,36],[87,34],[91,36],[91,36],[89,34],[59,63]],
  [[0,0],[93,34],[91,32],[93,34],[93,34],[93,32],[62,58]],
  [[0,0],[93,36],[91,34],[93,36],[93,34],[93,34],[60,59]],
  [[0,0],[93,38],[86,36],[91,37],[93,36],[88,36],[60,61]],
  [[0,0],[93,36],[89,34],[93,35],[93,34],[91,34],[63,56]]
];
const triFieldStations={
  beach:[24,13,36,74,86],pasture:[27,10,37,72,88],crossing:[19,32,10,73,87],
  depot:[29,15,39,71,84],ridge:[24,10,35,76,89],battery:[22,34,11,73,88]
};
const triFieldRanks=[{z:.059,scale:1,layer:4},{z:.19,scale:.72,layer:2},{z:.125,scale:.84,layer:3}];
const triFieldEscape=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const triFieldValue=(value,max=Number.MAX_SAFE_INTEGER)=>Math.max(0,Math.min(max,Number(value)||0));
const triFieldAdvance=ground=>triFieldValue(ground,6)*2.1;
const triFieldGuardCount=(hp,max)=>hp<=0?0:Math.max(1,Math.min(3,Math.ceil(3*hp/Math.max(1,max))));
function triFieldPlacement(x,rank){
  return '--rf-x:'+x+'%;--rf-z:'+rank.z+';--rf-perspective:'+rank.scale+';--rf-layer:'+rank.layer;
}
function triFieldActor({id,art,x,rank,foe=false,held=false,weaponHeld=false,weapon='',reserve=false}){
  const person=Math.max(0,triFieldArt.indexOf(art));
  const kit=foe?(art==='enemyHeavy'?'automatic':'rifle'):triFieldKits.includes(weapon)?weapon:'none';
  const kitIndex=triFieldKits.indexOf(kit);
  const [mx,my]=foe?[1,art==='enemyHeavy'?29:34]:triFieldMuzzles[person][kitIndex];
  const classes=['rfActor',foe?'rfFoe':'rfFriend',rank.layer===2?'rfBack':'',held?'tfHeld':'',weaponHeld?'tfWeaponHeld':'',reserve?'tfReserve':''].filter(Boolean).join(' ');
  const drawing=foe?'rfSoldier':'tfLoadout';
  const frame=foe?'--rf-row-soldier:'+(art==='enemyHeavy'?100:87.5)+'%':
    '--tf-kit-x:'+(kitIndex*100/6)+'%;--tf-person-y:'+(person*20)+'%';
  const equipped=kit!=='none';
  return '<div class="'+classes+'" data-tf-actor="'+id+'" data-role="'+triFieldEscape(art)+'"'+(equipped?' data-weapon="'+kit+'"':'')+
    ' style="'+triFieldPlacement(x,rank)+';'+frame+';--tf-mx:'+mx/96*100+'%;--tf-my:'+my/96*100+'%">'+
    '<i class="rfShadow"></i><i class="rfCast '+drawing+'"></i><i class="tfFocusMark"></i>'+
    '<span class="rfFigure"><i class="tfPerson '+drawing+'" data-kit="'+kit+'"></i>'+
    (equipped?'<i class="tfMuzzle"></i>':'')+'<i class="tfTarget"></i></span></div>';
}
function triFieldObstacle(terrain,armor,x){
  // A fieldwork occupies the garrison's lane; the personnel remain distinct
  // targets. Its armor lasts until the encounter ends.
  if(!armor)return '';
  const vehicle=['depot','ridge'].includes(terrain);
  const bunker=terrain==='battery'||armor>=3&&!vehicle;
  const kind=vehicle?'vehicle':bunker?'bunker':'wall';
  const art=vehicle?'<i class="rfVehicle"></i>':bunker?'<i class="tfBunker"></i>':'<i class="tfWall"></i>';
  return '<div class="tfArmor tfArmor-'+kind+'" data-tf-armor="'+armor+'" style="--tf-emplacement-x:'+x+'%">'+
    '<i class="tfDefenseShade"></i>'+art+'<i class="tfIntercept"></i></div>';
}
function triFieldForces(run,preview,terrain){
  const [near,rear,wing,guard1,guard2]=triFieldStations[terrain];
  const positions=[near,rear,wing];
  const rows=preview?.soldiers||[];
  const dice=run.dice||[];
  const actors=rows.length?rows.map((row,i)=>{
    const rank=triFieldRanks[i%3];
    const held=Boolean(dice[row.index]?.held);
    const supported=Number.isInteger(row.weaponIndex)&&row.weaponIndex>=0;
    return triFieldActor({id:'p'+row.index,art:row.art||triFaces[row.face]?.art,x:positions[i%3],rank,held,
      weaponHeld:supported&&Boolean(dice[row.weaponIndex]?.held),weapon:row.weapon||''});
  }):[triFieldActor({id:'reserve',art:'rifle',x:9,rank:triFieldRanks[1],reserve:true})];
  const enemyCount=triFieldGuardCount(run.enemyTroops,run.maxEnemyTroops);
  const enemyStations=[guard1,guard2,guard1+11];
  for(let i=0;i<enemyCount;i++){
    actors.push(triFieldActor({id:'e'+i,art:i===1?'enemyHeavy':'enemyRifle',x:enemyStations[i],rank:triFieldRanks[i],foe:true}));
  }
  return actors.join('')+triFieldObstacle(terrain,triFieldValue(run.armor),guard1-1.1);
}
export function triadField(run,preview){
  const terrain=triFieldTerrains.includes(run.position?.art)?run.position.art:'beach';
  const name=triFieldEscape(run.position?.name||'Battlefield');
  const aria=name+'. '+triFieldValue(run.troops)+' friendly troops, '+triFieldValue(run.enemyTroops)+' enemy troops and '+triFieldValue(run.armor)+' armor.';
  return '<section class="triField rollField" aria-label="Battlefield" data-enemy-max="'+triFieldValue(run.maxEnemyTroops)+'" data-company="'+triFieldValue(run.troops)+'">'+
    '<div class="rfWorld rfTerrain-'+terrain+'" aria-label="'+aria+'" role="img" style="--rf-advance:'+triFieldAdvance(run.ground)+'%">'+
    '<div class="rfSkyPlane"><i class="rfPanorama"></i></div><div class="rfFarPlane"><i class="rfPanorama"></i></div>'+
    '<i class="rfAtmosphere"></i><div class="rfMidDress"><i></i></div><div class="rfNearPlane"><i class="rfPanorama"></i></div>'+
    triFieldForces(run,preview,terrain)+'<i class="tfScreen"></i><div class="rfNearDress"><i></i></div><div class="rfFieldLight"></div><div class="tfFx"></div></div>'+
    '<output class="tfCallout" hidden></output><button type="button" class="tfSkip" aria-label="Skip attack animation" hidden>Skip</button></section>';
}

function triFieldPoint(node,world){
  if(!node)return null;
  const rect=node.getBoundingClientRect(),origin=world.getBoundingClientRect();
  return {x:rect.left+rect.width*.5-origin.left,y:rect.top+rect.height*.5-origin.top};
}
function triFieldShot(world,from,to,tone,delay=0,weapon=''){
  const origin=triFieldPoint(from,world),goal=triFieldPoint(to,world);
  if(!origin||!goal)return;
  const layer=world.querySelector('.tfFx');
  const ray=world.ownerDocument.createElement('i');
  const dx=goal.x-origin.x,dy=goal.y-origin.y;
  ray.className='tfRay';ray.dataset.tone=tone;ray.dataset.weapon=weapon;
  ray.style.left=origin.x+'px';ray.style.top=origin.y+'px';
  ray.style.width=Math.hypot(dx,dy)+'px';
  ray.style.setProperty('--tf-angle',Math.atan2(dy,dx)+'rad');
  ray.style.setProperty('--tf-delay',delay+'ms');
  ray.innerHTML='<i class="tfFlash"></i><i class="tfTracer"></i><i class="tfImpact"></i>';
  layer.append(ray);
  if(weapon==='mortar'){
    const shell=world.ownerDocument.createElement('i');
    shell.className='tfArcingRound';
    const rise=Math.max(1,Math.min(origin.y,goal.y)-Math.abs(dx)*.24);
    shell.style.offsetPath="path('M "+origin.x+" "+origin.y+" Q "+(origin.x+goal.x)*.5+" "+rise+" "+goal.x+" "+goal.y+"')";
    shell.style.animationDelay=delay+'ms';layer.append(shell);
  }
}
function triFieldEnemyLine(world,remaining,maximum){
  const count=triFieldGuardCount(remaining,maximum);
  const guards=[...world.querySelectorAll('.rfFoe')];
  for(const [i,actor] of guards.entries())actor.classList.toggle('tfGone',i>=count);
  return guards.filter((actor,i)=>i<count);
}
function triFieldReadout(field,text,type){
  const callout=field.querySelector('.tfCallout');
  callout.hidden=!text;callout.textContent=text;callout.dataset.tone=type;
}
function triFieldClearBeat(world){
  for(const actor of world.querySelectorAll('[data-effect]'))actor.removeAttribute('data-effect');
  world.querySelector('.tfFx').replaceChildren();
}
const triFieldRunning=new WeakMap();
export function triadFocus(root,indices=[]){
  const stage=root?.matches('.triField')?root:root?.querySelector('.triField');
  if(!stage)return;
  const people=new Set(indices.map(i=>'p'+i));
  for(const actor of stage.querySelectorAll('.rfFriend:not(.tfReserve)')){
    actor.classList.toggle('tfFocused',people.has(actor.dataset.tfActor));
  }
}
export async function triadAttack(root,report,onBeat){
  const field=root?.matches('.triField')?root:root?.querySelector('.triField');
  if(!field||!report)return;
  const world=field.querySelector('.rfWorld'),skip=field.querySelector('.tfSkip');
  if(!world||!skip)return;
  triadFocus(field);
  triFieldRunning.get(field)?.();
  let skipped=false,wake=()=>{};
  const halt=()=>{skipped=true;wake();};
  const pause=ms=>skipped||!field.isConnected?Promise.resolve():new Promise(resolve=>{
    const finish=()=>{clearTimeout(timer);wake=()=>{};resolve();};
    const timer=setTimeout(finish,ms);wake=finish;
  });
  triFieldRunning.set(field,halt);
  let remaining=triFieldValue(report.enemyBefore),troops=triFieldValue(report.troopsBefore),ground=triFieldValue(report.beforeGround),firstBlock=true;
  const signal=(step,soldierIndex)=>onBeat?.({step,soldierIndex,enemyTroops:remaining,troops,ground});
  const maximum=triFieldValue(field.dataset.enemyMax);
  skip.hidden=false;skip.addEventListener('click',halt);
  field.classList.add('tfPlaying');
  if(field.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches)skipped=true;
  const actors=[...world.querySelectorAll('.rfFriend:not(.tfReserve)')];
  const actorFor=i=>actors.find(a=>a.dataset.tfActor==='p'+i);
  try{
    signal('start');
    world.dataset.tactic=report.tactic||'';
    if(report.combo?.appliedBonus>0&&!skipped){
      field.dataset.beat='combo';
      triFieldReadout(field,report.combo.name+' ×'+report.combo.multiplier+' · +'+report.combo.appliedBonus+' damage','combo');
      for(const index of report.combo.people||[])actorFor(index)?.classList.add('tfComboActor');
      await pause(510);
      for(const actor of actors)actor.classList.remove('tfComboActor');
    }
    if(report.groundGain>0&&!skipped){
      field.dataset.beat='ground';triFieldReadout(field,'+'+report.groundGain+' ground','ground');
      for(const actor of actors)actor.setAttribute('data-effect','advance');
      ground=report.endGround;world.style.setProperty('--rf-advance',triFieldAdvance(ground)+'%');signal('ground');
      await pause(360);
    }
    for(const row of report.soldiers||[]){
      if(skipped||remaining<=0)break;
      triFieldClearBeat(world);field.dataset.beat='person-'+row.index;
      const actor=actorFor(row.index);
      const foes=triFieldEnemyLine(world,remaining,maximum);
      const target=foes.at(-1);
      const hit=triFieldValue(row.appliedDamage);
      const blocked=triFieldValue(row.blocked);
      const armor=world.querySelector('.tfArmor');
      if(!hit&&!blocked)continue;
      actor?.setAttribute('data-effect',row.weapon?'firing':'support');
      const muzzle=actor?.querySelector('.tfMuzzle');
      if(blocked&&armor){
        triFieldShot(world,muzzle,armor.querySelector('.tfIntercept'),'block',0,row.weapon);
        armor.setAttribute('data-effect','block');
      }
      if(hit){
        triFieldShot(world,muzzle,target?.querySelector('.tfTarget'),row.bypass?'bypass':'hit',blocked?85:0,row.weapon);
        target?.setAttribute('data-effect','hit');
      }
      const result=[hit?'−'+hit+' enemy '+(hit===1?'troop':'troops'):'',blocked?blocked+' blocked':'',hit&&row.bypass?'bypass':''].filter(Boolean).join(' · ');
      const action=row.weapon?row.name:row.name+' supports squad';
      triFieldReadout(field,action+' · '+result,hit?'hit':'block');
      remaining=Math.max(0,remaining-hit);signal('person',row.index);
      await pause(firstBlock&&blocked?560:445);
      if(blocked)firstBlock=false;
      triFieldEnemyLine(world,remaining,maximum);
    }
    if(!skipped&&report.heal>0){
      triFieldClearBeat(world);field.dataset.beat='heal';
      const helper=actors.find(actor=>actor.dataset.role==='medic')||actors[0];
      helper?.setAttribute('data-effect','heal');
      troops+=report.heal;signal('heal');
      triFieldReadout(field,'Recovered '+report.heal+' company '+(report.heal===1?'troop':'troops'),'ground');
      await pause(340);
    }
    if(!skipped&&!report.win){
      triFieldClearBeat(world);field.dataset.beat='reply';
      const enemy=triFieldEnemyLine(world,remaining,maximum)[0];
      const receiving=actors[0]||world.querySelector('.tfReserve');
      const loss=triFieldValue(report.losses),covered=triFieldValue(report.cover);
      enemy?.setAttribute('data-effect','firing');
      receiving?.setAttribute('data-effect',loss?'loss':'cover');
      triFieldShot(world,enemy?.querySelector('.tfMuzzle'),receiving?.querySelector('.tfTarget'),loss?'reply':'block');
      troops=report.endTroops;signal('reply');
      triFieldReadout(field,loss?'Enemy reply · −'+loss+' company '+(loss===1?'troop':'troops'):covered?'Cover stops the enemy reply':'Company holds','reply');
      await pause(520);
    }else if(!skipped&&report.win){
      triFieldClearBeat(world);field.dataset.beat='victory';
      for(const actor of actors)actor.setAttribute('data-effect','advance');
      world.classList.add('tfBreakthrough');triFieldReadout(field,'Enemy line cleared','ground');
      signal('victory');
      await pause(470);
    }
  }finally{
    skip.removeEventListener('click',halt);
    if(triFieldRunning.get(field)===halt){
      triFieldRunning.delete(field);
      triFieldClearBeat(world);
      remaining=triFieldValue(report.endEnemyTroops);troops=triFieldValue(report.endTroops);ground=triFieldValue(report.endGround);
      triFieldEnemyLine(world,remaining,maximum);
      world.style.setProperty('--rf-advance',triFieldAdvance(ground)+'%');
      delete world.dataset.tactic;
      skip.hidden=true;field.classList.remove('tfPlaying');field.dataset.beat='settled';
      triFieldReadout(field,'','');
      signal('settled');
    }
  }
}
