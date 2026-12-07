// Signatures are final-position rewards unlocked by the build actually collected.
export const signatures=[
  {id:'quickloader',name:'Quickloader',signature:true,
    prerequisites:['coil','satchel','wheel','double'],
    description:'Spend 4 or more banked attack on Fire to gain 1 Command.'},
  {id:'reprisal',name:'Reprisal',signature:true,
    prerequisites:['brass','patch','light','coil'],
    description:'Guard the whole reply while the enemy survives to bank 5 attack for next hand.'},
  {id:'detonator',name:'Detonator',signature:true,
    prerequisites:['cadence','casing','thread','signal','double'],
    description:'Link all three orders with matches or consecutive dice to deal 5 extra damage through armor.'}
];

// The first contributing piece acquired settles ties between equally invested builds.
function leadingSignature(kit,candidates){
  let best=null;
  for(const signature of candidates){
    const matches=signature.prerequisites.filter(id=>kit.includes(id));
    if(!matches.length)continue;
    const first=Math.min(...matches.map(id=>kit.indexOf(id)));
    if(!best||matches.length>best.count||(matches.length===best.count&&first<best.first)){
      best={signature,count:matches.length,first};
    }
  }
  return best;
}

export function earnedSignature(kit){
  if(signatures.some(s=>kit.includes(s.id)))return null;
  const best=leadingSignature(kit,signatures);
  return best?.count>=2?best.signature.id:null;
}

export function signaturePath(kit,id){
  const candidates=signatures.filter(s=>s.prerequisites.includes(id));
  const projected=kit.includes(id)?kit:[...kit,id];
  const best=leadingSignature(projected,candidates);
  return best?{id:best.signature.id,name:best.signature.name,count:Math.min(2,best.count),needed:2}:null;
}

function signatureProc(id,effect){
  return {id,name:signatures.find(s=>s.id===id).name,effect};
}

export function signaturePierce(kit,steps,enemyRemaining){
  const linked=steps.length===3&&steps.slice(1).every(s=>s.link==='match'||s.link==='step');
  const pierce=linked&&kit.includes('detonator')?Math.min(5,Math.max(0,enemyRemaining)):0;
  return {pierce,procs:pierce?[signatureProc('detonator',pierce+' piercing damage')]:[]};
}

export function signatureAfter(kit,{commandAfter,carryAfter,spentCarry,fullBlock}){
  const command=kit.includes('quickloader')&&spentCarry>=4&&commandAfter<2?1:0;
  const carry=kit.includes('reprisal')&&fullBlock?Math.min(5,Math.max(0,12-carryAfter)):0;
  const procs=[];
  if(command)procs.push(signatureProc('quickloader','+1 Command'));
  if(carry)procs.push(signatureProc('reprisal','+'+carry+' banked attack'));
  return {command,carry,procs};
}
