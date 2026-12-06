import assert from 'node:assert/strict';
import test from 'node:test';
import {handAttack,handNew,handPreview} from './hand-combat.mjs';
import {handRoll} from './hand-dice.mjs';
import {handAttackField,handField,handFieldReceipt} from './hand-field.mjs';
import {handExport,handImport,handSaveKey} from './hand-save.mjs';
import {handVolleySequence} from './hand-sequence.mjs';

function visibleSeats(field,attribute){
  return [...field.matchAll(new RegExp('<div [^>]*'+attribute+'="(\\d+)"[^>]*>','g'))]
    .filter(match=>!match[0].includes(' hidden')).map(match=>Number(match[1]));
}
test('company and enemy formations shrink in bands on one side-on ground track',()=>{
  const run=handNew(42);
  for(const [troops,capacity,company,enemyHP,enemies] of [
    [24,24,6,800,4],[12,24,3,400,2],[4,24,1,200,1],[1,24,1,1,1],
    [0,24,0,0,0],[40,40,8,900,5]
  ]){
    Object.assign(run,{troops,maxTroops:capacity,enemyHP,maxEnemyHP:enemyHP===900?900:800});
    const field=handField(run,null);
    assert.equal(visibleSeats(field,'data-company-troop').length,company);
    assert.equal(visibleSeats(field,'data-enemy-seat').length,enemies);
    assert.match(field,/hfSideTrack/);
    assert.doesNotMatch(field,/rfFarPlane|rfNearPlane|rfSkyPlane|data-hp=|huTarget/);
  }
});

test('a held loadout, exact strength and a finished exchange survive save and restore',()=>{
  const run=handNew(16);
  handRoll(run,'both');
  const report=handAttack(run);
  const restored=handImport(handExport(run));
  const field=handField(restored,handPreview(restored));
  assert.equal(field,handField(run,handPreview(run)));
  assert.ok(field.includes(run.troops+' company troops'));
  const receipt=handFieldReceipt(restored.report);
  assert.equal((receipt.match(/class="hfReplyDie"/g)||[]).length,report.enemyDice.length);
  assert.ok(receipt.includes(report.pressure.hitAt+'–6 hit'));
  assert.ok(receipt.includes(report.blockedHits+' blocked = '));
  assert.ok(receipt.includes(report.losses+' '+(report.losses===1?'troop lost':'troops lost')));
});
test('when troops are nearly gone, the arithmetic distinguishes unblocked hits from actual losses',()=>{
  const run=handNew(1);
  run.troops=1;
  handRoll(run,'both');
  const report=handAttack(run);
  assert(report.enemyHits-report.blockedHits>report.losses);
  assert.match(handFieldReceipt(report),/through · Lost 1 troop \(all remaining\)/);
});

function playbackFixture(report,reduced=true){
  const doc=new EventTarget();
  doc.hidden=false;
  doc.defaultView={matchMedia:()=>({matches:reduced})};
  function element(){
    const el=new EventTarget();
    return Object.assign(el,{
      ownerDocument:doc,style:{setProperty(){},removeProperty(){}},dataset:{},isConnected:true,
      classList:{add(){},remove(){},toggle(){}},setAttribute(){},removeAttribute(){},
      querySelector:()=>null,querySelectorAll:()=>[],replaceChildren(){},
      append(){},getBoundingClientRect:()=>({left:0,top:0,width:20,height:24})
    });
  }
  doc.createElement=element;
  const field=element(),world=element(),armor=element(),skip=element(),tray=element(),announce=element(),fx=element();
  const company=Array.from({length:8},(_,i)=>Object.assign(element(),{getAttribute:()=>String(i)}));
  const enemies=Array.from({length:5},(_,i)=>Object.assign(element(),{getAttribute:()=>String(i)}));
  field.matches=()=>true;
  const fieldElements={'.rfWorld':world,'[data-hf-skip]':skip,'.hfReturnRoll':tray,'.hfAnnounce':announce};
  field.querySelector=s=>fieldElements[s]||null;
  world.dataset.capacity=24;
  world.dataset.maxEnemyHp=report.maxEnemyHP;
  armor.dataset.max=report.beforeArmor;
  world.querySelector=s=>({'.hfArmor':armor,'.tfFx':fx,'.hfLead':company[0],'.hfEnemy:not([hidden])':enemies[0]}[s]||null);
  world.querySelectorAll=s=>({'[data-company-troop]':company,'[data-enemy-seat]':enemies}[s]||[]);
  return {doc,field,skip,tray,announce};
}

async function drainTimers(t,done){
  // Advance one timer at a time, letting the playback await its continuation.
  for(let tick=0;tick<128&&!done();tick++){
    t.mock.timers.tick(1600);
    await new Promise(resolve=>setImmediate(resolve));
  }
  assert(done(),'playback completed');
}

