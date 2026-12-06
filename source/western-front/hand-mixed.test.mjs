import assert from 'node:assert/strict';
import test from 'node:test';
import {handAdvance,handAttack,handCampaignValid,handNew,handPreview} from './hand-combat.mjs';
import {handCanRoll,handDiceValid,handFaces,handHold,handIsMixed,handRoll,handRollLimit,handSidesFor} from './hand-dice.mjs';
import {handPointEquation} from './hand-points.mjs';
import {handExport,handImport,handSaveKey} from './hand-save.mjs';
import {legacyCompany} from '../tests/legacy-hand.mjs';

const pair=[1,2,4,5,6,6];

function revealed(faces,numbers=pair,run=handNew(41)){
  assert(handRoll(run,'both'));
  [...faces,...numbers.map(n=>'pip'+n)].forEach((face,slot)=>{
    assert(handSidesFor(run,slot).includes(face));
    run.dice[slot].face=face;
  });
  assert(handDiceValid(run));
  return run;
}

test('each physical special die can roll soldiers, weapons and actions, including a completely uncrewed hand',()=>{
  const sides=[0,1,2].map(()=>new Set());
  let shots=0,misses=0;
  for(let seed=0;seed<420;seed++){
    const run=handNew(seed);
    assert(handIsMixed(run));assert.equal(handRollLimit(run),3);
    assert(run.dice.every(d=>d.face===null));assert(handRoll(run,'both'));
    run.dice.slice(0,3).forEach((d,i)=>sides[i].add(d.face));
    const preview=handPreview(run);
    const crew=run.dice.slice(0,3).some(d=>handFaces[d.face].kind==='person');
    assert.equal(preview.rolledDamage>0,crew);
    assert.equal(preview.dud,!crew);
    if(crew)shots++;else misses++;
    const reply=handAttack(run);
    assert.equal(reply.afterEnemyHP,preview.afterEnemyHP);
    assert.equal(reply.enemyDice.length,reply.remainingEnemies);
    assert.deepEqual(handImport(handExport(run)),run);
  }
  for(const faces of sides){
    assert.equal(faces.size,6);
    assert.deepEqual([...faces].map(f=>handFaces[f].kind).sort(),['person','person','tactic','tactic','weapon','weapon']);
  }
  assert(shots>misses&&misses>0);
});

test('a Pair without a matching face applies its multiplier between tens',()=>{
  const run=revealed(['medic','smoke','precision']);
  const p=handPreview(run);
  assert.equal(p.pattern.key,'pair');
  assert.deepEqual(p.pattern.slots,[7,8]);
  assert(p.specials.every(s=>!s.link?.active));
  assert.equal(handPointEquation(p),'(10 + 10) × 1.25 = 25');
  const shot=handAttack(run);
  assert.equal(shot.pierced,1);assert.equal(shot.armorSpent,1.5);assert.equal(shot.damage,1);
});

test('a linked Pair adds to base before multiplication and skips the weapon with no carrier',()=>{
  const run=revealed(['rifleman','rifle','marksman']);
  const p=handPreview(run);
  assert.equal(p.pattern.key,'pair');
  const [person,weapon,spare]=p.specials;
  assert.equal(person.partner,weapon.slot);assert.equal(weapon.partner,person.slot);
  assert(!person.link.active&&weapon.link.active);assert.equal(spare.active,false);
  assert.equal(spare.partner,null);assert.equal(spare.link.active,false);assert.equal(p.canFocus,false);
  const bonus=p.baseTerms.filter(term=>term.name.includes('Pair'));
  assert.equal(bonus.length,1);
  assert.equal(p.rolledDamage,Math.floor((p.base+p.numberBonus)*10*1.25)/10);
  assert.deepEqual(handAttack(run).specials,p.specials);
  assert.deepEqual(handImport(handExport(run)),run);
});

