// Sleeping as a ball of feathers (Coo): a shake, and she's twice as round as before. Her head sinks into it until
// only her eyes and her beak look out, one foot goes up into the warm, and she coos very quietly in her sleep.
//
// Her design has the ball as the look "fluff", a drawing wider and lower than she is, on one leg.

import { clockNow } from '../clock.js';
import { wait, animate, rand } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { feather } from './pigeonwings.js';

const NOTE = [[1, 0, 0], [1, 1, 0], [2, 1, 0], [1, 2, 0], [0, 3, 0], [1, 3, 0]];   // a small note, colored as it's emitted
const NECK = ['G', 'p', 'P', 'g'];

// The size of the ball: its drawing, on a leg one pixel shorter.
const ball = me => { const art = me.design.body.variants.fluff.art; return { bw: art[0].length, bh: art.length, leg: 1 }; };
async function shake(g, ms = 420) {
  const me = g.me;
  me.rotAround = 'feet';
  await animate(ms, g, t => { me.rot = 0.08 * Math.sin(t * Math.PI * 8) * (1 - t); });
  me.rot = 0;
}
// A coo, in one of the colors of her neck.
function coo(me) {
  const color = me.look.color('@' + NECK[Math.floor(rand(0, NECK.length))], 0, 0, clockNow());
  fx.emit({ kind: 'sprite', art: NOTE.map(([c, r]) => [c, r, color]), x: me.x + 7 * me.s, y: me.y - 14 * me.s, vx: 2.5 * me.s, vy: -4 * me.s, life: 1700, scale: Math.max(1, Math.round(me.s * 0.55)), wobble: true });
}

export default {
  label: 'Sleeps as a ball of feathers',
  sleep: {
    // A coo instead of every other z.
    zeds(me) { me.coos = !me.coos; if (me.coos) { coo(me); return false; } return { x: me.x + 6 * me.s, y: me.y - 15 * me.s }; },
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      await wait(220, g);
      await shake(g);
      feather(me, me.x + 5 * me.s, me.y - 12 * me.s);
      p.variant = 'fluff';
      me.target = { ...ball(me), view: 'front', face: me.face };
      me.shape = { ...ball(me) };
      p.eyes = 'center';
      await wait(500, g);
      p.eyes = 'closed';
      await wait(420, g);
    },
    sleeping(me, now) { me.rotAround = 'feet'; me.rot = 0.03 * Math.sin(now / 2100); },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      me.rot = 0;
      p.eyes = 'closed';
      await shake(g, 520);
      feather(me, me.x - 6 * me.s, me.y - 11 * me.s);
      p.variant = null;
      setShape(me, 'normal', 'front');
      me.shape = { ...me.shapes.normal };
      pulse(me, 'stretch');
      await wait(200, g);
    },
    cutShort(me) { if (me.pose.variant === 'fluff') { me.pose.variant = null; me.rot = 0; setShape(me, 'normal', 'front'); } delete me.coos; },
  },
};
