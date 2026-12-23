// The check every design goes through before the live preview shows it, in one place: stage.js uses it
// in the frame, and whoever makes a preview hands it to createStage (stage-link.js) for its own end.
//   checkDesign(design) → { design, notes }, or it throws an error with a `code`
//
// One that somebody makes goes through the check of designs (engine/design-check.js), as it does when its file is
// opened: what comes out is new data with everything the check knows, and nothing else gets through. A design with
// the id of a companion that comes with the app (its partner in a duel, say) has to be that one, unchanged.
import { DesignError, cleanDesign } from '../engine/design-check.js';
import { loadDesigns } from '../engine/designs.js';
import { isMadeId } from '../engine/made-file.js';

const refuse = (code, message) => { throw new DesignError(code, message); };
// The same data, whatever order its fields are in.
const plain = value => JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const shipped = new Map();                                     // id -> its design as shipped, or a promise of it

export async function checkDesign(design) {
  const id = design?.id;
  if (id === undefined || isMadeId(id)) return cleanDesign(design, { made: true });
  if (typeof id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) refuse('unknown', 'This is not one of the companions that come with the app.');
  if (!shipped.has(id)) shipped.set(id, loadDesigns([id], { abilities: false }).then(found => found[id]));
  let ours;
  try { ours = await shipped.get(id); } catch { shipped.delete(id); refuse('unknown', `There is no companion called ${id}.`); }
  if (plain(ours) !== plain(design)) refuse('changed', `This is not ${id} as it comes with the app.`);
  return { design: ours, notes: [] };
}
