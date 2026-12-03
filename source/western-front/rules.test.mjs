import test from 'node:test';
import assert from 'node:assert/strict';
import {regions,variants,cards} from './content.mjs';
import {freshHQ,start,spec,intent,orders,legal,setPlan,preview,resolve,buyReason,buy,march,payout,settle,train,capacity} from './rules.mjs';
import {blank,valid,decode,persist,load,saveKey} from './save.mjs';
import {choose,plans} from './playtest.mjs';
function game(seed=77){const d=blank();d.r=start(d.hq,0,seed,'rifle');return d;}
function setup(ids){const r=game().r;r.b.hand=ids;return r;}
function win(r){r.b.def=1;return resolve(r);}
test('starter position has a discoverable order-dependent ground win',()=>{
 const r=game().r;
 const scoutFirst=preview(r,[1,2,4]),scoutLast=preview(r,[2,4,1]);
 assert.equal(scoutFirst.win,true);assert.equal(scoutFirst.ground,8);assert.equal(scoutFirst.losses,0);assert.equal(scoutLast.win,false);
});
test('queued moves can be undone and never consume the draw before resolution',()=>{
 const r=game().r,snapshot=JSON.stringify(r);assert.equal(setPlan(r,[1,1]),false);assert.equal(setPlan(r,[5]),false);assert.equal(setPlan(r,[1,2,3,4]),false);
 setPlan(r,[3,1]);setPlan(r,[]);assert.equal(JSON.stringify(r),snapshot);
});
test('unused orders carry once; four orders spend the reserve',()=>{
 const r=setup(['mark','brace','rifle','volley','m1']);r.b.def=50;r.b.defense=50;r.b.target=50;
 setPlan(r,[0]);assert.equal(resolve(r).bank,true);assert.equal(capacity(r),4);
 r.b.hand=['mark','brace','rifle','volley','m1'];assert.ok(setPlan(r,[0,1,2,3]));resolve(r);assert.equal(capacity(r),3);
});
test('a squad and its gear remain in play, and gear can be replaced',()=>{
 const r=setup(['sapper','m1','brace']);r.b.def=60;r.b.defense=60;r.b.target=60;
 setPlan(r,[0,1,2]);resolve(r);assert.equal(r.b.squad,'sapper');assert.equal(r.b.gear,'m1');
 r.b.hand=['boots'];setPlan(r,[0]);assert.equal(preview(r).gear,'boots');assert.equal(preview(r).ground,3);
});
test('marking before Volley and playing gear before Double issue changes damage',()=>{
 let r=setup(['mark','volley']);assert.ok(preview(r,[0,1]).hits>preview(r,[1,0]).hits);
 r=setup(['m1','twin']);assert.ok(preview(r,[0,1]).hits>preview(r,[1,0]).hits);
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
 const r=game().r;win(r);assert.equal(r.offers.length,10);const idx=r.offers.findIndex(o=>o.kind==='trim');
 r.supply=2;assert.ok(buyReason(r,idx));assert.equal(buy(r,idx,'move'),false);r.supply=6;
 const length=r.deck.length;assert.equal(buy(r,idx,'strange'),false);assert.equal(buy(r,idx,'move'),true);assert.equal(r.deck.length,length-1);assert.equal(buy(r,idx,'move'),false);assert.equal(r.supply,3);
});
test('headquarters gates training and does not mutate the current battle roster',()=>{
 const h=freshHQ();h.marks=30;assert.equal(train(h,'motor'),false);const r=start(h,0,6);assert.equal(train(h,'reserve'),true);assert.equal(r.max,24);
 h.best=5;assert.equal(train(h,'motor'),true);const m=start(h,0,12,'driver');assert.equal(m.b.squad,'driver');assert.ok(m.deck.includes('halftrack'));assert.ok(!r.deck.includes('halftrack'));
});
test('supplies, deck and field ranks reset while merits and liberated sectors persist',()=>{
 const d=game();for(let i=0;i<10;i++){win(d.r);if(i<9)march(d.r);}
 assert.equal(d.r.phase,'victory');assert.equal(settle(d.hq,d.r),true);assert.equal(settle(d.hq,d.r),false);assert.equal(d.hq.marks,payout(d.r));assert.ok(d.hq.cleared.includes(0));assert.equal(d.hq.runs,1);
 const next=start(d.hq,1,22);assert.equal(next.supply,3);assert.equal(next.won,0);assert.equal(next.sector,1);assert.throws(()=>start(d.hq,3,44));
});
test('five bosses have executable rules and each seeded variation appears',()=>{
 const h=freshHQ();h.cleared=[0,1,2,3];const seen=new Set();
 for(let seed=1;seed<130;seed++){const r=start(h,0,Math.imul(seed,2654435761));seen.add(r.variant);}assert.equal(seen.size,variants.length);
 for(let s=0;s<5;s++){
   const r=start(h,s,123);for(let i=0;i<9;i++){win(r);march(r);}const b=r.b;assert.equal(b.name,regions[s].boss);assert.ok(b.boss);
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
 setPlan(d.r,[1,2,4]);raw=persist(storage,d,raw);assert.throws(()=>persist(storage,d,'stale'));
 db.set(saveKey,'broken');const recovered=load(storage);assert.ok(recovered.recovered);assert.deepEqual(recovered.data.r.b.plan,[1,2]);
 resolve(d.r);assert.ok(decode(JSON.stringify(d)));d.r.phase='defeat';d.r.reason='Recalled';settle(d.hq,d.r);assert.ok(valid(d));assert.equal(db.get('foothold.older'),'untouched');
});
test('matched campaign saves replay identically through each encounter and store',()=>{
 for(let seed=9;seed<16;seed++){
   const d=game(seed*8139);
   while(['shop','battle'].includes(d.r.phase)){
     const r=d.r;
     if(r.phase==='shop'){const idx=r.offers.findIndex(o=>o.kind==='card'&&!buyReason(r,r.offers.indexOf(o)));if(idx!==-1)buy(r,idx);march(r);}
     else{r.b.plan=choose(r,'adaptive',()=>.51);const before=decode(JSON.stringify(d));assert.ok(before);const pred=preview(r),actual=resolve(r);assert.deepEqual(actual,pred);resolve(before.r);assert.deepEqual(before.r,r);}
   }
   settle(d.hq,d.r);assert.ok(valid(d));
 }
});
test('backup validation rejects unknown IDs and untrusted displayed encounter metadata',()=>{
 const d=game();d.r.b.variant={name:'surprise',note:'invalid'};assert.equal(valid(d),false);d.r.b.variant=null;d.r.b.hand=['invalid'];assert.equal(valid(d),false);
});
