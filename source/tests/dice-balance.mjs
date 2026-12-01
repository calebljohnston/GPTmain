// Three deterministic policies using only dice and choices visible to the player.
import {newExpedition,pickSite,pack,deploy,duel,jobOpen,attack,gear,gearReason,nextRollCost,endRoll,completeJob,buy,nextDay} from '../dist/js/dicegame.mjs';
import {SITES,JOBS} from '../dist/js/dicecontent.mjs';
import {pathToFileURL} from 'node:url';
import {battleAction} from './dice-policy.mjs';
export function runPolicy(seed,style,returning=false){
  const s=newExpedition(seed,returning);let steps=0;
  const tally={side:0,win:0,single:0,pair:0,gear:0,empty:0,manualRolls:0,detours:0,finds:0,legend:0};
  while(s.phase!=='end'&&steps++<450){
    if(s.phase==='orders'){
      const detour=style==='hunter'&&s.find&&s.sites.includes('ridge')&&s.supplies>=1;
      if(s.find)tally.finds++;
      if(detour)tally.detours++;
      const site=detour?s.sites.find(k=>k!=='ridge'):s.sites.includes('ridge')?'ridge':style==='compact'&&s.sites.includes('hill')?'hill':s.sites.reduce((a,b)=>SITES[a].enemies<=SITES[b].enemies?a:b);
      pickSite(s,site);pack(s,'troops',Math.min(s.troops,style==='compact'?2:['standard','hunter'].includes(style)?3:s.supplies>=2?4:3));
      const pref=style==='compact'?['engineer','scout','medic','driver','rifle']:['medic','engineer','scout','driver','rifle'];
      pack(s,'squad',pref.find(k=>s.hand.squads.includes(k))||s.hand.squads[0]);
      const space=5+(s.perks.includes('truck')?1:0)-s.plan.n;
      const prefs=['jeep','signal','courier','riflekit','turn','splint','glass','regroup','wait','restock'];
      for(const k of [...s.plan.kit])pack(s,'kit',k);
      for(const k of prefs.filter(k=>s.hand.kit.includes(k)).slice(0,space))pack(s,'kit',k);
      if(style!=='rush'&&s.supplies>=(s.plan.n===4?3:1)&&(s.day<=3||detour))pack(s,'job');deploy(s);
    }else if(s.phase==='battle'){
      const [a,arg,ids,target]=battleAction(s,style);
      if(a==='attack'){const win=duel(s,arg,ids).win;if(win)tally[arg.length===1?'single':'pair']++;attack(s,arg,ids);}
      else if(a==='gear'){gear(s,arg,ids,target);tally.gear++;}
      else if(a==='job'){completeJob(s,arg);tally.side++;}
      else {if(!s.battle.enemy.some(Boolean)&&!jobOpen(s))tally.empty++;tally.manualRolls++;endRoll(s);}
    }else if(s.phase==='camp'){
      if(s.troops<6&&s.supplies>=2)buy(s,'troops');
      else if(s.shop.perk&&s.supplies>=5)buy(s,'perk');
      else if(s.shop.pool&&s.supplies>=2)buy(s,'pool');
      nextDay(s);
    }
  }
  if(s.phase!=='end')throw Error('Stalled game');
  tally.legend=s.perks.filter(k=>['stars','compass'].includes(k)).length;return {s,tally};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  for(const style of ['rush','compact','standard','flexible']){
    const total={victories:0,perks:0,days:0,losses:0,side:0,gear:0,single:0,pair:0};
    for(let i=0;i<200;i++){
      const {s,tally}=runPolicy(7919*i+3,style);
      total.victories+=Number(s.ending==='victory');total.perks+=s.perks.length;total.days+=s.day;total.losses+=s.losses;
      for(const k of ['side','gear','single','pair'])total[k]+=tally[k];
    }
    console.log(style,total);
  }
}
