import {handFaces} from './hand-dice.mjs';
import {handPoints} from './hand-points.mjs';

// The six rows and seven kit columns match the illustrated, single-body loadout atlas.
const hfRoles=['rifle','scout','engineer','medic','operator','officer'];
const hfKits=['none','rifle','carbine','marksman','automatic','bazooka','mortar'];
const hfMuzzles=[
  [null,[93,34],[90,32],[93,33],[93,34],[92,32],[62,55]],
  [null,[93,36],[87,34],[91,36],[91,36],[89,34],[59,63]],
  [null,[93,34],[91,32],[93,34],[93,34],[93,32],[62,58]],
  [null,[93,36],[91,34],[93,36],[93,36],[93,34],[60,59]],
  [null,[93,38],[86,36],[91,37],[93,36],[88,36],[60,61]],
  [null,[93,36],[89,34],[93,35],[93,34],[91,34],[63,56]]
];
const hfTerrains=['beach','pasture','crossing','depot','ridge','battery'];
const hfAlliesX={beach:24,pasture:27,crossing:21,depot:26,ridge:24,battery:22};
const hfEscape=value=>String(value??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const hfNumber=(value,ceiling=100000)=>Math.min(ceiling,Math.max(0,Number(value)||0));
const hfAdvance=ground=>Math.min(12,hfNumber(ground)*1.5);
// Both friendly sprite sheets use 96px cells and the same standing height.
// Keep every member, including the active soldier, on one perspective scale.
const hfTroopScale=depth=>.60-.62*depth;
function hfPlace(x,z,scale,layer){
  return '--rf-x:'+x+'%;--rf-z:'+z+';--rf-perspective:'+scale+';--rf-layer:'+layer;
}
function hfLead(run,terrain,focusedIds){
  const person=run.dice?.[0]?.face||run.report?.person,weapon=run.dice?.[1]?.face||run.report?.weapon;
  const role=person?handFaces[person]?.art:'scout';
  const row=Math.max(0,hfRoles.indexOf(role));
  const kit=person&&hfKits.includes(weapon)?weapon:'none';
  const col=hfKits.indexOf(kit),muzzle=hfMuzzles[row][col];
  const depth=.069;
  const style=hfPlace(hfAlliesX[terrain]+5,depth,hfTroopScale(depth),4)+
    ';--tf-kit-x:'+(col*100/6)+'%;--tf-person-y:'+row*20+'%'+
    (muzzle?';--tf-mx:'+muzzle[0]/96*100+'%;--tf-my:'+muzzle[1]/96*100+'%':'');
  const focus=Array.isArray(focusedIds)&&focusedIds.some(i=>[0,1,'person','weapon'].includes(i));
  return '<div class="rfActor rfFriend hfLead'+(focus?' tfFocused':'')+'" data-role="'+hfRoles[row]+'"'+
    (muzzle?' data-weapon="'+kit+'"':'')+' data-company-troop="0"'+(run.troops>0?'':' hidden')+' style="'+style+'">'+
    '<i class="rfShadow"></i><i class="rfCast tfLoadout"></i><i class="tfFocusMark"></i><span class="rfFigure">'+
    '<i class="tfPerson tfLoadout" data-kit="'+kit+'"></i>'+(muzzle?'<i class="tfMuzzle"></i>':'')+'<i class="tfTarget"></i></span></div>';
}
// The front figure is also a troop. Every other member keeps the same place
// between hands, so a change of soldier die never empties or replaces the company.
function hfReserve(id,troops,terrain){
  const index=id-1,row=Math.floor(index/6),column=index%6;
  const stagger=row%2===0?0:1.3;
  // Fill each rank from the front so even the last two survivors stay together.
  const x=hfAlliesX[terrain]-(hfAlliesX[terrain]-3)*column/5+stagger;
  const depth=.09+row*.038+column*.005;
  const role=[0,1,0,2,0,3,0,1,4][index%9];
  const pose=(index%4===0?0:index%4===2?85.714:14.286);
  const style=hfPlace(x,depth,hfTroopScale(depth),Math.max(1,3-Math.floor(row/2)))+';--rf-row-soldier:'+role*12.5+'%;--rf-pose:'+pose+'%';
  return '<div class="rfActor rfFriend hfReserve" data-company-troop="'+id+'"'+(id>=troops?' hidden':'')+
    ' aria-hidden="true" style="'+style+'"><i class="rfShadow"></i><span class="rfFigure"><i class="rfSoldier"></i><i class="tfTarget"></i></span></div>';
}
function hfCompany(run,terrain,focusedIds){
  const capacity=Math.max(1,Math.floor(hfNumber(run.maxTroops||run.troops,46)));
  let ranks='';
  // Distant ranks paint first, even when several share a stacking level.
  for(let id=capacity-1;id>0;id--)ranks+=hfReserve(id,run.troops,terrain);
  return ranks+hfLead(run,terrain,focusedIds);
}
function hfTroopMarker(world,troop,recovered){
  const point=hfPosition(troop.querySelector('.tfTarget'),world);
  if(!point)return;
  const marker=world.ownerDocument.createElement('span');
  marker.className='hfTroopMarker';marker.dataset.change=recovered?'recovered':'lost';
  marker.setAttribute('aria-hidden','true');marker.textContent=recovered?'+1':'−1';
  marker.style.left=point.x+'px';marker.style.top=point.y+'px';
  world.querySelector('.tfFx').append(marker);
}
function hfPaintCompany(world,troops,showChanges=false){
  for(const troop of world.querySelectorAll('[data-company-troop]')){
    const lost=Number(troop.dataset.companyTroop)>=troops;
    if(troop.hidden===lost)continue;
    if(!lost)troop.hidden=false;
    if(showChanges)hfTroopMarker(world,troop,!lost);
    if(lost)troop.hidden=true;
  }
  world.dataset.troops=String(troops);
}

function hfFormation(index,count){
  if(count<=3)return [[62,.072,1,4],[81,.19,.73,2],[93,.118,.87,3]][index];
  const rows=count<=6?2:3,cols=Math.ceil(count/rows),lane=Math.floor(index/cols),column=index%cols;
  const left=count>6?45:54,span=95-left;
  const x=left+(column+.18+[0,.55,.28][lane])*span/cols;
  return [Math.min(96,x),[.05,.235,.14][lane],[.86,.61,.74][lane],[4,2,3][lane]];
}
// The full-health badge has only as much room as a die face in a dense line.
function hfHealthText(hp){return hp===10?'1k':handPoints(hp);}
function hfHealthLabel(id,hp){return 'Enemy '+(id+1)+', '+handPoints(hp)+' of '+handPoints(10)+' health';}
function hfEnemy(enemy,index,count,targets,focus){
  const [x,z,size,layer]=hfFormation(index,count);
  const id=hfNumber(enemy.id),hp=hfNumber(enemy.hp,10),heavy=index%3===1;
  const post=hp<5?85.714:[14.286,85.714,0,14.286,0][(index+layer)%5];
  const style=hfPlace(x+(index%3-1)*.65,z+(index%4-1.5)*.006,size,layer)+';--rf-row-soldier:'+(heavy?100:87.5)+
    '%;--hf-post:'+post+'%;--tf-mx:1%;--tf-my:'+(heavy?30.21:35.42)+'%;--hf-life:'+hp+';';
  return '<div class="rfActor rfFoe hfEnemy" data-enemy-id="'+id+'" data-hp="'+hp+'" data-max-hp="10" data-rank="'+layer+'"'+
    (targets.has(id)?' data-targeted':'')+(focus?.selected===id?' data-chosen':'')+(hp?'':' hidden')+' style="'+style+'">'+
    '<i class="rfShadow"></i><i class="rfCast rfSoldier"></i><span class="rfFigure"><i class="tfPerson rfSoldier" data-kit="'+(heavy?'automatic':'rifle')+'"></i>'+
    '<i class="tfMuzzle"></i><i class="tfTarget"></i></span><span class="hfHealth" aria-label="'+hfHealthLabel(id,hp)+'">'+
    '<b>'+hfHealthText(hp)+'</b><i></i><em class="hfRolledFace"></em></span>'+(focus&&hp?'<button type="button" class="hfPick" data-do="huTarget" data-id="'+id+'" aria-pressed="'+
      (focus.selected===id)+'" aria-label="Aim at enemy '+(id+1)+', '+handPoints(hp)+' health"></button>':'')+'</div>';
}
function hfWear(armor,max){return Math.min(2,Math.max(0,Math.floor(3*(1-armor/Math.max(1,max)))));}
function hfProtection(armor,max,terrain){
  const kind=['beach','depot','battery'].includes(terrain)?'bags':'wall';
  return '<div class="hfArmor" data-armor="'+hfNumber(armor)+'" data-max="'+hfNumber(max)+'" data-wear="'+hfWear(armor,max)+'" data-kind="'+kind+'"'+(armor?'':' hidden')+'>'+
    '<i class="hfArmorArt"></i><i class="tfIntercept"></i><span class="hfArmorLabel">Armor <b>'+handPoints(armor)+'</b></span></div>';
}
function hfTargetSet(preview){
  const ids=new Set();
  for(const strike of preview?.strikes||[])if(strike.damage>0)ids.add(strike.enemyId);
  return ids;
}
export function handField(run,preview,focusedIds=[]){
  const terrain=hfTerrains.includes(run.position?.art)?run.position.art:'beach';
  const targets=hfTargetSet(preview),enemies=run.enemies||[],focus=preview?.canFocus?{selected:preview.targetId}:null;
  const accessible=hfEscape(run.position?.name||'Battlefield')+'. '+hfNumber(run.troops)+' company troops. '+enemies.filter(e=>e.hp>0).length+' enemies. '+handPoints(run.armor)+' shared armor.';
  return '<section class="handField triField rollField" data-density="'+(enemies.length>6?'many':'few')+'" data-beat="planning" aria-label="Battlefield">'+
    '<div class="rfWorld rfTerrain-'+terrain+'" data-troops="'+hfNumber(run.troops)+'" aria-label="'+accessible+'" role="'+(focus?'group':'img')+'" style="--rf-advance:'+hfAdvance(run.ground)+'%">'+
    '<div class="rfSkyPlane"><i class="rfPanorama"></i></div><div class="rfFarPlane"><i class="rfPanorama"></i></div>'+
    '<i class="rfAtmosphere"></i><div class="rfMidDress"><i></i></div><div class="rfNearPlane"><i class="rfPanorama"></i></div>'+
    hfCompany(run,terrain,focusedIds)+enemies.map((e,i)=>hfEnemy(e,i,enemies.length,targets,focus)).join('')+
    hfProtection(run.armor,run.maxArmor,terrain)+'<i class="tfScreen"></i><div class="rfNearDress"><i></i></div>'+
    '<div class="rfFieldLight"></div><div class="tfFx"></div></div><output class="hfAnnounce" hidden></output>'+
    '<div class="hfReturnRoll" hidden></div><button type="button" class="tfSkip" data-hf-skip hidden aria-label="Skip attack animation">Skip</button></section>';
}
const hfPips=[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
function hfDie(die){
  const value=hfNumber(die.value,6),id=hfNumber(die.id);
  const label='Enemy '+(id+1)+' rolled '+value+', '+(die.hit?'hit':'miss');
  const pips=(hfPips[value]||[]).map(p=>'<i style="grid-area:'+(Math.floor(p/3)+1)+' / '+(p%3+1)+'"></i>').join('');
  return '<span class="hfReplyDie" data-enemy-id="'+id+'" data-roll="'+value+'" data-hit="'+Boolean(die.hit)+'" title="'+label+
    '" role="img" aria-label="'+label+'"><span aria-hidden="true">'+pips+'</span></span>';
}
function hfLossText(losses){
  return losses?'Lost '+losses+' '+(losses===1?'troop':'troops'):'No troops lost';
}
export function handReceiptOutcome(report){
  const defeated=report.beforeEnemies.filter(e=>e.hp>0).length-report.remainingEnemies;
  const attack=[(report.damage?'−':'')+handPoints(report.damage)+' enemy HP'];
  if(report.armorSpent)attack.push('−'+handPoints(report.armorSpent)+' armor'+(report.endArmor===0?' (broken)':''));
  if(defeated)attack.push(defeated+' defeated');
  return {attack:attack.join(' · '),defeated};
}
export function handFieldReceipt(report){
  if(!Array.isArray(report?.enemyDice))return '';
  const dice=report.enemyDice||[],hits=hfNumber(report.enemyHits),losses=hfNumber(report.losses);
  const hitAt=hfNumber(report.pressure?.hitAt);
  const stopped=hfNumber(report.blockedHits);
  const {attack,defeated}=handReceiptOutcome(report);
  const line=dice.length?hits+' '+(hits===1?'hit':'hits')+(hitAt?' on '+hitAt+'+':'')+(stopped?' · '+stopped+' blocked':'')+' · '+hfLossText(losses):'Enemy line cleared before it could reply';
  return '<div class="hfReceipt"><div class="hfReceiptCaption hfAttackSummary" data-hp="'+report.damage+'" data-armor="'+report.armorSpent+'" data-defeated="'+defeated+'"><b>Your attack</b><span>'+attack+'</span></div>'+
    '<div class="hfReceiptCaption"><b>Enemy reply</b><span>'+line+'</span></div>'+
    (dice.length?'<div class="hfReplyDice" aria-label="Enemy dice">'+dice.map(hfDie).join('')+'</div>':'')+'</div>';
}
const hfPlaying=new WeakMap();
function hfPosition(node,world){
  if(!node)return null;
  const origin=world.getBoundingClientRect(),r=node.getBoundingClientRect();
  return {x:r.left-origin.left+r.width/2,y:r.top-origin.top+r.height/2};
}
function hfShot(world,from,to,tone,weapon){
  const a=hfPosition(from,world),b=hfPosition(to,world);
  if(!a||!b)return;
  const doc=world.ownerDocument,ray=doc.createElement('i'),dx=b.x-a.x,dy=b.y-a.y;
  ray.className='tfRay';ray.dataset.tone=tone;ray.dataset.weapon=weapon||'';
  Object.assign(ray.style,{left:a.x+'px',top:a.y+'px',width:Math.hypot(dx,dy)+'px'});
  ray.style.setProperty('--tf-angle',Math.atan2(dy,dx)+'rad');ray.style.setProperty('--tf-delay','0ms');
  ray.innerHTML='<i class="tfFlash"></i><i class="tfTracer"></i><i class="tfImpact"></i>';
  const layer=world.querySelector('.tfFx');layer.append(ray);
  if(weapon==='mortar'){
    const round=doc.createElement('i');round.className='tfArcingRound';
    const high=Math.max(1,Math.min(a.y,b.y)-Math.abs(dx)*.25);
    round.style.offsetPath="path('M "+a.x+" "+a.y+" Q "+(a.x+b.x)/2+" "+high+" "+b.x+" "+b.y+"')";
    layer.append(round);
  }
}
function hfPaintHP(world,enemy){
  const actor=world.querySelector('.hfEnemy[data-enemy-id="'+hfNumber(enemy.id)+'"]');
  if(!actor)return null;
  const hp=hfNumber(enemy.hp,10);
  actor.dataset.hp=String(hp);actor.style.setProperty('--hf-life',hp);actor.hidden=!hp;
  const badge=actor.querySelector('.hfHealth');
  badge.querySelector('b').textContent=hfHealthText(hp);
  badge.setAttribute('aria-label',hfHealthLabel(enemy.id,hp));
  return actor;
}
function hfPaintArmor(world,armor){
  const obstacle=world.querySelector('.hfArmor');if(!obstacle)return;
  obstacle.hidden=!armor;obstacle.dataset.armor=String(armor);
  obstacle.dataset.wear=String(hfWear(armor,Number(obstacle.dataset.max)));
  obstacle.querySelector('b').textContent=handPoints(armor);
}
function hfCall(field,caption,tone){
  const node=field.querySelector('.hfAnnounce');
  node.hidden=!caption;node.textContent=caption;node.dataset.tone=tone;
}
function hfClear(world){
  for(const actor of world.querySelectorAll('[data-effect]'))actor.removeAttribute('data-effect');
  world.querySelector('.tfFx').replaceChildren();
}
export async function handAttackField(root,report,onBeat){
  const field=root?.matches('.handField')?root:root?.querySelector('.handField');
  if(!field||!report)return;
  const world=field.querySelector('.rfWorld'),skip=field.querySelector('[data-hf-skip]');
  const lead=world.querySelector('.hfLead'),tray=field.querySelector('.hfReturnRoll');
  hfPlaying.get(field)?.();
  let stopped=false,wake=()=>{};
  const stop=()=>{stopped=true;wake();};
  const delay=duration=>stopped||!field.isConnected?Promise.resolve():new Promise(resolve=>{
    const end=()=>{clearTimeout(timer);wake=()=>{};resolve();};
    const timer=setTimeout(end,duration);wake=end;
  });
  hfPlaying.set(field,stop);skip.addEventListener('click',stop);skip.hidden=false;field.classList.add('hfPlaying');
  if(field.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches)stopped=true;
  let troops=report.beforeTroops,armor=report.beforeArmor,ground=report.beforeGround||0;
  let enemies=report.beforeEnemies.map(e=>({...e}));
  const tick=(step,enemyId,die)=>{
    field.dataset.beat=step;
    onBeat?.({step,enemyId,die,troops,armor,ground,enemies:enemies.map(e=>({...e}))});
  };
  try{
    tick('start');world.dataset.tactic=report.tactic||'';
    if(!stopped&&report.attackGround>ground){
      ground=report.attackGround;world.style.setProperty('--rf-advance',hfAdvance(ground)+'%');
      lead?.setAttribute('data-effect','advance');
      hfCall(field,'Gained '+(ground-(report.beforeGround||0))+' ground','ground');tick('ground');
      await delay(300);hfClear(world);
    }
    if(!stopped&&report.armorSpent>0){
      const shield=world.querySelector('.hfArmor');
      lead?.setAttribute('data-effect',report.weapon?'firing':'support');
      shield?.setAttribute('data-effect','block');
      hfShot(world,lead?.querySelector('.tfMuzzle'),shield?.querySelector('.tfIntercept'),'block',report.weapon);
      hfCall(field,'Armor absorbs '+handPoints(report.armorSpent),'block');armor=report.endArmor;
      tick('strike');await delay(350);hfPaintArmor(world,armor);hfClear(world);
    }
    const strikes=report.strikes.filter(s=>s.enemyId!==null&&s.damage>0);
    for(const strike of strikes){
      if(stopped)break;
      const enemy=enemies.find(e=>e.id===strike.enemyId);
      if(!enemy)continue;
      const target=world.querySelector('.hfEnemy[data-enemy-id="'+enemy.id+'"]');
      lead?.setAttribute('data-effect',report.weapon?'firing':'support');target?.setAttribute('data-effect','hit');
      hfShot(world,lead?.querySelector('.tfMuzzle'),target?.querySelector('.tfTarget'),strike.pierced?'bypass':'hit',report.weapon);
      enemy.hp=strike.afterHP;
      hfCall(field,'Enemy '+(enemy.id+1)+' · '+handPoints(strike.beforeHP)+' → '+handPoints(enemy.hp)+' HP','hit');
      tick('strike',enemy.id);await delay(strikes.length>4?235:340);
      hfPaintHP(world,enemy);hfClear(world);
    }
    if(!stopped&&report.heal>0){
      troops+=report.heal;hfPaintCompany(world,troops,true);lead?.setAttribute('data-effect','heal');
      hfCall(field,'Recovered '+report.heal+' '+(report.heal===1?'troop':'troops'),'ground');tick('heal');
      await delay(480);hfClear(world);
    }
    if(!stopped&&report.enemyDice.length){
      const dice=report.enemyDice;
      const hits=hfNumber(report.enemyHits);
      hfCall(field,'Enemy reply · '+dice.length+' '+(dice.length===1?'die':'dice')+' · hits on '+report.pressure.hitAt+'+','reply');
      tray.hidden=false;tray.innerHTML='<div class="hfReplyDice">'+dice.map(hfDie).join('')+'</div>';
      tick('enemy-roll');await delay(450);
      let remainingCover=report.blockedHits;
      for(const die of dice){
        if(stopped)break;
        const unit=world.querySelector('.hfEnemy[data-enemy-id="'+hfNumber(die.id)+'"]');
        const chip=tray.querySelector('[data-enemy-id="'+hfNumber(die.id)+'"]');
        chip?.classList.add('hfRead');unit?.setAttribute('data-effect',die.hit?'firing':'aiming');
        const rolled=unit?.querySelector('.hfRolledFace');
        if(rolled){rolled.textContent=die.value;rolled.dataset.hit=String(die.hit);}
        const casualty=die.hit&&remainingCover===0&&troops>report.endTroops;
        if(die.hit&&troops>0){
          const target=world.querySelector('[data-company-troop="'+(troops-1)+'"]');
          hfShot(world,unit?.querySelector('.tfMuzzle'),target?.querySelector('.tfTarget'),'reply','');
          if(remainingCover)remainingCover--;
        }
        tick('enemy-roll',die.id,die);await delay(Math.max(75,Math.min(155,430/dice.length)));
        if(casualty&&!stopped){troops--;hfPaintCompany(world,troops,true);tick('casualty',die.id,die);}
      }
      if(!stopped){
        troops=report.endTroops;ground=report.endGround;world.style.setProperty('--rf-advance',hfAdvance(ground)+'%');
        hfPaintCompany(world,troops);
        hfCall(field,hits+' '+(hits===1?'hit':'hits')+' · '+hfLossText(report.losses),'reply');
        tick('reply');await delay(420);
      }
    }else if(!stopped&&report.afterEnemies.every(e=>e.hp===0)){
      hfCall(field,'Enemy line cleared','ground');lead?.setAttribute('data-effect','advance');
      world.classList.add('tfBreakthrough');await delay(350);
    }
  }finally{
    skip.removeEventListener('click',stop);
    if(hfPlaying.get(field)===stop){
      hfPlaying.delete(field);hfClear(world);
      for(const face of world.querySelectorAll('.hfRolledFace'))face.textContent='';
      enemies=report.afterEnemies.map(e=>({...e}));for(const e of enemies)hfPaintHP(world,e);
      armor=report.endArmor;hfPaintArmor(world,armor);troops=report.endTroops;hfPaintCompany(world,troops);ground=report.endGround??ground;
      world.style.setProperty('--rf-advance',hfAdvance(ground)+'%');delete world.dataset.tactic;
      tray.hidden=true;skip.hidden=true;field.classList.remove('hfPlaying');hfCall(field,'','');tick('settled');
    }
  }
}
