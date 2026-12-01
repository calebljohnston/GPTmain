// Translate the resolved play into the choice facing the player. Inspection only.
import { COMPANY_CARDS, companyPreview, companyCopy, playCompanyCard, attackIntent } from './company.mjs';
import { casualtyForecast } from './companycrew.mjs';

export function troopCount(n){return n+' '+(n===1?'troop':'troops');}
export function lossForecast(s){return casualtyForecast(s,attackIntent(s),s.guard);}
export function enemyWarning(s){
  const {loss}=lossForecast(s);
  if(!loss)return 'Your troops are safe from this round’s attack.';
  if(loss===s.troops)return loss===1?'Your last troop is at risk after card two.':'All '+troopCount(loss)+' are at risk after card two.';
  return 'Block or defeat it to avoid losing '+troopCount(loss)+' after card two.';
}
function followup(s,id,f){
  if(s.orders!==2||f.victory||!(f.mark||f.echo||f.grit||f.guard||f.ammoGain))return '';
  const after=companyCopy(s);playCompanyCard(after,id);
  let best=null;
  for(const next of after.hand){
    const before=companyPreview(s,next),preview=companyPreview(after,next);
    const gain=preview.damage-before.damage;
    if(gain>0&&(!best||gain>best.gain))best={id:next,gain,damage:preview.damage};
  }
  return best?'Follow with '+COMPANY_CARDS[best.id].name+' for '+best.damage+' damage.':'';
}
function benefit(f){
  if(f.echo)return 'Repeat your next eligible card.';
  if(f.mark)return 'Mark the enemy for a stronger strike.';
  if(f.carry)return 'Block '+f.carry+' more next round.';
  if(f.grit)return 'Add '+f.grit+' counter power.';
  if(f.ammoGain)return 'Gain '+f.ammoGain+' ammo.';
  if(f.spent)return 'Spends '+f.spent+' counter power.';
  
  return '';
}
export function playExplanation(s,id){
  const f=companyPreview(s,id);
  let action='';
  if(f.damage||f.raw)action=(f.critical?'Hit for ':'Deal ')+f.damage+' damage';
  if(f.guard){
    const remaining=Math.max(0,attackIntent(s)-s.guard);
    const amount=Math.min(f.guard,remaining);
    action+=amount?(action?' and block ':'Block ')+amount+(action?'':' incoming damage'):(action?' and add ':'Add ')+f.guard+' block';
  }
  if(!action)action=f.mark?'Mark the enemy':'Prepare the next card';
  if(s.route&&f.mark)action+=' · mark';
  if(s.route&&f.echo)action+=' · repeat ready';
  action+='.';
  if(s.orders===1&&!f.victory&&!s.route){
    if(f.echo||f.mark||f.carry||f.grit||f.ammoGain)action+=' '+benefit(f);
  }
  let note='',tone='';
  if(f.exit==='escort'){
    const end=s.troops-f.loss+f.enlisted;
    note='Convoy crosses. '+s.troops+' → '+end+' troops'+(f.credits?', +'+f.credits+' credits':'')+'.'+(f.loss?' Lose '+f.loss+' before rescue.':'');tone='win';
  }else if(f.exit==='assault'&&s.route){note='Break through.';tone='win';}
  else if(f.victory){note='Win now. All '+troopCount(s.troops)+' survive.';tone='win';}
  else if(s.orders===1){
    if(!f.loss){note='End round with no losses.';tone='safe';}
    else if(f.loss===s.troops){note=(s.troops===1?'Lose your last troop.':'Lose all '+troopCount(s.troops)+'.')+' Run ends.';tone='loss';}
    else{note='Enemy survives. Lose '+troopCount(f.loss)+'.';tone='loss';}
  }else{
    note=followup(s,id,f)||benefit(f);
    if(f.guard&&s.route&&s.round<=s.route.window&&!note)note='Protect the convoy when the enemy attacks.';
    if(!note&&f.guard){
      const prevented=lossForecast(s).loss-f.loss;
      if(prevented>0)note=f.loss?'Prevents '+prevented+' '+(prevented===1?'loss':'losses')+' this round.':'Keeps your troops safe this round.';
    }
  }
  if(s.route&&f.exit&&s.orders===1){
    const kept=s.hand.find(k=>k!==id);
    if(kept)note+=' Keep '+COMPANY_CARDS[kept].name+'.';
  }
  return {f,action,note,tone,cost:f.ammoSpent?'Uses '+f.ammoSpent+' ammo ('+(s.staff.ammo-f.ammoSpent)+' left)':''};
}
export function explainEffects(s,id){
  const f=companyPreview(s,id),parts=[];
  if(f.damage||f.raw){
    let hit=' starts at '+f.base+' damage';
    if(f.critical)hit+=', multiplied by '+f.mult+' for a critical';
    if(f.armor)hit+=', minus '+f.armor+' armor per hit';
    if(f.repeat)hit+=', then hits twice';
    parts.push('This card'+hit+'. Total damage: '+f.damage+'.');
  }
  if(f.guard)parts.push('Blocks up to '+f.guard+' damage from this round’s enemy attack.');
  if(f.mark)parts.push('Marks the enemy. The next strike deals double damage, or triple with Night Raiders.');
  if(f.echo)parts.push('The next card other than Signal Relay or The Pathfinder plays twice this sector.');
  if(f.carry)parts.push('Carries '+f.carry+' block into the next round in this sector.');
  if(f.grit)parts.push('Adds '+f.grit+' counter power, up to 8 total.');
  if(f.spent)parts.push('Spends '+f.spent+' stored counter power on this hit.');
  if(f.ammoSpent)parts.push('Uses '+f.ammoSpent+' of your '+s.staff.ammo+' ammo.');
  if(id==='runner'&&!f.ammoGain)parts.push('Your ammo supply is already full.');
  if(f.ammoGain)parts.push('Adds '+f.ammoGain+' ammo to your supply.');
  return parts.join(' ');
}
