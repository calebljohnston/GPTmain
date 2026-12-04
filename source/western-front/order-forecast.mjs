import {rollSelected} from './roll-rules.mjs';

function outcomeChange(base, next){
  const delta=next.endGround-base.endGround;
  const saved=base.losses-next.losses;
  const replacements=(next.replacements||0)-(base.replacements||0);
  const parts=[];
  if(next.win&&!base.win)parts.push('Capture now');
  else if(next.defeat)parts.push(next.defeat);
  else if(base.defeat)parts.push('Survive this turn');
  if(saved>0)parts.push('Save '+saved+(saved===1?' troop':' troops'));
  if(saved<0)parts.push('Lose '+Math.abs(saved)+' more');
  if(replacements)parts.push((replacements>0?'Gain ':'Miss ')+Math.abs(replacements)+(Math.abs(replacements)===1?' replacement':' replacements'));
  if(base.side!==next.side){
    if(next.side && next.side!=='escort')parts.push('Earn 2 mission supply');
    if(base.side && base.side!=='escort')parts.push('Miss 2 mission supply');
  }
  if(delta)parts.push((delta>0?'+':'−')+Math.abs(delta)+' ground');
  return parts.join(' · ');
}

// Only offer a position when stepping there changes what could actually happen.
// Number effects, redoubt protection and the enemy reply all come from the same
// forecast that commit uses. Comparing positions never draws a new roll.
export function positionForecast(run,indices){
  const current=rollSelected(run,indices);
  if(!current.orders?.length)return {...current,fieldChoices:[]};
  const base=current.order?rollSelected(run,indices,null):current;
  const fieldChoices=[];
  for(const option of base.orders){
    const next=current.order?.key===option.key?current:rollSelected(run,indices,option.key);
    const capture=next.win&&!base.win;
    const useful=next.endTroops>base.endTroops || next.side && next.side!=='escort' && next.side!==base.side ||
      !base.win && next.endGround>base.endGround;
    if(current.order?.key!==option.key && (next.defeat || base.win&&!next.win || !capture&&!useful))continue;
    fieldChoices.push({...option,advance:next.ground,endGround:next.endGround,endTroops:next.endTroops,outcome:outcomeChange(base,next)});
  }
  return {...current,fieldChoices};
}
