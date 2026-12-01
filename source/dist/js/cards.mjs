import { RULES as R, ROLES, KIT_CARDS, seeded, coords, distance } from './content.mjs';
import { commission, closeEncounter, nextWave } from './expedition.mjs';
import { retreat, dispatch, endTurn, preview, order, ready, friends, unitAt, enlist, takeSatchel } from './engine.mjs';

// Three drawn cards and one reusable field order fit above the home indicator.
export const HAND_SIZE = 3;
export const FIELD_CARDS = {
  field:{name:'Field order',kind:'Standing',icon:'route',verb:'Move / fire',text:'Once per soldier each turn. Tap a lit tile to move or a ringed enemy to fire.',type:'field'},
  smoke:{name:'Smoke pot',kind:'Equipment',icon:'smoke',verb:'Block sight',text:'Choose a tile within 3. Smoke blocks fire in a cross for this phase.',type:'smoke'},
  stores:{name:'Spare smoke',kind:'Equipment',icon:'smoke',verb:'One charge',text:'Place a smoke cross within 3 for 1 AP. This extra canister is spent for the operation.',type:'smoke'},
  pin:{name:'Pin fire',kind:'Order',icon:'shield',verb:'Stop a foe',text:'Choose a visible enemy. Deal 1 and cancel its next order. Ends actions.',type:'pin'},
  volley:{name:'Aimed shot',kind:'Order',icon:'target',verb:'+1 damage',text:'Choose an enemy in range. Fire with +1 damage, or +2 against a pinned foe. Ends actions.',type:'shoot'},
  rush:{name:'Quick march',kind:'Order',icon:'boot',verb:'+2 reach',text:'Choose a reachable tile. Move two tiles farther for 1 AP. Landing in smoke costs 0 AP.',type:'move'},
  dressing:{name:'Dressing',kind:'Equipment',icon:'medical',verb:'Restore 2',text:'Choose this soldier or an adjacent wounded ally to restore 2 HP.',type:'aid'},
  spot:{name:'Spotter lens',kind:'Equipment',icon:'binoculars',verb:'Mark a foe',text:'Mark a defender within 5. Another soldier’s next shot gains 1 damage.',type:'mark'},
  snapfire:{name:'Snap shot',kind:'Order',icon:'bolt',verb:'Fire for 1',text:'Fire for 1 AP. Keep any remaining action.',type:'shoot'},
  brace:{name:'Dig in',kind:'Order',icon:'shield',verb:'Block 2',text:'Choose a squad member. Absorb 2 damage from their next hit this phase. Costs 1 AP from that soldier.',type:'brace'},
  rally:{name:'Rally',kind:'Order',icon:'medal',verb:'Gain 1 AP',text:'Choose a standing ally below 2 AP. Restore 1 AP. Free to play.',type:'rally'}
};
export const FIND_CARD = KIT_CARDS;
const recruitKey = id => 'person-'+id;
const isPerson = key => key.startsWith('person-');
function shuffled(cards, seed) {
  const a=cards.slice(), rand=seeded(seed);
  for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
  return a;
}
export function cardInfo(s,key) {
  if(!isPerson(key)) return FIELD_CARDS[key];
  const soldier=s.battle?.cards?.reserves.find(u=>recruitKey(u.id)===key);
  if(!soldier) return null;
  return {name:soldier.name,kind:'Personnel',icon:ROLES[soldier.role].icon,role:soldier.role,verb:'Deploy · free',type:'deploy',
    text:'Place '+soldier.name+' on the back row or near your squad in the friendly half. Arrives with '+((s.career?.flags.length||0)>=2?2:1)+' AP. Free to play.'};
}
export function refill(cards, size=HAND_SIZE) {
  while(cards.hand.length<size){
    if(!cards.draw.length){
      if(!cards.discard.length)break;
      cards.draw=shuffled(cards.discard,cards.seed + ++cards.cycle * 7919);
      cards.discard=[];
    }
    cards.hand.push(cards.draw.shift());
  }
}
export function equipDeck(s, reserveSquad=false, extra=false) {
  const b=s.battle;
  if(!b || b.cards)return;
  const squad=friends(b), reserves=reserveSquad?squad.slice(1):[];
  if(reserveSquad)b.units=b.units.filter(u=>!reserves.includes(u));
  if(b.opening && !s.roster.some(u=>u.id==='bell')){
    reserves.push({id:'bell',name:'Bell',role:'scout',side:'ally',hp:R.soldierHealth,ap:1,p:0,smoke:0,aid:0});
  }
  const troops=[...friends(b),...reserves];
  const core=[...(s.run?.cardFinds||[]),...(s.career?.flags.length>=3?['dressing']:[]),'volley','rush','brace','smoke','pin',...((s.gear||[]).map(k=>FIND_CARD[k]))];
  if(troops.some(u=>u.role==='scout'))core.push('spot');
  if(troops.some(u=>u.role==='medic'))core.push('dressing');
  if(troops.some(u=>u.role==='sapper'))core.push('smoke');
  const seed=((s.run?.seed??s.seed) ^ Math.imul(s.serial+7,73471))>>>0;
  const personnel=reserves.map(u=>recruitKey(u.id));
  const opener = b.opening ? ['smoke',FIND_CARD[s.gear?.[0]]||'volley'] : [];
  for(const k of opener){const i=core.indexOf(k);if(i>=0)core.splice(i,1);}
  const draw=shuffled(core,seed);
  const guaranteed=personnel.shift();
  if(guaranteed)draw.unshift(guaranteed,...opener);
  else draw.unshift(...opener);
  draw.splice(Math.min(3,draw.length),0,...personnel);
  if(extra)draw.splice(guaranteed?1:0,0,'stores');
  // A draft reserves a place in the next starting hand. Move the actual copy.
  const packed=reserveSquad && s.run?.nextCard;
  if(packed){
    const index=draw.indexOf(packed);
    if(index>=0){
      draw.splice(index,1);
      const slot=Number(Boolean(guaranteed))+Number(extra);
      draw.splice(slot,0,packed);
      // A paid canister already supplies the complementary half of this opener.
      if(packed==='rush' && !extra && s.gear?.includes('flyingcolumn')){
        const smoke=draw.indexOf('smoke');
        if(smoke>=0)draw.splice(slot+1,0,...draw.splice(smoke,1));
      }
    }
    delete s.run.nextCard;
  }
  b.cards={seed,cycle:0,hand:[],draw,discard:[],reserves};
  refill(b.cards);
}
export function dispatchCards(s, id, extra=false, ids=ready(s).slice(0,R.squadCap).map(u=>u.id), forward=true) {
  commission(s);
  if(s.run.ended)throw Error('Start the next run at camp.');
  dispatch(s,id,extra,ids,forward);
  equipDeck(s,true,extra);
}
export function endCardTurn(s) {
  const before=s.battle;const events=endTurn(s), cards=s.battle?.cards;
  if(!s.battle)closeEncounter(s,before);
  if(cards){
    for(const u of friends(s.battle))delete u.fieldUsed;
    exchangeHand(cards,HAND_SIZE);
    delete cards.kept;
  }
  return events;
}
export function cardPreview(s,actor,key,tile) {
  const b=s.battle,d=b?.cards;
  const fail=why=>({ok:false,why});
  if(!d || (key!=='field' && !d.hand.includes(key)))return fail('That card is outside your hand.');
  if(!Number.isInteger(tile)||tile<0||tile>=64)return fail('Choose a square on the field.');
  const def=cardInfo(s,key),at=unitAt(b,tile);
  if(!def)return fail('Unknown card.');
  const base={ok:true,card:key,unit:actor,target:tile,cost:0,type:def.type};
  if(def.type==='deploy'){
    if(friends(b).length>=R.squadCap || at || (tile>>3)<4 || tile===s.sites[b.id].goal || ['T','~'].includes(s.sites[b.id].terrain[tile]) || (tile<56 && !friends(b).some(u=>distance(tile,u.p)<=2)))return fail('Choose an open back-row square, or deploy within two squares of your squad in the friendly half.');
    return {...base,label:'Deploy '+def.name+' at '+coords(tile),detail:'Arrives with '+((s.career?.flags.length||0)>=2?2:1)+' AP.'};
  }
  if(['rally','brace'].includes(def.type)){
    if(at?.side!=='ally')return fail('Choose a standing squad member.');
    if(def.type==='rally' && at.ap>=R.actionPoints)return fail('Choose a soldier with a spent action.');
    if(def.type==='brace' && (at.ap<1||at.dugIn))return fail('Choose a soldier with 1 AP who can still dig in.');
    return {...base,cost:def.type==='brace'?1:0,unit:at.id,label:def.name+' · '+at.name,detail:def.type==='brace'?'Absorb the next 2 damage this phase.':'Restore 1 AP.'};
  }
  if(key==='field' && b.units.find(u=>u.id===actor)?.fieldUsed)return fail('Field order spent for this soldier. Play a drawn card or switch soldiers.');
  const type=def.type==='field'?(at?.side==='enemy'?'shoot':'move'):def.type;
  return {...preview(s,actor,type,tile,key==='stores'?'smoke':key),card:key};
}
export function hasCardTarget(s,actor,key) {
  const b=s.battle, type=cardInfo(s,key)?.type;
  if(!b || !type)return false;
  const unit=b.units.find(u=>u.id===actor);
  if(type==='smoke')return Boolean(unit && cardPreview(s,actor,key,unit.p).ok);
  const side=['shoot','pin','mark'].includes(type)?'enemy':['brace','rally','aid'].includes(type)?'ally':null;
  if(side)return b.units.some(u=>u.hp && u.side===side && cardPreview(s,actor,key,u.p).ok);
  for(let tile=0;tile<64;tile++)if(cardPreview(s,actor,key,tile).ok)return true;
  return false;
}
export function playCard(s,actor,key,tile) {
  const a=cardPreview(s,actor,key,tile);
  if(!a.ok) throw Error(a.why);
  const b=s.battle,d=b.cards;
  if(key!=='field'){
    d.hand.splice(d.hand.indexOf(key),1);
    if(key===d.kept && !d.hand.includes(key))delete d.kept;
    if(!isPerson(key)&&key!=='stores')d.discard.push(key);
  }
  if(a.type==='deploy'){
    const i=d.reserves.findIndex(u=>recruitKey(u.id)===key), u=d.reserves.splice(i,1)[0];
    if(!s.roster.some(p=>p.id===u.id))enlist(s,u.id);
    u.p=tile;u.ap=(s.career?.flags.length||0)>=2?2:1;b.units.push(u);
    b.last=u.name+' deployed at '+coords(tile)+' with '+u.ap+' AP.';
    const events=[{type:'join',unit:u.id,to:tile,from:tile,text:b.last}];
    if(takeSatchel(s,u,events))b.last+=' Rare satchel secured.';
    b.trail.unshift(b.last);b.trail=b.trail.slice(0,18);
    return events;
  }
  if(a.type==='brace' || a.type==='rally'){
    const u=unitAt(b,tile);
    if(a.type==='brace'){u.dugIn=true;u.ap--;} else u.ap++;
    b.last=a.label+' · '+a.detail;b.trail.unshift(b.last);b.trail=b.trail.slice(0,18);
    return [{type:a.type,unit:u.id,to:tile,from:tile,text:b.last}];
  }
  if(key==='field')b.units.find(u=>u.id===actor).fieldUsed=true;
  const events=order(s,actor,a.type,tile,key==='stores'?'smoke':key);
  if(events[0])events[0].text=FIELD_CARDS[key].name+' · '+a.label;
  if(!s.battle)closeEncounter(s,b);
  return events;
}
export function validateDeck(s) {
  const b=s.battle,c=b?.cards;
  if(!c)return true;
  if(!Array.isArray(c.reserves)||c.reserves.length>R.squadCap||!Number.isInteger(c.seed)||c.seed<0||c.seed>4294967295||!Number.isInteger(c.cycle)||c.cycle<0)return false;
  const people=new Set();
  for(const u of c.reserves){
    const p=s.roster.find(v=>v.id===u?.id);
    if(!u || (!p && !(u.id==='bell' && b.opening && u.role==='scout')) || p && (p.name!==u.name || p.role!==u.role) || u.side!=='ally' || people.has(u.id) || b.units.some(x=>x.id===u.id) || !Number.isInteger(u.hp)||u.hp<1||u.hp>R.soldierHealth || !Number.isInteger(u.smoke)||u.smoke<0||u.smoke>2||!Number.isInteger(u.aid)||u.aid<0||u.aid>1)return false;
    people.add(u.id);
  }
  if(![c.hand,c.draw,c.discard].every(p=>Array.isArray(p)&&p.length<=10000)||c.hand.length>HAND_SIZE)return false;
  if(c.kept!==undefined && (!c.hand.includes(c.kept)||typeof c.kept!=='string'||isPerson(c.kept)))return false;
  const keys=[...c.hand,...c.draw,...c.discard], units=keys.filter(k=>typeof k==='string' && isPerson(k));
  return units.length===people.size && new Set(units).size===people.size && keys.every(k=>typeof k==='string'&&(isPerson(k)?people.has(k.slice(7)):k!=='field'&&Object.hasOwn(FIELD_CARDS,k)));
}

