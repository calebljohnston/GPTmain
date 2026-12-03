import {supportRoles,specializations,workshop,atFork,issuedGear,pushInfo,pushRoll,togglePush,regionalRecord,trainRegion,officers} from './campaign.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {regions,variants,cards} from './content.mjs';
import {freshHQ,start,practicePosition,spec,intent,orders,legal,setPlan,preview,resolve,buyReason,buy,march,payout,settle,train,capacity} from './rules.mjs';
import {blank,valid,decode,persist,load,saveKey} from './save.mjs';
import {choose,plans} from './playtest.mjs';
function game(seed=77){const d=blank();d.r=start(d.hq,0,seed,'rifle');return d;}
function setup(ids){const r=game().r;r.b.hand=ids;return r;}
function win(r){
  r.b.def=1;
  if(!r.b.plan.length){
    const safe=r.b.hand.findIndex(id=>id!=='rush');
    assert.ok(safe>=0&&setPlan(r,[safe]));
  }
  return resolve(r);
}
test('six opening cards compete for two points and order changes ground gained',()=>{
 const r=game().r;assert.equal(r.b.hand.length,6);assert.equal(new Set(r.b.hand).size,6);
 assert.equal(preview(r,[1,2]).ground,6);assert.equal(preview(r,[2,1]).ground,5);
 assert.equal(legal(r,[1,2,4]),false);assert.equal(preview(r,[5]).spent,2);assert.equal(preview(r,[5]).ground,7);assert.equal(preview(r,[5]).volunteers,-2);
});
test('queued moves can be undone and never consume the draw before resolution',()=>{
 const r=game().r,snapshot=JSON.stringify(r);assert.equal(setPlan(r,[1,1]),false);assert.equal(setPlan(r,[6]),false);assert.equal(setPlan(r,[1,2,3]),false);
 setPlan(r,[3,1]);setPlan(r,[]);assert.equal(JSON.stringify(r),snapshot);
});
test('one point redraws six and saves a third point, a two-point card spends both',()=>{
 const r=setup(['mark','brace','rifle','volley','m1']);r.b.def=50;r.b.defense=50;r.b.target=50;
 const oldHand=[...r.b.hand];setPlan(r,[0]);assert.equal(resolve(r).bank,true);assert.equal(capacity(r),3);
 assert.equal(r.b.hand.length,6);assert.notDeepEqual(r.b.hand,oldHand);
 r.b.hand=['mark','brace','volley','m1'];assert.ok(setPlan(r,[0,1,2]));assert.equal(resolve(r).bank,false);assert.equal(capacity(r),2);
 r.b.hand=['rush','move'];assert.ok(legal(r,[0]));assert.equal(legal(r,[0,1]),false);
});
test('two extra draws produce an eight-card hand which survives saving and holding',()=>{
 const d=game(),r=d.r;
 r.field.mods.mark='radioNet';r.b.hand=['mark','relay'];assert.ok(setPlan(r,[0,1]));
 const p=resolve(r);assert.equal(p.extra,2);assert.equal(r.b.hand.length,8);
 const restored=decode(JSON.stringify(d)).r;
 assert.deepEqual(restored.b.hand,r.b.hand);resolve(restored);assert.deepEqual(restored.b.hand,r.b.hand);
});
test('a prior queued four-point turn restores, then adopts the new budget at the next position',()=>{
 const d=game(),r=d.r;delete r.b.twoOrders;r.b.carried=true;r.b.hand.length=5;
 assert.ok(setPlan(r,[0,1,2,3]));const copy=decode(JSON.stringify(d)).r;
 assert.equal(capacity(copy),4);assert.deepEqual(copy.b.plan,[0,1,2,3]);assert.equal(preview(copy,[]).holding,false);
 win(copy);march(copy);assert.equal(capacity(copy),2);assert.equal(copy.b.hand.length,6);
});
test('holding across opening seeds protects troops, preserves piles and costs time and all progress',()=>{
 for(let seed=1;seed<=120;seed++){
   const d=game(seed),r=d.r,b=r.b,hand=[...b.hand],draw=[...b.draw],discard=[...b.discard];
   b.gear='boots';const p=resolve(r);assert.equal(r.phase,'battle');assert.ok(p.holding);assert.equal(p.ground,0);assert.equal(p.hits,0);
   assert.equal(p.cover,4);assert.equal(p.losses,Math.max(0, intent({...r,b:{...b,turn:1}}).loss-4));
   assert.equal(b.turn,2);assert.equal(capacity(r),3);assert.deepEqual([b.hand,b.draw,b.discard],[hand,draw,discard]);assert.ok(valid(d));
 }
});
test('a squad and its gear remain in play, and gear can be replaced',()=>{
 const r=setup(['sapper','m1','brace']);r.b.def=60;r.b.defense=60;r.b.target=60;
 r.b.carried=true;assert.ok(setPlan(r,[0,1,2]));resolve(r);assert.equal(r.b.squad,'sapper');assert.equal(r.b.gear,'m1');
 r.b.hand=['boots'];setPlan(r,[0]);assert.equal(preview(r).gear,'boots');assert.equal(preview(r).ground,3);
});
test('marking before Volley and playing gear before Double issue changes damage',()=>{
 let r=setup(['mark','volley']);assert.ok(preview(r,[0,1]).hits>preview(r,[1,0]).hits);
 r=setup(['m1','twin']);r.b.carried=true;assert.ok(preview(r,[0,1]).hits>preview(r,[1,0]).hits);
});
test('rare combo payoff needs the trigger and the correct order',()=>{
 const r=setup(['mark','move','rifle','volley']);r.b.gear='atlas';
 assert.equal(preview(r,[0,1]).ground-preview(r,[1,0]).ground,6);
 r.b.gear='colors';assert.equal(preview(r,[2,3]).hits-preview(r,[3,2]).hits,6);
});
test('enemy reply, deadline, and overexertion have distinct outcomes',()=>{
 const r=setup(['brace']);r.troops=1;r.b.turn=r.b.limit;assert.match(preview(r,[0]).defeat,/Time|troops/);
 r.b.def=1;assert.equal(preview(r,[0]).win,true);assert.equal(preview(r,[0]).losses,0);
 r.b.hand=['rush'];r.troops=2;assert.equal(preview(r,[0]).win,false);assert.equal(preview(r,[0]).endTroops,0);
});
test('contracts charge once, raise announced pressure and award the exact card on a win',()=>{
 const r=game().r;win(r);r.supply=20;r.offers=[{kind:'contract',id:'atlas',price:3}];
 assert.equal(buy(r,0),true);assert.equal(buy(r,0),false);march(r);
 const withContract=intent(r).loss;r.contract=null;assert.equal(intent(r).loss,withContract-2);r.contract='atlas';
 r.b.hand=['mark','move'];setPlan(r,[0,1]);win(r);assert.equal(r.contract,null);assert.deepEqual(r.spoils,['atlas']);assert.equal(r.priority,'atlas');march(r);assert.ok(r.b.hand.includes('atlas'));
});
test('clearing a contract without the printed sequence forfeits its gear',()=>{
 const r=game().r;r.contract='colors';win(r);assert.equal(r.contract,null);assert.equal(r.spoils.length,0);assert.match(r.receipts[0],/missed/);
});
test('a contract sequence achieved on an earlier turn survives saving until capture',()=>{
 const d=game(),r=d.r;r.contract='atlas';r.b.hand=['mark','move'];r.b.def=r.b.defense;r.b.ground=0;
 setPlan(r,[0,1]);resolve(r);assert.equal(r.b.contractMet,true);assert.ok(valid(d));win(r);assert.deepEqual(r.spoils,['atlas']);
});
test('shop transactions require funds and allow one deliberate removal per listing',()=>{
 const r=game().r;win(r);assert.equal(r.offers.length,12);const idx=r.offers.findIndex(o=>o.kind==='trim');
 r.supply=2;assert.ok(buyReason(r,idx));assert.equal(buy(r,idx,'move'),false);r.supply=6;
 const length=r.deck.length;assert.equal(buy(r,idx,'strange'),false);assert.equal(buy(r,idx,'move'),true);assert.equal(r.deck.length,length-1);assert.equal(buy(r,idx,'move'),false);assert.equal(r.supply,3);
});
test('headquarters gates training and does not mutate the current battle roster',()=>{
 const h=freshHQ();h.marks=30;assert.equal(train(h,'motor'),false);const r=start(h,0,6);assert.equal(train(h,'reserve'),true);assert.equal(r.max,24);
 h.best=5;assert.equal(train(h,'motor'),true);const m=start(h,0,12,'driver');assert.equal(m.b.squad,'driver');assert.ok(m.deck.includes('halftrack'));assert.ok(!r.deck.includes('halftrack'));
});
test('supplies, deck and field ranks reset while merits and liberated sectors persist',()=>{
 const d=game();for(let i=0;i<10;i++){win(d.r);if(i<9)march(d.r,atFork(d.r)?'hospital':undefined);}
 assert.equal(d.r.phase,'victory');assert.equal(settle(d.hq,d.r),true);assert.equal(settle(d.hq,d.r),false);assert.equal(d.hq.marks,payout(d.r));assert.ok(d.hq.cleared.includes(0));assert.equal(d.hq.runs,1);
 const next=start(d.hq,1,22);assert.equal(next.supply,3);assert.equal(next.won,0);assert.equal(next.sector,1);assert.throws(()=>start(d.hq,3,44));
});
test('five bosses have executable rules and each seeded variation appears',()=>{
 const h=freshHQ();h.cleared=[0,1,2,3];const seen=new Set();
 for(let seed=1;seed<130;seed++){const r=start(h,0,Math.imul(seed,2654435761));seen.add(r.variant);}assert.equal(seen.size,variants.length);
 for(let s=0;s<5;s++){
   const r=start(h,s,123);for(let i=0;i<9;i++){win(r);march(r,atFork(r)?'hospital':undefined);}const b=r.b;assert.equal(b.name,regions[s].boss);assert.ok(b.boss);
   b.hand=['brace','move'];b.ground=5;b.def=b.defense-9;
   if(s===0){b.turn=3;const before=intent(r).loss;b.boss=false;assert.equal(before-intent(r).loss,3);}
   if(s===1){const before=intent(r).retreat;b.boss=false;assert.equal(before-intent(r).retreat,2);}
   if(s===2){const a=preview(r,[]);b.boss=false;const other=preview(r,[]);assert.equal(other.endGround-a.endGround,2);}
   if(s===3){const a=preview(r,[]);b.boss=false;r.route[r.step].terrain='town';assert.equal(a.repair-preview(r,[]).repair,4);}
   if(s===4){b.turn=2;const a=preview(r,[1]);b.boss=false;assert.equal(preview(r,[1]).ground-a.ground,3);}
 }
});
test('every catalog card has a valid effect at every rank',()=>{
 for(const id of Object.keys(cards))for(let level=0;level<4;level++){
   const r=setup([id]);r.rank[id]=level;const a=preview(r,[0]);for(const k of ['hits','ground','cover','endTroops','def','endGround'])assert.ok(Number.isFinite(a[k]),id+' '+k);
 }
});
test('save recovery preserves queued card order, shops, terminal payout and legacy keys',()=>{
 const db=new Map([['foothold.older','untouched']]),storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
 const d=game();setPlan(d.r,[1,2]);let raw=persist(storage,d,null);assert.deepEqual(load(storage).data,d);
 setPlan(d.r,[2,4]);raw=persist(storage,d,raw);assert.throws(()=>persist(storage,d,'stale'));
 db.set(saveKey,'broken');const recovered=load(storage);assert.ok(recovered.recovered);assert.deepEqual(recovered.data.r.b.plan,[1,2]);
 resolve(d.r);assert.ok(decode(JSON.stringify(d)));d.r.phase='defeat';d.r.reason='Recalled';settle(d.hq,d.r);assert.ok(valid(d));assert.equal(db.get('foothold.older'),'untouched');
});
test('matched campaign saves replay identically through each encounter and store',()=>{
 for(let seed=9;seed<16;seed++){
   const d=game(seed*8139);
   while(['shop','battle'].includes(d.r.phase)){
     const r=d.r;
     if(r.phase==='shop'){const idx=r.offers.findIndex(o=>o.kind==='card'&&!buyReason(r,r.offers.indexOf(o)));if(idx!==-1)buy(r,idx);march(r,atFork(r)?'hospital':undefined);}
     else{r.b.plan=choose(r,'adaptive',()=>.51);const before=decode(JSON.stringify(d));assert.ok(before);const pred=preview(r),actual=resolve(r);assert.deepEqual(actual,pred);resolve(before.r);assert.deepEqual(before.r,r);}
   }
   settle(d.hq,d.r);assert.ok(valid(d));
 }
});
test('backup validation rejects unknown IDs and untrusted displayed encounter metadata',()=>{
 const d=game();d.r.b.variant={name:'surprise',note:'invalid'};assert.equal(valid(d),false);d.r.b.variant=null;d.r.b.hand=['invalid'];assert.equal(valid(d),false);
});

