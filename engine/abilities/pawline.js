// A fox's trot: light and quick, its paws set down one exactly in front of the other, so all it
// leaves behind is a single straight line of prints, which fade.

import { clockNow } from '../clock.js';
import { env, clamp } from '../core.js';
import { props } from '../stage.js';
import { hooks } from '../hooks.js';
import { bobWalk } from './patter.js';

const EVERY = 3.5;                // its pixels from one print to the next
const LAST = 2600;               // ms a print stays
const INK = '#8F8377';

// The prints behind it, on the surface it trots along (they move with it); gone once the last has faded.
function printsProp(me, ledge) {
  const o = { kind: 'pawprints', owner: me, prints: [], done: false, draw(now) {
    const q = ledge.geom(), ctx = env.ctx, a = ctx.globalAlpha;
    o.prints = o.prints.filter(k => now - k.t < LAST);
    if (!q || (o.done && !o.prints.length)) { props.delete(o); return; }
    ctx.fillStyle = INK;
    for (const k of o.prints) {
      ctx.globalAlpha = a * 0.6 * clamp((LAST - (now - k.t)) / 1200, 0, 1);
      ctx.fillRect(Math.round(q.x1 + k.dx - 0.8 * k.s), Math.round(q.y - 0.7 * k.s), Math.round(1.6 * k.s), Math.max(1, Math.round(0.7 * k.s)));
    }
    ctx.globalAlpha = a;
  }, step(now) {
    const q = ledge.geom(), dx = q && me.x - q.x1, last = o.prints.at(-1), inSnow = hooks.weather?.depthAt?.(ledge, me.x) > 0;     // (snow has prints of its own)
    if (q && !inSnow && (!last || Math.abs(dx - last.dx) >= EVERY * me.s)) o.prints.push({ dx, t: now, s: me.s });
  } };
  props.add(o);
  return o;
}

export default {
  label: 'Trots in a single line',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();    // already there
    const prints = printsProp(me, ledge);
    const step = () => {
      prints.step(clockNow());
      me.pose.tail = 0.1 * Math.sin((me.pose.stride || 0) * 1.3) + (me.hurry ? 0.35 : 0.12);
      return me.hurry ? 1.2 : 0.6;
    };
    try { return await bobWalk(ledge, toX, g, opts, step); } finally { me.pose.tail = 0; prints.done = true; }
  },
};
