import {rollCards,dieBases,dieFaces,damageTerm} from './roll-catalog.mjs';

function workshopArt(id){
  const c=rollCards[id];
  if(id==='m1'||id==='carbine')return '<i class="rfGun '+(id==='m1'?'longGun':'carbine')+'"></i>';
  return '<i class="sprite '+c.art+'"></i>';
}
export function faceCounts(faces){
  const counts=new Map();
  for(const id of faces)counts.set(id,(counts.get(id)||0)+1);
  return [...counts].map(([id,n])=>n+'× '+rollCards[id].name).join(' · ');
}
export function cubeModel(faces,side,color){
  const turns=['rotateY(0deg)','rotateY(90deg)','rotateX(90deg)','rotateX(-90deg)','rotateY(-90deg)','rotateY(180deg)'];
  const panels=turns.map((turn,k)=>{
    const n=k;
    return '<i class="diePlane" style="--turn:'+turn+'">'+workshopArt(faces[n])+'<b>'+(n+1)+'</b></i>';
  }).join('');
  const front=['rotateY(0deg)','rotateY(-90deg)','rotateX(-90deg)','rotateX(90deg)','rotateY(90deg)','rotateY(180deg)'][side];
  return '<span class="dieStage" aria-hidden="true" style="--enamel:'+color+'"><span class="dieSolid"><span class="dieCore" style="transform:'+front+'">'+panels+'</span></span></span>';
}
export function sideChange(r,index,id){
  const faces=dieFaces(r,Math.floor(index/6)),old=r.deck[index];
  const n=faces.filter(x=>x===id).length,m=faces.filter(x=>x===old).length;
  return rollCards[id].name+' '+n+'/6 → '+(n+1)+'/6. '+rollCards[old].name+' '+m+'/6 → '+(m-1)+'/6.';
}
export function kitTile(base,i){
  const b=dieBases[base];
  return '<button class="baseTile" data-do="baseSlot" data-n="'+i+'"><small>Die '+(i+1)+'</small>'+cubeModel(b.faces,0,b.color)+'<strong>'+b.name+'</strong><span>'+faceCounts(b.faces)+'</span><b>Change base</b></button>';
}