export function withdrawRun(s) {
  const b=s.battle;retreat(s);closeEncounter(s,b);
}
export function dispatchWave(s) {
  if(!s.won||s.battle||s.run.ended||s.run.offer)throw Error('Finish the current draft or run first.');
  const raid=nextWave(s);
  const ids=ready(s).slice(0,R.squadCap).map(u=>u.id);
  if(!ids.length)throw Error('Rest your squad before the next column.');
  dispatch(s,raid.id,false,ids,false,raid);equipDeck(s,true);
}
// Personnel and one explicitly kept card survive the exchange. Prefer unseen cards
// to the outgoing hand. A short deck can still cycle when no other copies remain.
export function exchangeHand(d,size) {
  const kept=[];
  const outgoing=[];
  let saved=false;
  for(const key of d.hand){
    if(isPerson(key))kept.push(key);
    else if(!saved && key===d.kept){kept.push(key);saved=true;}
    else outgoing.push(key);
  }
  d.hand=kept;
  refill(d,size);
  d.discard.push(...outgoing);
  refill(d,size);
}
export function keepCard(s,key) {
  const d=s.battle?.cards;
  if(!d || !d.hand.includes(key) || isPerson(key))throw Error('Choose a drawn order or equipment card to keep.');
  if(d.kept===key)delete d.kept;else d.kept=key;
}
export function canRedraw(s) {
  const d=s.battle?.cards;
  return Boolean(d && !d.redrawn && s.career?.flags.length && d.hand.some((key,i)=>!isPerson(key) && (key!==d.kept || i!==d.hand.indexOf(key))));
}
export function redraw(s) {
  if(!canRedraw(s))throw Error('Redraw is unavailable.');
  const d=s.battle.cards;
  exchangeHand(d,d.hand.length);
  d.redrawn=true;s.battle.last='Signals desk · exchanged unplayed cards.';
}
