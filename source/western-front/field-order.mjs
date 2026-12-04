// An order reassigns one part of a played die's output. Pair, rank and
// company bonuses already earned by the set keep their ordinary values.
const fieldExchanges = [
  {key:'push', name:'Push forward', cost:'cover', gain:'ground', ground:1, cover:-2},
  {key:'cover', name:'Take cover', cost:'ground', gain:'cover', ground:-2, cover:1}
];

export function fieldOrdersFor(run, faces){
  if(!run?.mixed || run.supply<1 || !Array.isArray(faces))return [];
  const people=[], crewed=[];
  faces.forEach((face,i)=>{
    if(!face.active)return;
    if(face.family==='troop')people.push(i);
    if(face.family==='weapon' && face.crew)crewed.push(i);
  });
  if(!people.length)return [];
  const options=[];
  for(const exchange of fieldExchanges){
    // Prefer a troop's own ability. If a weapon pays, use the troop assigned
    // to that weapon, in the same face order as the rolled field company.
    let source=people.find(i=>faces[i][exchange.cost]>=2);
    if(source===undefined)source=faces.findIndex(f=>f.active && f[exchange.cost]>=2);
    if(source<0)continue;
    const actor=people.includes(source)?source:(people[crewed.indexOf(source)]??people[0]);
    options.push({
      key:exchange.key, name:exchange.name, cost:1,
      detail:'Give up 2 '+exchange.cost+' for 1 '+exchange.gain+'.',
      ground:exchange.ground, cover:exchange.cover,
      actor, source, members:source===actor?[actor]:[actor,source]
    });
  }
  return options;
}
