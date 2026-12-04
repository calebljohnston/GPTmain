import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,decode} from './save.mjs';
import {rollCards,rollLinks} from './roll-catalog.mjs';
import {rollStart,rollCommit,rollPreview,rollScouting,rollSelected,rollSetIndices,rollBuy,rollRestock,rollMarch} from './roll-rules.mjs';
import {depotOffer,shopOdds} from './depot-offers.mjs';
function company(seed=37){return rollStart(blank().hq,0,seed);}
function visit(seed){
  const r=company(seed);r.b.def=1;r.b.slots=['rifle','m1','mark','scout'];rollCommit(r);return r;
}
test('a qualifying active trio scores once, beyond the ordinary mixed and pair bonuses',()=>{
  for(const [i,l] of rollLinks.entries()){
    const r=company(),slots=[...l.ids,l.source],p=rollPreview(r,slots,null);
    assert.equal(p.links.length,1);const [link]=p.links;
    assert.equal(link.amount,[2,2,1][i]);assert.equal(link.axis,l.axis);
    assert.deepEqual(link.members.map(j=>p.faces[j].id),l.ids);
    r.rank[l.source]=i===2?2:1;
    assert.equal(rollPreview(r,slots,null).links[0].amount,[3,3,2][i]);
    assert.equal(rollPreview(r,[...slots.slice(1,3),'cache'],null).links.length,0);
  }
  const r=company();r.b.slots=['rifle','m1','mark','cache'];
  const p=rollPreview(r);
  assert.equal(p.hits,13);assert.equal(p.supply,1);assert.equal(rollCommit(r).hits,p.hits);
});
test('an idle or unplayed partner cannot claim a signature; ordinary and solo effects still work',()=>{
  const r=company();
  assert.equal(rollPreview(r,['rifle','carbine','mark','m1'],1).links.length,0);
  const plain=rollPreview(r,['sapper','m1','mark']);assert.equal(plain.links.length,0);assert.equal(plain.ground,2);
  assert.equal(rollPreview(r,['cache']).supply,1);
  r.b.slots=['rifle','m1','mark','scout'];r.b.held=[true,true,false,false];
  assert.equal(rollCommit(r,true).links.length,0);
});
test('restock keeps fixed and sold stock, charges once, persists, and is independent of the next battlefield roll',()=>{
  const r=visit();r.supply=24;
  assert.ok(rollBuy(r,2));const baseline=structuredClone(r),original=structuredClone(r.offers);
  assert.ok(rollRestock(r));assert.equal(r.supply,baseline.supply-1);
  assert.deepEqual(r.offers.slice(0,3),original.slice(0,3));assert.notEqual(r.offers[3].id,original[3].id);
  const bytes=JSON.stringify(r);assert.equal(rollRestock(r),false);assert.equal(JSON.stringify(r),bytes);
  const profile=blank();profile.diceRun=r;assert.deepEqual(decode(JSON.stringify(profile)).diceRun,r);
  assert.ok(rollMarch(r));assert.ok(rollMarch(baseline));assert.deepEqual(r.b,baseline.b);assert.equal(r.rng,baseline.rng);
});
test('one thousand first shops have affordable build choices and varied stock',()=>{
  const stock=[new Set(),new Set()];
  for(let i=1;i<=1000;i++){
    const r=visit(Math.imul(i,2654435761)>>>0);
    assert.equal(r.offers.length,4);assert.ok(r.offers.slice(1).every(o=>o.price<=r.supply));
    r.offers.slice(2).forEach((o,n)=>stock[n].add(o.id));
    const original=r.offers.map(o=>o.id);assert.ok(rollRestock(r));
    assert.ok(r.offers.slice(2).every((o,n)=>o.id!==original[n+2]));
  }
  assert.ok(stock[0].size>=4&&stock[1].size>=8);
});
test('shelf rank previews reflect the actual face for every catalog entry and live add or swap odds',()=>{
  const r=visit();
  for(const id of Object.keys(rollCards).filter(id=>rollCards[id].family!=='number')){
    r.deck[0]=id;r.rank[id]=1;r.offers[1]={kind:'rank',id,price:4};r.supply=30;
    const old=depotOffer(r,1);assert.ok(old.effect.includes(' → '));assert.equal(old.affordable,true);
    assert.ok(rollBuy(r,1));assert.equal(depotOffer(r,1).effect,old.effect);
  }
  const fresh=visit();assert.match(shopOdds(fresh,'m1').text,/20% → 27% \(3\/11\).*50% → 45%/);
  assert.match(shopOdds(fresh,'m1',fresh.deck.indexOf('mark')).text,/20% → 30% \(3\/10\).*50% → 50%/);
});
test('recovery respects real casualties and old shops keep their original stock and rules',()=>{
  const r=visit();r.troops=20;assert.match(depotOffer(r,0).effect,/20 → 24/);assert.ok(rollBuy(r,0));assert.equal(r.troops,24);
  const modern=visit();modern.troops=10;rollBuy(modern,0);assert.equal(modern.troops,16);
  const old=visit();delete old.shopRestock;delete old.report.links;old.troops=9;
  old.offers=[{kind:'heal',price:4},{kind:'ration',price:2},...Array.from({length:8},()=>({kind:'face',id:'scout',price:3}))];
  const profile=blank();profile.diceRun=old;assert.deepEqual(decode(JSON.stringify(profile)).diceRun,old);
  assert.equal(rollRestock(old),false);assert.ok(rollBuy(old,0));assert.equal(old.troops,14);
});
test('restock is free of side effects with no stock or no funds',()=>{
  for(const poor of [true,false]){
    const r=visit();if(poor)r.supply=0;else r.offers.slice(2).forEach(o=>o.sold=true);
    const before=structuredClone(r);assert.equal(rollRestock(r),false);assert.deepEqual(r,before);
  }
});
test('a guarded depot with a fully ranked starting weapon pays its advertised supply',()=>{
  const r=company();r.rank.m1=3;
  for(let i=0;i<6;i++){
    r.b.def=1;r.b.slots.fill('rifle');const before=r.supply,p=rollCommit(r);
    if(i===5){assert.ok(p.combos.some(x=>x.includes('+4 supply')));assert.equal(r.supply-before,p.supply+r.lastPay+4);break;}
    assert.ok(rollMarch(r,i===4?'depot':undefined));
  }
});

