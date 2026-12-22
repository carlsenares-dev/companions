// Pogoing on a candy cane: a red and white striped candy cane with a spring at its foot appears in
// its hand with a twinkle, the elf hops onto its footrest and bounces on the spot, boing, BOING,
// each time higher, its bell jingling, then takes one great bounce over to where it's going (up
// onto something high, across, or down) and lands with a boing, bounces once more and hops off; the
// candy cane is gone in a twinkle. Falling with nothing under it, it gets the candy cane under its
// feet in mid-air and comes down on it.

import { env, wait, animate, lerp, clamp, rand, easeOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit, mirror } from '../pixels.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { turnTo } from './jump.js';
import { jingle } from './jingle.js';

const CANE = { R: '#E8303A', r: '#B81E28', W: '#FFFFFF', w: '#E2DCD4' };
const STEEL = ['#C9D1DA', '#8A939D', '#5E666F'];
const RUBBER = '#3A3236';
const SWEET = ['#FFFFFF', '#E8303A', '#FFD6DA', '#FFFFFF'];
const STICK = 0;                 // the stick's left column, from its middle (between its legs, facing right)
const TOP = -7;                  // where the stick turns into the crook, from its feet (at its chest)
const BELOW = 3;                 // how far the stick goes on under its footrests
const HOOK = [[1, -8], [2, -8], [3, -8], [4, -8], [5, -8], [5, -7], [6, -7], [6, -6], [6, -5]];   // curling forward round its hand
const LONG = 3, SHORT = 1;       // the spring, out and squashed (its pixels)

// The candy cane facing right, its footrests under its feet at (0, 0): the striped stick and crook,
// the footrests, the spring `sp` long under the stick and the rubber foot under that.
function canePx(sp) {
  const px = [];
  const stripe = (x, y) => { const red = Math.floor((y - x + 64) / 2) % 2 === 0; return x - STICK > 0 && y > TOP ? (red ? CANE.r : CANE.w) : (red ? CANE.R : CANE.W); };
  for (let y = TOP; y <= BELOW; y++) for (const x of [STICK, STICK + 1]) px.push([x, y, stripe(x, y)]);
  for (const [dx, y] of HOOK) px.push([STICK + dx, y, stripe(STICK + dx, y)]);
  for (const x of [-3, -2, -1, 2, 3]) px.push([x, 0, Math.abs(x) === 3 ? STEEL[2] : STEEL[1]]);   // the footrests
  const n = Math.round(sp);
  for (let k = 1; k <= n; k++) {
    const y = BELOW + k;
    px.push([STICK + (k % 2 ? -1 : 0), y, STEEL[0]], [STICK + (k % 2 ? 0 : 1), y, STEEL[1]], [STICK + (k % 2 ? 1 : 2), y, STEEL[2]]);
  }
  px.push([STICK, BELOW + n + 1, RUBBER], [STICK + 1, BELOW + n + 1, RUBBER]);
  return px;
}
// How high its feet are over the ground when the candy cane stands on it, spring `sp` long.
const ride = sp => BELOW + Math.round(sp) + 2;

// The candy cane as a prop in front of it, under its feet as it rides (sp: its spring, alpha).
function caneProp(me) {
  const c = { kind: 'candyPogo', owner: me, sp: LONG, alpha: 0 };
  c.drawFront = now => {
    if (me.alpha <= 0) return;
    const px = canePx(c.sp), s = me.s;
    blit(me.face < 0 ? mirror(px) : px, me.x - s / 2, me.y - me.jump + me.bob, s, now, null);
  };
  props.add(c);
  return c;
}
// Where its rubber foot is on screen.
const footOf = (me, c) => ({ x: me.x + me.face * (STICK + 0.5) * me.s, y: me.y - me.jump + ride(c.sp) * me.s });

// A twinkle of candy where it appears or goes.
function sweets(me, c, n = 10) {
  const q = footOf(me, c), s = me.s;
  fx.burst(q.x, q.y - 8 * s, s, SWEET, n, 12, 0, 520);
  fx.star(q.x + rand(-3, 3) * s, q.y - rand(6, 12) * s, 450);
}

