// What is written into the file of a companion somebody made when only one of the two changes, its drawing or its skins. Neither
// changes the other: what a skin says counts by the names of the letters (../source.js).
//
//   drawnWith({ source, design, … }, skins)         the same with these skins in the place of the drawing's own. When nothing
//                                                    changes it's the very same source and design
//   joined(skins, own, base)                        these, and those of `own` that aren't among them: null when they are too many. One
//                                                    that is there and looks otherwise comes beside it, as a skin of its own: once,
//                                                    also when this is done again. With a common starting list (base), a change
//                                                    or removal on just one side wins over the unchanged original
//   reskinned({ source, design }, next)             the design for its source with other skins (next)
//   canRebuild(file)                                whether its drawing may be built again: nothing of the companion that's there
//                                                    would be lost then, but for the skins that only this has
//   bareOf(source)                                  the design without any skins and animations, null while nothing can be built
//
// The build step (free.js) comes with this, so it's only loaded by who writes.
import { withoutPlays } from '../../engine/lay-plays.js';
import { newMadeId } from '../../engine/made-name.js';
import { MOST, same } from '../../engine/made-source.js';
import { missingIn, withSkins } from '../source.js';
import { build } from './free.js';
import { skinsOn } from './skins.js';

const bare = new WeakMap();                                    // (a source never changes)
export function bareOf(source) {
  if (!bare.has(source)) {
    const { skins, plays, follows, ...drawn } = source;
    bare.set(source, build(drawn).design ?? null);
  }
  return bare.get(source);
}

export function drawnWith(what, skins = []) {
  const { source, design } = what, next = withSkins(source, skins);
  return next === source ? what : { ...what, source: next, ...(design && { design: build(next, { name: design.name }).design }) };
}

export function joined(skins, own, base) {
  if (base?.length) {
    const before = new Map(base.map(one => [one.id, one])), edited = new Map(own.map(one => [one.id, one]));
    const unchanged = one => same(one, before.get(one.id));
    skins = skins.map(one => unchanged(one) ? edited.get(one.id) : one).filter(Boolean);
    own = own.filter(one => !unchanged(one));
  }
  const isThere = id => skins.some(one => one.id === id), more = missingIn(skins, own).map(one => (isThere(one.id) ? { ...one, id: newMadeId() } : one));
  return skins.length + more.length > MOST.skins ? null : [...skins, ...more];
}

// Its file says so itself (`built` in engine/made-file.js), whatever version built it. That is about the design alone, so one with an
// animation that its drawing has lost since (somebody changed the file) isn't built again. Else it has to be what the build step gives
// today. For one from before files said it: an earlier drawing had no marks for the mouth, and a skin no paint on an animation's
// pictures. The name of a skin alone doesn't change what was colored.
const checked = new WeakMap();                                 // one answer per kept file
export function canRebuild(file) {
  if (!checked.has(file)) checked.set(file, agrees(file));
  return checked.get(file);
}
function agrees({ design, source, built: said }) {
  const { id, group, skins: worn = {}, ...kept } = design, built = build(source, { name: design.name }).design;
  if (!built) return false;
  if (said === true) return (kept.plays ?? []).every(({ id: play }) => source.plays?.some(one => one.id === play));
  const had = new Set((source.skins ?? []).map(one => one.id)), skins = Object.fromEntries(Object.entries(worn).filter(([key]) => had.has(key)));
  const { skins: made = {}, ...drawn } = built;
  if (!said && !kept.body.mouths && !kept.body.side?.mouths) {
    const { mouths, side: { mouths: aside, ...side }, ...body } = drawn.body;
    drawn.body = { ...body, side };
  }
  if (!same(kept, drawn)) return false;
  const fits = all => Object.keys(skins).length === Object.keys(all).length
    && Object.entries(skins).every(([id, skin]) => all[id] && same(skin, { ...all[id], label: skin.label }));
  return fits(made) || (!said && !!built.plays && fits(withoutPlays(built).skins ?? {}));
}

// (Mostly its file has just what its source gave, and then it's built anew like after any other change.
// Else somebody changed the file, or an older version built it that didn't say so in there: then all of
// it stays but the skins that are others now. Those have plain colors in the pictures of its animations until its drawing is used again.
// One that only has another name is no other one: it keeps all it has, and gets that name. The skins that only the design has stay in any
// case.)
export function reskinned(file, next) {
  const { source, design } = file, { id, group, skins: worn = {}, ...others } = design, { name } = design;
  const had = new Map((source.skins ?? []).map(one => [one.id, one])), only = Object.entries(worn).filter(([key]) => !had.has(key)), all = next.skins ?? [];
  let its;
  const now = canRebuild(file) ? build(next, { name }).design : others;
  if (now !== others) its = Object.entries(now.skins ?? {});
  else {
    const stays = one => !!worn[one.id] && same({ ...had.get(one.id), name: one.name }, one), called = one => (had.get(one.id).name === one.name ? worn[one.id] : { ...worn[one.id], label: one.name }), { skins } = skinsOn(withoutPlays(others).body, all.filter(one => !stays(one)), next);
    its = all.map(one => [one.id, stays(one) ? called(one) : skins[one.id]]).filter(([, skin]) => skin);
  }
  const skins = Object.fromEntries([...only, ...its]);
  return { ...now, ...(Object.keys(skins).length && { skins }) };
}