test('buying training quotes the exact effect on an owned signature and trained duplicates',()=>{
  const r=visit();r.offers[1]={kind:'rank',id:'m1',price:3};r.offers[3]={kind:'face',id:'m1',price:3};
  assert.match(depotOffer(r,1).rankLink,/from \+2 to \+3 hits/);rollBuy(r,1);
  assert.match(depotOffer(r,3).effect,/6 hits/);assert.match(depotOffer(r,3).rule,/training adds 1/);
});

test('the shop forecasts the actual next position and opening reply, including both routes and every regional boss',()=>{
  for(let sector=0;sector<5;sector++){
    const h=blank().hq;h.cleared=Array.from({length:sector},(_,i)=>i);
    const r=rollStart(h,sector,12345+sector);
    for(let step=0;step<9;step++){
      r.b.def=1;r.b.slots.fill('rifle');rollCommit(r);
      const bytes=JSON.stringify(r),reports=rollScouting(r);
      assert.equal(JSON.stringify(r),bytes);
      const paths=step===4?['hospital','depot']:[undefined];
      assert.equal(reports.length,paths.length);
      for(const [i,path] of paths.entries()){
        const copy=structuredClone(r);assert.ok(rollMarch(copy,path));
        const scout=reports[i];
        for(const key of ['name','defense','target','limit','rule','boss'])assert.equal(scout[key],copy.b[key]);
        assert.deepEqual(scout.opening,copy.b.enemy);
      }
      rollMarch(r,paths[0]);
    }
  }
});
test('each reserve choice previews precisely the four resolved dice and reassigns the crew',()=>{
  const five=rollStart(blank().hq,0,123,undefined,{slot:1});
  five.b.slots=['rifle','m1','mark','smoke','scout'];five.b.prefer=1;
  for(let i=0;i<5;i++){
    const r=structuredClone(five),indices=rollSetIndices(r,false,i);
    const p=rollSelected(r,indices);assert.deepEqual(rollCommit(r,false,i),p);
    assert.deepEqual(p.faces.map(f=>f.id),five.b.slots.filter((_,n)=>n!==i));
    assert.equal(p.links.length,i>=3?1:0);
  }
  const before=JSON.stringify(five);
  for(const i of [-1,6,2.1])assert.equal(rollCommit(five,false,i),null);
  assert.equal(JSON.stringify(five),before);
});
