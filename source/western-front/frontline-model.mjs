import {signatures,earnedSignature,signaturePierce,signatureAfter} from './frontline-signatures.mjs';
// A command is a scarce third order. Keeping the first throw replenishes it.
export const doctrines=[
  {id:'echo',name:'Echo Company',description:'Matching the previous die gives +6 power instead of +3.'},
  {id:'bulwark',name:'Shield Company',description:'A Guard that stops the entire reply counters for 4 damage through armor.'},
  {id:'relay',name:'Relay Company',description:'Maneuver after Fire also deals 4 damage through armor.'}
];
export const boons=[
  {id:'cadence',name:'Cadence',description:'A consecutive die gains another +3 power.'},
  {id:'double',name:'Double Stamp',description:'Matching the previous die also banks 3 attack for next hand.'},
  {id:'light',name:'Light Step',description:'Each 1 or 2 you assign adds 3 block.'},
  {id:'brass',name:'Brass Knuckles',description:'Guard before Fire adds half its power to the following Fire, rounded up.'},
  {id:'casing',name:'Echo Casing',description:'Matching the previous die also deals 3 damage through armor.'},
  {id:'sight',name:'Steady Sight',description:'Fire first with a 5 or 6 for +4 attack.'},
  {id:'coil',name:'Return Spring',description:'Spending banked attack on Fire gives 3 block.'},
  {id:'satchel',name:'Reserve Pack',description:'Finish on the first throw with two or fewer orders to bank 3 attack as well as Command.'},
  {id:'thread',name:'Thread the Gap',description:'Consecutive Fire ignores enemy armor.'},
  {id:'signal',name:'Signal Flag',description:'When you play three orders, the third gets +4 power.'},
  {id:'patch',name:'Field Dressing',description:'Block an entire reply to recover 2 health.'},
  {id:'wheel',name:'Flywheel',description:'Maneuver after Fire deals 3 damage through armor as well as banking attack.'},
  {id:'wind',name:'Second Wind',description:'Keep one order and reroll the rest. Your next order gains +4 power.'},
  ...signatures,
  {id:'rest',name:'Regroup',description:'Recover 9 health, up to your maximum.'}
];
const beat=(name,attack,armor,description)=>({name,attack,armor,description});
const salvo=beat('Volley',5,1,'A steady incoming attack.');
const brace=beat('Dig in',2,5,'Heavy armor this hand. A hard reply is coming.');
const push=beat('Overrun',8,0,'Exposed while attacking at full strength.');
const snipe=beat('Flare',7,1,'High incoming attack with light armor.');
const bossBrace=beat('Close the gates',3,8,'Link consecutive dice to interrupt the bell. Next hand’s battery attack loses 6.');
const bossPush=beat('Open battery',11,0,'The battery is exposed on its strongest attack.');
export const positions=[
  {id:'orchard',name:'Orchard Gate',description:'The defenders alternate cover and open attacks.',hp:20,beats:[salvo,brace,push]},
  {id:'depot',name:'Signal Depot',description:'A heavy opening attack gives way to a pause.',hp:26,beats:[snipe,brace,salvo]},
  {id:'bridge',name:'Glass Bridge',description:'The crossing alternates strong armor and an exposed rush.',hp:32,beats:[brace,push]},
  {id:'yard',name:'Switchyard',description:'Two attacking turns before the line takes cover.',hp:36,beats:[snipe,push,brace]},
  {id:'battery',name:'The Bell Tower',description:'Watch for the battery to open its gates.',hp:44,beats:[bossBrace,bossPush,salvo]}
];
const sidePositions={
  2:{id:'bastion',name:'Lockgate Bastion',description:'A plated gate protects the crossing.',rule:'Guard before Fire to strip 5 armor from this shot.',hp:32,
    beats:[beat('Gate swing',7,5,'The open gate has lighter armor.'),beat('Iron gate',4,8,'The gate is shut for this exchange.')]},
  3:{id:'tollhouse',name:'Tollhouse Patrol',description:'Stop the patrol before it can collect its toll.',rule:'Open with Fire to reduce this reply by 4.',hp:36,
    beats:[beat('Count the till',4,4,'The patrol takes cover.'),beat('Collect the toll',9,1,'A strong reply from an exposed patrol.'),beat('Sweep the road',7,2,'The patrol sweeps the road.')]}
};
export function positionFor(run){
  const side=sidePositions[run.stage];
  return side&&run.encounter===side.id?side:positions[run.stage];
}
export function rewardPosition(run,id){
  if(run.phase!=='reward'||!run.offers.includes(id))return null;
  const next=run.stage+1;
  return run.forks&&id===run.offers[1]&&sidePositions[next]?sidePositions[next]:positions[next];
}
const keys=['fire','guard','maneuver'];
const maxCommand=2,maxCarry=12;
const sourceNames=Object.fromEntries([...doctrines,...boons].map(s=>[s.id,s.name]));
const proc=(id,effect)=>({id,name:sourceNames[id],effect});
const doctrineIds=doctrines.map(d=>d.id);
const gearIds=boons.filter(b=>b.id!=='rest'&&!b.signature).map(b=>b.id);
const signatureIds=signatures.map(s=>s.id);
const int=(x,low,high)=>Number.isInteger(x)&&x>=low&&x<=high;
function rand(run){
  let x=run.rng;
  x^=x<<13;x^=x>>>17;x^=x<<5;
  run.rng=x>>>0;
  return run.rng/4294967296;
}
export function newRun(seed,doctrine=doctrines[0].id,veteran=false){
  if(!doctrineIds.includes(doctrine))throw new Error('Unknown company');
  const n=Number(seed)>>>0;
  return {version:1,seed:n,rng:(Math.imul(n+1,0x9e3779b1)>>>0)||1,doctrine,veteran:!!veteran,phase:'battle',stage:0,turn:1,route:0,forks:true,
    hp:24,maxHp:24,enemyHp:positions[0].hp,enemyMax:positions[0].hp,carry:0,command:0,
    dice:[],rolls:0,orders:[],locked:0,kit:[],offers:[],last:null};
}
export function roll(run){
  if(run.phase!=='battle'||run.rolls>=2||run.orders.length>=2+Number(run.command>0))return false;
  const chosen=new Set(run.orders.map(o=>o.index));
  run.dice=Array.from({length:5},(_,i)=>chosen.has(i)?run.dice[i]:1+Math.floor(rand(run)*6));
  run.locked=run.orders.length;run.rolls++;return true;
}
export function order(run,key,index){
  if(run.phase!=='battle'||!run.rolls||!int(index,0,4)||!keys.includes(key)||
    run.orders.length>=2+Number(run.command>0)||run.orders.some(o=>o.key===key||o.index===index))return false;
  run.orders.push({key,index});return true;
}
export function undo(run){
  if(run.phase!=='battle'||run.orders.length<=run.locked)return false;
  run.orders.pop();return true;
}
function intentFor(run,turn){
  const position=positionFor(run),cycle=position.beats,base=cycle[(turn-1+run.route)%cycle.length];
  const pressure=Math.floor((turn-1)/3);
  const learned=run.stage>=2&&turn>1;
  const first=turn===run.turn?run.last?.steps[0]?.key:run.orders[0]?.key;
  const watched=learned?first||null:null;
  const marked=run.veteran?1+((run.seed+run.stage*3+run.route+turn-1)%6):null;
  const warning=watched?' Opening with '+watched+' again adds 5 to this reply.':'';
  const markText=marked?' Using a '+marked+' adds 4 to the reply once.':'';
  const interrupted=!!(base===bossPush&&(turn===run.turn
    ?run.last?.stage===run.stage&&run.last.turn===turn-1&&run.last.bellInterrupted===true
    :cycle[(turn-2+run.route)%cycle.length]===bossBrace&&run.orders.some((o,i)=>
      i>0&&Math.abs(run.dice[o.index]-run.dice[run.orders[i-1].index])===1)));
  const interruption=interrupted?' Bell interrupted: incoming attack reduced by 6.':'';
  return {...base,positionId:position.id,destination:position.name,rule:position.rule||'',description:base.description+interruption+warning+markText,
    attack:base.attack+pressure+run.stage-(interrupted?6:0),pressure,watched,marked,interrupted};
}
export function rewardIntent(run,id){
  const next=rewardPosition(run,id);
  if(!next)return null;
  const route=Number(id===run.offers[1]);
  return intentFor({...run,stage:run.stage+1,turn:1,route,encounter:next.id},1);
}
export function preview(run){
  const intent=intentFor(run,run.turn),nextIntent=intentFor(run,run.turn+1);
  if(intent.watched&&run.orders[0]?.key===intent.watched)intent.attack+=5;
  if(intent.marked&&run.orders.some(o=>run.dice[o.index]===intent.marked))intent.attack+=4;
  let attack=0,block=0,carry=0,bypass=0,charge=0,guardPower=0;
  let fired=false,guarded=false,ignoreArmor=false;
  const steps=[],has=id=>run.kit.includes(id);
  for(const [i,{key,index}] of run.orders.entries()){
    const die=run.dice[index],prev=i?run.dice[run.orders[i-1].index]:0;
    const link=prev===die?'match':prev&&Math.abs(die-prev)===1?'step':'';
    const bonus=link==='match'?(run.doctrine==='echo'?6:3):link==='step'?(has('cadence')?5:2):0;
    const wind=run.rolls===2&&run.locked===1&&i===1&&has('wind');
    const signal=i===2&&has('signal');
    const basePower=key==='maneuver'?7-die:die;
    const power=basePower+bonus+4*Number(signal)+4*Number(wind);
    const procs=[];
    if(link==='match'&&run.doctrine==='echo')procs.push(proc('echo','+3 match power'));
    if(link==='step'&&has('cadence'))procs.push(proc('cadence','+3 step power'));
    if(wind)procs.push(proc('wind','+4 after reroll'));
    if(signal)procs.push(proc('signal','+4 third-order power'));
    let detail='';
    const extras=[];
    if(link==='match'&&has('double')){carry+=3;extras.push('bank 3');procs.push(proc('double','+3 banked attack'));}
    if(link==='match'&&has('casing')){bypass+=3;extras.push('pierce 3');procs.push(proc('casing','3 piercing damage'));}
    if(die<=2&&has('light')){block+=3;extras.push('block 3');procs.push(proc('light','+3 block'));}
    if(key==='fire'){
      const aim=Number(i===0&&die>=5&&has('sight'))*4;
      const drill=has('brass')?Math.ceil(guardPower/2):0;
      if(aim)procs.push(proc('sight','+4 opening attack'));
      if(drill)procs.push(proc('brass','+'+drill+' attack from Guard'));
      attack=power+run.carry+charge+aim+drill;fired=true;
      if(intent.positionId==='bastion'&&guarded){
        const stripped=Math.min(5,intent.armor);
        intent.armor-=stripped;procs.push({id:'gate',name:'Gate opened',effect:'−'+stripped+' armor'});
      }
      if(intent.positionId==='tollhouse'&&i===0){
        const reduced=Math.min(4,intent.attack);
        intent.attack-=reduced;procs.push({id:'toll',name:'Patrol scattered',effect:'−'+reduced+' reply'});
      }
      ignoreArmor=link==='step'&&has('thread');
      detail=attack+' attack';
      if(run.carry)extras.push(run.carry+' banked spent');
      if(ignoreArmor){extras.push('ignores armor');procs.push(proc('thread','bypass '+intent.armor+' armor'));}
      if(run.carry&&has('coil')){block+=3;extras.push('block 3');procs.push(proc('coil','+3 block'));}
    }else if(key==='guard'){
      guarded=true;guardPower=power;const added=power+(fired?2:0);
      block+=added;detail=added+' block';
    }else if(fired){
      carry+=power+2;detail='bank '+(power+2)+' attack';
      const sweep=Number(run.doctrine==='relay')*4+Number(has('wheel'))*3;
      if(run.doctrine==='relay')procs.push(proc('relay','4 piercing damage'));
      if(has('wheel'))procs.push(proc('wheel','3 piercing damage'));
      if(sweep){bypass+=sweep;extras.push('pierce '+sweep);}
    }else{
      charge+=power;detail='add '+power+' to following Fire';
    }
    if(key==='maneuver')detail='Flip '+die+' → '+basePower+(bonus?' + '+bonus+' link':'')+' · '+detail;
    if(extras.length)detail+=' · '+extras.join(' · ');
    steps.push({key,index,die,basePower,power,link,procs,label:key[0].toUpperCase()+key.slice(1),detail});
  }
  const commandCost=Number(run.orders.length===3);
  const bankCommand=Number(run.rolls===1&&run.orders.length>0&&!commandCost);
  if(bankCommand&&has('satchel'))carry+=3;
  const counter=guarded&&block>=intent.attack&&run.doctrine==='bulwark'?4:0;
  const through=Math.max(0,attack-(ignoreArmor?0:intent.armor))+bypass;
  const signatureShot=signaturePierce(run.kit,steps,Math.max(0,run.enemyHp-through));
  const direct=through+signatureShot.pierce;
  if(signatureShot.pierce)steps.at(-1).procs.push(...signatureShot.procs);
  // A lethal first strike ends the hand before a reply or its on-block effects.
  const reply=direct>=run.enemyHp?0:intent.attack;
  const heal=guarded&&reply>0&&block>=reply&&has('patch')?Math.min(2,run.maxHp-run.hp):0;
  const damage=Math.min(run.enemyHp,direct+(reply?counter:0)),loss=Math.min(run.hp,Math.max(0,reply-block));
  const procs=[];
  if(bankCommand&&has('satchel'))procs.push(proc('satchel','+3 banked attack'));
  if(reply&&counter)procs.push(proc('bulwark','4 counter damage'));
  if(heal)procs.push(proc('patch','+'+heal+' health'));
  const bellInterrupted=nextIntent.interrupted&&run.enemyHp>damage;
  if(bellInterrupted)procs.push({id:'bell',name:'Bell interrupted',effect:'−6 to next reply'});
  const commandAfter=Math.min(maxCommand,run.command-commandCost+bankCommand),carryAfter=Math.min(maxCarry,carry);
  const signature=signatureAfter(run.kit,{commandAfter,carryAfter,spentCarry:fired?run.carry:0,
    fullBlock:guarded&&reply>0&&block>=reply&&run.enemyHp>damage});
  procs.push(...signature.procs);
  const absorbed=ignoreArmor?0:Math.min(attack,intent.armor);
  return {procs,absorbed,directDamage:Math.min(run.enemyHp,direct),bellInterrupted,enemy:intent.destination,stage:run.stage,turn:run.turn,intent,nextIntent,attack,block,bypass:bypass+signatureShot.pierce,reply,counter:reply?counter:0,heal,
    damage,loss,hpAfter:Math.min(run.maxHp,run.hp-loss+heal),enemyAfter:run.enemyHp-damage,steps,
    nextCarry:carryAfter+signature.carry,nextCommand:commandAfter+signature.command,commandCost};
}
function clearHand(run){
  run.dice=[];run.orders=[];run.rolls=0;run.locked=0;
}
function draft(run){
  const pool=gearIds.filter(id=>!run.kit.includes(id));
  const take=()=>pool.splice(Math.floor(rand(run)*pool.length),1)[0];
  const signature=run.stage===positions.length-2?earnedSignature(run.kit):null;
  return [signature||take(),take(),'rest'];
}
export function commit(run){
  if(run.phase!=='battle'||!run.orders.length)return false;
  const result=preview(run);run.hp=result.hpAfter;run.enemyHp=result.enemyAfter;
  run.carry=result.nextCarry;run.command=result.nextCommand;run.last=result;clearHand(run);
  if(!run.enemyHp){
    run.phase=run.stage===positions.length-1?'victory':'reward';
    if(run.phase==='reward'){
      // A newly generated draft can show forks, including for a resumed campaign.
      run.forks=true;run.offers=draft(run);
    }
  }else if(!run.hp)run.phase='defeat';
  else run.turn++;
  return true;
}
export function choose(run,id){
  const next=rewardPosition(run,id);
  if(!next)return false;
  if(id==='rest')run.hp=Math.min(run.maxHp,run.hp+9);else run.kit.push(id);
  run.route=Number(id===run.offers[1]);
  run.stage++;run.turn=1;run.phase='battle';run.offers=[];run.carry=0;
  run.encounter=next.id;run.forks=true;run.enemyHp=run.enemyMax=next.hp;clearHand(run);
  return true;
}
export function valid(r){
  if(!r||r.version!==1||!int(r.seed,0,0xffffffff)||!int(r.rng,1,0xffffffff)||!doctrineIds.includes(r.doctrine)||(r.veteran!==undefined&&typeof r.veteran!=='boolean')||
    !int(r.stage,0,positions.length-1)||!int(r.route,0,1)||!int(r.turn,1,1000)||!int(r.rolls,0,2)||!int(r.carry,0,maxCarry)||!int(r.command,0,maxCommand)||
    (r.forks!==undefined&&r.forks!==true)||(r.encounter!==undefined&&r.encounter!==positions[r.stage].id&&
      !(r.forks&&r.route===1&&r.encounter===sidePositions[r.stage]?.id))||
    r.maxHp!==24||!int(r.hp,0,r.maxHp)||r.enemyMax!==positionFor(r).hp||!int(r.enemyHp,0,r.enemyMax))return false;
  if(!Array.isArray(r.kit)||r.kit.length>r.stage||new Set(r.kit).size!==r.kit.length||r.kit.some(id=>!gearIds.includes(id)&&!(r.stage===positions.length-1&&signatureIds.includes(id)&&earnedSignature(r.kit.filter(x=>gearIds.includes(x)))===id)))return false;
  if(!Array.isArray(r.dice)||r.dice.length!==(r.rolls?5:0)||!r.dice.every(v=>int(v,1,6))||!Array.isArray(r.orders)||
    r.orders.length>Math.min(r.dice.length,2+Number(r.command>0))||!int(r.locked,0,r.rolls===2?r.orders.length:0))return false;
  if(r.orders.some(o=>!o||!keys.includes(o.key)||!int(o.index,0,4))||
    new Set(r.orders.map(o=>o.key)).size!==r.orders.length||new Set(r.orders.map(o=>o.index)).size!==r.orders.length)return false;
  if(!Array.isArray(r.offers)||!['battle','reward','victory','defeat'].includes(r.phase))return false;
  if(r.phase==='reward'){
    if(r.offers.length!==3||r.offers[2]!=='rest'||new Set(r.offers).size!==3||
      !r.offers.slice(0,2).every((id,i)=>!r.kit.includes(id)&&(gearIds.includes(id)||
        i===0&&r.stage===positions.length-2&&signatureIds.includes(id)&&id===earnedSignature(r.kit))))return false;
  }else if(r.offers.length)return false;
  if(r.phase!=='battle'&&(r.rolls||r.orders.length))return false;
  if(r.phase==='reward'&&(r.enemyHp||r.stage===positions.length-1)||r.phase==='victory'&&(r.enemyHp||r.stage!==positions.length-1)||
    r.phase==='defeat'&&(r.hp||!r.enemyHp)||r.phase==='battle'&&(!r.enemyHp||!r.hp))return false;
  return r.last===null||!!(r.last&&typeof r.last.enemy==='string'&&Array.isArray(r.last.steps)&&r.last.steps.every(s=>
    s&&keys.includes(s.key)&&int(s.die,1,6)&&typeof s.label==='string'&&typeof s.detail==='string')&&
    r.last.intent&&typeof r.last.intent.name==='string'&&Number.isFinite(r.last.damage)&&Number.isFinite(r.last.loss));
}
