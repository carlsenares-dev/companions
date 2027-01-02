// Whether a move shows anything of its own in the menu's big picture (tools/check-scene.mjs, every): this runs in its frame. Where a
// move hasn't the room it needs it becomes a hop, or a small step, or it only looks around, and Show me still says that it was played.
// So whatever it would become is played once, too, and what there was to see of the two is compared: the things on the screen, how the
// companion holds itself, how far it goes, and how long all of it takes.
//   plainOnes(show, me)            → what its moves would become, for onlyA. show: maker/scene-show.js
//   watches(show, me)              → end(): what there was to see of its next Show me, for onlyA
//   onlyA(plain, me, key, seen)    → null, or what the move only was
//   strikes(ability)               → { ran, over() }: which of the moves of an attack ran, by their ids, until over()
import { ability } from '../../engine/abilities.js';
import { lookAround } from '../../engine/acts.js';
import { ownTravel, walkStyle } from '../../engine/catalog.js';
import { arrive, snapShape } from '../../engine/companion.js';
import { props } from '../../engine/stage.js';
import { travelTo } from '../../engine/travel.js';
import { FLOOR, discoverLedges } from '../../engine/world.js';

const LEAST = 6;                 // for so many frames a thing has to be there to count, and a way to hold itself for half of them
const LONGER = 1.35;             // so many times as long as the plain one, a trip is one of its own
const AT_ONCE = 27;              // frames in which nothing but a jump on the spot can be shown
// How much further than in the plain one everything may go and still be that one: its pixels, radians, and shares.
const FREE = { across: 4, up: 4, wide: 2, high: 2, knees: 0.5, turned: 0.03, sunk: 0.1, bobs: 0.3, pale: 0.1, size: 0.1, look: 0 }, SWINGS = 0.5;

function watch(runtime, me) {
  const { x, y, s, look } = me, marks = new Map(), ends = new Map();
  let frames = 0;
  const mark = name => marks.set(name, (marks.get(name) ?? 0) + 1);
  const at = (name, value) => { const [lo, hi] = ends.get(name) ?? [value, value]; ends.set(name, [Math.min(lo, value), Math.max(hi, value)]); };
  const off = runtime.on('frame', () => {
    frames++;
    for (const kind of new Set([...props].map(one => `the ${one.kind ?? 'thing'}`))) mark(kind);
    for (const [part, how] of Object.entries(me.pose)) {
      if (part === 'eyes' || part === 'blink') continue;       // (that goes on in every move)
      if (typeof how === 'number') at(part, how); else if (how) mark(`${part} ${typeof how === 'object' || typeof how === 'function' ? '' : how}`);
    }
    if (me.tint) mark('tint');
    const { shape } = me;
    for (const [name, value] of Object.entries({ across: (me.x - x) / s, up: (y - me.y + me.jump) / s, wide: shape.bw, high: shape.bh, knees: shape.leg, turned: me.rot, sunk: me.sink ?? 0, bobs: (me.bob ?? 0) / s, pale: me.alpha, size: me.s / s, look: +(me.look !== look) })) at(name, value);
  });
  return () => { off(); return { frames, ends, went: { across: (me.x - x) / s, up: (y - me.y) / s }, marks: new Set([...marks].filter(([name, n]) => n >= (name.startsWith('the ') ? LEAST : LEAST / 2)).map(([name]) => name)) }; };
}
function isOnly(seen, plain, trip) {
  if (trip && seen.frames > plain.frames * LONGER + LEAST) return false;
  for (const name of seen.marks) if (!plain.marks.has(name)) return false;
  for (const [name, [lo, hi]] of seen.ends) {
    // (Of a trip only what goes beyond its two ends counts, so one is the same between any two places.)
    const [from, to] = plain.ends.get(name) ?? [0, 0], free = FREE[name] ?? SWINGS, way = (trip && seen.went[name]) || 0, its = (trip && plain.went[name]) || 0;
    if (lo - Math.min(0, way) < from - Math.min(0, its) - free || hi - Math.max(0, way) > to - Math.max(0, its) + free) return false;
  }
  return true;
}
// (One that comes to nothing is tried once more, from another place: the last one counts.)
export function watches(show, me) {
  const runtime = show.runtime();
  let over = null, seen = null;
  const off = runtime.on('showMe', ({ id, playing }) => {
    if (id !== me.design.id) return;
    if (playing) { over?.(); over = watch(runtime, me); } else { seen = over?.() ?? seen; over = null; }
  });
  return () => { off(); return over?.() ?? seen; };
}

export async function plainOnes(show, me) {
  const runtime = show.runtime(), [way] = ownTravel(me.design), low = discoverLedges().find(ledge => ledge.id === 'low');
  const plainly = async does => { const end = watches(show, me); await runtime.showMe.play(me.design.id, 'near', { step: async g => { await does(g); return true; } }); return end(); };
  const at = (ledge, part) => { const { x1, x2 } = ledge.geom(); return { ledge, dx: Math.round((x2 - x1) * part), rest: 'stand' }; };
  // Onto the low window and off it again.
  const there = async how => { const both = []; arrive(me, at(FLOOR, 0.55)); snapShape(me); for (const to of [at(low, 0.5), at(FLOOR, 0.55)]) both.push(await plainly(g => travelTo(to, g, how))); return both; };
  return {
    look: await plainly(lookAround),
    // (Where even its hop is one of its own, or it floats everywhere, a trip can't be told from that.)
    hops: me.design.moves.hop || walkStyle(me.design) === 'none' ? [] : await there('hop'),
    // Its everyday way is the first one. Where that says that it needs more room for what it is called by, a small step with it is less.
    steps: ability(way)?.needs ? await there(way) : [],
  };
}
export function onlyA({ look, hops, steps }, me, key, seen) {
  if (!seen) return 'nothing';
  if (ownTravel(me.design).includes(key)) return (hops.some(hop => isOnly(seen, hop, true)) && 'a hop') || (steps.some(step => isOnly(seen, step, true)) && 'a small step') || null;
  return (seen.frames < AT_ONCE && `something that is over in ${seen.frames} frames`) || (isOnly(seen, look, false) && 'a look around') || null;
}

export async function strikes({ moves = [] }) {
  const ran = new Set(), back = [];
  const counts = (its, name, id) => {
    const does = its[name];
    its[name] = (...all) => { ran.add(id); return does(...all); };
    back.push(() => { its[name] = does; });
  };
  for (const one of moves) {
    // (What some of them share on a bug tells none of them from the others: then its blow does, which may still have to come.)
    if (!moves.some(other => other !== one && other.move.attack === one.move.attack)) { counts(one.move, 'attack', one.id); continue; }
    await one.ready?.();
    counts(one.blow, 'ready', one.id);
  }
  return { ran, over() { for (const undo of back) undo(); } };
}
