/* Camp changes address a physical die so two copies can develop different faces. */
(function (root, factory) {
  const api=factory();
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  root.FieldBag=api;
})(globalThis, function () {
  'use strict';
  const copyCost=5, handSize=5;

  function action(s, command, catalog) {
    if(s.phase!=='camp') return false;
    const reserve=s.reserve || [];
    if(command.type==='restoreDie'){
      const index=reserve.findIndex(die=>die.id===command.id);
      if(index<0) return false;
      s.bag.push(reserve.splice(index,1)[0]);
      return true;
    }
    const index=s.bag.findIndex(die=>die.id===command.id);
    if(index<0) return false;
    if(command.type==='stow'){
      if(s.bag.filter(d=>d.type===s.bag[index].type).length<=(s.bag[index].type==="field"?handSize:1)) return false;
      s.reserve=reserve;
      reserve.push(s.bag.splice(index,1)[0]);
      return true;
    }
    if(command.type==='copyDie'){
      const original=s.bag[index], item=catalog.byId[original.source];
      if((!item && original.type!=="field") || s.coins<copyCost) return false;
      const levels=[0,0,0,0,0,0];
      if(item) levels[item.pip-1]=1;
      s.bag.push({id:'d'+(++s.serial),type:original.type,source:original.source,levels});
      s.coins-=copyCost;
      return true;
    }
    return false;
  }

  return {action,copyCost,handSize};
});
