import test from 'node:test';
import assert from 'node:assert/strict';
import {newCompany, companyCopy, playCompanyCard, rethinkLead, companyPreview, companyReward, resolveCard} from '../dist/js/company.mjs';
import {companyImport,companyBackup} from '../dist/js/companysave.mjs';
import {routeSite} from '../dist/js/companyroute.mjs';

test('Identical opening, two exits, exclusive prizes and a carried card after the draft',()=>{
  const a=newCompany(7,'line',true);playCompanyCard(a,'scout');const b=companyCopy(a);
  playCompanyCard(a,'rifles');playCompanyCard(b,'guard');
  assert.equal(a.route.result.method,'assault');assert.equal(b.route.result.method,'escort');assert.equal(a.troops,16);assert.equal(b.troops,19);
  assert.equal(a.enemy.hp,0);assert.equal(b.enemy.hp,8);assert.equal(b.grit,3);
  for(const [s,kept,mark] of [[a,'guard',true],[b,'rifles',false]]){
    assert.throws(()=>playCompanyCard(s,kept));const saved=companyImport(companyBackup(s));assert.deepEqual(saved,s);
    companyReward(s,'recruits');assert.ok(s.hand.includes(kept));assert.equal(s.mark,mark);assert.equal(s.sector,2);
  }
});
test('Lead reconsideration survives Notes, restores the exact hand and cannot reroll a resolved draw',()=>{
  const s=newCompany(19,'line',true),initial=companyCopy(s);
  playCompanyCard(s,'scout');const back=companyImport(companyBackup(s,9));rethinkLead(back);
  assert.deepEqual(back,{...initial,record:9});
  const bad=companyCopy(s);bad.beforeLead.grit=8;assert.throws(()=>companyBackup(bad));
  playCompanyCard(s,'guard');assert.throws(()=>rethinkLead(s));
  const u=newCompany(19,'line',true);playCompanyCard(u,'rifles');playCompanyCard(u,'scout');assert.equal(u.round,2);assert.throws(()=>rethinkLead(u));
});
test('Capacity pays finite surplus credits. A finishing hit cancels even a fully protected convoy attack',()=>{
  const s=newCompany(1,'line',true);s.troops=24;s.recruited=8;playCompanyCard(s,'guard');const p=companyPreview(s,'rifles');
  assert.equal(p.credits,3);assert.equal(p.enlisted,0);playCompanyCard(s,'rifles');
  assert.equal(s.scrip,5);assert.equal(s.route.result.credits,3);assert.equal(s.troops,24);assert.throws(()=>playCompanyCard(s,'scout'));
  const a=newCompany(1,'line',true);a.enemy.hp=2;playCompanyCard(a,'guard');assert.equal(companyPreview(a,'scout').exit,'assault');playCompanyCard(a,'scout');
  assert.equal(a.route.escort,0);assert.equal(a.route.progress,0);assert.equal(a.grit,0);
});
test('Only actual damage blocked by the deadline counts. Casualties resolve before enlistment',()=>{
  const s=newCompany(1,'line',true);s.route.goal=2;s.enemy.id=6;s.enemy.hp=s.enemy.max=30;
  playCompanyCard(s,'guard');const p=companyPreview(s,'scout');assert.equal(p.exit,'escort');assert.equal(p.loss,1);playCompanyCard(s,'scout');
  assert.equal(s.troops,18);assert.equal(s.fallen,1);assert.equal(s.recruited,3);assert.equal(s.route.result.warded,4);
  const t=newCompany(1,'line',true);t.troops=1;t.fallen=15;t.enemy.id=6;t.route.goal=2;playCompanyCard(t,'guard');playCompanyCard(t,'scout');assert.equal(t.phase,'lost');
  const u=newCompany(1,'line',true);u.round=u.route.window;u.enemy.id=4;u.enemy.hp=u.enemy.max=45;u.route.goal=12;
  playCompanyCard(u,'guard');playCompanyCard(u,'scout');assert.equal(u.route.progress,4);
  const previous=u.route.progress;for(const id of u.hand.slice(0,2))playCompanyCard(u,id);assert.equal(u.route.progress,previous);
});
test('At milestone crossings the chosen method permanently improves only the corresponding company cards',()=>{
  for(const method of ['assault','escort']){
    const s=newCompany(2,'line',true);s.sector=4;s.cleared=3;assert.equal(routeSite(s.sector).destination,'Raven Ridge');
    s.route.goal=3;s.enemy.hp=s.enemy.max=8;playCompanyCard(s,'scout');playCompanyCard(s,method==='assault'?'rifles':'guard');
    assert.equal(s.route.result.training,method==='assault'?'drill':'screen');companyReward(s,'recruits');assert.equal(s.sector,5);
    s.mark=false;const plain=companyCopy(s);plain.route.drill=0;plain.route.screen=0;
    assert.equal(resolveCard(s,'rifles').damage-resolveCard(plain,'rifles').damage,method==='assault'?1:0);
    assert.equal(resolveCard(s,'guard').guard-resolveCard(plain,'guard').guard,method==='escort'?1:0);
    assert.equal(resolveCard(s,'scout').guard,0);assert.equal(newCompany(2,'line',true).route.drill,0);
  }
});

