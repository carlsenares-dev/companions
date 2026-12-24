// When a companion's drawing next changes by itself: what changes in steps (coffee's steam, wings that flap, a floater's
// bob on whole pixels) needs a frame at each step, not one after another. All of it follows the runtime's clock, so the
// time of a step is known before it comes, for a host that draws only when something changes (desktop/app/pacing.js).
// An animation somebody drew says itself when its next picture comes (nextPicture: engine/plays.js).
// What draws them: engine/rig.js (artBody: "cycle", "flicker", "blink"), engine/companion.js (hoverBob) and
// engine/props.js (thinkPixels). desktop/tests/pacing.test.mjs holds this against every design's drawing.
import { hash } from '../engine/core.js';

const THINK_MS = 280;        // the dots of the think bubble
const LOOK_AHEAD = 64;       // steps looked through for one that shows something else

// Its idle animation ("cycle"): the next step with another picture. Under a look of its own there is none, except under
// the looks the cycle goes on in. One with steps shorter than `quick` ms goes on all the time.
function cycleStep(body, pose, now, quick) {
  const { cycle } = body, pace = pose.pace ?? 1, look = pose.variant || pose.form || (pose.eyes === 'wide' && body.eyes?.wide);
  if (!cycle || !(pace > 0) || (look && !cycle.under?.includes(look))) return Infinity;
  const { variants, every } = cycle, at = Math.floor(now * pace / every), shown = k => variants[k % variants.length];
  if (every / pace < quick) return now;
  for (let k = 1; k < variants.length; k++) if (shown(at + k) !== shown(at)) return (at + k) * every / pace;
  return Infinity;
}

// A light of its own ("flicker"): every so often one of its frames, picked at random (by the time). Many are the same.
const sameFrames = new WeakMap();   // a flicker -> for each frame the first one like it
function flickerStep({ flicker }, now) {
  if (!flicker) return Infinity;
  const { every, frames } = flicker;
  if (!sameFrames.has(flicker)) { const said = frames.map(f => JSON.stringify(f)); sameFrames.set(flicker, said.map(f => said.indexOf(f))); }
  const same = sameFrames.get(flicker), shown = k => same[Math.floor(hash(k, 7, 13) * frames.length)], at = Math.floor(now / every);
  let k = 1;
  while (k < LOOK_AHEAD && shown(at + k) === shown(at)) k++;
  return (at + k) * every;
}

// A floater's bob, [pixels, ms]: a sine, drawn on whole pixels. The next time it is half a pixel past where it's drawn.
const floats = me => !(me.pose.sit || me.sleeping || me.moving || me.dancing || me.held);
function bobStep([most, every], now) {
  const turn = 2 * Math.PI, at = now * turn / every, drawn = Math.round(Math.sin(at) * most);
  let next = Infinity;
  for (const edge of [(drawn - 0.5) / most, (drawn + 0.5) / most]) if (Math.abs(edge) < 1) {
    for (const angle of [Math.asin(edge), Math.PI - Math.asin(edge)]) next = Math.min(next, (((angle - at) % turn) + turn) % turn);
  }
  return now + next * every / turn;
}

const nextOf = (ms, now) => (Math.floor(now / ms) + 1) * ms;

// The time of the next step after `now`, both on the runtime's clock; Infinity without one. It can name one that shows
// nothing new, but leaves none out. `quick`: how soon after each other steps come that a host can't draw one by one (a
// frame that waited for the second would show the first one's end: wings that seem to rest). Those are due at once.
export function nextStep(me, now, quick = 0) {
  const pose = me.pose || {}, own = me.design?.body || {}, body = me.look?.design?.body || own;   // (a skin can have drawings of its own)
  return Math.min(cycleStep(body, pose, now, quick), flickerStep(body, now), body.blink ? nextOf(body.blink.period, now) : Infinity,
    own.bob && floats(me) ? bobStep(own.bob, now) : Infinity, me.nextPicture ?? Infinity, me.think ? nextOf(THINK_MS, now) : Infinity);
}
