// The startup option is fixed for the lifetime of a runtime. Without it
// dwell uses the ordinary pace and never rolls for a medium move.
import { loadPart } from './designs.js';

export let modeRefusal, sizeWith, takesTurn;
export let rhythm = () => null, losesRoll = () => false;
export async function loadModeRules() {
  ({ modeRefusal, sizeWith, takesTurn, rhythm, losesRoll } = await loadPart('modes'));
}
