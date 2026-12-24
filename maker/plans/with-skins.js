// What is written into the file of a companion somebody made when only one of the two changes, its drawing or its skins. Neither
// changes the other: which letters they have in common is settled in ../source.js (withSkins, skinFor).
//
//   drawnWith({ source, design, … }, skins, from, sent)   the same with these skins in the place of the drawing's own. from: the source
//                                                    they are in now. sent: that one in the letters of the editor, when they are
//                                                    others there. When nothing changes it's the very same source and design
//   joined(skins, own)                              these, and those of `own` that aren't among them: null when they are too many. One
//                                                    that is there and looks otherwise comes beside it, as a skin of its own: once,
//                                                    also when this is done again
//   reskinned({ source, design }, next)             the design for its source with other skins (next)
//   bareOf(source)                                  the design without any skins and animations, null while nothing can be built
//   bodyIn(design)                                  the body of one that is kept, without the pictures of its animations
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
export const bodyIn = design => withoutPlays(design).body;

export function drawnWith(what, skins, from, sent = null) {
  const { source, design } = what, next = withSkins(source, skins ?? [], { from, sent, body: () => bareOf(source)?.body ?? null });
  return next === source ? what : { ...what, source: next, ...(design && { design: build(next, { name: design.name }).design }) };
}

export function joined(skins, own) {
  const isThere = id => skins.some(one => one.id === id), more = missingIn(skins, own).map(one => (isThere(one.id) ? { ...one, id: newMadeId() } : one));
  return skins.length + more.length > MOST.skins ? null : [...skins, ...more];
}

// (Mostly its file has just what its source gives, and then it's built anew like after any other change. So it is when only its skins
// are otherwise in it: an older version built them. Else an older version built the rest, too, or somebody changed the file: then all of
// it stays but the skins that are others now. Those have plain colors in the pictures of its animations until its drawing is used again.
// One that only has another name is no other one: it keeps all it has, and gets that name. The skins that only the design has stay in any
// case.)
export function reskinned({ source, design }, next) {
  const { id, group, ...rest } = design, { name } = design, { skins: worn = {}, ...others } = rest, { skins: built, ...drawn } = build(source, { name }).design ?? {};
  const had = new Map((source.skins ?? []).map(one => [one.id, one])), only = Object.entries(worn).filter(([key]) => !had.has(key)), all = next.skins ?? [];
  let its;
  const now = same(drawn, others) ? build(next, { name }).design : others;
  if (now !== others) its = Object.entries(now.skins ?? {});
  else {
    const stays = one => !!worn[one.id] && same({ ...had.get(one.id), name: one.name }, one), called = one => (had.get(one.id).name === one.name ? worn[one.id] : { ...worn[one.id], label: one.name }), { skins } = skinsOn(bodyIn(others), all.filter(one => !stays(one)));
    its = all.map(one => [one.id, stays(one) ? called(one) : skins[one.id]]).filter(([, skin]) => skin);
  }
  const skins = Object.fromEntries([...only, ...its]);
  return { ...now, ...(Object.keys(skins).length && { skins }) };
}
