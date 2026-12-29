// How does an alien from Lisp work out four times three times two times one? It asks a smaller
// alien. That one hops out from behind it onto its head, needs to know three times two times one, and
// asks a smaller one still, and so on up the stack, until the tiniest of them simply knows: one.
// Then they hop back down behind each other, one by one, each handing its answer to the one it came
// from, and the big one holds up the result: 24!
//
// With little room over its head it starts with a smaller number. The small ones are only drawings
// of it (drawCopy in superposition.js), in whatever it's wearing.

import { env, wait, animate, lerp, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { drawPill } from './badge.js';
import { confetti } from './confetti.js';
import { drawCopy } from './superposition.js';

const SIZES = [1, 0.75, 0.5, 0.3];     // each next to the first
const HEAD = 3.5;                      // where its head is, from its middle toward where it looks (its pixels)
const GOLD = ['#D9A92E', '#F0CE68', '#FFF5CC'];

// The stack for a companion at scale s0: itself first, everyone standing on the head of the one before,
// looking the other way. As many as fit under the top of the screen, and at least two.
function stackOf(me) {
  const tall = me.shapes.normal.bh + me.shapes.normal.leg, list = [];
  let x = me.x, y = me.y, face = me.face;
  for (const k of SIZES) {
    const s = Math.max(1, Math.round(me.s * k));
    if (list.length > 1 && y - (tall + 6) * s < 0) break;
    list.push({ x, y, s, face, top: y - tall * s, shown: list.length === 0, behind: false, number: null, pop: 0, gold: false, eyes: 'center' });
    x += face * HEAD * s; y -= tall * s; face = -face;
  }
  return list;
}

export default {
  label: 'Small copies',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(220, g);
    const stack = stackOf(me), n = stack.length;
    const copies = (now, behind) => stack.forEach((c, k) => {
      if (k && c.shown && c.behind === behind) {
        drawCopy(me, now, { x: c.x, y: c.y, s: c.s, pose: { armR: 'up', eyes: c.eyes, legs: 'stand', variant: null, sit: false }, shape: { ...me.shapes.normal, view: 'front', face: c.face } });
      }
    });
    const pills = () => stack.forEach(c => {
      if (c.number == null) return;
      const u = Math.max(1, Math.round(me.s * 0.5));
      drawPill(env.ctx, { x: c.x - c.face * (8.5 * c.s + 5 * u), y: c.y - 5 * c.s, u, k: c.pop, text: String(c.number),
        color: c.gold ? GOLD[0] : me.look.color('@F', 0, 0, 0), ink: '#FFFFFF' });
    });
    const scene = { kind: 'callstack', owner: me, draw: now => copies(now, true), drawFront(now) { copies(now, false); pills(); } };
    props.add(scene);
    const say = async (c, number, gold = false) => {
      Object.assign(c, { number, gold });
      await animate(170, g, t => { c.pop = t < 0.7 ? 1.25 * easeOut(t / 0.7) : lerp(1.25, 1, (t - 0.7) / 0.3); });
    };
    // From behind the one before it up onto its head (t: 0 behind it, 1 up there).
    const climb = (k, t) => {
      const c = stack[k], under = stack[k - 1], home = under.top, rise = 6 * c.s;
      c.y = lerp(under.y, home, t) - 4 * rise * t * (1 - t);
      c.behind = t < 0.62;
    };
    try {
      p.eyes = 'up';
      await say(stack[0], n);
      for (let k = 1; k < n; k++) {
        stack[k].shown = true;
        await animate(330, g, t => climb(k, t));
        stack[k].eyes = k < n - 1 ? 'up' : 'center';
        await say(stack[k], n - k);
        await wait(110, g);
      }
      // The smallest one knows this.
      const tiny = stack[n - 1];
      tiny.eyes = 'wide';
      fx.star(tiny.x, tiny.top - 2 * tiny.s, 420);
      await wait(520, g);
      let answer = 1;
      for (let k = n - 1; k >= 1; k--) {
        const c = stack[k], under = stack[k - 1];
        c.number = null;
        if (k > 1) under.eyes = 'center'; else p.eyes = 'center';
        await animate(260, g, t => climb(k, 1 - t));
        c.shown = false;
        answer *= n - k + 1;
        await say(under, answer, k === 1);
        await wait(k === 1 ? 60 : 170, g);
      }
      // There it is.
      p.eyes = 'closed';
      p.armR = 'up';
      pulse(me, 'stretch');
      confetti(me.x, stack[0].top, me.s, 16, [...GOLD, me.look.color('@G', 0, 0, 0), me.look.color('@F', 0, 0, 0)]);
      await wait(1100, g);
      await animate(160, g, t => { stack[0].pop = 1 - t; });
    } finally {
      props.delete(scene);
      Object.assign(p, { eyes: 'center', armR: 'side' });
    }
    await wait(240, g);
  },
};
