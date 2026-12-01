import { COMPANY_CARDS, attackIntent, companyEnemy } from './company.mjs';
import { escortOpen, escortPay, routeSite, ROUTE_RULES } from './companyroute.mjs';

function meter(value,max,pending=0){
  return '<div class="crossMeter" aria-hidden="true"><i style="width:'+100*value/max+'%"></i><em style="width:'+100*Math.min(pending,max-value)/max+'%"></em></div>';
}
export function crossingTrack(s){
  const site=routeSite(s.sector,s.route?.road),done=site.index+(s.phase==='draft'?1:0);
  const pips=Array.from({length:4},(_,i)=>'<i class="'+(i<done?'crossDone':i===done?'crossHere':'')+'"></i>').join('');
  return '<div class="crossTrack"><span>'+site.destination+' · '+done+'/4</span><span class="crossPips" aria-hidden="true">'+pips+'</span></div>';
}
export function escortReward(s,loss=0){
  const pay=escortPay(s,loss);
  return [pay.troops?'+'+pay.troops+' troops':'',pay.credits?'+'+pay.credits+(pay.credits===1?' credit':' credits'):''].filter(Boolean).join(', ');
}
export function crossingPanel(s){
  const site=routeSite(s.sector,s.route?.road),r=s.route,open=escortOpen(s),incoming=attackIntent(s);
  const ready=Math.min(incoming,s.guard,r.goal-r.progress);
  const clock=r.window-s.round+1;
  const prize=site.checkpoint&&r.drill<ROUTE_RULES.trainingCap?'+1 strike this run':'';
  const convoyPrize=site.checkpoint&&r.screen<ROUTE_RULES.trainingCap?'+1 block this run':'';
  return '<section class="ccEnemy crossPanel"><div class="crossTitle"><h2>'+site.name+'</h2><small>'+companyEnemy(s).name+'</small></div>'+
    '<div class="crossGoals"><div class="crossGoal"><b>Break through</b>'+meter(s.enemy.max-s.enemy.hp,s.enemy.max)+'<strong>'+s.enemy.hp+' damage left</strong><small>Next fight: opening critical</small>'+(prize?'<small>'+prize+'</small>':'')+'</div>'+
    '<div class="crossGoal crossEscort'+(open?'':' crossGone')+'"><b>Escort convoy</b>'+meter(r.progress,r.goal,open?ready:0)+'<strong>'+(open?'Block '+(r.goal-r.progress)+' more':'Convoy departed')+'</strong><small>'+(open?escortReward(s)+' · '+clock+(clock===1?' round':' rounds'):'Break through to advance')+'</small>'+(open&&convoyPrize?'<small>'+convoyPrize+'</small>':'')+'</div></div>'+
    '<p class="ccThreat" role="status">Enemy attacks for <b>'+incoming+'</b> after card two.'+(s.guard?' <b>'+Math.min(s.guard,incoming)+'</b> blocked.':'')+'</p></section>';
}
export function crossingHint(s){
  if(s.orders===1){
    const chosen=COMPANY_CARDS[s.used.id].name;
    if(s.mark&&s.echo)return 'Mark and repeat ready. Pick a finisher.';
    if(s.echo)return 'Your next eligible card plays twice.';
    if(s.mark)return 'Enemy marked. Your next strike hits harder.';
    if(s.guard&&escortOpen(s))return Math.min(s.guard,attackIntent(s))+' convoy block ready.';
    return chosen+' played. The card you leave stays in hand.';
  }
  if(s.route.supportSpent && /^(Relay|Hospital) called\./.test(s.last))return s.last;
  if(s.route.receipt){
    const e=s.route.receipt;
    return 'Last round: '+e.blocked+' blocked, '+e.loss+' troops lost.'+(e.gained?' Convoy '+s.route.progress+'/'+s.route.goal+'.':'');
  }
  if(s.route.entry==='assault')return 'Your breakthrough marked this enemy. Strike for a critical.';
  if(s.route.entry==='escort')return 'Convoy arrived. Pick a new crossing objective.';
  return 'Finish either objective to take this crossing.';
}
export function crossingReport(s){
  const r=s.route.result,site=routeSite(s.sector,s.route?.road);
  const title=site.name+(r.method==='assault'?' taken':' crossed');
  const cause=r.method==='assault'?COMPANY_CARDS[r.card].name+' dealt '+r.hit+' damage before return fire.':'Blocked '+r.warded+' on the last attack. The convoy got through.';
  const gain=r.method==='assault'?'Next enemy starts marked for a critical.':'Troops '+r.before+' → '+s.troops+'.'+(r.lost?' Lost '+r.lost+', rescued '+r.enlisted+'.':'')+(r.credits?' Surplus supplies earned '+r.credits+' credits.':'');
  const support=site.index===1&&s.route.road?(s.route.road==='relay'?'Relay secured · one free mark':'Hospital secured · up to 4 replacements')+' through '+site.destination+'.':'';
  return {title,cause,gain,support,training:r.training==='drill'?'+1 strike damage for this run.':r.training==='screen'?'+1 block on your defense cards for this run.':''};
}