test('the fork requires a choice, pays the hospital immediately and never duplicates it on retry',()=>{
 const d=game(),r=d.r;for(let i=0;i<5;i++){win(r);if(i<4)march(r);}
 r.troops=r.max-8;assert.ok(atFork(r));assert.ok(valid(d));assert.equal(march(r),false);
 assert.equal(march(r,'hospital'),true);assert.equal(r.troops,r.max-3);assert.equal(march(r,'hospital'),false);assert.equal(r.b.name,'Field hospital');assert.ok(valid(d));
});
test('the depot really is harder and grants its advertised rank and card only on victory',()=>{
 const d=game(),r=d.r;for(let i=0;i<5;i++){win(r);if(i<4)march(r);}
 const regular=spec(r,5),id=r.field.issue,len=r.deck.length,troops=r.troops;
 march(r,'depot');assert.equal(r.b.def,regular.defense+3);assert.equal(r.b.target,regular.target+2);assert.equal(r.b.base,regular.base+1);assert.equal(r.troops,troops);
 assert.equal(r.deck.length,len);win(r);assert.equal(r.deck.length,len+1);assert.equal(r.rank[id],1);assert.ok(valid(d));march(r);assert.ok(r.b.hand.includes(id));
});
test('rival needs simultaneous effects; the capture or escape persists through the boss',()=>{
 for(let id=0;id<officers.length;id++){
   const caught=game().r,escaped=game().r;
   for(const [r,capture] of [[caught,true],[escaped,false]]){
     r.field.officer=id;r.field.meet=2;for(let i=0;i<2;i++){win(r);march(r);}
     if(capture){
       r.b.hand=['smoke','volley','move','brace'];r.rank.move=3;r.rank.smoke=2;r.rank.volley=3;
       r.b.carried=true;assert.ok(setPlan(r,[0,1,2]));win(r);assert.equal(r.field.status,'captured');
     }else{win(r);assert.equal(r.field.status,'escaped');}
     while(r.step<9){march(r,atFork(r)?'hospital':undefined);if(r.step<9)win(r);}
   }
   if(id===0)assert.equal(intent(escaped).loss-intent(caught).loss,2);
   if(id===1)assert.equal(escaped.b.target-caught.b.target,4);
   if(id===2)assert.equal(escaped.b.def-caught.b.def,6);
 }
});
test('a rival flees on turn two even if the position is still contested',()=>{
 const r=game().r;r.field.meet=2;for(let i=0;i<2;i++){win(r);march(r);}
 resolve(r);assert.equal(r.field.status,'ahead');resolve(r);assert.equal(r.field.status,'escaped');
});
test('a committed roll always matches one published preview, across saves and repeated planning',()=>{
 const rollKinds=new Set();
 for(let seed=1;seed<=100;seed++){
   const d=game(seed),r=d.r;setPlan(r,[2,3]);const risk=pushInfo(r),before=JSON.stringify(r);
   const good=preview(r,r.b.plan,1),bad=preview(r,r.b.plan,-1);assert.equal(JSON.stringify(r),before);
   assert.equal(good.hits-bad.hits,7);togglePush(r);const copy=decode(JSON.stringify(d));assert.ok(copy);const rolled=pushRoll(r);
   togglePush(r);togglePush(r);assert.equal(pushRoll(r),rolled);
   const p=resolve(r),p2=resolve(copy.r);assert.deepEqual(p,p2);const expected=rolled<=risk.odds?good:bad;
   for(const k of ['win','hits','endTroops','def','endGround','defeat','officer'])assert.equal(p[k],expected[k]);
   rollKinds.add(p.chance.success);assert.equal(r.b.push,false);
 }
 assert.equal(rollKinds.size,2);
});
test('a setup changes the displayed odds; editing a plan disarms the wager',()=>{
 const r=setup(['volley','mark']);const solo=pushInfo(r,[0]),withSpotter=pushInfo(r,[1,0]);assert.equal(withSpotter.odds-solo.odds,15);
 setPlan(r,[0]);togglePush(r);setPlan(r,[1,0]);assert.equal(r.b.push,false);
});
test('regional courses use real local achievements, survive defeat, and apply to new runs only',()=>{
 const h=freshHQ();h.marks=90;
 assert.equal(trainRegion(h,0),false);const r=start(h,0,7);for(let i=0;i<3;i++){win(r);march(r);}
 r.phase='defeat';settle(h,r);const wallet=h.marks;assert.equal(regionalRecord(h,0).best,3);assert.ok(trainRegion(h,0));assert.equal(h.marks,wallet-5);
 assert.equal(trainRegion(h,0),false);const trained=start(h,0,3);assert.equal(trained.max,r.max+3);h.cleared.push(0);assert.equal(start(h,1,7).field.level,0);
});
test('a prior-version battle and shop continue with their original rules and no forced fork',()=>{
 const d=game(),r=d.r;delete r.field;delete r.b.push;assert.ok(decode(JSON.stringify(d)));
 for(let i=0;i<10;i++){if(i)assert.ok(march(r));win(r);if(i<9)assert.ok(decode(JSON.stringify(d)));}
 assert.equal(r.phase,'victory');settle(d.hq,r);assert.ok(valid(d));
});

