// The check every design goes through before the live preview shows it, in one place: stage.js uses it
// in the frame, and whoever makes a preview hands it to createStage (stage-link.js) for its own end.
//   checkDesign(design) → { design, notes }, or it throws an error with a `code`
//
// One that somebody makes goes through the check of designs (engine/design-check.js), as it does when its file is
// opened: what comes out is new data with everything the check knows, and nothing else gets through. A design with
// the id of a companion that comes with the app (its partner in a duel, say) has to be that one, unchanged. It can have
// skins besides that somebody made for it (as worn() in coloring.js gives them, "my-..."): only those are looked at,
// and what comes out is ours with what the check let through of them.
import { DesignError, LIMITS, cleanDesign, isColor } from '../engine/design-check.js';
import { loadDesigns } from '../engine/designs.js';
import { checkPlayer, isMadeId } from '../engine/made-file.js';
import { PLANS, applyPlan } from '../engine/plans.js';

const refuse = (code, message) => { throw new DesignError(code, message); };
// The same data, whatever order its fields are in.
const plain = value => JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const shipped = new Map();                                     // id -> its design as shipped, or a promise of it

export async function checkDesign(design) {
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
  if (plain(ours) !== plain(bare)) refuse('changed', `This is not ${id} as it comes with the app.`);
  return own.length ? withOwn(ours, own.map(key => [key, design.skins[key]])) : { design: ours, notes: [] };
}
// One made of a player skin has a check of its own. What its plan adds isn't looked at but added here once more, so the
// design from its file and the one that runs are both good.
function checkPlanned({ id, name, group, plan, body, skins }) {
  const checked = checkPlayer({ id, name, ...(group !== undefined && { group }), plan, body: withoutPlan(body, Object.keys(PLANS[plan]?.palette ?? {})) });
  if (!checked) refuse('damaged', 'This is not a companion made of a player skin.');
  const design = applyPlan(checked);
  return skins && typeof skins === 'object' ? withOwn(design, Object.entries(skins).filter(([key]) => isMadeId(key))) : { design, notes: [] };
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
// Ours with those skins. One that isn't right is no reason to show it without: whoever sent it wants to see that one.
function withOwn(ours, own) {
  const isBlock = ours.body.kind !== 'art', skins = {}, notes = [];
  for (const [key, skin] of own.slice(0, LIMITS.skins)) {
    // (The check of designs knows no color for a body that is no drawing.)
    const { body, ...colors } = skin?.colors ?? {}, isBody = isBlock && body !== undefined;
    const got = cleanDesign({ ...ours, skins: { [key]: isBody ? { ...skin, colors } : skin } }, { made: false }), clean = got.design.skins?.[key];
    if (!clean || (isBody && !isColor(body))) refuse('skin', 'This is not a skin for it.');
    skins[key] = isBody ? { ...clean, colors: { ...clean.colors, body } } : clean;
    notes.push(...got.notes.filter(({ path }) => path.startsWith('skins')));
  }
  return { design: { ...ours, skins: { ...ours.skins, ...skins } }, notes };
}
