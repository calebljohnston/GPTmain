// Use a disposable test origin. Restore the pre-test company's journal at the end.
import {newCompany} from '../dist/js/company.mjs';
import {addCompany, companySlots, readCompany, companyImport, COMPANY_PREFIX} from '../dist/js/companysave.mjs';
import {LEADERS,PERSONAL_GEAR} from '../dist/js/companycrew.mjs';
import {pickCard,pickReward,recipientFor} from './company-policy.mjs';
const frame=document.querySelector('iframe'),result=document.querySelector('#result'),doc=()=>frame.contentDocument;
const q=s=>doc()?.querySelector(s),click=sel=>{const el=q(sel);if(!el||el.disabled)throw Error('Missing enabled '+sel+' · '+q('main')?.innerText.slice(0,380));el.click();};
const cmd=k=>click('[data-command="'+k+'"]'),pause=()=>new Promise(r=>setTimeout(r,8));
const assert=(ok,why)=>{if(!ok)throw Error(why);},line=t=>result.textContent+='\n'+t;
const page=frame.getAttribute('src');
const read=()=>readCompany(localStorage,+localStorage.getItem(COMPANY_PREFIX+'active'));
async function until(fn,why){for(let i=0;i<450;i++){if(fn())return;await pause();}throw Error(why+' · '+q('.ccNotice')?.textContent);}
async function show(path=page){const ready=new Promise(r=>frame.addEventListener('load',r,{once:true}));frame.src=path;await ready;}
const keys=()=>Object.keys(localStorage).filter(k=>k.startsWith(COMPANY_PREFIX));
async function change(fn){
  const old=read().revision;fn();await until(()=>read().revision>old,'A play failed to save');
}
async function takeOffer(id,recipient){
  if(q('main [data-command=road-relay]'))await change(()=>cmd('road-relay'));
  await change(()=>{
    click('[data-reward="'+id+'"]');
    if(q('dialog[open] [data-command^="give-"]'))cmd('give-'+id+'-'+(recipient||recipientFor(read().s,id)));
  });
}
async function sizes(selectors){
  for(const [w,h] of [[320,568],[375,667],[390,730],[430,820],[844,390]]){
    frame.style.cssText='width:'+w+'px;height:'+h+'px';await pause();await pause();
    if(w>600&&selectors.some(x=>x.includes('reward')))continue;
    for(const sel of selectors){const els=[...doc().querySelectorAll(sel)];assert(els.length,sel);
      for(const el of els){const b=el.getBoundingClientRect();assert(b.width>=44&&b.height>=43.9&&b.top>=-1&&b.left>=-1&&b.bottom<=h+1&&b.right<=w+1,sel+' outside '+w+'×'+h+' or too small ('+[b.width,b.height,b.top,b.bottom].map(Math.round)+')');}}
  }
  frame.style.cssText='width:375px;height:667px';
}
async function run(){
  const saved=Object.fromEntries(keys().map(k=>[k,localStorage.getItem(k)]));
  const legacyKeys=Object.keys(localStorage).filter(k=>k.startsWith('foothold.deck.'));
  const legacy=Object.fromEntries(legacyKeys.map(k=>[k,localStorage.getItem(k)]));
  result.textContent='Running packaged controls…';
  try{
    keys().forEach(k=>localStorage.removeItem(k));await show();await until(()=>q('[data-command=new]'),'title');
    cmd('practice');assert(keys().length===0,'Practice wrote campaign data');
    click('[data-card=scout]');assert(q('[data-card=rifles]').textContent.includes('Break through'),'Opener omitted the winning outcome');
    click('[data-card=rifles]');assert(q('.ccPracticeEnd').textContent.includes('Next enemy starts marked'),'Winning practice result');
    cmd('practice');click('[data-card=guard]');click('[data-card=rifles]');
    assert(q('.ccPracticeEnd').textContent.includes('16 → 19'),'Defensive practice result');
    cmd('exitPractice');assert(!keys().length,'Practice created a company');
    cmd('new');await until(()=>q('[data-card=scout]'),'opening hand');
    await sizes(['[data-card]','[data-command=deck]']);line('All three cards and deck controls fit five sizes, including 320×568 and landscape.');
    await change(()=>click('[data-card=scout]'));
    const halfway=JSON.stringify(read().s),unchanged=Object.fromEntries(keys().map(k=>[k,localStorage.getItem(k)]));
    cmd('guide');const detail=[...doc().querySelectorAll('.ccExplain summary')].find(e=>e.textContent.includes('Rifle Section'));detail.click();
    assert(detail.parentElement.open&&detail.parentElement.textContent.includes('Total damage'),'No in-hand explanation');
    cmd('practice');click('[data-card=guard]');click('[data-card=rifles]');cmd('finishPractice');
    assert(q('[data-card=rifles]')&&JSON.stringify(read().s)===halfway,'Practice displaced the live hand');
    for(const [k,v] of Object.entries(unchanged))assert(localStorage.getItem(k)===v,'Practice or help wrote into the journal');
    line('Attacking and blocking practice, live card explanations and resuming the same half-played hand passed.');
    await show();cmd('resume');assert(JSON.stringify(read().s)===halfway,'Reload changed the hand');
    await sizes(['[data-card]','button.ccUsed']);cmd('deck');cmd('copy');
    const notes=q('#ccBackup').value;assert(companyImport(notes).orders===1,'copy lost the first play');cmd('close');cmd('menu');cmd('paste');q('#ccPaste').value=notes;cmd('import');await until(()=>companySlots(localStorage).length===2,'import');
    assert(JSON.stringify(read().s)===halfway,'Import changed state');
    await change(()=>cmd('rethink'));assert(read().s.enemy.hp===10&&read().s.orders===2,'Reconsider did not restore the imported first play');
    await change(()=>click('[data-card=guard]'));await change(()=>click('[data-card=rifles]'));
    assert(read().s.route.result.method==='escort'&&read().s.troops===19,'Live convoy failed');
    while(read().s.phase==='fight'){const t=read().s;await change(()=>click('[data-card="'+pickCard(t,'pairs')+'"]'));}
    await sizes(['.roadChoice']);
    await change(()=>cmd('road-relay'));await show();cmd('resume');assert(read().s.route.road==='relay','Road choice lost on reload');
    cmd('roads');await change(()=>cmd('road-hospital'));
    await sizes(['[data-reward]']);line('Reload, Notes copy/paste fallback, separate slots, first clear and reward layout passed.');
    const draftBefore=JSON.stringify(read());cmd('guide');assert(q('dialog').textContent.includes('Explain these choices'),'No camp decision guide');
    cmd('close');assert(JSON.stringify(read())===draftBefore,'Reading rewards changed the draft');
    const leader=read().s.offers.find(o=>LEADERS[o.id]).id;await takeOffer(leader);
    assert(!read().s.mark&&read().s.hand.includes('scout'),'Convoy lost its carried Observer');
    assert(read().s.hand[0]===LEADERS[leader].signature,'Signature missing from opening hand');
    while(read().s.phase==='fight'){const t=read().s;await change(()=>click('[data-card="'+pickCard(t,'pairs')+'"]'));}
    await sizes(['[data-reward]']);const item=read().s.offers.find(o=>PERSONAL_GEAR[o.id]).id;await takeOffer(item);
    assert(read().s.staff.roster[0].gear===item,'Missing equipped gear');
    if(q('[data-command=support]:not(:disabled)')){
      const before=read(),troops=before.s.troops;cmd('support');cmd('close');
      assert(read().revision===before.revision,'Preview consumed support');
      cmd('support');await change(()=>cmd('useSupport'));
      assert(read().s.troops===Math.min(24,troops+4)&&read().s.orders===2,'Field hospital call failed');
    }
    await sizes(['[data-card]','[data-command=deck]']);cmd('deck');
    assert(q('dialog').textContent.includes(PERSONAL_GEAR[item].name),'Gear not in crew roster');cmd('copy');
    assert(companyImport(q('#ccBackup').value).staff.roster[0].gear===item,'Notes lost equipped item');cmd('close');
    const promotedCompany=JSON.stringify(read().s);await show();cmd('resume');assert(JSON.stringify(read().s)===promotedCompany,'Reload lost staff');
    let moves=0;
    while(read().s.phase!=='lost'&&moves++<100){
      const t=read().s;
      if(t.phase==='fight'){await change(()=>click('[data-card="'+pickCard(t,'pairs')+'"]'));continue;}
      if(q('main [data-command=road-relay]'))await change(()=>cmd('road-relay'));
      if(t.staff.roster.length===2&&t.offers.some(o=>PERSONAL_GEAR[o.id])){
        const second=t.staff.roster[1].id;
        cmd('deck');cmd('assign-'+item);await change(()=>cmd('wear-'+item+'-'+second));
        await until(()=>q('[data-command="assign-'+item+'"]'),'Reassigned gear roster');cmd('close');
        assert(read().s.staff.roster[1].gear===item&&read().s.staff.roster[0].gear===null,'Gear transfer duplicated an item');
        const gear=t.offers.find(o=>PERSONAL_GEAR[o.id]).id;click('[data-reward="'+gear+'"]');cmd('close');
        assert(JSON.stringify(read().s.offers)===JSON.stringify(t.offers),'Cancel consumed a draft');
        await takeOffer(gear,t.staff.roster[0].id);assert(read().s.staff.roster[0].gear===gear,'Second wearer selection failed');break;
      }
      const recruit=t.offers.find(o=>LEADERS[o.id]);await takeOffer(recruit?recruit.id:pickReward(t,'pairs'));
    }
    assert(read().s.staff.roster.length===2&&read().s.staff.gear.length>=2,'Secondment test ended early');
    line('Two leaders recruited; gear assigned, moved and restored through Notes. Cancel left the draft open.');
    for(const [index,policy] of ['left','pairs','damage','pairs','left','pairs'].entries()){
      const slot=addCompany(localStorage,newCompany(13+index*7919,'line',index===0));localStorage.setItem(COMPANY_PREFIX+'active',slot.id);
      frame.style.cssText='width:320px;height:568px';await show();cmd('resume');let plays=0;
      while(read().s.phase!=='lost'&&plays<360){
        const t=read().s;
        const buttons=[...doc().querySelectorAll(t.phase==='draft'?'[data-reward], .roadChoice':'[data-card], [data-command=rethink]')];
        for(const b of buttons){const rect=b.getBoundingClientRect();assert(rect.height>=44&&rect.bottom<=569,'sector '+t.sector+' at 320×568: '+b.textContent+' ends at '+Math.round(rect.bottom)+' (‘'+q('main').innerText.replaceAll('\n',' ').slice(0,330)+'’)');}
        if(t.phase==='draft')await takeOffer(pickReward(t,policy));
        else {await change(()=>click('[data-card="'+pickCard(t,policy)+'"]'));plays++;}
      }
      const s=read().s;assert(s.troops===0&&q('.ccEnd'),'No ending');line(policy+' · '+s.cleared+' sectors cleared · '+plays+' card taps · 0 troops');
    }
    const count=companySlots(localStorage).length;
    cmd('new');if(q('[data-command=kit-signals]'))cmd('kit-signals');await until(()=>companySlots(localStorage).length>count,'restart');
    assert(read().s.sector===1&&read().s.troops===16,'Restart carried the old field state');
    cmd('menu');cmd('saves');cmd('slot-1');assert(JSON.stringify(read().s)===halfway,'Original mid-hand save lost');
    cmd('menu');cmd('legacy');await until(()=>q('[data-action=startGame]'),'legacy');click('[data-action=companyMenu]');await until(()=>q('.ccHome'),'return from legacy');
    for(const [k,v] of Object.entries(legacy))assert(localStorage.getItem(k)===v,'Changed existing Iron Vale journal');
    line('Fresh run, unlocked starter, earlier slot, and Iron Vale return passed.');line('PASS');
  }catch(e){line('FAIL · '+e.message);console.error(e);}
  finally{keys().forEach(k=>localStorage.removeItem(k));for(const [k,v] of Object.entries(saved))localStorage.setItem(k,v);await show();}
}
document.querySelector('#run').onclick=async e=>{e.target.disabled=true;await run();document.querySelector('#run').disabled=false;};
