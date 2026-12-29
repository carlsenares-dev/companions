// The loose thread at its cuff. Everybody knows not to pull it. It pulls it: just a little... and its
// cuff comes undone, row by row, a heap of wool growing beside it. Then, eyes tight shut, it hauls the
// whole lot back in and knits itself up again, good as new, but for the loose thread.
//
// It needs the looks "undone1" to "undone3" (that many rows of its cuff gone).

import { clockNow } from '../clock.js';
import { may, env, wait, animate, lerp, easeInOut } from '../core.js';
import { setShape, pointOf, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';

const ROWS = 3;

// How a short thread hangs down from its cuff, and curls up on the ground: [across, up], its pixels.
const THREAD = [[6, 11], [7, 11], [8, 10], [8, 9], [9, 8], [9, 7], [8, 6], [8, 5], [9, 4], [9, 3], [10, 2], [11, 1], [12, 1], [13, 2], [12, 3], [11, 3]];

// The wool from its cuff down to a heap behind its heel: `out` rows of it.
function woolProp(me, short = false) {
  const w = { kind: 'wool', owner: me, out: 0, wild: 0, draw(now) {
    if (w.out <= 0) return;
    const ctx = env.ctx, s = me.s, back = -me.face, n = w.out / ROWS, light = me.look.color('@n', 0, 0, now), dark = me.look.color('@u', 0, 0, now);
    const dot = (c, r, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(me.x + c * back * s - (back < 0 ? s : 0)), Math.round(me.y - r * s), s, s); };
    if (short) {
      for (let k = 0; k < Math.round(w.out * THREAD.length); k++) dot(...THREAD[k], k % 3 ? light : dark);
      return;
    }
    const from = [5, 12 - w.out], to = [10, 1 + Math.round(3 * n)];
    // Down it goes in crinkles, as wool does that was a sock a moment ago.
    for (let k = 0; k <= 22; k++) {
      const t = k / 22, wave = Math.round(Math.sin(t * 11 + now * w.wild / 60) * (1 + w.wild * 0.6));
      dot(Math.round(lerp(from[0], to[0], Math.min(1, t * 1.6))) + (t > 0.1 ? wave : 0), Math.round(lerp(from[1], to[1], t)), k % 3 ? light : dark);
    }
    // The heap: loops lying over each other.
    const wide = 1 + Math.round(3 * n), high = 1 + Math.round(3 * n);
    for (let r = 0; r < high; r++) for (let c = -wide + r; c <= wide - r; c++) dot(to[0] + c, r + 1, (c * 2 + r * 3 + 40) % 5 < 2 ? dark : light);
  } };
  props.add(w);
  return w;
}

// It draws a little thread from its cuff, studies it, and winds it back in.
async function quiet(g) {
  const me = g.me, p = me.pose, { eyes } = p, { target } = me;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const wool = woolProp(me, true);
  try {
    p.eyes = me.face > 0 ? 'left' : 'right';
    await wait(900, g);
    await animate(1850, g, t => { wool.out = easeInOut(t); });
    await wait(1700, g);
    await animate(2000, g, t => { wool.out = 1 - easeInOut(t); });
  } finally {
    props.delete(wool);
    p.eyes = eyes;
    me.target = target;
  }
}

export default {
  label: 'Pulls thread',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(260, g);
    const back = -me.face, away = back > 0 ? 'right' : 'left';
    const wool = woolProp(me);
    try {
      p.eyes = away;
      await wait(500, g);
      p.eyes = 'center'; await wait(300, g);
      p.eyes = away; await wait(260, g);
      // A little tug. And another.
      for (let k = 1; k <= ROWS; k++) {
        await animate(130, g, t => { me.rot = -back * 0.08 * Math.sin(Math.PI * t); });
        me.rot = 0;
        p.variant = `undone${k}`;
        wool.out = k;
        const at = pointOf(me, [2, k + 1]);
        fx.burst(at.x, at.y, s, [me.look.color('@n', 0, 0, clockNow()), '#FFFFFF'], 4, 5, 0, 260);
        p.eyes = k === 1 ? 'wide' : away;
        await wait(k === 1 ? 420 : 260, g);
      }
      p.eyes = 'wide';
      await say(g, 'Uh-oh.', 700);
      // In with it, as fast as it can.
      p.eyes = 'closed';
      wool.wild = 1;
      for (let k = ROWS - 1; k >= 0; k--) {
        await animate(240, g, t => { me.rot = Math.sin(t * Math.PI * 4) * 0.07; wool.out = k + 1 - t; });
        p.variant = k ? `undone${k}` : null;
      }
      me.rot = 0;
      pulse(me, 'stretch');
      fx.star(me.x, me.y - 15 * s, 420);
      await wait(260, g);
      p.eyes = away; await wait(350, g);
      p.eyes = 'center';
      await say(g, 'Phew.', 700);
    } finally {
      props.delete(wool);
      me.rot = 0;
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
