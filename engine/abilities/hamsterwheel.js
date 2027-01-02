// Running in its wheel, like any hamster: a pastel exercise wheel builds up where it stands, it hops
// in and runs, side-on, faster and faster, the wheel's spokes spinning, then slows down, sits there
// puffing happily and hops out, and the wheel folds away. Now and then the wheel runs away with it:
// it's carried up the back, over the top and round, and tumbles down at the bottom, dizzy.

import { clockNow } from '../clock.js';
import { env, clamp, rand, chance, tick, wait, animate, easeInOut } from '../core.js';
import { setShape, pulse, spotPoint } from '../companion.js';
import { travelTo, hopTo, baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { linePx } from '../pixels.js';
import * as fx from '../particles.js';
import { dizzy } from './ballroll.js';

const RING = '#7FD3C3', TRACK = '#5DB8A7', SPOKE = '#B5ECE1', HUB = '#F2A3C0', STAND = '#C3AEE0';
const LIFT = 2;                  // how far its rim stays off the ground, its pixels
const TOP = 34;                  // its running speed, its pixels per second
const STEP = 2.2;                // its pixels per step

// The wheel's radius: room for it to run in the bottom half, and for all of a wide one.
const radiusOf = me => Math.max(me.shapes.side.bh + me.shapes.side.leg + 1, Math.ceil(me.shapes.side.bw * 0.75));

// The wheel standing on `ledge` at x, seen side-on: a ring with a darker running track inside, six
// spokes that turn with w.angle, a pink hub, and an A-shaped stand. It builds up from the ground
// (w.shown, 0 to 1). Drawn behind the hamster.
function wheelOf(me, ledge, x) {
  const R = radiusOf(me), q = ledge.geom(), mid = R + LIFT;
  const w = { kind: 'wheel', owner: me, ledge, dx: x - q.x1, x, y: q.y, s: me.s, R, angle: 0, shown: 0 };
  const stand = [-1, 1].flatMap(k => linePx(0, 0, k * Math.round(R * 0.55), mid - 1, STAND));
  w.draw = () => {
    const ctx = env.ctx, s = w.s, cx = Math.round(w.x), cy = Math.round(w.y) - mid * s, upTo = (2 * R + LIFT) * w.shown;
    const cell = (c, r, color) => {
      if (mid - r - 0.5 > upTo) return;                    // not built up that high yet
      ctx.fillStyle = color; ctx.fillRect(cx + c * s, cy + r * s, s, s);
    };
    for (const [c, r, color] of stand) cell(c, r, color);
    for (let r = -R; r < R; r++) for (let c = -R; c < R; c++) {
      const x = c + 0.5, y = r + 0.5, d = Math.hypot(x, y);
      if (d > R) continue;
      let color = d > R - 1 ? RING : d > R - 2 ? TRACK : d < 1.5 ? HUB : null;
      if (!color) for (let k = 0; k < 6; k++) {
        const a = w.angle + k * Math.PI / 3;
        if (Math.abs(x * Math.sin(a) - y * Math.cos(a)) < 0.5 && x * Math.cos(a) + y * Math.sin(a) > 0) { color = SPOKE; break; }
      }
      if (color) cell(c, r, color);
    }
  };
  props.add(w);
  return w;
}

export default {
  label: 'Hamster wheel',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, a = me.anchor, base = a && baseOf(a), q = base?.geom();
    if (!q) return;
    const R = radiusOf(me), half = (R + 3) * s;
    if (q.x2 - q.x1 < 2 * half) return;                      // no room for it here
    standHere(me);
    const x = clamp(me.x, q.x1 + half, q.x2 - half);
    if (Math.abs(x - me.x) > 1) await travelTo({ ledge: base, dx: x - q.x1, rest: 'stand' }, g, 'walk');
    const wheel = wheelOf(me, base, me.x), dir = chance(0.5) ? 1 : -1, runaway = chance(0.3);
    const track = () => ({ x: wheel.x, y: wheel.y - (LIFT + 2) * s });   // its feet on the bottom of the track
    me.moving = true;
    try {
      // Up it goes, and in.
      p.eyes = 'up';
      fx.puff(me.x, me.y - R * s, s);
      await animate(450, g, t => { wheel.shown = t; });
      await wait(200, g);
      await hopTo(track, g);
      setShape(me, 'side', 'side', dir);
      await wait(220, g);
      // Running: up to speed, on and on, the wheel turning under it.
      Object.assign(p, { legs: 'walk', stride: 0, eyes: 'center' });
      let speed = 0, last = clockNow();
      const t0 = last, runFor = rand(2800, 4000) + (runaway ? 600 : 0);
      for (;;) {
        await tick(g);
        const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000), el = now - t0;
        last = now;
        const goal = el < runFor - (runaway ? 600 : 0) ? TOP : runaway ? TOP * 2 : 0;
        speed += clamp(goal - speed, -40 * dt, 40 * dt);
        p.stride += speed * dt / STEP;
        wheel.angle += dir * speed * dt / (R - 2);
        const pt = track();
        me.x = pt.x; me.y = pt.y;
        me.bob = -Math.round(Math.abs(Math.sin(p.stride)) * 0.6 * s);
        if (el > runFor && (runaway || speed < 1)) break;
      }
      me.bob = 0;
      if (runaway) {
        // Too fast: up the back of the wheel, over the top and round, legs going, and down in a heap.
        const ri = (R - 2) * s, spin0 = wheel.angle;
        p.eyes = 'wide';
        me.rotAround = 'feet';
        await animate(1100, g, t => {
          const phi = dir * 2 * Math.PI * easeInOut(t), cx = wheel.x, cy = wheel.y - (R + LIFT) * s;
          me.x = cx - ri * Math.sin(phi); me.y = cy + ri * Math.cos(phi); me.rot = phi;
          wheel.angle = spin0 + phi * 1.15;
          p.stride += 0.5;
        });
        me.rot = 0;
        const pt = track();
        me.x = pt.x; me.y = pt.y;
        Object.assign(p, { legs: 'stand', stride: 0 });
        pulse(me, 'sideSquash');
        fx.burst(me.x, me.y, s, ['#E9E2D8', '#D8CFC2'], 5, 5, 0, 300);
        const a1 = wheel.angle;
        await Promise.all([dizzy(g, 1000), animate(900, g, t => { wheel.angle = a1 + dir * 0.6 * Math.sin(t * Math.PI / 2); })]);
      } else {
        // Puffing, pleased with itself.
        Object.assign(p, { legs: 'stand', stride: 0 });
        setShape(me, 'normal', 'front');
        p.eyes = 'closed';
        for (let k = 0; k < 3; k++) {
          const m = me.y - 6 * s;
          fx.emit({ kind: 'square', x: me.x + (k % 2 ? 2 : -2) * s, y: m, vx: (k % 2 ? 4 : -4) * s, vy: -6 * s, life: 380, size: 0.5, color: '#FFFFFF', fade: 0.8 });
          pulse(me, 'squash');
          await wait(330, g);
        }
        await wait(300, g);
        p.eyes = 'center';
      }
      // Out, and the wheel folds away.
      setShape(me, 'normal', 'front');
      await hopTo(() => (me.anchor && spotPoint(me, me.anchor)) || track(), g);
      await wait(200, g);
      await animate(350, g, t => { wheel.shown = 1 - t; });
      fx.puff(wheel.x, wheel.y - 3 * s, s);
    } finally {
      props.delete(wheel);
      me.moving = false; me.rot = 0; me.bob = 0; me.rotAround = 'feet';
      Object.assign(p, { legs: 'stand', stride: 0 });
    }
  },
};
