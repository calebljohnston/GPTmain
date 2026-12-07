import {bagEntry} from './hand-bag.mjs';
import {handClassicRecipes,handRecipes,handFaces,handIsMixed,handSidesFor} from './hand-dice.mjs';
import {handFaceLinks,skirmishLinks} from './hand-links.mjs';
import {handFaceRule,handPipDivisor} from './hand-combat.mjs';
import {handCardScores} from './hand-scorecard.mjs';
import {handShopRank} from './hand-shop.mjs';
import {supplyName,supplyBoonRule,supplyWeaponRating,supplyDieWeaponRank} from './hand-supply.mjs';
import {handPoints} from './hand-points.mjs';

const fgChanges=[
  {base:'rifleman',upgrade:'sapper',unlock:'Recruit the Sapper in the field shop.'},
  {base:'rifle',upgrade:'burstRifle',unlock:'Buy the Burst rifle in the field shop.'},
  {base:'precision',upgrade:'pip6',unlock:'Choose Field modification at a promotion.'}
];

export function handGuideSides(run,slot){
  const equipped=handSidesFor(run,slot);
  const faces=equipped.map(id=>({id,equipped:true}));
  if(run.supplyRun)return faces;
  const change=fgChanges[slot];
  if(change&&(change.upgrade==='pip6'||run.skirmish&&handIsMixed(run))){
    const upgraded=equipped.includes(change.upgrade);
    const id=upgraded?change.base:change.upgrade;
    if(handFaces[id]&&!equipped.includes(id))faces.push({id,equipped:false,
      reason:upgraded?'Replaced by '+(change.upgrade==='pip6'?'Field six':handFaces[change.upgrade].name)+' for this operation.':change.unlock});
  }
  return faces;
}

