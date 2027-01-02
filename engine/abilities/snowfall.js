// Snow falling gently around it now and then (the Snowman): flakes start drifting down around him,
// he looks up and holds out a twig hand, one flake floats down right onto the tip of his carrot
// nose (he watches it come all the way down), and he does a happy little wiggle in the snow.
//
// flurries() (flakes drifting down around it for a while), snowBits() (the snow it's made of, in
// its skin) and sprinkle() (a few bits of that snow flying off) are for its other moves too: the
// snow settling on it as it sleeps (snowdrift.js), rolling up, sledding, melting.

import { clockNow } from '../clock.js';
import { may, env, wait, animate, rand, pick, clamp } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';

export const FLAKES = ['#FFFFFF', '#EEF4FC', '#DCE8F6'];
const CORE = '#BFD3EC';          // a big flake's middle, so it shows on light things too
const FALL = 6;                  // how fast a flake drifts down, its pixels per second

// The snow it's made of, in its skin: its highlight, the snow, and the snow in shade.
export const snowBits = me => ['@L', '@W', '@w'].map(t => me.look.color(t, 0, 0, clockNow()));

// A snowflake with its middle at (x, y): a dot, or a little cross with a bluish middle (big).
export function flake(ctx, x, y, s, big, color, { unit = Math.max(1, Math.round(s * (big ? 0.4 : 0.5))), center = CORE } = {}) {
  const u = unit, X = Math.round(x - u / 2), Y = Math.round(y - u / 2);
  ctx.fillStyle = color;
  if (!big) { ctx.fillRect(X, Y, u, u); return; }
  ctx.fillRect(X - u, Y, 3 * u, u); ctx.fillRect(X, Y - u, u, 3 * u);
  ctx.fillStyle = center;
  ctx.fillRect(X, Y, u, u);
}

// A few bits of its snow flying off at (x, y).
export function sprinkle(me, x, y, n = 4, power = 1) {
  const s = me.s, colors = snowBits(me);
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: x + rand(-1.5, 1.5) * s, y, vx: rand(-7, 7) * s * power, vy: -rand(3, 9) * s * power, g: 45 * s,
      life: rand(260, 460), size: rand(0.4, 0.7), color: pick(colors), fade: 1 });
  }
}

// Flakes drifting down around it, over w of its pixels (around its middle) from h above its feet,
// one every `every` ms or so until `until` (clock time; set it to stop them). Each sways a little
// on its way down and melts away as it reaches the ground. The prop goes once its last flake has.
export function flurries(me, { w = 40, h = 36, every = 140, until = Infinity } = {}) {
  const f = { kind: 'flurries', owner: me, until, flakes: [], next: 0 };
  f.drawFront = now => {
    const s = me.s, ctx = env.ctx;
    if (now < f.until && now >= f.next) {
      f.next = now + every * rand(0.6, 1.4);
      f.flakes.push({ x: me.x + rand(-w / 2, w / 2) * s, y: me.y - h * s * rand(0.85, 1), ground: me.y, t0: now,
        vy: FALL * rand(0.8, 1.25) * s, sway: rand(0, 2 * Math.PI), big: Math.random() < 0.35, color: pick(FLAKES) });
    }
    for (let i = f.flakes.length - 1; i >= 0; i--) {
      const k = f.flakes[i], t = (now - k.t0) / 1000, y = k.y + k.vy * t;
      if (y >= k.ground) { f.flakes.splice(i, 1); continue; }
      ctx.globalAlpha = clamp(t * 3, 0, 1) * clamp((k.ground - y) / (3 * s), 0, 1) * 0.95;
      flake(ctx, k.x + Math.sin(t * 1.7 + k.sway) * 1.6 * s, y, s, k.big, k.color);
    }
    ctx.globalAlpha = 1;
    if (now >= f.until && !f.flakes.length) props.delete(f);
  };
  props.add(f);
  return f;
}

// One flake floating down from high above onto point at() over ms, where it stays a moment and melts.
function landingFlake(me, at, ms) {
  const t0 = clockNow(), f = { kind: 'flake', owner: me };
  f.drawFront = now => {
    const t = (now - t0) / ms, s = me.s, p = at();
    if (t > 1.8) { props.delete(f); return; }
    const k = Math.min(1, t), x = p.x + Math.sin(k * 5) * 2 * s * (1 - k), y = p.y - 24 * s * (1 - k) - s;
    env.ctx.globalAlpha = t < 1.4 ? 1 : (1.8 - t) / 0.4;
    flake(env.ctx, x, y, s, true, '#FFFFFF');
    env.ctx.globalAlpha = 1;
  };
  props.add(f);
}

// One flake drifts onto his carrot nose and melts while he squints at it.
async function quiet(g) {
  const me = g.me, p = me.pose, nose = me.design.body.nose;
  standHere(me);
  if (!me.anchor || !nose) return;
  setShape(me, 'normal', 'front');
  const f = { kind: 'flake', owner: me, alpha: 0, high: 12, drawFront() {
    const s = me.s, tip = pointOf(me, nose);
    const x = me.x + Math.round((tip.x - me.x) / s) * s;
    const y = me.y + (Math.round((tip.y - me.y) / s) - 1 - f.high) * s;
    flake(env.ctx, x + s / 2, y + s / 2, s, true, '#598AB5', { unit: s, center: '#386288' });
  } };
  props.add(f);
  try {
    p.eyes = 'up';
    await animate(3200, g, t => {
      f.high = Math.round(12 * (1 - t));
      f.alpha = Math.min(1, t * 4);
      if (t > 0.72) p.eyes = 'down';
    });
    p.eyes = 'closed';
    await wait(1100, g);
    await animate(1300, g, t => { f.alpha = 1 - t; });
  } finally {
    props.delete(f);
    p.eyes = 'center';
  }
}

export default {
  label: 'Enjoys snow',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s, nose = me.design.body.nose;
    setShape(me, 'normal', 'front');
    const snow = flurries(me, { w: 42, h: 27, every: 95 });
    try {
      await wait(800, g);
      p.eyes = 'up';
      await wait(700, g);
      // A twig hand held out, to feel it.
      p.armR = 'hold';
      await wait(800, g);
      // One floats down onto the tip of his nose, and he watches it come all the way.
      if (nose) {
        landingFlake(me, () => pointOf(me, nose), 1400);
        await wait(600, g);
        p.eyes = 'down';
        await wait(1000, g);
        const tip = pointOf(me, nose);
        fx.star(tip.x, tip.y - 2 * s, 520);
        await wait(500, g);
      }
      // A happy little wiggle in the snow.
      p.eyes = 'closed';
      await animate(1000, g, t => { me.rot = 0.06 * Math.sin(t * 6 * Math.PI); });
      me.rot = 0;
      p.armR = 'side';
      p.eyes = 'up';
      await wait(900, g);
    } finally {
      snow.until = Math.min(snow.until, clockNow());
      me.rot = 0;
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
  },
};
