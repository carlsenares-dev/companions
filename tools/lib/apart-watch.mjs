// Who is drawn over whom, for how long and how they came to be: the real runtime on live.mjs's pretend clock, everybody
// living a life of their own. Two count as over each other while the boxes around what can be seen of them share at least
// SHARE of the smaller one's width and as much of its height.
//
//   const seen = await watch({ who: ['clawd', 'ferris'], screen: 'desktop', minutes: 30, seed: 1 });
//   seen.overlaps: [{ who: [id, id], kind, ms, cause }]   kind: 'game' (both do something together), 'nap' (one sleeps),
//                                                       'moving' (one is under way the whole time) or 'rest'; cause: what
//                                                       brought the one there that came last
//   seen.hours, trips, walks, asides (how often all of them together went to another surface, along their own, out of
//   somebody's way), resting (the share of the time they rest), away (ms anybody was out of sight), errors
//
// `active`: somebody is at the computer all the time (else everybody naps after a while). Import it before the engine.
import { live } from './live.mjs';
const { seenBox } = await import('../../engine/companion.js');
const { baseOf } = await import('../../engine/travel.js');

export const SHARE = 0.4, LOOK = 192;                         // ms between two looks
const LONG = 45000;                                           // how long nobody does anything before they nap, and more

const edge = (id, x1, x2, y, more) => ({ id, ownerId: id, kind: 'edge', x1, x2, y, weight: 1.5, ...more });
const win = ({ id, x1, x2, y }, b, z) => ({ id, l: x1, r: x2, t: y, b, z });
const EDGES = [edge('large', 140, 900, 420), edge('small', 980, 1320, 300), edge('low', 700, 1240, 640)], [SHELF] = [edge('shelf', 480, 720, 420)];
export const SCREENS = {
  desktop: { width: 1600, height: 900, surfaces: [...EDGES, { id: 'line', ownerId: 'large', kind: 'text', x1: 180, x2: 420, y: 560, scale: 3, weight: 0.6 }],
    occluders: [win(EDGES[0], 800, 1), win(EDGES[1], 560, 2), win(EDGES[2], 820, 3)] },
  tight: { width: 1000, height: 640, surfaces: [SHELF], occluders: [win(SHELF, 560, 1)] },
};

// What brought one to where it rests, from who called when it was put there.
const STEPS = [['stepAside', 'stepping aside'], ['shuffle', 'a walk along'], ['goNear', 'a trip'], ['chairBreak', 'the deck chair'], ['getIntoBed', 'the bed'], ['sleep', 'a nap'],
  ['moveOn', 'moving on'], ['wander', 'flying around'], ['stopHere', 'a game that ended'], ['fallDown', 'a fall'], ['settle', 'settling'], ['changeOnScreen', 'coming on screen']];
function why() {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 80;
  const { stack } = new Error();
  Error.stackTraceLimit = limit;
  const named = STEPS.find(([name]) => stack.includes(`${name} (`)), own = stack.match(/engine\/abilities\/([\w-]+)\.js/)?.[1], game = /runGroup|together\.js|fights\.js/.test(stack);
  if (named && named[0] !== 'sleep') return named[1];
  return game ? 'a game' : own ? `own: ${own}` : named?.[1] ?? 'a trip';
}

export async function watch({ who, screen = 'desktop', minutes = 30, seed = 1, active = true, options = {}, setUp = null }) {
  const world = await live(who, { ...SCREENS[screen], alive: true, seed: `apart:${seed}`, options });
  const { cast } = world.runtime.inspect, came = new Map(), open = new Map(), overlaps = [], from = world.now;
  const out = { trips: 0, walks: 0, asides: 0, away: 0 };
  let resting = 0, looks = 0;
  try {
    for (const me of cast) {
      let { anchor } = me, on = anchor && baseOf(anchor).id;
      came.set(me, { cause: 'coming on screen', at: world.now, x: me.x, y: me.y });
      Object.defineProperty(me, 'anchor', { configurable: true, enumerable: true, get: () => anchor, set(spot) {
        if (spot && spot !== anchor) {
          const cause = why(), id = baseOf(spot).id;
          Object.assign(came.get(me), { cause, arrived: world.now });
          if (cause === 'stepping aside') out.asides++; else if (id !== on) out.trips++; else if (cause === 'a walk along') out.walks++;
          on = id;
        }
        anchor = spot;
      } });
    }
    setUp?.(world);
    const rests = me => !!me.anchor && !me.moving, alone = me => me.living === me.gen;
    for (let next = 0; world.now - from < minutes * 60000;) {
      if (active && world.now >= next) { world.send({ type: 'activity' }); next = world.now + LONG / 9; }
      await world.play(LOOK);
      looks++;
      const boxes = cast.map(me => {
        const c = came.get(me);
        if (Math.abs(me.x - c.x) + Math.abs(me.y - c.y) > 1) {
          // (Moved with nobody saying so: what it does by itself put it somewhere else on its spot.)
          if (rests(me) && c.arrived !== undefined && world.now - c.arrived > 2 * LOOK) c.cause = 'moved on its spot';
          Object.assign(c, { x: me.x, y: me.y, at: world.now });
        }
        if (rests(me)) resting++;
        if (!me.bbox || !me.rig?.px.length) { if (!me.moving && !me.held) out.away += LOOK; return null; }
        const b = seenBox(me.rig.px, me.look, world.now), y = me.y - me.jump + me.bob;
        if (Math.cos(me.rot) < 0) return me.bbox;
        return { l: me.x + b.c0 * me.s, r: me.x + (b.c1 + 1) * me.s, t: y + b.r0 * me.s, b: y + (b.r1 + 1) * me.s };
      });
      for (let i = 0; i < cast.length; i++) for (let j = 0; j < i; j++) {
        const p = boxes[i], q = boxes[j], key = i * cast.length + j;
        const over = p && q && Math.min(p.r, q.r) - Math.max(p.l, q.l) >= SHARE * Math.min(p.r - p.l, q.r - q.l)
          && Math.min(p.b, q.b) - Math.max(p.t, q.t) >= SHARE * Math.min(p.b - p.t, q.b - q.t);
        if (!over) { if (open.has(key)) { overlaps.push(ended(open.get(key))); open.delete(key); } continue; }
        const A = cast[i], B = cast[j];
        if (!open.has(key)) {
          const last = came.get(A).at >= came.get(B).at ? A : B;
          open.set(key, { who: [A.design.id, B.design.id], ms: 0, games: 0, naps: 0, moving: 0, last });
        }
        const o = open.get(key);
        o.ms += LOOK;
        if (!alone(A) && !alone(B)) o.games += LOOK;
        else if (A.sleeping || B.sleeping) o.naps += LOOK;
        else if (!rests(A) || !rests(B)) o.moving += LOOK;
        // (Who came last is known once it is there.)
        else if (!o.cause) o.cause = came.get(o.last).cause;
      }
    }
    for (const o of open.values()) overlaps.push(ended(o));
    function ended({ who, ms, games, naps, moving, last, cause }) {
      const rest = ms - games - naps - moving;
      const kind = games > ms / 2 ? 'game' : naps > ms / 2 ? 'nap' : rest > 0 ? 'rest' : 'moving';
      return { who, ms, kind, cause: cause ?? came.get(last).cause };
    }
    return { ...out, overlaps, who, hours: minutes / 60, resting: resting / looks / cast.length, errors: [...world.errors], left: who.filter(id => !cast.some(me => me.design.id === id)) };
  } finally { await world.close(); }
}
