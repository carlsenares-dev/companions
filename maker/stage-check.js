// The check every design goes through before the live preview shows it, in one place: stage.js uses it
// in the frame, and whoever makes a preview hands it to createStage (stage-link.js) for its own end.
//   checkDesign(design, scenes) → { design, notes, scenes }, or it throws an error with a `code`. Without scenes there are none in the answer
//
// One that somebody makes goes through the check of designs (engine/design-check.js), as it does when its file is
// opened: what comes out is new data with everything the check knows, and nothing else gets through. A design with
// the id of a companion that comes with the app (its partner in a duel, say) has to be that one, unchanged. It can have
// skins besides that somebody made for it (as worn() in coloring.js gives them, "my-..."): only those are looked at,
// and what comes out is ours with what the check let through of them.
//
// Either of them can have animations laid in that somebody drew for it (engine/lay-plays.js). For one that somebody makes the
// check of designs knows them. For one of ours, and one made of a player skin, they are taken out first, with their pictures
// and the letters only those have, and what is left has to be as it was without them. Then they are laid in once more, only
// as far as the same check lets them through; if it has a word to say about any of it, the design is refused.
//
// Animations with things in them (engine/scene-file.js) are no part of a design. They come beside it, each as the `scene` in its file, and
// each is read as its file is when it's opened: what comes out is made anew, and one that isn't right refuses all of it.
import { asBlock, asDrawing } from '../engine/block.js';
import { DesignError, LIMITS, cleanDesign, cleanInk } from '../engine/design-check.js';
import { loadDesigns } from '../engine/designs.js';
import { drawingOf } from '../engine/drawings.js';
import { laidOver, withoutPlays } from '../engine/lay-plays.js';
import { checkPlayer, isMadeId } from '../engine/made-file.js';
import { PLANS, applyPlan } from '../engine/plans.js';
import { isPicture } from '../engine/play-pictures.js';
import { sceneParts } from '../engine/scene-file.js';
import { lookFor } from '../engine/skins.js';

const refuse = (code, message) => { throw new DesignError(code, message); };
// The same data, whatever order its fields are in.
const plain = value => JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const shipped = new Map();                                     // id -> its design as shipped, or a promise of it

