import test from 'node:test';
import assert from 'node:assert/strict';
import {newCompany,playCompanyCard,companyReward,companyCopy,companyPreview} from '../dist/js/company.mjs';
import {enemyWarning,playExplanation,explainEffects} from '../dist/js/companyhand.mjs';
import {pickCard,pickReward,recipientFor} from './company-policy.mjs';
test('A first hand shows an actual follow-up, actual block and the two distinct outcomes',()=>{
  const s=newCompany(1,'line',true),initial=companyCopy(s);
  assert.match(enemyWarning(s),/losing 3 troops/);
  assert.match(playExplanation(s,'scout').note,/Rifle Section for 8 damage/);
  assert.match(playExplanation(s,'guard').action,/Block 3 incoming damage/);
  assert.deepEqual(s,initial);
  playCompanyCard(s,'scout');
  assert.match(playExplanation(s,'rifles').action,/hit for 8/i);
  assert.match(playExplanation(s,'rifles').note,/Break through/);
  assert.match(playExplanation(s,'guard').note,/Convoy crosses/);
  playCompanyCard(s,'guard');assert.equal(s.troops,19);assert.equal(s.phase,'draft');assert.equal(s.enemy.hp,8);
});
test('Casualty wording distinguishes a costly play, a last troop and a protected company',()=>{
  const s=newCompany(1,'line',true);s.route.window=1;s.round=2;s.enemy.hp=s.enemy.max=40;playCompanyCard(s,'scout');
  assert.match(playExplanation(s,'rifles').note,/Lose 4 troops/);
  s.troops=1;assert.match(enemyWarning(s),/1 troop is at risk|last troop|1 troop at risk/);
  assert.match(playExplanation(s,'rifles').note,/last troop|last 1 troop/);
  assert.match(playExplanation(s,'guard').note,/no losses/);
  s.guard=4;assert.match(enemyWarning(s),/safe/);
});
test('Late previews include applied armor, repeated hits and the real cost without changing a saved hand',()=>{
  const s=newCompany(1,'line',true);s.enemy.id=3;s.enemy.max=s.enemy.hp=32;s.hand=['carrier','scout','guard'];s.levels.carrier=2;
  s.staff.roster=[{id:'pike',gear:'lucky',uses:3}];s.staff.ammo=2;s.echo=true;s.mark=true;
  const before=companyCopy(s),read=playExplanation(s,'carrier'),math=explainEffects(s,'carrier');
  assert.match(read.cost,/2 ammo/);assert.match(read.action,/34 damage/);
  assert.match(math,/minus 1 armor per hit/);assert.match(math,/hits twice/);assert.match(math,/Total damage: 34/);
  assert.deepEqual(s,before);playCompanyCard(s,'carrier');assert.equal(s.enemy.hp,0);assert.equal(s.staff.ammo,0);
});
test('Reading every card stays free and final-play messaging matches the result in 24 full runs',()=>{
  let finalChoices=0;
  for(let i=0;i<24;i++){
    const s=newCompany(13+i*7919);
    for(let n=0;n<600&&s.phase!=='lost';n++){
      if(s.phase==='draft'){
        const reward=pickReward(s,'pairs');companyReward(s,reward,recipientFor(s,reward));continue;
      }
      const before=companyCopy(s);
      for(const card of s.hand){
        const p=playExplanation(s,card),u=companyCopy(s);explainEffects(s,card);
        assert.ok(p.action.length);playCompanyCard(u,card);
        if(u.phase==='draft')assert.equal(p.tone,'win');
        else if(s.orders===1){
          finalChoices++;assert.equal(s.troops-u.troops,p.f.loss);
          assert.equal(p.tone,s.troops===u.troops?'safe':'loss');
        }
      }
      assert.deepEqual(s,before);playCompanyCard(s,pickCard(s,'pairs'));
    }
    assert.equal(s.phase,'lost');
  }
  assert.ok(finalChoices>500);
});
