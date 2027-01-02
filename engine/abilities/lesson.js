// Doing a lesson (Duo): a lesson's progress bar pops up over its head, and Duo works through it,
// thinking a moment over each answer. Right, the bar grows a step with a green check; now and then
// it's wrong, a red cross, and it winces and tries again. With the bar full it shines gold: lesson
// complete! Duo throws its wings up and hops for joy in a burst of confetti.

import { env, wait, animate, chance, clamp, lerp, easeOut } from '../core.js';
import { setShape, pulse, aboveHead, heightOf } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { standHere, happyHop } from '../acts.js';
import { CHECK } from './quickfix.js';
import { confetti } from './confetti.js';
import { pop } from './streak.js';

const STEPS = 5;                     // answers in a lesson
const W = 20, H = 4;                 // the bar's size, in its pixels
const TRACK = '#E5E5E5', FILL = '#58CC02', SHINE = '#89E219', GOLD = '#FFC800', GOLD_SHINE = '#FFE88A';
const RIGHT = CHECK.map(([c, r]) => [c, r, '#58CC02']);
const WRONG = [[-2, -2], [2, -2], [-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1], [-2, 2], [2, 2]].map(([c, r]) => [c, r, '#FF4B4B']);

// Where the bar is (its left end, its top) over its head, or as high as there is room for.
function barAt(me, u) {
  const head = aboveHead(me) || { x: me.x, y: me.y - heightOf(me) };
  return { x: head.x - (W / 2) * u, y: Math.max(head.y - (H + 3) * u, 2 * u) };
}

// The progress bar, drawn in front of everyone: `done` how far along (0..1), `k` its size (it
// pops in and out), gold once complete.
function barProp(me) {
  const b = { kind: 'lesson', owner: me, done: 0, k: 0, gold: false };
  b.drawFront = () => {
    if (b.k <= 0 || me.alpha <= 0) return;
    const ctx = env.ctx, u = Math.max(1, Math.round(me.s * 0.5)), at = barAt(me, u);
    ctx.save();
    ctx.translate(Math.round(at.x + (W / 2) * u), Math.round(at.y + (H / 2) * u));
    ctx.scale(b.k, b.k);
    // A bar with round ends: its rows, each a little shorter at the top and bottom.
    const bar = (w, fill, shine) => {
      if (w <= 0) return;
      for (let r = 0; r < H; r++) {
        const inset = r === 0 || r === H - 1 ? 1 : 0, len = Math.max(0, Math.round(w) - 2 * inset);
        ctx.fillStyle = r === 1 && shine ? shine : fill;
        ctx.fillRect((-W / 2 + inset) * u, (-H / 2 + r) * u, len * u, u);
      }
    };
    bar(W, TRACK);
    bar(Math.max(b.done > 0 ? 3 : 0, b.done * W), b.gold ? GOLD : FILL, b.gold ? GOLD_SHINE : SHINE);
    ctx.restore();
  };
  props.add(b);
  return b;
}

// A mark (a check or a cross) popping up over the bar's end and fading.
function mark(me, b, art) {
  const u = Math.max(1, Math.round(me.s * 0.5)), at = barAt(me, u);
  fx.emit({ kind: 'sprite', art, x: at.x + clamp(b.done * W, 3, W - 3) * u, y: at.y - 4 * u, vy: -3 * me.s, life: 700, scale: u, fade: 1 });
}

export default {
  label: 'Does lesson',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    p.eyes = 'up';
    const b = barProp(me);
    try {
      await animate(260, g, t => { b.k = pop(t); });
      let right = 0, wrong = 0;
      while (right < STEPS) {
        // It thinks a moment, then answers.
        p.eyes = chance(0.5) ? 'left' : 'right';
        await wait(500 + 300 * Math.random(), g);
        p.eyes = 'up';
        if (right > 0 && wrong < 1 && chance(0.3)) {
          wrong++;
          mark(me, b, WRONG);
          Object.assign(p, { variant: 'sad', eyes: 'down' });
          pulse(me, 'squash');
          await wait(650, g);
          p.variant = null;
          continue;
        }
        right++;
        mark(me, b, RIGHT);
        const from = b.done;
        pulse(me, 'stretch');
        await animate(220, g, t => { b.done = lerp(from, right / STEPS, easeOut(t)); });
      }
      // Lesson complete: the bar shines gold, and up go its wings.
      b.gold = true;
      const u = Math.max(1, Math.round(s * 0.5)), at = barAt(me, u);
      for (let k = 0; k < 4; k++) fx.star(at.x + (k + 0.5) * (W / 4) * u, at.y + (H / 2) * u, 500);
      Object.assign(p, { variant: 'joy', eyes: 'center', armL: 'up', armR: 'up' });
      confetti(me.x, me.y - 9 * s, s, 22);
      await happyHop(g, 2);
      await wait(600, g);
      Object.assign(p, { variant: null, armL: 'side', armR: 'side' });
      await animate(220, g, t => { b.k = 1 - t; });
    } finally {
      props.delete(b);
      Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side' });
    }
  },
};
