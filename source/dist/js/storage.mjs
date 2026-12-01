import { PLACES, ROLES, KITS, CONDITIONS, RULES as R } from './content.mjs';
import { newCampaign } from './engine.mjs';
import { FIELD_CARDS, validateDeck } from './cards.mjs';
export const PREFIX = 'foothold.deck.';
const validTile = p => Number.isInteger(p) && p >= 0 && p < 64;
const int = (v, min = 0, max = 1000000) => Number.isInteger(v) && v >= min && v <= max;
const cleanText = v => typeof v === 'string' && v.length < 1500;
function hash(text) {
  let n = 2166136261;
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  return (n >>> 0).toString(36);
}
export function validate(s) {
  if (s?.version !== 1) throw Error('This campaign uses an unsupported save version. Your original save is preserved.');
  const fail = () => {
    throw Error('The campaign data is incomplete or damaged.');
  };
  if (!int(s.seed, 0, 4294967295) || !int(s.day, 1) || !int(s.supply) || !int(s.serial) || !['regular', 'veteran'].includes(s.difficulty) || typeof s.won !== 'boolean' || typeof s.pressureUsed !== 'boolean' || !(s.pressure === null || int(s.pressure, 1, R.pressureWindow))) fail();
  if (s.muster !== undefined && !int(s.muster, 1, R.squadCap)) fail();
  if (!Array.isArray(s.roster) || s.roster.length === 0 || s.roster.length > 10000 || !Array.isArray(s.log) || !s.log.every(v => cleanText(v.text) && int(v.day, 1))) fail();
  const validKit=k=>typeof k==='string' && Object.hasOwn(KITS,k);
  if(s.gear!==undefined && (!Array.isArray(s.gear)||!s.gear.every(validKit)||new Set(s.gear).size!==s.gear.length)) fail();
  if(s.career && (!Array.isArray(s.career.flags)||new Set(s.career.flags).size!==s.career.flags.length||!s.career.flags.every(k=>Object.hasOwn(PLACES,k)&&k!=='hq')||!int(s.career.best)||!int(s.career.bestWave)||!int(s.career.starts)))fail();
  if(s.campaignName!==undefined&&(typeof s.campaignName!=='string'||s.campaignName.length>48))fail();
  if(s.gear?.some(k=>KITS[k].evolves&&!s.gear.includes(KITS[k].evolves)))fail();
  if(s.gear?.filter(k=>KITS[k].doctrine).length>1)fail();
  if(s.run && (!s.career||!int(s.run.number,1)||!int(s.run.stage)||!int(s.run.wave)||!int(s.run.seed,0,4294967295)||typeof s.run.ended!=='boolean'||!Array.isArray(s.run.lastBuild)||!s.run.lastBuild.every(validKit)||!Array.isArray(s.run.cardFinds)||!s.run.cardFinds.every(k=>Object.hasOwn(FIELD_CARDS,k))))fail();
  if(s.run?.nextCard!==undefined && (!Object.hasOwn(FIELD_CARDS,s.run.nextCard)||['field','stores'].includes(s.run.nextCard)))fail();
  if(s.run?.offer && (!Array.isArray(s.run.offer)||s.run.offer.length!==2||!(s.run.offer.every(k=>Object.hasOwn(FIELD_CARDS,k)||KITS[k]?.evolves&&s.gear.includes(KITS[k].evolves))||s.run.offer.every(k=>KITS[k]?.doctrine)&&!s.gear?.some(k=>KITS[k].doctrine))))fail();
  if(s.undo!==undefined) {
    if(!s.undo?.battle || s.undo.undo!==undefined || s.undo.seed!==s.seed || s.undo.day!==s.day)fail();
    validate(s.undo);
  }
  const ids = new Set();
  for (const v of s.roster) {
    if (!cleanText(v.id) || !/^[a-z0-9]+$/.test(v.id) || ids.has(v.id) || !cleanText(v.name) || !cleanText(v.first) || !['rifle', 'scout', 'medic', 'sapper'].includes(v.role) || !['ready', 'injured', 'missing'].includes(v.status) || !int(v.service) || !int(v.recoverAt)) fail();
    ids.add(v.id);
    if (v.returnKit && (!int(v.returnKit.hp, 1, R.soldierHealth) || !int(v.returnKit.smoke, 0, 1) || !int(v.returnKit.aid, 0, 1))) fail();
  }
  if (!s.sites?.hq?.held) fail();
  for (const id of Object.keys(PLACES).filter(k => k !== 'hq')) {
    const t = s.sites[id];
    if (!t || typeof t.held !== 'boolean' || !int(t.cache, 0, R.depotSupply) || !int(t.visits) || !validTile(t.goal) || !Array.isArray(t.terrain) || t.terrain.length !== 64 || !t.terrain.every(v => ['.', 'T', '~', '=', 'n', 's', 'e', 'w'].includes(v))) fail();
    if(t.radioArmor!==undefined&&(!int(t.radioArmor,0,9)||id!=='battery'||!cleanText(t.radioCrew)))fail();
    if (t.award) {
      const {choices,chosen}=t.award;
      if(!Array.isArray(choices)||choices.length<1||choices.length>3||!choices.every(validKit)||new Set(choices).size!==choices.length || (chosen!==null && (!choices.includes(chosen)||!s.gear?.includes(chosen))))fail();
    }
    for (const arr of [t.foes, t.counter]) {
      if (!Array.isArray(arr) || !arr.every(f => ['sentry', 'patrol', 'gunner'].includes(f.role) && cleanText(f.id) && validTile(f.home) && int(f.hp, 0, ROLES[f.role].hp))) fail();
    }
  }
  if (s.report && (!Object.hasOwn(PLACES, s.report.id) || !cleanText(s.report.title) || !Array.isArray(s.report.lines) || !s.report.lines.every(cleanText))) fail();
  if (s.battle) {
    const b = s.battle;
    if(b.raid && (!int(b.raid.number,1)||b.raid.id!==b.id||!int(b.raid.bonus,0,4)||!Array.isArray(b.raid.foes)||!b.raid.foes.every(f=>validTile(f.home)&&cleanText(f.id)&&['sentry','patrol','gunner'].includes(f.role)&&int(f.hp,0,ROLES[f.role].hp))))fail();
    if(!validateDeck(s))fail();
    if(b.front){
      const f=b.front;
      if(f.plates!==undefined&&!int(f.plates,0,2))fail();
      if(f.counter!==undefined&&!int(f.counter,0,3))fail();
      if(f.caller!==undefined&&(!cleanText(f.caller)||!b.units?.some(u=>u.id===f.caller&&u.side==='enemy')))fail();
      for(const flag of ['linked','refunded','jammed','triaged','plated','encore','encoreSpent'])if(f[flag]!==undefined&&typeof f[flag]!=='boolean')fail();
      if(!b.cards||!int(f.goal,1,1000000)||!int(f.ground,0,f.goal)||!int(f.orders,0,6)||!int(f.guard,0,1000)||typeof f.screen!=='boolean'||typeof f.pressed!=='boolean')fail();
    }
    if (!Object.hasOwn(PLACES, b.id) || b.id === 'hq' || s.won || !int(b.turn, 1) || !Array.isArray(b.units) || !Array.isArray(b.smoke) || !b.smoke.every(v => validTile(v.p)) || !Array.isArray(b.trail) || !b.trail.every(cleanText) || !cleanText(b.last) || !validTile(b.crate)) fail();
    if(b.weather!=null && !Object.hasOwn(CONDITIONS,b.weather))fail();
    for(const flag of ['snapUsed','guardUsed','relayUsed','veilUsed','coverUsed','rallyUsed','recovered'])
      if(b[flag]!==undefined && typeof b[flag]!=='boolean')fail();
    if (!b.units.every(u => validTile(u.p) && cleanText(u.id) && cleanText(u.name) && Object.hasOwn(ROLES, u.role) && int(u.hp, 0, R.soldierHealth) && int(u.ap, 0, R.actionPoints) && (u.side === 'enemy' ? (b.raid ? b.raid.foes : b.defend ? s.sites[b.id].counter : s.sites[b.id].foes).some(f => f.id === u.source && u.role === f.role) : u.side === 'ally' && ids.has(u.id) && int(u.smoke, 0, 2) && int(u.aid, 0, 1)))) fail();
    for (const u of b.units) {
      if (u.aim !== undefined && !validTile(u.aim)) fail();
      if (u.pinReady !== undefined && !int(u.pinReady)) fail();
      if (u.pinned !== undefined && typeof u.pinned !== 'boolean') fail();
      if (u.markedBy !== undefined && !ids.has(u.markedBy)) fail();
    }
    if (b.phaseSummary !== undefined && (!Array.isArray(b.phaseSummary) || !b.phaseSummary.every(cleanText))) fail();
    if (!b.units.some(u => u.side === 'ally' && u.hp > 0)) fail();
    for (const k of ['carrier', 'armed']) if (b[k] !== null && !b.units.some(u => u.id === b[k] && u.side === 'ally' && u.hp > 0)) fail();
  }
  return s;
}
export function pack(s, revision = 0) {
  validate(s);
  const data = JSON.stringify(s);
  return JSON.stringify({
    format: 'foothold-iron-vale',
    revision,
    checksum: hash(data),
    data
  });
}
export function unpack(raw) {
  if (typeof raw !== 'string' || raw.length > 8000000) throw Error('Invalid save size.');
  let d;
  try {
    d = JSON.parse(raw);
  } catch {
    throw Error('Unreadable save file.');
  }
  if (d?.format !== 'foothold-iron-vale' || typeof d.data !== 'string' || !int(d.revision) || hash(d.data) !== d.checksum) throw Error('Save integrity check failed.');
  return {
    revision: d.revision,
    state: validate(JSON.parse(d.data))
  };
}
function slots(storage, prefix = PREFIX) {
  const entries = [],
    errors = [];
  for (const i of [0, 1]) {
    const raw = storage.getItem(prefix + i);
    if (raw === null) continue;
    try {
      entries.push(unpack(raw));
    } catch (e) {
      errors.push(e.message);
    }
  }
  entries.sort((a, b) => b.revision - a.revision);
  return {
    entries,
    errors
  };
}
// Campaign 1 reads the original journal in place. Every additional campaign has
// its own alternating checkpoints. Only opening a campaign changes the launcher.
export const ORIGINAL='original';
const ACTIVE=PREFIX+'active-campaign';
const folder=PREFIX+'campaign.';
const validId=id=>id===ORIGINAL||/^[1-9]\d{0,8}-[a-f0-9]{24}$/.test(id);
export function campaignPrefix(id){
  if(!validId(id))throw Error('Unknown saved campaign.');
  return id===ORIGINAL?PREFIX:folder+id+'.';
}
export function activeCampaign(storage){
  const id=storage.getItem(ACTIVE);
  return id&&validId(id)?id:ORIGINAL;
}
export function campaignNumber(id){return id===ORIGINAL?1:Number(id.split('-')[0]);}
export function campaignLabel(id,s){return s?.campaignName||'Campaign '+campaignNumber(id);}
function savedIds(storage){
  const ids=new Set();
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i)||'';
    if([PREFIX,'foothold.patrol.','foothold.fieldkit.'].some(p=>key===p+'0'||key===p+'1'))ids.add(ORIGINAL);
    if(!key.startsWith(folder)||!/[.][01]$/.test(key))continue;
    const id=key.slice(folder.length,-2);
    if(validId(id)&&id!==ORIGINAL)ids.add(id);
  }
  return [...ids].sort((a,b)=>campaignNumber(b)-campaignNumber(a)||a.localeCompare(b));
}
export function savedCampaigns(storage){
  return savedIds(storage).map(id=>{
    try{return {id,...loadGame(storage,1944,id)};}
    catch(e){return {id,error:e.message};}
  });
}
export function openCampaign(storage,id){
  const loaded=loadGame(storage,1944,id);
  storage.setItem(ACTIVE,id);
  return {id,...loaded};
}
export function addCampaign(storage,state){
  const number=Math.max(1,...savedIds(storage).map(campaignNumber))+1;
  const token=Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
  const id=number+'-'+token;
  const revision=saveGame(storage,state,0,id);
  // If the tab closes here, the complete new save is still discoverable.
  try{storage.setItem(ACTIVE,id);}
  catch(e){storage.removeItem(campaignPrefix(id)+revision%2);throw e;}
  return {id,state,revision,notice:''};
}
export function oldCampaign(storage) {
  return slots(storage, 'foothold.iv.').entries[0]?.state ?? null;
}
export function loadGame(storage, initialSeed=1944,id=activeCampaign(storage)) {
  const {
    entries,
    errors
  } = slots(storage,campaignPrefix(id));
  if (errors.some(e => e.includes('unsupported save version'))) throw Error(errors.find(e => e.includes('unsupported save version')));
  if (entries.length) return {
    ...entries[0],
    notice: errors.length ? 'Recovered the last intact campaign checkpoint.' : ''
  };
  if (errors.length) throw Error(errors[0]);
  if(id!==ORIGINAL)throw Error('This campaign has no readable checkpoint.');
  const kit=slots(storage,'foothold.fieldkit.');
  if(kit.entries.length)return {state:kit.entries[0].state,revision:0,notice:''};
  if(kit.errors.length)throw Error(kit.errors[0]);
  const legacy=slots(storage,'foothold.patrol.');
  if(legacy.entries.length) return {state:legacy.entries[0].state,revision:0,notice:''};
  if(legacy.errors.length)throw Error(legacy.errors[0]);
  return {
    state: newCampaign(initialSeed),
    revision: 0,
    notice: ''
  };
}
export function saveGame(storage, state, expected,id=activeCampaign(storage)) {
  const {
    entries,
    errors
  } = slots(storage,campaignPrefix(id));
  if (errors.some(e => e.includes('unsupported save version'))) throw Error('A newer save version is present. Reload before making another move.');
  if (errors.length && !entries.length) throw Error('The stored campaign needs recovery. Export your current game before replacing it.');
  if ((entries[0]?.revision || 0) !== expected) throw Error('Another tab saved a newer campaign. Reload to continue that save.');
  const revision = expected + 1;
  storage.setItem(campaignPrefix(id) + revision % 2, pack(state, revision));
  return revision;
}
export function restoreGame(storage, state,id=activeCampaign(storage)) {
  // First write a verified replacement. An interrupted restore always leaves a usable slot.
  const {
    entries
  } = slots(storage,campaignPrefix(id));
  const revision = (entries[0]?.revision || 0) + 1;
  storage.setItem(campaignPrefix(id) + revision % 2, pack(state, revision));
  const other = campaignPrefix(id) + (revision + 1) % 2,
    raw = storage.getItem(other);
  if (raw !== null) {
    try {
      unpack(raw);
    } catch {
      storage.removeItem(other);
    }
  }
  return revision;
}

