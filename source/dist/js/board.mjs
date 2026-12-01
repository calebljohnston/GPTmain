import { frontIntent, frontActors, gunSignal } from './front.mjs';
import { xy, seeded, ROLES, RULES as R, distance } from './content.mjs';
import { cardPreview } from './cards.mjs';
import { reachable, shot, satchel, preview, defenseZone, radioWatchers } from './engine.mjs';
const C = 92,
  N = C * 8,
  center = p => xy(p).map(v => (v + .5) * C);
let atlas = null, pasture = null;
export function prepareArtwork(refresh) {
  function load(url, onReady) {
    const img = new Image();
    img.onload = () => { onReady(img); bgCache = {}; refresh(); };
    img.src = url;
  }
  load('art/miniatures.webp', img => { atlas = img; });
  load('art/pasture.webp', img => { pasture = img; });
}
function stamp(c, index, x, y, size, flip=false) {
  if(!atlas)return false;
  const cell=atlas.naturalWidth/3;
  c.save();c.translate(x,y);if(flip)c.scale(-1,1);
  c.drawImage(atlas,(index%3)*cell,Math.floor(index/3)*cell,cell,cell,-size/2,-size/2,size,size);
  c.restore();return true;
}
function rect(c, x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
}
function ellipse(c, x, y, rx, ry, col, angle = 0) {
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  c.fill();
}
function stroke(c, pts, col, w = 2, dash = []) {
  c.save();
  c.beginPath();
  c.setLineDash(dash);
  c.strokeStyle = col;
  c.lineWidth = w;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.stroke();
  c.restore();
}
function tree(c, x, y, size, r) {
  ellipse(c, x + 8, y + 10, size * .94, size * .62, '#38442d66', .4);
  ellipse(c, x, y, size * .91, size * .83, '#394933');
  for (let i = 0; i < 28; i++) {
    const a = r() * Math.PI * 2,
      rr = Math.sqrt(r()) * size * .82,
      xx = x + Math.cos(a) * rr,
      yy = y + Math.sin(a) * rr * .87;
    ellipse(c, xx, yy, 3 + r() * 5, 2 + r() * 4, ['#475a38', '#687548', '#82905b', '#526541', '#384832'][Math.floor(r() * 5)]);
  }
}
function bags(c, x, y, dir) {
  c.save();
  c.translate(x, y);
  c.rotate({
    n: 0,
    s: Math.PI,
    e: Math.PI / 2,
    w: -Math.PI / 2
  }[dir]);
  for (let i = -2; i <= 2; i++) {
    const xx = i * 13,
      yy = -31 + Math.abs(i) * 1.3;
    c.save();
    c.translate(xx, yy);
    c.rotate(i * .08);
    ellipse(c, 2, 3, 10, 5, '#41402c88');
    ellipse(c, 0, 0, 8.5, 5.8, '#5c5941');
    ellipse(c, -1, -1, 7.9, 4.3, '#b9ac7c');
    stroke(c, [[-5, 1], [0, 2], [5, 1]], '#8e815a', 1);
    c.restore();
  }
  c.restore();
}
let bgCache = {};
function ground(s) {
  const b = s.battle,
    site = s.sites[b.id],
    key = s.seed + b.id + site.terrain.join('');
  if (bgCache.key === key) return bgCache.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const c = canvas.getContext('2d'),
    r = seeded(s.seed + b.id.charCodeAt(0) * 31);
  rect(c, 0, 0, N, N, '#a5a37b');
  for (let i = 0; i < 2000; i++) ellipse(c, r() * N, r() * N, r() * 28 + 2, r() * 15 + 1, ['#b5af8650', '#79865840', '#c9bb9544', '#93996777'][i % 4], r() * 3);
  for (let i = 0; i < 15500; i++) {
    const x = r() * N,
      y = r() * N;
    rect(c, x, y, 1 + r() * 2, 1 + r() * 1.8, r() < .5 ? '#4f59342b' : '#e5d9ac42');
  }
  if(pasture){
    c.save();c.translate(N/2,N/2);
    c.rotate(({road:0,ridge:1,depot:2,battery:3}[b.id]||0)*Math.PI/2);
    c.drawImage(pasture,-N/2,-N/2,N,N);c.restore();
    rect(c,0,0,N,N,'#38452f18');
  }
  // Worn field paths lead toward each written objective.
  const goal = center(site.goal);
  const path = [[N * .36, N + 20], [N * .41, N * .71], [goal[0] - 15, N * .53], [goal[0] + 13, goal[1]], [goal[0] + 55, -10]];
  stroke(c, path, '#8d876a66', 44);
  stroke(c, path, '#c0b38b', 37);
  stroke(c, path, '#ad9e7877', 27);
  stroke(c, path.map(([x,y])=>[x-9,y]), '#ddd0a575', 4);
  stroke(c, path.map(([x,y])=>[x+10,y]), '#6e63465c', 4);
  if(b.id==='depot') {
    const trackY=4.5*C;
    for(let x=0;x<N;x+=18)rect(c,x,trackY-10,5,24,'#76684977');
    for(const y of [trackY-7,trackY+10])stroke(c,[[0,y],[N,y]],'#78786b',3);
  }
  let blockedCount=0;
  for (let p = 0; p < 64; p++) {
    const [xx, yy] = xy(p),
      x = xx * C,
      y = yy * C,
      t = site.terrain[p];
    if (t === '~' || t === '=') {
      const water=c.createLinearGradient(0,y,0,y+C);
      water.addColorStop(0,'#3e6458');water.addColorStop(.25,'#588278');water.addColorStop(.64,'#648c84');water.addColorStop(1,'#496d60');
      rect(c,x,y,C,C,water);
      rect(c, x, y, C, 5, '#777b54');
      rect(c, x, y + C - 5, C, 5, '#787a51');
      for (let i = 0; i < 53; i++) {
        const bx = x + r() * C,
          by = y + 6 + r() * (C - 12);
        stroke(c, [[bx, by], [Math.min(x + C, bx + r() * 14), by - 1]], i % 2 ? '#b1c0a98a' : '#627f7977', 1.4);
      }
      if (t === '=' && (site.terrain[24] === '=' ? xx <= 1 : xx >= 6)) {
        for (let j = 0; j < 13; j++) {
          const bx = x + 14 + j * 17 % 65,
            by = y + j * 7;
          ellipse(c, bx, by, 7, 3, '#586e69');
          ellipse(c, bx - 1, by - 1, 7, 3, '#b8b69a');
        }
      } else if (t === '=') {
        rect(c,x,y,C,C,'#8e8670');
        for(let j=0;j<11;j++)for(let k=-1;k<5;k++){
          const bx=k*23+(j%2)*11;
          const left=Math.max(0,bx),right=Math.min(C,bx+22);
          if(right>left)rect(c,x+left,y+j*8.5,right-left,7.5,['#aaa18a','#b8ad93','#9c947e'][Math.floor(r()*3)]);
        }
        const first=site.terrain[24]==='='?4:2;
        const edge=xx===first?x+3:x+C-7;
        rect(c,edge,y,7,C,'#5c604e');
        for(let j=0;j<6;j++){rect(c,edge-1,y+j*16,8,14,'#c9bda2');rect(c,edge+5,y+j*16,2,14,'#85816a');}
      }
    } else {
      for (let i = 0; i < 11; i++) {
        const bx = x + r() * C,
          by = y + r() * C;
        stroke(c, [[bx - 2, by - 3], [bx, by], [bx + 1, by - 6]], '#5e694349', 1.3);
      }
      if (t === 'T') {
        const props={road:[0,1],depot:[2,1,5],ridge:[1,1,0],battery:[3,1,3]};
        const kinds=props[b.id];
        const prop=kinds[blockedCount++ % kinds.length];
        if(stamp(c,prop,x+C/2,y+C/2,prop===1?C:C*.95)) {
          // Footprint remains inside the exact impassable tile.
        } else if ((p + s.seed) % 4 === 0) {
          c.save();
          c.translate(x + C / 2, y + C / 2);
          c.rotate(-.11);
          rect(c, -33, -24, 74, 57, '#4d503852');
          rect(c, -35, -29, 68, 54, '#77725e');
          rect(c, -32, -29, 63, 25, '#a99b7f');
          rect(c, -32, -5, 63, 24, '#8a7b60');
          for (let i = -29; i < 31; i += 5) stroke(c, [[i, -27], [i, 17]], '#5e5a4a44', 1);
          stroke(c, [[-35, -5], [33, -5]], '#d1b997', 3);
          rect(c, 14, -18, 7, 8, '#625b4c');
          c.restore();
        } else {
          for (const [dx, dy, rd] of [[21, 29, 19], [52, 22, 23], [72, 48, 20], [32, 64, 25], [55, 60, 22]]) tree(c, x + dx, y + dy, rd, r);
        }
      }
      if ('nsew'.includes(t)) bags(c, x + C / 2, y + C / 2, t);
    }
    stroke(c, [[x, y], [x + C, y], [x + C, y + C]], '#403f3038', 1.3);
  }
  bgCache = {
    key,
    canvas
  };
  return canvas;
}
function objective(c, p, secured, crate, site) {
  const [x, y] = center(p);
  c.save();
  c.translate(x, y);
  c.strokeStyle = secured ? '#3f655b' : '#9a5e22';
  c.lineWidth = 3;
  c.setLineDash([7, 5]);
  c.strokeRect(-C * .43, -C * .43, C * .86, C * .86);
  c.setLineDash([]);
  if ((crate || site==='ridge') && stamp(c,crate?5:4,0,-1,C*.74)) {
    badge(c,0,30,crate?'CACHE':'RADIO','#5a472b');
  } else if (crate) {
    rect(c, -17, -8, 34, 25, '#755632');
    rect(c, -16, -10, 32, 22, '#b79151');
    stroke(c, [[-15, -9], [15, 11]], '#664a29', 3);
    stroke(c, [[-9, -10], [-9, 13]], '#584b36', 3);
    stroke(c, [[9, -10], [9, 13]], '#584b36', 3);
  } else {
    ellipse(c, 5, 12, 19, 5, '#34362355', .2);
    stroke(c, [[-11, 18], [-11, -23]], '#363b2b', 4);
    c.fillStyle = secured ? '#5a8273' : '#d9953e';
    c.beginPath();
    c.moveTo(-10, -22);
    c.lineTo(16, -18);
    c.lineTo(8, -11);
    c.lineTo(17, -5);
    c.lineTo(-10, -9);
    c.fill();
    c.strokeStyle = '#53482c';
    c.lineWidth = 1.5;
    c.stroke();
  }
  c.restore();
}
function soldier(c, u, x, y, selected, angle, hit, carrier) {
  const ally = u.side === 'ally';
  c.save();
  c.translate(x, y);
  if (!u.hp) {
    stroke(c, [[-8, -8], [8, 8]], '#453f34', 4);
    stroke(c, [[8, -8], [-8, 8]], '#453f34', 4);
    c.restore();
    return;
  }
  ellipse(c, 4, 8, 24, 15, '#33372259', .3);
  c.beginPath();
  c.arc(0, 0, 26, 0, Math.PI * 2);
  c.lineWidth = selected ? 4 : 2.5;
  c.fillStyle = ally ? '#4f777a88' : '#954b3c88';
  c.fill();
  c.strokeStyle = selected ? '#fbde7c' : ally ? '#b5dadc' : '#edb09b';
  c.stroke();
  const figure={rifle:6,scout:7,medic:8,sapper:9,sentry:10,patrol:10,gunner:11}[u.role];
  const facing=angle < -.4 || angle > 2;
  if(!stamp(c,figure,0,-4,67,facing)) {
  c.save();
  c.rotate(angle);
  ellipse(c, -6, 10, 5, 10, '#393c30', -.17);
  ellipse(c, 7, 10, 5, 10, '#444235', .2);
  ellipse(c, 0, 2, 14, 17, ally ? '#596142' : '#61665b');
  rect(c, -13, -4, 7, 15, ally ? '#77734f' : '#727168');
  if (u.role === 'medic') {
    rect(c, -16, -3, 9, 11, '#d3c9a7');
    rect(c, -13, -2, 3, 8, '#995340');
    rect(c, -15, 0, 7, 3, '#995340');
  }
  if (u.role === 'sapper') {
    rect(c, -14, 2, 6, 11, '#a69b70');
    rect(c, -14, 5, 6, 2, '#534e39');
  }
  if (u.role === 'scout') {
    stroke(c, [[-11, 9], [6, 13]], '#a69c74', 5);
  }
  ellipse(c, 12, -3, 5, 11, ally ? '#7c805a' : '#838377', .27);
  stroke(c, [[6, 11], [10, -5], [9, -30]], '#343830', 4.5);
  stroke(c, [[6, 10], [10, -7]], '#7d6542', 4);
  ellipse(c, 8, -8, 4, 4, '#bea381');
  ellipse(c, -5, -5, 5, 6, '#b19a78');
  ellipse(c, -1, -3, 11, 12, ally ? '#414b35' : '#454a43');
  ellipse(c, -2, -6, 11, 9, ally ? '#7d8860' : '#818579');
  stroke(c, [[-11, -3], [-4, 0], [6, 0]], ally ? '#a7ae84' : '#9b9b8a', 2);
  c.restore();
  }
  if (hit > 0) {
    ellipse(c, 0, 0, 18 * (1 - hit * .4), 17, 'rgba(245,216,166,' + hit * .58 + ')');
  }
  const width = 43,
    max = ally ? R.soldierHealth : ROLES[u.role].hp;
  rect(c, -width / 2-1, 27, width+2, 7, '#242e29');
  rect(c, -width / 2, 28, width * u.hp / max, 5, ally ? '#b6d8c9' : '#db8a6c');
  for(let i=1;i<max;i++)rect(c,-width/2+i*width/max,28,1.5,5,'#273329');
  c.textAlign = 'center';
  c.font = 'bold 15px monospace';
  c.fillStyle = '#fbefd0';
  c.strokeStyle = '#353d31';
  c.lineWidth = 3;
  const label = carrier ? '▣' : ally ? u.name[0] : {
    sentry: 'S',
    patrol: 'P',
    gunner: 'G'
  }[u.role];
  c.strokeText(label, -22, -19);
  c.fillText(label, -22, -19);
  if (ally) {
    for (let i = 0; i < 2; i++) rect(c, 12 + i * 6, -23, 4, 5, i < u.ap ? '#f6da82' : '#635e4c');
  }
  c.restore();
}
function badge(c,x,y,text,color) {
  c.save(); c.font='bold 14px monospace'; c.textAlign='center';
  const width=c.measureText(text).width+10;
  rect(c,x-width/2,y-10,width,17,color);
  c.fillStyle='#faf0ce'; c.fillText(text,x,y+3); c.restore();
}
function puff(c, p, alpha) {
  const [x, y] = center(p);
  c.save();
  c.globalAlpha = alpha;
  for (let k = 0; k < 13; k++) {
    const ox = Math.cos(k * 2.4) * Math.sqrt(k) * 10,
      oy = Math.sin(k * 2.4) * Math.sqrt(k) * 9;
    ellipse(c, x + ox, y + oy, 25, 20, k % 2 ? '#dbd9c9' : '#bcbdb0', k * .2);
  }
  c.restore();
}
export function drawBoard(canvas, s, {
  selected,
  mode,
  plan,
  inspect,
  card,
  coach,
  anim
} = {}) {
  if (!canvas || !s.battle) return;
  canvas.width = N;
  canvas.height = N;
  const c = canvas.getContext('2d'),
    b = s.battle,
    u = b.units.find(v => v.id === selected);
  if(b.front){mode='hand';card=null;}
  c.drawImage(ground(s), 0, 0);
  c.font = 'bold 12px monospace';
  c.fillStyle = '#444c36';
  c.textAlign = 'center';
  for (let i = 0; i < 8; i++) {
    c.fillText(String.fromCharCode(65 + i), (i + .5) * C, 13);
    c.fillText(8 - i, 8, (i + .5) * C);
  }
  for (let col = 0; col < 8; col++) {
    rect(c, col * C, 7 * C, C, 6, '#567b7c');
  }
  if ((!card || card==='field' && !u?.fieldUsed) && u && u.hp && u.ap && mode === 'move' && !anim) {
    for (const [p] of reachable(s, u)) {
      const [x, y] = xy(p);
      rect(c, x * C + 2, y * C + 2, C - 4, C - 4, '#a1d6c24d');
      c.strokeStyle = '#536f5659';
      c.lineWidth = 2;
      c.strokeRect(x * C + 3, y * C + 3, C - 6, C - 6);
      ellipse(c, (x + .5) * C, (y + .5) * C, 2.4, 2.4, '#435f5388');
    }
  }
  if ((!card || card==='field' && !u?.fieldUsed) && u && u.ap && ['move','shoot','mark','pin'].includes(mode) && !anim) for (const v of b.units.filter(v => v.side === 'enemy' && v.hp && shot(s, u, v, mode==='mark'?R.markRange:undefined).ok)) {
    const [x, y] = center(v.p);
    c.strokeStyle = '#993f2a';
    c.lineWidth = 3;
    c.setLineDash([4, 4]);
    c.beginPath();
    c.arc(x, y, 32, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }
  if(u?.ap && !anim && ['smoke','aid'].includes(mode)) for(let p=0;p<64;p++) {
    if(!preview(s,u.id,mode,p).ok)continue;
    const [x,y]=xy(p);rect(c,x*C+3,y*C+3,C-6,C-6,'#c7e3c338');
    c.strokeStyle='#496b59';c.lineWidth=2;c.strokeRect(x*C+3,y*C+3,C-6,C-6);
  }
  if(card && card!=='field' && !anim) {
    for(let p=0;p<64;p++) {
      const option=cardPreview(s,selected,card,p);
      if(!option.ok)continue;
      const [x,y]=xy(p);
      rect(c,x*C+2,y*C+2,C-4,C-4,'#b9da9c4f');
      c.strokeStyle='#fff1a4';c.lineWidth=3;c.strokeRect(x*C+4,y*C+4,C-8,C-8);
      if(card==='rush' && !option.cost)badge(c,(x+.5)*C,(y+.57)*C,'FREE','#445541');
      else if(!b.units.some(a=>a.hp&&a.p===p))ellipse(c,(x+.5)*C,(y+.5)*C,4,4,'#ffe6a5');
    }
  }
  if(b.defend&&!b.front){
    const zone=new Set(defenseZone(s));
    for(const p of zone){
      const [x,y]=xy(p).map(n=>n*C);
      for(const [neighbor,a,z] of [[p-8,[x,y],[x+C,y]],[p+8,[x,y+C],[x+C,y+C]],[p-1,[x,y],[x,y+C]],[p+1,[x+C,y],[x+C,y+C]]]){
        if(!zone.has(neighbor)){stroke(c,[a,z],'#51462f',7);stroke(c,[a,z],'#ffdb7f',4,[11,5]);}
      }
    }
  }
  const watchers=b.front?[]:radioWatchers(s);
  const enemy = b.units.find(v => v.id === inspect && v.side === 'enemy' && v.hp > 0);
  if (enemy && !anim && !b.front) for (let p = 0; p < 64; p++) if (shot(s, enemy, {
    p
  }).ok) {
    const [x, y] = xy(p);
    rect(c, x * C + 2, y * C + 2, C - 4, C - 4, '#aa493c32');
  }
  const pos = !b.defend && b.id === 'depot' ? b.crate : s.sites[b.id].goal;
  if (b.id !== 'depot' || !b.carrier) objective(c, pos, !!b.armed || b.defend, !b.defend && b.id === 'depot', b.defend?'defense':b.id);
  if (!anim && Number.isInteger(coach) && !plan) {
    const [x,y] = xy(coach);
    c.strokeStyle = '#ffe7a2'; c.lineWidth = 5; c.setLineDash([14,8]);
    c.strokeRect(x*C+5,y*C+5,C-10,C-10); c.setLineDash([]);
  }
  for (const e of b.units.filter(v=>v.hp && Number.isInteger(v.aim))) {
    const [x,y]=center(e.aim);
    stroke(c, [center(e.p),[x,y]],'#944229',3,[5,7]);
    c.strokeStyle='#913d2c'; c.lineWidth=5;
    c.strokeRect(x-C*.42,y-C*.42,C*.84,C*.84);
    badge(c,x,y+C*.34,'SIGHTED','#803b30');
  }
  const loot=b.front?null:satchel(s);
  if(loot!==null){
    const [x,y]=center(loot);
    c.save();c.translate(x,y);c.rotate(Math.PI/4);rect(c,-17,-17,34,34,'#7e5530');rect(c,-14,-14,28,28,'#e7be68');c.restore();
    rect(c,x-12,y-7,24,16,'#52432e');rect(c,x-6,y-11,12,5,'#53412b');rect(c,x-2,y-6,4,12,'#f4da95');
    const limit=b.weather==='courier'?4:3;
    badge(c,x,y+30,b.turn===limit?'LAST TURN':'LOOT · T'+limit,'#664526');
  }
  if (plan?.ok) {
    const [x, y] = xy(plan.target);
    c.strokeStyle = '#ffe499';
    c.lineWidth = 4;
    c.strokeRect(x * C + 3, y * C + 3, C - 6, C - 6);
    if (plan.type === 'move') stroke(c, plan.path.map(center), '#fff1ba', 4, [6, 8]);
    if (['shoot','pin','mark'].includes(plan.type)) stroke(c, [center(u.p), center(plan.target)], '#963f28', 4, [7, 7]);
    if (plan.type === 'smoke') for (let p = 0; p < 64; p++) if (distance(p, plan.target) <= 1) {
      const [a, d] = xy(p);
      rect(c, a * C, d * C, C, C, '#e1e5dc60');
    }
  }
  for (let p = 0; p < 64; p++) if (b.smoke.some(f => distance(p, f.p) <= R.smokeRadius)) puff(c, p, .28);
  const aim=b.front?frontActors(s,selected,inspect).target:null;
  for (const u of b.units) {
    let [x, y] = center(u.p),
      angle = u.side === 'ally' ? -.2 : 3,
      hit = 0;
    if (anim?.event.unit === u.id) {
      const e = anim.event;
      if (e.type === 'move') {
        const progress = Math.min(.999999, anim.t) * (e.path.length - 1),
          i = Math.floor(progress),
          f = progress - i;
        const a = center(e.path[i]),
          z = center(e.path[i + 1]);
        x = a[0] + (z[0] - a[0]) * f;
        y = a[1] + (z[1] - a[1]) * f - Math.sin(f * Math.PI) * 2;
        angle = Math.atan2(z[0] - a[0], a[1] - z[1]);
      } else if (['shoot','pin','burst'].includes(e.type)) {
        const [tx, ty] = center(e.to);
        angle = Math.atan2(tx - x, y - ty);
      }
    }
    if (['shoot','pin','burst'].includes(anim?.event.type) && anim.event.to === u.p && anim.t > .35) hit = Math.max(0, 1 - (anim.t - .36) * 2);
    soldier(c, u, x, y, selected === u.id, angle, hit, b.carrier === u.id);
    if(u.hp && u.side==='enemy' && !anim && (!card || card==='field' && !b.units.find(a=>a.id===selected)?.fieldUsed) && mode==='move'){
      const p=preview(s,selected,'shoot',u.p);
      if(p.ok)badge(c,x,y+36,(p.damage>=u.hp?'KO':'−'+p.damage),'#723f33');
    }
    if(card && card!=='field' && u.hp && u.side==='enemy' && !anim){
      const offer=cardPreview(s,selected,card,u.p);
      if(offer.damage)badge(c,x,y+35,offer.damage>=u.hp?'KO':'−'+offer.damage,'#723f33');
    }
    if(watchers.some(e=>e.id===u.id) && !u.markedBy)badge(c,x,y-32,'WATCH','#724831');
    if(b.front && u.side==='enemy' && u.hp && !anim){
      if(b.front.caller===u.id && !u.pinned && !u.markedBy)badge(c,x,y-32,gunSignal(s).status==='armed'?'SALVO':'RADIO','#7a3929');
      const intent=frontIntent(s,u);badge(c,x,y+33,intent.label.toUpperCase(),intent.value?'#782f29':'#594935');
      if(aim?.id===u.id){c.strokeStyle='#ffd477';c.lineWidth=3;c.setLineDash([6,4]);c.beginPath();c.arc(x,y,35,0,2*Math.PI);c.stroke();c.setLineDash([]);}
    }
    if(u.dugIn)badge(c,x,y-31,'DUG IN','#3a594d');
    if (u.hp && (u.pinned || u.markedBy)) badge(c,x,y-33,u.pinned?'PINNED':'MARKED',u.pinned?'#705137':'#39665d');
  }
  if (anim) {
    const e = anim.event,
      t = anim.t;
    if (['shoot','pin','burst'].includes(e.type) && t > .16 && t < .65) {
      stroke(c, [center(e.from), center(e.to)], '#684126', 7);
      stroke(c, [center(e.from), center(e.to)], '#ffe7a2', 3);
      const [ax,ay]=center(e.from),[tx,ty]=center(e.to),len=Math.hypot(tx-ax,ty-ay)||1;
      const mx=ax+29*(tx-ax)/len,my=ay+29*(ty-ay)/len;
      for(let i=0;i<6;i++){const a=i*Math.PI/3+t,rr=i%2?8:16;stroke(c,[[mx,my],[mx+Math.cos(a)*rr,my+Math.sin(a)*rr]],'#ffce75',3);}
      ellipse(c,mx,my,5,5,'#fffce3');
    }
    if (['shoot','pin','burst'].includes(e.type) && t > .4) {
      const [x, y] = center(e.to);
      c.font = 'bold 24px sans-serif';
      c.textAlign = 'center';
      c.fillStyle = '#fff0c9';
      c.strokeStyle = '#7a382e';
      c.lineWidth = 4;
      c.strokeText((e.value?'−'+e.value:e.braced||e.guarded?'BLOCK':'MISS'), x, y - 28 * t);
      c.fillText((e.value?'−'+e.value:e.braced||e.guarded?'BLOCK':'MISS'), x, y - 28 * t);
    }
    if (['mark','aim','join','pin','wait','loot','brace','rally'].includes(e.type)) {
      const [x,y]=center(e.to);
      c.strokeStyle=e.type==='aim'?'#a04430':'#ffdda0'; c.lineWidth=4;
      c.beginPath(); c.arc(x,y,10+29*t,0,2*Math.PI); c.stroke();
      badge(c,x,y-32,({loot:'SATCHEL',mark:'MARK',aim:'SIGHTED',join:'DEPLOYED',brace:'DUG IN',rally:'+1 AP',pin:'PIN',wait:'HOLD'})[e.type], '#504632');
    }
    if(e.type==='join' && !b.units.some(u=>u.id===e.unit)) {
      const reserve=b.cards?.reserves.find(u=>u.id===e.unit);
      if(reserve){const [x,y]=center(e.to);c.save();c.globalAlpha=Math.min(1,t*2);soldier(c,reserve,x,y+(1-t)*10,true,-.2,0,false);c.restore();}
    }
    if (e.type === 'smoke') puff(c, e.to, t * .8);
    if (e.type === 'interact' || e.type === 'aid') {
      const [x, y] = center(e.to);
      c.strokeStyle = e.type === 'aid' ? '#c0e3cd' : '#ffe49c';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(x, y, 8 + t * 31, 0, Math.PI * 2);
      c.stroke();
    }
  }
}
