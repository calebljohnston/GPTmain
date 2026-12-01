import { coords, PLACES, KITS } from './content.mjs';
import { friends, unitAt } from './engine.mjs';
import { frontActors, frontIntent, enemyReply, gunSignal, FRONT_RULES, FRONT_KITS } from './front.mjs';
import { choices } from './plays.mjs';
import { cardInfo } from './cards.mjs';
const escape=s=>String(s).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
export function frontView(s,v){
  const b=s.battle,f=b.front,{actor,target}=frontActors(s,v.unit,v.inspect);
  const offers=choices(s,actor.id,target.id);
  const reply=enemyReply(s),signal=gunSignal(s);
  const harm=friends(b).reduce((n,u)=>n+Math.min(u.hp,reply.filter(e=>e.target===u.id).reduce((v,e)=>v+e.value,0)),0);
  const warning=signal?.status==='armed'?'Salvo armed':signal?.status==='disrupted'?'Salvo stopped':'';
  const title=PLACES[b.id].name;
  const purpose=b.defend?'Hold':b.id==='depot'?'Recover stores':b.id==='ridge'?'Reach radio':b.id==='battery'?'Take battery':'Take crossing';
  const chief=signal?.caller;
  const status=f.counter?'Return shot +'+f.counter:f.encore?'Bonus hand ready':f.screen?'Screen ready':target.markedBy?'Mark · shot or march +2':'';
  const field=Array.from({length:64},(_,p)=>{
    const u=unitAt(b,p);
    return '<button data-tile="'+p+'" '+(!u?'disabled tabindex="-1"':'')+' aria-label="'+escape(coords(p)+' '+(u?u.name+' '+u.hp+' HP'+(u.side==='enemy'?' · '+frontIntent(s,u).label:''):'ground'))+'"></button>';
  }).join('');
  const squad=friends(b).map(u=>{
    const loss=reply.filter(ev=>ev.target===u.id).reduce((n,ev)=>n+ev.value,0);
    const forecast=loss?' → '+(loss>=u.hp?'down':u.hp-loss):'';
    return '<button data-unit="'+u.id+'" aria-pressed="'+(u.id===actor.id)+'">'+escape(u.name)+' ♥'+u.hp+'<em>'+forecast+'</em></button>';
  }).join('');
  const cards=offers.map(p=>{
    const price=p.refund?(p.cost+p.refund)+' spent · '+p.refund+' back':p.cost===0?'Free':p.cost+' order'+(p.cost===1?'':'s');
    const summary=p.results.join(' · ');
    return '<button class="playCard '+(p.steps.length>1?'paired ':'')+(p.finish?'winning':'')+'" data-front="'+p.key+'" aria-label="'+escape(p.name+' · '+p.ingredients+' · '+summary+(p.math?' · '+p.math:'')+' · '+price)+'"><small>'+escape(price)+'</small><strong>'+escape(p.name)+'</strong><span>'+escape(summary)+'</span><i>'+escape(p.ingredients)+(p.math?' · '+escape(p.math):'')+'</i></button>';
  }).join('');
  const keep=v.keeping?[...new Set(b.cards.hand)].filter(k=>!k.startsWith('person-')).map(k=>'<button class="playCard" data-front="'+k+'"><strong>'+escape(cardInfo(s,k).name)+'</strong><span>'+(b.cards.kept===k?'Release kept card':'Keep until next hand')+'</span></button>').join(''):'';
  const message=v.keeping?'Choose a card to keep.':!offers.length?'Ready for the enemy reply.':b.opening&&b.turn===1&&!b.cards.discard.length?'Tap a play. Its cards resolve together.':v.hint===b.last?b.last.split(' · ').slice(0,2).join(' · '):'';
  const footer=v.keeping?'<button data-action="frontKeep">Cancel</button>':'<button data-action="undo" '+(!s.undo?'disabled':'')+'>Undo</button>';
  return '<section class="arena frontArena playArena"><header class="arenaTop"><div><small>HAND '+b.turn+' · '+escape(title)+'</small><h1>'+purpose+' <b>Ground '+f.ground+'/'+f.goal+'</b></h1></div><button data-action="intel">Intel</button></header><div class="frontThreat'+(warning==='Salvo armed'?' armedSalvo':'')+'"><b>If you end · '+harm+' HP lost</b><span>'+escape([warning,chief?.hp&&s.sites[b.id].radioArmor?'Radio Armor '+s.sites[b.id].radioArmor:'',f.plates?'Armor '+f.plates:'Guard '+f.guard,status].filter(Boolean).join(' · '))+'</span></div><div class="arenaBoard"><div class="fieldwrap"><canvas id="battleboard" aria-label="Battlefield with enemy intentions"></canvas><div class="tilegrid">'+field+'</div></div></div><div class="arenaDeck frontDeck"><div class="frontCrew">'+squad+'<b>'+f.orders+(f.orders===1?' order':' orders')+'</b></div><div class="frontHand playHand '+(offers.length>3?'fourPlays':'')+'" aria-label="Available plays">'+(v.keeping?keep:cards)+'</div><div class="arenaActions">'+footer+'<span class="playHint" role="status">'+escape(message)+'</span><button class="endturn" data-action="frontEnd">'+ (f.encore?'Take bonus hand':'End hand')+(f.orders&&!v.keeping?' · keep 1 order':'')+'</button></div></div></section>';
}
export function frontIntel(s){
  const b=s.battle,deadline=b.weather==='courier'?4:3;
  const signal=gunSignal(s);
  const incoming=enemyReply(s).map(e=>escape(e.text)).join('<br>');
  return (signal?'<p><b>Greywatch gun signal</b> · The radio operator calls a salvo on odd hands. It deals '+FRONT_RULES.salvoDamage+' to each of up to two nearest soldiers before the regular attacks. Pin or defeat the operator, or spend Screen on an advance to interrupt it. '+(s.sites[b.id].radioArmor!==undefined?'The operator has '+s.sites[b.id].radioArmor+' Armor left. Hits strip it before HP. It stays worn down after retreat.':'This veteran operator’s armor absorbs 2 damage from ordinary shots. Mark or Pin bypasses it.')+'</p>':'')+'<p>Secure the position by filling Ground or defeating all defenders. Tap any play to spend the cards and orders printed on it. The result is calculated for the selected enemy. Tap a figure to change your actor or target. When you end a hand, enemies act in the order below.</p><p>'+incoming+'</p><p>A sentry blunts the first unscreened advance by 1 Ground. Outflank marks its target. An unscreened march can spend a Mark for 2 extra Ground. Pin the sentry or use a screen to bypass it. A patrol steals 1 Ground if its raid gets through Guard. A gunner charges before a heavy hit. Up to 2 unused Guard carry into the next hand. Unused Screen lasts until an advance spends it. End with any orders left to start the next hand with 4 instead of 3. Screen adds 2 Ground to Press on or Quick march. A Mark lasts until a shot spends it. Pin cancels the enemy’s order and adds 2 damage to Aimed shot.</p>'+
  (!b.defend && ['road','ridge','depot'].includes(b.id)?'<p>'+(b.recovered?'Rare draft secured on victory.':'Earn 3 Ground in one play by hand '+deadline+' to secure a rare draft on victory.')+'</p>':'')+
  '<p>A screened shot against a marked enemy spends both effects for a ×2 Sneak critical. Flat bonuses add before multiplication. Up to 2 points of critical damage beyond a knockout become Ground. Dig in earns up to 1 Armor plate per hand. A plate absorbs 1 damage that gets through Guard and lasts until used. Wounded allies healed by Shaw restore 1 order once per hand.</p><p>Last action · '+escape(b.last)+'</p><p>'+(s.gear||[]).map(k=>escape(FRONT_KITS[k]||KITS[k].text)).join('<br>')+'</p><div class="btnrow"><button class="smallbtn" data-action="frontKeep">Keep a card</button><button class="smallbtn" data-action="deckList">Deck</button><button class="smallbtn" data-action="settings">Settings</button><button class="smallbtn" data-action="retreatAsk">Retreat</button></div>';
}