test('matched veteran equipment arrives after the first win and persists between positions for this run',()=>{
 const h=freshHQ();let issued=0;
 for(let seed=1;seed<=100;seed++){
   const r=start(h,0,seed,seed%2?'rifle':'scout'),gear=issuedGear[r.formation];
   assert.equal(r.b.gear,null);win(r);
   if(r.field.issued){issued++;assert.equal(r.rank[gear],2);assert.equal(r.rank[r.formation],1);}
   march(r);assert.equal(r.b.gear,r.field.issued?gear:null);
   win(r);march(r);assert.equal(r.b.gear,r.field.issued?gear:null);
 }
 assert.ok(issued>0&&issued<100);assert.deepEqual(h.ranks,{});
});

test('workshop offers two paths for a card in the deck and only one can be purchased',()=>{
 const d=game(),r=d.r;win(r);const paths=r.offers.map((o,i)=>[o,i]).filter(([o])=>o.kind==='mod');assert.equal(paths.length,2);
 const [[first,i],[second,j]]=paths;assert.equal(first.id,second.id);const invalid=structuredClone(d);delete invalid.r.offers[i].mod;delete invalid.r.offers[i].id;assert.equal(valid(invalid),false);assert.notEqual(first.mod,second.mod);assert.ok(r.deck.includes(first.id));
 r.supply=12;assert.ok(buy(r,i));assert.equal(buy(r,j),false);assert.equal(r.supply,7);assert.ok(valid(d));assert.equal(r.field.mods[first.id],first.mod);
 assert.ok(workshop(r).every(o=>o.id!==first.id));march(r);assert.ok(decode(JSON.stringify(d)));
});
test('every specialization executes its printed condition and effect in the forecast',()=>{
 const examples={follow:[['mark','volley'],'ground',4],screen:[['volley'],'cover',2],leap:[['rifle','move'],'cover',3],guide:[['boots','move'],'ground',2],
  reserve:[['rifle','move','brace'],'bank',1],pivot:[['move','brace'],'hits',4],aid:[['rifle','smoke'],'volunteers',2],slip:[['move','smoke'],'ground',3],
  radioNet:[['mark'],'extra',1],range:[['m1','mark'],'hits',4]};
 for(const [key,[hand,axis,gain]] of Object.entries(examples)){
   const r=setup(hand);r.b.def=r.b.defense=65;r.b.target=65;r.troops=10;r.b.carried=hand.length===3;assert.ok(setPlan(r,hand.map((_,i)=>i)));
   const old=preview(r);r.field.mods[specializations[key].card]=key;const next=preview(r);
   assert.equal(Number(next[axis])-Number(old[axis]),gain,key);assert.ok(next.combos.includes(specializations[key].name));
 }
});

