// The check every design goes through before the live preview shows it, in one place: stage.js uses it
// in the frame, and whoever makes a preview hands one to createStage (stage-link.js) for its own end.
//   checkDesign(design) → { design, notes }, or it throws an error with a `code`
//
// So far it lets through the companions that come with the app, as they are, and nothing else.
import { loadDesigns } from '../engine/designs.js';

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
// The same data, whatever order its fields are in.
const plain = value => JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const shipped = new Map();                                     // id -> its design as shipped, or a promise of it

export async function checkDesign(design) {
  const id = design?.id;
  if (typeof id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) refuse('unknown', 'This is not one of the companions that come with the app.');
  if (!shipped.has(id)) shipped.set(id, loadDesigns([id], { abilities: false }).then(found => found[id]));
  let ours;
  try { ours = await shipped.get(id); } catch { shipped.delete(id); refuse('unknown', `There is no companion called ${id}.`); }
  if (plain(ours) !== plain(design)) refuse('changed', `This is not ${id} as it comes with the app.`);
  return { design: ours, notes: [] };
}