function sampleReport(seed,faces){
  const run=handNew(seed);
  handRoll(run,'both');
  if(faces)faces.forEach((id,i)=>run.dice[i].face=id);
  const report=handAttack(run);
  return {run,report};
}

test('reduced motion retains every step, keeps the same receipt and settles on the committed state',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  for(const faces of [['mortar','rifle','marksman'],['advance','spotter','marksman']]){
    const {run,report}=sampleReport(6,faces);
    const token=handExport(run);
    const {field,skip,tray}=playbackFixture(report);
    const events=[];
    let done=false;
    const playback=handAttackField(field,report,b=>events.push(b)).then(()=>done=true);
    await drainTimers(t,()=>done);
    await playback;
    assert.deepEqual(events.map(b=>b.step),['start',...handVolleySequence(report).map(b=>b.kind),'settled']);
    const last=events.at(-1);
    assert.equal(last.enemyHP,run.enemyHP);
    assert.equal(last.troops,run.troops);
    assert.equal(last.armor,run.armor);
    assert.equal(last.ground,run.ground);
    assert.equal(tray.hidden,true);
    assert.equal(skip.hidden,true);
    assert.equal(handExport(run),token);
    assert.deepEqual(handImport(token),run);
  }
});

test('mid-step speed changes and skip settle once, without replaying the attack',async t=>{
  const {run,report}=sampleReport(6);
  const token=handExport(run);
  const {field,skip}=playbackFixture(report);
  let speed=1;
  const timeouts=[];
  const schedule=globalThis.setTimeout;
  t.mock.method(globalThis,'setTimeout',(callback,ms,...args)=>{
    timeouts.push(ms);
    return schedule(callback,ms,...args);
  });
  const events=[];
  const playback=handAttackField(field,report,b=>events.push(b),{getSpeed:()=>speed});
  await new Promise(resolve=>setImmediate(resolve));
  const before=timeouts.at(-1);
  speed=3;
  field.dispatchEvent(new Event('handplaybackspeed'));
  await new Promise(resolve=>setImmediate(resolve));
  const after=timeouts.at(-1);
  assert(before>0&&after>0&&after<=before*.5,'current step accelerated immediately');
  skip.dispatchEvent(new Event('click'));
  await playback;
  assert.equal(events.filter(b=>b.step==='settled').length,1);
  assert.equal(events.at(-1).enemyHP,run.enemyHP);
  assert.equal(events.at(-1).troops,run.troops);
  assert.equal(handExport(run),token);
});

test('closing or superseding a running sequence cannot publish stale bars',async()=>{
  const {report}=sampleReport(6);
  const {field,doc}=playbackFixture(report);
  const oldEvents=[],latestEvents=[];
  const oldPlayback=handAttackField(field,report,b=>oldEvents.push(b));
  const latest=sampleReport(15).report;
  const playback=handAttackField(field,latest,b=>latestEvents.push(b));
  doc.hidden=true;
  doc.dispatchEvent(new Event('visibilitychange'));
  await Promise.all([oldPlayback,playback]);
  assert(!oldEvents.some(b=>b.step==='settled'));
  assert.deepEqual(latestEvents.filter(b=>b.step==='settled').map(b=>[b.troops,b.enemyHP,b.armor]),
    [[latest.endTroops,latest.afterEnemyHP,latest.endArmor]]);
});

test('the attack button saves exactly one result before playback and remembers speed on Continue',async t=>{
  const run=handNew(6);
  handRoll(run,'both');
  const old=handExport(run);
  handAttack(run);
  const expected=handExport(run);
  const items=new Map([[handSaveKey,old]]),writes=[];
  const storage={
    getItem:key=>items.get(key)??null,
    setItem(key,value){items.set(key,value);writes.push(key);}
  };
  for(const name of ['document','location','window']){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,name);
    t.after(()=>{if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});
  }
  async function openPage(id){
    const {field,doc}=playbackFixture(run.report);
    const win=Object.assign(new EventTarget(),{localStorage:storage});
    const footer={innerHTML:''},host={matches:()=>false,querySelector:s=>s==='.handField'?field:null,isConnected:true,insertAdjacentHTML(){}};
    const inner={
      classList:{add(){}},contains:()=>false,querySelectorAll:()=>[],
      querySelector:s=>({'.huFieldHost':host,'.huRollFooter':footer,'.handField':field}[s]??null)
    };
    const dialog=Object.assign(new EventTarget(),{dataset:{}});
    doc.querySelector=s=>s==='#game'?inner:dialog;
    let click;
    const add=doc.addEventListener.bind(doc);
    doc.addEventListener=(type,cb,...options)=>type==='click'?(click=cb):add(type,cb,...options);
    Object.assign(globalThis,{document:doc,window:win,location:{hash:''}});
    await import('./hand-ui.mjs?sequence-controls='+id);
    const press=(action,button={})=>click({target:{closest:()=>Object.assign(button,{dataset:{do:action}})}});
    await press('huContinue');
    return {press,inner,doc,footer};
  }
  const first=await openPage('first');
  const playback=first.press('huAttack');
  assert.equal(storage.getItem(handSaveKey),expected,'committed before animation');
  assert.match(first.footer.innerHTML,/Speed 1×/);
  const speedButton={};
  await first.press('huAttack');
  await first.press('huSpeed',speedButton);
  assert.match(speedButton.innerHTML,/Speed 2×/);
  await first.press('huSpeed',speedButton);
  assert.match(speedButton.innerHTML,/Speed 3×/);
  await first.press('huSkip');
  await playback;
  assert.equal(storage.getItem(handSaveKey),expected);
  assert.equal(writes.filter(key=>key===handSaveKey).length,1);
  const resumed=await openPage('resumed');
  assert.match(resumed.inner.innerHTML,/data-do="huLast"/);
  await resumed.press('huRollBoth');
  const next=handImport(storage.getItem(handSaveKey));
  handAttack(next);
  const second=resumed.press('huAttack');
  assert.match(resumed.footer.innerHTML,/Speed 3×/);
  resumed.doc.hidden=true;
  resumed.doc.dispatchEvent(new Event('visibilitychange'));
  await second;
  assert.deepEqual(handImport(storage.getItem(handSaveKey)),next);
});