test('swapping a shop card preserves deck size and pays once, and drawing the purchase comes first',()=>{
 const d=game(),r=d.r;win(r);const i=r.offers.findIndex(o=>o.kind==='card'&&o.id!=='scout'),o=r.offers[i];const len=r.deck.length,before=r.supply;
 assert.equal(buy(r,i,undefined,'absent'),false);assert.equal(buy(r,i,undefined,o.id),false);
 assert.ok(buy(r,i,undefined,'scout'));assert.equal(r.deck.length,len);assert.equal(r.deck.includes('scout'),false);
 assert.equal(r.supply,before-o.price);assert.equal(buy(r,i,undefined,'move'),false);assert.ok(valid(d));march(r);assert.ok(r.b.hand.includes(o.id));
});

test('recruitment activates one support role for all copies and releasing its final card ends the assist',()=>{
 const d=game(),r=d.r;win(r);delete r.field.support;assert.ok(decode(JSON.stringify(d)));
 r.supply=30;r.offers=[{kind:'card',id:'scout',price:4},{kind:'card',id:'scout',price:4},{kind:'trim',price:3}];
 assert.ok(buy(r,0));assert.equal(buy(r,0),false);assert.ok(buy(r,1));assert.deepEqual(r.field.support,['scout']);
 assert.ok(buy(r,2,'scout'));assert.deepEqual(r.field.support,['scout']);
 while(r.deck.filter(id=>id==='scout').length>1){r.offers=[{kind:'trim',price:3}];assert.ok(buy(r,0,'scout'));}
 r.offers=[{kind:'card',id:'medic',price:4}];assert.ok(buy(r,0,undefined,'scout'));assert.deepEqual(r.field.support,['medic']);
 assert.ok(valid(d));assert.deepEqual(game().r.field.support,[]);
});
test('a support team assists a different lead once per position, saves the spent assist and refreshes on march',()=>{
 const d=game(),r=d.r;r.field.support=['scout','sapper'];r.b.hand=['move','smoke','scout'];r.b.def=r.b.defense;r.route[0].order.fill('press');
 const before=JSON.stringify(r);setPlan(r,[0,1]);const predicted=preview(r);
 assert.deepEqual(predicted.assists.map(a=>a.id),['scout','sapper']);assert.deepEqual(preview(r).assists,predicted.assists);
 assert.equal(JSON.parse(before).b.helped,undefined);assert.equal(r.b.helped,undefined);assert.ok(!preview(r,[0,2]).assists.some(a=>a.id==='scout'));
 const result=resolve(r);assert.deepEqual(result.assists,predicted.assists);assert.deepEqual(r.b.helped,['scout','sapper']);assert.ok(decode(JSON.stringify(d)));
 if(r.phase==='battle'){r.b.hand=['move','smoke'];assert.deepEqual(preview(r,[0,1]).assists,[]);win(r);}
 march(r);r.b.hand=['move'];assert.ok(preview(r,[0]).assists.some(a=>a.id==='scout'));
});
test('all seven support triggers are executable and Field medics can lead or assist without reviving a lost company',()=>{
 const plansByRole={rifle:['m1','volley'],scout:['move'],sapper:['brace'],medic:['rifle','move'],radio:['volley','brace'],driver:['boots','move'],leader:['rifle','volley']};
 for(const [id,hand] of Object.entries(plansByRole)){
   const r=setup(hand);r.troops=10;r.b.squad=id==='rifle'?'scout':'rifle';r.field.support=[id];setPlan(r,hand.map((_,i)=>i));
   const p=preview(r),role=supportRoles[id];assert.deepEqual(p.assists,[{id,axis:role.axis,amount:role.amount}],id);
   r.b.squad=id;r.b.hand=['move'];assert.deepEqual(preview(r,[0]).assists,[],id);
 }
 const r=setup(['medic','move','brace']);r.troops=10;r.b.carried=true;assert.ok(setPlan(r,[0,1,2]));assert.equal(preview(r).volunteers,2);
 r.b.hand=['rifle','rush'];r.b.carried=true;r.troops=2;r.field.support=['medic'];assert.equal(preview(r,[0,1]).endTroops,0);
});
test('every new field shop lists an affordable-tier or unlocked squad and older unpurchased shops remain loadable',()=>{
 const found=new Set();for(let i=0;i<90;i++){const d=game(i),r=d.r;win(r);const hires=r.offers.filter(o=>o.kind==='card'&&Object.hasOwn(supportRoles,o.id));assert.ok(hires.length);for(const o of hires)found.add(o.id);}
 assert.deepEqual([...found].sort(),['medic','rifle','sapper','scout']);
 const d=game();delete d.r.field.support;win(d.r);assert.ok(decode(JSON.stringify(d)));d.r.field.support=['bogus'];assert.equal(valid(d),false);
});

