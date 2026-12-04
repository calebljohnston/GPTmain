import {fieldGear,gearOpeningChance} from './field-gear.mjs';
import {rollCards,rollRankAxis,rollLinks,recipeFits} from './roll-catalog.mjs';
import {rollPreview,rollBuyReason,rollRecovery} from './roll-rules.mjs';

const rankExamples={
  m1:['rifle'],carbine:['scout'],halftrack:['rifle'],scope:['rifle'],bridge:['sapper'],
  colors:['scout','rifle'],atlas:['scout','carbine'],mark:['rifle','m1']
};
const rankConditions={
  m1:'With Rifle section',carbine:'When crewed',halftrack:'When crewed',scope:'When crewed',bridge:'When crewed',
  colors:'With 2 troop types',atlas:'With Scouts + crewed weapon',mark:'With a crewed weapon',medic:'When wounded'
};
export function shopOdds(r,id,swap){
  const count=deck=>deck.filter(x=>x===id).length;
  const people=deck=>deck.filter(x=>rollCards[x].family==='troop').length;
  const pct=(n,d)=>Math.round(100*n/d)+'%';
  const after=r.deck.slice();
  if(swap===undefined)after.push(id);else after[swap]=id;
  const odds=(fn,deck)=>pct(fn(deck),deck.length);
  const frequency=odds(count,r.deck)+' → '+odds(count,after);
  return {frequency,text:rollCards[id].name+' per die '+frequency+' ('+count(after)+'/'+after.length+'). Any troop '+odds(people,r.deck)+' → '+odds(people,after)+'.'};
}
export function depotOffer(r,index){
  const o=r.offers[index],reason=rollBuyReason(r,index),c=rollCards[o.id];
  const common={...o,index,reason:reason==='Choose a die side'?'Refit a die':reason==='Roster full'?'At full strength':reason==='Choose a face to replace'?'Swap available':reason,affordable:o.price<=r.supply};
  if(o.kind==='gear'){
    const item=fieldGear[o.id],old=fieldGear[r.fieldGear];
    const pct=gearOpeningChance(r,o.id);
    const odds=pct>0&&pct<1?'<1%':pct>99&&pct<100?'>99%':Math.round(pct)+'%';
    const slot=o.sold?'Equipped.':old?'Equipping this replaces '+old.name+'.':'This fills your one equipment slot.';
    return {...common,title:item.name,tag:'Equipment · this run',art:item.art,effect:item.effect,
      rule:item.rule+' Triggers on your first qualifying play each position. Ready again next fight. '+slot+' Your current dice trigger it on '+odds+' of opening rolls, before rerolls.'};
  }
  if(o.kind==='heal'||o.kind==='ration'){
    const n=rollRecovery(r,o.kind),after=Math.min(r.max,r.troops+n);
    return {...common,title:o.kind==='heal'?'Replacements':'Field rations',tag:'Recovery · now',effect:r.troops===r.max?'Company at full strength':r.troops+' → '+after+' troops',
      rule:'Restore up to '+n+' troops immediately. Your company has '+r.troops+' of '+r.max+' troops.'};
  }
  const copies=r.deck.filter(id=>id===o.id).length;
  const axis=rollRankAxis[o.id],lineup=[...(rankExamples[o.id]||[]),o.id];
  const current=rollPreview(r,lineup,null).faces.at(-1)[axis],label=axis==='heal'?'healing':axis;
  const condition=rankConditions[o.id]||'On each active die';
  if(o.kind==='rank'){
    const before=o.sold?current-1:current;
    const effect=before+' → '+(before+1)+' '+label;
    const recipe=rollLinks.find(l=>l.source===o.id&&recipeFits(r,l.ids));
    let rankLink='';
    if(r.bases&&o.id==='m1'&&recipe){rankLink='Called shot multiplies the set’s damage after this upgrade by 1.5.';}else if(recipe){
      const oldBonus=Math.floor(before/recipe.divisor),newBonus=Math.floor((before+1)/recipe.divisor);
      rankLink=recipe.name+' '+(oldBonus===newBonus?'still earns +'+newBonus:'goes from +'+oldBonus+' to +'+newBonus)+' '+recipe.axis+' on a complete trio.';
    }
    return {...common,title:c.name,tag:'Upgrade · this run',family:c.family,art:c.art,effect:effect+(rankConditions[o.id]?' · '+condition.toLowerCase():''),
      rule:condition+', '+effect+'. Upgrades all '+copies+' roster '+(copies===1?'entry':'entries')+' and any future copies this run. Roll odds stay the same.',rankLink};
  }
  const partner=rollLinks.find(link=>link.ids.includes(o.id)&&link.ids.filter(id=>id!==o.id).every(id=>r.deck.includes(id)));
  return {...common,title:c.name,tag:c.rarity+' '+c.family,family:c.family,art:c.art,effect:r.rank[o.id]?current+' '+label+' · '+condition.toLowerCase():c.line,rule:c.rule+(r.bases&&o.id==='colors'?' Two different troops also multiply the set’s damage by 1.25.':'')+(r.rank[o.id]?' Current training adds '+r.rank[o.id]+' '+label+' whenever that effect activates.':''),partner};
}