test('one tactic supports a squad of two and disconnected weapons cannot deal damage or grant Aim',()=>{
  const two=revealed(['medic','scout','precision']);
  const p=handPreview(two);
  assert(p.specials.every(s=>s.active));
  assert.equal(p.baseTerms.filter(t=>['Medic','Scout'].includes(t.name)).length,2);
  assert(p.canFocus);assert.equal(p.pierced,1);

  const noCrew=revealed(['mortar','rifle','marksman']);
  const bad=handPreview(noCrew);
  assert(bad.specials.every(s=>!s.active&&!s.link.active));
  assert(bad.dud);assert.equal(bad.rolledDamage,0);assert.equal(bad.canFocus,false);
  assert.equal(bad.endArmor,noCrew.armor);assert.equal(bad.beforeEnemyHP,bad.afterEnemyHP);
  const missed=handAttack(noCrew);
  assert.equal(missed.enemyDice.length,Math.ceil(missed.beforeEnemyHP/100));
  assert.equal(noCrew.turn,2);
  assert.equal(noCrew.rollsUsed,0);assert(noCrew.dice.every(d=>d.face===null));

  const utility=revealed(['advance','smoke','automatic']);
  const support=handAttack(utility);
  assert(support.dud);assert.equal(support.rolledDamage,0);
  assert.equal(support.groundGain,2);assert.equal(support.cover,2);
  assert.equal(handCampaignValid(utility),true);
});

test('only the credited five-die category enables a signature, and Field Six can supply a physical scoring slot',()=>{
  const run=revealed(['rifleman','spotter','precision'],[1,1,1,2,2,6]);
  const full=handPreview(run);
  assert.equal(full.pattern.key,'fullHouse');
  assert(!full.specials[0].link.active);assert(!full.specials[1].link.active);
  assert(full.specials[2].link.active);
  assert.deepEqual(full.pattern.slots,[3,4,5,6,7]);
  run.armor=0;run.enemyHP=10;
  assert(handAttack(run).win);assert(handAdvance(run,'fieldSix'));
  revealed(['rifleman','spotter','pip6'],[6,2,6,1,6,6],run);
  const upgraded=handPreview(run);
  assert.equal(upgraded.pattern.key,'five');
  assert.deepEqual([...upgraded.pattern.slots].sort(),[2,3,5,7,8]);
  assert.equal(upgraded.fieldSixMode,'number');
  assert(handAttack(run));assert.deepEqual(handImport(handExport(run)),run);
});

test('saved mixed receipts preserve real links and reject forged partners, effects, physical faces and over-budget rolls',()=>{
  const run=revealed(['rifleman','rifle','marksman']);
  const valid=handExport(run);
  for(const change of [
    r=>{r.dice[0].face='spotter';},
    r=>{r.dice[1].kind='weapon';},
    r=>{r.dice.pop();},
    r=>{r.rollsUsed=4;}
  ]){
    const backup=JSON.parse(valid);change(backup.run);assert.equal(handImport(JSON.stringify(backup)),null);
  }
  handAttack(run);
  const resolved=handExport(run);
  assert.deepEqual(handImport(resolved),run);
  for(const change of [
    p=>{p.specials[0].partner=2;},
    p=>{p.specials[2].active=true;},
    p=>{p.specials[1].link.active=false;},
    p=>{p.specials[0].link.effect='+150 damage';},
    p=>{p.specials[2].face='rifle';},
    p=>{p.rolledDamage+=.1;}
  ]){
    const backup=JSON.parse(resolved);change(backup.run.report);assert.equal(handImport(JSON.stringify(backup)),null);
  }
});

test('a held legacy hand keeps its faces and five-roll budget, then starts the next mixed hand on the button',()=>{
  const old=legacyCompany(19);
  assert(handRoll(old,'both'));assert(handHold(old,0));
  assert(handRoll(old,'numbers'));assert(handRoll(old,'numbers'));
  const resumed=handImport(handExport(old));
  assert.deepEqual(resumed,old);assert(!handIsMixed(resumed));
  assert.equal(handRollLimit(resumed),5);
  assert(handRoll(resumed,'action'));assert.equal(resumed.dice[0].face,old.dice[0].face);
  assert(handRoll(resumed,'numbers'));assert(!handCanRoll(resumed,'both'));
  assert(handAttack(resumed));assert(handIsMixed(resumed));assert.equal(handRollLimit(resumed),3);
  assert.equal(resumed.rollsUsed,0);assert(resumed.dice.every(d=>d.face===null));
  assert.deepEqual(handImport(handExport(resumed)),resumed);
});

