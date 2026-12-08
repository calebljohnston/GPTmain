const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../field-engine.js');
const {nextBattleAction}=require('./battle-action.cjs');

test('the beach offers a second weapon without replacing the first or forcing a pickup',()=>{
  const drawn=new Set();
  for(let seed=0;seed<32;seed++) {
    const starter=seed%2?'w-garand':'w-carbine';
    const spare=starter==='w-garand'?'w-carbine':'w-garand';
    const s=E.newRun(seed,{},'char-lane',starter,{basicLanding:true});
    assert.ok(E.act(s,{type:'enter',id:s.routes[0].id}));
    while(s.phase==='battle')assert.ok(E.act(s,{type:nextBattleAction(s)}));
    assert.equal(s.phase,'camp');
    assert.equal(E.recoveredWeapon(s),null);
    assert.ok(E.act(s,{type:'reward',id:E.rewards(s)[0].id}));
    assert.equal(E.recoveredWeapon(s),spare);
    const sold=structuredClone(s);
    assert.ok(E.act(sold,{type:'salvage-weapon',id:spare}));
    assert.equal(sold.coins,s.coins+3);
    assert.equal(sold.bag.filter(d=>d.type==='weapon').length,1);
    assert.equal(E.act(sold,{type:'recover-weapon',id:spare}),false);
    assert.equal(E.act(sold,{type:'salvage-weapon',id:spare}),false);
    const skipped=structuredClone(s);
    assert.ok(E.act(skipped,{type:'leave'}));
    assert.equal(skipped.bag.filter(d=>d.type==='weapon').length,1);
    const gold=s.coins, assigned=structuredClone(s.squad[0]);
    assert.equal(E.act(s,{type:'recover-weapon',id:starter}),false);
    assert.ok(E.act(s,{type:'recover-weapon',id:spare}));
    assert.equal(E.act(s,{type:'recover-weapon',id:spare}),false);
    assert.equal(s.coins,gold);
    assert.deepEqual(s.squad[0],assigned);
    assert.ok(E.validate(JSON.parse(JSON.stringify(s))));
    assert.ok(E.act(s,{type:'leave'}));
    const patrol=s.routes.find(r=>r.objective?.kind!=='event');
    assert.ok(E.act(s,{type:'enter',id:patrol.id}));
    assert.ok(E.act(s,{type:'roll-gear'}));
    const weapon=s.kitRoll.find(d=>d.type==='weapon');
    drawn.add(weapon.source===starter?'starter':'recovered');
    assert.equal(s.hand.length,0);
    assert.ok(E.act(s,{type:'roll-attack'}));
    assert.equal(E.equippedRolls(s).find(d=>d.type==='weapon').id,weapon.id);
  }
  assert.deepEqual(drawn,new Set(['starter','recovered']));
});
