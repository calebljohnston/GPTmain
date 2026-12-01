// Command staff supports the line troops. All three passives work on ordinary cards.
export const STAFF_RULES=Object.freeze({slots:2,ammoCap:3,ammoIssue:1,triage:2,promotion:3});
export const LEADERS={
  vale:{name:'Sgt. Elsie Vale',short:'Vale',role:'Scout',signature:'ghost',ability:'Marked strikes gain +1 damage before the critical.',pitch:'Your critical strikes hit harder for the rest of this run.'},
  ward:{name:'Lt. Nell Ward',short:'Ward',role:'Medic',signature:'stretchers',ability:'Saves up to 2 troops from the first unblocked loss each sector.',pitch:'Automatically saves up to 2 troops once per fight.'},
  pike:{name:'Cpl. Leo Pike',short:'Pike',role:'Driver',signature:'carrier',ability:'Issue 1 extra ammo each sector. Every vehicle gives +1 cover.',pitch:'Brings extra ammo each fight and helps vehicles block damage.'}
};
export const PERSONAL_GEAR={
  lucky:{pitch:'Spend a spare round of ammo to make this leader’s card hit harder.',name:'Lucky Six',kind:'Unique sidearm',rule:'The signature spends 1 available ammo for +3 base damage.'},
  satchel:{pitch:'This leader’s card blocks 2 extra damage now and 1 next round.',name:'Red Cross Satchel',kind:'Medic’s kit',rule:'The signature gives 2 extra cover and banks 1 for the next hand.'},
  lens:{pitch:'Their card marks enemies and hits harder against an existing mark.',name:'Observer’s Glass',kind:'Scout optics',rule:'Marks after hitting. Against a mark, the signature crits and Ghost Signal gains +2 base.'},
  dial:{pitch:'Once per fight, their card makes your next eligible card play twice.',name:'Echo Set',kind:'Unique radio',rule:'The first signature each sector repeats your next non-relay card.'}
};
export const MOTOR_POOL=['runner','halftrack','carbine'];
export function newStaff(){return {roster:[],gear:[],ammo:0,triage:false,radioUsed:false};}
export function leaderFor(s,id){return s.staff?.roster.find(p=>LEADERS[p.id].signature===id);}
export function hasLeader(s,id){return !!s.staff?.roster.some(p=>p.id===id);}
export function gearToLeader(s,gear,recipient){
  if(s.phase!=='draft')throw Error('Personal gear can be reassigned between sectors.');
  const p=s.staff?.roster.find(x=>x.id===recipient);
  if(!p||!s.staff.gear.includes(gear))throw Error('Select an enlisted leader and issued gear.');
  for(const other of s.staff.roster)if(other.gear===gear)other.gear=null;
  p.gear=gear;
}
export function casualtyForecast(s,attack,cover){
  const blocked=Math.min(attack,cover);
  const saved=s.staff?.triage?Math.min(STAFF_RULES.triage,attack-blocked):0;
  return {blocked,saved,loss:Math.min(s.troops,attack-blocked-saved)};
}
export function staffReward(s,id,recipient){
  const staff=s.staff;
  if(Object.hasOwn(LEADERS,id)){
    if(staff.roster.length>=STAFF_RULES.slots||hasLeader(s,id))throw Error('No open command post.');
    const officer=LEADERS[id],card=officer.signature;
    staff.roster.push({id,gear:null,uses:0});
    s.deck.push(card);s.levels[card]=1;
    s.last=officer.short+' enlisted · '+officer.ability;
    return card;
  }
  if(!Object.hasOwn(PERSONAL_GEAR,id)||staff.gear.includes(id))throw Error('Unknown or already issued gear.');
  const p=staff.roster.find(x=>x.id===recipient)||(!recipient&&staff.roster.length===1?staff.roster[0]:null);
  if(!p)throw Error('Choose who receives this equipment.');
  staff.gear.push(id);gearToLeader(s,id,p.id);
  s.last=LEADERS[p.id].short+' equipped '+PERSONAL_GEAR[id].name+'.';
  return LEADERS[p.id].signature;
}
export function enterStaffSector(s){
  const staff=s.staff;
  staff.ammo=Math.min(STAFF_RULES.ammoCap,staff.ammo+STAFF_RULES.ammoIssue+(hasLeader(s,'pike')?1:0));
  staff.triage=hasLeader(s,'ward');staff.radioUsed=false;
}
export function staffOffers(s,shuffle){
  const staff=s.staff,n=s.cleared,empty=staff.roster.length===0;
  const available=Object.keys(LEADERS).filter(k=>!hasLeader(s,k));
  if((empty&&(n===1||n%2===1))||(!empty&&staff.roster.length<STAFF_RULES.slots&&n%4===0)){
    return shuffle(s,available).slice(0,2);
  }
  const remaining=Object.keys(PERSONAL_GEAR).filter(k=>!staff.gear.includes(k));
  if(!empty&&remaining.length&&(n===2||n%4===1||(!staff.gear.length&&n%4===2))){
    return shuffle(s,remaining).slice(0,2);
  }
  return null;
}
