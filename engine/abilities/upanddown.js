// Down its string and back up (Yoyo's favorite pastime). Standing on something with room below its
// edge, it rolls to the edge, hooks its finger loop over it and rolls off: down it runs, spins on
// the spot at the bottom, climbs back up, and down and up once more, then hops back onto the edge.
// On the floor, or with no room, it throws the loop up into the air and climbs up to it and down
// again instead.

import { may, env, clamp, lerp, animate, wait, easeInOut } from '../core.js';
import { pulse, setShape } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, surfaceBelow, showsAt } from '../world.js';
import { standHere } from '../acts.js';
import { opaque } from '../color.js';
import { layOver, takeOff } from '../look-over.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { stringProp, unwind, throwLoop, windIn, spinBy, sleeper, upright, rewound, radiusOf, hubOf } from './yoyostring.js';

const DEEP = 34;                 // how far down it goes, at most, and
const ROOM = 21;                 // how much room it wants for that, its pixels
const HIGH = 28;                 // how high the loop holds over the floor
const DUST = ['#E9E2D8', '#D8CFC2'];

// The end of what it stands on that's nearest, with how far down it can go there; or null.
function edgeNear(me) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom(), s = me.s, r = radiusOf(me);
  if (!q || base === FLOOR) return null;
  const dir = me.x - q.x1 < q.x2 - me.x ? -1 : 1;
  for (const d of [dir, -dir]) {
    const x = d > 0 ? q.x2 : q.x1, out = x + d * r;
    if (out - r < 0 || out + r > env.W || !showsAt(base, x - d, q.y + 1)) continue;
    const deep = Math.min(DEEP, (surfaceBelow(out, q.y + 2).g.y - q.y) / s - 3);
    if (deep >= ROOM) return { base, dir: d, deep, at: () => { const e = base.geom(); return e && { x: d > 0 ? e.x2 : e.x1, y: e.y }; } };
  }
  return null;
}

// Runs its string to y (screen pixels, read live), turning as it goes; down it falls, up it climbs.
async function run(g, y, dir, speed) {
  const me = g.me, y0 = me.y - me.jump, down = y() > y0;
  let last = y0;
  await animate(clamp(Math.abs(y() - y0) / (speed * me.s), 0.2, 1.4) * 1000, g, t => {
    const now = lerp(y0, y(), down ? t ** 1.7 : 1 - (1 - t) ** 1.7);
    me.y = now;
    spinBy(me, dir * Math.abs(now - last)); last = now;
  });
}

const TOP = 7;                 // how far above it the loop of its string hangs, its pixels

// It climbs up its string slowly, comes down it again, and does it once more.
async function quiet(g) {
  const me = g.me, p = me.pose, { armL, armR, eyes } = p, { jump, target } = me;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  let curl = 1, str = null;
  const rim = { make(under) {
    return Object.assign(Object.create(under), { moves: true, color(tag, c, r, now, ink) {
      const color = under.color(tag, c, r, now, ink);
      if (tag !== '@S' && tag !== '@s') return color;
      return color.slice(0, 7) + Math.round(opaque(color) * curl).toString(16).padStart(2, '0');
    } });
  } };
  try {
    p.eyes = 'up';
    layOver(me, rim);
    await animate(1250, g, t => {
      curl = 1 - easeInOut(t);
      me.jump = jump + (1 - curl) * 0.8 * me.s;
    });
    p.armL = p.armR = 'none';
    takeOff(me, rim);
    str = stringProp(me, () => ({ x: hubOf(me).x, y: me.y - (me.shape.bh + me.shape.leg + TOP) * me.s }));
    await animate(8400, g, t => {
      str.alpha = easeInOut(Math.min(1, 9 * t, 9 * (1 - t)));
      me.jump = jump + (0.8 + 4.7 * Math.sin(2 * Math.PI * t) ** 2) * me.s;
    });
    props.delete(str);
    p.armL = armL; p.armR = armR;
    layOver(me, rim);
    await animate(1250, g, t => {
      curl = easeInOut(t);
      me.jump = jump + (1 - curl) * 0.8 * me.s;
    });
  } finally {
    if (str) props.delete(str);
    takeOff(me, rim);
    Object.assign(p, { armL, armR, eyes });
    Object.assign(me, { jump, target });
  }
}

export default {
  label: 'Up and down',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    standHere(me);
    const edge = edgeNear(me), q0 = me.anchor && baseOf(me.anchor).geom();
    if (!q0) return;
    let str = null;
    try {
      if (edge && may(g, 'big')) {
        // Over to the edge, the loop over it, and off.
        const q = edge.base.geom();
        await travelTo({ ledge: edge.base, dx: edge.at().x - edge.dir * 4 * s - q.x1, rest: 'stand' }, g, 'walk');
        if (!edge.at() || !me.anchor) return;
        p.eyes = 'down';
        await wait(300, g);
        me.moving = true;
        str = stringProp(me, edge.at);
        str.reach = 0;
        unwind(me);
        await throwLoop(g, str, 200);
        const x0 = me.x, y0 = me.y, out = () => (edge.at()?.x ?? x0) + edge.dir * radiusOf(me), top = () => edge.at()?.y ?? y0;
        await animate(300, g, t => { me.x = lerp(x0, out(), t); me.y = top() - 2.5 * s * Math.sin(Math.PI * t) + 6 * s * t; me.rot = edge.dir * 1.5 * t; });
        p.eyes = 'center';
        await run(g, () => top() + edge.deep * s, edge.dir, 80);
        await sleeper(g, 700, { dir: edge.dir });
        await run(g, () => top() + 9 * s, edge.dir, 55);
        await run(g, () => top() + edge.deep * s, edge.dir, 80);
        await sleeper(g, 350, { dir: edge.dir });
        await run(g, () => top() + 4 * s, edge.dir, 55);
        // Back up onto the edge, with a hop.
        const x1 = me.x, y1 = me.y, back = () => (edge.at()?.x ?? x0) - edge.dir * 4 * s;
        await Promise.all([windIn(g, str), animate(380, g, t => {
          me.x = lerp(x1, back(), t); me.y = lerp(y1, top(), easeInOut(t)); me.jump = 4 * 5 * s * t * (1 - t); me.rot -= edge.dir * 0.2;
        })]);
        me.jump = 0;
        fx.burst(me.x, me.y, s, DUST, 5, 5, 0, 280);
        await upright(g, -edge.dir);
      } else {
        if (!may(g, 'medium')) return await quiet(g);
        const ground = () => (me.anchor && baseOf(me.anchor).geom()?.y) ?? me.y, dir = me.face || 1;
        p.eyes = 'up';
        await wait(300, g);
        me.moving = true;
        str = stringProp(me, () => ({ x: me.x, y: ground() - HIGH * s }));
        str.reach = 0;
        unwind(me);
        pulse(me, 'stretch');
        await throwLoop(g, str);
        p.eyes = 'center';
        for (const ms of [700, 350]) {
          await run(g, () => ground() - (HIGH - 9) * s, dir, 55);
          await run(g, () => ground() - 1.5 * s, dir, 80);
          await sleeper(g, ms, { dir });
        }
        await windIn(g, str);
        const y1 = me.y;
        await animate(100, g, t => { me.y = lerp(y1, ground(), t); });
        await upright(g, dir);
      }
      pulse(me, 'squash');
      p.eyes = 'closed';
      await wait(420, g);
    } finally {
      if (str) props.delete(str);
      me.jump = 0; me.moving = false; p.eyes = 'center';
      rewound(me);
    }
  },
};
