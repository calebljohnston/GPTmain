import {missions,modes,newDrill,faceAt,readout,outcome,scoreTurn,rerollRow} from './rules.mjs';
import {rollCards} from '../../western-front/roll-catalog.mjs';

const table=document.querySelector('#table'),sheet=document.querySelector('#sheet');
let current=newDrill(0,18,true,'dual'),selected='high',last='',isLesson=true;
const coordinates={rifle:'0% 66.666%',scout:'50% 66.666%',sapper:'0% 100%',mark:'0% 100%',smoke:'50% 0%',cache:'100% 33.333%'};
const pipPositions=[[],[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]];
const short={rifle:'Rifle section',sapper:'Engineers',scout:'Scouts',m1:'Garand',carbine:'Carbine',mark:'Spotter',smoke:'Smoke',cache:'Supply drop'};
const modeSides={split:'Four symbol dice, three number dice. Reroll either row once.',mixed:'Each die has four symbol sides and two number-only sides.',dual:'Each of the four dice carries a symbol and a number on every side.'};
function btn(action,label,cls='',disabled=false){return '<button data-act="'+action+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+label+'</button>';}
function dicePips(n){return '<i class="pips">'+pipPositions[n].map(pos=>'<i class="pip" style="grid-area:'+Math.ceil(pos/3)+'/'+((pos-1)%3+1)+'"></i>').join('')+'</i>';}
function points(f){
 if(!f)return '';
 return [['hits','damage'],['ground','ground'],['cover','cover'],['supply','supply']].filter(([k])=>f[k]).map(([k,label])=>f[k]+' '+label).join(' · ')||'Inactive';
}
function dieMarkup(i,id,pip,f,moving){
 const s=current,c=id?rollCards[id]:null;
 const art=c?(id==='m1'||id==='carbine'?'<i class="gun"></i>':'<i class="sprite-art '+(id==='mark'||id==='smoke'?'kit':'')+'" style="--pos:'+coordinates[id]+'"></i>'):dicePips(pip);
 const identity=c?short[id]:'Number '+pip;
 return '<button class="tile '+(c?c.family:'number')+(moving?' moving':'')+'" data-act="hold-'+i+'" aria-pressed="'+s.held[i]+'" aria-label="'+identity+(c&&pip?', '+pip:'')+', '+(s.held[i]?'held':'loose')+'" '+(!s.reroll||s.done?'disabled':'')+'><span class="stamp">'+art+(c&&pip?'<b class="pipSeal">'+pip+'</b>':'')+'</span><b>'+identity+'</b>'+(c?'<small>'+points(f)+'</small>':'')+'<span class="state">'+(s.held[i]?'✓ Held':s.reroll&&!s.done?'Tap to hold':'')+'</span></button>';
}
function row(label,which,tiles,start,end){
 const s=current;
 return '<section class="row"><div class="rowHead"><h2>'+label+'</h2>'+btn('roll-'+which,s.reroll?'Reroll '+(which==='impact'?'numbers':s.mode==='split'?'symbols':'dice'):'Reroll spent','',!s.reroll||!!s.done||s.held.slice(start,end).every(Boolean))+'</div><div class="faces">'+tiles+'</div></section>';
}
function diff(x){return [[x.damage,'damage'],[x.ground,'ground'],[x.cover,'cover']].filter(([n])=>n).map(([n,t])=>'+'+n+' '+t).join(' · ');}
function risk(result){
 return result.win?'Capture now · no losses':result.fail?(result.troops?'Time runs out':'Company lost'):'Lose '+result.loss+' troop'+(result.loss===1?'':'s');
}
function reset(index,mode,seed,lesson){current=newDrill(index,seed,lesson,mode);isLesson=lesson;last='';selected='high';sheet.close();render();}
function render(motion=[]){
 const s=current,{p,opts}=readout(s);let opt=opts.find(o=>o.key===selected)||opts[0];selected=opt.key;
 const res=outcome(s,p,opt);let idx=0;
 const company=s.sides.map((_,i)=>{const {id,pip}=faceAt(s,i);return dieMarkup(i,id,pip,id?p.faces[idx++]:null,motion.includes(i));}).join('');
 const numbers=s.impact.map((v,j)=>dieMarkup(4+j,null,v,null,motion.includes(4+j))).join('');
 const kinds=[...new Set(opts.slice(1).map(o=>o.key.startsWith('run-')?'Straight':o.key.endsWith('-3')?'Triple':'Pair'))];
 const pattern=kinds.length?kinds.join(' + ')+' available':opts[0].damage?'High die':'Company only';
 const trigger=opts.length>1?'Choose effect ('+opts.length+')':'Inspect effect';
 const subtotal=String(p.damage.base+p.damage.flat)+(opt.damage?' + '+opt.damage:'');
 const math=p.damage.called>1?'Damage ('+subtotal+') ×1.5 → '+res.hit:opt.damage?'Damage '+subtotal+' = '+res.hit:res.hit+' damage';
 table.innerHTML='<header><div><p class="eyebrow">Foothold · Dice playtest</p><h1>'+s.m.name+'</h1></div><nav>'+btn('modes','Compare dice')+btn('rules','Rules')+'</nav></header>'+
 '<div class="mission"><span><b>'+s.def+' defense left</b> or <b>'+Math.max(0,s.m.ground-s.ground)+' more ground</b> to capture</span><span>'+s.troops+' troops · Turn '+s.turn+'/'+s.m.turns+'</span></div>'+
 '<div class="layout"><section class="dice '+(s.mode==='split'?'':'single')+'">'+row(s.mode==='split'?'Company dice':modes[s.mode],'company',company,0,4)+(s.mode==='split'?row('Number dice','impact',numbers,4,7):'<div class="legend">'+(s.mode==='dual'?'Matching numbers let you repeat a matching symbol.':'Number faces power the symbols you rolled.')+' '+(s.reroll?'Hold any dice you want to keep.':'')+'</div>')+'</section>'+
 '<aside>'+(s.done?'<p class="eyebrow">Drill complete</p><h2 class="pattern">'+s.done+'</h2><p class="math">'+last+'</p>'+btn('next','Next drill','gold')+btn('replay','Replay opening'): '<div><p class="eyebrow">'+modes[s.mode]+' · '+(s.reroll?'1 reroll left':'Final roll')+'</p><h2 class="pattern">'+pattern+'</h2></div>'+
 btn('effects',opt.name+' <small>'+trigger+' ›</small>','choice')+'<p class="math">'+math+'<br>'+res.ground+' ground · '+res.cover+' cover</p><p class="outcome"><b>'+risk(res)+'</b><br>Enemy threatens '+s.m.pressure+' troops.</p>'+
 btn('play','Play this roll','gold')+(last?'<p class="last" role="status">'+last+'</p>':''))+'</aside></div>';
}
function modal(title,contents){
 sheet.innerHTML='<div class="dialogHead"><h2 id="sheetTitle">'+title+'</h2>'+btn('close','Close')+'</div>'+contents;
 if(!sheet.open)sheet.showModal();
}
function rules(){
 modal('Scoring the roll','<div class="help"><p>'+modeSides[current.mode]+'</p><p><b>Single.</b> Add the highest usable number to damage. '+(current.mode==='dual'?'It must be on a face that deals damage.':'You need a face dealing damage.')+'</p><p><b>Pair / triple.</b> One '+(current.mode==='dual'?'matching ':'')+'face contributes its damage, ground and cover twice or three times.</p><p><b>Straight.</b> Three consecutive numbers double '+(current.mode==='dual'?'their faces’':'your faces’')+' ground and cover. Choose one number effect. Symbol combos still apply.</p><p>Zero defense or the ground target wins immediately. Each uncovered point of enemy pressure costs a troop. Supply has no shop in these short drills.</p></div>');
}
table.addEventListener('click',act);sheet.addEventListener('click',act);
function act(e){
 const button=e.target.closest('[data-act]');if(!button||button.disabled)return;
 const a=button.dataset.act,s=current;
 if(a==='close'){sheet.close();return;}
 if(a==='rules'){rules();return;}
 if(a==='modes'){
   modal('Compare dice','<p class="note">Switch versions to replay this drill from the same seed.</p><div class="options">'+Object.entries(modes).map(([k,v])=>btn('mode-'+k,v+(k===s.mode?' ✓':'')+'<small>'+modeSides[k]+'</small>')).join('')+'</div><p class="note">Or start a fresh drill with these dice.</p><div class="options">'+missions.map((m,i)=>btn('drill-'+i,m.name)).join('')+'</div>');return;
 }
 if(a==='effects'){
   const {p,opts}=readout(s);
   modal('Choose one effect','<div class="options">'+opts.map((o,i)=>{const r=outcome(s,p,o);return btn('select-'+i,o.name+(selected===o.key?' ✓':'')+'<small>'+(diff(o)||o.formula)+'</small><small>'+risk(r)+'</small>');}).join('')+'</div>');return;
 }
 if(a.startsWith('select-')){selected=readout(s).opts[Number(a.slice(7))].key;sheet.close();render();return;}
 if(a.startsWith('mode-')){reset(s.index,a.slice(5),s.seed,isLesson);return;}
 if(a==='replay'){reset(s.index,s.mode,s.seed,isLesson);return;}
 if(a==='next'||a.startsWith('drill-')){const id=a==='next'?(s.index+1)%3:Number(a.slice(6));reset(id,s.mode,crypto.getRandomValues(new Uint32Array(1))[0],false);return;}
 if(s.done)return;
 if(a.startsWith('hold-')&&s.reroll){const i=Number(a.slice(5));s.held[i]=!s.held[i];render();table.querySelector('[data-act="'+a+'"]').focus({preventScroll:true});return;}
 if(a.startsWith('roll-')){
   const which=a.slice(5),motion=s.held.flatMap((h,i)=>!h&&(which==='impact'?i>=4:i<4)?[i]:[]);
   if(rerollRow(s,which)){selected='high';last='Rerolled '+motion.length+' · held dice stayed put.';render(motion);}return;
 }
 if(a==='play'){
   const r=scoreTurn(s,selected);if(!r)return;
   last=r.choice.name+' → '+r.hit+' damage, '+r.ground+' ground, '+r.loss+' troops lost.';selected='high';render(s.done?[]:s.held.map((_,i)=>i));
 }
}
render();
