// Replay identical starting states. Policies only inspect visible offers and their own inventory.
import {runPolicy} from './dice-balance.mjs';
import {newExpedition} from '../dist/js/dicegame.mjs';
import {backup,restore} from '../dist/js/dicesave.mjs';
const count=Number(process.argv[2]||500);
if(!Number.isSafeInteger(count)||count<=0)throw Error('Choose a positive seed count.');
const choices=[
 ['previous','standard',false,{}],['direct','standard',true,{}],
 ['escort','standard',true,{cache:'escort'}],['pairs','standard',true,{pairs:true}],
 ['small','compact',true,{}],['hunterDirect','hunter',true,{skipDetours:true}],['hunter','hunter',true,{}],['rush','rush',true,{}],['depleted','standard',true,{depleted:true}]
];
const totals={},routes=new Set(),hands=new Set();
for(let i=0;i<count;i++){
 const seed=7919*i+3,first=newExpedition(seed,true);
 routes.add(first.sites.join('/'));hands.add([...first.hand.kit].sort().join('/'));
 let base,hunterDirect;
 for(const [name,style,commands,options] of choices){
  const {s,tally:t}=runPolicy(seed,style,true,commands,options);
  restore(backup(s));
  const a=totals[name]||={wins:0,dead:0,forced:0,starsFired:0,compassFired:0,ridge:0,time:0,troops:0,orders:0,manualWinTaps:0,losses:0,detour:0,legend:0,bothLegend:0,pairWins:0,mission:0,cache:0,sidePaid:0,baseOnly:0,otherOnly:0,lowWins:0,starsTeam:0,compassVale:0};
  const won=s.ending==='victory';
  if(won)a.wins++;else a[s.ending]++;
  if(name==='direct')base=won;
  if(name==='hunterDirect')hunterDirect=won;
  if(name==='hunter'&&t.detours){const bucket=hunterDirect?(won?'bothWon':'onlyStraight'):(won?'onlyDetour':'bothLost');a[bucket]=(a[bucket]||0)+1;}
  if(base!==undefined){a.baseOnly+=Number(base&&!won);a.otherOnly+=Number(won&&!base);}
  a.dead+=t.dead;a.forced+=t.forced;a.starsFired+=t.starsFired;a.compassFired+=t.compassFired;
  a.orders+=t.orders;a.manualWinTaps+=commands?0:t.single*2+t.pair*3;a.losses+=s.losses;a.detour+=t.detours;
  a.legend+=Number(t.legend>0);a.bothLegend+=Number(t.legend===2);a.pairWins+=s.wins.pair;a.cache+=(t.escort||0)+(t.stay||0);
  a.mission+=t.mission||0;a.sidePaid+=t.side;
  a.starsTeam+=Number(s.perks.includes('stars')&&s.perks.includes('team'));a.compassVale+=Number(s.perks.includes('compass')&&s.perks.includes('vale'));
  a.lowWins+=Number(won&&s.troops<=4);
 }
}
console.log(JSON.stringify({count,openings:routes.size,hands:hands.size,totals},null,2));