const fgTrainable={
  sapper:'Adds 5 attack per level above the first.',
  burstRifle:'Adds 5 attack per level above the first when carried.',
  carbine:'Each field-shop level adds 5 attack when carried.',
  crossfire:'Each field-shop level adds 5 attack with a soldier.',
  pip6:'Each field-shop level adds 5 attack once per hand with a soldier and at least two sixes among the five scoring dice.'
};
const fgComboSamples={chance:'Any five',pair:'2 2 3 4 6',twoPair:'2 2 5 5 6',triple:'3 3 3 1 5',quads:'4 4 4 4 2',fullHouse:'2 2 2 5 5',smallStraight:'1 2 3 4 6',largeStraight:'2 3 4 5 6',five:'6 6 6 6 6'};
export function handGuideFace(run,slot,id,p){
  const side=handGuideSides(run,slot).find(s=>s.id===id);
  if(!side)return null;
  const die=run.dice[slot],face=handFaces[id],current=die.face===id;
  const fieldSix=slot===2&&id==='pip6',number=slot>=3;
  const recipes=run.skirmish?handClassicRecipes:handRecipes;
  const links=run.skirmish?skirmishLinks:handFaceLinks;
  const link=handIsMixed(run)?links[id]:null;
  const special=current?p.specials?.find(s=>s.slot===slot):null;
  const currentTerms=current?p.baseTerms.filter(term=>term.slot===slot):[];
  const activeLink=special?.link?.active;
  const title=fieldSix?'Field six':number?'Number '+face.value:face.name;
  const role=number?'Number':fieldSix?'Modified face':({person:'Soldier',weapon:'Weapon',tactic:'Action'})[face.kind];
  const kit=run.supplyRun;
  const detail=[];
  if(handIsMixed(run)&&face.kind==='person')detail.push('Adds 10 attack. Can carry one rolled weapon.');
  if(handIsMixed(run)&&face.kind==='weapon'){
    const rating=kit?.bag?bagEntry(id)[1]:kit?supplyWeaponRating(id,supplyDieWeaponRank(kit,slot,id)):'Adds 10 attack when carried by a soldier.';
    detail.push(rating+' Each weapon needs its own soldier. Its attack is added before the number multiplier.');
  }
  if(handIsMixed(run)&&face.kind==='tactic')detail.push(['advance','flank','rally','smoke'].includes(id)?'Supports the company even without a soldier.':'Requires a soldier to act.');
  if(number)detail.push('Adds '+face.value+(face.value===1?' pip':' pips')+' when counted. Every '+handPipDivisor+' counted pips adds 10 to the squad’s attack before multiplication.');
  else if(fieldSix)detail.push('Can replace one of the five numbers if it improves the combination. Otherwise a soldier gains Aim and up to 10 attack bypasses armor.');
  else if(kit?.bag&&face.kind!=='weapon'&&bagEntry(id))detail.push(bagEntry(id)[1]);
  else if(id!=='recruit'&&id!=='pistol'&&!(kit&&face.kind==='weapon'))detail.push(id==='automatic'&&run.skirmish?'Adds 10 more attack when the five numbers score as Chance.':handFaceRule[id].description);
  if(kit?.bag?.edition>=2&&['marksman','rifleman'].includes(id))detail.push(bagEntry(id,kit.bag)[1]);
  if(id==='rifle'||id==='automatic')detail.push('Carried by a Rifleman, it adds 10 more attack.');
  if(id==='spotter')detail.push('A Spotter carrying the Field mortar gets its 10-point range bonus at any ground.');
  if(['rifle','mortar','flank'].includes(id))detail.push('Good ground starts at '+run.position.range+' here.');
  if(run.specialty==='support'&&['automatic','mortar'].includes(id))detail.push('Your Support section prevents retreat during a surge with a Small or Large straight.');
  if(run.specialty==='hunter'&&(['marksman','precision','spotter'].includes(id)||fieldSix))detail.push('Your Hunter section deals up to 30 extra damage straight to a wounded enemy line with Aim and '+(run.skirmish?'Three of a kind':'a Pair')+'.');
  let card=null;
  if(run.skirmish&&(number||fieldSix)){
    const value=face.value,box=['Ones','Twos','Threes','Fours','Fives','Sixes'][value-1],scores=handCardScores(p.pattern);
    card=box+' scores '+value+' point'+(value===1?'':'s')+' for every die showing '+value+' in your scoring five.'+(scores?' This hand scores '+scores['upper'+value]+' in '+box+'.':'')+' Every 15 card points earn 1 Supply.';
  }
  let level=null;
  const boonFace={sidearm:'pistol',trail:'scout',carbineDrill:'carbine',barricade:'rally'}[kit?.boon];
  if(kit){
    if(!kit.bag&&slot===0&&id===kit.weapon.id)level={rank:kit.weapon.rank,rule:'Each rank adds 5 attack before multiplication when this die’s weapon is carried.'};
    if(kit.boon&&(boonFace===id||number))detail.push(supplyName(kit.boon)+' · '+supplyBoonRule(kit.boon));
  }else if(Object.hasOwn(fgTrainable,id)&&run.skirmish){
    level={rank:handShopRank(run,id),rule:fgTrainable[id]};
  }
  const combo=link?recipes.find(r=>r.key===link.pattern):null;
  let thisHand='';
  if(current){
    if(special)thisHand=special.rule+'.';
    if(currentTerms.length)thisHand+=(thisHand?' ':'')+currentTerms.map(t=>t.name+' +'+handPoints(t.value)).join(' · ')+' attack before multiplication.';
    if(special&&!special.active&&special.kind==='weapon')thisHand+=' This weapon contributes 0 attack.';
    if(activeLink)thisHand+=' The '+combo.name+' link is active.';
    if(number&&p.pattern){
      const counted=p.pattern.numberSlots.includes(slot),matches=p.pattern.slots.includes(slot);
      thisHand=counted?face.value+' of '+p.pattern.sum+' counted pips. '+(matches?'Part of ':'The other dice form ')+p.pattern.name+' ×'+p.pattern.multiplier+'.':'Outside the five scoring dice on this hand.';
    }
    if(kit&&p.boonName&&(number||special?.active&&boonFace===id))thisHand+=' '+p.boonName+' active.';
  }
  const combinations=(number||fieldSix)?recipes.map(r=>({...r,sample:fgComboSamples[r.key],partners:handIsMixed(run)?[...new Set(run.dice.slice(0,3).flatMap((d,i)=>handSidesFor(run,i)).filter(other=>links[other]?.pattern===r.key).map(other=>handFaces[other].name))]:[]})):[];
  return {id,title,role,side,detail,level,card,combo:combo?{...combo,effect:link.effect,sample:fgComboSamples[combo.key]}:null,combinations,thisHand,current};
}
