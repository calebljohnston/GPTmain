/* Foothold · a deterministic, scrollable relief map of the current sector. */
(function (root) {
  'use strict';

  const views = new WeakMap();
  const remembered = new Map();
  const regions=['Beachhead','Hedgerows','River Valley','Highlands'];
  const regionIndex=sector=>sector<=1?0:1+(sector-2)%3;
  const regionName=sector=>regions[regionIndex(sector)];
  const TWO_PI = Math.PI * 2;
  const palettes = [
    { north:'#b8ba87', south:'#828949', light:'#d8c68b', field:'#acb16e', moss:'#839355', hill:'#899751', crest:'#bcc17e', river:'#659799', deep:'#467776', bank:'#cfbc87', earth:'#a18e60', crop:'#c3ac65', wood:'#536b43' },
    { north:'#c2b887', south:'#838650', light:'#e1c187', field:'#aaa86b', moss:'#86925e', hill:'#92965c', crest:'#c4b87c', river:'#739d9b', deep:'#557f80', bank:'#cebd95', earth:'#a48a61', crop:'#c4a464', wood:'#586a48' },
    { north:'#abbb9e', south:'#728765', light:'#c5c39d', field:'#9aaa7e', moss:'#829c6a', hill:'#82976b', crest:'#b5bb91', river:'#79a5af', deep:'#56818a', bank:'#c0b59a', earth:'#958d72', crop:'#b4aa79', wood:'#526d55' },
    { north:'#c8b99a', south:'#8e8d5f', light:'#dbc294', field:'#b3b189', moss:'#959971', hill:'#95966c', crest:'#c8bf94', river:'#72989e', deep:'#52787d', bank:'#ccb99d', earth:'#a18d6a', crop:'#c3aa74', wood:'#626f52' }
  ];
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const lerp=(a,b,t)=>a+(b-a)*t;
  function hash(...values) {
    let h=2166136261;
    for(const v of values) for(const c of String(v)+'|') h=Math.imul(h^c.charCodeAt(0),16777619);
    return h>>>0;
  }
  function random(...v) {
    let a=hash(...v);
    return ()=>{a+=0x6D2B79F5;let t=Math.imul(a^a>>>15,a|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};
  }
  function poly(g, pts, color, stroke, width=1) {
    g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)g.lineTo(pts[i][0],pts[i][1]);g.closePath();
    if(color){g.fillStyle=color;g.fill();}if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
  }
  function path(g,pts,color,width=1,dash) {
    g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)g.lineTo(pts[i][0],pts[i][1]);
    g.strokeStyle=color;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';if(dash)g.setLineDash(dash);g.stroke();if(dash)g.setLineDash([]);
  }
  function oval(g,x,y,rx,ry,fill) {
    if(rx<=0||ry<=0)return;g.beginPath();g.ellipse(x,y,rx,ry,0,0,TWO_PI);g.fillStyle=fill;g.fill();
  }
  function seedRoute(step,lane,terrain='road',name='Field road') {return {id:'view-'+step+'-'+lane,step,lane,terrain,name};}
  function routeMap(s) {
    const sector=s.sector||1,step=s.step||0,history=Array.isArray(s.history)?s.history:[];
    const previous=history.filter(x=>x.sector<sector).slice(-1)[0];
    const start=seedRoute(0,previous?.lane??1,'road',sector===1?'Beachhead':regionName(sector));
    const levels=[[start]];
    for(let i=1;i<=6;i++){
      let rows=root.FieldEngine?.routesAt?.(s,sector,i)||[];
      rows=rows.map(x=>({...x,step:i}));
      const actual=i===step+1?(s.routes||[]).filter(r=>r.step==null||r.step===i):[];
      const taken=history.find(x=>x.sector===sector&&x.step===i);
      for(const r of [...actual,taken,i===step+1&&['battle','event','over'].includes(s.phase)?s.route:null].filter(Boolean)){
        const j=rows.findIndex(x=>x.lane===r.lane);const row={...r,step:i};if(j>=0)rows[j]=row;else rows.push(row);
      }
      if(!rows.length) rows=i===6?[seedRoute(i,1,'village','Bell tower')]:[seedRoute(i,0,'woods','Alder wood'),seedRoute(i,2,'ridge','Telegraph ridge')];
      levels[i]=rows;
    }
    const captured=[start,...history.filter(x=>x.sector===sector)];
    return {sector,step,levels,captured,destination:s.route,loc:captured.find(x=>x.step===step)||start,phase:s.phase||'route'};
  }
  function coord(r,seed){
    const rng=random(seed,r.step,r.lane,'ground');
    return {x:r.step+(r.step===0?0:(rng()-.5)*.14),y:([.22,.48,.76][r.lane]??.48)+(rng()-.5)*.045};
  }
  function roadPoint(a,b,t) {
    const bend=clamp((t-.12)/.78,0,1),ease=bend*bend*(3-2*bend);
    const sharedBend=Math.sin(TWO_PI*t)*(.025+.025*Math.cos((a.x+a.y)*6));
    return {x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,ease)+sharedBend*(b.x-a.x)};
  }
  function projection(w,h,model,overview) {
    const battle=model.phase==='battle'||model.phase==='event';const stage=clamp(model.step,0,6);
    const span=overview?7.05:(battle?1.44:clamp(w/Math.max(225,h*.98),2.05,3.12));
    const anchor=overview?-.47:(battle?stage+.26:stage-.34*span);
    const battleFocus=battle&&!overview&&model.destination?([.22,.48,.76][model.destination.lane]??.48):null;
    return {span,anchor,px:x=>(x-anchor)/span*w,py:y=>battleFocus===null?h*(.045+y*.93):h*(.57+(y-battleFocus)*1.34),
      scale:overview?clamp(w/1200,.33,.70):clamp(Math.min(h/245,w/535),.60,1.32)};
  }

  function farm(g, points, tint, rng, scale, hedge){
    poly(g,points,tint);
    g.save();g.clip();
    const xs=points.map(a=>a[0]),ys=points.map(a=>a[1]);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
    const delta=(maxY-minY)*(.25+rng()*.9)*(rng()>.5?1:-1);
    const pitch=(3+rng()*3)*scale;
    for(let x=minX-Math.abs(delta);x<maxX+Math.abs(delta);x+=pitch)
      path(g,[[x,minY],[x+delta,maxY]],'rgba(71,68,40,.15)',Math.max(.5,scale));
    g.restore();
    if(hedge){
      path(g,[points[0],points[1],points[2]],'rgba(62,80,42,.5)',1.8*scale);
      const a=points[0],b=points[1];for(let t=.03;t<1;t+=.06+rng()*.05)oval(g,lerp(a[0],b[0],t),lerp(a[1],b[1],t),3.4*scale,1.25*scale,'#6b804d');
    }
  }
  function drawGround(g,w,h,p,pr,seed) {
    const grad=g.createLinearGradient(0,0,w*.26,h);grad.addColorStop(0,p.north);grad.addColorStop(.6,p.field);grad.addColorStop(1,p.south);
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    const low=Math.floor(pr.anchor)-1,high=Math.ceil(pr.anchor+pr.span)+1,px=pr.px,py=pr.py,sc=pr.scale;
    for(let c=low;c<=high;c++){
      const rng=random(seed,c,'farms');
      for(let row=-1;row<=5;row++){
        const sx=c+rng()*.06-.05, sy=row*.225+(rng()-.5)*.09;
        const wid=.32+rng()*.58,ht=.10+rng()*.095,skew=.06+rng()*.08;
        const P=[[sx,sy],[sx+wid,sy+.023+rng()*.035],[sx+wid-skew,sy+ht+.026],[sx-skew*.4,sy+ht]].map(([x,y])=>[px(x),py(y)]);
        const colors=[p.crop,p.crest,p.field,p.moss,p.light,p.hill];
        g.globalAlpha=.54;farm(g,P,colors[Math.floor(rng()*colors.length)],rng,sc,rng()>.43);g.globalAlpha=1;
      }
      for(let i=0;i<85;i++){
        const x=px(c+rng()),y=py(rng()*1.15-.05),v=.6+rng()*1.4;
        path(g,[[x,y],[x+v*sc,y-.45*sc]],rng()>.5?'rgba(243,230,175,.30)':'rgba(59,76,41,.20)',.7*sc);
      }
    }
    // The shallow bands describe a distant, folded hillside.
    const wave=[];for(let x=-12;x<w+16;x+=8){const wx=pr.anchor+x/w*pr.span;wave.push([x,h*(.04+.048*Math.sin(wx*3.5)+.032*Math.cos(wx*6+seed%11))]);}
    poly(g,[[0,0],[w,0],...wave.reverse()],'rgba(70,94,70,.12)');
    // Existing painted pasture art supplies fine relief across every field.
    const texture=art.pasture;
    if(texture){
      g.save();
      const cw=pr.px(1.24)-pr.px(0),ch=cw*.69;
      const yOrigin=pr.py(0);
      for(let c=Math.floor(pr.anchor/1.24)-1;c<=Math.ceil((pr.anchor+pr.span)/1.24);c++){
        const xx=pr.px(c*1.24);
        for(let r=Math.floor(-yOrigin/ch)-1;r<=Math.ceil((h-yOrigin)/ch);r++){
          const yy=yOrigin+r*ch;
          g.save();g.translate(xx+(c%2?cw:0),yy+(r%2?ch:0));g.scale(c%2?-1:1,r%2?-1:1);
          g.beginPath();g.rect(0,0,cw,ch);g.clip();
          g.globalCompositeOperation='soft-light';g.globalAlpha=.65;g.drawImage(texture,42,80,696,670,0,0,cw,ch);
          g.globalCompositeOperation='multiply';g.globalAlpha=.12;g.drawImage(texture,42,80,696,670,0,0,cw,ch);
          g.restore();
        }
      }
      g.restore();
    }
  }
  function riverCenter(x,y,seed) {
    return x+.04+.14*Math.sin(y*6.2+(seed%3))+.07*Math.cos(y*9.1);
  }
  function stream(g,base,w,h,p,pr,seed) {
    const pt=y=>[pr.px(riverCenter(base,y,seed)),pr.py(y)];
    const scale=pr.scale,width=clamp(pr.px(.11)-pr.px(0),10*scale,36*scale);
    const left=[],right=[],inner=[],west=[],east=[];
    for(let i=-50;i<=90;i++){
      const wy=i/40,[x,y]=pt(wy),r=width*(.49+.06*Math.sin(wy*13+base)+.035*Math.cos(wy*31));
      left.push([x-r,y]);right.push([x+r,y]);inner.push([x+width*.13,y]);
      west.push([x-r-2*scale,y]);east.push([x+r+1.5*scale,y]);
    }
    poly(g,[...west,...east.slice().reverse()],p.bank);
    poly(g,[...left,...right.slice().reverse()],p.river);
    path(g,left,'rgba(60,84,66,.7)',1.5*scale);path(g,west,'rgba(95,99,63,.45)',1.5*scale);
    path(g,inner,'rgba(52,98,100,.20)',width*.47);
    const rng=random(seed,base,'water');
    for(let i=0;i<87;i++){
      const y=rng()*2.0-.45;const [x,yy]=pt(y);const xo=(rng()-.5)*width*.66;
      path(g,[[x+xo,yy],[x+xo+2*scale,yy+.45*scale],[x+xo+(3+rng()*4)*scale,yy]],'rgba(232,240,207,.49)',.75*scale);
    }
    return {base,width};
  }
  function blob(g,x,y,rx,ry,rng,color) {
    const pts=[];for(let i=0;i<18;i++){const a=i/18*TWO_PI,v=.88+rng()*.22;pts.push([x+Math.cos(a)*rx*v,y+Math.sin(a)*ry*v]);}poly(g,pts,color);return pts;
  }
  function bough(g,x,y,r,t,color,seed) {
    const rng=random(seed);const pts=[];
    for(let i=0;i<15;i++){const a=TWO_PI*i/15;const d=.83+rng()*.25;pts.push([x+Math.cos(a)*r*d,y+Math.sin(a)*t*d]);}poly(g,pts,color);
  }
  function tree(g,x,y,s,rng,p,kind) {
    const hue=rng(),sz=(.84+rng()*.30)*s;
    g.save();g.translate(x,y);g.scale(sz,sz);
    oval(g,3,1,7.4,2.4,'rgba(41,53,35,.22)');
    const dark=hue>.47?'#3e583e':'#485d3d',mid=hue>.47?'#587249':'#6a794c',light=hue>.47?'#839653':'#95a063';
    path(g,[[0,0],[0,-12]],'#655f42',2.2);
    if(kind==='fir'){
      for(const [w,top,bottom] of [[6.8,-17,-3],[5.6,-20,-8],[3.4,-23,-13]]){
        poly(g,[[-w,bottom-1],[-w*.45,bottom-5],[0,top],[w,bottom],[-w*.15,bottom+1]],dark);
        poly(g,[[-w,bottom-1],[0,top],[-.3,bottom-1],[-w*.5,bottom-2]],mid);
      }
    }else if(kind==='poplar'){
      bough(g,0,-13,4.3,11,dark,rng());bough(g,-1,-14,3.5,9.2,mid,rng());bough(g,-1.4,-16,2.2,6.5,light,rng());
    }else{
      bough(g,.2,-10,7.5,6.3,dark,rng());bough(g,-1.5,-13,6.3,6.1,mid,rng());
      bough(g,2.4,-14,3.6,4.5,mid,rng());bough(g,-2.7,-14.7,3.9,3.5,light,rng());
      path(g,[[-4,-12],[-2.5,-13],[-1,-12.8]],'rgba(193,202,123,.52)',.65);
    }
    g.restore();
  }
  function house(g,x,y,s,rng,kind='house'){
    const long=kind==='barn'?17:kind==='church'?14:8+rng()*5,deep=kind==='barn'?8:6+rng()*2,wall=kind==='barn'?9:7+rng()*2;
    const ridge=wall+5.5,roof=kind==='barn'?'#725d4b':rng()>.38?'#8b5b44':'#636b61';
    const front=kind==='barn'?'#947b59':'#cab795', side=kind==='barn'?'#74674e':'#9c9176';
    const P=(a,b,c)=>[x+(a-b*.80)*s,y+(a*.34+b*.48-c)*s];
    const face=(corners,color)=>poly(g,corners.map(k=>P(...k)),color);
    face([[-long,-deep,0],[long+5,-deep,0],[long+7,deep+2,0],[-long+2,deep+3,0]],'rgba(54,59,40,.25)');
    face([[-long,deep,0],[long,deep,0],[long,deep,wall],[-long,deep,wall]],front);
    face([[long,-deep,0],[long,deep,0],[long,deep,wall],[long,0,ridge],[long,-deep,wall]],side);
    face([[-long-1,-deep-1,wall],[-long-1,0,ridge+1],[long+1,0,ridge+1],[long+1,-deep-1,wall]],'#aa8061');
    face([[-long-1,0,ridge+1],[long+1,0,ridge+1],[long+1,deep+1,wall],[-long-1,deep+1,wall]],roof);
    path(g,[P(-long-1,0,ridge+1),P(long+1,0,ridge+1)],'#c29e72',1.05*s);
    for(let a=-long+3;a<long-2;a+=5){
      face([[a,deep+.12,3],[a+1.8,deep+.12,3],[a+1.8,deep+.12,5.5],[a,deep+.12,5.5]],'#555b52');
    }
    face([[long+.1,-2,0],[long+.1,1,0],[long+.1,1,5],[long+.1,-2,5]],'#5a584b');
    if(kind!=='barn'){
      face([[-long*.40,-2,ridge+1],[-long*.40+2,-2,ridge+1],[-long*.40+2,-2,ridge+4],[-long*.40,-2,ridge+4]],'#73664f');
    }
    if(kind==='church'){
      const tx=-long+2, ty=-1;
      face([[tx-3,ty+3,wall],[tx+3,ty+3,wall],[tx+3,ty+3,22],[tx-3,ty+3,22]],front);
      face([[tx+3,ty-3,wall],[tx+3,ty+3,wall],[tx+3,ty+3,22],[tx+3,ty-3,22]],side);
      face([[tx-4,ty+4,22],[tx+4,ty+4,22],[tx,ty,32]],'#777e6b');
      face([[tx+4,ty-4,22],[tx+4,ty+4,22],[tx,ty,32]],'#525d51');
      path(g,[P(tx,ty,31),P(tx,ty,34)],'#4e574a',s);
    }
  }
  function windmill(g,x,y,s){
    poly(g,[[x-5*s,y],[x+5*s,y+1*s],[x+3*s,y-14*s],[x-2*s,y-15*s]],'#bcae86');
    poly(g,[[x-4*s,y-14*s],[x+s,y-20*s],[x+5*s,y-13*s]],'#725e49');
    for(let i=0;i<4;i++){
      const a=i*Math.PI*.5-.53,dx=Math.cos(a)*s,dy=Math.sin(a)*s;
      path(g,[[x,y-13*s],[x+dx*12,y-13*s+dy*12]],'#615b46',s);
      poly(g,[[x+dx*5,y-13*s+dy*5],[x+dx*12,y-13*s+dy*12],[x+dx*12-dy*2.2,y-13*s+dy*12+dx*2.2],[x+dx*5-dy*1.1,y-13*s+dy*5+dx*1.1]],'#d3c7a5');
    }
  }
  function bridge(g,x,y,scale,width,angle=0){
    const L=width*.62+4*scale,B=3.4*scale;
    g.save();g.translate(x,y);g.rotate(angle);
    poly(g,[[-L,-B],[L,-B],[L,B+2*scale],[-L,B+2*scale]],'#705f4a');
    poly(g,[[-L,-B],[L,-B],[L,B],[-L,B]],'#b6a17d');
    for(let i=-L+3*scale;i<L;i+=4*scale)path(g,[[i,-B],[i+.9*scale,B]],'#8b785e',.7*scale);
    for(const sign of [-1,1]){
      path(g,[[-L,sign*B-2*scale],[L,sign*B-2*scale]],'#725e4a',1.2*scale);
      for(let t=0;t<=4;t++)path(g,[[lerp(-L,L,t/4),sign*B],[lerp(-L,L,t/4),sign*B-3.5*scale]],'#695b45',1*scale);
    }
    g.restore();
  }
  function crates(g,x,y,s) {
    for(let i=0;i<3;i++){
      const a=x+(i%2)*6*s,b=y+Math.floor(i/2)*4*s;
      poly(g,[[a-3*s,b-3*s],[a+2*s,b-4*s],[a+4*s,b-2*s],[a-s,b]],'#c1a471');
      poly(g,[[a-3*s,b-3*s],[a-s,b],[a-s,b+4*s],[a-3*s,b+2*s]],'#9b8158');
      poly(g,[[a-s,b],[a+4*s,b-2*s],[a+4*s,b+2*s],[a-s,b+4*s]],'#7b704f');
    }
  }
  function tower(g,x,y,s) {
    for(const i of [-1,1])path(g,[[x+i*3.9*s,y],[x+i*2.2*s,y-17*s]],'#605e49',1.35*s);
    path(g,[[x-3*s,y-3*s],[x+2.6*s,y-12*s],[x-2.7*s,y-10*s],[x+3.2*s,y-3*s]],'#736d4e',.8*s);
    poly(g,[[x-4*s,y-17*s],[x+3*s,y-18*s],[x+4*s,y-13*s],[x-4*s,y-12*s]],'#9c8a64');
    poly(g,[[x-5*s,y-17*s],[x-2*s,y-21*s],[x+4*s,y-21*s],[x+5*s,y-17*s]],'#6f725a');
  }
  const art={};
  let artVersion=0,artStarted=false;
  function loadArt(){
    if(artStarted||typeof Image==='undefined')return;
    artStarted=true;
    for(const key of ['miniatures','field-company','pasture','view-map','campaign-regions']){
      const im=new Image();im.onload=()=>{art[key]=im;artVersion++;};im.src='art/'+key+'.webp';
    }
  }
  function stamp(g,id,x,y,size){
    const atlas=art.miniatures;
    if(!atlas) return false;
    const c=atlas.naturalWidth/3;
    g.drawImage(atlas,id%3*c,Math.floor(id/3)*c,c,c,x-size*.5,y-size*.89,size,size);
    return true;
  }
  function terrainFeatures(g,m,pr,seed,p,w,h,waterways) {
    const objects=[];
    const add=(x,y,paint)=>objects.push({x,y,paint});
    const sc=pr.scale;
    const treeAt=(x,y,ss,n,k)=>add(x,y,()=>{
      if(k==='broad'&&art.miniatures){oval(g,x+3*ss,y+ss,8*ss,2.7*ss,'rgba(46,59,35,.24)');stamp(g,1,x,y,26*ss);}
      else tree(g,x,y,ss,random(n),p,k);
    });
    // Stands on the riverbanks follow the stream and leave bridge junctions open.
    for(const water of waterways){
      const rng=random(seed,water.base,'banks');
      for(let k=0;k<15;k++){
        const wy=k/14+(rng()-.5)*.04,side=k%3===0?-1:1;
        const bx=pr.px(riverCenter(water.base,wy,seed))+side*(water.width*.5+(2+rng()*5)*sc);
        const by=pr.py(wy);
        const nearRoad=m.levels.some((rows,j)=>j<6&&rows.some(r=>m.levels[j+1].some(b=>{
          if(Math.abs(r.lane-b.lane)>1)return false;
          const a=coord(r,seed),e=coord(b,seed);
          const t=(water.base-a.x)/(e.x-a.x);
          return t>=0&&t<=1&&Math.abs(roadPoint(a,e,t).y-wy)<.052;
        })));
        if(nearRoad)continue;
        blob(g,bx,by,6*sc,1.7*sc,rng,'rgba(59,80,48,.33)');
        if(k%3!==1)treeAt(bx,by,(.55+rng()*.38)*sc,rng(),k%4===0?'poplar':'broad');
        else for(let j=0;j<3;j++)path(g,[[bx+j*sc,by],[bx+(j-1)*sc,by-(3+rng()*3)*sc]],'#667844',.9*sc);
      }
    }
    // Uncharted fields still belong to the same inhabited valley.
    for(let c=Math.floor(pr.anchor)-1;!art['campaign-regions']&&c<=Math.ceil(pr.anchor+pr.span);c++){
      if(m.sector===1 && c<1)continue;
      const rng=random(seed,c,'hedges');
      for(let j=0;j<4;j++){
        const wx=c+(.10+j*.22)+rng()*.06;
        const wy=(j%2?.93:.07)+(rng()-.5)*.06;
        for(let i=0;i<4;i++){
          const x=pr.px(wx+(rng()-.5)*.15),y=pr.py(wy+(rng()-.5)*.14);
          treeAt(x,y,(.50+rng()*.28)*sc,rng(),j%3===0?'broad':'poplar');
        }
      }
      for(let k=0;k<2;k++){
        const xx=pr.px(c+.25+rng()*.48),yy=pr.py(k===0?.34:.66);
        const count=3+Math.floor(rng()*4);
        for(let j=0;j<count;j++){
          const hx=xx+(j-count*.5)*3.7*sc,hy=yy-j*.65*sc;
          blob(g,hx,hy,2.9*sc,1.6*sc,rng,k===0?'#818d57':'#74814d');
          if(j%3===0)treeAt(hx,hy,.46*sc,rng(),k===0?'broad':'poplar');
        }
      }
      if(c%2===0){
        const x=pr.px(c+.60),y=pr.py(.52+rng()*.04);
        add(x,y,()=>house(g,x,y,sc*.62,random(seed,c),'barn'));
        for(let i=0;i<3;i++)treeAt(x+(14+i*5)*sc,y+(2+i)*sc,.54*sc,seed+c+i,'poplar');
      }
    }
    for(const level of m.levels){
      for(const r of level){
        const P=coord(r,seed),x=pr.px(P.x),y=pr.py(P.y);
        if(x < -120*sc||x>w+125*sc)continue;
        const rng=random(seed,r.step,r.lane,'village');
        const type=r.terrain,ss=sc*(.86+P.y*.19)*(m.phase==='battle'&&m.destination?.id===r.id?1.75:1),size=r.step===0?0:1;
        if(!size){
          if(m.sector===1){
            add(x-7*ss,y+8*ss,()=>crates(g,x-7*ss,y+8*ss,ss));
            add(x-8*ss,y-2*ss,()=>flag(g,x-8*ss,y-2*ss,ss,true));
            continue;
          }
          add(x-15*ss,y-5*ss,()=>house(g,x-15*ss,y-5*ss,ss*.68,random(seed,67),'barn'));
          add(x-31*ss,y+5*ss,()=>crates(g,x-31*ss,y+5*ss,ss*.85));continue;
        }
        if(r.fort){
          // A broad earthwork and two raised corners remain visible at sector scale.
          blob(g,x,y-3*ss,38*ss,16*ss,rng,'#8b8267');
          blob(g,x,y-5*ss,31*ss,13*ss,rng,'#a89f83');
          path(g,[[x-28*ss,y],[x-20*ss,y-12*ss],[x+16*ss,y-13*ss],[x+29*ss,y-1*ss]],'#5f6052',3.2*ss);
          add(x-7*ss,y-7*ss,()=>{if(!stamp(g,3,x-7*ss,y-7*ss,44*ss))tower(g,x-7*ss,y-7*ss,ss*1.1);});
          add(x+16*ss,y-7*ss,()=>tower(g,x+16*ss,y-7*ss,.85*ss));
          treeAt(x+24*ss,y+2*ss,.72*ss,rng(),'fir');
        }else if(type==='woods'){
          blob(g,x-2*ss,y-6*ss,37*ss,15*ss,rng,'rgba(63,87,48,.22)');
          for(let j=0;j<17;j++){
            const a=rng()*TWO_PI,rad=Math.sqrt(rng());const xx=x+Math.cos(a)*rad*34*ss,yy=y-6*ss+Math.sin(a)*rad*14*ss;
            treeAt(xx,yy,(.63+rng()*.46)*ss,rng(),j%4===0?'fir':'broad');
          }
        }else if(type==='marsh'){
          for(let k=0;k<5;k++){
            const xx=x+(rng()-.5)*69*ss,yy=y+(rng()-.5)*26*ss;
            blob(g,xx,yy,14*ss,3.2*ss,rng,'#8dada0');
            for(let z=0;z<3;z++)path(g,[[xx+(z-1)*2*ss,yy],[xx+(z-2)*2*ss,yy-(4+rng()*3)*ss]],'#718253',.8*ss);
          }
          const xx=x-28*ss,yy=y-3*ss;add(xx,yy,()=>house(g,xx,yy,.56*ss,random(seed,r.id),'barn'));
        }else if(type==='ridge'){
          const xx=x-3*ss,yy=y-6*ss;
          for(let k=0;k<5;k++){
            const rings=['#87865b','#989a65','#a9ac71','#bbba7f','#c5be85'];
            blob(g,xx-k*1.6*ss,yy-k*2.30*ss,(34-k*4.2)*ss,(11.6-k*1.15)*ss,random(seed,r.step,r.lane,59),rings[k]);
          }
          add(xx-6*ss,yy-11*ss,()=>tower(g,xx-6*ss,yy-11*ss,.86*ss));
          for(let j=0;j<4;j++)treeAt(x+(16+rng()*16)*ss,y+(-2+rng()*7)*ss,.55*ss,rng(),'fir');
        }else if(type==='depot'){
          add(x-12*ss,y-4*ss,()=>{if(!stamp(g,2,x-12*ss,y-4*ss,32*ss))house(g,x-12*ss,y-4*ss,ss*.87,random(r.id),'barn');});
          add(x+12*ss,y-9*ss,()=>house(g,x+12*ss,y-9*ss,.67*ss,random(r.id,1),'barn'));
          add(x+13*ss,y+4*ss,()=>{if(!stamp(g,5,x+13*ss,y+4*ss,16*ss))crates(g,x+13*ss,y+4*ss,ss);});
          add(x+24*ss,y+1*ss,()=>crates(g,x+24*ss,y+1*ss,ss*.7));
        }else if(type==='village'||r.step===6){
          const houses=r.step===6?7:5;
          for(let j=0;j<houses;j++){
            const west=j%2===0,xx=x+(west?-1:1)*(10+rng()*22)*ss,yy=y-11*ss+(rng()-.22)*15*ss;
            const z=(.62+rng()*.31)*ss,n=rng();
            add(xx,yy,()=>{
              if(j===0&&r.step===6){house(g,xx,yy,z,random(n),'church');return;}
              if((j===1||j===3)&&stamp(g,0,xx,yy,31*z))return;
              house(g,xx,yy,z,random(n),j===4?'barn':'house');
            });
          }
          treeAt(x-21*ss,y+6*ss,.68*ss,rng(),'broad');
        }else if(type==='bridge'){
          if(art['campaign-regions']){
            // Water and masonry meet locally even when the regional river is off camera.
            blob(g,x,y+2*ss,17*ss,6*ss,rng,'#577b79');
            add(x,y+3*ss,()=>bridge(g,x,y,ss,22*ss,-.09));
          }
          const xx=x+20*ss,yy=y-4*ss;
          add(xx,yy,()=>house(g,xx,yy,ss*.66,random(r.id),'house'));
          treeAt(x-27*ss,y-7*ss,.74*ss,rng(),'broad');
        }else{
          add(x-14*ss,y-2*ss,()=>windmill(g,x-14*ss,y-2*ss,.92*ss));
          for(let j=0;j<4;j++)treeAt(x+(8+j*5)*ss,y+(-7+j)*ss,.62*ss,rng(),'poplar');
        }
      }
    }
    return objects.sort((a,b)=>a.y-b.y);
  }
  function flag(g,x,y,sc,held,danger=true) {
    const col=held?'#f3c572':danger?'#b6604c':'#e6e2b8';
    path(g,[[x,y],[x,y-18*sc]],'#595746',1.6*sc);
    poly(g,[[x+.4*sc,y-18*sc],[x+10*sc,y-17*sc],[x+7*sc,y-14*sc],[x+11*sc,y-12*sc],[x+.4*sc,y-13*sc]],col);
    if(held)path(g,[[x+3*sc,y-16.3*sc],[x+6*sc,y-15.9*sc]],'#7e6945',sc);
  }
  function soldier(g,x,y,size,side,index,walk,tick,acting=false){
    const image=art['field-company'];
    const phase=walk?Math.floor(tick/105+index)%4:0;
    oval(g,x+2*size,y,7.4*size,2.5*size,'rgba(34,42,32,.34)');
    if(image){
      const cell=96,row=side==='enemy'?7+(index%2):[0,2,4][index%3];
      const col=walk?phase:acting?1:0;
      g.save();g.translate(x,y+(walk?Math.sin(tick/70+index)*.46*size:0));
      g.drawImage(image,col*cell,row*cell,cell,cell,-18*size,-32*size,36*size,36*size);g.restore();return;
    }
    g.save();g.translate(x,y);g.scale(side==='enemy'?-size:size,size);
    const khaki=side==='enemy'?'#77796e':'#6e744e',base=side==='enemy'?'#50595a':'#4a5640';
    const stride=walk?Math.sin(tick/85+index)*2:0;
    path(g,[[-1,-7],[-3-stride,-.5]],'#474a39',3);path(g,[[2,-7],[3+stride,0]],'#424837',3);
    poly(g,[[-3,-16],[2,-16],[4,-8],[-4,-6]],khaki);
    oval(g,0,-17,3.2,3.8,'#bb9a72');oval(g,-.6,-19,4.4,2.1,base);oval(g,-3.6,-10.7,2.6,3.7,base);
    path(g,[[1,-12],[5,-10],[9,-12]],'#605d47',1.8);g.restore();
  }
  function pill(g,x,y,label,style,widthLimit){
    g.font='600 '+style.font+'px system-ui, sans-serif';g.textBaseline='middle';
    const width=Math.min(widthLimit,g.measureText(label).width+14),height=style.font+8;
    x=clamp(x,4+width/2,style.w-width/2-4);y=clamp(y,height/2+3,style.h-height/2-3);
    const l=x-width/2,t=y-height/2;
    g.fillStyle=style.bg;g.strokeStyle=style.border;g.lineWidth=1;
    g.beginPath();if(g.roundRect)g.roundRect(l,t,width,height,4);else g.rect(l,t,width,height);
    g.fill();g.stroke();g.fillStyle=style.color;g.textAlign='center';g.fillText(label,x,y+.2,width-7);g.textAlign='left';
    return {x:l,y:t,w:width,h:height};
  }
  function compass(g,w,h){
    const x=w-15,y=h-18;
    g.save();g.globalAlpha=.74;
    poly(g,[[x-2.8,y+2.5],[x,y-6.5],[x+2.8,y+2.5],[x,y+.8]],'#344635');
    g.font='700 7px system-ui,sans-serif';g.fillStyle='#344635';g.textAlign='center';g.fillText('N',x,y-9);g.restore();
  }
  function encounterPlate(w,h,ratio,s,seed){
    const atlas=art['view-map'];if(!atlas)return null;
    const plate=document.createElement('canvas');plate.width=Math.round(w*ratio);plate.height=Math.round(h*ratio);
    const g=plate.getContext('2d');g.scale(ratio,ratio);
    const r=s.route;if(!r)return null;
    const beach=s.sector===1&&r.step===1;
    const terrain=r.fort?'fort':r.terrain,tiles={beach:0,woods:1,road:1,bridge:2,marsh:2,village:3,depot:3,ridge:4,fort:5};
    const tile=tiles[terrain]??1,cell=atlas.naturalWidth/3,ratioWH=w/h;
    // Fit a wide painted slice of the actual landmark. Its ground line remains
    // stable at every aspect ratio, including the short landscape battle tray.
    const sw=cell,sh=clamp(cell/ratioWH,cell*.26,cell);
    const focus={beach:.31,woods:.29,road:.25,bridge:.465,marsh:.69,village:.40,depot:.40,ridge:.46,fort:.22}[terrain]??.46;
    const sy=clamp(cell*focus-sh*.5,0,cell-sh);
    g.drawImage(atlas,tile%3*cell,Math.floor(tile/3)*cell+sy,sw,sh,0,0,w,h);
    if(beach){
      // The squad starts on the shore. The far side reveals the route's actual terrain.
      const coast=document.createElement('canvas');coast.width=Math.ceil(w*.49*ratio);coast.height=plate.height;
      const water=coast.getContext('2d');water.scale(ratio,ratio);
      water.drawImage(atlas,cell*.07,cell*.19,cell*.52,sh,0,0,w*.49,h);
      water.globalCompositeOperation='destination-in';
      const fade=water.createLinearGradient(w*.09,0,w*.48,0);fade.addColorStop(0,'#000');fade.addColorStop(1,'transparent');
      water.fillStyle=fade;water.fillRect(0,0,w*.49,h);
      g.drawImage(coast,0,0,w*.49,h);
    }
    const rng=random(seed,r.id,'close');const sc=clamp(Math.min(h/145,w/500),.68,1.5);
    const objects=[];
    const put=(x,y,cell,size)=>{
      if(!beach||x>w*.3)objects.push({x,y,cell,size});
    };
    if(['woods','road','village','ridge'].includes(terrain)){
      const n=terrain==='woods'?18:terrain==='road'?7:3;
      for(let j=0;j<n;j++){
        const x=j%2===0?rng()*.33:1-rng()*.33;
        put(x*w,(.10+rng()*.26)*h,1,(27+rng()*32)*sc);
      }
      if(terrain==='village'){
        put(w*.12,h*.48,0,72*sc);put(w*.89,h*.25,0,59*sc);
      }
      if(terrain==='woods'){
        for(let j=0;j<8;j++)put((j%2===0?.045:.955)*w+(rng()-.5)*32*sc,(.71+rng()*.29)*h,1,(46+rng()*23)*sc);
      }
    }
    if(terrain==='depot')put(w*.08,h*.32,2,61*sc);
    if(terrain==='depot'){
      put(w*.16,h*.67,5,22*sc);put(w*.83,h*.35,4,47*sc);
    }
    for(const o of objects.sort((a,b)=>a.y-b.y)){
      oval(g,o.x+o.size*.09,o.y+1,o.size*.35,o.size*.09,'rgba(34,47,28,.25)');stamp(g,o.cell,o.x,o.y,o.size);
    }
    if(terrain==='woods'){
      const shade=g.createLinearGradient(0,0,w,0);
      shade.addColorStop(0,'rgba(34,56,39,.30)');shade.addColorStop(.42,'rgba(48,65,38,.08)');shade.addColorStop(1,'rgba(34,56,39,.24)');
      g.fillStyle=shade;g.fillRect(0,0,w,h);
    }
    if(terrain==='ridge')tower(g,w*.12,h*.29,1.6*sc);
    const fog=g.createLinearGradient(0,0,0,h);fog.addColorStop(0,'rgba(170,159,120,.19)');fog.addColorStop(.42,'rgba(156,145,100,.025)');fog.addColorStop(1,'rgba(45,50,29,.16)');
    g.fillStyle=fog;g.fillRect(0,0,w,h);
    if(beach){
      landingCraft(g,w*.09,h*.24,sc*1.13);
      for(let i=0;i<5;i++){
        const x=w*(.025+i*.035),y=h*(.52+(i%2)*.13);
        path(g,[[x-4*sc,y+2*sc],[x+4*sc,y-5*sc]],'#554e42',1.7*sc);
        path(g,[[x-5*sc,y-4*sc],[x+5*sc,y+2*sc]],'#474940',1.7*sc);
      }
    }
    const rx=w*(terrain==='marsh'?.21:.26),ex=w*(terrain==='marsh'?.79:.68);
    // Fix actors to walkable ground in the crop, including the narrow bridge deck.
    const gy=terrain==='bridge' ? (cell*.474-sy)/sh*h : h*(terrain==='fort'?.81:.66);
    if(terrain==='marsh'){
      for(let i=0;i<8;i++){
        const xx=w*(.31+i*.052),yy=gy+Math.sin(i*.7)*3*sc;
        oval(g,xx,yy+sc,5.2*sc,2.3*sc,'#5a695a');oval(g,xx-1*sc,yy,4.6*sc,1.7*sc,'#aca796');
      }
    }
    return {plate,rx,ex,gy,scale:clamp(Math.min(h*.0135,w*.0046),.83,2.6)};
  }
  // Top-down hull, low gunwales and an open ramp leading onto the beach.
  function landingCraft(g,x,y,sc) {
    g.save();g.translate(x,y);g.scale(sc,sc);g.rotate(-.1);
    oval(g,1,4,20,5,'#293e3e44');
    poly(g,[[-20,-6],[12,-6],[18,-2],[17,5],[-18,6],[-23,2]],'#56605a','#3d4b48',1);
    poly(g,[[-16,-4],[12,-4],[15,-1],[13,3],[-17,4]],'#343f3a');
    for(let i=0;i<4;i++)path(g,[[-10+i*5,-3],[-9+i*5,3]],'#85877a',1.5);
    poly(g,[[12,-4],[23,-1],[23,4],[13,3]],'#8f9380','#565e53',.75);
    poly(g,[[-19,-5],[-13,-6],[-13,-1],[-19,0]],'#858e80');
    g.restore();
  }
  function regionalGround(g,w,h,m,pr,seed,p) {
    const region=regionIndex(m.sector),atlas=art['campaign-regions'];
    if(!atlas)drawGround(g,w,h,p,pr,seed);
    if(atlas){
      const row=atlas.naturalHeight/4;
      const left=pr.px(-1.30),right=pr.px(6.85);
      // Stretch only the far map margins; the useful part retains the regional terrain.
      g.drawImage(atlas,0,row*region,atlas.naturalWidth,row,left,0,right-left,h);
      if(right<w)g.drawImage(atlas,atlas.naturalWidth-65,row*region,65,row,right,0,w-right,h);
      if(left>0)g.drawImage(atlas,0,row*region,48,row,0,0,left,h);
    } else if(region===0){
      const shore=y=>pr.px(-.12+.045*Math.sin(y*7/h)+.085*Math.cos(y*3/h));
      const edge=[];for(let y=-10;y<h+13;y+=6)edge.push([shore(y),y]);
      poly(g,[[-10,-15],...edge,[-10,h+15]],'#5a9896');
      path(g,edge,'#d7be8e',14*pr.scale);path(g,edge.map(([x,y])=>[x-6*pr.scale,y]),'#e9e7c4',2*pr.scale);
    }
  }
  function territory(g,w,h,m,pr) {
    if(m.phase==='battle'||m.phase==='event'||!m.step)return;
    const ahead=m.step+.34;
    const pts=[];
    for(let y=-10;y<h+15;y+=7){
      const q=y/h;pts.push([pr.px(ahead+.064*Math.sin(q*9+m.step)+.06*Math.cos(q*16)),y]);
    }
    poly(g,[[-2,-12],...pts,[-2,h+17]],'rgba(63,119,111,.13)');
    path(g,pts,'rgba(38,79,72,.48)',2,[5,4]);
  }
  function serviceFlag(g,x,y,scale) {
    g.save();g.translate(x,y);g.scale(scale,scale);
    path(g,[[0,1],[0,-20]],'#413e31',2);
    poly(g,[[0,-20],[18,-20],[18,-7],[0,-7]],'#f3d59b','#584b36',1);
    g.fillStyle='#67553b';g.fillRect(4,-15,10,5);g.fillRect(4,-17,6,2);
    oval(g,6,-10,1.4,1.4,'#322e24');oval(g,12,-10,1.4,1.4,'#322e24');g.restore();
  }
  function revisedScene(v,w,h,ratio){
    const s=v.s,m=routeMap(s),seed=hash(s.seed??1,m.sector),p=palettes[(m.sector-1)%palettes.length];
    const pr=projection(w,h,m,v.overview),sc=pr.scale;
    const buffer=document.createElement('canvas');buffer.width=Math.round(w*ratio);buffer.height=Math.round(h*ratio);
    const g=buffer.getContext('2d');g.scale(ratio,ratio);
    regionalGround(g,w,h,m,pr,seed,p);
    territory(g,w,h,m,pr);
    const waterways=[];
    for(let c=0;!art['campaign-regions']&&c<=6;c++){
      const crossings=m.levels[c]?.filter(r=>r.terrain==='bridge')||[];
      if(crossings.length){
        for(const cr of crossings.slice(0,1)){
          const P=coord(cr,seed),base=P.x-(riverCenter(0,P.y,seed));
          waterways.push(stream(g,base,w,h,p,pr,seed));
        }
      }else if(!art['campaign-regions']&&c===4){
        waterways.push(stream(g,c+.47,w,h,p,pr,seed));
      }
    }
    const here=m.loc, options=s.routes||[],hits=[];
    const activeIds=new Set((s.phase==='route'?options:(s.route?[s.route]:[])).map(r=>r.id));
    const reachableGroup=s.phase==='route'?options:[],current=coord(here,seed);
    const edges=[],end=m.levels[6][0];
    for(let step=0;step<6;step++){
      for(const r of m.levels[step])for(const b of m.levels[step+1]){
        if(Math.abs(r.lane-b.lane)>1&&step!==0)continue;
        const a=coord(r,seed),z=coord(b,seed),pts=[];
        if(pr.px(z.x)<-5||pr.px(a.x)>w+5)continue;
        for(let j=0;j<=32;j++){
          const wc=roadPoint(a,z,j/32);pts.push([pr.px(wc.x),pr.py(wc.y)]);
        }
        const secured=m.captured.some(t=>t.step===r.step&&t.lane===r.lane)&&m.captured.some(t=>t.step===b.step&&t.lane===b.lane);
        const available=step===m.step&&r.lane===here.lane&&activeIds.has(b.id);
        edges.push({r,b,available,secured,pts,a,z});
      }
    }
    if(!v.overview&&m.step===0&&m.sector!==1){
      const x=pr.px(current.x),y=pr.py(current.y);path(g,[[-5,y+12*sc],[x*.5,y+8*sc],[x,y]],'#857655',8*sc);path(g,[[-5,y+12*sc],[x*.5,y+8*sc],[x,y]],'#cabb91',5.8*sc);
    }
    const roadBridges=[];
    for(const e of edges.sort((a,b)=>(a.available||a.secured)-(b.available||b.secured))){
      const selected=e.available&&e.b.id===v.selected;
      if(e.secured||e.available){
        const width=selected||e.secured?7.4:4.5;
        path(g,e.pts,'rgba(39,44,32,.75)',(width+2)*sc);
        path(g,e.pts,e.secured?'#9cdfb0':selected?'#ffde8e':'#ded4ae',width*sc);
        if(selected)path(g,e.pts,'#a17b47',1*sc,[2*sc,6*sc]);
      }else{
        path(g,e.pts,'rgba(49,49,37,.53)',3*sc);
        path(g,e.pts,'rgba(235,225,188,.75)',1.7*sc,[4*sc,3*sc]);
      }
      for(const water of waterways){
        let d=e.a.x-riverCenter(water.base,e.a.y,seed);
        for(let i=1;i<e.pts.length;i++){
          const world=roadPoint(e.a,e.z,i/(e.pts.length-1));
          const next=world.x-riverCenter(water.base,world.y,seed);
          if((d<=0&&next>0)||(d>=0&&next<0)){
            const prev=e.pts[i-1],cur=e.pts[i],t=d/(d-next);
            const bx=lerp(prev[0],cur[0],t),by=lerp(prev[1],cur[1],t);
            if(!roadBridges.some(v=>Math.hypot(v.x-bx,v.y-by)<10*sc)){
              roadBridges.push({x:bx,y:by,angle:Math.atan2(cur[1]-prev[1],cur[0]-prev[0]),width:water.width});
            }
          }
          d=next;
        }
      }
    }
    if(m.sector===1){
      const x=pr.px(-.38),y=pr.py(.48);
      if(x>-75&&x<w+75){
        if(s.phase!=='route'||m.step!==0||v.overview)landingCraft(g,x,y,sc*1.16);
        landingCraft(g,pr.px(-.52),pr.py(.76),sc*.83);
      }
    }
    const objects=terrainFeatures(g,m,pr,seed,p,w,h,waterways);
    roadBridges.forEach(b=>bridge(g,b.x,b.y,sc,b.width,b.angle));
    for(const o of objects)if(o.x>-65&&o.x<w+65&&o.y>-30&&o.y<h+40)o.paint();
    for(const level of m.levels)for(const r of level){
      const a=coord(r,seed),x=pr.px(a.x),y=pr.py(a.y),held=m.captured.some(t=>t.step===r.step&&t.lane===r.lane),active=activeIds.has(r.id);
      const service=r.objective?.kind==='event';
      const shop=root.FieldEngine?.shopStep?.(r.step)??(r.step===3||r.step===6);
      if(r.step===0||(!held&&!active&&!shop&&r.step!==6&&!(v.overview&&service)))continue;
      if(x<-12||x>w+12)continue;
      if(shop&&!r.fort&&!held)serviceFlag(g,x+9*sc,y+3*sc,Math.max(.73,sc));
      else flag(g,x+9*sc,y+3*sc,sc*(v.overview?.8:1),held,!service&&(active||r.step===6));
    }
    const vignette=g.createRadialGradient(w*.49,h*.47,w*.12,w*.51,h*.49,Math.max(w*.68,h*.75));
    vignette.addColorStop(0,'rgba(35,40,28,0)');vignette.addColorStop(1,'rgba(37,41,28,.16)');g.fillStyle=vignette;g.fillRect(0,0,w,h);
    if(s.phase==='route'){
      // Place labels near their landmark, then make the entire label hittable.
      for(const r of reachableGroup){
        const a=coord({...r,step:m.step+1},seed),x=pr.px(a.x),y=pr.py(a.y);
        if(x<-4||x>w+4)continue;
        const selected=r.id===v.selected,font=v.overview?9:clamp(h*.044,9,11.7);
        const label=(r.fort?'Fort · ':r.step===3?'Shop · ':'')+(r.name||r.terrain);
        const box=pill(g,x,y+sc*17+(v.overview?4:0),label,{font,w,h,bg:selected?'#2a3829':'rgba(246,232,188,.96)',border:selected?'#edbf73':'#7c7958',color:selected?'#ffe3a0':'#363c2c'},v.overview?Math.min(99,w*.24):Math.min(155,w*.43));
        hits.push({id:r.id,x,y,box,range:v.overview?10:clamp(h*.1,15,30)});
      }
    }else if(v.overview&&end){
      const dest=coord(end,seed);pill(g,pr.px(dest.x),pr.py(dest.y)+14,end.name,{font:9,w,h,bg:'#e5d6ac',border:'#837b5c',color:'#38402f'},100);
    }
    // Keep the two upcoming milestones legible at sector scale, one label per column.
    if(v.overview){
      for(const [step,title] of [[3,'Shop'],[6,'Fort']]){
        if(step<=m.step||(!end&&step===6))continue;
        if(step===m.step+1&&s.phase==='route')continue;
        const node=m.levels[step].find(r=>r.lane===1)||m.levels[step][0];
        if(!node)continue;
        const a=coord(node,seed);
        pill(g,pr.px(a.x),pr.py(a.y)+14,title,{font:10,w,h,bg:step===6?'#56382d':'#384c43',border:'#dfce9a',color:'#fff3cd'},52);
      }
    }
    compass(g,w,h);
    const close=s.phase==='battle'&&!v.overview?encounterPlate(w,h,ratio,s,seed):null;
    return {buffer,pr,seed,sc,m,hits,w,h,close};
  }
  function objectiveMarks(g,s,x,y,sc){
    const o=s.objective;if(o?.kind!=='objective')return;
    for(let i=0;i<Math.min(4,o.goal);i++){
      const xx=x+(i-(o.goal-1)/2)*8*sc,yy=y+12*sc;
      const done=i<(o.progress||0);
      if(o.id==='convoy'){
        g.fillStyle=done?'#ddb365':'#6f7b64';g.fillRect(xx-3.3*sc,yy-2.5*sc,5*sc,3*sc);
        g.fillStyle=done?'#efcc83':'#9eaa89';g.fillRect(xx+1.7*sc,yy-1.6*sc,2.3*sc,2.3*sc);
        oval(g,xx-2*sc,yy+sc,sc,sc,'#424a39');oval(g,xx+2.6*sc,yy+sc,sc,sc,'#424a39');
      }else if(done){
        path(g,[[xx,yy],[xx,yy-4.8*sc]],'#535f40',sc);
        poly(g,[[xx,yy-4.8*sc],[xx+3.6*sc,yy-4*sc],[xx,yy-2.2*sc]],'#efc56c');
      }
    }
  }
  function allegiance(g,p,scale,friendly,active) {
    // A broken ellipse sits on the ground plane and stays readable over painted terrain.
    g.save();
    g.beginPath();g.ellipse(p.x,p.y+scale,8.5*scale,2.9*scale,0,0,TWO_PI);
    g.fillStyle=friendly?'rgba(28,66,59,.65)':'rgba(94,42,35,.58)';g.fill();
    g.lineWidth=active?2:1;g.strokeStyle=friendly?'#9ae6c8':'#ffc7a3';
    if(!friendly)g.setLineDash([3,3]);g.stroke();g.restore();
  }
  function tracer(g,source,target,progress,reply,scale) {
    if(progress<0||progress>=1)return;
    const color=reply?'#ffad91':'#ffe99c', flash=Math.max(0,1-progress*4);
    const x=source.x,y=source.y,dx=target.x-x,dy=target.y-y;
    g.save();
    if(flash){
      g.globalAlpha=flash;
      const k=(2+flash*3)*scale,dir=reply?-1:1;
      poly(g,[[x,y-2*k],[x+dir*k,y-k*.4],[x+dir*3*k,y],[x+dir*k,y+k*.4],[x,y+1.4*k]],color);
    }
    const t=clamp((progress-.08)/.54,0,1);
    if(t>0&&t<1){
      g.globalAlpha=.62;
      path(g,[[x+dx*Math.max(0,t-.26),y+dy*Math.max(0,t-.26)],[x+dx*t,y+dy*t]],'#483930',3*scale);
      g.globalAlpha=1;
      path(g,[[x+dx*Math.max(0,t-.26),y+dy*Math.max(0,t-.26)],[x+dx*t,y+dy*t]],color,1.9*scale);
    }
    if(progress>.57){
      const impact=(progress-.57)/.43;
      g.globalAlpha=1-impact;
      for(let i=0;i<5;i++){
        const a=i*TWO_PI/5+.35,r=(1+impact*7)*scale,c=Math.cos(a),s=Math.sin(a);
        path(g,[[target.x+c*r,target.y+s*r],[target.x+c*(r+2.5*scale),target.y+s*(r+2.5*scale)]],color,1.8*scale);
      }
    }
    g.restore();
  }
  function impactLabel(g,p,label,color,t,w,h){
    if(t<0||t>1)return;
    g.save();g.globalAlpha=Math.min(1,t*14,(1-t)*7);
    pill(g,p.x,p.y-8*t,label,{font:12,w,h,bg:'#25312b',border:color,color},108);
    g.restore();
  }
  function draw(v,now){
    const canvas=v.canvas,s=v.s;
    if(!s)return;
    const w=canvas.clientWidth||canvas.getBoundingClientRect().width,h=canvas.clientHeight||canvas.getBoundingClientRect().height;
    if(w<2||h<2)return;
    const ratio=Math.min(2,root.devicePixelRatio||1),ww=Math.round(w*ratio),hh=Math.round(h*ratio);
    if(canvas.width!==ww||canvas.height!==hh){canvas.width=ww;canvas.height=hh;v.scene=null;}
    const key=[s.seed,s.sector,s.step,s.phase,s.route?.id,s.routes?.map(r=>r.id).join(','),s.history?.length,v.overview,v.selected,artVersion,w,h].join('|');
    if(!v.scene||v.key!==key){v.scene=revisedScene(v,w,h,ratio);v.key=key;}
    const {pr,sc,seed,m}=v.scene,g=canvas.getContext('2d');
    g.setTransform(1,0,0,1,0,0);g.drawImage(v.scene.buffer,0,0);
    g.setTransform(ratio,0,0,ratio,0,0);
    const current=coord(m.loc,seed),advancing=['battle','event'].includes(s.phase)&&s.route;
    const to=advancing?coord({...s.route,step:m.step+1},seed):current;
    const last=remembered.get(s.seed),reduced=v.motion?.matches;
    const elapsed=now-(last?.moveTime??-1e6);
    const walk=advancing&&!reduced&&elapsed>=0&&elapsed<1350;
    const t=walk?clamp(elapsed/1350,0,1):1,position=walk?roadPoint(current,to,t):to;
    const close=v.scene.close,blend=close?(reduced||s.last?1:clamp((elapsed-1050)/400,0,1)):0;
    if(close&&blend){
      g.save();g.globalAlpha=blend;g.drawImage(close.plate,0,0,w,h);g.restore();
    }
    let x=pr.px(position.x),y=pr.py(position.y),tx=pr.px(to.x),ty=pr.py(to.y);
    const landing=s.phase==='route'&&s.sector===1&&!m.step&&!v.overview;
    const shoreTime=reduced?1:clamp((now-(last?.landTime??-1e6))/1250,0,1);
    if(landing){
      const landed=clamp(shoreTime/.55,0,1);
      const boatX=pr.px(-.64+.26*landed);
      const by=pr.py(.48);
      if(landed<1){
        for(const dir of [-1,1])path(g,[[boatX-17*sc,by+dir*4*sc],[boatX-34*sc,by+dir*8*sc]],'rgba(236,242,218,.88)',1.4*sc);
      }
      landingCraft(g,boatX,by,sc*1.16);
      const disembark=clamp((shoreTime-.53)/.47,0,1);
      x=lerp(boatX,pr.px(position.x),disembark);y=lerp(by,pr.py(position.y),disembark);
    }
    const battle=s.phase==='battle',troopers=(s.squad||[]).filter(a=>a.hp===undefined||a.hp>0);
    const count=s.phase==='over'?troopers.length:clamp(troopers.length||1,1,5),unitScale=lerp(v.overview?sc*.91:sc*(battle?1.97:1.1),close?.scale||sc,blend);
    const actionTime=now-(last?.hitTime??-1e6);
    const offset=advancing?(v.overview?3:battle?49:8)*sc*t:0;
    const allyX=lerp(x-offset,close?.rx??x,blend),allyY=lerp(y,close?.gy??y,blend);
    const enemyX=lerp(tx+(v.overview?5:47)*sc,close?.ex??tx,blend),enemyY=lerp(ty,close?.gy??ty,blend);
    if(!v.overview&&s.objective&&advancing)objectiveMarks(g,s,lerp(tx,w*.5,blend),lerp(ty,h*.69,blend),lerp(sc,sc*1.4,blend));
    const closeBattle=battle&&!v.overview;
    const activeIndex=Math.max(0,troopers.indexOf(s.squad?.[s.actor]));
    const targetIndex=Math.max(0,troopers.indexOf(s.squad?.[s.enemy?.target]));
    const ranks=closeBattle ? [[0,0],[-11,-6],[-15,7],[-28,-2],[-29,11]] : [[0,0],[-7,-4],[-12,5],[-18,-2],[-21,7]];
    const allyPoints=Array.from({length:count},(_,i)=>({
      x:clamp(allyX+ranks[i][0]*unitScale,10,w-10),
      y:clamp(allyY+ranks[i][1]*unitScale,24,h-7)
    }));
    // The last exchange remains in the save while the new turn is open. Animate only
    // the on-screen exchange so loading a save never fires last turn's volley again.
    const result=closeBattle&&!reduced&&s.last?.turn===s.turn&&actionTime>=0&&actionTime<950?s.last:null;
    const reply=result&&result.incoming>0;
    const volleyOrder=[activeIndex,...allyPoints.map((_,i)=>i).filter(i=>i!==activeIndex)];
    for(const i of [3,1,0,2,4].filter(index=>index<count)){
      const p=allyPoints[i];
      if(closeBattle)allegiance(g,p,unitScale,true,i===activeIndex);
      const jolt=reply&&i===targetIndex&&result.hurt>0?Math.sin(Math.PI*clamp((actionTime-680)/145,0,1))*2.4:0;
      soldier(g,p.x-jolt*unitScale,p.y,unitScale,'ally',i,(walk||landing&&shoreTime>.53&&shoreTime<1)&&!result,now,Boolean(result && result.attack>0 && actionTime>=volleyOrder.indexOf(i)*66 && actionTime<volleyOrder.indexOf(i)*66+180));
    }
    if(!v.overview&&s.phase==='route'){
      pill(g,x,y+17*sc,m.sector===1&&!m.step?'Beachhead':'Your squad',{font:clamp(h*.037,9,10.7),w,h,bg:'#324a3d',border:'#a4ae84',color:'#f4e9bf'},82);
    }
    if(battle){
      const capacity=s.route.fort?4:3;
      const hp=result?result.enemyBefore:s.enemy.hp;
      const foes=clamp(Math.ceil(capacity*hp/s.enemy.maxHp),1,capacity);
      const laneDepth=s.route.terrain==='bridge'?.32:.76;
      const spread=s.route.terrain==='marsh'?.62:1;
      const positions=Array.from({length:foes},(_,i)=>{
        const x=clamp(enemyX+[0,19,-19,32][i]*unitScale*spread,15,w-16);
        const top=closeBattle&&x>w-98?42+24*unitScale:26;
        return {x,y:clamp(enemyY+[0,-13,12,6][i]*unitScale*laneDepth,top,h-8)};
      });
      const struck=Math.max(0,foes-1),response=0;
      const foe=positions[struck],gunner=positions[response];
      const remaining=result?Math.ceil(capacity*result.enemyAfter/s.enemy.maxHp):foes;
      const damage=result?result.enemyBefore-result.enemyAfter:0;
      // Paint back to front so foreground characters can naturally overlap.
      for(const i of [1,0,3,2].filter(i=>i<foes)){
        const p=positions[i],hit=result&&i===struck&&damage>0;
        const jolt=hit?Math.sin(Math.PI*clamp((actionTime-150)/150,0,1))*2.6:0;
        const retreat=result&&i>=remaining?clamp((actionTime-780)/150,0,1):0;
        g.save();g.globalAlpha=1-retreat;
        if(closeBattle)allegiance(g,p,.85*unitScale,false,false);
        soldier(g,p.x+(jolt+retreat*6)*unitScale,p.y,unitScale*.84,'enemy',i,false,now,Boolean(reply&&i===response&&actionTime>=485&&actionTime<660));
        g.restore();
      }
      if(result){
        const target=allyPoints[targetIndex];
        const impact={x:foe.x,y:foe.y-12*unitScale};
        if(damage>0){
          const shots=Math.max(count,Math.min(3,Math.ceil(damage/10)));
          for(let i=0;i<shots;i++){
            const shooter=allyPoints[volleyOrder[i%count]];
            const muzzle={x:shooter.x+12*unitScale,y:shooter.y-15*unitScale};
            tracer(g,muzzle,impact,(actionTime-66*i)/210,false,Math.max(.85,sc));
          }
          impactLabel(g,{x:impact.x,y:foe.y-26*unitScale},'−'+damage+' HP','#ffe6a4',(actionTime-155)/665,w,h);
        }
        if(reply){
          tracer(g,{x:gunner.x-9*unitScale,y:gunner.y-13*unitScale},
            {x:target.x,y:target.y-15*unitScale},(actionTime-480)/300,true,Math.max(.85,sc));
          const hpLoss=Math.min(result.hurt,result.targetBefore+(targetIndex===activeIndex?result.appliedHeal:0));
          impactLabel(g,{x:target.x,y:target.y-32*unitScale},hpLoss?'−'+hpLoss+' HP':'Blocked',hpLoss?'#ffbda8':'#b6ead4',(actionTime-660)/345,w,h);
        }
      }
    }
    g.setTransform(1,0,0,1,0,0);
    v.needsAnimation=Boolean((landing&&shoreTime<1)||walk||(close&&!reduced&&elapsed<1480)||(battle&&!reduced&&now-(last?.hitTime??-1e6)<1350));
  }
  function schedule(v){
    if(v.raf||!v.s)return;
    const frame=(now)=>{
      v.raf=0;
      if(!v.canvas.isConnected)return;
      draw(v,now);
      if(v.needsAnimation||(!art.miniatures||!art['field-company']||!art['view-map']||!art['campaign-regions'])&&now-v.firstPaint<4400)v.raf=requestAnimationFrame(frame);
    };
    v.raf=requestAnimationFrame(frame);
  }
  function render(canvas,s,options={}){
    if(!canvas||!s)return;
    loadArt();
    let v=views.get(canvas);const now=performance.now();
    if(!v){
      v={canvas,s,overview:false,raf:0,firstPaint:now,motion:root.matchMedia?.('(prefers-reduced-motion: reduce)')};
      v.click=(evt)=>{
        if(v.s.phase!=='route')return;
        const rect=canvas.getBoundingClientRect(),x=evt.clientX-rect.left,y=evt.clientY-rect.top;
        const hits=v.scene?.hits||[];
        const hit=hits.find(r=>x>=r.box.x-4&&x<=r.box.x+r.box.w+4&&y>=r.box.y-5&&y<=r.box.y+r.box.h+5)
          ||hits.filter(r=>Math.hypot(x-r.x,y-r.y)<r.range).sort((a,b)=>Math.hypot(x-a.x,y-a.y)-Math.hypot(x-b.x,y-b.y))[0];
        if(hit)v.onSelect?.(hit.id);
      };
      canvas.addEventListener('click',v.click);
      if(root.ResizeObserver){v.resize=new ResizeObserver(()=>schedule(v));v.resize.observe(canvas);}
      views.set(canvas,v);
    }
    if(v.s?.seed!==s.seed)v.overview=false;
    v.s=s;v.onSelect=options.onSelect||options.onRoute;v.selected=options.selectedId||null;
    if(typeof options.overview==='boolean')v.overview=options.overview;
    const id=s.seed,descriptor=[s.sector,s.phase,s.route?.id].join('/'),last=remembered.get(id)||{};
    if(last.descriptor!==descriptor){
      const arrived=['battle','event'].includes(s.phase);
      if(s.phase==='route'&&s.sector===1&&!s.step)last.landTime=now;
      last.moveTime=arrived&&last.descriptor?now:-1e6;last.hitTime=-1e6;last.hit=null;last.descriptor=descriptor;
    }
    if(s.last){
      const sig=[s.last.exchangeId||s.turn,s.last.enemyBefore,s.last.enemyAfter,s.last.targetAfter].join('/');
      if(sig!==last.hit){last.hit=sig;last.hitTime=now;}
    }
    remembered.set(id,last);if(remembered.size>24)remembered.delete(remembered.keys().next().value);
    draw(v,now);schedule(v);
  }
  function dispose(canvas) {
    const v=views.get(canvas);if(!v)return;
    cancelAnimationFrame(v.raf);v.resize?.disconnect();canvas.removeEventListener('click',v.click);views.delete(canvas);
  }
  function toggleOverview(canvas){
    const v=views.get(canvas);if(!v)return false;
    v.overview=!v.overview;draw(v,performance.now());schedule(v);return v.overview;
  }
  root.FieldMap={regionName,render,dispose,toggleOverview,isOverview:canvas=>!!views.get(canvas)?.overview};
})(globalThis);
