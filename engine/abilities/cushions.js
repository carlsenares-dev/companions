// Sherlock Holmes doesn't go to bed over a case. He heaps up all the cushions there are, sits down on them with his legs crossed
// and his hat over his eyes, and thinks, with his pipe, until morning. (That's what it looks like. The pipe blows a soap
// bubble as he breathes.)

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, easeInOut } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { bowlOf, soap, burst } from './threepipes.js';
import { EMPTY } from './weapons.js';

const HIGH = 6;                  // how high he sits (his pixels)
const BREATH = 3400;             // ms from one breath to the next
// Each cushion: its middle and bottom (his pixels, from the middle of the heap), how wide, its colors.
const HEAP = [
  [-5, 0, 10, ['#B8485A', '#93344A', '#E9A24A']], [5.5, 0, 10, ['#4F7FA8', '#3A6187', '#F0D9A0']], [0.5, -3, 13, ['#E0A93F', '#B9822A', '#B8485A']],
];
// The crossed legs, as wide as he is.
const LEGS = ['..WWWWW..', 'BBWWWWWBB', 'BB.....BB'];

export function heap(me, pads = HEAP, lift = 26) {
  const o = { kind: 'cushions', owner: me, down: pads.map(() => -1), sat: 0, legs: false, alpha: 1 };
  const one = ([c, r, w, [a, b, t]], k) => {
    const s = me.s, ctx = env.ctx, fall = o.down[k];
    if (fall < 0) return;
    const x = Math.round(me.x + (c - w / 2) * s), y = Math.round(me.y + r * s - (1 - fall * fall) * lift * s);
    const rect = (l, u, n, h, color) => { ctx.fillStyle = color; ctx.fillRect(x + l * s, y + u * s, n * s, h * s); };
    rect(1, -4, w - 2, 1, a); rect(0, -3, w, 2, a); rect(1, -1, w - 2, 1, b); rect(w - 2, -3, 2, 2, b);
    // A line of stitches and its tassels.
    for (let i = 2; i < w - 2; i += 3) rect(i, -2, 1, 1, t);
    rect(-1, -3, 1, 1, t); rect(w, -3, 1, 1, t); rect(-1, -1, 1, 1, t); rect(w, -1, 1, 1, t);
  };
  o.draw = () => pads.forEach(one);
  o.drawFront = now => {
    if (!o.legs) return;
    const s = me.s, ctx = env.ctx, y = me.y - me.jump + me.bob;
    LEGS.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') { ctx.fillStyle = me.look.color('@' + ch, 0, 0, now); ctx.fillRect(Math.round(me.x) + (c - 4) * s - Math.floor(s / 2), Math.round(y) + (r - 1) * s, s, s); } }));
  };
  props.add(o);
  return o;
}

export default {
  label: 'Cushion nap',
  sleep: {
    zeds: me => ({ x: me.x + 5 * me.s, y: me.y - me.jump - me.shape.bh * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      if (me.anchor && me.anchor.rest !== 'stand') { me.anchor.rest = 'stand'; p.sit = false; }
      me.rot = 0; setShape(me, 'normal', 'front'); snapShape(me);
      const o = heap(me);
      me.napGear = { o, soap: null, t0: 0, cycle: -1 };
      p.eyes = 'up'; p.grip = EMPTY;
      // Plop, plop, plop, behind him, and up he hops.
      for (let k = 0; k < HEAP.length; k++) {
        await animate(260, g, t => { o.down[k] = t; });
        fx.puff(me.x + HEAP[k][0] * s, me.y + HEAP[k][1] * s, s);
        await wait(70, g);
      }
      p.eyes = 'center'; await wait(160, g);
      Object.assign(p, { armL: 'up', armR: 'up' });
      await animate(340, g, t => { me.jump = lerp(0, HIGH, t) * s + 4 * 5 * s * t * (1 - t); });
      me.jump = HIGH * s;
      Object.assign(p, { armL: 'crossed', armR: 'crossed', legs: 'none', sit: false });
      me.target = { ...me.shapes.normal, leg: 0, view: 'front', face: me.face }; snapShape(me);
      o.legs = true;
      fx.puff(me.x, me.y - (HIGH - 1) * s, s, '#F3E3C0');
      await wait(350, g);
      p.eyes = 'closed'; await wait(300, g);
      p.variant = 'nap';
      await wait(300, g);
      me.napGear.t0 = clockNow();
    },
    sleeping(me, now) {
      const gear = me.napGear;
      if (!gear?.t0) return;
      const s = me.s, n = Math.floor((now - gear.t0) / BREATH), t = ((now - gear.t0) % BREATH) / BREATH, out = 0.5 - 0.5 * Math.cos(t * 2 * Math.PI);
      me.jump = (HIGH + 0.35 * out) * s;
      me.pose.breath = false;
      // The bubble at the bowl of his pipe grows and shrinks with him, and every third one gets away.
      if (n !== gear.cycle) { gear.cycle = n; if (!gear.soap) gear.soap = soap(me); gear.free = null; }
      const b = gear.soap, q = bowlOf(me);
      if (!b) return;
      if (n % 3 === 2 && t > 0.5) {
        gear.free ||= { x: b.x, y: b.y };
        const k = (t - 0.5) * 2;
        b.x = gear.free.x + Math.sin(k * 5) * 1.4 * s; b.y = gear.free.y - 13 * s * k;
        if (k > 0.8) { burst(me, b); gear.soap = null; }
        return;
      }
      b.r = 1.2 + 2.6 * out; b.x = q.x - 0.7 * b.r * s; b.y = q.y - (b.r + 1) * s;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, gear = me.napGear || {}, { o } = gear;
      if (gear.soap) burst(me, gear.soap);
      gear.soap = null; gear.t0 = 0;
      p.variant = 'pipe'; p.eyes = 'wide';
      await wait(360, g);
      p.variant = null;
      if (o) o.legs = false;
      Object.assign(p, { armL: 'up', armR: 'up', legs: 'stand' });
      setShape(me, 'normal', 'front'); snapShape(me);
      const j = me.jump;
      await animate(300, g, t => { me.jump = j * (1 - t * t) + 4 * 2 * s * t * (1 - t); });
      me.jump = 0;
      pulse(me, 'squash');
      Object.assign(p, { armL: 'side', armR: 'side', grip: null });
      me.napGear = null;
      if (o) { const gone = () => props.delete(o); animate(450, g, t => { o.alpha = 1 - easeInOut(t); }).then(gone, gone); }
      await wait(200, g);
    },
    cutShort(me) {
      for (const o of [me.napGear?.o, me.napGear?.soap]) if (o) props.delete(o);
      me.jump = 0; me.pose.variant = null; me.pose.grip = null;
    },
  },
};
