// What a cassette has on tape: its own way about the screen (Mixtape). Its walk, its hops and its
// fast-forwards run through onTape(), which turns its reels and writes down where it is as it goes;
// rewind.js plays the last of it backwards. Not an ability itself.
//
// A piece of tape: { from: the spot it set out from, x, y (where that was), steps: [{ t, x, y,
// jump, rot, s, legs, armL, armR }] }. Only the last few are kept.

import { tick, clamp } from '../core.js';
import { clockNow } from '../clock.js';
import { cast, spotPoint } from '../companion.js';
import { surfaceBelow, visibleOn } from '../world.js';
import { turnReels } from './tapereels.js';

const KEEP = 6;                  // pieces of tape it keeps
const LONG = 6000;               // ms: it goes back over pieces until they come to this much
const RIM = 1.1;                 // its pixels a reel turns by, per cell of its rim

const stepOf = (me, t) => ({ t, x: me.x, y: me.y, jump: me.jump, rot: me.rot, s: me.s, legs: me.pose.legs, armL: me.pose.armL, armR: me.pose.armR });

// Runs a way of getting about (script, which returns what it returns) with the tape running. `from`:
// the surface it sets out from (else the one under its feet).
export async function onTape(g, script, { from = null, spin = 1 } = {}) {
  const me = g.me, ledge = from || surfaceBelow(me.x, me.y - 1).ledge, geo = ledge.geom(), t0 = clockNow();
  const piece = geo && Math.abs(geo.y - me.y) < 2 * me.s && me.x >= geo.x1 - 1 && me.x <= geo.x2 + 1
    ? { from: { ledge, dx: me.x - geo.x1, rest: 'stand' }, x: me.x, y: me.y, steps: [stepOf(me, 0)] } : null;
  let on = true, x = me.x, y = me.y;
  (async () => {
    while (on) {
      await tick(g);
      if (!on) break;
      turnReels(me, spin * (Math.sign(me.x - x) || 1) * Math.hypot(me.x - x, me.y - y) / (RIM * me.s));
      x = me.x; y = me.y;
      piece?.steps.push(stepOf(me, clockNow() - t0));
    }
  })().catch(() => {});
  try { return await script(); } finally {
    on = false;
    if (piece) {
      piece.steps.push(stepOf(me, clockNow() - t0));
      me.trips = [...(me.trips || []), piece].slice(-KEEP);
    }
  }
}

const near = (a, b, s) => Math.hypot(a.x - b.x, a.y - b.y) < 2 * s;
const endOf = piece => piece.steps.at(-1);

// Whether it can go back to where a piece set out from: that's still there, about where it was,
// in plain sight, and nobody stands there now or is on the way there.
function stillThere(me, piece) {
  const at = spotPoint(me, piece.from), s = me.s;
  if (!at || Math.hypot(at.x - piece.x, at.y - piece.y) > 30 * s || !visibleOn(piece.from.ledge, at.x, at.y, s)) return false;
  return !cast.some(o => o !== me && o.alpha > 0 && [o, o.dest && spotPoint(o, o.dest)].some(q => q && Math.hypot(q.x - at.x, q.y - at.y) < 17 * s));
}

// The last of its way here, as one trip: { from, x, y, steps }, or null when the tape doesn't end
// where it stands (someone carried it) or there's no going back.
export function lastTrip(me) {
  const tape = me.trips || [];
  let i = tape.length - 1, best = null, steps = [];
  if (i < 0 || !near(endOf(tape[i]), me, me.s)) return null;
  for (let ms = 0; i >= 0 && ms < LONG; i--) {
    if (steps.length && !near(endOf(tape[i]), steps[0], me.s)) break;
    const length = endOf(tape[i]).t;
    steps = [...tape[i].steps, ...steps.map(p => ({ ...p, t: p.t + length }))];
    ms += length;
    if (stillThere(me, tape[i])) best = { ...tape[i], steps };
  }
  return best && Math.hypot(best.x - me.x, best.y - me.y) > 6 * me.s ? best : null;
}

// Where it was `t` ms into a trip.
export function stepAt(trip, t) {
  const { steps } = trip;
  let lo = 0, hi = steps.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (steps[mid].t <= t) lo = mid; else hi = mid; }
  const a = steps[lo], b = steps[hi], k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0, mix = key => a[key] + (b[key] - a[key]) * k;
  return { ...a, x: mix('x'), y: mix('y'), jump: mix('jump'), rot: mix('rot'), s: Math.round(mix('s')) };
}
