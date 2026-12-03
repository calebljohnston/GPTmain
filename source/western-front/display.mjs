import {cards} from './content.mjs';

const symbols={
  troop:'<path d="M3 15h18M5 15v-2a7 7 0 0 1 14 0v2M12 5v4M6 18h9l3-3"/>',
  equipment:'<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M8 8V5h8v3M3 12h18M10 12v3h4v-3"/>',
  tactic:'<path d="M4 19h3c5 0 4-13 10-13h3m-4-4 4 4-4 4M4 6h2c2 0 3 2 4 4m4 6c1 2 3 3 6 3m-4-4 4 4-4 3"/>',
  hits:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
  ground:'<path d="M5 21V3m0 1c5-4 9 4 15 0l-2 4 2 4c-6 4-10-4-15 0"/>',
  cover:'<path d="m12 3 8 3v6c0 5-5 8-8 10-3-2-8-5-8-10V6z"/>',
  troops:'<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  draw:'<rect x="8" y="7" width="12" height="14" rx="2"/><path d="M5 17H4V3h12v1"/>'
};
export function symbol(key){
  return '<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+symbols[key]+'</svg>';
}
export function familyOf(id){
  const type=cards[id].type;
  if(type==='Squad')return 'troop';
  return type==='Move'||type==='Order'?'tactic':'equipment';
}
export function familyTag(id){
  const family=familyOf(id),label={troop:'Troop',equipment:'Equipment',tactic:'Tactic'}[family];
  const subtype=cards[id].type,detail=subtype==='Squad'||subtype==='Gear'?'':' · '+subtype;
  return '<span class="familyTag '+family+'">'+symbol(family)+label+detail+'</span>';
}
export function cardFace(id,ranks={}){
  const n=ranks[id]||0;
  switch(id){
    case 'rifle':return [{hits:2+n},'With M1 equipped, add 2 hits every turn.'];
    case 'scout':return [{ground:2+n},'While leading, add '+(1+n)+' ground to each Move.'];
    case 'sapper':return [{cover:3+n},'While leading, each cover also deals 1 hit, up to '+(3+n)+'.'];
    case 'medic':return [{cover:2+n},'While leading, a Move and an Order together recover 2 troops.'];
    case 'radio':return [{cover:2+n},'While leading, two Orders in one turn add '+(4+n)+' hits.'];
    case 'driver':return [{ground:2+n},'With Half-track equipped, add '+(3+n)+' ground and 2 hits every turn.'];
    case 'leader':return [{hits:2+n},'While leading, a Move and an Order together add '+(3+n)+' ground and 3 cover.'];
    case 'm1':return [{hits:1+n},'Each turn, add '+(2+n)+' hits. Rifle section adds 2 more.'];
    case 'boots':return [{ground:1+n},'Each turn, take '+(2+n)+' more ground.'];
    case 'scope':return [{ground:1+n},'Each turn you play Spotter, take '+(3+n)+' more ground.'];
    case 'cable':return [{cover:2+n},'Finish a plan with at least 3 cover to gain '+(3+n)+' ground.'];
    case 'halftrack':return [{cover:2+n},'Each turn, add '+(3+n)+' hits and 2 cover.'];
    case 'colors':return [{cover:2+n},'Play a Troop before an Order to add 6 hits and 3 ground that turn.'];
    case 'atlas':return [{ground:2+n},'Play Spotter before a Move to add 6 ground that turn.'];
    case 'volley':return [{hits:4+n},'After Spotter, add '+(4+(ranks.mark||0))+' hits. Uses the mark.'];
    case 'mark':return [{ground:1+n},'Next Volley this turn gets +'+(4+n)+' hits. Unused mark adds '+(1+n)+' to the squad’s attack.'];
    case 'move':case 'smoke':return [id==='move'?{ground:3+n}:{cover:3+n,ground:1},'If Scouts lead, add '+(1+(ranks.scout||0))+' ground.'];
    case 'brace':return [{cover:5+n},'Protects troops from this turn’s reply.'];
    case 'rush':return [{ground:7+2*n,troops:-2},'Pay the troop cost even if you capture the position.'];
    case 'rally':return [{cover:2+n},'After a Troop card, recover up to '+(2+n)+' troops.'];
    case 'relay':return [{ground:2+n,draw:1},'The extra card arrives next turn.'];
    case 'twin':return [{},'With M1 equipped, deal '+(9+2*n)+' hits. Otherwise gain '+(5+n)+' cover and '+(3+n)+' ground.'];
  }
}
export function effectChip(axis,n){
  const name=axis==='draw'?'next draw':axis==='hits'&&n===1?'hit':axis;
  return '<span class="effectChip '+axis+'">'+symbol(axis)+(n<0?'−':'+')+Math.abs(n)+' '+name+'</span>';
}
export function cardEffects(id,ranks){
  const [effects,rule]=cardFace(id,ranks);
  return '<span class="effects">'+Object.entries(effects).map(([axis,n])=>effectChip(axis,n)).join('')+'</span><span class="cardRule">'+rule+'</span>';
}