function screenFixture(t){
  const game={innerHTML:'',querySelector:selector=>selector==='.huTable'?table:null,querySelectorAll:()=>[]},items=new Map();
  const table={set outerHTML(html){game.innerHTML=game.innerHTML.slice(0,game.innerHTML.indexOf('<section class="huTable">'))+html;}};
  const dialog={dataset:{},addEventListener(){},showModal(){this.open=true;},close(){this.open=false;}};
  const sheetNotice={textContent:''},notice={textContent:'',classList:{add(){},remove(){}}},backup={value:''};
  const body={innerHTML:'',querySelector:s=>s==='.huSheetNotice'?sheetNotice:s==='textarea'?backup:{scrollTop:0,focus(){}}};
  let click;
  const globals={
    document:{
      querySelector:selector=>selector==='#game'?game:selector==='#dialogBody'?body:selector==='#notice'?notice:dialog,
      addEventListener(type,listener){if(type==='click')click=listener;}
    },
    window:{localStorage:{getItem:key=>items.get(key)??null,setItem:(key,value)=>items.set(key,value)},addEventListener(){}},
    location:{hash:'#hands'}
  };
  for(const [name,value] of Object.entries(globals)){
    const original=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value});
    t.after(()=>{if(original)Object.defineProperty(globalThis,name,original);else delete globalThis[name];});
  }
  async function render(run,scenario){
    items.set(handSaveKey,handExport(run));
    await import('./hand-ui.mjs?scenario='+scenario);
    return game.innerHTML;
  }
  const press=(action,attrs={})=>click({target:{closest:()=>({dataset:{do:action,...attrs}})}});
  return {game,render,body,press,sheetNotice,notice,backup,dialog,saved:()=>items.get(handSaveKey),rollBoth:()=>press('huRollBoth')};
}

test('each rolled face and caption toggle holds and separate Info stays read-only from first to final throw',async t=>{
  const {game,render,body,press,rollBoth,saved}=screenFixture(t);
  await render(handNew(27,true),'inspect-gesture');
  let previous=saved();
  const primary=()=>[...game.innerHTML.matchAll(/<button[^>]*data-do="huHold"[^>]*>[\s\S]*?<\/button>/g)].map(match=>match[0]);
  const infos=()=>[...game.innerHTML.matchAll(/<button[^>]*data-do="huInspect"[^>]*>Info<\/button>/g)];
  assert.equal(infos().length,8);
  assert.equal(primary().filter(d=>d.includes(' disabled')).length,8);
  assert(primary().every(d=>d.includes('tdDock')&&d.includes('tdCaption')));
  await press('huHold',{n:'0'});assert.equal(previous,saved());
  await press('huInspect',{n:'0'});
  assert.equal((body.innerHTML.match(/data-do="huInspectSide"/g)||[]).length,7);
  await press('huInspectSide',{n:'0',id:'sapper'});
  assert.match(body.innerHTML,/Recruit the Sapper/);
  await press('huClose');assert.equal(saved(),previous);
  await rollBoth();
  assert.equal(primary().filter(d=>d.includes('aria-pressed="false"')&&!d.includes(' disabled')).length,8);
  await press('huHold',{n:'0'});await press('huHold',{n:'3'});
  assert.equal(primary().filter(d=>d.includes('aria-pressed="true"')&&d.includes('✓ Held')).length,2);
  assert.equal(infos().length,8);
  const kept=handImport(saved()).dice.filter(d=>d.held);
  assert.equal(kept.length,2);
  previous=saved();
  await press('huInspect',{n:'3'});await press('huInspectSide',{n:'3',id:'pip6'});
  assert.match(body.innerHTML,/Sixes scores 6 points/);assert.match(body.innerHTML,/Yahtzee/);
  await press('huClose');assert.equal(saved(),previous);
  await rollBoth();
  assert.deepEqual(handImport(saved()).dice.filter(d=>d.held),kept);
  await press('huHold',{n:'3'});assert.equal(handImport(saved()).dice.filter(d=>d.held).length,1);
  await rollBoth();
  previous=saved();
  assert.equal(primary().filter(d=>d.includes(' disabled')).length,8);
  await press('huHold',{n:'0'});assert.equal(previous,saved());
  assert.equal(infos().length,8);
  await press('huInspect',{n:'1'});assert.match(body.innerHTML,/Faces on this die/);
  await press('huClose');assert.equal(saved(),previous);
});

