// Melting a little in a warm spot (the Snowman): the sun comes out right over him, warm and bright.
// He looks up, a drop runs off him, and he starts to droop, lower and wider (his "melt1" and
// "melt2" looks), his twigs sagging, drops dripping into a puddle that spreads round his base. He
// notices (eyes wide), the sun goes in again, and he pats himself back together with his twigs, a
// pat at a time, each one packing him back up a little, while the puddle dries away; then he's his
// old self again, and pleased with it.

import { env, wait, animate, rand, lerp, easeOut } from '../core.js';
import { setShape, snapShape, handPoint } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { lookAround } from '../acts.js';
import { designOf } from './weapons.js';
import { isSnowy } from './insnow.js';
import { sweat } from './scared.js';
import { sprinkle } from './snowfall.js';

const SUN = ['#FFE680', '#FFD23F', '#F5B82E'];
const WATER = ['#BFE6FA', '#9FD3F2', '#E3F5FF'];
const RAYS = 8;

// The sun, just over its head, and its warm light falling on it; `alpha` fades both.
function sunProp(me) {
  const k = { kind: 'sun', owner: me, alpha: 0 };
  k.drawFront = now => {
    const s = me.s, ctx = env.ctx, X = Math.round(me.x + 7 * s), Y = Math.round(me.y - 31 * s), feet = Math.round(me.y);
    if (k.alpha <= 0) return;
    // The light: a soft warm beam widening down onto it.
    ctx.globalAlpha = 0.16 * k.alpha;
    ctx.fillStyle = '#FFF0A8';
    for (let y = Y + 4 * s; y < feet; y += s) {
      const half = Math.round((4 + (y - Y) / s * 0.28) * s);
      ctx.fillRect(X - half, y, 2 * half, s);
    }
    // The sun, its rays turning slowly.
    ctx.globalAlpha = k.alpha;
    for (let r = -3; r < 3; r++) for (let c = -3; c < 3; c++) {
      const d = Math.hypot(c + 0.5, r + 0.5);
      if (d > 3) continue;
      ctx.fillStyle = d < 1.6 ? SUN[0] : d < 2.5 ? SUN[1] : SUN[2];
      ctx.fillRect(X + c * s, Y + r * s, s, s);
    }
    ctx.fillStyle = SUN[1];
    for (let i = 0; i < RAYS; i++) {
      const a = i * 2 * Math.PI / RAYS + now / 2400, out = 4.6 + (i % 2) * 0.6;
      ctx.fillRect(X + Math.floor(Math.cos(a) * out) * s, Y + Math.floor(Math.sin(a) * out) * s, s, s);
    }
    ctx.globalAlpha = 1;
  };
  props.add(k);
  return k;
}

// The puddle round its base, `w` of its pixels wide (behind it, so it shows either side).
function puddleProp(me) {
  const k = { kind: 'puddle', owner: me, w: 0, x: me.x, y: me.y };
  k.draw = () => {
    const s = me.s, ctx = env.ctx, half = Math.round(k.w / 2);
    if (half < 1) return;
    for (let c = -half; c < half; c++) {
      ctx.fillStyle = c === -half || c === half - 1 ? WATER[1] : (c + 40) % 7 === 2 ? WATER[2] : WATER[0];
      ctx.fillRect(Math.round(k.x) + c * s, Math.round(k.y) - s, s, s);
    }
  };
  props.add(k);
  return k;
}

// A drop running off its side, down into the puddle.
function drip(me) {
  const s = me.s, side = Math.random() < 0.5 ? -1 : 1, half = (me.shape.bw / 2 - 1) * s;
  fx.emit({ kind: 'square', x: me.x + side * rand(half * 0.6, half), y: me.y - rand(3, 8) * s, vy: 4 * s, g: 120 * s, life: 420, size: 0.5, color: WATER[0], fade: 1 });
}

// Into one of its looks (null: itself), at that look's own size at once.
function lookAs(me, name) {
  const art = name ? designOf(me).body.variants[name].art : designOf(me).body.art;
  me.pose.variant = name;
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: me.face };
  snapShape(me);
}

export default {
  label: 'Melts a little in the sun',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, rest = designOf(me).body.arms?.rest ?? 0;
    if (!designOf(me).body.variants?.melt2) return;
    if (me.idle && isSnowy(me)) return lookAround(g);        // (no sun comes out over him while there is snow)
    setShape(me, 'normal', 'front');
    snapShape(me);
    const sun = sunProp(me), puddle = puddleProp(me), wide = designOf(me).body.art[0].length;
    const droop = k => { p.armL = p.armR = rest * k; };
    try {
      // The sun comes out, and it's warm.
      await animate(600, g, t => { sun.alpha = t; });
      p.eyes = 'up';
      await wait(700, g);
      sweat(me);
      await wait(500, g);
      // He droops, dripping into a spreading puddle.
      lookAs(me, 'melt1'); droop(0.7);
      await animate(1200, g, t => { puddle.w = lerp(wide - 2, wide + 4, easeOut(t)); if (Math.random() < 0.05) drip(me); });
      lookAs(me, 'melt2'); droop(0.4);
      p.eyes = 'down';
      await animate(1200, g, t => { puddle.w = lerp(wide + 4, wide + 10, easeOut(t)); if (Math.random() < 0.06) drip(me); });
      // Oh no.
      p.eyes = 'wide';
      sweat(me);
      await wait(600, g);
      // The sun goes in, and he pats himself back together.
      await animate(500, g, t => { sun.alpha = 1 - t; });
      p.armsFront = true;
      p.eyes = 'down';
      for (const [k, look] of [[0, 'melt1'], [1, null], [2, null]]) {
        await animate(300, g, t => { p.armL = p.armR = lerp(0.5, -0.35, Math.sin(Math.PI * t)); });
        for (const hand of ['L', 'R']) { const q = handPoint(me, hand); sprinkle(me, q.x, q.y, 2, 0.6); }
        if (look !== p.variant) lookAs(me, look);
        if (k === 1) { setShape(me, 'stretch', 'front'); snapShape(me); setShape(me, 'normal', 'front'); }
        puddle.w = Math.max(0, puddle.w - 5);
      }
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'closed' });
      await animate(400, g, t => { puddle.w = lerp(puddle.w, 0, t); });
      fx.star(me.x + 6 * s, me.y - 18 * s, 450);
      await wait(500, g);
    } finally {
      props.delete(sun); props.delete(puddle);
      Object.assign(p, { variant: null, armsFront: false, armL: 'side', armR: 'side', eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  },
};
