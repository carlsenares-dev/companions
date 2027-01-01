// Scribbling a little doodle on itself (Memo): a tiny pencil pops out and, stroke by stroke, draws
// on its bottom left corner: a red heart, a green check, an orange star or a music note, now and then
// with a line of scribbled writing beside it. It looks it over, pleased (a check is "Done!"), and a
// little later the doodle fades. scribble() draws one, for other moves (Clippy watching it write).

import { env, wait, animate, pick, chance } from '../core.js';
import { pointOf } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';

// Each doodle: its ink and its cells ([col, row] on the note's front), in the order they're drawn.
export const DOODLES = {
  heart: { ink: '#E8506A', cells: [[0, 8], [1, 7], [2, 8], [3, 7], [4, 8], [3, 9], [2, 10], [1, 9], [1, 8], [3, 8], [2, 9]] },
  check: { ink: '#3FAE5A', cells: [[0, 8], [0, 9], [1, 9], [1, 10], [2, 9], [2, 8], [3, 8], [3, 7]] },
  star: { ink: '#F0662A', cells: [[2, 7], [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [1, 9], [2, 9], [3, 9], [1, 10], [3, 10]] },
  note: { ink: '#4E6FD8', cells: [[0, 10], [1, 10], [0, 9], [1, 9], [2, 9], [2, 8], [2, 7], [3, 7], [3, 8]] },
};
const WRITING = { ink: '#6A6676', cells: [[5, 9], [6, 8], [7, 9]] };   // a scribbled line

// The pencil, upright, its point at the bottom left: eraser, band, yellow, wood, point.
const PENCIL = ['EE', 'gg', 'Yy', 'ww', 'k.'];
const PENCIL_COLORS = { E: '#F29AAE', g: '#B9C0CA', Y: '#FFD24A', y: '#E6B32E', w: '#F1D3A6', k: '#3A3A44' };
export function pencil(extra = 0) {
  const rows = [...PENCIL.slice(0, 2), ...Array(extra).fill(PENCIL[2]), ...PENCIL.slice(2)];
  return rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r - rows.length + 1, PENCIL_COLORS[ch]]])));
}
const pencilPx = pencil();

// The ink on it (and the pencil while it writes), drawn in front of it.
export function inkProp(me) {
  const ink = { kind: 'doodle', owner: me, cells: [], alpha: 1, pencil: null, drawFront(now) {
    const ctx = env.ctx, a = ctx.globalAlpha, s = me.s;
    if (me.alpha <= 0) return;
    ctx.globalAlpha = a * ink.alpha * me.alpha;
    for (const [c, r, color] of ink.cells) {
      const q = pointOf(me, [c, r]);
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(q.x - s / 2), Math.round(q.y - s / 2), s, s);
    }
    ctx.globalAlpha = a * me.alpha;
    if (ink.pencil) {
      const q = pointOf(me, ink.pencil), u = s;
      blit(pencilPx, q.x - u / 2, q.y - u / 2, u, now, null);
    }
    ctx.globalAlpha = a;
  } };
  props.add(ink);
  return ink;
}

// Draws a doodle (and the scribbled line, with `writing`) on it, stroke by stroke.
export async function scribble(g, ink, name, writing = false) {
  const me = g.me;
  me.pose.eyes = 'down';
  for (const d of writing ? [DOODLES[name], WRITING] : [DOODLES[name]]) {
    for (const [c, r] of d.cells) {
      ink.pencil = [c, r];
      await wait(50, g);
      ink.cells.push([c, r, d.ink]);
      await wait(60, g);
    }
  }
  ink.pencil = null;
}

// The doodle fades away.
export const fadeInk = (g, ink, ms = 700) => animate(ms, g, t => { ink.alpha = 1 - t; });

export default {
  label: 'Draws',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    const name = pick(Object.keys(DOODLES)), ink = inkProp(me);
    try {
      await scribble(g, ink, name, chance(0.5));
      // It looks it over, pleased.
      p.eyes = 'center';
      await wait(300, g);
      if (name === 'check') await say(g, 'Done!', 1000);
      else if (name === 'heart') fx.heart(me.x - 2 * me.s, me.y - 12 * me.s, me.s);
      else fx.star(me.x - 3 * me.s, me.y - 12 * me.s, 450);
      await happyHop(g, 1);
      await wait(2200, g);
      await fadeInk(g, ink);
    } finally {
      props.delete(ink);
      p.eyes = 'center';
    }
  },
};
