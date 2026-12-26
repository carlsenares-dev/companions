// Sherlock Holmes's lens, held up before something: a big round glass in front of everybody, and what is under it is seen
// larger in it. For his moves (footprints, deduce, burningglass). Not an ability itself.

import { env, animate, easeOut, easeInOut, onPixel } from '../core.js';
import { handPoint, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { EMPTY } from './weapons.js';
import { drawCopy } from './superposition.js';

const R = 6;                     // from the middle of the glass to its rim, his pixels
const LARGER = 2.5;              // how much larger things are in it
const GLASS = '#EAF5F8', SHINE = '#FFFFFF';
const HANDLE = 5;

// The lens as a prop, its handle toward his hand. at(): the middle of the glass on screen; show(ctx, now, k): draws
// what is in it, around (0, 0), k: how much larger; size: 0 (put away) to 1.
export function bigLens(me, at, show = () => {}) {
  const o = { kind: 'biglens', owner: me, at, show, size: 0, alpha: 1 };
  o.drawFront = now => {
    if (o.size <= 0) return;
    const { x, y } = o.at(), s = me.s, ctx = env.ctx, r = Math.max(1.5, R * o.size), c = k => me.look.color(k, 0, 0, now);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.save();
    const h = handPoint(me, 'R');
    ctx.rotate(Math.atan2(h.y - y, h.x - x) - Math.PI / 2);
    // (One that isn't before him is on a rod that pulls out.)
    const far = Math.hypot(h.x - x, h.y - y) / s, end = r + HANDLE * o.size;
    if (far > end + 1) { ctx.fillStyle = c('@g'); ctx.fillRect(-0.5 * s, end * s, s, (far - end) * s); ctx.fillStyle = c('@G'); for (let k = end + 2; k < far; k += 4) ctx.fillRect(-0.75 * s, k * s, 1.5 * s, s); }
    ctx.fillStyle = c('@o'); ctx.fillRect(-s, r * s, 2 * s, HANDLE * o.size * s);
    ctx.fillStyle = c('@g'); ctx.fillRect(-s, r * s, 2 * s, 1.5 * s);
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, r * s, 0, 2 * Math.PI); ctx.clip();
    ctx.fillStyle = GLASS; ctx.fillRect(-r * s, -r * s, 2 * r * s, 2 * r * s);
    o.show(ctx, now, LARGER);
    // The shine on it.
    ctx.fillStyle = SHINE; ctx.globalAlpha *= 0.85;
    const at = onPixel(-0.62 * r * s);
    ctx.fillRect(at, at, 2 * s, s); ctx.fillRect(at - s, at + s, s, 2 * s);
    ctx.restore();
    // Its rim, in squares like everything else.
    const n = Math.ceil(r) + 1;
    for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) {
      const d = Math.hypot(i + 0.5, j + 0.5);
      if (d < r - 0.35 || d > r + 0.75) continue;
      ctx.fillStyle = c(i + j > 1 ? '@g' : '@G'); ctx.fillRect(i * s, j * s, s, s);
    }
    ctx.restore();
  };
  props.add(o);
  return o;
}

// He takes it up before something, or puts it away again: meanwhile the small one isn't in his hand.
export async function takeLens(g, lens, ms = 240) {
  g.me.pose.grip = EMPTY;
  await animate(ms, g, t => { lens.size = easeOut(t); });
}
export async function putLens(g, lens, ms = 200) {
  await animate(ms, g, t => { lens.size = 1 - easeInOut(t); });
  props.delete(lens);
  g.me.pose.grip = null;
}

// What is in it when it's held before a companion: that one, larger, with `focus` (a point on screen) in the middle.
export const larger = (o, focus, pose) => (ctx, now, k) => {
  const f = focus(), s = Math.round(o.s * k), z = s / o.s;
  drawCopy(o, now, { x: (o.x - f.x) * z, y: (o.y - o.jump - f.y) * z, s, ...(pose && { pose }) });
};
// An eye of a companion on screen (on this side of it), or where one would be.
export function eyeOf(o, side = 1) {
  const body = o.design.body, at = (o.view === 'side' && body.side?.eyes) || body.eyes?.at || [];
  const height = (o.shape.bh + o.shape.leg) * o.s;
  if (!at.length) return { x: o.x, y: o.y - o.jump - height * 0.65 };
  const [c, r] = side > 0 ? at.at(-1) : at[0], w = body.eyes.w || 1, h = body.eyes.h || 1, q = pointOf(o, [c, r]);
  return { x: q.x + (w - 1) / 2 * o.s, y: q.y + (h - 1) / 2 * o.s };
}