test('card key covers every playable card and describes cross-card rank bonuses',async()=>{
  const {cardFace,familyOf,cardEffects}=await import('./display.mjs');
  for(const id of Object.keys(cards)){
    assert.ok(['troop','equipment','tactic'].includes(familyOf(id)));
    for(const n of [0,1,2]){
      const [effects,rule]=cardFace(id,{[id]:n});
      assert.ok(rule.length>10);
      assert.ok(Object.values(effects).every(Number.isInteger));
      assert.doesNotMatch(cardEffects(id,{[id]:n}),/undefined|NaN/);
    }
  }
  assert.deepEqual(cardFace('rush',{rush:1})[0],{ground:9,troops:-2});
  assert.match(cardFace('volley',{mark:2})[1],/add 6 hits/);
  assert.match(cardFace('move',{scout:1})[1],/add 2 ground/);
});

test('practice gives a real second turn after holding, moving or focusing fire',()=>{
 const play=(r,names)=>{assert.ok(setPlan(r,names.map(name=>r.b.hand.indexOf(name))));const before=preview(r);const p=resolve(r);assert.deepEqual(p,before);return p;};
 const defend=practicePosition();assert.equal(defend.b.turn,1);assert.equal(defend.b.limit,3);
 assert.equal(play(defend,[]).losses,0);assert.equal(defend.phase,'battle');
 assert.equal(play(defend,['scout','move','smoke']).route,'Ground captured');assert.equal(defend.phase,'shop');
 const attack=practicePosition();const first=play(attack,['mark','volley']);assert.equal(first.def,3);assert.ok(first.losses>0);
 assert.equal(play(attack,['m1']).win,true);assert.equal(attack.phase,'shop');
 const stalled=practicePosition();play(stalled,[]);play(stalled,[]);assert.equal(stalled.phase,'battle');assert.match(play(stalled,[]).defeat,/Time/);
});

