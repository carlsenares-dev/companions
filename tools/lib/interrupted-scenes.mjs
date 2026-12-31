// An animation with things in it that is ended in the middle, in every way there is: for tests.
//   for (const [name, way] of Object.entries(WAYS)) …         what is done to the companion on `live` (live-scenes.mjs)
//   await interrupted(live, scene, name, ms)   → a list of what is wrong, empty when nothing is
// What has to hold, however it ends: its feet go on from where they were seen and never up, it falls at most once (never from a pixel up, always
// from two), and in the end it stands there as if it had never played anything.
import { isDeepStrictEqual } from 'node:util';
import { ability } from '../../engine/abilities.js';
import { env } from '../../engine/core.js';
import { stepAt, placeAt, roundOf } from '../../engine/scene-times.js';
import { nameOf, OWN } from './live-scenes.mjs';

const BELOW = { id: 'below', z: 1, l: 60, t: 520, r: 1140, b: 740 };
// ends: whether it is over by that. falls: whether what it was on is gone. off: it is off the screen then.
export const WAYS = {
  'over by itself': { late: true, does: () => {} },
  'something else to do': { does: ({ runtime, me }) => runtime.commands.run(me, async () => {}) },
  'its file is gone': { does: ({ runtime, me }) => runtime.setOwn(me.design.id, { scenes: [] }) },
  'its file is another one': { does: ({ runtime, me, scenes }) => runtime.setOwn(me.design.id, { scenes: scenes.map(scene => ({ ...scene, times: scene.times + 1 })) }) },
  'its window closes': { falls: true, does: ({ show }) => show(BELOW) },
  'its window closes, all of them': { falls: true, does: ({ show }) => show() },
  'its size is changed': { does: ({ runtime, sizes }) => runtime.setOptions({ size: sizes[0] === runtime.getOptions().size ? sizes[1] : sizes[0] }) },
  'its size is changed while it waits': { does: ({ runtime, sizes }) => { runtime.stop(); runtime.setOptions({ size: sizes[0] === runtime.getOptions().size ? sizes[1] : sizes[0] }); runtime.start(); } },
  'it is hit': { does: ({ host, me }) => { if (!host.strike(me, { start: async () => {}, restore() {} })) throw new Error('it can\'t be hit'); } },
};

// Everything about it that an animation could leave behind.
const about = ({ view, face, shape, target, jump, bob, rot, sink, steady, moving, around, nextPicture, pose, alpha, inLeap, dest, along, fall, held, design, look, hit }) =>
  JSON.parse(JSON.stringify({ view, face, shape, target, jump, bob, rot, sink, steady, moving, around, nextPicture: Number.isFinite(nextPicture), alpha, inLeap: !!inLeap, dest: !!dest, along: !!along, fall: !!fall, held, looks: Object.keys(design.body.variants ?? {}).length, skin: look.key, turned: hit?.rot ?? 0, pose: { ...pose, blink: false, eyes: '' } }));

export async function interrupted(live, scene, name, ms, { most = 900 } = {}) {
  const { me, runtime } = live, wrong = [], way = WAYS[name], its = scene.rows.find(({ is }) => is === 'self'), move = nameOf(me.design.id, scene), all = roundOf(scene) * scene.times;
  // Back to where it began, at rest.
  live.show(OWN, BELOW);                                       // (what it may still stand on)
  runtime.setOptions({ size: live.sizes[0] });
  runtime.setOwn(me.design.id, { scenes: [scene] });
  await live.until(() => me.idle && me.anchor, 600);              // (from where the one before let it down)
  live.put('own', live.at);
  await live.until(() => me.idle && me.anchor?.ledge.ownerId === 'own' && !me.moving, 40);
  live.show(OWN);
  await live.step(6);
  const before = about(me);
  runtime.commands.run(me, async g => { me.askedFor = move; try { await ability(move).idle(g); } finally { me.askedFor = null; } });
  for (let i = 0; i < 5 && !me.around; i++) await live.step(1, 16);
  if (!me.around) return [`it doesn't begin: ${me.anchor?.rest} on ${me.anchor?.ledge.id} at ${me.x}, ${me.y}, ${me.s} of ${runtime.getOptions().size}, ${me.idle ? 'idle' : 'busy'}, ${(me.design.plays ?? []).length}`];
  const { design, look, s: scale } = me, { ctx } = env;
  const until = way.late ? all - 1 : Math.min(ms, all - 34);
  if (until > 16) await live.step(1, until - 16);
  await live.step(1, 16);
  // Where its feet were seen, last. (What a frame works out is in the picture of the next one.)
  const seenAt = Math.max(0, until - 16) % roundOf(scene), at = placeAt(its, seenAt), { sit, side } = its.steps[stepAt(its, seenAt)], s = me.s, feetOf = () => me.y - me.jump;
  const end = way.late ? placeAt(its, roundOf(scene)) : at, up = Math.max(0, end.at[1] * s - ((way.late ? its.steps[end.step] : { sit }).sit ? me.shapes[(way.late ? its.steps[end.step].side : side) ? 'side' : 'normal'].leg * s : 0));   // (from under the ground it only stands up)
  const seen = me.y - up;
  if (!me.around) return ['it is over too early'];
  if (me.design !== design || me.look !== look || me.s !== scale || env.ctx !== ctx) wrong.push('the picture changed the companion or its canvas');
  way.does(Object.assign(live, { scenes: [scene] }));
  let falls = 0, fell = false, last = -Infinity, first = null;
  for (let i = 0; i < most; i++) {
    await live.step(1, 16);
    const isFalling = !!me.fall;
    if (isFalling && !fell) falls++;
    fell = isFalling;
    if (me.around) continue;
    const feet = feetOf();
    if (first === null) first = feet;
    // (It has another size by then, so its feet are on the same line, but only to a rounding.)
    if (feet < last - 0.01) wrong.push(`its feet go up, from ${last} to ${feet}`);
    last = feet;
    if (me.anchor && !me.moving && me.idle) break;
  }
  if (me.around) return [...wrong, 'it goes on'];
  if (env.ctx !== ctx || (runtime.getOptions().size === live.sizes[0] && me.s !== scale)) wrong.push('the canvas or scale changed');
  if (first === null || first < seen - 1.01) wrong.push(`its feet were at ${seen}, and then at ${first}`);
  if (first > seen + 12 * s) wrong.push(`its feet leap from ${seen} to ${first}`);
  const should = way.falls || up > 1.01 ? 1 : 0;
  if (falls !== should) wrong.push(`${falls} falls from ${up} pixels up`);
  if (me.anchor?.rest !== 'stand') wrong.push(`it rests as ${me.anchor?.rest}`);
  await live.step(12, 16);                                     // (a squash as it lands takes a moment)
  const after = about(me);
  if (me.anchor?.rest === 'stand') for (const key of Object.keys(before)) if (!isDeepStrictEqual(after[key], before[key])) wrong.push(`${key} is ${JSON.stringify(after[key])}, not ${JSON.stringify(before[key])}`);
  return wrong;
}