test('Every returning starter can take either first-round exit against each of four seeded contacts',()=>{
  for(const kit of ['line','signals','medical']){
    const contacts=new Set();
    for(let seed=0;seed<4;seed++){
      const opening=newCompany(seed,kit);contacts.add(opening.enemy.id);const exits=new Set();
      for(const lead of opening.hand){
        const a=companyCopy(opening);playCompanyCard(a,lead);
        if(a.phase==='draft'){exits.add(a.route.result.method);continue;}
        for(const finisher of a.hand){const b=companyCopy(a);playCompanyCard(b,finisher);if(b.phase==='draft')exits.add(b.route.result.method);}
      }
      assert.deepEqual([...exits].sort(),['assault','escort'],kit+' seed '+seed);
    }
    assert.equal(contacts.size,4);
  }
});

import {atRoadFork, chooseRoad, roadSupport, useRoadSupport} from '../dist/js/companyroute.mjs';
import {companyUpcoming, attackIntent} from '../dist/js/company.mjs';
import {pickCard} from './company-policy.mjs';

function takeCrossing(s){
  let plays=0;
  while(s.phase==='fight'&&plays++<40)playCompanyCard(s,pickCard(s,'pairs'));
  assert.equal(s.phase,'draft');
}
test('Road forecasts match their encounter, the choice survives backup, and support expires at the ridge',()=>{
  for(const road of ['relay','hospital']){
    const s=newCompany(7,'line',true);
    playCompanyCard(s,'scout');playCompanyCard(s,'rifles');
    const rng=s.rng,offers=structuredClone(s.offers);
    assert.ok(atRoadFork(s));
    chooseRoad(s,'hospital');chooseRoad(s,road);
    assert.equal(s.rng,rng);assert.deepEqual(s.offers,offers);
    const expectation=companyUpcoming(s);assert.deepEqual(companyImport(companyBackup(s)),s);
    companyReward(s,s.offers[0].id);
    assert.equal(s.enemy.id,expectation.id);assert.equal(s.enemy.hp,expectation.hp);assert.equal(attackIntent(s),expectation.attack);
    assert.equal(expectation.armor,road==='relay'?1:0);
    assert.throws(()=>useRoadSupport(s));assert.throws(()=>chooseRoad(s,'relay'));
    takeCrossing(s);companyReward(s,'recruits');
    const before=companyCopy(s);
    if(road==='relay'&&s.mark)assert.throws(()=>useRoadSupport(s));
    if(road==='hospital'){s.troops=22;s.recruited=6+s.fallen;}
    else s.mark=false;
    assert.ok(roadSupport(s).enabled);
    const rngBeforeCall=s.rng;useRoadSupport(s);
    assert.equal(s.orders,2);assert.equal(s.rng,rngBeforeCall);assert.deepEqual(s.hand,before.hand);
    if(road==='relay')assert.ok(s.mark);else assert.equal(s.troops,24);
    assert.throws(()=>useRoadSupport(s));assert.deepEqual(companyImport(companyBackup(s)),s);
    playCompanyCard(s,s.hand[0]);if(s.beforeLead){rethinkLead(s);assert.throws(()=>useRoadSupport(s));}
    takeCrossing(s);companyReward(s,'recruits');assert.equal(roadSupport(s),null);
    takeCrossing(s);companyReward(s,'recruits');
    assert.equal(s.sector,5);assert.equal(s.route.road,undefined);
    takeCrossing(s);assert.ok(atRoadFork(s));
  }
});
test('Existing mid-round saves keep their encounter and an unused call can be held until the last crossing',()=>{
  const s=newCompany(37,'line',true);playCompanyCard(s,'scout');playCompanyCard(s,'guard');companyReward(s,'recruits');
  playCompanyCard(s,s.hand[0]);assert.deepEqual(companyImport(companyBackup(s)),s);
  assert.equal(s.route.road,undefined);
  const h=newCompany(2,'line',true);playCompanyCard(h,'scout');playCompanyCard(h,'rifles');chooseRoad(h,'hospital');
  companyReward(h,h.offers[0].id);takeCrossing(h);companyReward(h,'recruits');
  takeCrossing(h);companyReward(h,'recruits');
  assert.equal(h.sector,4);h.fallen+=h.troops-1;h.troops=1;useRoadSupport(h);
  assert.equal(h.troops,5);assert.equal(h.orders,2);assert.deepEqual(companyImport(companyBackup(h)),h);
});
