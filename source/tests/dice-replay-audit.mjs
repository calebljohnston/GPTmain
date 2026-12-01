// Matched play through the same draws and rerolls until the policies choose different routes.
import {runPolicy} from './dice-balance.mjs';
import {newExpedition} from '../dist/js/dicegame.mjs';
const samples=Number(process.argv[2]||2000);
if(!Number.isSafeInteger(samples)||samples<1)throw Error('Choose a positive number of seeds.');
for(const returning of [false,true]){
 const openings=new Set(),hands=new Set();
 const tally={seeds:samples,legends:0,bothLegends:0,attempted:0,baseWins:0,hunterWins:0,bothWin:0,onlyDirect:0,onlyDetour:0,bothLose:0,clearWaveTaps:0};
 for(let i=0;i<samples;i++){
  const seed=7919*i+3,initial=newExpedition(seed,returning);
  openings.add(initial.sites.join('/'));hands.add([...initial.hand.kit].sort().join('/'));
  const direct=runPolicy(seed,'standard',returning),hunter=runPolicy(seed,'hunter',returning);
  const a=direct.s.ending==='victory',b=hunter.s.ending==='victory';
  tally.baseWins+=a;tally.hunterWins+=b;tally.legends+=hunter.tally.legend>0;
  tally.bothLegends+=hunter.tally.legend===2;tally.clearWaveTaps+=direct.tally.empty;
  if(hunter.tally.detours){
    tally.attempted++;
    tally[a&&b?'bothWin':a?'onlyDirect':b?'onlyDetour':'bothLose']++;
  }
 }
 console.log(returning?'Repeat expeditions':'First expeditions',{...tally,routePairs:openings.size,gearHands:hands.size});
}