// One bounce: the spring squashes, then kicks it along an arc to `to()` (read live) peaking `over`
// of its pixels above the higher end, and it lands with a boing.
async function bounce(g, c, to, over, { toScale = g.me.s, squash = 110 } = {}) {
  const me = g.me, s0 = me.s;
  // Down on the spring...
  if (squash) {
    pulse(me, 'sideSquash');
    await animate(squash, g, t => { c.sp = lerp(LONG, SHORT, t); me.jump = ride(c.sp) * s0; });
  }
  // ...and boing, up it goes.
  jingle(me);
  c.sp = LONG;
  const x0 = me.x, y0 = me.y;
  let end = to();
  const dist = Math.hypot(end.x - x0, end.y - y0) / s0, height = arcHeight((end.y - y0) / s0, over);
  const ms = clamp(380 + dist * 6, 380, 1250);
  await animate(ms, g, t => {
    end = to() || end;
    me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
    me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
    me.jump = (ride(c.sp) + 4 * height * t * (1 - t)) * me.s;
  });
  me.x = end.x; me.y = end.y;
  // Boing: the spring takes it, a puff of candy-dust.
  const q = footOf(me, c);
  fx.burst(q.x, q.y, me.s, ['#E9E2D8', '#D8CFC2', '#FFFFFF'], 6, 6, 0, 320);
  await animate(90, g, t => { c.sp = lerp(LONG, SHORT, t); me.jump = ride(c.sp) * me.s; });
  await animate(110, g, t => { c.sp = lerp(SHORT, LONG, t); me.jump = ride(c.sp) * me.s; });
}

// On the candy cane from where it stands (or, in the air, under its feet), to `to()`; off it again there.
export async function pogoTo(g, to, { toScale = g.me.s, grounded = true } = {}) {
  const me = g.me, p = me.pose, s = me.s;
  let end = to();
  if (!end) return;
  const there = () => (end = to() || end);              // (its window may close on the way: on to where it was)
  const dir = Math.abs(end.x - me.x) > s ? Math.sign(end.x - me.x) : me.x > env.W / 2 ? -1 : 1;
  turnTo(me, dir);
  Object.assign(p, { armL: 'none', armR: 'hold', legs: 'stand', eyes: dir > 0 ? 'right' : 'left' });
  const c = caneProp(me);
  try {
    if (grounded) {
      // In a twinkle it's in its hand, and up it hops onto it.
      sweets(me, c);
      await animate(240, g, t => { c.alpha = t; });
      await animate(260, g, t => { me.jump = (ride(LONG) * easeOut(t) + 3 * Math.sin(Math.PI * t)) * s; });
      // Boing, BOING: on the spot, each time higher.
      const here = { x: me.x, y: me.y };
      await bounce(g, c, () => here, 4);
      await bounce(g, c, () => here, 8);
    } else {
      // In mid-air, it gets the candy cane under its feet.
      me.y += ride(LONG) * s; me.jump = ride(LONG) * s;
      sweets(me, c, 8);
      c.alpha = 1;
      await wait(120, g);
    }
    // The big one, over to the spot.
    const far = Math.hypot(end.x - me.x, end.y - me.y) / s;
    await bounce(g, c, there, grounded ? clamp(10 + far * 0.12, 12, 36) : 2, { toScale, squash: grounded ? 140 : 0 });
    // Once more, a little one, and off it hops.
    await bounce(g, c, there, 3);
    p.armR = 'side';
    const h0 = me.jump / me.s;
    await animate(300, g, t => { me.jump = (h0 * (1 - t) + 4 * Math.sin(Math.PI * t)) * me.s; c.alpha = 1 - t; });
    me.jump = 0;
    sweets(me, c, 8);
    pulse(me, 'squash');
    await wait(120, g);
  } finally {
    props.delete(c);
    me.jump = 0;
    Object.assign(p, { armL: 'side', armR: 'side' });
  }
  setShape(me, 'normal', 'front');
}

export default {
  label: 'Pogos on a candy cane',
  async travel(spot, g, from) {
    const me = g.me;
    if (!spotPoint(me, spot)) return;
    await pogoTo(g, () => spotPoint(me, spot), { toScale: spotScale(me, spot), grounded: !!(from?.geom?.() || me.anchor) });
  },
};
