/* Foothold Field Edition. The save object contains all randomness and campaign state. */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory(() => require("./field-catalog.js"), () => require("./field-objectives.js"), () => require("./field-bag.js"), require("./field-squad.js"));
  } else {
    root.FieldEngine = factory(() => root.FieldCatalog, () => root.FieldObjectives, () => root.FieldBag, root.FieldSquad);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (catalog, objectives, bagActions, squad) {
  "use strict";

  const version = 1;
  const sectorLength = 6;
  const weaponMatchAttack = 3;
  const supportAttack = 2;
  const beachGroups = [{name:"Beach sentries",hp:13},{name:"Roadblock crew",hp:15}];
  const terrain = {
    road: ["Road", "Gain one extra order in the opening clash.", ["Glasshouse Lane", "Post Road", "Coal Cart Road", "West Turnpike"]],
    woods: ["Woods", "Keep two dice through a reroll for 2 extra guard.", ["Alder Wood", "Crossbill Wood", "Birch Hollow", "Hazel Copse"]],
    ridge: ["Ridge", "Commit without rerolling for 2 extra attack.", ["Telegraph Ridge", "Chalk Rise", "Windmill Ridge", "Lark Hill"]],
    marsh: ["Marsh", "Every unspent order gives 1 guard.", ["Reedwater Marsh", "Willow Fen", "Rushwater Flats", "Ferry Marsh"]],
    village: ["Village", "Capture to heal each survivor 2 HP.", ["Mill Village", "Cinder Row", "Mason Square", "West Hamlet"]],
    bridge: ["Bridge", "A matching pair gives 2 extra attack.", ["Lampwick Bridge", "Old Stone Arch", "Lock Bridge", "Foundry Span"]],
    depot: ["Depot", "Capture in two clashes to collect 3 extra supply.", ["Orchard Depot", "North Goods Yard", "Parcel Siding", "Freight Houses"]]
  };
  const terrains = Object.keys(terrain);
  const fortNames = ["Bell Tower", "Clockworks", "North Citadel", "Crown Station", "Harbor Gate"];
  const linkRules = [
    {id:"signal-pair",name:"Signal Pair",text:"Match a weapon pip to a tactic pip for +5 attack.",match:h=>crossPair(h,"weapon","tactic"),attack:5},
    {id:"packing-list",name:"Packing List",text:"Match your equipment number with an attack die for +4 guard and 1 supply.",match:h=>crossPair(h,"supply","field"),guard:4,coins:1},
    {id:"relay-line",name:"Relay Line",text:"Roll three consecutive pips on three different die types for +5 attack.",match:threeTypesRun,attack:5},
    {id:"mirror-post",name:"Mirror Post",text:"A powered face matching an enemy pip gives +3 attack and +3 guard.",match:(h,e)=>h.some(r=>r.level && e.includes(r.value)),attack:3,guard:3},
    {id:"salvage-loop",name:"Salvage Loop",text:"Match two powered pips on different dice for +6 attack and 2 supply.",match:h=>h.some((r,i)=>r.level && h.some((q,j)=>i<j && q.level && q.value===r.value)),attack:6,coins:2},
    {id:"mixed-crate",name:"Mixed Crate",text:"Fire with a weapon, equipment and tactic equipped for 2 guard and an extra order next turn.",match:h=>new Set(h.map(r=>r.type)).size===4,guard:2,nextOrders:1}
  ];
  function crossPair(hand, a, b) {
    return hand.some(d=>d.type===a && hand.some(e=>e.type===b && e.value===d.value));
  }
  function threeTypesRun(hand) {
    return hand.some(a=>hand.some(b=>b.value===a.value+1 && b.type!==a.type &&
      hand.some(c=>c.value===b.value+1 && c.type!==a.type && c.type!==b.type)));
  }
  function hash(value) {
    let h=2166136261;
    for (const c of String(value)) h=Math.imul(h^c.charCodeAt(0),16777619);
    return h>>>0;
  }
  function random(s) {
    let t=s.rng=(s.rng+0x6d2b79f5)>>>0;
    t=Math.imul(t^(t>>>15),t|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  }
  function pick(s, items) { return items[Math.floor(random(s)*items.length)]; }
  function d6(s) { return 1+Math.floor(random(s)*6); }
  function shuffle(s, items) {
    const result=items.slice();
    for (let i=result.length-1;i>0;i--) {
      const j=Math.floor(random(s)*(i+1));
      [result[i],result[j]]=[result[j],result[i]];
    }
    return result;
  }
  function routesAt(s,sector,step) {
    const landing=s.landingRouteVersion===1 && sector===1;
    if(landing && step===1) return [{id:"1.1.1",sector,step,lane:1,terrain:"road",
      name:"Beach Road",risk:1,reward:3,description:"A patrol holds the road inland.",
      terrainName:"Road",fort:false,objective:null}];
    const r={rng:hash([s.seed,sector,step,"tiles"])};
    const final=step===sectorLength;
    const lanes=final?[1]:[0,1,2];
    const biome=shuffle(r,terrains);
    const routes=lanes.map((lane,i)=>{
      const key=final?"ridge":biome[i], t=terrain[key];
      const risk=final?3:1+Math.floor(random(r)*3);
      const reward=final?8:2+risk;
      const route={id:[sector,step,lane].join("."),sector,step,lane,terrain:key,
        name:final?fortNames[(sector-1)%fortNames.length]:pick(r,t[2]),risk,reward,
        description:t[1],terrainName:t[0],fort:final};
      if(final) route.rival=objectives()?.fortRule?.(sector,s.landingRouteVersion===1) || null;
      route.objective=objectives()?.forRoute(route,(sector-1)*sectorLength+step,s.seed) || null;
      return route;
    });
    if(landing && step===2) {
      const stop=routes.find(route=>route.objective?.kind==="event");
      const patrol=routes.filter(route=>route!==stop).sort((a,b)=>a.risk-b.risk)[0];
      if(stop) stop.reward=1;
      patrol.reward=7+patrol.risk;
      return routes.filter(route=>route===stop || route===patrol);
    }
    return routes;
  }
  function nextRoutes(s) {
    const last=s.history[s.history.length-1];
    return routesAt(s,s.sector,s.step+1).filter(r=>!last || Math.abs(last.lane-r.lane)<=1);
  }
  function bestDepth(meta) { return Number.isSafeInteger(meta?.best)?Math.max(0,meta.best):0; }
  function priorOpening(meta) {
    return meta?.legacyOpening===true || (meta?.legacyOpening===undefined && Number.isSafeInteger(meta?.best));
  }
  const featureDepth={equipment:1,tactics:2,skills:3};
  function featureUnlocked(meta,feature) {
    const threshold=featureDepth[feature];
    return threshold!==undefined && (priorOpening(meta) || bestDepth(meta)>=threshold);
  }
  function runFeatureUnlocked(s,feature) {
    return s.basicLanding===true ? s.depth>=featureDepth[feature] : featureUnlocked(s.meta,feature);
  }
  function mergeMeta(...profiles) {
    let best=0,legacyBest=0,v5Best=0,legacyOpening=false;
    for(const profile of profiles) {
      const depth=bestDepth(profile);
      best=Math.max(best,depth);
      if(!priorOpening(profile)) continue;
      legacyOpening=true;
      const prior=Number.isSafeInteger(profile.v5Best)?profile.v5Best:depth;
      v5Best=Math.max(v5Best,Math.min(depth,36,prior));
      // Older editions had separate unlock schedules. Freeze each at the point of migration.
      const retained=Number.isSafeInteger(profile?.legacyBest)?profile.legacyBest:depth;
      legacyBest=Math.max(legacyBest,Math.min(12,depth,retained));
    }
    return {best,legacyBest,legacyOpening,v5Best};
  }
  function isUnlocked(meta,entry) {
    if(entry.unlock<=bestDepth(meta)) return true;
    if(!priorOpening(meta)) return false;
    return entry.v5Unlock<=(meta.v5Best??bestDepth(meta)) || entry.legacyUnlock<=(meta.legacyBest??bestDepth(meta));
  }
  function available(meta,entries) {
    return entries.filter(e=>isUnlocked(meta,e));
  }
  function availableCharacters(meta) { return available(meta,catalog().characters); }
  function availableWeapons(meta) { return available(meta,catalog().weapons); }
  function starter(pool,id) { return pool.find(entry=>entry.id===id) || pool[0]; }
  function soldier(id,weapon,rank=0) {
    const maxHp=15+rank;
    return {id,hp:maxHp,maxHp,weapon,tactic:null,gear:null,worn:{},skill:{levels:squad.signature(catalog().byId[id])}};
  }
  function addDie(s,type,source) {
    const d={id:"d"+(++s.serial),type,source:source || null,levels:[0,0,0,0,0,0]};
    const entry=catalog().byId[source];
    if(entry) d.levels[(entry.pip || 4)-1]=1;
    s.bag.push(d);
    return d;
  }
  function newRun(seed,meta,characterId,weaponId,options) {
    seed=seed??Math.floor(Math.random()*4294967296);
    meta=mergeMeta(meta);
    const best=meta.best;
    const selected=starter(availableCharacters(meta),characterId);
    const weapon=starter(availableWeapons(meta),weaponId);
    const s={version,combatVersion:2,landingRouteVersion:1,battleFlowVersion:1,seed,rng:hash(seed),serial:0,phase:"route",sector:1,step:0,depth:0,
      startingBest:best,history:[],routes:[],route:null,objective:null,squad:[soldier(selected.id,weapon.id)],actor:0,
      bag:[],reserve:[],hand:[],orders:0,rerolls:0,equips:0,enemy:null,turn:0,coins:3,
      links:[],offers:[],meta,newUnlocks:[],last:null,previous:[],lastAttack:0,
      nextOrders:0,openingOrders:0,carryGuard:0,openingBonus:0};
    if(options?.basicLanding===true)s.basicLanding=true;
    squad.assign(s.squad[0],addDie(s,"weapon",weapon.id));
    for(let i=0;i<5;i++) addDie(s,"field",null);
    for(const [feature,type,source] of [["equipment","supply","g-dressing"],["tactics","tactic","t-field-notes"]]) {
      if(!runFeatureUnlocked(s,feature))continue;
      const die=addDie(s,type,source);
      if(!meta.legacyOpening || options?.basicLanding===false) squad.assign(s.squad[0],die);
    }
    s.routes=nextRoutes(s);
    return s;
  }
  function makeFace(s,die) {
    const value=d6(s);
    return {id:die.id,type:die.type,source:die.source,value,level:die.levels[value-1],held:false,kept:false};
  }
  function skillInfo(s,index=s.actor) {
    const unit=s.squad[index];
    if(!unit)return null;
    const value=s.phase==="battle" && unit.hp>0 ? s.skillRolls?.[index] || 0 : 0;
    return squad.info(unit,catalog().byId[unit.id],value);
  }
  function skillFaceInfo(s,index,face) {
    const skill=skillInfo(s,index);
    if(!skill || !Number.isInteger(face) || face<1 || face>6)return null;
    const level=skill.levels[face-1];
    return {level,current:squad.label(skill.kind,level*skill.amount),
      next:level<3?squad.label(skill.kind,(level+1)*skill.amount):"Maximum level"};
  }
  function engraveSkill(s,index,face) {
    if(!runFeatureUnlocked(s,"skills")) return false;
    const unit=s.squad[index], info=skillFaceInfo(s,index,face);
    if(!unit?.hp || !info || info.level>=3)return false;
    if(!unit.skill)unit.skill={levels:squad.signature(catalog().byId[unit.id])};
    unit.skill.levels[face-1]++;
    return true;
  }
  function skillCost(s,index,face) {
    if(!runFeatureUnlocked(s,"skills")) return Infinity;
    const f=skillFaceInfo(s,index,face);
    return f && f.level<3 ? [3,5,8][f.level] : Infinity;
  }
  function canOutfit(s,index,id) {
    const d=s.bag.find(x=>x.id===id);
    return hasShop(s) && squad.available(s,index,d) && squad.worn(s,index,d.type)?.id!==id;
  }
  function equippedRolls(s,index=s.actor) {
    if(s.phase==="battle" && s.gearActor===index) return s.kitRoll;
    return squad.rolls(s,index);
  }
  function gearPool(s,type,index=s.actor) {
    if(!squad.slots[type] || !s.squad[index]?.hp)return [];
    const reserved=s.squad.flatMap((u,i)=>i!==index && u.hp>0 ? [squad.worn(s,i,type)?.id] : []);
    return s.bag.filter(d=>d.type===type && !reserved.includes(d.id));
  }
  function assist(s,index) {
    let attack=0,guard=0;
    if(index===s.actor || !s.squad[index]?.hp || s.phase!=="battle")return {attack,guard};
    attack=supportAttack;
    for(const die of equippedRolls(s,index)){
      const power=diePoints(die),matched=s.hand.some(d=>d.value===die.value);
      attack+=power.bonusAttack+Number(matched && die.type!=="supply")*2;
      guard+=power.bonusGuard+Number(matched && die.type==="supply")*2;
    }
    return {attack,guard};
  }
  function assignWorn(s,index,type){
    const unit=s.squad[index];
    // Earlier saves can name an item without identifying its physical copy.
    const die=squad.worn(s,index,type)||addDie(s,type,unit[squad.slots[type]]);
    squad.assign(unit,die);
    return die;
  }
  function rollSquad(s){
    s.skillRolls=[];s.wornRolls=[];
    for(const [index,u] of s.squad.entries()){
      s.skillRolls.push(u.hp>0 && runFeatureUnlocked(s,"skills")?d6(s):0);
      if(!u.hp || index===s.gearActor)continue;
      for(const [type,slot] of Object.entries(squad.slots)){
        if(!u[slot])continue;
        const die=assignWorn(s,index,type);
        if(!s.kitRoll.some(d=>d.id===die.id))s.wornRolls.push(makeFace(s,die));
      }
    }
  }
  function loadout(s) {
    const a=s.squad[s.actor];
    const gear=s.phase==="battle" && s.gearActor===s.actor ? s.kitRoll : null;
    const active=(type,slot)=>gear?(gear.find(d=>d.type===type)?.source || null):a[slot];
    const tactics=s.squad.flatMap((unit,i)=>unit.hp>0?[i===s.actor?active("tactic","tactic"):unit.tactic]:[]).filter(Boolean);
    return {character:a.id,weapon:active("weapon","weapon"),gear:active("supply","gear"),
      tactics:[...new Set(tactics)],
      credits:s.coins,terrain:s.route?.terrain};
  }
  function beginTurn(s) {
    ++s.turn;
    const roadBonus=s.route.terrain==="road" && !(s.landingRouteVersion===1 && s.depth===0);
    s.orders=Math.min(5,2+s.nextOrders+(s.turn===1?s.openingBonus+Number(roadBonus):0));
    s.nextOrders=0; s.rerolls=0; s.equips=0;
    const alive=s.squad.map((actor,i)=>actor.hp>0?i:-1).filter(i=>i!==-1);
    if (s.squad[s.actor].hp<=0) s.actor=alive[0];
    s.enemy.target=alive[(s.turn+s.depth-1)%alive.length];
  }
  function rollNumbers(s) {
    // Older campaigns retain every engraving and gain enough independent number dice.
    while(s.bag.filter(d=>d.type==="field").length<5) addDie(s,"field",null);
    s.hand=shuffle(s,s.bag.filter(d=>d.type==="field")).slice(0,5).map(d=>makeFace(s,d));
  }
  function rollEnemy(s) {
    const count=(s.route.fort || s.sector>=3)?3:battleLine(s)?.index===1?1:2;
    s.enemy.dice=Array.from({length:count},()=>d6(s));
  }
  function rollGear(s) {
    beginTurn(s);
    s.gearActor=s.actor; s.battleStep="gear"; s.battleOutcome=null;
    s.hand=[]; s.enemy.dice=[]; s.kitRoll=[];
    for(const [i,u] of s.squad.entries())if(u.hp>0){
      for(const [type,slot] of Object.entries(squad.slots)){
        if(u[slot] && !s.bag.some(d=>d.id===u.worn?.[type]))assignWorn(s,i,type);
      }
    }
    for(const type of Object.keys(squad.slots)){
      const pool=gearPool(s,type);
      if(pool.length)s.kitRoll.push(makeFace(s,pick(s,pool)));
    }
    rollSquad(s);
  }
  // Reproduce older unconverted campaigns. Their first saved roll used this draw order.
  function startClash(s) {
    beginTurn(s);
    rollNumbers(s);
    s.kitRoll=[];
    for(const type of ["weapon","supply","tactic"]){
      const pool=s.bag.filter(d=>d.type===type);
      if(pool.length) s.kitRoll.push(makeFace(s,pick(s,pool)));
    }
    rollEnemy(s);
    rollSquad(s);
  }
  function defenderHealth(s,r) {
    if(beachEncounter(s,r)) return beachGroups[0].hp+beachGroups[1].hp;
    const fortHealth=r.fort ? (r.rival?.id==="landing-bell"?20:12) : 0;
    if(s.combatVersion===2 && s.depth>0)return 20+3*r.risk+Math.floor(s.depth*1.3)+fortHealth;
    return 15+2*r.risk+Math.floor(s.depth*.9)+fortHealth;
  }
  function beachEncounter(s,route) {
    return s.battleFlowVersion===1 && s.landingRouteVersion===1 && route.sector===1 && route.step===1;
  }
  function battleLine(s,hp=s.enemy?.hp) {
    if(s.enemy?.beachGroups!==true || !Number.isFinite(hp)) return null;
    const remaining=beachGroups[1].hp,index=hp>remaining?0:1,group=beachGroups[index];
    return {index,count:beachGroups.length,name:group.name,hp:Math.min(group.hp,Math.max(0,index===0?hp-remaining:hp)),maxHp:group.hp};
  }
  function canAim(s) {
    return s.phase==="battle" && (s.battleFlowVersion!==1 || s.battleStep==="aim");
  }
  function updateMapCombat(s) {
    if(s?.phase==="route" && s.landingRouteVersion===1 && s.battleFlowVersion===1 && s.combatVersion===undefined)
      s.combatVersion=2;
  }
  function adoptBattleFlow(s) {
    updateMapCombat(s);
    if(!s || s.battleFlowVersion===1) return s;
    s.battleFlowVersion=1;
    if(s.phase==="battle") {s.battleStep="aim";s.battleOutcome=null;}
    return s;
  }
  function diePoints(die) {
    const attack = die.value < 3 ? 0 : die.value > 4 ? 2 : 1;
    const guard = Math.max(0,3-die.value);
    const power = [0,2,5,10][die.level || 0];
    const bonusGuard = die.type === "supply" ? power : die.type === "tactic" ? Math.ceil(power/2) : 0;
    return {attack,guard,bonusGuard,bonusAttack:power-bonusGuard};
  }
  function itemRollStats(die) {
    const rated=catalog().itemStats(die.source), face=diePoints(die);
    return {attack:rated.attack+face.bonusAttack,guard:rated.guard+face.bonusGuard,heal:rated.heal};
  }
  function enter(s,id) {
    if(s.phase!=="route") return false;
    const r=s.routes.find(route=>route.id===id);
    if(!r) return false;
    s.route={...r}; s.objective=r.objective?JSON.parse(JSON.stringify(r.objective)):null;
    s.last=null; s.turn=0; s.previous=[]; s.lastAttack=0; s.newUnlocks=[];
    delete s.gearActor;
    if(s.objective?.kind==="event") { s.phase="event"; s.enemy=null; s.hand=[]; return true; }
    s.phase="battle"; s.openingBonus=s.openingOrders; s.openingOrders=0;
    const hp=defenderHealth(s,r);
    const enemyNames={road:"Road patrol",woods:"Woodland guard",ridge:"Ridge post",marsh:"Marsh patrol",village:"Village guard",bridge:"Bridge watch",depot:"Yard guard"};
    s.enemy={name:r.fort?"Fort garrison":enemyNames[r.terrain],hp,maxHp:hp,dice:[],target:s.actor};
    if(beachEncounter(s,r)) s.enemy.beachGroups=true;
    if(s.battleFlowVersion===1) {
      s.battleStep="ready"; s.battleOutcome=null; s.orders=0; s.hand=[]; s.kitRoll=[];
      delete s.skillRolls; delete s.wornRolls;
    } else startClash(s);
    return true;
  }
  function pattern(values) {
    const counts=[0,0,0,0,0,0,0];
    for (const n of values) counts[n]++;
    const groups=counts.slice(1).sort((a,b)=>b-a);
    let run=0,longest=0;
    for(let i=1;i<=6;i++) { run=counts[i]?run+1:0; longest=Math.max(longest,run); }
    const four=groups[0]>=4, five=groups[0]===5, triple=groups[0]>=3,
      fullHouse=groups[0]===3 && groups[1]===2, twoPair=groups[0]>=2 && groups[1]>=2;
    let name="Open roll",attack=0;
    if(five) { name="Five of a kind"; attack=13; }
    else if(four) { name="Four of a kind"; attack=8; }
    else if(fullHouse) { name="Full house"; attack=7; }
    else if(longest>=5) { name="Long straight"; attack=7; }
    else if(triple) { name="Three of a kind"; attack=4; }
    else if(twoPair) { name="Two pairs"; attack=3; }
    else if(longest===4) { name="Short straight"; attack=3; }
    else if(groups[0]===2) { name="Pair"; attack=1; }
    return {name,attack,counts,groups,longest,four,five,triple,fullHouse,twoPair,pair:groups[0]>=2,values};
  }
  function threat(s) {
    const base=2+2*(s.route.risk-1)+Math.floor(s.depth*.7)+(s.route.fort?4:0);
    // A patrol's risk and exposed dice both contribute to the visible attack.
    const pressure=s.combatVersion===2 ? (s.depth===0?3:2+s.route.risk)+s.enemy.dice.length : 0;
    return base+pressure+s.enemy.dice.reduce((n,d)=>n+Math.floor((d-1)/2),0);
  }
  function preview(s) {
    if(!canAim(s)) return null;
    const cat=catalog(), actor=s.squad[s.actor], enemy=s.enemy;
    const h=s.hand;
    const gearRolls=s.kitRoll ? equippedRolls(s,s.actor) : h.filter(d=>slots[d.type]);
    const allFaces=s.kitRoll ? [...h,...gearRolls] : h;
    const squadSize=s.squad.filter(x=>x.hp>0).length, target=s.squad[enemy.target];
    const drawn=s.gearActor===s.actor;
    const ctx={...loadout(s),gearRolls,targeted:s.actor===enemy.target,
      rolls:h.map(d=>({...d,held:d.kept,id:d.id})),enemy:enemy.dice.slice(),rerolls:s.rerolls,equips:s.equips,
      actionsLeft:s.orders,hp:actor.hp,maxHp:actor.maxHp,squadSize,terrain:s.route.terrain,turn:s.turn,
      previous:s.previous.slice(),credits:s.coins,enemyHp:enemy.hp,enemyMaxHp:enemy.maxHp,incoming:threat(s)};
    if(drawn)ctx.includeStatDeltas=true;
    const p=pattern(cat.shape?cat.shape(ctx):h.map(d=>d.value));
    const rival=objectives()?.fortReply?.(s.route.rival,h,enemy.dice,s.turn);
    let attack=drawn?0:2, guard=s.carryGuard;
    let gearAttack=0,gearGuard=0,gearHeal=0;
    const faceValues=s.hand.map(diePoints);
    let squadAttack=attack;
    const printedAttack=faceValues.reduce((sum,v)=>sum+v.attack,0);
    const printedGuard=faceValues.reduce((sum,v)=>sum+v.guard,0);
    attack+=printedAttack;
    guard+=printedGuard;
    const effects=[];
    function add(id,name,text) { effects.push({id,name,text}); }
    const skillBonus={heal:0,supply:0,orders:0,bank:0};
    for(const [i,u] of s.squad.entries()) {
      if(!u.hp)continue;
      const support=assist(s,i);
      if(i!==s.actor){
        attack+=support.attack;guard+=support.guard;squadAttack+=supportAttack;
        add("assist-"+i,cat.byId[u.id].name+" support",["+"+support.attack+" attack",support.guard && "+"+support.guard+" guard"].filter(Boolean).join(", "));
      }
      const skill=skillInfo(s,i);
      if(!skill.level)continue;
      const points=skill.amount*skill.level;
      if(skill.kind==="attack")attack+=points;
      else if(skill.kind==="guard")guard+=points;
      else skillBonus[skill.kind]+=points;
      add("skill-"+i,cat.byId[u.id].name+" · "+skill.name,skill.trigger);
    }
    if(s.carryGuard) add("bank","Banked guard","+"+s.carryGuard+" guard");
    if(p.attack) { attack+=p.attack; add("pattern",p.name,"+"+p.attack+" attack"); }
    for(const item of s.kitRoll ? equippedRolls(s,s.actor) : []){
      if(!drawn && actor[slots[item.type]]!==item.source) continue;
      const power=diePoints(item);
      if(drawn){
        const rated=cat.itemStats(item.source);
        gearAttack+=rated.attack; gearGuard+=rated.guard; gearHeal+=rated.heal;
        attack+=rated.attack; guard+=rated.guard;
        add("base-"+item.id,cat.byId[item.source].name,
          [rated.attack && "+"+rated.attack+" attack",rated.guard && "+"+rated.guard+" guard",rated.heal && "+"+rated.heal+" healing"].filter(Boolean).join(", "));
      }
      const matchCount=s.hand.filter(d=>d.value===item.value).length;
      const matchAttack=item.type==="weapon"
        ? weaponMatchAttack*matchCount
        : Number(matchCount>0 && item.type==="tactic")*2;
      const hit=power.bonusAttack+matchAttack;
      const block=power.bonusGuard+(matchCount>0 && item.type==="supply"?2:0);
      attack+=hit; guard+=block;
      if(hit || block) add(item.id,cat.byId[item.source].name+" "+item.value,[hit && "+"+hit+" attack",block && "+"+block+" guard"].filter(Boolean).join(", "));
    }
    s.hand.forEach((d,i)=>{
      if(!d.level) return;
      const {bonusAttack,bonusGuard}=faceValues[i];
      attack+=bonusAttack;
      guard+=bonusGuard;
      const amounts=[];
      if(bonusAttack) amounts.push("+"+bonusAttack+" attack");
      if(bonusGuard) amounts.push("+"+bonusGuard+" guard");
      add(d.id,(cat.byId[d.source]?.name||"Field")+" "+d.value,amounts.join(", "));
    });
    const matches=h.map(d=>d.value);
    let counters=0;
    for(const pip of enemy.dice) {
      const index=matches.indexOf(pip);
      if(index!==-1) { counters++; matches.splice(index,1); }
    }
    if(counters) { guard+=counters; add("counter","Enemy pips matched","+"+counters+" guard"); }
    if(rival && (rival.attack || rival.guard || rival.incoming)) {
      attack+=rival.attack||0; guard+=rival.guard||0; ctx.incoming+=rival.incoming||0;
      add("rival",s.route.rival.name,rival.detail);
    }
    const key=s.route.terrain;
    if(key==="woods" && h.filter(d=>d.kept).length>=2) { guard+=2; add(key,"Woods","+2 guard"); }
    if(key==="ridge" && !s.rerolls) { attack+=2; add(key,"Ridge","+2 attack"); }
    if(key==="marsh" && s.orders) { guard+=s.orders; add(key,"Marsh","+"+s.orders+" guard"); }
    if(key==="bridge" && p.pair) { attack+=2; add(key,"Bridge","+2 attack"); }
    let coins=0,nextOrders=0;
    for (const rule of linkRules) if(s.links.includes(rule.id) && rule.match(allFaces,enemy.dice)) {
      attack+=rule.attack||0; guard+=rule.guard||0; coins+=rule.coins||0; nextOrders+=rule.nextOrders||0;
      add(rule.id,rule.name,rule.text);
    }
    Object.assign(ctx,{pattern:p,baseAttack:attack,baseGuard:guard});
    const delta=cat.resolve(ctx);
    const patrol=s.combatVersion===2 ? objectives()?.patrolRule?.(s.route) : null;
    const patrolReply=patrol ? objectives().patrolReply(patrol,h,enemy.dice) : null;
    if(patrolReply)add("patrol",patrolReply.name,patrolReply.detail);
    attack=Math.max(0,Math.round(attack+(delta.attack||0)+(patrolReply?.attack||0)));
    guard=Math.max(0,Math.round(guard+(delta.guard||0)));
    const incoming=Math.max(0,Math.round(ctx.incoming+(delta.incoming||0)+(patrolReply?.incoming||0))), hurt=Math.max(0,incoming-guard);
    const base={squadAttack,printedAttack,printedGuard};
    if(drawn)Object.assign(base,{gearAttack,gearGuard,gearHeal});
    const out={attack,guard,incoming,hurt,base,heal:Math.max(0,delta.heal||0)+skillBonus.heal+gearHeal,coins:coins+(delta.credits||0)+skillBonus.supply,
      nextOrders:nextOrders+(delta.nextActions||0)+skillBonus.orders,carryGuard:(delta.carryGuard||0)+skillBonus.bank,pattern:p,
      fortReply:rival||null,matched:counters,effects:effects.concat(delta.effects||[]),targetIndex:enemy.target,targetName:cat.byId[target.id].name,
      actorName:cat.byId[actor.id].name,enemyRoll:enemy.dice.slice(),enemyName:enemy.name};
    if(patrolReply)out.patrolReply=patrolReply;
    if(s.objective?.kind==="objective") out.objective=objectives().advance(s.objective,{
      rolls:h,allFaces,pattern:p,guard,attack,hurt,orders:s.orders,rerolls:s.rerolls,turn:s.turn,
      terrain:key,enemyHp:enemy.hp,enemyMaxHp:enemy.maxHp,actor:s.actor
    });
    return out;
  }
  function reroll(s) {
    if(s.orders<=0 || s.hand.every(d=>d.held)) return false;
    --s.orders; ++s.rerolls;
    s.hand=s.hand.map(d=>d.held?{...d,kept:true}:makeFace(s,s.bag.find(b=>b.id===d.id)));
    const enemy=s.enemy.dice, weakest=enemy.indexOf(Math.min(...enemy));
    if(s.hand.filter(d=>!d.held).length>1) enemy[weakest]=Math.max(enemy[weakest],d6(s));
    return true;
  }
  const slots={weapon:"weapon",tactic:"tactic",supply:"gear"};
  function canEquip(s,die) {
    const key=slots[die?.type];
    return Boolean(s.gearActor===undefined && canAim(s) && key && squad.available(s,s.actor,die) && squad.worn(s,s.actor,die.type)?.id!==die.id);
  }
  function equip(s,die) {
    if(s.orders<=0 || !canEquip(s,die)) return false;
    --s.orders; ++s.equips;
    squad.assign(s.squad[s.actor],die);
    return true;
  }
  function issueOptions(s,kind) {
    if(s.orders<=0 || !slots[kind]) return [];
    if(!runFeatureUnlocked(s,"equipment") || (kind==="tactic" && !runFeatureUnlocked(s,"tactics"))) return [];
    if(s.gearActor!==undefined)return s.phase==="battle" && s.battleStep==="gear"?gearPool(s,kind):[];
    if(!canAim(s))return [];
    if(s.kitRoll) return s.bag.filter(d=>d.type===kind && squad.available(s,s.actor,d));
    const free=s.hand.some(d=>!d.held);
    return s.bag.filter(d=>{
      if(d.type!==kind || !d.source) return false;
      const shown=s.hand.some(h=>h.id===d.id);
      return shown?canEquip(s,d):free;
    });
  }
  function canIssue(s,kind) { return issueOptions(s,kind).length>0; }
  function issue(s,kind) {
    const options=issueOptions(s,kind);
    if(!options.length) return false;
    const d=pick(s,options);
    if(s.kitRoll){
      const index=s.kitRoll.findIndex(x=>x.type===kind);
      const previous=s.kitRoll[index];
      if(s.gearActor===undefined && previous && s.squad.some((u,i)=>u.hp>0 && squad.worn(s,i,kind)?.id===previous.id)){
        s.wornRolls=(s.wornRolls||[]).filter(h=>h.id!==previous.id);
        s.wornRolls.push({...previous});
      }
      const face=makeFace(s,d);
      if(index<0) s.kitRoll.push(face); else s.kitRoll[index]=face;
    } else if(!s.hand.some(h=>h.id===d.id)) {
      const i=s.hand.findIndex(h=>!h.held);
      s.hand[i]=makeFace(s,d);
    }
    --s.orders; ++s.equips;
    if(s.gearActor===undefined)squad.assign(s.squad[s.actor],d);
    return true;
  }
  function healAll(s,n) {
    for(const actor of s.squad) if(actor.hp>0) actor.hp=Math.max(1,Math.min(actor.maxHp,actor.hp+n));
  }
  function catalogEntries() {
    const c=catalog();
    return [...c.characters,...c.weapons,...c.tactics,...c.gear];
  }
  function shopStep(step) { return step===3 || step===sectorLength; }
  function hasShop(s) {
    // A campaign saved at the previous edition's camp can finish using that shop.
    return s.phase==="camp" && (shopStep(s.step) || s.rewardClaimed===undefined);
  }
  function patrolReward(run,route) {
    if(run?.combatVersion!==2 || !route || route.fort || route.risk!==3 ||
      route.objective?.kind==="event" || (route.sector===1 && route.step<3)) return null;
    const unowned=linkRules.filter(link=>link.id!=="mixed-crate" && !run.links.includes(link.id));
    return unowned.length?unowned[hash([run.seed,route.id,"patrol-loot"])%unowned.length]:null;
  }
  function rewardType(route,meta,run) {
    if(route.fort) return "Boss reward";
    if(patrolReward(run,route)) return "Squad combo";
    const unlocked=feature=>run ? runFeatureUnlocked(run,feature) : featureUnlocked(meta,feature);
    if((meta || run) && route.sector===1) {
      if(route.step===1 && !unlocked("equipment")) return "Equipment";
      if(route.step===2 && !unlocked("tactics")) return "Tactic";
    }
    const destination=(route.sector-1)*sectorLength+route.step;
    const personalReward=(meta || run) && destination<3 && !unlocked("skills")?"Weapon":"Skill";
    if(route.sector===1 && route.step===1) return personalReward;
    if(route.terrain==="depot") return "Equipment";
    return ["road","ridge","bridge"].includes(route.terrain)?"Weapon":personalReward;
  }
  function rewards(s,index=s.actor) {
    if(s.phase!=="camp" || s.rewardClaimed!==false || !Number.isInteger(index) || !s.squad[index]?.hp) return [];
    const member=s.squad[index], cat=catalog(), rng={rng:hash([s.seed,s.depth,"rewards"])};
    if((s.basicLanding || !priorOpening(s.meta)) && s.depth<=2) {
      const source=s.depth===1?"g-dressing":"t-field-notes";
      if(s.basicLanding || s.newUnlocks.includes(source)) {
        const entry=cat.byId[source];
        const detail=s.depth===1?"Two odd attack dice heal 1 extra HP, or 3 extra on a powered face.":"On turn 1, fire without rerolling attack dice to gain 1 supply and 2 guard next turn.";
        return [{id:"equip-"+source,kind:"item",autoEquip:true,source,name:entry.name,detail}];
      }
    }
    const personal={rng:hash([s.seed,s.depth,member.id,"face"])};
    const skill=skillInfo(s,index);
    const choiceRank=s.route.fort?2:1;
    const selectFace=(levels,random=rng)=>{
      const eligible=levels.map((n,i)=>n<3?i+1:0).filter(Boolean);
      return eligible.length?pick(random,eligible):0;
    };
    const vitality={id:"vitality",kind:"health",source:member.id,name:"Increase health",detail:"Gain "+(choiceRank*2)+" max HP and heal that much.",amount:choiceRank*2};
    let first=vitality;
    const type=rewardType(s.route,s.meta,s);
    if(type==="Squad combo"){
      const link=patrolReward(s,s.route);
      first={id:"link",kind:"link",source:link.id,name:link.name,detail:link.text};
    }else if(type==="Skill") {
      const face=selectFace(skill.levels,personal);
      if(face) first={id:"skill",kind:"skill",source:member.id,name:skill.name,detail:"Face "+face+" · "+skillFaceInfo(s,index,face).next,face};
    }else if(type==="Weapon"){
      const die=squad.worn(s,index,"weapon");
      const face=die && selectFace(die.levels,personal);
      if(face) first={id:"weapon",kind:"weapon",source:die.source,name:cat.byId[die.source].name,detail:"Roll "+face+" for +"+[0,2,5,10][die.levels[face-1]+1]+" bonus attack.",die:die.id,face};
    }else if(type==="Equipment"){
      const unlocked=available(s.meta,cat.gear);
      const unowned=unlocked.filter(e=>!s.bag.some(d=>d.source===e.id));
      const entry=pick(rng,unowned.length?unowned:unlocked);
      first={id:"kit",kind:"item",source:entry.id,name:entry.name,detail:entry.description};
    }
    if(s.route.fort) {
      const links=linkRules.filter(l=>!s.links.includes(l.id));
      if(links.length){
        const l=pick(rng,links);
        return [first,{id:"link",kind:"link",source:l.id,name:l.name,detail:l.text}];
      }
    }
    const wounded=s.squad.filter(a=>a.hp>0 && a.hp<a.maxHp);
    if(wounded.length && (s.step===2 || s.step===5))
      return [first,{id:"heal",kind:"heal",source:"g-dressing",name:"Treat squad",detail:"Heal each survivor by up to 5 HP."}];
    const numbers=s.bag.filter(d=>d.type==="field" && d.levels.some(n=>n<3));
    if(numbers.length){
      const die=pick(rng,numbers),face=selectFace(die.levels),level=die.levels[face-1]+1;
      return [first,{id:"attack",kind:"attack",die:die.id,name:"Attack die",face,detail:"Roll "+face+" on this die for +"+[0,2,5,10][level]+" bonus attack."}];
    }
    return [first,{id:"supply",kind:"supply",name:"Spare supply",detail:"+4 supply to spend at a shop."}];
  }
  function claimReward(s,id,index=s.actor){
    const card=rewards(s,index).find(choice=>choice.id===id);
    if(!card) return false;
    const member=s.squad[index];
    if(card.kind==="skill" && !engraveSkill(s,index,card.face)) return false;
    if(card.kind==="attack" || card.kind==="weapon") s.bag.find(d=>d.id===card.die).levels[card.face-1]++;
    if(card.kind==="health"){ member.hp+=card.amount; member.maxHp+=card.amount; }
    if(card.kind==="item") {
      const die=addDie(s,catalog().byId[card.source].kind==="tactic"?"tactic":"supply",card.source);
      if(card.autoEquip) squad.assign(member,die);
    }
    if(card.kind==="link"){
      s.links.push(card.source);
      s.offers=s.offers.filter(offer=>offer.kind!=="link" || offer.source!==card.source);
    }
    if(card.kind==="heal") healAll(s,5);
    if(card.kind==="supply") s.coins+=4;
    s.rewardClaimed=true;
    s.last.reward={recipient:card.autoEquip || ["skill","weapon","health"].includes(card.kind)?member.id:null,name:card.name,detail:card.detail,kind:card.kind,source:card.source || "",face:card.face || 0};
    return true;
  }
  function recoveredWeapon(s) {
    if(s.phase!=="camp" || s.depth!==1 || !s.enemy?.beachGroups || !s.rewardClaimed ||
       s.last?.reward?.source!=="g-dressing" || s.last.recoveredWeapon || s.last.salvagedWeapon) return null;
    const weapons=s.bag.filter(d=>d.type==="weapon");
    if(weapons.length!==1) return null;
    return weapons[0].source==="w-garand"?"w-carbine":"w-garand";
  }
  function makeOffers(s) {
    const cat=catalog(), offers=[];
    const stock=available(s.meta,[...cat.weapons,...cat.tactics,...cat.gear]);
    const owned=new Set(s.bag.map(d=>d.source));
    const candidates=stock.filter(e=>!owned.has(e.id));
    const pool=shuffle(s,candidates.length?candidates:stock);
    const a=pool[0];
    // The second slot always changes type: two chances to find a new direction.
    const b=pool.find(e=>e.kind!==a?.kind);
    for(const e of [a,b].filter(Boolean)) {
      const cost=3+Math.min(3,e.tier||0);
      offers.push({id:"die-"+e.id,kind:"die",source:e.id,name:e.name,cost,
        text:e.description || e.text});
    }
    const recruits=availableCharacters(s.meta).filter(c=>!s.squad.some(a=>a.hp>0 && a.id===c.id));
    const active=s.squad.filter(a=>a.hp>0);
    const link=pick(s,linkRules.filter(l=>!s.links.includes(l.id)));
    if(active.length<5 && recruits.length) {
      const e=pick(s,recruits);
      offers.push({id:"recruit-"+e.id,kind:"recruit",source:e.id,name:e.name,
        text:e.description || e.text,cost:8+active.length*4});
    } else if(link) {
      offers.push({id:"link-"+link.id,kind:"link",source:link.id,name:link.name,text:link.text,cost:5});
    }
    return offers;
  }
  function capture(s) {
    const r=s.route, previousMeta=mergeMeta(s.meta);
    s.history.push({id:r.id,sector:s.sector,step:r.step,lane:r.lane,terrain:r.terrain,name:r.name,fort:r.fort});
    s.step++; s.depth++; s.meta={...previousMeta,best:Math.max(previousMeta.best,s.depth)};
    s.newUnlocks=catalogEntries().filter(e=>!isUnlocked(previousMeta,e) && isUnlocked(s.meta,e)).map(e=>e.id);
    let gain=r.reward;
    if(r.terrain==="depot" && s.turn>0 && s.turn<=2) gain+=3;
    if(r.terrain==="village") healAll(s,2);
    s.coins+=gain;
    if(s.last) s.last.captureReward=gain;
    s.phase="camp"; s.rewardClaimed=false;
    s.offers=hasShop(s)?makeOffers(s):[]; s.orders=0;
  }
  function commit(s) {
    const out=preview(s), actor=s.squad[s.actor], target=s.squad[s.enemy.target];
    const enemyBefore=s.enemy.hp, targetBefore=target.hp;
    // Recovery occurs before incoming damage, so a recovered soldier can still fall.
    const appliedHeal=Math.min(actor.maxHp-actor.hp,out.heal);
    actor.hp+=appliedHeal;
    target.hp=Math.max(0,target.hp-out.hurt);
    s.enemy.hp=Math.max(0,s.enemy.hp-out.attack);
    s.coins=Math.max(0,s.coins+out.coins);
    s.previous=s.hand.map(d=>d.value); s.lastAttack=out.attack;
    s.nextOrders=Math.max(0,out.nextOrders); s.carryGuard=Math.max(0,out.carryGuard);
    if(out.objective) s.objective.progress=out.objective.progress;
    const casualties=[...(s.last?.casualties || [])];
    if(targetBefore>0 && target.hp===0) casualties.push(target.id);
    s.last={...out,casualties,exchangeId:s.sector+"/"+s.step+"/"+s.turn,appliedHeal,enemyBefore,enemyAfter:s.enemy.hp,targetBefore,targetAfter:target.hp,
      capturedBy:out.objective?.complete?"objective":(s.enemy.hp===0?"attack":null),
      turn:s.turn,routeName:s.route.name};
    const survivor=s.squad.findIndex(a=>a.hp>0);
    if(survivor<0) s.last.capturedBy=null;
    if(s.battleFlowVersion===1) {
      s.last.actorIndex=s.actor;
      s.last.lineBefore=battleLine(s,enemyBefore); s.last.lineAfter=battleLine(s);
      if(!actor.hp && survivor>=0) s.actor=survivor;
      s.battleStep="result";
      s.battleOutcome=survivor<0?"defeat":s.last.capturedBy?"secured":"continue";
      s.orders=0;
    } else if(survivor<0) s.phase="over";
    else if(s.last.capturedBy) {
      if(!actor.hp) s.actor=survivor;
      capture(s);
    } else startClash(s);
    return true;
  }
  function chooseEvent(s,id) {
    if(s.phase!=="event") return false;
    const option=s.objective.choices.find(o=>o.id===id);
    if(!option || (option.cost||0)>s.coins) return false;
    const hp=s.squad.reduce((total,u)=>total+u.hp,0), orders=s.openingOrders;
    const supply=(option.reward||0)-(option.cost||0);
    s.coins+=supply;
    if(option.heal) healAll(s,option.heal);
    s.openingOrders=Math.min(3,s.openingOrders+(option.orders||0));
    s.last={event:option.name,routeName:s.route.name,effects:[],capturedBy:"event",
      stopResult:{supply,hp:s.squad.reduce((total,u)=>total+u.hp,0)-hp,orders:s.openingOrders-orders}};
    capture(s);
    return true;
  }
  function recruitWeapon(id) {
    // Each class arrives with a basic weapon that suits its existing class rule.
    const weapons={
      "char-ortiz":"w-carbine", "char-pike":"w-sten", "char-wynn":"w-carbine",
      "char-reed":"w-webley", "char-north":"w-webley", "char-ash":"w-sten",
      "char-rook":"w-carbine", "char-graves":"w-sten", "char-chen":"w-webley",
      "char-basri":"w-carbine", "char-draper":"w-sten"
    };
    return weapons[id]||"w-garand";
  }
  function buy(s,id) {
    const i=s.offers.findIndex(e=>e.id===id), offer=s.offers[i];
    if(!offer || s.coins<offer.cost) return false;
    const cat=catalog(), entry=cat.byId[offer.source];
    if(offer.kind!=="link" && (!entry || !isUnlocked(s.meta,entry))) return false;
    if(offer.kind==="die") {
      const type=cat.weapons.includes(entry)?"weapon":cat.tactics.includes(entry)?"tactic":"supply";
      addDie(s,type,entry.id);
    } else if(offer.kind==="link") {
      if(s.links.includes(offer.source)) return false;
      s.links.push(offer.source);
    } else if(offer.kind==="recruit") {
      const empty=s.squad.findIndex(a=>a.hp===0);
      if(empty===-1 && s.squad.length>=squad.limit) return false;
      const member=soldier(offer.source,recruitWeapon(offer.source));
      squad.assign(member,addDie(s,"weapon",member.weapon));
      if(empty===-1) s.squad.push(member); else s.squad[empty]=member;
    } else return false;
    s.coins-=offer.cost; s.offers.splice(i,1); return true;
  }
  function upgradeCost(s,id,face) {
    const d=s.bag.find(d=>d.id===id);
    if(!d || !Number.isInteger(face) || face<1 || face>6 || d.levels[face-1]>=3) return Infinity;
    const base=[3,5,8][d.levels[face-1]];
    return catalog().forgeCost?.(base,d,face,loadout(s)) ?? base;
  }
  function upgrade(s,id,face) {
    const cost=upgradeCost(s,id,face);
    if(cost>s.coins) return false;
    s.coins-=cost; s.bag.find(d=>d.id===id).levels[face-1]++;
    return true;
  }
  function restCost() { return 4; }
  function leave(s) {
    if(s.rewardClaimed===false) return false;
    delete s.rewardClaimed;
    if(s.step===sectorLength) { s.sector++; s.step=0; }
    s.phase="route"; s.route=null; s.objective=null; s.enemy=null; s.hand=[];
    updateMapCombat(s);
    s.offers=[]; s.routes=nextRoutes(s);
    return true;
  }
  function act(s,a) {
    if(!a || typeof a!=="object") return false;
    if(a.type==="enter") return enter(s,a.id);
    if(a.type==="event") return chooseEvent(s,a.id);
    if(a.type==="train"){
      const cost=skillCost(s,a.index,a.face);
      if(!hasShop(s) || cost>s.coins || !engraveSkill(s,a.index,a.face))return false;
      s.coins-=cost;
      return true;
    }
    if(a.type==="outfit"){
      if(!canOutfit(s,a.index,a.id))return false;
      squad.assign(s.squad[a.index],s.bag.find(d=>d.id===a.id));return true;
    }
    if(a.type==="actor") {
      if(!["camp","battle","route"].includes(s.phase) || !Number.isInteger(a.index) || !(s.squad[a.index]?.hp>0)) return false;
      if(s.phase==="battle" && (s.battleStep==="result" || s.gearActor!==undefined)) return false;
      s.actor=a.index; return true;
    }
    if(s.phase==="battle") {
      if(s.battleFlowVersion===1 && s.battleStep!=="aim") {
        if(a.type==="roll-gear" && (s.battleStep==="ready" || s.battleOutcome==="continue")) {
          if(a.index!==undefined){
            if(!Number.isInteger(a.index) || !(s.squad[a.index]?.hp>0))return false;
            s.actor=a.index;
          }
          rollGear(s); return true;
        }
        if(s.battleStep==="gear"){
          if(a.type==="issue")return issue(s,a.kind);
          if(a.type!=="roll-attack")return false;
          rollNumbers(s); rollEnemy(s); s.battleStep="aim";
          return true;
        }
        if(a.type==="claim-position" && s.battleOutcome==="secured") capture(s);
        else if(a.type==="end-battle" && s.battleOutcome==="defeat") s.phase="over";
        else return false;
        delete s.battleStep; delete s.battleOutcome; delete s.gearActor;
        return true;
      }
      if(a.type==="hold") {
        const die=s.hand.find(d=>d.id===a.id);
        if(!die) return false;
        die.held=!die.held; return true;
      }
      if(a.type==="reroll") return reroll(s);
      if(a.type==="issue") return issue(s,a.kind);
      if(a.type==="equip") return equip(s,(s.kitRoll || s.hand).find(d=>d.id===a.id));
      if(a.type==="commit") return commit(s);
    }
    if(s.phase==="camp") {
      if(a.type==="salvage-weapon") {
        const source=recoveredWeapon(s);
        if(!source || a.id!==source)return false;
        s.last.salvagedWeapon=source;
        s.coins+=3;
        return true;
      }
      if(a.type==="recover-weapon") {
        const source=recoveredWeapon(s);
        if(!source || source!==a.id) return false;
        addDie(s,"weapon",source);
        s.last.recoveredWeapon=source;
        return true;
      }
      if(a.type==="reward") return claimReward(s,a.id,a.index);
      if(a.type==="leave") return leave(s);
      if(!hasShop(s)) return false;
      if(a.type==="stow" && s.squad.some((u,i)=>u.hp>0 && Object.keys(slots).some(t=>squad.worn(s,i,t)?.id===a.id))) return false;
      if(["copyDie","stow","restoreDie"].includes(a.type)) return bagActions().action(s,a,catalog());
      if(a.type==="buy") return buy(s,a.id);
      if(a.type==="upgrade") return upgrade(s,a.id,a.face);
      if(a.type==="rest") {
        const cost=restCost(s);
        if(s.coins<cost || !s.squad.some(c=>c.hp>0 && c.hp<c.maxHp)) return false;
        s.coins-=cost; healAll(s,5); return true;
      }
    }
    return false;
  }
  function validHistory(s) {
    // Older saves retain only the last 120 tiles. Both formats end at the current depth.
    if(s.history.length!==s.depth && s.history.length!==Math.min(120,s.depth)) return false;
    const offset=s.depth-s.history.length;
    return s.history.every((h,i)=>{
      const rank=offset+i, step=rank%sectorLength+1, sector=Math.floor(rank/sectorLength)+1;
      return h && h.step===step && h.sector===sector && Number.isInteger(h.lane) && h.lane>=0 && h.lane<=2 &&
        h.id===[sector,step,h.lane].join(".") && terrains.includes(h.terrain) && typeof h.name==="string" &&
        h.fort===(step===sectorLength) && (!h.fort || h.lane===1) &&
        (!i || Math.abs(h.lane-s.history[i-1].lane)<=1);
    });
  }
  function validObjective(o,expected,previewOnly) {
    if(!expected || !o) return o===expected;
    if(o.kind!==expected.kind || o.id!==expected.id || typeof o.name!=="string" || typeof o.text!=="string") return false;
    if(o.kind==="objective") return o.goal===expected.goal && typeof o.unit==="string" &&
      Number.isInteger(o.progress) && o.progress>=0 && o.progress<=(previewOnly?0:o.goal);
    if(o.kind!=="event" || !Array.isArray(o.choices) || o.choices.length!==expected.choices.length ||
       new Set(o.choices.map(c=>c?.id)).size!==o.choices.length) return false;
    // Incoming JSON can use the published choices and prices only. Invalid resources
    // in a backup would otherwise be applied before the next normal save.
    return o.choices.every(choice=>{
      const ref=expected.choices.find(c=>c.id===choice?.id);
      return ref && typeof choice.name==="string" && typeof choice.text==="string" &&
        ["cost","reward","heal","orders"].every(k=>choice[k]===ref[k]);
    });
  }
  function validate(s) {
    try {
      const c=catalog();
      const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x) && x>=min && x<=max;
      const phases=["route","battle","camp","over","event"];
      if(!s || s.version!==version || !phases.includes(s.phase) || !int(s.rng,0,4294967295) ||
        !int(s.sector,1) || !int(s.step,0,6) || !int(s.depth) || !int(s.coins) ||
        (s.battleFlowVersion!==undefined && s.battleFlowVersion!==1) ||
        (s.combatVersion!==undefined && s.combatVersion!==2) ||
        (s.basicLanding!==undefined && typeof s.basicLanding!=="boolean") ||
        (s.meta.legacyOpening!==undefined && typeof s.meta.legacyOpening!=="boolean") ||
        (s.meta.v5Best!==undefined && !int(s.meta.v5Best,0,Math.min(36,s.meta.best))) ||
        !int(s.meta.best,s.depth) || (s.meta.legacyBest!==undefined && !int(s.meta.legacyBest,0,Math.min(12,s.meta.best))) || !Array.isArray(s.history) || !Array.isArray(s.routes) ||
        !Array.isArray(s.offers) || !Array.isArray(s.links) || !Array.isArray(s.hand) ||
        !Array.isArray(s.previous) || !Array.isArray(s.newUnlocks) || !int(s.actor,0,s.squad.length-1) ||
        s.squad.length<1 || s.squad.length>squad.limit || !int(s.serial,5) || !int(s.orders,0,5)) return false;
      if(s.depth!==(s.sector-1)*sectorLength+s.step || !s.previous.every(v=>int(v,1,6)) ||
        !["nextOrders","carryGuard","openingOrders","openingBonus","rerolls","equips","turn"].every(k=>int(s[k]))) return false;
      if(typeof s.seed!=="string" && !Number.isFinite(s.seed)) return false;
      if(!validHistory(s)) return false;
      const destination=s.phase==="camp"?s.step:s.step+1;
      const tiles=routesAt(s,s.sector,destination);
      function validRoute(r) {
        const tile=tiles.find(t=>t.id===r?.id);
        return Boolean(tile && r.sector===s.sector && r.step===destination && r.lane===tile.lane &&
          r.terrain===tile.terrain && r.fort===tile.fort && typeof r.name==="string" &&
          int(r.risk,1,3) && int(r.reward) && validObjective(r.objective,tile.objective,true) &&
          (!r.rival || (r.rival.id===tile.rival?.id && typeof r.rival.name==="string" && typeof r.rival.text==="string")));
      }
      if(!s.routes.length || !s.routes.every(validRoute) || new Set(s.routes.map(r=>r.id)).size!==s.routes.length) return false;
      if(s.phase==="route") {
        if(s.route!==null || s.objective!==null || s.enemy!==null || s.hand.length) return false;
      } else {
        if(!validRoute(s.route) || !s.routes.some(r=>r.id===s.route.id) ||
          !validObjective(s.objective,s.route.objective,false)) return false;
        if(s.phase==="camp" && s.history.at(-1)?.id!==s.route.id) return false;
        const quiet=s.objective?.kind==="event";
        if(quiet && (s.enemy!==null || !["event","camp"].includes(s.phase))) return false;
        if(s.phase==="event" && (!quiet || s.hand.length)) return false;
      }
      if(s.rewardClaimed!==undefined && (typeof s.rewardClaimed!=="boolean" || s.phase!=="camp" || !s.last)) return false;
      if(!s.offers.every(o=>o && typeof o.id==="string" && int(o.cost) && (
        (o.kind==="die" && ["weapon","gear","tactic"].includes(c.byId[o.source]?.kind)) ||
        (o.kind==="recruit" && c.byId[o.source]?.kind==="character") ||
        (o.kind==="link" && linkRules.some(l=>l.id===o.source))))) return false;
      if(!s.squad.every(a=>c.characters.some(e=>e.id===a.id) && int(a.maxHp,1) && int(a.hp,0,a.maxHp) &&
        c.weapons.some(e=>e.id===a.weapon) && (!a.gear || c.gear.some(e=>e.id===a.gear)) &&
        (!a.tactic || c.tactics.some(e=>e.id===a.tactic)))) return false;
      const living=s.squad.filter(a=>a.hp>0);
      const staged=s.phase==="battle" && s.battleFlowVersion===1;
      const awaitingRoll=staged && s.battleStep==="ready", awaitingAttack=staged && s.battleStep==="gear";
      const resolved=staged && s.battleStep==="result";
      if(staged) {
        if(!["ready","gear","aim","result"].includes(s.battleStep) || (!resolved && s.battleOutcome!==null)) return false;
        if(awaitingRoll && (s.turn!==0 || s.last!==null || s.orders!==0 || s.hand.length || s.kitRoll?.length || s.enemy.hp!==s.enemy.maxHp)) return false;
        if(awaitingAttack && (s.gearActor!==s.actor || s.rerolls!==0))return false;
        if(!awaitingRoll && s.turn<1) return false;
        if(resolved) {
          const receipt=s.last;
          const complete=s.objective?.kind==="objective" && s.objective.progress===s.objective.goal;
          const captureBy=!living.length?null:complete?"objective":s.enemy.hp===0?"attack":null;
          const outcome=!living.length?"defeat":captureBy?"secured":"continue";
          if(s.battleOutcome!==outcome || s.orders!==0 || receipt?.turn!==s.turn || receipt.capturedBy!==captureBy ||
            receipt.exchangeId!==[s.sector,s.step,s.turn].join("/") || receipt.enemyAfter!==s.enemy.hp ||
            !int(receipt.enemyBefore,1,s.enemy.maxHp) || !int(receipt.attack) ||
            receipt.enemyAfter!==Math.max(0,receipt.enemyBefore-receipt.attack) ||
            !int(receipt.actorIndex,0,s.squad.length-1) || receipt.targetIndex!==s.enemy.target ||
            receipt.targetAfter!==s.squad[s.enemy.target]?.hp || !int(receipt.targetBefore,1,s.squad[s.enemy.target].maxHp) ||
            !int(receipt.hurt) || !int(receipt.appliedHeal) ||
            receipt.targetAfter!==Math.max(0,receipt.targetBefore+(receipt.actorIndex===receipt.targetIndex?receipt.appliedHeal:0)-receipt.hurt) ||
            !Array.isArray(receipt.enemyRoll) || receipt.enemyRoll.length!==s.enemy.dice.length ||
            !receipt.enemyRoll.every((d,i)=>d===s.enemy.dice[i])) return false;
        }
      } else if(s.battleStep!==undefined || s.battleOutcome!==undefined) return false;
      if(s.gearActor!==undefined && (!staged || awaitingRoll || !int(s.gearActor,0,s.squad.length-1) ||
         s.gearActor!==(resolved?s.last.actorIndex:s.actor) || !Array.isArray(s.kitRoll) ||
         !Array.isArray(s.skillRolls) || !Array.isArray(s.wornRolls)))return false;
      const defeated=s.phase==="over" || (resolved && s.battleOutcome==="defeat");
      if(new Set(living.map(a=>a.id)).size!==living.length || defeated!==(living.length===0) ||
        (!defeated && s.squad[s.actor].hp<=0)) return false;
      if(s.reserve!==undefined && !Array.isArray(s.reserve)) return false;
      if(s.last?.casualties!==undefined && (!Array.isArray(s.last.casualties) || s.last.casualties.length>squad.limit ||
        !s.last.casualties.every(id=>c.byId[id]?.kind==="character")))return false;
      if(s.last && (!Array.isArray(s.last.effects) || !s.last.effects.every(e=>e && typeof e.name==="string" && typeof e.text==="string"))) return false;
      const sources={weapon:c.weapons,supply:c.gear,tactic:c.tactics};
      const allDice=[...s.bag,...(s.reserve||[])];
      if(!Array.isArray(s.bag) || s.bag.length<5 || !allDice.every(d=>/^d[1-9][0-9]*$/.test(d.id) && Number(d.id.slice(1))<=s.serial &&
        ((d.type==="field" && d.source===null) || sources[d.type]?.some(e=>e.id===d.source)) &&
        d.levels.length===6 && d.levels.every(v=>int(v,0,3)))) return false;
      const wornIds=new Set();
      for(const u of s.squad){
        if(u.skill!==undefined && (!u.skill || !Array.isArray(u.skill.levels) || u.skill.levels.length!==6 ||
           !u.skill.levels.every(n=>int(n,0,3)) || !u.skill.levels.some(n=>n>0)))return false;
        if(u.worn!==undefined){
          if(!u.worn || typeof u.worn!=="object" || Array.isArray(u.worn))return false;
          for(const [kind,id] of Object.entries(u.worn)){
            if(!slots[kind] || !allDice.some(d=>d.id===id && d.source===u[slots[kind]] && d.type===kind))return false;
            if(u.hp>0){if(wornIds.has(id))return false;wornIds.add(id);}
          }
        }
      }
      if(s.phase==="battle" && s.skillRolls!==undefined && (!Array.isArray(s.skillRolls) ||
         s.skillRolls.length!==s.squad.length || !s.skillRolls.every(v=>int(v,0,6))))return false;
      if(s.phase==="battle" && s.wornRolls!==undefined && (!Array.isArray(s.wornRolls) ||
         new Set(s.wornRolls.map(h=>h.id)).size!==s.wornRolls.length || !s.wornRolls.every(h=>slots[h.type] && int(h.value,1,6) &&
         s.bag.some(d=>d.id===h.id && d.source===h.source && d.type===h.type && d.levels[h.value-1]===h.level))))return false;
      if(new Set(allDice.map(d=>d.id)).size!==allDice.length || !s.links.every(id=>linkRules.some(l=>l.id===id))) return false;
      if(s.phase==="battle") {
        if(!s.enemy || !int(s.enemy.maxHp,1) || !int(s.enemy.hp,resolved?0:1,s.enemy.maxHp) ||
          !int(s.enemy.target,0,s.squad.length-1) || (!resolved && !s.squad[s.enemy.target].hp) ||
          !Array.isArray(s.enemy.dice) || !s.enemy.dice.every(n=>int(n,1,6))) return false;
        const lastLine=battleLine(s,resolved?s.last.enemyBefore:s.enemy.hp);
        const minDice=lastLine?.index===1?1:2;
        const beforeNumbers=awaitingRoll || awaitingAttack;
        if(beforeNumbers?s.enemy.dice.length!==0:!int(s.enemy.dice.length,minDice,3)) return false;
        if(s.hand.length!==(beforeNumbers?0:5) || new Set(s.hand.map(h=>h.id)).size!==s.hand.length ||
          !s.hand.every(h=>int(h.value,1,6) && typeof h.held==="boolean" && typeof h.kept==="boolean" &&
          s.bag.some(d=>d.id===h.id && d.source===h.source && d.type===h.type && d.levels[h.value-1]===h.level))) return false;
      }
      if(s.phase==="battle" && s.kitRoll!==undefined && (!Array.isArray(s.kitRoll) ||
      !s.hand.every(d=>d.type==="field") || new Set(s.kitRoll.map(d=>d.type)).size!==s.kitRoll.length ||
      !s.kitRoll.every(h=>slots[h.type] && int(h.value,1,6) && s.bag.some(d=>d.id===h.id && d.source===h.source && d.type===h.type && d.levels[h.value-1]===h.level))))return false;
      if(s.gearActor!==undefined) {
        if(!s.kitRoll.some(d=>d.type==="weapon") ||
          s.kitRoll.some(h=>s.squad.some((u,i)=>u.hp>0 && i!==s.gearActor && u.worn?.[h.type]===h.id)) ||
          s.wornRolls.some(h=>s.kitRoll.some(k=>k.id===h.id)))return false;
        if(!resolved && Object.keys(squad.slots).some(type=>Boolean(gearPool(s,type).length)!==s.kitRoll.some(d=>d.type===type)))return false;
      }
    if(s.phase==="over" && (!s.enemy || !int(s.enemy.hp,0,s.enemy.maxHp) || !int(s.enemy.maxHp,1) ||
        !s.last || s.last.capturedBy!==null || s.last.targetAfter!==0)) return false;
      return true;
    } catch { return false; }
  }
  return {supportAttack,mergeMeta,isUnlocked,featureUnlocked,runFeatureUnlocked,adoptBattleFlow,recruitWeapon,recoveredWeapon,squadLimit:squad.limit,skillInfo,skillFaceInfo,skillCost,canOutfit,equippedRolls,gearPool,itemRollStats,assist,shopStep,hasShop,patrolReward,rewardType,rewards,version,sectorLength,weaponMatchAttack,defenderHealth,battleLine,diePoints,links:linkRules.map(({id,name,text})=>({id,name,text})),terrain,newRun,availableCharacters,availableWeapons,act,preview,
    event:chooseEvent,validate,upgradeCost,restCost,routesAt,pattern,canEquip,canIssue};
});
