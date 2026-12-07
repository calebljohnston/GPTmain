import {triFaces,triSides} from './triad-rules.mjs';

// A roll rotates the actual six-face die. Each opposite pair stays together
// as the selected face comes forward, including when a side repeats.
export const tdNormals=['rotateY(0deg)','rotateY(90deg)','rotateX(90deg)','rotateX(-90deg)','rotateY(-90deg)','rotateY(180deg)'];
export const tdUpright=['rotateY(0deg)','rotateY(-90deg)','rotateX(-90deg)','rotateX(90deg)','rotateY(90deg)','rotateY(180deg)'];
const tdPortraits={courier:7,recruit:0,sapper:5,rifleman:0,scout:1,engineer:2,medic:3,spotter:4,veteran:6};
const tdFamilyNames={person:'Troop',weapon:'Weapon',number:'Number',tactic:'Tactic'};
const tdPips=[[],[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]];
const tdEsc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const tdEquipment={
  pistol:'<g transform="rotate(-18 21 21)"><path d="m7 14 2-2h4v2h21v7h-6c-1 5-4 7-9 6l-4 8-7-3 5-12-5-1z"/><path class="tdSteel" d="M8 14h26v4H8z"/><path class="tdFine" d="M14 15v2m3-2v2m4 4h4c-1 2-2 3-6 3"/></g>',
  burstRifle:'<path d="m3 31 11-12 5 1 3-4 12-6 4 5-15 9-2 7-4 1-1-8-8 11z"/><path class="tdSteel" d="m18 17 12-9 3 1 4-3 2 3-17 13z"/><path class="tdFine" d="m23 16 5-3m-2 5 6-4"/>',
  rifle:'<path d="M4 31 15 19l4 1 4-4 10-2 2 3-10 4-4 4-3-1-8 12z"/><path class="tdSteel" d="m20 17 17-9 2 3-17 10z"/><path class="tdFine" d="m25 15 11-6"/>',
  carbine:'<path d="m5 28 10-8 4 1 5-6 9-4 3 4-10 5-1 7-4 2-2-6-9 10z"/><path class="tdSteel" d="m23 16 10-8 2 1 3-1 2 3-14 9z"/><path class="tdFine" d="m26 16 9-5"/>',
  marksman:'<path d="m3 32 12-11 4 1 5-5 8-3 2 3-8 4-7 5-3 1-8 8z"/><path class="tdSteel" d="m18 20 19-13 2 3-20 14z"/><path class="tdSteel" d="m18 11 9-5 2 4-9 5z"/><path d="m23 13 1 3"/>',
  automatic:'<path d="m3 27 9-7 5 1 4-5 13-6 4 6-14 8-3 8-4-1 1-8-11 10z"/><path class="tdSteel" d="m18 18 12-8 3 1 5-3 2 4-17 11z"/><path class="tdFine" d="m26 16 8-5"/>',
  bazooka:'<path class="tdSteel" d="m4 24 5 9 28-17-5-8z"/><path d="m5 24 3-2 6 9-4 3zM15 23l6-4 2 6-4 3z"/><path class="tdFine" d="m14 25 16-10"/><path class="tdSteel" d="m31 8 3-2 6 10-3 2z"/>',
  mortar:'<path class="tdSteel" d="m11 8 8-4 9 23-8 4z"/><path d="m13 16 8-3 2 4-8 3zM25 23l5 1 6 11h-5zM20 28l6 2-9 6h-8z"/><path class="tdFine" d="m14 9 4-2"/>'
};
const tdTactics={
  counter:'<path d="M5 17 19 5v8c12 0 17 7 18 22-5-10-10-14-18-14v7z"/>',
  salvage:'<path d="m5 15 16-8 16 8-16 8zM6 19l13 7v11L6 30zm17 7 13-7v11l-13 7z"/>',
  smoke:'<path d="M5 27c-3-5 0-9 5-9-2-5 2-9 7-8 1-7 13-7 14 1 5-1 9 5 5 10 6 6 1 12-5 11H12z"/><path class="tdFine" d="M12 23c0-4 3-6 6-5m4-5c4-3 8 0 7 3"/>',
  advance:'<path d="m5 11 7-4 13 14-13 14-7-4 10-10z"/><path d="m20 11 6-4 13 14-13 14-6-4 10-10z"/>',
  crossfire:'<path d="m3 32 14-14 5 4L8 36zM25 15l9-10 4 1-2 8-7 6zM3 7l7-1 10 10-5 5L4 13zM21 25l5-5 12 12-5 5z"/>',
  flank:'<path d="M5 30v-6c0-10 7-16 17-16h4V3l12 9-12 9v-6h-4c-6 0-10 3-10 9v6z"/><path d="M5 33h7v4H5z"/>',
  rally:'<path d="M8 5h4v32H8zM14 7c6-5 12 5 21 0l-3 8 3 7c-8 6-15-4-21 0z"/>',
  precision:'<circle cx="21" cy="21" r="13" fill="none" stroke="currentColor" stroke-width="4"/><path d="M19 2h4v12h-4zM19 28h4v12h-4zM2 19h12v4H2zM28 19h12v4H28z"/><circle cx="21" cy="21" r="3"/>'
};
const tdSeal={
  person:'<path d="M6 23h30v3H6zm3-2c0-8 4-13 11-14l1 7 2-7c7 2 10 7 10 14zm7 7h12c-1 6-10 8-12 0z"/>',
  weapon:'<path d="m5 30 11-12 4 2 13-12 4 4-15 13-3-1-9 10z"/>',
  number:'<circle cx="12" cy="12" r="5"/><circle cx="21" cy="21" r="5"/><circle cx="30" cy="30" r="5"/>',
  tactic:'<path d="m21 5 15 16-15 16L6 21zm0 8-7 8 7 8 7-8z" fill-rule="evenodd"/>'
};
function tdIcon(detail){
  return '<svg class="tdGlyph" viewBox="0 0 42 42" aria-hidden="true" focusable="false" fill="currentColor">'+detail+'</svg>';
}
export function tdStamp(id,kind,blank){
  if(blank)return '<span class="tdBlankStamp">'+tdIcon(tdSeal[kind])+'</span>';
  const f=triFaces[id]||{kind};
  if(f.kind==='number'){
    return '<span class="tdPips">'+tdPips[f.value].map(n=>'<i style="grid-area:'+Math.ceil(n/3)+'/'+((n-1)%3+1)+'"></i>').join('')+'</span>';
  }
  if(f.kind==='person'){
    return '<span class="tdPortrait" style="--td-portrait:'+tdPortraits[id]*12.5+'%"></span>';
  }
  return tdIcon((f.kind==='weapon'?tdEquipment:tdTactics)[id]||tdSeal[kind]);
}

