// An operation-wide scorecard for five-die skirmishes. Combat and the card
// read the same five dice, including a field six when it joined the pattern.
const hcUpperNames=['Ones','Twos','Threes','Fours','Fives','Sixes'];
const hcBoxes=[
  ...hcUpperNames.map((name,index)=>({key:'upper'+(index+1),name,face:index+1,rule:'Total of your '+name.toLowerCase()})),
  {key:'triple',name:'Three of a kind',rule:'Three alike · total of all dice'},
  {key:'quads',name:'Four of a kind',rule:'Four alike · total of all dice'},
  {key:'fullHouse',name:'Full house',rule:'Three alike and a pair · 25'},
  {key:'smallStraight',name:'Small straight',rule:'Four in a row · 30'},
  {key:'largeStraight',name:'Large straight',rule:'Five in a row · 40'},
  {key:'five',name:'Yahtzee',rule:'Five alike · 50'},
  {key:'chance',name:'Chance',rule:'Any hand · total of all dice'}
];
const hcByKey=new Map(hcBoxes.map(box=>[box.key,box]));
const hcOwn=(obj,key)=>Object.hasOwn(obj,key);
const hcEmpty=()=>({pages:0,banked:0,boxes:{},selected:null,last:null});
const hcTotal=boxes=>Object.values(boxes).reduce((sum,points)=>sum+points,0)+(hcUpper(boxes)>=63?35:0);
const hcUpper=boxes=>hcBoxes.slice(0,6).reduce((sum,box)=>sum+(boxes[box.key]||0),0);
const hcFull=card=>Object.keys(card.boxes).length===hcBoxes.length;
const hcSupplyStep=15;
export const handCardVolleyPoints=score=>Math.floor(score/2);

export function handCardScores(pattern){
  const dice=pattern?.values;
  if(!Array.isArray(dice)||dice.length!==5||!dice.every(n=>Number.isInteger(n)&&n>=1&&n<=6))return null;
  const counts=Array(7).fill(0);
  for(const value of dice)counts[value]++;
  const sum=dice.reduce((n,value)=>n+value,0),most=Math.max(...counts);
  let straight=0,chain=0;
  for(const n of counts.slice(1)){chain=n?chain+1:0;straight=Math.max(straight,chain);}
  return {...Object.fromEntries(hcBoxes.slice(0,6).map(({key,face})=>[key,counts[face]*face])),
    triple:most>=3?sum:0,quads:most>=4?sum:0,fullHouse:most===3&&counts.includes(2)?25:0,
    smallStraight:straight>=4?30:0,largeStraight:straight>=5?40:0,five:most===5?50:0,chance:sum};
}