test('the side-view sequence separates queued cards, the squad volley, and the enemy reply',()=>{
  const r=practicePosition(),frames=[];
  r.b.plan=['mark','volley'].map(id=>r.b.hand.indexOf(id));
  const p=resolve(r,frames);
  assert.deepEqual(frames.map(f=>[f.kind,f.id,f.hits,f.ground,f.marked]),[
    ['start',null,0,0,false],['card','mark',0,1,true],['card','volley',8,1,false],['formation','rifle',10,1,false]
  ]);
  assert.equal(p.win,false);assert.equal(p.replied,true);
  const other=practicePosition();other.b.carried=true;other.troops=2;other.b.hand=['rush','volley'];other.b.plan=[0,1];
  const stopped=[];assert.ok(resolve(other,stopped).defeat);
  assert.deepEqual(stopped.filter(f=>f.kind==='card').map(f=>f.id),['rush']);
});
test('recording side-view events leaves resolved saves, odds, totals and the next hand identical',()=>{
  for(let seed=1;seed<=60;seed++){
    const r=start(freshHQ(),0,seed),frames=[];
    r.b.carried=true;r.field.support=['scout'];r.b.hand=['m1','move','volley','smoke'];r.b.plan=[0,1,2];r.b.push=true;
    const clone=structuredClone(r),original=resolve(clone),recorded=resolve(r,frames),final=frames.at(-1);
    assert.deepEqual(r,clone);assert.deepEqual(recorded,original);
    assert.deepEqual([final.hits,final.ground,final.cover],[recorded.hits,recorded.ground,recorded.cover]);
    assert.ok(frames.some(x=>x.kind==='assist'));assert.equal(final.kind,'risk');
  }
});