export function triadDie(die,index,{rolling=false,canHold=false,inspect=false,assignment='',assignmentLabel='',cue='',focused=false}={}){
  const faces=triSides[index],kind=die.kind,label=tdFamilyNames[kind];
  const side=die.face===null?-1:faces.indexOf(die.face);
  const blank=side<0,up=Math.max(side,0),face=blank?null:triFaces[die.face];
  const caption=blank?label+' die':face.kind==='number'?String(face.value):face.short||face.name;
  const action=blank?'Awaiting roll':inspect?'Inspect die':canHold?(die.held?'Held. Release die':'Hold die'):'Set';
  const name=[label+' die '+(index+1),face?.name,cue,assignmentLabel||assignment,action].filter(Boolean).join('. ');
  const panels=faces.map((id,k)=>'<i class="tdFace'+(k===up?' tdUp':'')+'" style="--td-normal:'+tdNormals[k]+'">'+tdStamp(id,kind,blank)+'</i>').join('');
  const state=(die.held?' tdHeld':'')+(focused?' tdFocused':'')+(!blank&&cue?' tdScored':'');
  const slot=String(assignment).match(/#([123])/);
  const badge=assignment?'<span class="tdAssign" data-slot="'+(slot?slot[1]:'unit')+'">'+tdEsc(assignment)+'</span>':'';
  const anchor=die.held?'<span class="tdHoldMark" aria-hidden="true">✓</span>':'';
  return '<button type="button" class="tdDie td-'+kind+state+(blank?' tdPending':'')+(rolling&&!die.held&&!blank?' tdRolling':'')+'" data-do="triadHold" data-n="'+index+'" aria-label="'+tdEsc(name)+'"'+
    (focused?' aria-current="true"':'')+(!inspect?' aria-pressed="'+Boolean(die.held)+'"':'')+(!canHold&&!inspect?' disabled':'')+' style="--td-delay:'+(index%4)*26+'ms;--td-lean:'+[-3,2,-1,3,-2,2,1,-2][index]+'deg">'+
    '<span class="tdDock" aria-hidden="true"><span class="tdShadow"></span><span class="tdThrow"><span class="tdPose"><span class="tdCore" style="--td-up:'+tdUpright[up]+'">'+panels+'</span></span></span>'+badge+anchor+'</span>'+
    '<span class="tdLabel"><span class="tdCaption">'+tdEsc(caption)+'</span>'+(!blank&&cue?'<span class="tdCue">'+tdEsc(cue)+'</span>':'')+'</span></button>';
}
