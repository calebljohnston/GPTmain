// The painted valley and the scene use the same survey grid. Paths are sampled
// by distance so the column moves smoothly through the switchbacks.
const wfWidth=1000,wfHeight=510;
const wfRoads={
  ridge:[[49,270],[100,266],[166,255],[226,253],[315,201],[407,143],[535,139],[669,167],[749,200],[805,248],[868,245],[920,241]],
  road:[[49,270],[100,266],[166,255],[226,253],[316,306],[410,346],[535,352],[670,324],[750,296],[805,248],[868,245],[920,241]]
};
const wfSites={
  'ridge-1':{x:430,y:92,t:'lookout',roadX:430},
  'ridge-2':{x:657,y:116,t:'block',roadX:657},
  'road-1':{x:345,y:384,t:'gate',roadX:345},
  'road-2':{x:572,y:402,t:'pit',roadX:572},
  depot:{x:922,y:245,t:'depot',roadX:909}
};
const wfMix=(a,b,t)=>a+(b-a)*t;
const wfClamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const wfEase=t=>t*t*(3-2*t);
function wfCurve(a,b,c,d,t){
  return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
}
function wfSamplePath(nodes){
  const points=[],distances=[];
  let distance=0;
  for(let i=0;i<nodes.length-1;i++){
    const a=nodes[Math.max(0,i-1)],b=nodes[i],c=nodes[i+1],d=nodes[Math.min(nodes.length-1,i+2)];
    for(let j=0;j<=24;j++){
      if(i&&j===0)continue;
      const t=j/24;
      const p={x:wfCurve(a[0],b[0],c[0],d[0],t),y:wfCurve(a[1],b[1],c[1],d[1],t)};
      const last=points[points.length-1];
      if(last)distance+=Math.hypot(p.x-last.x,p.y-last.y);
      points.push(p);distances.push(distance);
    }
  }
  return {points,distances,length:distance};
}
const wfPaths=Object.fromEntries(Object.entries(wfRoads).map(([id,nodes])=>[id,wfSamplePath(nodes)]));
function wfAt(path,distance){
  const d=wfClamp(distance,0,path.length);
  let lo=0,hi=path.distances.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(path.distances[mid]<d)lo=mid;else hi=mid;}
  const a=path.points[lo],b=path.points[hi],t=(d-path.distances[lo])/(path.distances[hi]-path.distances[lo]||1);
  return {x:wfMix(a.x,b.x,t),y:wfMix(a.y,b.y,t),angle:Math.atan2(b.y-a.y,b.x-a.x)};
}
function wfDistanceAtX(path,x){
  const i=path.points.findIndex(p=>p.x>=x);
  return i<0?path.length:path.distances[i];
}
function wfLine(g,x1,y1,x2,y2,color,width=1){
  g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();
}
function wfPoly(g,points,color,outline){
  g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=color;g.fill();
  if(outline){g.strokeStyle=outline;g.lineWidth=1;g.stroke();}
}
function wfOval(g,x,y,rx,ry,color,rotation=0){
  if(rx<=0||ry<=0)return;
  g.fillStyle=color;g.beginPath();g.ellipse(x,y,rx,ry,rotation,0,Math.PI*2);g.fill();
}
function wfPathStroke(g,path,color,width,d=path.length){
  g.beginPath();g.moveTo(path.points[0].x,path.points[0].y);
  for(let i=1;i<path.points.length&&path.distances[i]<=d;i++)g.lineTo(path.points[i].x,path.points[i].y);
  const p=wfAt(path,d);g.lineTo(p.x,p.y);g.lineWidth=width;g.strokeStyle=color;g.stroke();
}
function wfRouteMarks(g,path,selected){
  if(selected){
    g.save();g.beginPath();const points=path.points.filter(p=>p.x>232&&p.x<797);
    points.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));
    g.setLineDash([7,10]);g.lineWidth=2.6;g.strokeStyle='rgba(241,207,117,.70)';g.stroke();g.restore();
  }
  for(const frac of [.27,.52,.72,.89]){
    const p=wfAt(path,path.length*frac);
    g.save();g.translate(p.x,p.y);g.rotate(p.angle);
    g.strokeStyle=selected?'rgba(254,232,153,.94)':'rgba(230,223,193,.46)';
    g.lineWidth=selected?3.5:2.5;g.lineCap='round';g.lineJoin='round';
    g.beginPath();g.moveTo(-4,-4);g.lineTo(2,0);g.lineTo(-4,4);g.stroke();g.restore();
  }
}
// Oblique ground coordinates for terrain objects; Z has a consistent vertical.
const wfIso=(x,y,z=0)=>[x*.88-y*.59,x*.29+y*.44-z];
function wfBox(g,x,y,z,w,d,h,c){
  const a=wfIso(x,y,z),b=wfIso(x+w,y,z),e=wfIso(x,y+d,z),f=wfIso(x+w,y+d,z);
  const at=wfIso(x,y,z+h),bt=wfIso(x+w,y,z+h),et=wfIso(x,y+d,z+h),ft=wfIso(x+w,y+d,z+h);
  wfPoly(g,[e,f,ft,et],c[1]);wfPoly(g,[b,f,ft,bt],c[2]);wfPoly(g,[at,bt,ft,et],c[0]);
  wfLine(g,...et,...ft,c[3]||'#b9b398',1);
}
const wfTimber=['#ad9163','#786345','#594737','#cbb58b'];
const wfConcrete=['#a4a291','#716f60','#56594f','#bebbaa'];
const wfGreenMetal=['#708379','#43594f','#33483f','#8d9b85'];
const wfBrick=['#998169','#7d6757','#605447','#b2997b'];
function wfFlag(g,x,y,color){
  wfLine(g,x,y,x,y-25,'#333b32',2.1);
  wfLine(g,x-1,y-24,x-1,y-1,'#c3bda3',.9);
  wfPoly(g,[[x,y-24],[x+8,y-25],[x+15,y-22],[x+10,y-18],[x,y-17]],color);
  wfLine(g,x+1,y-23,x+8,y-24,'#f6d7a2',1);
}
function wfSandbag(g,x,y,angle){
  g.save();g.translate(x,y);g.rotate(angle);
  wfOval(g,0,1,7.5,3.6,'#4c493a');wfOval(g,0,0,7.3,3.1,'#a79c75');
  wfLine(g,-4,-1,3,-1.8,'#c8bc90',1.4);wfLine(g,4,-1.2,4.5,1,'#827853',1);g.restore();
}
function wfDefender(g,x,y){
  wfOval(g,x,y,4.5,2.4,'#303a32');wfOval(g,x,y-2,3.5,2.8,'#777b6a');wfOval(g,x-1,y-4,2.5,1.8,'#989987');
}
function wfShed(g,x,y,w,d,h,roof){
  wfBox(g,x,y,0,w,d,h,wfBrick);
  const r=h+7,v=y+d/2;
  wfPoly(g,[wfIso(x-3,y-2,h),wfIso(x+w+3,y-2,h),wfIso(x+w+3,v,r),wfIso(x-3,v,r)],roof[0]);
  wfPoly(g,[wfIso(x-3,v,r),wfIso(x+w+3,v,r),wfIso(x+w+3,y+d+2,h),wfIso(x-3,y+d+2,h)],roof[1]);
  for(let i=0;i<w;i+=5)wfLine(g,...wfIso(x+i,v,r),...wfIso(x+i,y+d+2,h),roof[2],1.2);
  wfLine(g,...wfIso(x-3,v,r),...wfIso(x+w+3,v,r),roof[2],2);
  wfLine(g,...wfIso(x-3,y+d+2,h),...wfIso(x+w+3,y+d+2,h),'#423e35',2);
}
function wfRuin(g,large){
  const s=large?1.45:1;g.save();g.scale(s,s);
  wfOval(g,0,1,23,12,'rgba(47,43,34,.34)');
  wfBox(g,-18,-8,0,32,16,3,['#656252','#514c40','#454339']);
  for(let i=0;i<14;i++){
    const a=i*2.4,r=6+(i*11)%19,x=Math.cos(a)*r,y=Math.sin(a)*r*.43;
    wfPoly(g,[[x-3,y],[x-1,y-3-i%3],[x+4,y-2],[x+5,y+1]],['#827b65','#a19376','#5c604f'][i%3]);
  }
  wfLine(g,-13,-2,-8,-12,'#514a38',2.8);wfLine(g,12,-1,15,-9,'#514a38',2);g.restore();
}
function wfStructure(g,id,hp,maxHP,now,flash=0){
  const s=wfSites[id];if(!s)return;
  g.save();g.translate(s.x,s.y);g.lineJoin='round';g.lineCap='round';
  wfOval(g,8,4,id==='depot'?54:29,id==='depot'?15:9,'rgba(42,47,36,.27)',.08);
  if(hp<=0){wfRuin(g,id==='depot');if(id==='depot')wfFlag(g,4,-5,'#5c9a88');g.restore();return;}
  if(s.t==='depot'){
    wfBox(g,-40,-21,0,81,42,3,wfConcrete);
    wfShed(g,-35,-14,60,31,27,['#b98367','#8f5747','#ce9275']);
    wfBox(g,-14,17,2,21,1,16,['#665c49','#423e33','#4f4e3e']);
    wfLine(g,...wfIso(-4,18,2),...wfIso(-4,18,16),'#a28a68',1.1);
    for(const x of [-29,13])wfBox(g,x,17,11,8,1,6,['#b4a084','#555e53','#514e42']);
    wfBox(g,23,-15,2,14,18,16,wfConcrete);wfBox(g,23,-17,18,15,20,2,wfGreenMetal);
    wfBox(g,14,23,0,8,7,6,wfTimber);wfBox(g,24,22,0,6,7,4,wfTimber);
    wfFlag(g,32,-8,'#a4473e');
  }else if(s.t==='lookout'){
    for(const [x,y] of [[-11,-8],[10,-8],[-11,8],[10,8]])wfBox(g,x,y,0,3.6,3.6,24,wfTimber);
    for(const yy of [-6,9]){
      wfLine(g,...wfIso(-10,yy,1),...wfIso(11,yy,23),'#68583c',2);
      wfLine(g,...wfIso(11,yy,1),...wfIso(-10,yy,23),'#705e44',2);
    }
    wfBox(g,-14,-11,24,29,24,3,wfTimber);wfBox(g,-12,-9,27,25,20,5,wfGreenMetal);
    wfDefender(g,-2,-33);wfLine(g,-2,-34,-14,-33,'#3c453d',2.5);
    for(const [x,y] of [[-12,-9],[10,-9],[-12,8],[10,8]])wfBox(g,x,y,31,2,2,9,wfTimber);
    wfBox(g,-15,-11,40,32,25,2,wfGreenMetal);
    wfFlag(g,14,-13,'#b15c47');
  }else if(s.t==='block'){
    wfBox(g,-18,-11,0,36,23,13,wfConcrete);
    wfBox(g,-21,-13,13,42,27,6,['#949a85','#757e68','#565d51','#b6b9a0']);
    wfBox(g,-13,12,7,22,1,4,['#565c50','#323e36','#3b463b']);
    wfDefender(g,5,-19);wfLine(g,-5,0,-17,4,'#3c443c',2.2);
    wfSandbag(g,-13,7,.12);wfSandbag(g,-24,3,.5);wfFlag(g,17,-5,'#a75b46');
  }else if(s.t==='gate'){
    wfBox(g,-16,-11,0,32,25,2,wfConcrete);wfShed(g,-13,-8,26,19,17,['#84938a','#586e65','#a2aaa0']);
    wfBox(g,-7,11,2,8,1,11,['#79694f','#463f34','#514738']);
    wfBox(g,4,11,7,7,1,6,['#938b75','#424c45','#57584a']);
    wfSandbag(g,-16,5,.26);wfSandbag(g,-6,9,.28);wfFlag(g,19,5,'#a95545');
  }else{
    wfOval(g,0,0,19,10,'#504e3e');wfOval(g,0,-1,14,6,'#69634e');
    for(let i=0;i<10;i++){const a=-Math.PI*.90+i*.52;wfSandbag(g,20*Math.cos(a),8*Math.sin(a),Math.atan2(.4*Math.cos(a),-Math.sin(a)));}
    wfBox(g,-5,-4,0,12,9,4,wfGreenMetal);wfDefender(g,4,-5);
    wfLine(g,-2,-5,-23,-10,'#313c34',4.8);wfLine(g,-6,-6,-23,-11,'#959c88',1.6);
    wfFlag(g,17,4,'#a95545');
  }
  if(hp<maxHP*.55){
    wfOval(g,-7,0,5,2,'rgba(45,41,33,.33)');wfLine(g,-8,-8,-3,-4,'#4e4c40',1.5);
  }
  if(flash>0){
    g.globalAlpha=wfClamp(flash,0,1);
    wfOval(g,-3,-10,16*flash,9*flash,'#ffe1a0');
  }
  g.restore();
}
const wfFacing=(angle,aim)=>aim?wfClamp(angle*.78,-1.18,1.18):wfClamp(angle*.47,-.37,.39);
const wfFigureScale=worldScale=>wfClamp(.60/worldScale,1.14,1.72);
function wfSoldier(g,x,y,angle,step,aim,role,kit,scale=1){
  const scout=role==='scout',stride=Math.sin(step),lift=Math.cos(step);
  g.save();g.translate(x,y);g.scale(scale,scale);
  wfOval(g,1.8,1,6,2.5,'rgba(30,37,29,.44)',.08);
  g.rotate(wfFacing(angle,aim));
  const bob=aim?0:Math.abs(stride)*1.1;
  const coat=scout?'#829183':'#788159',light=scout?'#aab5a0':'#acaa7c',dark=scout?'#465d54':'#485139';
  g.lineCap='round';g.lineJoin='round';
  const front=aim?2:stride*3.2,back=aim?-3:-stride*3.2;
  wfLine(g,-1,-6,back-1,-1.8,dark,3.5);wfLine(g,back-1,-1.7,back+1,0,'#393c2e',2.8);
  wfLine(g,1.8,-6,front,-1.5,coat,3.4);wfLine(g,front,-1,front+2,.3,'#33372b',2.8);
  g.translate(0,-bob);const lean=aim?-.3:lift*.2;
  wfPoly(g,[[-3.8,-12],[-1,-14],[2.8,-13.1],[5,-8.5],[2,-5.1],[-3,-5.8]],coat,'#414c38');
  wfPoly(g,[[-5,-12],[-3.2,-12.6],[-2.3,-7.2],[-4.8,-6.8],[-6,-8.1]],'#70684c','#454731');
  wfLine(g,-4.4,-10.5,-3.4,-8,'#a79669',1.15);wfLine(g,-2.6,-12.2,1.7,-7.3,light,1.1);
  wfLine(g,-3,-7,2,-6.9,'#4d4e35',1.2);
  const fore=aim?0:stride*.8;
  wfLine(g,1,-11.3,4,-8.8+fore,dark,3.5);wfLine(g,4,-8.8+fore,6.8,-10.5+fore,coat,2.7);
  g.save();g.translate(6,-10.4+fore);g.rotate(aim?-.12:lean);
  const pistol=kit==='pistol',barrel=pistol?3.8:8.8;
  wfLine(g,-2.8,.8,pistol?-.2:3.4,0,'#5b462d',2.1);wfLine(g,.3,0,barrel,-.9,'#323b35',1.7);
  wfLine(g,1.2,-.45,barrel-.4,-1.25,'#a2a398',.75);wfOval(g,-.6,.4,1.4,1.2,'#c0a17a');g.restore();
  wfOval(g,1,-14,3.1,3,'#bb9970');
  wfOval(g,-.3,-16,4.6,3.1,'#424b37');
  wfOval(g,-.4,-17,4.4,3.05,scout?'#86998c':'#959a71');wfOval(g,-1.2,-17.8,2.8,1.6,light);
  wfLine(g,-4,-15.5,4.4,-15.1,dark,1.4);g.restore();
}
function wfIndicator(g,s,hp,maxHP,screenScale){
  if(hp<=0)return;
  const depot=s.t==='depot',w=depot?49:27;
  const x=s.x-w/2,y=s.y+(depot?23:14);
  g.fillStyle='rgba(36,42,35,.82)';g.fillRect(x-1.4,y-1.2,w+2.8,5.8);
  g.fillStyle='#e39c76';g.fillRect(x,y,w*hp/maxHP,3.2);
  if(depot){
    g.font='700 '+Math.max(11,Math.min(18,8.3/screenScale))+'px system-ui,sans-serif';g.textAlign='center';
    g.lineWidth=3;g.strokeStyle='#404235';g.strokeText('DEPOT',s.x,y+19);
    g.fillStyle='#fff3cf';g.fillText('DEPOT',s.x,y+19);
  }
}
function wfVolley(g,source,target,t,enemy=false){
  if(t<0||t>1)return;
  const u=Math.min(1,t*1.55),v=Math.max(0,u-.14);
  const a=enemy?'#efa179':'#ffed9f',b=enemy?'#ffcf85':'#fff7ce';
  g.lineCap='round';
  wfLine(g,wfMix(source.x,target.x,v),wfMix(source.y,target.y,v),wfMix(source.x,target.x,u),wfMix(source.y,target.y,u),a,2.15);
  if(t<.24){
    const r=(1-t/.24)*5;
    wfPoly(g,[[source.x-r,source.y],[source.x,source.y-r*.8],[source.x+r*1.7,source.y],[source.x,source.y+r*.6]],b);
  }
  if(t>.62){
    const q=(t-.62)/.38;g.save();g.globalAlpha=1-q;
    wfOval(g,target.x,target.y,2.3+4*q,1.5+3*q,b);
    for(let i=0;i<3;i++){
      const a=-2.55+i*.94;wfLine(g,target.x+Math.cos(a)*3,target.y+Math.sin(a)*3,target.x+Math.cos(a)*(5+7*q),target.y+Math.sin(a)*(5+7*q),'#ffe0a1',1.5);
    }
    g.restore();
  }
}
function wfBanner(g,x,y,text,frac,screenScale,color='#fff1b7'){
  const font=Math.min(28,Math.max(16,11.5/screenScale));
  g.save();g.translate(x,y-8*frac);g.globalAlpha=Math.min(1,frac*7+.1,(1-frac)*10+.22);
  g.font='750 '+font+'px system-ui,sans-serif';g.textAlign='center';
  const w=g.measureText(text).width;g.fillStyle='rgba(35,41,34,.9)';
  g.beginPath();g.roundRect(-w/2-6,-font+1,w+12,font+7,4);g.fill();
  g.fillStyle=color;g.fillText(text,0,0);g.restore();
}
function wfTimeline(report){
  const path=wfPaths[report.route],phases=[];
  let at=0,time=0;
  const push=(type,ms,to,event)=>{
    phases.push({type,ms,from:at,to,start:time,event});time+=ms;at=to;
  };
  // Sprint spends less time exposed. Final reserves travel as one larger column.
  const rate=report.order==='sprint'?475:365;
  for(const event of report.events){
    const tower=wfSites[event.id];if(!tower)continue;
    const target=wfDistanceAtX(path,tower.roadX-(event.type==='depot'?24:9));
    if(target>at+2)push('march',Math.max(150,(target-at)*1000/rate),target,null);
    const ms=event.type==='stop'?530:event.type==='pass'?390:event.type==='depot'?730:630;
    push(event.type,ms,at,event);
  }
  return {phases,duration:time,path};
}
function wfSoldierPositions(path,distance,count,report,sec,aim){
  const p=wfAt(path,distance),sco=report.faces?.includes('scout'),pistol=report.faces?.includes('pistol')&&!report.faces?.includes('carbine');
  const positions=[];
  for(let i=0;i<count;i++){
    const lane=i===0?0:i%2?-1:1;
    const trailing=Math.ceil(i/2)*27+(lane===1?10:0);
    if(i&&distance<trailing+5)continue;
    const q=wfAt(path,Math.max(0,distance-trailing));
    const offset=lane*13.2;
    const x=q.x-Math.sin(q.angle)*offset,y=q.y+Math.cos(q.angle)*offset*.75;
    positions.push({x,y,angle:aim?p.angle:q.angle,step:sec*(report.order==='sprint'?14:10)+i*2.4,aim,role:sco&&i===0?'scout':'recruit',kit:pistol&&i===0?'pistol':'carbine'});
  }
  return positions;
}
function wfInfantry(g,units,now,walking,worldScale,reserve){
  const scale=wfFigureScale(worldScale);
  if(reserve&&units.length)wfFlag(g,units[0].x-5,units[0].y-6,'#76a897');
  for(const unit of units.slice().sort((a,b)=>a.y-b.y)){
    if(walking){
      const phase=(now*1.6+unit.step*.14)%1;
      wfOval(g,unit.x-4-phase*7,unit.y+1-phase*1.5,1.3+phase*1.7,1+phase,'rgba(203,186,139,'+(.33*(1-phase))+')');
    }
    if(unit.retreat){
      g.save();g.translate(unit.x,unit.y);g.scale(-1,1);wfSoldier(g,0,0,-unit.angle,unit.step,false,unit.role,unit.kit,scale);g.restore();
    }else wfSoldier(g,unit.x,unit.y,unit.angle,unit.step,unit.aim,unit.role,unit.kit,scale);
  }
}
function wfTag(g,x,y,label,scale){
  g.textAlign='center';g.font='750 '+Math.max(12,Math.min(27,9/scale))+'px system-ui,sans-serif';g.lineWidth=3.3;g.lineJoin='round';
  g.strokeStyle='rgba(50,57,43,.74)';g.strokeText(label,x,y);g.fillStyle='#f8efcf';g.fillText(label,x,y);
}
function wfFallback(g){
  g.fillStyle='#818366';g.fillRect(0,0,wfWidth,wfHeight);
  for(const path of Object.values(wfPaths)){
    wfPathStroke(g,path,'#777358',47);wfPathStroke(g,path,'#b2a47c',41);wfPathStroke(g,path,'#bcaf8b',31);
  }
}
export function waveMount(host,{onRoute}={}){
  const canvas=document.createElement('canvas');canvas.className='wvMapCanvas';canvas.setAttribute('role','img');
  host.replaceChildren(canvas);
  const g=canvas.getContext('2d'),terrain=new Image();
  const reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let state=null,animation=null,rate=1,frame=0,size={w:1,h:1,dpr:1},destroyed=false;
  function measure(){
    if(destroyed)return;
    const bounds=host.getBoundingClientRect(),dpr=Math.min(2.5,window.devicePixelRatio||1);
    if(!(bounds.width&&bounds.height))return;
    size={w:bounds.width,h:bounds.height,dpr};
    const w=Math.round(size.w*dpr),h=Math.round(size.h*dpr);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    paint();
  }
  // The artist registered this wider expanse of country to the same original
  // 1000 × 510 survey. Landscape crops the outskirts; portrait reveals them.
  function transform(){
    const sx=size.w/wfWidth;
    const imageHeight=terrain.naturalWidth?wfWidth*terrain.naturalHeight/terrain.naturalWidth:wfHeight;
    const sy=wfClamp(sx,size.h/Math.max(wfHeight,imageHeight),size.h/wfHeight);
    return {sx,sy,top:(size.h-wfHeight*sy)/2,imageHeight};
  }
  function paint(){
    if(!state||!g||destroyed)return;
    const {dpr,w,h}=size,{sx,sy,top,imageHeight}=transform();
    g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#404e3f';g.fillRect(0,0,w,h);
    const loaded=terrain.complete&&terrain.naturalWidth;
    g.setTransform(dpr*sx,0,0,dpr*sy,0,dpr*top);
    if(loaded)g.drawImage(terrain,0,(wfHeight-imageHeight)/2,wfWidth,imageHeight);
    else wfFallback(g);
    const report=animation?.receipt,route=report?.route||state.route;
    wfRouteMarks(g,wfPaths[route==='ridge'?'road':'ridge'],false);
    wfRouteMarks(g,wfPaths[route]||wfPaths.road,true);
    wfFlag(g,62,250,'#629984');
    wfTag(g,293,184,'RIDGE',sx);wfTag(g,292,348,'ROAD',sx);
    const health=Object.fromEntries(state.posts.map(p=>[p.id,p.hp]));
    let depot=state.depot,phase=null,frac=0,distance=0,force=report?.force||0,flash=0,units=[];
    if(animation){
      for(const step of animation.timeline.phases){
        if(animation.elapsed<step.start+step.ms){
          phase=step;frac=wfClamp((animation.elapsed-step.start)/step.ms,0,1);
          distance=wfMix(step.from,step.to,frac);break;
        }
        if(step.event){
          if(step.type==='post')health[step.event.id]=step.event.after;
          if(step.type==='depot')depot=step.event.after;
          force=step.event.remaining;
        }
        distance=step.to;
      }
      if(phase?.event&&frac>.53){
        const e=phase.event;
        if(phase.type==='post')health[e.id]=e.after;
        if(phase.type==='depot')depot=e.after;
        if(phase.type!=='stop')force=wfMix(force,e.remaining,wfEase(wfClamp((frac-.53)/.46,0,1)));
        if(phase.type==='post'||phase.type==='depot')flash=Math.max(0,1-(frac-.53)*5);
      }
      const initial=wfClamp(2+report.sections*2,3,14),count=Math.ceil(initial*force/Math.max(1,report.force));
      const aim=!!phase&&['post','depot'].includes(phase.type);
      units=wfSoldierPositions(animation.timeline.path,distance,count,report,animation.elapsed/1000,aim);
      if(aim){
        const target=wfSites[phase.event.id];
        for(const u of units)u.angle=Math.atan2(target.y-11-(u.y-12),target.x-u.x);
      }
      if(phase?.type==='stop'){
        // Force measures this wave's ability to push forward. Show a withdrawal
        // when it runs out; the company and later waves are still at the depot.
        units=wfSoldierPositions(animation.timeline.path,distance-15*frac,2,report,animation.elapsed/1000,false);
        for(const unit of units)unit.retreat=true;
      }
    }else{
      const n=state.phase==='play'?Math.max(0,3-state.rolls):state.phase==='final'?4:0;
      for(let i=0;i<n;i++)units.push({x:37+i*15,y:276+(i%2)*12,angle:-.07,step:i*2,aim:true,role:'recruit',kit:'carbine'});
    }
    for(const p of state.posts){
      wfStructure(g,p.id,health[p.id],p.maxHP,animation?.elapsed||0,phase?.event?.id===p.id?flash:0);
      wfIndicator(g,wfSites[p.id],health[p.id],p.maxHP,sx);
    }
    wfStructure(g,'depot',depot,state.maxDepot,animation?.elapsed||0,phase?.type==='depot'?flash:0);
    wfIndicator(g,wfSites.depot,depot,state.maxDepot,sx);
    wfInfantry(g,units,(animation?.elapsed||0)/1000,phase?.type==='march',sx,report?.kind==='final');
    if(phase?.event){
      const e=phase.event,s=wfSites[e.id],at=wfAt(animation.timeline.path,distance);
      const first=units[0],turn=first?wfFacing(first.angle,first.aim):0,unitScale=wfFigureScale(sx);
      const src={x:(first?.x??at.x)+unitScale*(11*Math.cos(turn)+11*Math.sin(turn)),y:(first?.y??at.y)+unitScale*(11*Math.sin(turn)-11*Math.cos(turn))};
      const tar={x:s.x-3,y:s.y-11};
      if(phase.type==='post'||phase.type==='depot'){
        wfVolley(g,src,tar,frac*1.75);wfVolley(g,{x:src.x-7,y:src.y+3},tar,(frac-.32)*2);
        if(e.damage&&frac>.28)wfBanner(g,s.x-2,s.y-(s.t==='lookout'?53:40),((e.after===0&&e.id!=='depot')?'Cleared · ':'')+'−'+e.damage,(frac-.28)/.72,sx);
      }else if(phase.type==='pass'){
        if(e.loss){wfVolley(g,tar,src,frac*1.3,true);if(frac>.35)wfBanner(g,at.x,at.y-23,'−'+e.loss+' force',(frac-.35)/.65,sx,'#ffc4a0');}
        else if(frac>.1)wfBanner(g,at.x,at.y-22,'Evaded',(frac-.1)/.9,sx,'#d8efc5');
      }else if(phase.type==='stop')wfBanner(g,at.x,at.y-22,'Wave stopped',frac,sx,'#f0ca9e');
    }
  }
  function label(run){
    const road=run.posts.filter(p=>p.route==='road'&&p.hp>0).length,ridge=run.posts.filter(p=>p.route==='ridge'&&p.hp>0).length;
    canvas.setAttribute('aria-label','Battlefield. '+run.route+' selected. Road has '+road+' active posts. Ridge has '+ridge+'. Depot health '+run.depot+' of '+run.maxDepot+'.');
  }
  function finish(){
    if(!animation)return;
    const a=animation;animation=null;cancelAnimationFrame(frame);state=a.next;label(state);paint();a.resolve();
  }
  function tick(now){
    if(!animation)return;
    const a=animation;
    if(a.then!=null)a.elapsed+=(now-a.then)*rate;
    a.then=now;
    if(a.elapsed>=a.timeline.duration){finish();return;}
    paint();frame=requestAnimationFrame(tick);
  }
  function draw(run){if(!run)return;finish();state=run;label(state);paint();}
  function play(previous,next,receipt,{speed=1}={}){
    finish();rate=wfClamp(Number(speed)||1,.25,12);
    if(!receipt?.events?.length||!receipt.sections||!previous||reduce?.matches||destroyed){
      draw(next);return Promise.resolve();
    }
    state=previous;label(next);const timeline=wfTimeline(receipt);
    return new Promise(resolve=>{
      animation={receipt,next,timeline,elapsed:0,then:null,resolve};paint();frame=requestAnimationFrame(tick);
    });
  }
  function choose(event){
    if(!onRoute||!state||animation||!['play','final'].includes(state.phase))return;
    const bounds=canvas.getBoundingClientRect(),{sx,sy,top}=transform();
    const x=(event.clientX-bounds.left)/sx,y=(event.clientY-bounds.top-top)/sy;
    if(x<230||x>772)return;
    const dist=id=>{const path=wfPaths[id],point=wfAt(path,wfDistanceAtX(path,x));return Math.abs(point.y-y);};
    const road=dist('road'),ridge=dist('ridge');
    if(Math.min(road,ridge)<65)onRoute(road<=ridge?'road':'ridge');
  }
  canvas.addEventListener('click',choose);
  const resize=new ResizeObserver(measure);resize.observe(host);
  terrain.onload=()=>paint();terrain.src='art/wave-valley.webp';measure();
  return {draw,play,finish,setSpeed(speed){rate=wfClamp(Number(speed)||1,.25,12);},destroy(){
    finish();destroyed=true;resize.disconnect();terrain.onload=null;canvas.removeEventListener('click',choose);
  }};
}
