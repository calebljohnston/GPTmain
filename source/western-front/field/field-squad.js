/* Personal dice belong to a living soldier. They never displace the five attack dice. */
(function(root,factory){
  const api=factory();
  if(typeof module!=="undefined" && module.exports) module.exports=api;
  root.FieldSquad=api;
})(globalThis,function(){
  "use strict";
  const limit=5;
  const slots={weapon:"weapon",supply:"gear",tactic:"tactic"};
  // Each entry names the skill and the amount awarded by each powered face level.
  const skills={
    "char-lane":["Recon","guard",2], "char-ortiz":["First aid","heal",2],
    "char-reed":["Intercept","orders",1], "char-pike":["Early warning","bank",3],
    "char-keys":["Read orders","orders",1], "char-wynn":["Steady aim","attack",3],
    "char-noor":["Resupply","supply",2], "char-ash":["Night watch","guard",3],
    "char-park":["Find cover","bank",3], "char-ford":["Requisition","supply",2],
    "char-rook":["Decode signal","guard",3], "char-moss":["Find a route","orders",1],
    "char-north":["Field repair","bank",3], "char-finch":["Call ahead","orders",1],
    "char-graves":["Rally","attack",3], "char-bell":["Coordinate","orders",1],
    "char-draper":["Evacuate","heal",2], "char-chen":["Delivery","supply",2],
    "char-long":["Tune weapon","attack",3], "char-basri":["Survey","bank",3],
    "char-march":["Second wind","heal",2]
  };
  const skillLabels={attack:"attack",guard:"guard",heal:"HP for the lead",orders:"orders next turn",bank:"guard next turn",supply:"supply"};
  function signature(entry){return Array.from({length:6},(_,i)=>Number(i+1===entry.pip));}
  function info(unit,entry,value){
    const [name,kind,amount]=skills[entry.id];
    const levels=unit.skill?.levels || signature(entry);
    const level=levels[value-1] || 0;
    return {name,kind,amount,effect:"+"+amount+" "+skillLabels[kind]+" per level",levels:[...levels],value,level,
      rank:levels.reduce((total,n)=>total+n,0),trigger:level?label(kind,level*amount):"Basic face"};
  }
  function label(kind,points){return points?"+"+points+" "+skillLabels[kind]:"Basic face";}
  function worn(s,index,type){
    const unit=s.squad[index],slot=slots[type];
    if(!unit?.[slot]) return null;
    const owned=s.bag.filter(d=>d.type===type && d.source===unit[slot]);
    return owned.find(d=>d.id===unit.worn?.[type]) || owned.find(d=>!s.squad.some((a,i)=>i!==index && a.hp>0 && a.worn?.[type]===d.id)) || null;
  }
  function assign(unit,die){
    unit[slots[die.type]]=die.source;
    (unit.worn ||= {})[die.type]=die.id;
  }
  function available(s,index,die){
    return Boolean(die && slots[die.type] && s.squad[index]?.hp>0 &&
      !s.squad.some((a,i)=>i!==index && a.hp>0 && a.worn?.[die.type]===die.id));
  }
  function rolls(s,index){
    const drawn=s.kitRoll||s.hand;
    return Object.keys(slots).map(t=>{
      const d=worn(s,index,t);
      if(!d)return null;
      return drawn.find(h=>h.id===d.id) || s.wornRolls?.find(h=>h.id===d.id);
    }).filter(Boolean);
  }
  return {limit,slots,signature,info,label,worn,assign,available,rolls};
});
