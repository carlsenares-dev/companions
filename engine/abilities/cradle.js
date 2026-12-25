// Rock the baby (Yoyo): an old yo-yo figure. Its finger loop goes up into the air, its string makes a
// cradle, a triangle of string with the point up, and Yoyo swings to and fro in it with its eyes
// shut, humming a lullaby to itself, slower and slower. Then the cradle comes undone with a snap,
// the string winds in and it's wide awake again.

import { animate, wait, lerp, easeInOut, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { stringProp, unwind, throwLoop, windIn, upright, rewound } from './yoyostring.js';

const HIGH = 32;                 // how high over the ground the loop holds, its pixels
const TALL = 22, WIDE = 11;      // the triangle: how far its base is below the loop, and half how wide that is
const HANG = 4;                  // how far over the ground it hangs in it
const SWINGS = 4, ROCK = 0.42;   // how often it swings, and how far to a side at first (radians)

export default {
  label: 'Rocks itself in a cradle of string',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    const x0 = me.x, top = () => ({ x: x0, y: me.y - HIGH * s });
    let str = null;
    try {
      setShape(me, 'normal', 'front');
      p.eyes = 'up';
      await wait(300, g);
      str = stringProp(me, top);
      str.reach = 0;
      unwind(me);
      await throwLoop(g, str, 300);
      p.eyes = 'center';
      // The string opens into a triangle, and up it goes into it.
      let open = 0, tilt = 0;
      str.through = () => {
        const a = top(), cos = Math.cos(tilt) * s, sin = Math.sin(tilt) * s;
        const corner = side => { const x = side * WIDE * open, y = TALL * lerp(0.4, 1, open); return { x: a.x + x * cos - y * sin, y: a.y + y * cos + x * sin }; };
        const l = corner(-1), r = corner(1);
        return [[a, l], [l, r], [r, a]];
      };
      me.moving = true;
      await animate(420, g, t => { open = easeOut(t); me.jump = HANG * s * easeInOut(t); });
      p.eyes = 'closed';
      // To and fro, slower and slower, a note now and then.
      const long = HIGH - HANG - me.shapes.normal.bh / 2;
      let note = 0;
      await animate(SWINGS * 1230, g, t => {
        const a = ROCK * (1 - 0.55 * t) * Math.sin(t * SWINGS * 2 * Math.PI) * Math.min(1, t * 6);
        me.x = x0 + Math.sin(a) * long * s;
        me.jump = (HANG + (1 - Math.cos(a)) * long) * s;
        me.rot = -a; tilt = -a * 0.25;
        if (t * SWINGS > note + 0.5) {
          const right = note % 2 === 1, color = me.look.color(right ? '@S' : '@main', 0, 0, 0);
          fx.emit({ kind: 'sprite', art: NOTES[note % NOTES.length].map(([c, r]) => [c, r, color]), x: me.x + (right ? 7 : -10) * s, y: me.y - me.jump - 13 * s,
            vx: (right ? 2 : -2) * s, vy: -5 * s, life: 1300, scale: Math.max(1, Math.round(s * 0.6)), wobble: true });
          note++;
        }
      });
      await wait(260, g);
      // Snap: the cradle comes undone, the string winds in, and it's awake.
      p.eyes = 'wide';
      await animate(130, g, t => { open = 1 - t; });
      str.through = null;
      const j = me.jump;
      await Promise.all([windIn(g, str), animate(300, g, t => { me.jump = lerp(j, 0, t * t) + 4 * 3 * s * t * (1 - t); me.rot += 0.28; })]);
      me.jump = 0;
      await upright(g);
      pulse(me, 'squash');
      p.eyes = 'center';
      await wait(300, g);
    } finally {
      if (str) props.delete(str);
      me.x = x0; me.jump = 0; me.moving = false; p.eyes = 'center';
      rewound(me);
    }
  },
};
