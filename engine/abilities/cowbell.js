// The cow's bell. It swings under her chin with every step as she ambles along, side-on, and dings
// now and then; and when she feels like music she stands and rocks from hoof to hoof to play it,
// ding, dong, gold notes floating up, and ends on a long, happy "Moo!".
//
// Its design draws the looks "bellL" and "bellR" (the bell swung to either side), front and side, and
// "moo" (her mouth open); "bell": [col, row] in its body and side view is where the bell hangs. ding() is for her
// other moves too (over the moon: overthemoon.js).

import { clockNow } from '../clock.js';
import { tick, wait, animate, rand, pick } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { say } from '../speech.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { bobWalk } from './patter.js';
import { bodyPoint } from './snooze.js';

const GOLD = ['#F6C644', '#E0A02C', '#FFE08A'];

// A ding: n gold notes float up off her bell, with a glint on it.
export function ding(me, n = 1) {
  const body = me.design.body, at = me.view === 'side' ? body.side.bell : body.bell, s = me.s;
  if (!at) return;
  const q = bodyPoint(me, at), side = me.view === 'side' ? me.face : pick([-1, 1]);
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'sprite', art: pick(NOTES).map(([c, r]) => [c, r, GOLD[i % 3]]), x: q.x + side * rand(5, 8) * s, y: q.y - 2 * s,
      vx: side * rand(1, 4) * s, vy: -rand(5, 8) * s, life: 950, scale: Math.max(1, Math.round(s * 0.55)) });
  }
  fx.emit({ kind: 'square', x: q.x, y: q.y, life: 220, size: 0.7, color: '#FFFFFF', fade: 0.9 });
}

// Which way the bell hangs for a swing of -1..1.
const swung = k => (k > 0.4 ? 'bellR' : k < -0.4 ? 'bellL' : null);

export default {
  label: 'Rings bell',
  size: 'small',

  async walk(ledge, toX, g, opts) {
    const me = g.me, p = me.pose;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();      // already there
    let done = false, next = clockNow() + rand(300, 700);
    const walk = bobWalk(ledge, toX, g, opts, 0.4).finally(() => { done = true; });
    walk.catch(() => {});
    try {
      while (!done) {
        await tick(g);
        if (done) break;
        p.variant = p.legs === 'walk' ? swung(Math.sin(p.stride || 0)) : null;
        if (clockNow() > next) { next = clockNow() + rand(900, 1500); ding(me); }
      }
    } finally { p.variant = null; }
    return walk;
  },

  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(260, g);
    try {
      // Ding, dong, from hoof to hoof, and a little faster.
      for (let k = 0; k < 7; k++) {
        const side = k % 2 ? -1 : 1;
        ding(me, k === 6 ? 3 : 1);
        await animate(430 - k * 25, g, t => {
          const a = Math.sin(Math.PI * t);
          me.rot = side * 0.07 * a;
          p.variant = swung(-side * a);
          p.eyes = 'closed';
        });
      }
      me.rot = 0;
      await wait(150, g);
      // And Moo!
      Object.assign(p, { variant: 'moo', eyes: 'closed' });
      pulse(me, 'stretch');
      await say(g, 'Moo!', 900);
      p.variant = null; p.eyes = 'center';
      fx.heart(me.x, me.y - (me.shape.bh + me.shape.leg + 2) * s, s);
      await wait(350, g);
    } finally {
      me.rot = 0;
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
