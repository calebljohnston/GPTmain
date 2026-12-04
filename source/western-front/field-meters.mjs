// These counters describe the position on the field. The separate dice tally
// can show a larger raw roll when a shield absorbs damage or an order spends ground.
export function mountFieldMeters(root,run,report){
  if(!root || !run?.b || !report)return ()=>{};
  const startDefense=report.beforeDef??run.b.def, startGround=report.beforeGround??run.b.ground;
  const startTroops=report.beforeTroops??run.troops;
  const maximumDefense=run.b.defense,target=report.target??run.b.target;
  const world=root.querySelector('.rfWorld');
  const troopCount=root.querySelector('[data-troops-current]');
  const meters={};
  for(const axis of ['defense','ground']){
    const meter=root.querySelector('.rdMeter[data-axis="'+axis+'"]');
    meters[axis]={number:meter?.querySelector('[data-meter-current]'),bar:meter?.querySelector('.rdTrack i')};
  }
  const healedBy=new Set();
  let healing=0;

  function paint(axis,value,filled,maximum){
    const {number,bar}=meters[axis];
    if(number)number.textContent=String(value);
    if(bar)bar.style.width=Math.round(100*filled/Math.max(1,maximum))+'%';
  }

  function update(beat,score){
    const kind=beat?.kind;
    let source,amount=0;
    if(kind==='face'){
      source=beat.index;
      amount=report.faces[beat.index]?.heal||0;
    }else if(kind==='link' && beat.source==='specialty'){
      source='specialty';
      amount=report.specialty?.heal||0;
    }
    if(amount && !healedBy.has(source)){
      healing=Math.min(report.heal,healing+amount);
      healedBy.add(source);
    }

    const settled=kind==='result' || kind==='capture' || kind==='reply' && beat.source!=='incoming';
    // All damage that is diverted or blocked stays off the objective meter.
    // Likewise only ground that can actually be taken counts toward the flag.
    const damage=Math.min(report.hits,score?.hits||0);
    const advance=Math.min(report.ground,score?.ground||0);
    const defense=settled?report.endDef:Math.max(0,startDefense-damage);
    const ground=settled?report.endGround:Math.min(target,startGround+advance);
    let troops=startTroops+healing;
    if(kind==='capture'||kind==='result')troops=report.endTroops;
    else if(kind==='reply'){
      troops=startTroops+report.heal-(settled?report.losses:0);
    }

    paint('defense',defense,maximumDefense-defense,maximumDefense);
    paint('ground',ground,ground,target);
    if(troopCount)troopCount.textContent=String(troops);
    if(world){
      const wear=Math.floor(4*(maximumDefense-defense)/Math.max(1,maximumDefense));
      world.dataset.wear=String(Math.min(3,Math.max(0,wear)));
    }
  }
  update(null,null);
  return update;
}