function hcNextPage(card){
  return hcFull(card)?{...hcEmpty(),pages:card.pages+1,banked:card.banked+hcTotal(card.boxes),last:card.last}:card;
}
function hcView(run){
  const card=run.scorecard||hcEmpty();
  // Between positions show the sheet just filed. On the next battle hand
  // an empty sheet is available immediately after the 13th filing.
  return run.phase==='battle'?hcNextPage(card):card;
}
function hcProjection(card,key,points){
  const before=card.banked+hcTotal(card.boxes);
  const bonus=hcByKey.get(key).face&&hcUpper(card.boxes)<63&&hcUpper(card.boxes)+points>=63?35:0;
  const total=before+points+bonus;
  return {key,label:hcByKey.get(key).name,points,bonus,total,
    supply:Math.floor(total/hcSupplyStep)-Math.floor(before/hcSupplyStep)};
}
function hcChoice(card,scores){
  if(!scores)return null;
  const open=hcBoxes.filter(box=>!hcOwn(card.boxes,box.key));
  if(!open.length)return null;
  if(card.selected)return hcProjection(card,card.selected,scores[card.selected]);
  // Suggest the rolled pattern first. Preserve the flexible Chance box when
  // the player has a matching upper face with a pair or better.
  const combo=['five','largeStraight','quads','fullHouse','smallStraight','triple'].find(key=>!hcOwn(card.boxes,key)&&scores[key]>0);
  const upper=open.filter(b=>b.face).sort((a,b)=>scores[b.key]/b.face-scores[a.key]/a.face||scores[b.key]-scores[a.key]);
  const best=combo||((upper[0]&&scores[upper[0].key]>=2*upper[0].face)?upper[0].key:null)||
    (!hcOwn(card.boxes,'chance')?'chance':null)||upper.find(box=>scores[box.key]>0)?.key||open[0].key;
  return hcProjection(card,best,scores[best]);
}
export function handCardPreview(run,pattern){
  if(!run?.skirmish||run.phase!=='battle')return null;
  const card=hcView(run);
  if(card.last?.step===run.step&&card.last.turn===run.turn)return null;
  const choice=hcChoice(card,handCardScores(pattern));
  if(choice&&run.supplyRun&&Object.keys(card.boxes).length===hcBoxes.length-1){
    const score=choice.total-card.banked;
    choice.milestone={score,damagePoints:handCardVolleyPoints(score)};
  }
  return choice;
}
export function handCardMilestoneValid(run,report){
  const strike=report.cardStrike,receipt=report.scorecard?.milestone;
  if(!strike&&!receipt)return true; // Older completed cards had no volley.
  if(!run.supplyRun||!strike||!receipt||!Number.isSafeInteger(strike.score)||strike.score<0||strike.score>375||
    receipt.score!==strike.score||receipt.damagePoints!==strike.damagePoints||strike.damagePoints!==handCardVolleyPoints(strike.score))return false;
  const card=run.scorecard,filing=report.scorecard;
  if(card?.last?.step!==report.step||card.last.turn!==report.turn||handCardScores(report.pattern)?.[filing.key]!==filing.points)return false;
  if(hcFull(card))return card.boxes[filing.key]===filing.points&&hcTotal(card.boxes)===strike.score&&
    card.banked+strike.score===filing.total;
  // Selecting a box on the next page retains the last attack until that hand fires.
  return card.pages>0&&card.banked===filing.total&&strike.score<=card.banked&&!Object.keys(card.boxes).length;
}
export function handCardChoose(run,key,pattern){
  if(!run?.skirmish||run.phase!=='battle'||!hcByKey.has(key))return false;
  const card=hcView(run),scores=handCardScores(pattern);
  if(!scores||hcOwn(card.boxes,key))return false;
  run.scorecard={...card,selected:key};
  return true;
}
export function handCardCommit(run,pattern){
  if(!run?.skirmish||run.phase!=='battle')return null;
  const card=hcView(run),choice=handCardPreview(run,pattern);
  if(!choice)return null;
  run.scorecard={...card,boxes:{...card.boxes,[choice.key]:choice.points},
    selected:null,last:{step:run.step,turn:run.turn}};
  return choice;
}
export function handCardValid(run){
  if(!hcOwn(run,'scorecard'))return true;
  const card=run.scorecard;
  const int=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  if(!run.skirmish||!card||!int(card.pages,100000)||!int(card.banked,card.pages*375)||
    !card.boxes||typeof card.boxes!=='object'||Array.isArray(card.boxes))return false;
  for(const [key,n] of Object.entries(card.boxes)){
    const box=hcByKey.get(key);
    if(!box||!int(n,50))return false;
    if(box.face){if(n>box.face*5||n%box.face)return false;}
    else if(['chance','triple','quads'].includes(key)){
      if(n>30||n>0&&n<5||key==='chance'&&!n)return false;
    }else if(n!==0&&n!==({fullHouse:25,smallStraight:30,largeStraight:40,five:50})[key])return false;
  }
  if(card.selected!==null&&(!hcByKey.has(card.selected)||hcOwn(card.boxes,card.selected)))return false;
  return card.last===null||Boolean(card.last&&int(card.last.step,run.step)&&Number.isSafeInteger(card.last.turn)&&card.last.turn>=1&&
    (card.last.step<run.step||card.last.turn<=run.turn));
}

