import {rollCards,dieBases,dieFaces,damageTerm,baseSides} from './roll-catalog.mjs';

function workshopArt(id){
  const c=rollCards[id];
  if(c.pip){
    const positions=[[],[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]][c.pip];
    return '<span class="dieDots">'+positions.map(n=>'<i style="grid-area:'+Math.ceil(n/3)+'/'+((n-1)%3+1)+'"></i>').join('')+'</span>';
  }
  if(c.family==='troop'){
    const portrait=['rifle','scout','sapper','medic','radio','driver','leader'].indexOf(id);
    return '<i class="diePerson" style="--portrait-x:'+portrait*12.5+'%"></i>';
  }
  if(['halftrack','bridge','cache','colors'].includes(id))return '<i class="dieProp" data-item="'+id+'"></i>';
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
    return '<i class="diePlane"'+(k===side?' data-up':'')+' style="--turn:'+turn+'">'+workshopArt(faces[n])+'</i>';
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
  const b=dieBases[base],faces=baseSides(base,true);
  const role={line:'Rifle troops · damage',arms:'Weapons · needs troops',signals:'Tactics · damage or cover',recon:'Scouts · ground',works:'Engineers · cover',support:'Supply · shop currency',numbers:'Six numbers · no troops'}[base];
  return '<button class="baseTile" data-do="baseSlot" data-n="'+i+'"><small>Die '+(i+1)+'</small>'+cubeModel(faces,0,b.color)+'<strong>'+b.name+'</strong><span>'+role+'</span><b>Change die</b></button>';
}
