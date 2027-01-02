// Flying as well as a hen can: she crouches, flaps like mad, doesn't quite get off the ground, tries
// again, and then up she goes after all, jerking higher with every beat, losing feathers all the
// way, and comes down in a heap. A small hop is a few quick flaps. (Down she flutters: flutter.js.)
//
// Her design has the wingbeat as looks of her front view: "flap" (wings out) and "flapUp" (wings up).

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, rand, pick, easeInOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { turnTo } from './jump.js';

const BEAT = 120;                           // ms a wingbeat
const DUST = ['#E9E2D8', '#D8CFC2'];

const colorsOf = me => ['C', 's', 'c'].map(k => me.look.color('@' + k, 0, 0, 0));

// A feather she lost at (x, y), rocking down and fading.
export function loseFeather(me, x, y) {
  const s = me.s, [body, light, dark] = colorsOf(me), left = Math.random() < 0.5;
  const art = [[1, 0, light], [0, 1, body], [1, 1, light], [0, 2, body], [1, 2, body], [0, 3, dark]].map(([c, r, t]) => [left ? 1 - c : c, r, t]);
  fx.emit({ kind: 'sprite', art, x, y, vx: rand(-3, 3) * s, vy: rand(4, 7) * s, life: rand(1000, 1500), scale: Math.max(1, Math.round(s * 0.6)), wobble: true, fade: 1 });
}

// A cloud of feathers at once (she's startled, or has come down in a heap).
export function featherPuff(me, n = 5) {
  const s = me.s, colors = colorsOf(me);
  fx.burst(me.x, me.y - me.jump - 6 * s, s, colors, n + 3, 12, 30, 420);
  for (let i = 0; i < n; i++) loseFeather(me, me.x + rand(-7, 7) * s, me.y - me.jump - rand(6, 12) * s);
}

// Her wings now: up and out by turns.
export const beat = (now, ms = BEAT) => ((now % ms) / ms < 0.5 ? 'flapUp' : 'flap');

// Flapping from where she is to read() (a point, read live) over ms, `over` of her pixels above the
// higher end. wild: how much she jerks about (0..1).
async function flapTo(read, g, { over, ms, toScale, wild }) {
  const me = g.me, x0 = me.x, y0 = me.y, s0 = me.s;
  let end = read() || { x: x0, y: y0 }, feather = clockNow() + 120;
  const height = arcHeight(end.y - y0, over * s0);
  me.rotAround = 'center';
  await animate(ms, g, t => {
    const now = clockNow(), k = (now % (2 * BEAT)) / (2 * BEAT);
    end = read() || end;
    me.x = lerp(x0, end.x, wild ? easeInOut(t) : t);
    me.y = lerp(y0, end.y, t);
    // Every beat jerks her up a little, and she sags again before the next one.
    me.jump = Math.max(0, 4 * height * t * (1 - t) + wild * 2.4 * me.s * Math.sin(k * Math.PI * 2) * Math.min(1, t * 6, (1 - t) * 6));
    me.rot = wild * 0.13 * Math.sin(now / 95) * Math.min(1, (1 - t) * 5);
    me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
    me.pose.variant = beat(now);
    if (wild && now > feather) { feather = now + rand(130, 260); loseFeather(me, me.x + rand(-6, 6) * me.s, me.y - me.jump - rand(3, 8) * me.s); }
  });
  Object.assign(me, { x: end.x, y: end.y, jump: 0, rot: 0, rotAround: 'feet' });
}

const reset = me => { me.pose.variant = null; Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' }); };

export default {
  label: 'Wild flapping',
  size: 'medium',
  async hop(target, g, toScale = g.me.s) {
    const me = g.me, s = me.s, end = target();
    if (!end) return false;
    const dist = Math.hypot(end.x - me.x, end.y - me.y);
    turnTo(me, 0);
    pulse(me, 'squash');
    await wait(90, g);
    turnTo(me, 0);
    try { await flapTo(target, g, { over: clamp(dist / s * 0.3, 3, 8), ms: clamp(dist * 1.5, 340, 700), toScale, wild: 0 }); } finally { reset(me); }
    pulse(me, 'squash');
    await wait(100, g);
    return true;
  },
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    turnTo(me, 0);
    p.eyes = end.y < me.y - 8 * s ? 'up' : end.x < me.x ? 'left' : 'right';
    await wait(200, g);
    try {
      // Two goes that don't get her anywhere...
      for (const high of [1.5, 3]) {
        pulse(me, 'squash');
        await wait(130, g);
        turnTo(me, 0);
        await animate(280, g, t => { p.variant = beat(clockNow(), 90); me.jump = high * s * Math.sin(Math.PI * t); });
        p.variant = null; me.jump = 0;
        fx.burst(me.x, me.y - s, s, DUST, 5, 9, 10, 320);
        loseFeather(me, me.x + rand(-5, 5) * s, me.y - rand(4, 8) * s);
      }
      // ...and up after all.
      p.eyes = 'wide';
      pulse(me, 'squash');
      await wait(120, g);
      turnTo(me, 0);
      featherPuff(me, 2);
      end = spotPoint(me, spot) || end;
      const dist = Math.hypot(end.x - me.x, end.y - me.y) / s;
      await flapTo(() => spotPoint(me, spot), g, { over: clamp(dist * 0.12, 5, 14), ms: clamp(dist / 34, 1, 3.4) * (me.hurry ? 650 : 1000), toScale: spotScale(me, spot), wild: 1 });
      // Down in a heap, feathers everywhere, and a shake to put herself in order.
      p.variant = null;
      pulse(me, 'squash');
      p.eyes = 'closed';
      featherPuff(me, 4);
      fx.burst(me.x, me.y, me.s, DUST, 7, 7, 0, 340);
      await wait(260, g);
      await animate(420, g, t => { me.rot = 0.1 * Math.sin(t * Math.PI * 8) * (1 - t); });
    } finally { reset(me); }
    p.eyes = 'center';
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
