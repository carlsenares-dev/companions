// A pinwheel pops up out of the ground. So many arms, all turning: a giant, if a small one. Don Quixote lowers his lance and charges. The tip
// sinks, as ever, sticks in the ground, and the lance lifts him up and over the giant, legs going, and sets him down behind it. Won,
// clearly. The pinwheel turns on.

import { animate, clamp, clockNow, easeInOut, easeOut, env, isCurrent, lerp, wait } from '../core.js';
import { baseOf, pulse, setShape, snapShape, standHere } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { LEVEL, LONG, couch, hasBasin, roomAlong, shoulder, turned } from './quixoteparts.js';

const RUN = 9, FIST = { x: 1.3, y: 6.3 }, OUT = 1.4;      // how far he runs at least, and where his fist is with the arm that far out (his pixels)
const STICKS = Math.PI - Math.acos(FIST.y / LONG);        // the lance, when its tip is in the ground and he is on it
const TIP = FIST.x + LONG * Math.sin(STICKS), OVER = 17;  // how far ahead of him that tip is, and how far beyond it he comes down
const NEEDS = RUN + TIP + OVER, MOST = NEEDS + 12;
const WHEEL = 5;                                          // where the giant stands, beyond the tip
const HOP = 4;                                            // how much higher than the lance takes him
const STEM = 7;                                           // how high its middle is
const ARMS = [['#F2609C', '#C53B78'], ['#FF9A3D', '#DB6F1C'], ['#FFD23F', '#E0A21E'], ['#3FC08A', '#23906A'], ['#4BA3F2', '#2E78C8'], ['#9672EA', '#6C4BC4']].map(([a, b]) => ['.A.', 'AAb', 'AAb', '.Ab', '.b.']
  .flatMap((row, r) => [...row].flatMap((c, i) => (c === '.' ? [] : [[i - 1.5, r - 5.5, c === 'A' ? a : b]]))));
const HUB = [[-0.5, -0.5, '#FFF3C4']];

// The pinwheel, its foot at foot() on screen. up: how far it is out of the ground.
function wheelProp(me, foot, dir) {
  const o = { kind: 'pinwheel', owner: me, s: me.s, up: 0, turn: 0, speed: 0.004, since: clockNow(), draw(now) {
    const { ctx } = env, q = foot(), s = o.s, at = clockNow(), top = q.y + ((1 - o.up) * (STEM + 6) - STEM) * s;
    o.turn += dir * o.speed * (at - o.since); o.since = at;
    ctx.save();
    ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, q.y + 1e5); ctx.clip();
    ctx.fillStyle = '#B5793F';
    ctx.fillRect(Math.round(q.x - s / 2), Math.round(top), s, Math.round(q.y) - Math.round(top));
    ARMS.forEach((px, i) => turned(ctx, px, q.x, top, s, o.turn + i * Math.PI / 3, now));
    turned(ctx, HUB, q.x, top, s, 0, now);
    ctx.restore();
  } };
  props.add(o);
  return o;
}

// The way he goes there and how far back he has to go first, or null: no room for it here.
function field(me) {
  if (me.anchor?.rest !== 'stand') return null;
  for (const dir of [me.face || 1, -(me.face || 1)]) {
    const ahead = roomAlong(me, dir, MOST), back = Math.max(0, NEEDS - ahead);
    if (!back || roomAlong(me, -dir, back) >= back) return { dir, back, run: RUN + Math.max(0, ahead - NEEDS) };
  }
  return null;
}