test('a combat defeat records exactly the committed turn, including its roll, and replay cannot spend merits',async()=>{
  const {reviewOutcome,openReview,escapePlan}=await import('./review.mjs');
  for(const legacy of [false,true]){
    const d=game(29),r=d.r;
    r.b.turn=r.b.limit;r.b.def=4;r.b.ground=0;
    if(legacy)delete r.b.twoOrders;
    setPlan(r,[r.b.hand.indexOf('scout')]);togglePush(r);
    const expected=structuredClone(r),loss=resolve(r);
    assert.ok(loss.defeat);settle(d.hq,r);const saved=JSON.stringify(d);
    assert.deepEqual(r.lastTurn,expected);assert.deepEqual(decode(saved),d);
    const original=reviewOutcome(r.lastTurn);
    for(const key of ['defeat','def','endGround','endTroops','hits','ground','cover'])assert.equal(original[key],loss[key]);
    assert.equal(original.chance.roll,loss.chance.roll);
    const choice=escapePlan(r.lastTurn);assert.ok(choice.result.win);
    const replay=openReview(r.lastTurn);
    assert.deepEqual(replay.b.plan,[]);assert.equal(replay.b.push,false);
    setPlan(replay,choice.plan);if(choice.risk)togglePush(replay);
    assert.equal(resolve(replay,null,false).win,true);
    assert.equal(JSON.stringify(d),saved);
  }
});
test('debrief distinguishes unavoidable losses, a survival play, and a risk-only capture',async()=>{
  const {escapePlan}=await import('./review.mjs');
  const r=setup(['brace','brace','brace']);r.b.turn=r.b.limit;
  assert.equal(escapePlan(r),null);
  r.b.turn=1;r.troops=1;const alive=escapePlan(r);
  assert.ok(alive&&!alive.result.win&&!alive.result.defeat&&alive.result.endTroops>0);
  let seen=false;
  for(let seed=1;seed<100;seed++){
    const q=game(seed).r;q.b.turn=q.b.limit;q.b.hand=['move'];q.b.ground=q.b.target-5;
    if(pushRoll(q)>pushInfo(q,[0]).odds)continue;
    const hint=escapePlan(q);assert.ok(hint.risk&&hint.result.win);assert.deepEqual(hint.plan,[0]);seen=true;break;
  }
  assert.ok(seen);
});
test('an older combat defeat can recover its exact last turn from the prior autosave',()=>{
  const d=game(),r=d.r;r.b.turn=r.b.limit;setPlan(r,[]);
  const before=JSON.stringify(d);resolve(r,null,false);settle(d.hq,r);
  const old=JSON.stringify(d),storage={getItem:key=>key===saveKey?old:before};
  assert.deepEqual(load(storage).data.r.lastTurn,JSON.parse(before).r);
  const wrong=game(812);storage.getItem=key=>key===saveKey?old:JSON.stringify(wrong);
  assert.equal(load(storage).data.r.lastTurn,undefined);
  r.lastTurn=wrong.r;assert.equal(decode(JSON.stringify(d)).r.lastTurn,undefined);
});