const hcButton=(action,body,cls,attrs='')=>'<button type="button" class="'+cls+'" data-do="'+action+'" '+attrs+'>'+body+'</button>';
const hcPips=points=>points+' '+(points===1?'pt':'pts');
function hcEconomy(value){
  const next=hcSupplyStep-value.total%hcSupplyStep;
  return value.supply?'+'+value.supply+' Supply':next+' pts to Supply';
}
// The field sheet keeps the same positions for open, used and zero-point boxes.
const hcShortLabels={triple:'3-kind',quads:'4-kind',fullHouse:'House',smallStraight:'Sm str.',largeStraight:'Lg str.',five:'Yahtzee',chance:'Chance'};
export function handCardBoard(run,pattern,filed=null){
  if(!run?.supplyRun)return '';
  const card=filed?run.scorecard:hcView(run);
  const count=Object.keys(card.boxes).length,total=hcTotal(card.boxes);
  const scores=run.phase==='battle'&&!filed?handCardScores(pattern):null,choice=hcChoice(card,scores);
  const closed=count===hcBoxes.length,lastVolley=run.report?.scorecard?.milestone;
  const projected=choice&&count===12?handCardVolleyPoints(choice.total-card.banked):null;
  const signal=closed?(lastVolley?'Support +'+lastVolley.damagePoints:'Card complete'):projected!==null?'Support +'+projected+' on attack':
    count?handCardVolleyPoints(total)+' support at 13':lastVolley?'Last volley +'+lastVolley.damagePoints:'13th · ½ score';
  const heading=hcButton('huScoreCard','<strong>Scorecard '+(card.pages+1)+' <i aria-hidden="true">›</i></strong>'+
    '<span>'+count+'/13 · '+total+' pts</span><small>'+signal+'</small>','hcHeading',
    'aria-haspopup="dialog" aria-label="Round '+(card.pages+1)+' scorecard details, '+count+' of 13 filed, '+total+' points. '+signal+'. Finishing the card calls in support fire."');
  const row=(boxes,group)=>'<div class="hcBand" role="group" aria-label="'+group+'">'+boxes.map(box=>{
    const used=hcOwn(card.boxes,box.key),value=used?card.boxes[box.key]:scores?.[box.key],selected=choice?.key===box.key;
    const text=value===undefined?'–':(used?'✓ ':'')+value;
    const label=box.name+(used?', filed for '+hcPips(value):value===undefined?', open':', '+hcPips(value)+' on attack');
    return hcButton('huScorePick','<span>'+(hcShortLabels[box.key]||box.name)+'</span><b>'+text+'</b>','hcMark',
      'data-id="'+box.key+'" data-filed="'+used+'" data-recent="'+(filed?.key===box.key)+'" data-zero="'+(value===0&&!used)+'" '+
      'aria-label="'+label+'" title="'+label+'" aria-pressed="'+selected+'" '+(used||!scores?'disabled':''));
  }).join('')+'</div>';
  return '<section class="hcBoard" aria-label="Yahtzee scorecard">'+heading+row(hcBoxes.slice(0,6),'Upper boxes')+row(hcBoxes.slice(6),'Combination boxes')+'</section>';
}
export function handCardSummary(run,pattern){
  if(!run?.skirmish)return '';
  const card=hcView(run),choice=run.phase==='battle'?hcChoice(card,handCardScores(pattern)):null;
  const count=Object.keys(card.boxes).length;
  const shortNames={triple:'3 of a kind',quads:'4 of a kind',smallStraight:'Sm. straight',largeStraight:'Lg. straight'};
  const summary=choice?'<strong><span>'+(shortNames[choice.key]||choice.label)+'</span><span class="hcTrayPoints">'+choice.points+' pt</span></strong><small>'+
    (choice.points===0?'Files a zero':(choice.bonus?'Bonus +35 · ':'')+hcEconomy(choice))+'</small>':'<strong>Scorecard</strong><small>'+count+' / 13 filed</small>';
  const label=choice?'Scorecard. File '+choice.label+' for '+hcPips(choice.points)+' on attack. '+hcEconomy(choice)+'. Change box.':'Open Yahtzee scorecard';
  return hcButton('huScoreCard','<span><span class="hcKicker">'+(choice?'Scorecard':'Yahtzee')+
    '</span>'+summary+'</span><span class="hcOpen" aria-hidden="true">›</span>','hcSummary','aria-haspopup="dialog" aria-label="'+label+'"');
}
export function handCardSheet(run,pattern){
  if(!run?.skirmish)return '';
  const card=hcView(run),scores=run.phase==='battle'?handCardScores(pattern):null,choice=hcChoice(card,scores);
  const banked=card.banked+hcTotal(card.boxes),upper=hcUpper(card.boxes);
  const section=(heading,boxes)=>'<section class="hcSection"><h3>'+heading+'</h3><div class="hcBoxList">'+boxes.map(box=>{
    const used=hcOwn(card.boxes,box.key),n=used?card.boxes[box.key]:scores?.[box.key],selected=choice?.key===box.key;
    const state=used?'Filed':selected?'On attack':scores?(n===0?'Use for zero':'Choose'):'Open';
    const value=n===undefined?'—':String(n),mark=used?'✓':selected?'●':'';
    const body='<span class="hcRowName"><b>'+box.name+'</b><small>'+box.rule+'</small></span><span class="hcRowPoints">'+value+'</span>'+
      '<span class="hcRowState">'+mark+' '+state+'</span>';
    return hcButton('huScorePick',body,'hcBox'+(used?' hcUsed':selected?' hcSelected':n===0?' hcZero':''),
      'data-id="'+box.key+'" '+(used||!scores?'disabled':'aria-pressed="'+selected+'"'));
  }).join('')+'</div></section>';
  return '<div class="hcSheet"><div class="hcSheetTop"><div><small>Operation scorecard '+(card.pages+1)+'</small><b>'+banked+
    ' points banked</b></div><span>'+Object.keys(card.boxes).length+' / 13 filed</span></div>'+
    '<p>Each attack fills one box with your five dice. Every 15 points earns 1 Supply for the shop. Your combat multiplier always uses the rolled hand.</p>'+
    (choice?'<div class="hcTicket"><b>'+choice.label+' · '+hcPips(choice.points)+(choice.bonus?' + 35 bonus':'')+'</b><span>'+hcEconomy(choice)+
      ' · '+(choice.points===0?'Your attack files a zero in this box':'Filed when you attack')+'</span></div>':'')+
    '<div class="hcUpperMeter"><span>Upper bonus <b>'+upper+' / 63</b></span><meter min="0" max="63" value="'+Math.min(upper,63)+'"></meter>'+
    '<small>'+(upper>=63?'35 bonus points banked':'Reach 63 upper points for +35')+'</small></div>'+
    section('Upper boxes',hcBoxes.slice(0,6))+section('Combination boxes',hcBoxes.slice(6))+
    (run.supplyRun?'<p>Fill all 13 boxes to call support fire on that attack. Every 2 points on this card provide 1 support damage, including the upper bonus. An 80-point card sends 40 damage. If positions remain, a fresh card opens.</p>':'<p>Each box can be used once. After all 13 are filed, a new card opens and banked points carry over.</p>')+'</div>';
}
