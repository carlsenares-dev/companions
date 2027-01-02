// A little rain shower, which a snail loves: a small grey cloud gathers over it and drizzles, and it
// beams, eyes shut and eye stalks up, swaying happily while the drops patter on its shell and it
// glistens. Then the cloud rains itself out and melts away.
//
// With Nugget the baby dragon on screen and free, the dragon comes over through the rain, shivers,
// and lights a tiny campfire with its breath between them; they sit by it, warm and steaming in the
// drizzle, hearts floating up, until the cloud is gone and the fire dies down to a wisp of smoke.
// The visit needs the host's hooks.playWith (runtime/index.js); rainyDay() is it, with both run
// tokens (the snail's first), for the gallery.

import { clockNow } from '../clock.js';
import { may, rand, chance, pick, wait, animate, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { cloud } from './cloud.js';
import { fireOf, burning } from './fire.js';
import { mouthOf } from './firebreath.js';
import { turnTo } from './jump.js';
import { beside, free } from './company.js';
import { tremble } from './snailshell.js';
import { fitted, painted } from './anybody.js';

const RAIN_CLOUD = ['#F4F7FB', '#DCE3EE', '#C3CDDD', '#A9B5C9'];
const DROPS = ['#BFE2FA', '#E3F3FF', '#FFFFFF'];
const STEAM = ['#FFFFFF', '#F2F4F7', '#E6EAF0'];
const HIGH = 20, OVER = 4;           // how high the cloud's underside is over its surface (its pixels), and at least over its head (close over it, for somebody painted)
const FIRE = 9;                      // the room between them for the campfire, its pixels
const AGAIN = 3 * 60000;             // the dragon comes at most once in this long (ms), at normal activity
// The campfire's twigs, crossed, their middle bottom on (0, 0).
const TWIGS = sprite(['d...d', '.dDd.', 'DdDdD'].join('\n'), { d: '#8A5A36', D: '#6B4226' }, -2, -3);

// The cloud over it, growing in and drizzling down to its surface.
async function gather(g, ground) {
  const me = g.me, s = me.s, { bw, bh, leg } = me.shapes.normal, tall = bh + leg;
  const high = painted(me) ? tall + OVER : Math.max(HIGH, tall + OVER), w = Math.max(18, bw);
  const c = cloud(me, { x: me.x, y: ground - high * s, w, h: Math.round(w / 3), colors: RAIN_CLOUD, grow: 0, ground: () => ground });
  me.pose.eyes = 'up';
  await animate(800, g, t => { c.grow = easeOut(t); });
  await animate(500, g, t => { c.rain = t; });
  return c;
}

// Drops pattering on its shell, and a glint as it glistens, now and then.
function patter(me) {
  const s = me.s, b = me.bbox;
  if (!b || Math.random() > 0.3) return;
  const x = me.x - (me.face || 1) * rand(1, fitted(6, me.shape.bw, 13, 18)) * s, y = b.t + 3 * s;
  fx.emit({ kind: 'square', x, y, vx: rand(-6, 6) * s, vy: -rand(4, 8) * s, g: 60 * s, life: 260, size: rand(0.3, 0.5), color: pick(DROPS), fade: 1 });
  if (Math.random() < 0.15) fx.star(x, y + rand(1, 5) * s, 380);
}

// Beaming in the rain: eyes shut, a big smile, swaying happily, ms long.
async function bask(g, ms) {
  const me = g.me, p = me.pose;
  setShape(me, 'normal', 'front');
  Object.assign(p, { variant: 'bliss', eyes: 'closed' });
  me.rotAround = 'feet';
  await animate(ms, g, t => { me.rot = 0.05 * Math.sin(t * ms / 300); patter(me); });
  me.rot = 0;
}

// The cloud rains itself out and melts away.
async function clearUp(g, c) {
  await animate(500, g, t => { c.rain = 1 - t; });
  await animate(700, g, t => { c.grow = 1 - t; c.alpha = 1 - t; });
  props.delete(c);
}

// A place for the dragon beside the snail on its surface, `side` of it (or the other side when
// there's no room), with room for a campfire between them.
function besideFire(S, D, side) {
  const base = baseOf(S.anchor), q = base.geom(), s = S.s, off = (S.shape.bw / 2 + D.shapes.normal.bw / 2 + FIRE) * s;
  const lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s;
  const x = [S.x + side * off, S.x - side * off].find(v => v >= lo && v <= hi);
  return x === undefined ? beside(S, side) : { ledge: base, dx: x - q.x1, rest: 'stand' };
}

// Steam rising off something warm and wet at (x, y).
const steam = (s, x, y) => fx.emit({ kind: 'square', x: x + rand(-4, 4) * s, y, vx: rand(-1, 1) * s, vy: -rand(4, 7) * s,
  life: rand(600, 900), size: rand(0.4, 0.7), color: pick(STEAM), shrink: true, fade: 0.6, wobble: true });

// The rainy day together: the snail's token first, then the dragon's.
export async function rainyDay(gS, gD) {
  const S = gS.me, D = gD.me, s = S.s;
  standHere(S); standHere(D);
  const base = S.anchor && baseOf(S.anchor), q = base?.geom();
  if (!q) return;
  const sky = await gather(gS, q.y);
  try {
    const basking = bask(gS, 1600);
    basking.catch(() => {});
    // Through the rain it comes, and stands beside it, room for a little fire between them.
    await travelTo(besideFire(S, D, Math.sign(D.x - S.x) || 1), gD);
    await basking;
    if (D.anchor && baseOf(D.anchor).id === base.id) {
      const side = Math.sign(D.x - S.x) || 1;
      turnTo(D, -side);
      // Brr: both of them shiver.
      D.pose.eyes = 'closed';
      S.pose.variant = null;
      await Promise.all([tremble(gS, 600), animate(600, gD, t => { D.bob = Math.round(Math.sin(t * 40) * 0.4 * s); }).then(() => { D.bob = 0; })]);
      D.pose.eyes = 'center';
      // A tiny campfire, lit with its breath.
      const x = (S.x + D.x) / 2, fire = fireOf(D);
      const twigs = { kind: 'twigs', owner: S, ledge: base, dx: x - q.x1, x, y: q.y, draw: now => blit(TWIGS, twigs.x, twigs.y, s, now, null) };
      props.add(twigs);
      try {
        fx.puff(x, q.y - s, s);
        await wait(300, gD);
        D.pose.variant = 'breath';
        const m = mouthOf(D);
        await animate(450, gD, () => {
          const T = rand(0.15, 0.25);
          fx.emit({ kind: 'square', x: m.x, y: m.y, vx: (x - m.x) / T, vy: (q.y - 2 * s - m.y) / T, life: T * 1000, size: rand(0.4, 0.7), color: pick(fire.slice(0, 4)), shrink: true, fade: 0.95 });
        });
        D.pose.variant = null;
        burning(D, x, q.y - s, fire, { wide: 1, tall: 4, life: 5200 });
        // Warm and steaming by the fire in the drizzle.
        setShape(D, 'normal', 'front'); setShape(S, 'normal', 'front');
        for (const o of [S, D]) o.pose.eyes = 'closed';
        S.pose.variant = 'bliss';
        const t0 = clockNow();
        let heart = 0;
        while (clockNow() - t0 < 3200) {
          await wait(90, gS);
          if (S.bbox) steam(s, S.x - (S.face || 1) * 3 * s, S.bbox.t + 4 * s);
          patter(S);
          if (clockNow() > heart) { heart = clockNow() + 1100; fx.heart((S.x + D.x) / 2 + rand(-3, 3) * s, Math.min(S.y, D.y) - 16 * s, s); }
        }
        await clearUp(gS, sky);
        await wait(1200, gS);
        fx.puff(x, q.y - 2 * s, s, '#CFC8C1');
      } finally { props.delete(twigs); }
      for (const o of [S, D]) o.pose.eyes = 'center';
      await Promise.all([[gS, S], [gD, D]].map(([g, o]) => animate(260, g, t => { o.jump = 4 * 2 * s * t * (1 - t); }).then(() => { o.jump = 0; })));
    } else await clearUp(gS, sky);
  } finally {
    props.delete(sky);
    S.rot = 0; D.bob = 0;
    Object.assign(S.pose, { variant: null, eyes: 'center' });
    D.pose.variant = null;
  }
}

const SMALL_CLOUD = ['#E6ECF6', '#CDD7E7', '#B0BED4', '#93A4C0'];   // so close and so small it needs more of a color
const FALLING = [-0.28, 0.16, -0.06, 0.3, -0.18, 0.06];             // where they fall, one after the other, shares of the cloud

// A little cloud drizzles over it while it shuts its eyes and sways.
async function quiet(g) {
  const me = g.me, p = me.pose, { rot, rotAround, steady, target } = me, { eyes, variant, pace } = p;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  let sky = null, fall = 0;
  try {
    p.eyes = 'up';
    p.pace = 0;
    me.steady = true;
    await wait(650, g);
    sky = cloud(me, { w: 13, h: 6, colors: SMALL_CLOUD, churn: 0.4, at: () => ({ x: me.x, y: (me.bbox?.t ?? me.y - (me.shape.bh + me.shape.leg) * me.s) - 4 * me.s }),
      drizzle: () => FALLING.map((at, i) => ({ at, k: fall - 0.8 * i })) });
    sky.alpha = 0;
    await animate(1200, g, t => { sky.alpha = easeInOut(t); });
    Object.assign(p, { variant: 'bliss', eyes: 'closed' });
    me.rotAround = 'feet';
    await animate(5600, g, t => {
      fall = (0.8 * (FALLING.length - 1) + 1) * t;
      me.rot = rot + 0.035 * Math.sin(t * 4 * Math.PI) * Math.sin(t * Math.PI);
    });
    await animate(1450, g, t => { sky.alpha = 1 - easeInOut(t); });
  } finally {
    if (sky) props.delete(sky);
    Object.assign(p, { eyes, variant, pace });
    Object.assign(me, { rot, rotAround, steady, target });
  }
}

export default {
  label: 'Loves rain',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    // Nugget comes to keep it warm now and then (less often, or never, as the screen's pace for
    // getting together says); asked to (the preview's test button), whenever it's about.
    const due = !me.idle || clockNow() - (me.rainyAt ?? -Infinity) > AGAIN * gatherings().wait;
    const dragon = due && chance(me.idle ? 0.6 : 1) && cast.find(o => o.design.id === 'baby-dragon' && free(me, o));
    if (dragon && hooks.playWith?.(me, [dragon], ([gS, gD]) => rainyDay(gS, gD))) { me.rainyAt = clockNow(); return; }   // together from here
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q) return;
    const sky = await gather(g, q.y);
    try {
      await bask(g, 3600);
      me.pose.variant = null;
      await clearUp(g, sky);
      // All shiny: it glistens, and a happy wiggle.
      me.pose.eyes = 'center';
      if (me.bbox) for (let k = 0; k < 3; k++) fx.star(me.x + rand(-1, 1) * fitted(6, me.shape.bw, 13, 18) * me.s, me.bbox.t + rand(3, 9) * fitted(1, me.shape.bh, 13, 23) * me.s, 450);
      pulse(me, 'stretch');
      await wait(400, g);
    } finally {
      props.delete(sky);
      me.rot = 0;
      Object.assign(me.pose, { variant: null, eyes: 'center' });
    }
  },
};
