import {handCampaignValid} from './hand-combat.mjs';
import {triLoad,triLegacyAvailable} from './triad-save.mjs';

export const handSaveKey = 'foothold.western-front.hands.v1';
const handBackupKey = handSaveKey + '.previous';

export function handExport(run) {
  if (!handCampaignValid(run)) throw new Error('This operation could not be saved.');
  return JSON.stringify({edition:'foothold-hands', version:1, run});
}

export function handImport(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 250000) return null;
  try {
    const backup = JSON.parse(text);
    if (backup?.edition === 'foothold-hands' && backup.version === 1 && handCampaignValid(backup.run)) return backup.run;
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
  const text = handExport(run);
  try {
    storage ??= window.localStorage;
    const current = storage.getItem(handSaveKey);
    if (current !== expectedToken) throw Object.assign(new Error('Another tab saved this operation.'), {code:'conflict'});
    if (current === text) return current;
    if (handImport(current)) storage.setItem(handBackupKey, current);
    storage.setItem(handSaveKey, text);
    return text;
  } catch (error) {
    if (error.code === 'conflict') throw error;
    throw Object.assign(new Error('Autosave unavailable. Copy your save in the menu.'), {code:'storage'});
  }
}

export function handHasPrevious(storage) {
  return !!triLoad(storage).run || triLegacyAvailable(storage);
}
