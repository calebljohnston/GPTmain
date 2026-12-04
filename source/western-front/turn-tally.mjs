// The action animation consumes a completed roll report. Never roll again,
// mutate the campaign, or estimate a score from the on-screen captions.
const tallyAxes=['hits','ground','cover'];

function tallyAdd(total,addition){
  for(const axis of tallyAxes)total[axis]+=addition?.[axis]||0;
}

function numberTallyBadge(report){
  const effect=report.impact;
  if(!effect || effect.key==='high')return '';
  if(effect.key==='straight')return 'Ground & cover ×2';
  const face=report.faces.find(f=>f.id===effect.key);
  if(!face)return '';
  const axis=tallyAxes.find(a=>face[a]>0 && effect[a]>0);
  return axis?face.name+' ×'+(1+effect[axis]/face[axis]):'';
}

export function makeTurnTally(report){
  const total={hits:0,ground:0,cover:report.openingCover||0};
  const links=report.links||[],damage=report.damage;
  const rolled=report.beforeProtection||{
    hits:report.hits+(damage?.blocked||0)+(report.interrupted?4:0),
    ground:report.ground,cover:report.cover
  };
  const colors=damage?.colors>1?
    Math.floor((damage.base+damage.flat+links.reduce((n,l)=>n+(l.axis==='hits'?l.amount:0),0))/4):0;
  // Ranks are already in each face. This remainder is the combined-arms,
  // duplicate-symbol, or gear bonus included by the engine before multiplying.
  const attributed={...total};
  for(const face of report.faces)tallyAdd(attributed,face);
  tallyAdd(attributed,report.impact);tallyAdd(attributed,report.specialty);
  for(const link of links)attributed[link.axis]+=link.amount;
  tallyAdd(attributed,report.order);
  attributed.hits+=colors;
  const flats=Object.fromEntries(tallyAxes.map(a=>[a,Math.max(0,rolled[a]-attributed[a])]));
  const seen=new Set();
  const addOnce=(key,part)=>{
    if(!seen.has(key)){tallyAdd(total,part);seen.add(key);}
  };
  return beat=>{
    let badge='';
    if(beat?.kind==='face'){
      addOnce('face-'+beat.index,report.faces[beat.index]);
    }else if(beat?.kind==='link'){
      if(beat.source==='number'){
        addOnce('number',report.impact);badge=numberTallyBadge(report);
      }else if(beat.source==='specialty'){
        addOnce('specialty',report.specialty);
      }else{
        const link=links.find(l=>l.key===beat.source);
        if(link){
          if(link.key==='called' && damage?.called>1){
            // This link's base already includes flat damage. Reveal that part
            // now, before the ×1.5, even if the set caption comes later.
            total.hits=link.base;
            seen.add('flat-hits');
            total.hits+=link.amount;
            badge='Damage ×'+damage.called;
          }else addOnce('link-'+link.key,{[link.axis]:link.amount});
        }
      }
    }else if(beat?.kind==='order'){
      addOnce('order',report.order);
    }else if(beat?.kind==='combo'){
      for(const axis of tallyAxes)addOnce('flat-'+axis,{[axis]:flats[axis]});
      addOnce('colors',{hits:colors});
      if(damage?.colors>1)badge='Damage ×'+damage.colors;
    }else if(beat && ['boss','capture','reply','result'].includes(beat.kind)){
      // Protection and the optional barrage diversion are already applied.
      // Damage/ground/cover describe the played set; repairs, retreat and
      // troop losses are separately reported by the battlefield reply.
      for(const axis of tallyAxes)total[axis]=report[axis];
    }
    return {...total,badge};
  };
}

export function mountTurnTally(footer,report){
  if(!footer)return ()=>{};
  const next=makeTurnTally(report),labels={hits:'Damage',ground:'Ground',cover:'Cover'};
  footer.insertAdjacentHTML('beforeend','<div class="rdTally" role="group" aria-label="This turn’s totals">'+
    tallyAxes.map(axis=>'<span class="rdTotal" data-axis="'+axis+'"><strong>0</strong><span>'+labels[axis]+'</span></span>').join('')+
    '<span class="rdMultiplier" hidden></span></div>');
  const counters=Array.from(footer.querySelectorAll('.rdTotal'));
  const badge=footer.querySelector('.rdMultiplier');
  const update=beat=>{
    const tally=next(beat);
    for(const cell of counters){
      const value=String(tally[cell.dataset.axis]),number=cell.querySelector('strong');
      cell.classList.toggle('changed',number.textContent!==value);
      number.textContent=value;
    }
    badge.textContent=tally.badge;badge.hidden=!tally.badge;
    return tally;
  };
  update(null);
  return update;
}
