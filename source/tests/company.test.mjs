import test from 'node:test';
import assert from 'node:assert/strict';
import {COMPANY_RULES as R, COMPANY_CARDS as C, COMPANY_STARTS, resolveCard, newCompany, companyCopy, companyPreview, playCompanyCard, companyReward, companyEnemy, companyUpcoming, attackIntent} from '../dist/js/company.mjs';
import {addCompany, readCompany, companySlots, writeCompany, companyBackup, companyImport, COMPANY_PREFIX} from '../dist/js/companysave.mjs';
import {LEADERS} from '../dist/js/companycrew.mjs';
import {pickCard,pickReward,recipientFor} from './company-policy.mjs';
const store=()=>{const map=new Map();return {get length(){return map.size;},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
test('Two visible plays and an immediate sector clear, with no extra enemy action',()=>{
  const s=newCompany(1,'line',true);const initial=companyCopy(s);
  assert.deepEqual(s.hand,['scout','rifles','guard']);assert.equal(s.troops,16);
  assert.equal(companyPreview(s,'scout').damage,2);assert.deepEqual(s,initial);
  playCompanyCard(s,'scout');assert.throws(()=>playCompanyCard(s,'scout'));assert.equal(s.orders,1);
  assert.equal(companyPreview(s,'rifles').damage,8);playCompanyCard(s,'rifles');assert.equal(s.phase,'draft');assert.equal(s.scrip,2);
  assert.equal(s.troops,16);assert.throws(()=>playCompanyCard(s,'guard'));
  const next=companyUpcoming(s);const taken=s.offers[0].id;companyReward(s,taken);assert.equal(s.hand[0],LEADERS[taken]?.signature||taken);
  assert.equal(companyEnemy(s).name,next.name);assert.equal(attackIntent(s),next.attack);assert.throws(()=>companyReward(s,taken));
});
test('Cover prices the second play, banks Grit and the third card survives the draw',()=>{
  const s=newCompany(1,'line',true);s.route.goal=5;playCompanyCard(s,'guard');assert.equal(companyPreview(s,'scout').loss,0);
  playCompanyCard(s,'scout');assert.equal(s.held,'rifles');assert.ok(s.hand.includes('rifles'));assert.equal(s.troops,16);assert.equal(s.grit,3);
  assert.equal(s.guard,0);assert.equal(s.round,2);assert.equal(s.mark,true);
});
test('Armor, added Grit, a critical and repeat combine in the published order',()=>{
  const s=newCompany(13);s.enemy.id=3;s.grit=5;s.echo=true;s.mark=true;
  assert.equal(resolveCard(s,'counter').damage,((3+5)*2-1)*2);
  s.levels.ambush=2;assert.equal(resolveCard(s,'ambush').damage,(5*3-1)*2);
  s.troops=8;assert.equal(resolveCard(s,'rush').damage,(7*2-1)*2);
  s.troops=24;assert.equal(resolveCard(s,'rifles').damage,(6*2-1)*2);
  for(const key of Object.keys(C)){s.levels[key]=1;const f=resolveCard(s,key);assert.ok(f.damage||f.guard||f.echo||f.mark,key);}
});
test('Milestone starter cards and loss/restart have the documented boundaries',()=>{
  for(const k of COMPANY_STARTS){const s=newCompany(11,k.id);if(k.card)assert.equal(s.hand[0],k.card);assert.equal(s.troops,16);}
  const s=newCompany(1,'line',true);s.troops=1;s.fallen=15;s.enemy.hp=s.enemy.max=40;
  playCompanyCard(s,'scout');assert.equal(companyPreview(s,'rifles').loss,1);playCompanyCard(s,'rifles');
  assert.equal(s.phase,'lost');assert.equal(s.troops,0);assert.throws(()=>playCompanyCard(s,'guard'));assert.throws(()=>companyReward(s,'recruits'));
  const fresh=newCompany(2);assert.equal(fresh.sector,1);assert.equal(fresh.grit,0);assert.equal(fresh.deck.length,6);
});
test('Every hand and draft can round-trip, preserving RNG, money and troops in 30 full seeded runs',()=>{
  const seen=new Set(),foes=new Set();
  for(let i=0;i<30;i++){
    let s=newCompany(i*8123,'line',i===0);
    for(let step=0;step<500;step++){
      const back=companyImport(companyBackup(s));assert.deepEqual(back,s);
      assert.equal(s.troops,R.start+s.recruited-s.fallen);assert.ok(s.scrip>=0);
      if(s.phase==='lost')break;
      if(s.phase==='draft'){
        assert.ok(s.offers.every(o=>o.cost<=s.scrip));
        const id=pickReward(s,'pairs'),offer=s.offers.find(o=>o.id===id),cash=s.scrip,next=companyUpcoming(s);
        const a=companyCopy(s);companyReward(s,id,recipientFor(s,id));companyReward(a,id,recipientFor(a,id));assert.deepEqual(a,s);
        assert.equal(companyEnemy(s).name,next.name);assert.equal(s.scrip,cash-offer.cost+(id==='recruits'?1:0));
      }else{
        foes.add(s.enemy.id);const id=pickCard(s,'pairs'),p=companyPreview(s,id),t=s.troops,orders=s.orders;
        seen.add(id);playCompanyCard(s,id);playCompanyCard(back,id);assert.deepEqual(s,back);
        assert.equal(t-s.troops,p.exit==='assault'||orders===2?0:p.loss-p.enlisted);
      }
    }
    assert.equal(s.phase,'lost');
  }
  assert.equal(foes.size,7);assert.ok(seen.size>=12);
});
test('Separate companies, two journals, interrupted writes, stale tabs and Notes imports preserve old data',()=>{
  const st=store();st.setItem('foothold.deck.0','existing Iron Vale journal');
  const a=addCompany(st,newCompany(1,'line',true)),b=addCompany(st,newCompany(2));
  playCompanyCard(a.s,'guard');const rev=writeCompany(st,a.id,a.s,a.revision);
  assert.throws(()=>writeCompany(st,a.id,b.s,a.revision),/another tab/);assert.deepEqual(readCompany(st,b.id).s,b.s);
  assert.deepEqual(companySlots(st).map(x=>x.id),[2,1]);
  const notes=companyBackup(a.s);assert.deepEqual(companyImport('My campaign\n'+notes.replaceAll('\n','\r\n')),a.s);
  const imported=addCompany(st,companyImport(notes));assert.notEqual(imported.id,a.id);
  const original=st.setItem;st.setItem=()=>{throw new Error('quota');};assert.throws(()=>writeCompany(st,a.id,a.s,rev));st.setItem=original;
  assert.equal(readCompany(st,a.id).revision,rev);st.setItem(COMPANY_PREFIX+a.id+'.'+(rev%2),'partial');
  const recovered=readCompany(st,a.id);assert.equal(recovered.revision,rev-1);assert.equal(recovered.damaged,true);
  assert.equal(st.getItem('foothold.deck.0'),'existing Iron Vale journal');
  assert.throws(()=>companyImport(notes.slice(0,-12)));assert.throws(()=>companyImport('FOOTHOLD SAVE 1'),/Iron Vale/);
});

test('A Notes backup carries the highest unlocked starter into a different browser',()=>{
  const s=newCompany(18);const portable=companyImport(companyBackup(s,6));
  assert.equal(portable.record,6);assert.equal(s.record,0);assert.equal(portable.cleared,0);
  assert.deepEqual(portable.hand,s.hand);
});