test('rolling a single row enables its hold targets and preserves Info for both rows',async t=>{
  const {game,render,press,saved}=screenFixture(t);
  await render(handNew(28,true),'one-row-controls');
  await press('huRollNumbers');
  const buttons=[...game.innerHTML.matchAll(/<button[^>]*data-do="huHold"[^>]*>/g)].map(m=>m[0]);
  assert.equal(buttons.length,8);
  assert(buttons.slice(0,3).every(b=>b.includes(' disabled')));
  assert(buttons.slice(3).every(b=>b.includes('aria-pressed="false"')&&!b.includes(' disabled')));
  let previous=saved();await press('huHold',{n:'0'});assert.equal(saved(),previous);
  await press('huInspect',{n:'0'});await press('huClose');assert.equal(saved(),previous);
  await press('huHold',{n:'4'});await press('huRollAction');
  assert.equal(handImport(saved()).rollsUsed,2);
  assert.equal(handImport(saved()).dice[4].held,true);
  previous=saved();await press('huInspect',{n:'4'});await press('huClose');assert.equal(saved(),previous);
});

test('the playable screen ties badges to the actual dice, shows the forecast and only equips assigned weapons',async t=>{
  const {render}=screenFixture(t);
  const linked=revealed(['rifleman','rifle','marksman']);
  const main=await render(linked,'linked');
  const dice=[...main.matchAll(/<button\b[^>]*data-do="huHold"[^>]*>/g)].map(match=>match[0]);
  assert.equal(dice.length,9);
  function marked(attribute){
    return dice.filter(tag=>tag.includes(attribute+'="true"')).map(tag=>Number(tag.match(/data-n="(\d+)"/)[1]));
  }
  assert.deepEqual(marked('data-hu-linked'),[1,7,8]);
  assert.deepEqual(marked('data-hu-match'),[7,8]);
  assert.equal(marked('data-hu-counted').length,5);
  assert.match(main,/class="huEquation"/);assert.match(main,/huAttackForecast/);
  assert.match(main,/<strong>62 attack<\/strong>/);
  assert.match(main,/\(40 squad \+ 10 dice bonus\) × 1.25/);
  assert.match(main,/62 to armor · 0 to health/);
  assert.match(main,/\+30 damage/);
  assert.match(main,/0 · No free soldier/);
  assert.match(main,/8 dice · hits on 5\+/);
  assert.doesNotMatch(main,/data-do="huAim"|data-do="huTarget"/);
  assert.match(main,/\d+ pips · (?:\+10 damage|\d+ short of \+10)/);
  assert.equal((main.match(/data-weapon="rifle"/g)||[]).length,1);
  assert.doesNotMatch(main,/data-weapon="marksman"/);
  assert.match(main,/data-do="huLinks"/);

  const miss=await render(revealed(['mortar','rifle','marksman']),'miss');
  assert.match(miss,/No soldier · 0 damage/);
  assert.match(miss,/data-do="huAttack"[^>]*>[^<]*End hand/i);
  assert.match(miss,/data-weapon="standard"/);
  assert.doesNotMatch(miss,/data-weapon="(?!standard")|data-hu-linked="true"/);
});