// Short ASCII-only lines survive Notes wrapping and smart punctuation.
export function notesBackup(s,revision=0) {
  const bytes=new TextEncoder().encode(pack(s,revision)), chunks=[];
  for(let i=0;i<bytes.length;i+=8192)chunks.push(String.fromCharCode(...bytes.subarray(i,i+8192)));
  const payload=btoa(chunks.join(''));
  return 'FOOTHOLD SAVE 1\n'+payload.match(/.{1,80}/g).join('\n')+'\nEND FOOTHOLD SAVE';
}
export function readNotesBackup(text) {
  if(typeof text!=='string' || text.length>12000000)throw Error('Backup is too large.');
  const clean=text.trim();
  if(clean.startsWith('{'))return unpack(clean).state;
  const block=/FOOTHOLD SAVE 1\s+([\s\S]+?)\s+END FOOTHOLD SAVE/.exec(clean);
  if(!block)throw Error('Paste the entire block, including FOOTHOLD SAVE 1 and END FOOTHOLD SAVE.');
  let raw;
  try {
    const binary=atob(block[1].replace(/\s+/g,''));
    raw=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(binary,c=>c.charCodeAt(0)));
  }catch{throw Error('The copied text is incomplete. Copy the full backup from Notes again.');}
  return unpack(raw).state;
}