export async function checkDesign(design, scenes) {
  const checked = await checkAlone(design);
  return scenes === undefined ? checked : { ...checked, scenes: scenesFor(design.id, scenes) };
}
// (One that somebody is still drawing can be without an id. A scene says nothing about whom it's for but that, so any will do.)
const NOBODYS = 'my-000000000000';
function scenesFor(id = NOBODYS, scenes) {
  const read = Array.isArray(scenes) ? scenes.map(scene => sceneParts({ format: 'companion-scene', version: 1, for: id, scene })?.scene) : [null];
  if (!read.every(Boolean) || new Set(read.map(scene => scene.id)).size < read.length) refuse('scene', 'This is not an animation with things in it.');
  return read;
}
async function checkAlone(design) {
  const id = design?.id;
  if (design?.plan !== undefined && isMadeId(id)) return checkPlanned(design);
  if (id === undefined || isMadeId(id)) return cleanDesign(design, { made: true });
  if (typeof id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) refuse('unknown', 'This is not one of the companions that come with the app.');
  if (!shipped.has(id)) shipped.set(id, loadDesigns([id], { abilities: false }).then(found => found[id]));
  let ours;
  try { ours = await shipped.get(id); } catch { shipped.delete(id); refuse('unknown', `There is no companion called ${id}.`); }
  const own = Object.keys(design.skins ?? {}).filter(isMadeId), bare = { ...design };
  if (own.length) bare.skins = Object.fromEntries(Object.entries(design.skins).filter(([key]) => !own.includes(key)));
  if (own.length && !ours.skins && !Object.keys(bare.skins).length) delete bare.skins;
  // (The drawing there is of a block is made from its sizes and its colors, so those have to be right before it's asked for.)
  const isSame = ours.body.kind !== 'block' || ['shapes', 'colors'].every(part => plain(ours[part]) === plain(design[part]));
  if (!isSame || plain(ours) !== plain(without(bare))) refuse('changed', `This is not ${id} as it comes with the app.`);
  return withOwn(ours, design, own.map(key => [key, design.skins[key]]));
}
const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
// Whether it has animations laid in, and the design without them. (With anything that isn't as they are laid in it stays as it is.)
const hasPlays = ({ plays, body }) => Array.isArray(plays) && plays.length > 0 && isObject(body) && isObject(body.palette);
const without = design => (hasPlays(design) ? withoutPlays(design) : design);
// One made of a player skin has a check of its own. What its plan adds isn't looked at but added here once more, so the
// design from its file and the one that runs are both good.
function checkPlanned(given) {
  const { id, name, group, plan, skins } = given, { body } = without({ plays: given.plays, body: given.body });
  const checked = checkPlayer({ id, name, ...(group !== undefined && { group }), plan, body: withoutPlan(body, Object.keys(PLANS[plan]?.palette ?? {})) });
  if (!checked) refuse('damaged', 'This is not a companion made of a player skin.');
  const design = applyPlan(checked);
  return withOwn(design, given, isObject(skins) ? Object.entries(skins).filter(([key]) => isMadeId(key)) : []);
}
// A body without the letters its plan added to its colors and to what the shared skins leave as it is (applyPlan).
function withoutPlan(body, letters) {
  if (!body || typeof body !== 'object') return body;
  const { palette, keep, ...rest } = body, own = Array.isArray(keep) ? keep.filter(letter => !letters.includes(letter)) : keep;
  return {
    ...rest, palette: palette && Object.fromEntries(Object.entries(palette).filter(([letter]) => !letters.includes(letter))),
    ...(own !== undefined && !(keep?.length && !own.length) && { keep: own }),
  };
}
// Ours with the animations of the given design, and with those skins. One that isn't right is no reason to show it without:
// whoever sent it wants to see that one.
function withOwn(ours, given, own) {
  // (A block, Clawd's body, is looked at as the drawing there is of it: the check knows what can be colored on one.)
  if (ours.body.kind === 'block') { const { design, notes } = withOwn(asDrawing(ours), asDrawing(given), own); return { design: asBlock(ours, design), notes }; }
  const laid = hasPlays(given) ? laidOver(ours, given) : ours;
  if (!laid) refuse('plays', 'These are not animations for it.');
  // (What a skin colors can be a letter that only the pictures have.)
  const base = laid === ours ? ours : { ...ours, body: { ...ours.body, palette: laid.body.palette } };
  const skins = {}, notes = [];
  for (const [key, skin] of own.slice(0, LIMITS.skins)) {
    const got = cleanDesign({ ...base, skins: { [key]: skin } }, { made: false }), clean = got.design.skins?.[key];
    if (!clean) refuse('skin', 'This is not a skin for it.');
    skins[key] = clean;
    if (laid !== ours && clean.ink) clean.ink = withPainted(clean.ink, skin.ink, lookFor({ ...laid, skins: { [key]: clean } }, key).design?.body ?? laid.body);
    notes.push(...got.notes.filter(({ path }) => path.startsWith('skins')));
  }
  return { design: own.length ? { ...laid, skins: { ...ours.skins, ...skins } } : laid, notes };
}
// A skin's paint that was let through, with what of it is on the pictures of animations this body has: that check knows none.
function withPainted(clean, { colors, drawings }, body) {
  const painted = Object.entries(drawings).filter(([key]) => isPicture(key.slice(key.indexOf('.') + 1)) && drawingOf(body, key));
  const ink = cleanInk({ colors, drawings: Object.fromEntries(painted) }, body, () => false);
  if (!ink) refuse('skin', 'This is not a skin for it.');
  return { ...clean, drawings: { ...clean.drawings, ...ink.drawings } };
}