test('a shot reaches the last defense or last enemy before the sprite and meter settle',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  for(const kind of ['armor','health']){
    const run=handNew(2);
    run.armor=kind==='armor'?1:0;
    run.enemyHP=kind==='health'?1:run.maxEnemyHP;
    handRoll(run,'both');
    ['rifleman','rifle','automatic'].forEach((name,i)=>{run.dice[i].face=name;});
    const report=handAttack(run);
    const {field}=playbackFixture(report,false);
    const world=field.querySelector('.rfWorld');
    const armed=world.querySelectorAll('[data-company-troop]')[0];
    armed.dataset.weapon='rifle';
    armed.querySelector=selector=>selector==='.tfMuzzle'?armed:null;
    const query=world.querySelector.bind(world);
    const firstEnemy=world.querySelectorAll('[data-enemy-seat]')[0];
    const target=kind==='armor'?world.querySelector('.hfArmor'):firstEnemy;
    world.querySelector=selector=>selector.includes('[data-weapon]')?armed:selector==='.hfEnemy:not([hidden])'?firstEnemy:query(selector);
    const key=kind==='armor'?'armor':'enemyHP';
    const events=[];
    let done=false;
    const playback=handAttackField(field,report,sample=>{
      if(sample.step==='shot'&&sample[key]>0&&sample.beat[key]===0)events.push(['launch',sample[key],target.hidden]);
    },{onImpact:sample=>{
      if(sample.step==='shot'&&sample[key]===0&&events.at(-1)?.[0]==='launch')events.push(['impact',sample[key],target.hidden]);
    }}).then(()=>done=true);
    await drainTimers(t,()=>done);
    await playback;
    assert.deepEqual(events,[['launch',1,false],['impact',0,true]]);
  }
});

test('a soldier without a weapon die fires the standard rifle before the enemy loses health',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const run=handNew(2);
  run.armor=0;
  handRoll(run,'both');
  ['rifleman','spotter','veteran'].forEach((face,i)=>{run.dice[i].face=face;});
  const report=handAttack(run);
  const {field}=playbackFixture(report,false);
  const world=field.querySelector('.rfWorld');
  const lead=world.querySelectorAll('[data-company-troop]')[0];
  lead.dataset.weapon='standard';
  lead.querySelector=s=>s==='.tfMuzzle'?lead:null;
  const markup=handField(run,report);
  assert.match(markup,/data-weapon="standard"/);
  assert.doesNotMatch(markup,/data-kit="none"/);
  for(const special of report.specials)if(special.kind==='person')special.rule='Fights unarmed';
  assert.ok(handImport(handExport(run)));
  const enemy=world.querySelectorAll('[data-enemy-seat]')[0];
  const fx=world.querySelector('.tfFx');
  const effects=[];
  fx.append=(...nodes)=>effects.push(...nodes);
  const query=world.querySelector.bind(world);
  world.querySelector=s=>s==='.hfLead:not([hidden])'?lead:s==='.hfEnemy:not([hidden])'?enemy:query(s);
  let done=false;
  let hp=report.beforeEnemyHP;
  const playback=handAttackField(field,report,sample=>{
    if(sample.step==='shot')assert.equal(sample.enemyHP,hp);
  },{onImpact:sample=>{
    if(sample.step==='shot'){assert(hp-sample.enemyHP<=10);hp=sample.enemyHP;}
  }}).then(()=>done=true);
  await drainTimers(t,()=>done);
  await playback;
  assert.equal(hp,report.afterEnemyHP);
  assert.ok(effects.some(el=>el.dataset.kind==='shot'));
});
