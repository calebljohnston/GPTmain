import {triValid} from './triad-rules.mjs';

export const triSaveKey = 'foothold.western-front.triads.v1';
const triPreviousKey = triSaveKey + '.previous';
const triOldCampaignKey = 'foothold.western-front.v1';

export function triExport(run) {
  if (!triValid(run)) throw new Error('This company cannot be saved.');
  return JSON.stringify({edition:'foothold-triads', version:1, run});
}

export function triImport(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 200000) return null;
  try {
    const backup = JSON.parse(text);
    return backup?.edition === 'foothold-triads' && backup.version === 1 && triValid(backup.run) ? backup.run : null;
  } catch {
    return null;
  }
}

export function triLoad(storage) {
  try {
    storage ??= window.localStorage;
    const token = storage.getItem(triSaveKey);
    const run = triImport(token);
    if (run) return {run, token, recovered:false, broken:false};
    const previous = triImport(storage.getItem(triPreviousKey));
    return {run:previous, token, recovered:!!previous, broken:!!token && !previous};
  } catch {
    return {run:null, token:null, recovered:false, broken:true};
  }
}

export function triStore(run, expectedToken, storage) {
  const next = triExport(run);
  try {
    storage ??= window.localStorage;
    const current = storage.getItem(triSaveKey);
    if (current !== expectedToken) {
      throw Object.assign(new Error('Another tab saved this company. Open its latest turn.'), {code:'conflict'});
    }
    if (current === next) return current;
    if (triImport(current)) storage.setItem(triPreviousKey, current);
    storage.setItem(triSaveKey, next);
    return next;
  } catch (error) {
    if (error.code === 'conflict') throw error;
    throw Object.assign(new Error('Autosave is unavailable. Copy your save from the menu.'), {code:'storage'});
  }
}

export function triLegacyAvailable(storage) {
  try {
    storage ??= window.localStorage;
    for (const key of [triOldCampaignKey, triOldCampaignKey + '.previous']) {
      const raw = storage.getItem(key);
      if (!raw) continue;
      try {
        const old = JSON.parse(raw);
        if (old?.diceRun || old?.r || old?.hq?.runs || old?.hq?.marks) return true;
      } catch { /* Try the previous journal when the primary copy is incomplete. */ }
    }
  } catch { /* An inaccessible earlier save does not prevent starting an operation. */ }
  return false;
}
