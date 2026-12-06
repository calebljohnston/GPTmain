import {handFaces,handRecipes} from './hand-dice.mjs';

const handLinkEffects={base:'+10 base damage',pierce:'Pierce 20',cover:'+1 cover',ground:'+1 ground',heal:'Recover 1'};
const handLinkRecipes=[
  ['sapper','fullHouse','pierce'],['burstRifle','largeStraight','base'],
  ['rifleman','largeStraight','base'],['medic','twoPair','heal'],['carbine','smallStraight','ground'],
  ['mortar','fullHouse','base'],['advance','smallStraight','ground'],['rally','twoPair','cover'],
  ['scout','pair','ground'],['spotter','triple','pierce'],['rifle','pair','base'],
  ['bazooka','triple','pierce'],['crossfire','twoPair','base'],['smoke','twoPair','cover'],
  ['engineer','fullHouse','pierce'],['veteran','quads','base'],['marksman','pair','base'],
  ['automatic','triple','base'],['flank','smallStraight','ground'],['precision','fullHouse','base']
];
export const handFaceLinks=Object.fromEntries(handLinkRecipes.map(([face,pattern,type])=>[
  face,{pattern,type,label:handRecipes.find(r=>r.key===pattern).name,effect:handLinkEffects[type]}
]));

export const skirmishLinks=Object.fromEntries(Object.entries(handFaceLinks).map(([face,link])=>{
  const pattern=({pair:'triple',twoPair:'fullHouse'})[link.pattern]||link.pattern;
  return [face,{...link,pattern,label:handRecipes.find(r=>r.key===pattern).name,effect:link.effect.replace('base damage','damage')}];
}));
export function handSpecialPlan(faces,pattern,classic=pattern?.classic,supply=false){
  const links=classic?skirmishLinks:handFaceLinks;
  const specials=faces.map((face,slot)=>({slot,face,kind:handFaces[face]?.kind||'special',partner:null,active:false,rule:'',link:null}));
  const people=specials.filter(s=>s.kind==='person');
  const weapons=specials.filter(s=>s.kind==='weapon');
  for(let i=0;i<Math.min(people.length,weapons.length);i++){
    weapons[i].partner=people[i].slot;
    people[i].partner=weapons[i].slot;
  }
  const soldier=people[0];
  const fieldSix=specials.some(s=>s.face==='pip6');
  const fieldSixMode=fieldSix?(pattern?(pattern.usedAction?'number':'aim'):'pending'):null;
  const activeFaces=[];
  for(const s of specials){
    const partner=s.partner===null?null:handFaces[specials[s.partner].face].name;
    if(s.kind==='person'){
      s.active=true;s.rule=partner?'Carries '+partner:supply?'Standard sidearm':'Carries a standard rifle';
    }else if(s.kind==='weapon'){
      s.active=!!partner;s.rule=partner?'Carried by '+partner:people.length?'No free soldier':'Needs a soldier';
    }else if(s.kind==='tactic'){
      const utility=['smoke','advance','rally','flank'].includes(s.face);
      s.active=!!soldier||utility;s.rule=s.active?(soldier?'Supports the squad':'Company support'):'Needs a soldier';
    }else if(s.face==='pip6'){
      s.active=fieldSixMode==='number'||(fieldSixMode==='aim'&&!!soldier);
      s.rule=fieldSixMode==='number'?'Scores as a six':fieldSixMode==='pending'?'Roll numbers to resolve':soldier?'Grants Aim':'Aim needs a soldier';
    }
    if(s.active&&s.kind!=='number')activeFaces.push(s.face);
    if(links[s.face]){
      const rule=links[s.face];
      s.link={...rule,active:s.active&&pattern?.key===rule.pattern};
    }
  }
  if(fieldSixMode==='aim'&&soldier)activeFaces.push('precision');
  const matches=type=>specials.filter(s=>s.link?.active&&s.link.type===type).length;
  return {specials,activeFaces,dud:!soldier,person:soldier?.face||null,weapon:soldier?.partner!=null?specials[soldier.partner].face:null,
    tactic:activeFaces.find(f=>handFaces[f].kind==='tactic')||null,fieldSixMode,
    canFocus:!!soldier&&activeFaces.some(f=>['spotter','marksman','precision'].includes(f)),
    linkGround:matches('ground'),linkCover:matches('cover'),linkPierce:2*matches('pierce'),linkHeal:matches('heal')};
}
