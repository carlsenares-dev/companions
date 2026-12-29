// The startup option is fixed for the lifetime of a runtime. Without it
// dwell uses the ordinary pace and never rolls for a medium move.
import { loadPart } from './designs.js';
import { waitForFile } from '../runtime/later.js';
import { takeRecords } from './mode-records.js';

export let createEvents, trips, naps, modeWait, quietOne, rhythm = () => null, losesRoll = () => false;
export async function loadModeRules() {
  const part = await waitForFile(loadPart('modes').catch(() => null), null, 3000);
  if (!part) return false;
  ({ createEvents, trips, naps, modeWait, quietOne, rhythm, losesRoll } = part);
  takeRecords(part.records);
  return true;
}