test('each contribution is attributed once and the enemy roll can be reopened after the next throw',async t=>{
  const {render}=screenFixture(t);
  const run=revealed(['rifleman','rifle','marksman']);
  const model=handPreview(run);
  const totalFor=slot=>model.baseTerms.filter(term=>term.slot===slot).reduce((sum,term)=>sum+term.value,0);
  assert.deepEqual([0,1,2].map(totalFor),[1,3,0]);
  assert.equal(model.base,[0,1,2].map(totalFor).reduce((left,right)=>left+right));
  const report=handAttack(run);
  const result=await render(run,'after-enemy-reply');
  assert.match(result,/data-do="huLast"/);
  assert.match(result,new RegExp(report.enemyHits+' hits? − '+report.blockedHits+' blocked = '+report.losses+' troops? lost'));
  assert(handRoll(run,'both'));
  const next=await render(run,'next-volley');
  assert.match(next,/data-do="huLast"[^>]*><b>Last reply ›<\/b>/);
});

test('attack breakdown names the exact sources of armor penetration and cover',async t=>{
  const {render,press,body}=screenFixture(t);
  const run=revealed(['rally','spotter','flank'],[2,2,2,4,5,6]);
  const main=await render(run,'two-pierce-sources');
  assert.match(main,/35 attack/);
  assert.match(main,/5 to armor · 30 to health/);
  await press('huDetails');
  assert.match(body.innerHTML,/30 bypassed armor \(Aim 10 \+ Spotter \(Three of a kind\) 20\)/);
  assert.match(body.innerHTML,/Cover blocks up to 1 hit \(Rally \+1\)/);
});

test('Roll both reports holds across the rows and animates only the loose dice',async t=>{
  const {game,render,rollBoth}=screenFixture(t);
  const run=revealed(['rifleman','rifle','marksman']);
  for(const slot of [0,7,8])assert(handHold(run,slot));
  const initial=await render(run,'mixed-holds');
  assert.match(initial,/<b>Roll both<\/b><small>6 loose · 3 held<\/small>/);

  const rollingSlots=()=>[...game.innerHTML.matchAll(/class="[^"]*\btdRolling\b[^"]*" data-n="(\d+)"/g)].map(m=>Number(m[1]));
  await rollBoth();
  assert.deepEqual(rollingSlots(),[1,2,3,4,5,6]);
  await rollBoth();
  assert.match(game.innerHTML,/data-do="huRollBoth"[^>]*disabled[^>]*><b>Roll both<\/b><small>Throws spent/);
  assert.match(game.innerHTML,/data-n="0"[^>]+Held\. Final throw\. Holds locked/);

  for(const slot of [1,2,3,4,5,6])assert(handHold(run,slot));
  const allHeld=await render(run,'all-held');
  assert.match(allHeld,/data-do="huRollBoth"[^>]*disabled[^>]*><b>Roll both<\/b><small>0 loose · 9 held/);

  const old=legacyCompany(9);
  assert(handRoll(old,'both'));
  old.dice.pop();
  for(let slot=0;slot<old.dice.length;slot++)assert(handHold(old,slot));
  const legacy=await render(old,'eighth-die-held');
  assert.match(legacy,/<b>Roll both<\/b><small>1 loose · 8 held/);
  await rollBoth();
  assert.deepEqual(rollingSlots(),[8]);
});

test('stacked Scout upgrades and two matching cover tactics save the full 11-cover reply',()=>{
  const run=handNew(8);
  for(let position=0;position<5;position++){
    revealed(['medic','smoke','precision'],pair,run);
    run.armor=0;run.enemyHP=10;
    assert(handAttack(run).win);assert(handAdvance(run,'scout'));
  }
  assert.equal(run.upgrades.scout,5);
  revealed(['rally','smoke','flank'],[1,1,3,3,5,6],run);
  const p=handPreview(run);
  assert.equal(p.pattern.key,'twoPair');
  assert(p.specials[0].link.active&&p.specials[1].link.active);
  assert.equal(p.linkCover,2);assert.equal(p.cover,11);
  assert.equal(handAttack(run).losses,0);assert.deepEqual(handImport(handExport(run)),run);
});

