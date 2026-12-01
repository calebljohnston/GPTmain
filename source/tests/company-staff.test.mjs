import test from 'node:test';
import assert from 'node:assert/strict';
import {COMPANY_CARDS as C,newCompany,companyCopy,playCompanyCard,companyPreview,previewEquipment,companyReward,resolveCard,attackIntent} from '../dist/js/company.mjs';
import {LEADERS,PERSONAL_GEAR,gearToLeader,casualtyForecast,STAFF_RULES} from '../dist/js/companycrew.mjs';
import {companyImport,companyBackup} from '../dist/js/companysave.mjs';
import {pickCard} from './company-policy.mjs';
const camp=()=>{const s=newCompany(1,'line',true);playCompanyCard(s,'scout');playCompanyCard(s,'rifles');return s;};
const clear=s=>{while(s.phase==='fight')playCompanyCard(s,pickCard(s,'pairs'));assert.equal(s.phase,'draft');};
// Synthetic offers select the feature under test; live sequencing has separate coverage.
function give(s,id,owner){s.offers=[{id,cost:0},{id:'recruits',cost:0}];companyReward(s,id,owner);}
test('The first clear offers two distinct named officers or recruits. The second offers their gear',()=>{
  const seen=new Set();
  for(let i=0;i<24;i++){
    const s=newCompany(i*7919+13,'line',true);clear(s);
    const people=s.offers.filter(o=>LEADERS[o.id]);assert.equal(people.length,2);assert.notEqual(people[0].id,people[1].id);
    const id=people[i%2].id;seen.add(id);companyReward(s,id);assert.equal(s.staff.roster.length,1);assert.equal(s.hand[0],LEADERS[id].signature);
    clear(s);assert.equal(s.offers.filter(o=>PERSONAL_GEAR[o.id]).length,2);
    const gear=s.offers[0].id;companyReward(s,gear);assert.equal(s.staff.roster[0].gear,gear);assert.equal(s.hand[0],LEADERS[id].signature);
  }
  assert.equal(seen.size,3);
});
test('Ward saves the first uncovered loss, spends nothing on a fully covered hand and previews lethal damage',()=>{
  const s=camp();give(s,'ward');assert.ok(s.staff.triage);
  assert.deepEqual(casualtyForecast(s,4,4),{blocked:4,saved:0,loss:0});
  const t=s.troops;s.enemy.hp=s.enemy.max=60;s.hand=['scout','rifles','guard'];s.guard=0;s.round=2;s.orders=2;
  const incoming=attackIntent(s);playCompanyCard(s,'scout');assert.equal(companyPreview(s,'rifles').loss,Math.max(0,incoming-2));playCompanyCard(s,'rifles');
  assert.equal(s.staff.triage,false);assert.equal(s.troops,t-Math.max(0,incoming-2));assert.equal(s.grit,0);assert.match(s.lastHand,/Ward saved/);
});
test('Scoped Ghost Signal consumes and reapplies a mark, promotes only after resolving the current order',()=>{
  const s=camp();give(s,'vale');clear(s);give(s,'lens');const p=s.staff.roster[0];p.uses=2;s.mark=true;s.echo=true;s.enemy.hp=s.enemy.max=80;
  const f=companyPreview(s,'ghost');assert.equal(f.damage,(2+2+1)*2*2);assert.ok(f.mark&&f.critical&&f.repeat);playCompanyCard(s,'ghost');
  assert.ok(s.mark);assert.equal(p.uses,3);assert.equal(s.levels.ghost,2);assert.match(s.last,/promoted/);assert.equal(s.enemy.hp,60);
});
test('Pike vehicle and sidearm share ammo. Repeat duplicates effects while spending each round just once',()=>{
  const s=camp();give(s,'pike');clear(s);give(s,'lucky');s.echo=true;s.staff.ammo=2;s.enemy.hp=s.enemy.max=100;
  const f=companyPreview(s,'carrier');assert.equal(f.ammoSpent,2);assert.equal(f.base,8);assert.equal(f.guard,4);playCompanyCard(s,'carrier');assert.equal(s.staff.ammo,0);
  const dry=resolveCard(s,'carrier');assert.equal(dry.ammoSpent,0);assert.equal(dry.base,3);assert.equal(dry.guard,2);
  s.staff.ammo=1;const partial=resolveCard(s,'carrier');assert.equal(partial.ammoSpent,1);assert.equal(partial.base,5);
});
test('Weapons, soldiers, armor and personal gear share the same resolution and caps',()=>{
  const s=camp();give(s,'ward');s.mark=false;s.enemy.id=3;s.levels.runner=s.levels.halftrack=s.levels.carbine=1;s.staff.ammo=3;
  assert.equal(resolveCard(s,'runner').ammoGain,0);assert.equal(resolveCard(s,'carbine').damage,6);
  s.staff.ammo=0;assert.equal(resolveCard(s,'carbine').damage,2);assert.equal(resolveCard(s,'runner').ammoGain,2);
  s.echo=true;assert.equal(resolveCard(s,'runner').ammoGain,3);s.echo=false;
  s.staff.ammo=1;assert.equal(resolveCard(s,'halftrack').guard,3);
  s.staff.roster[0].gear='satchel';assert.equal(resolveCard(s,'stretchers').guard,5);assert.equal(resolveCard(s,'stretchers').carry,1);
  s.staff.roster[0].gear='dial';assert.ok(resolveCard(s,'stretchers').echo);playCompanyCard(s,'stretchers');assert.ok(s.staff.radioUsed&&s.echo);
  assert.equal(resolveCard(s,'stretchers').echo,false);
});
test('Equipment is unique and assigned by the player; swapping at camp neither advances time nor rerolls offers',()=>{
  const s=camp();give(s,'ward');clear(s);give(s,'lucky');clear(s);give(s,'pike');clear(s);
  const first=s.staff.roster[0];s.offers=[{id:'satchel',cost:0},{id:'recruits',cost:0}];const before=companyCopy(s);
  assert.throws(()=>companyReward(s,'satchel'),/Choose/);assert.deepEqual(s,before);
  const preview=previewEquipment(s,'lucky','pike');
  assert.equal(preview.fx.base,8+s.route.drill);assert.equal(preview.fx.ammoSpent,2);assert.deepEqual(s,before);
  gearToLeader(s,'lucky','pike');assert.equal(first.gear,null);assert.equal(s.staff.roster[1].gear,'lucky');
  assert.equal(s.rng,before.rng);assert.deepEqual(s.offers,before.offers);assert.equal(s.troops,before.troops);
  assert.deepEqual(companyImport(companyBackup(s)),s);
  companyReward(s,'satchel','pike');assert.equal(s.staff.roster[1].gear,'satchel');assert.deepEqual(s.staff.gear,['lucky','satchel']);
  assert.throws(()=>gearToLeader(s,'lucky','ward'),/between sectors/);
  const other=companyCopy(s);other.staff.roster[0].gear='satchel';assert.throws(()=>companyBackup(other));
  assert.deepEqual(companyImport(companyBackup(s)),s);
});
test('Pre-staff mid-hand, draft and lost backups keep their resolved hand, RNG, money and old offers',()=>{
  const fight=newCompany(1,'line',true);delete fight.staff;delete fight.route;playCompanyCard(fight,'scout');
  const draft=camp();delete draft.staff;delete draft.route;draft.offers=[{id:'ambush',cost:0},{id:'repeat',cost:2},{id:'recruits',cost:0}];
  const loss=companyCopy(fight);loss.troops=0;loss.fallen=16;loss.phase='lost';
  for(const s of [fight,draft,loss])assert.deepEqual(companyImport(companyBackup(s)),s);
  playCompanyCard(fight,'rifles');assert.ok(fight.staff);assert.equal(fight.troops,16);assert.equal(fight.cleared,1);
  companyReward(draft,'ambush');assert.equal(draft.hand[0],'ambush');assert.equal(draft.staff.ammo,1);
  assert.equal(newCompany(1).staff.roster.length,0);
});
