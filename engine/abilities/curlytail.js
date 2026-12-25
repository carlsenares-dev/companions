// The pig's curly tail, which does everything but keep still: the propeller it whirls up into, and
// the spring it winds down into. Not an ability itself: tailcopter.js, tailspring.js and curlnap.js.
//
// Its design draws the looks "bare" (no tail, front and side: the propeller or the spring is drawn
// instead), "tailhalf" and "tailout" (half uncurled, and straight). The tail is palette letter T, so
// it follows the skin.

import { clockNow } from '../clock.js';
import { env } from '../core.js';
import { props } from '../stage.js';
import { bodyPoint } from './snooze.js';

const ROOT = [0, 5];             // where it grows, in the side view
const BLADE = 6, MAST = 3;       // the propeller: each blade, and how far it stands off the pig (its pixels)
const TURNS = 4;                 // the spring's, at most

const tint = (me, tag) => me.look.color(tag, 0, 0, 0);

// The propeller at its back end: a short stem straight up from where its tail grows, whatever way
// the pig hangs under it, and two blades whirling round (a blade swinging toward you looks shorter).
// spin: turns a second.
export function rotorProp(me) {
  const r = { kind: 'tailRotor', owner: me, spin: 0, turn: 0, last: clockNow(), drawFront(now) {
    const dt = Math.min(0.05, (now - r.last) / 1000); r.last = now;
    r.turn += r.spin * dt;
    if (me.alpha <= 0) return;
    const s = me.s, ctx = env.ctx, root = bodyPoint(me, ROOT), x = Math.round(root.x - s / 2), y = Math.round(root.y - s / 2);
    ctx.fillStyle = tint(me, '@T');
    ctx.fillRect(x, y - MAST * s, s, (MAST + 1) * s);
    for (const k of [0, 0.5]) {
      const c = Math.cos(2 * Math.PI * (r.turn + k)), len = Math.max(1, Math.round(Math.abs(c) * BLADE));
      ctx.fillStyle = tint(me, r.spin > 3 && k ? '@+T' : '@T');
      ctx.fillRect(c >= 0 ? x + s : x - len * s, y - (MAST + 1) * s, len * s, s);
    }
    ctx.fillStyle = tint(me, '@~T');
    ctx.fillRect(x, y - (MAST + 1) * s, s, s);                    // the hub
  } };
  props.add(r);
  return r;
}

// The spring under it, from its bottom down to the ground: coils that open as it goes up and close as
// it comes down. In the air, with nothing to stand on, it hangs `hang` of its pixels long.
export function springProp(me) {
  const c = { kind: 'tailSpring', owner: me, hang: null, draw() {
    if (me.alpha <= 0) return;
    const s = me.s, ctx = env.ctx, under = me.shape.leg + 1 + Math.round(me.jump / s);
    const n = Math.max(1, c.hang == null ? under : Math.min(under, c.hang)), top = Math.round(me.y - me.jump) - (me.shape.leg + 1) * s;
    const front = tint(me, '@T'), back = tint(me, '@~T'), x = Math.round(me.x);
    // The turns in front run across it, and the wire goes round behind from each to the next, on
    // the right and on the left in turn.
    const turns = Math.min(TURNS, Math.floor((n - 1) / 2) + 1), rows = Array.from({ length: turns }, (_, j) => Math.round(j * (n - 1) / Math.max(1, turns - 1)));
    ctx.fillStyle = back;
    for (let j = 1; j < turns; j++) ctx.fillRect(x + (j % 2 ? 2 : -3) * s, top + rows[j - 1] * s, s, (rows[j] - rows[j - 1]) * s);
    ctx.fillStyle = front;
    for (const r of rows) ctx.fillRect(x - 3 * s, top + r * s, 6 * s, s);
  } };
  props.add(c);
  return c;
}