test('field purchases and the order deployed on this operation appear in Company kit',async t=>{
  const {render,press,body,saved}=screenFixture(t);
  const run=handNew(44,true);
  run.operationRecord={best:2,finished:{l1:0}};
  run.headquarters={owned:['dugIn'],equipped:'dugIn'};
  run.hqCard='quartermaster';
  await render(run,'field-kit');
  await press('huShop');await press('huBuyGear',{id:'carbine'});await press('huClose');
  await press('huKit');
  assert.equal(handImport(saved()).shop.items.carbine.rank,1);
  assert.match(body.innerHTML,/data-gear="carbine".*?Carbine.*?Rank 1.*?\+5 attack/);
  assert.match(body.innerHTML,/data-order="quartermaster".*?Quartermaster.*?Deployed order/);
  assert.doesNotMatch(body.innerHTML,/Standard issue|Prepared positions/);
});

test('invalid pasted saves stay editable with feedback inside the open modal',async t=>{
  const {render,press,body,backup,sheetNotice,notice,dialog,saved}=screenFixture(t);
  await render(handNew(45,true),'backup-feedback');
  const before=saved();
  await press('huBackup');backup.value='unfinished save';
  await press('huSaveRead');
  assert(dialog.open);
  assert.match(body.innerHTML,/class="huSheetNotice" role="status"/);
  assert.match(sheetNotice.textContent,/could not be read/);
  assert.equal(notice.textContent,'');
  assert.equal(saved(),before);
  assert.equal(backup.value,'unfinished save');
});

test('a promotion and shop purchase preserve the debrief, its shop opener and the next-action button',async t=>{
  const {game,render,body,press,saved}=screenFixture(t);
  const run=handNew(0,true);
  while(run.phase==='battle'){
    handRoll(run,'both');handAttack(run);
  }
  assert.equal(run.phase,'reward');
  await render(run,'debrief-scroll');
  const originalGame=game.innerHTML;
  Object.defineProperty(game,'innerHTML',{get:()=>originalGame,set:()=>assert.fail('Replacing the debrief loses its scroll position')});

  const choices=['recruit','training','scout','fieldSix'].map(id=>({
    dataset:{id},pressed:'false',setAttribute(key,value){assert.equal(key,'aria-pressed');this.pressed=value;}
  }));
  const wallet={querySelector:()=>null,setAttribute(){}},advance={disabled:true};
  game.querySelectorAll=selector=>selector.includes('huReward')?choices:[wallet];
  game.querySelector=selector=>selector.includes('huAdvance')?advance:null;
  await press('huReward',{id:'fieldSix'});
  assert.deepEqual(choices.map(el=>el.pressed),['false','false','false','true']);
  assert.equal(advance.disabled,false);

  const panel={},scroll={scrollTop:197},notice={},training={disabled:false,focus:options=>{training.focused=options;}};
  const dialog=document.querySelector('#dialog');
  dialog.classList={remove(){}};
  body.querySelector=selector=>({'.hsDepot':panel,'.triScroll':scroll,'.huSheetNotice':notice,
    '.hsDepot button[data-id="pip6"]':training})[selector]||null;
  await press('huShop');
  scroll.scrollTop=197;
  const fundsBefore=handImport(saved()).shop.supply;
  await press('huBuyGear',{id:'pip6'});
  assert.match(panel.outerHTML,/Six face · Train II/);
  assert.equal(scroll.scrollTop,197);
  assert.equal(wallet.textContent,'Field shop · '+(fundsBefore-4)+' Supply');
  assert.deepEqual(training.focused,{preventScroll:true});
  assert.equal(handImport(saved()).shop.items.pip6.rank,1);
});
