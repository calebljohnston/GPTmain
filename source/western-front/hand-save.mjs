import {handIsMixed,handReset} from './hand-dice.mjs';
import {handCampaignValid,handMigrateHealth} from './hand-combat.mjs';
import {triLoad,triLegacyAvailable} from './triad-save.mjs';
import {handRecordFor,handRecordValid} from './hand-record.mjs';
import {handHQValid,handHQMerge} from './hand-hq.mjs';

export const handSaveKey = 'foothold.western-front.hands.v1';
const handBackupKey = handSaveKey + '.previous';

export function handExport(run) {
  if (!handCampaignValid(run) || !handRecordValid(run)||!handHQValid(run)) throw new Error('This operation could not be saved.');
  return JSON.stringify({edition:'foothold-hands', version:1, run});
}

export function handImport(text) {
  if (typeof text !== 'string' || !text.trim() || (text.length>250000&&!text.includes('"operationRecord"'))) return null;
  try {
    const backup = JSON.parse(text);
    // Preserve the game-state size limit as a long-lived operation record grows.
    if(text.length>250000 && (!backup?.run?.operationRecord ||
      JSON.stringify({...backup,run:{...backup.run,operationRecord:undefined}}).length>250000))return null;
    if (backup?.edition === 'foothold-hands' && backup.version === 1 && handCampaignValid(backup.run) && handRecordValid(backup.run) && handHQValid(backup.run)) {
      const run=backup.run;
      handMigrateHealth(run);
      if(run.phase==='battle'&&!run.rollsUsed&&!handIsMixed(run))handReset(run);
      else if(!run.skirmish&&run.dice.length===8&&!run.dice[3].face)run.dice.push({kind:'number',face:null,held:false});
      return run;
    }
  } catch { /* A truncated or foreign backup cannot replace the current operation. */ }
  return null;
}

export function handLoad(storage) {
  try {
    storage ??= window.localStorage;
    const token = storage.getItem(handSaveKey);
    const current = handImport(token);
    if (current) return {run:current, token, recovered:false, broken:false};
    const previous = handImport(storage.getItem(handBackupKey));
    return {run:previous, token, recovered:!!previous, broken:!!token && !previous};
  } catch {
    return {run:null, token:null, recovered:false, broken:true};
  }
}

export function handStore(run, expectedToken, storage) {
  try {
    storage ??= window.localStorage;
    const current = storage.getItem(handSaveKey);
    if (current !== expectedToken) throw Object.assign(new Error('Another tab saved this operation.'), {code:'conflict'});
    const active=handImport(current);
    const prior=active||(current?handImport(storage.getItem(handBackupKey)):null);
    if (!handRecordValid(run)||!handHQValid(run)) throw new Error('Invalid operation record.');
    const operationRecord=handRecordFor(run,prior?handRecordFor(prior):null);
    const keepRecord=operationRecord.best>0||Object.keys(operationRecord.finished).length>0;
    const headquarters=handHQMerge(run.headquarters,prior?.headquarters);
    const next={...run};
    if(keepRecord)next.operationRecord=operationRecord;
    if(headquarters)next.headquarters=headquarters;
    const text=handExport(next);
    if (current === text) {
      if(keepRecord)run.operationRecord=operationRecord;
      if(headquarters)run.headquarters=headquarters;
      return current;
    }
    if (active) storage.setItem(handBackupKey, current);
    storage.setItem(handSaveKey, text);
    if(keepRecord)run.operationRecord=operationRecord;
    if(headquarters)run.headquarters=headquarters;
    return text;
  } catch (error) {
    if (error.code === 'conflict') throw error;
    throw Object.assign(new Error('Autosave unavailable. Copy your save in the menu.'), {code:'storage'});
  }
}

export function handHasPrevious(storage) {
  return !!triLoad(storage).run || triLegacyAvailable(storage);
}
