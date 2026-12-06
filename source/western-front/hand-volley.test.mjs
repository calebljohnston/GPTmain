import assert from 'node:assert/strict';
import test from 'node:test';
import {handNew, handReplyDice} from './hand-combat.mjs';
import {handField} from './hand-field.mjs';
import {handFieldShot} from './hand-effects.mjs';

test('every live skirmish band has one enemy piece and the exposed piece leaves first',()=>{
  const run=handNew(9,true);
  for(const hp of [200,151,150,101,100,51,50,1,0]){
    run.enemyHP=hp;
    const field=handField(run,null,[],'map');
    const pieces=[...field.matchAll(/<div class="rfActor rfFoe hfEnemy"[^>]+>/g)].map(v=>v[0]);
    const visible=pieces.filter(v=>!v.includes(' hidden'));
    const count=handReplyDice(hp,true);
    assert.equal(visible.length,count);
    assert.deepEqual(visible.map(v=>Number(v.match(/data-enemy-seat="(\d+)"/)[1])),
      Array.from({length:count},(_,i)=>count-i-1));
    assert.equal(visible.filter(v=>v.includes('data-exposed')).length,Number(count>0));
    if(count)assert(visible[0].includes('data-exposed'));
  }
  const legacy=handNew(1,false);
  legacy.maxEnemyHP=legacy.enemyHP=800;
  assert.equal((handField(legacy,null).match(/class="rfActor rfFoe hfEnemy"/g)||[]).length,4);
});

function stage(reduced=false){
  const doc={defaultView:{matchMedia:()=>({matches:reduced})},createElement:element};
  function element(){
    return {ownerDocument:doc,children:[],dataset:{},style:{setProperty(k,v){this[k]=v;}},
      append(...items){this.children.push(...items);},setAttribute(k,v){this[k]=v;}};
  }
  const layer=element();
  layer.getBoundingClientRect=()=>({left:0,top:0,width:340,height:135});
  function actor(x,y){
    const p=element();p.getBoundingClientRect=()=>({left:x,top:y,width:32,height:32});
    p.querySelector=()=>p;
    return p;
  }
  const world=element();world.querySelector=()=>layer;
  return {world,layer,source:actor(65,68),other:actor(88,62),target:actor(254,58)};
}
test('signatures, shell arcs and separate burst arrivals are deterministic at all playback speeds',()=>{
  for(const [weapon,kind,count,art] of [
    ['rifle','shot',1,'dust'],['marksman','precision',1,'dust'],['burstRifle','burst',3,'dust'],
    ['automatic','burst',4,'dust'],['mortar','shell',1,'blast'],['bazooka','rocket',1,'blast']
  ]){
    const arrivals=[];
    for(const speed of [1,2,3]){
      const {world,layer,source,target}=stage();
      const arrival=handFieldShot(world,{from:source,to:target,weapon,tone:'hit',label:'−40 HP',speed});
      const shots=layer.children.filter(n=>n.className==='hxProjectile');
      assert.equal(shots.length,count);assert(shots.every(n=>n.dataset.kind===kind));
      assert.equal(shots[0].style.offsetPath.includes(' Q '),weapon==='mortar');
      assert.equal(layer.children.filter(n=>n.className==='hxCel'&&n.dataset.art==='muzzle').length,count);
      assert.equal(layer.children.filter(n=>n.className==='hxDamage').length,1);
      const strikes=layer.children.filter(n=>n.className==='hxCel'&&n.dataset.art===art);
      assert.equal(Math.round(parseFloat(strikes.at(-1).children[0].style.animationDelay)*speed),arrival);
      const last=shots.at(-1);
      assert.equal(Math.round((parseFloat(last.style.animationDelay)+parseFloat(last.style.animationDuration))*speed),arrival);
      arrivals.push(arrival);
    }
    assert.equal(new Set(arrivals).size,1);
  }
});
test('other rolled soldiers fire from their own muzzles with one scored contact',()=>{
  const {world,layer,source,other,target}=stage();
  const arrival=handFieldShot(world,{from:source,to:target,weapon:'standard',tone:'hit',label:'−30 HP',wingmen:[other]});
  const rounds=layer.children.filter(n=>n.className==='hxProjectile');
  assert.equal(rounds.length,2);
  assert.notEqual(rounds[0].style.offsetPath,rounds[1].style.offsetPath);
  assert.equal(other['data-effect'],'firing');
  const wingArrival=parseFloat(rounds[1].style.animationDelay)+parseFloat(rounds[1].style.animationDuration);
  assert(wingArrival<arrival);
  assert.equal(layer.children.filter(n=>n.className==='hxDamage').length,1);
});
test('an enemy miss lands in nearby dirt and reduced motion keeps one static readable impact',()=>{
  for(const reduced of [false,true]){
    const {world,layer,source,target}=stage(reduced);
    const arrival=handFieldShot(world,{from:target,to:source,weapon:'reply',tone:'miss',label:'Miss'});
    const main=layer.children.find(n=>n.dataset.art==='dust');
    assert(main);
    assert(parseFloat(main.style.left)>source.getBoundingClientRect().left+32);
    assert.equal(layer.children.filter(n=>n.className==='hxDamage').length,1);
    assert.equal(arrival===0,reduced);
    assert.equal(layer.children.some(n=>n.className==='hxProjectile'),!reduced);
  }
});
