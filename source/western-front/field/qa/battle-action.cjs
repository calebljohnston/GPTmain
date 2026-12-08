// A player must acknowledge the result or roll before another exchange can begin.
function nextBattleAction(run) {
  if(run.battleStep==='ready') return 'roll-gear';
  if(run.battleStep==='gear') return 'roll-attack';
  if(run.battleStep==='result'){
    const action={continue:'roll-gear',secured:'claim-position',defeat:'end-battle'}[run.battleOutcome];
    if(!action)throw Error('Unknown battle result: '+run.battleOutcome);
    return action;
  }
  return 'commit';
}
module.exports={nextBattleAction};
