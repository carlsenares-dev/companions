// Rock the baby (Yoyo): an old yo-yo figure. Its finger loop goes up into the air, its string makes a
// cradle, a triangle of string with the point up, and Yoyo swings to and fro in it with its eyes
// shut, humming a lullaby to itself, slower and slower. Then the cradle comes undone with a snap,
// the string winds in and it's wide awake again.

import { may, animate, wait, lerp, easeInOut, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { footing } from './footing.js';
import { opaque } from '../color.js';
import { layOver, takeOff } from '../look-over.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { stringProp, unwind, throwLoop, windIn, upright, rewound } from './yoyostring.js';

const HIGH = 32;                 // how high over the ground the loop holds, its pixels
const TALL = 22, WIDE = 11;      // the triangle: how far its base is below the loop, and half how wide that is
const HANG = 4;                  // how far over the ground it hangs in it
const SWINGS = 4, ROCK = 0.42;   // how often it swings, and how far to a side at first (radians)

// The loop rises, the string opens into a cradle and rocks it to sleep before winding in.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const { target, jump, moving, anchor } = me, { eyes } = p, { at } = footing(me);
  const top = () => ({ x: at().x, y: me.y - 21 * me.s });
  let open = 0, curl = 1;
  const rim = { make: under => Object.assign(Object.create(under), { moves: true, color(tag, c, r, now, ink) {
    const color = under.color(tag, c, r, now, ink);
    if (tag !== '@S' && tag !== '@s') return color;
    return color.slice(0, 7) + Math.round(opaque(color) * curl).toString(16).padStart(2, '0');
  } }) };
  const thread = () => me.look.laid?.layer === rim ? me.look.laid.under : me.look;
  const str = stringProp(me, top, { grid: true, thread });
  str.reach = 0;
  const spread = k => { open = Math.round(9 * k); me.jump = Math.round(2 * k) * me.s; };
  const wind = k => { str.reach = k; curl = Math.max(0, 1 - 2 * k); };
  try {
    setShape(me, 'normal', 'front');
    layOver(me, rim);
    p.eyes = 'up';
    await animate(2200, g, t => wind(easeInOut(t)));
    unwind(me);
    str.through = () => {
      const a = top(), corner = d => ({ x: a.x + d * open * me.s, y: a.y + 14 * me.s });
      const l = corner(-1), r = corner(1);
      return [[a, l], [l, r], [r, a]];
    };
    await animate(1500, g, t => spread(easeInOut(t)));
    p.eyes = 'closed';
    me.moving = true;
    await animate(6000, g, t => {
      if (me.anchor !== anchor) return;
      const q = at(), a = 0.24 * Math.sin(4 * Math.PI * t) * Math.min(1, t * 8, (1 - t) * 8);
      me.x = q.x + 13 * Math.sin(a) * me.s;
      me.jump = (2 + 13 * (1 - Math.cos(a))) * me.s;
      me.y = q.y;
      me.rot = -a;
    });
    me.moving = moving;
    p.eyes = 'center';
    await animate(1500, g, t => spread(1 - easeInOut(t)));
    str.through = null;
    rewound(me);
    await animate(2200, g, t => wind(1 - easeInOut(t)));
  } finally {
    if (me.moving && me.anchor === anchor) Object.assign(me, at());
    props.delete(str);
    takeOff(me, rim);
    rewound(me);
    Object.assign(me, { target, jump, moving });
    p.eyes = eyes;
  }
}

export default {
  label: 'String swing',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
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