export default {
  label: 'A small giant',
  size: 'medium',
  room: me => !!field(me),
  needs: { floor: NEEDS + 30 },
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, way = field(me);
    if (!way) return;
    standHere(me);
    const { dir, back, run } = way, look = dir > 0 ? 'right' : 'left', base = baseOf(me.anchor), x1 = base.geom().x1, dx0 = me.x - x1;
    // He goes along what he stands on, and so does all of this.
    const at = (k, up = 0) => { const q = base.geom(); me.x = (q ? q.x1 : x1) + dx0 + dir * k * s; if (q) me.y = q.y; me.jump = up * s; };
    const tip = run - back + TIP, foot = () => { const q = base.geom(); return { x: (q?.x1 ?? x1) + dx0 + dir * (tip + WHEEL) * s, y: q?.y ?? me.y }; };
    const wheel = wheelProp(me, foot, dir);
    try {
      p.eyes = look;
      await animate(420, g, t => { wheel.up = easeOut(t); });
      wheel.up = 1;
      await wait(200, g);
      // A giant!
      p.eyes = 'wide';
      pulse(me, 'stretch');
      await wait(420, g);
      setShape(me, 'side', 'side', dir);
      p.eyes = look;
      me.moving = true;
      if (back) {
        p.legs = 'walk';
        await animate(200 + back * 26, g, t => { at(-back * t); p.stride = -back * t / 1.7; couch(me, LEVEL - 0.5, 0.5); });
        p.legs = 'stand'; p.stride = 0;
      }
      await animate(320, g, t => { at(-back); couch(me, lerp(1.07, LEVEL - 0.1, easeInOut(t)), OUT * t); me.rot = -dir * 0.1 * t; });
      await animate(160, g, () => at(-back));
      // Charge! The lance is too long for that, and sinks.
      p.legs = 'walk';
      await animate(260 + run * 22, g, t => {
        const k = t * t * (1.6 - 0.6 * t);
        at(-back + run * k);
        p.stride = run * k / 1.7;
        me.rot = -dir * 0.1 * (1 - t);
        couch(me, lerp(LEVEL - 0.1, STICKS, clamp(t * 1.6 - 0.6, 0, 1) ** 2), OUT);
      });
      at(run - back); me.rot = 0;
      fx.burst(me.x + dir * TIP * s, me.y, s, ['#EDE7DF', '#D8CFC2'], 6, 6, 16, 320);
      // And up it takes him, over its tip, and he hops on from there (HOP), or he would land in the giant.
      p.legs = 'kick'; p.eyes = 'wide';
      const OFF = 3.62, high = a => -LONG * Math.cos(a) - FIST.y, far = a => tip - FIST.x - LONG * Math.sin(a);
      wheel.speed = 0.02;
      await animate(980, g, t => {
        const a = lerp(STICKS, OFF, t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2 * 0.8 - 0.1 * (1 - t));
        couch(me, a, OUT);
        at(far(a), Math.max(0, high(a)) + HOP * easeInOut(t));
      });
      // Off he comes, and the lance after him.
      const h = high(OFF) + HOP, k0 = far(OFF);
      await animate(330, g, t => { at(lerp(k0, tip + OVER, t), h * (1 - t * t)); couch(me, lerp(OFF, 2 * Math.PI - 0.1, easeOut(t)), OUT); });
      at(tip + OVER);
      wheel.speed = 0.009;
      p.legs = 'stand';
      shoulder(me);
      setShape(me, 'normal', 'front'); snapShape(me);
      pulse(me, 'squash');
      fx.puff(me.x, me.y, s);
      // (He stands there from now on, wherever that goes.)
      if (!me.anchor || baseOf(me.anchor) !== base) return;
      me.anchor = { ...me.anchor, dx: me.x - (base.geom()?.x1 ?? x1) };
      me.moving = false; me.jump = 0;
      const drops = hasBasin(me);
      for (let i = 1; drops && i <= 2; i++) { p.hatDrop = i; await wait(50, g); }
      await wait(380, g);
      for (let i = 1; drops && i >= 0; i--) { p.hatDrop = i; await wait(60, g); }
      // Won.
      p.eyes = 'closed'; p.armR = 'up';
      await wait(720, g);
      p.armR = 'side';
      wheel.speed = 0.005;
      p.eyes = dir > 0 ? 'left' : 'right';
      await wait(420, g);
      p.eyes = 'center';
      await animate(480, g, t => { wheel.up = 1 - t * t; });
      props.delete(wheel);
      await wait(200, g);
    } finally {
      props.delete(wheel);
      me.moving = false; me.jump = 0;
      p.hatDrop = 0;
      shoulder(me);
      const q = base.geom();
      if (isCurrent(g)) {
        Object.assign(p, { legs: 'stand', stride: 0, eyes: 'center' });
        me.rot = 0;
        setShape(me, 'normal', 'front');
        if (q && me.anchor && baseOf(me.anchor) === base) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
      }
    }
  },
};
