import {STARTERS} from '../dist/js/content.mjs';
import {newCampaign,loadout,dispatch,chooseFind,ready,regroup} from '../dist/js/engine.mjs';
import {fight} from './policies.mjs';
const policies=['flank','rush'];
for(const policy of policies)for(const starter of STARTERS) {
  let wins=0,missions=0,turns=0,rare=0;
  const offered=new Set(),taken=new Set();
  for(let i=0;i<24;i++)for(const route of [['road','depot','road','battery'],['road','ridge','battery']]){
    const s=newCampaign(i===0?1944:i*7919);loadout(s,starter);
    for(const id of route){
      if(!ready(s).length)regroup(s);
      if(id!=='road'&&!s.sites.road.held)break;
      dispatch(s,id);
      const result=fight(s,policy);missions++;turns+=result.turns;
      if(result.result!=='win')break;
      const a=s.sites[id].award;
      if(a&&!a.chosen){a.choices.forEach(k=>offered.add(k));if(a.choices.length===3)rare++;const pick=a.choices.at(-1);chooseFind(s,id,pick);taken.add(pick);}
    }
    if(s.won)wins++;
  }
  console.log(JSON.stringify({policy,starter,wins,attempts:48,missions,turns,rareOffered:rare,distinctOffered:offered.size,distinctChosen:taken.size}));
}
