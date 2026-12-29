// How long it still takes (Almost): "About 5 minutes left", it says. Then "3 seconds left", and it gets
// ready, beaming, and hops. And then: "9000 years left." So it sits down. Moss grows on its case and
// on its number, a mushroom comes up on top of that, a flower opens. After a while it looks up at its garden, gets to its feet and shakes
// it off.

import { may, env, wait, animate, rand, isCurrent, clamp, easeInOut } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { filled } from './percent.js';

const G = '#7DB865', D = '#4F8A45', STEM = '#5E9A4C', CAP = '#D9534A', DOT = '#FFF3E4', FOOT = '#D9BF9B', PETAL = '#FFFFFF', HEART = '#F6C445';
// What grows on it: when (0..1 of its wait) and where, [column, row] from its own first column and the top of
// its number (rows up are negative): on the edge of its case, and on the number itself.
const MOSS = [[0.05, 2, 6], [0.09, 3, 6], [0.12, 1, 6], [0.16, 9, 6], [0.2, 10, 6], [0.24, 4, 6], [0.27, 2, 0], [0.3, 6, 6], [0.34, 11, 6], [0.38, 1, 0], [0.42, 6, 0], [0.46, 3, 0], [0.5, 5, 0], [0.55, 11, 0]];
const TUFTS = [[0.3, 2, 5], [0.42, 10, 5]];
const DRIPS = [[0.35, 1, 7], [0.48, 1, 8], [0.4, 11, 7], [0.52, 1, 1], [0.58, 5, 1], [0.62, 3, 1]];
const MUSHROOM = [[2, -1, FOOT], [2, -2, FOOT], ...[0, 1, 2, 3, 4].flatMap(c => [[c, -3, CAP], [c, -4, c === 1 || c === 4 ? DOT : CAP]]), [1, -5, CAP], [2, -5, CAP], [3, -5, DOT]];
const FLOWER = [[1, -1, STEM], [1, -2, STEM], [2, -2, G], [1, -3, STEM], [1, -4, STEM], [1, -6, HEART], [0, -6, PETAL], [2, -6, PETAL], [1, -7, PETAL], [1, -5, PETAL]];

// What has grown by t, as [column, row, color].
function garden(t, small = false) {
  if (small) {
    const px = MOSS.slice(0, 5).map(([at, c, r]) => [c, r, c % 3 ? G : D, easeInOut(clamp((t - at) / 0.2, 0, 1))]);
    const up = 7 * easeInOut(clamp((t - 0.25) / 0.75, 0, 1));
    for (const [c, r, color] of FLOWER) {
      const row = 10 + r + 7 - up;
      const h = clamp(10 - row, 0, 1);
      if (h > 0) px.push([9 + c, row, color, 1, h]);
    }
    return px;
  }
  const px = MOSS.filter(m => t >= m[0]).map(([, c, r]) => [c, r, c % 3 ? G : D]);
  for (const [at, c, r] of TUFTS) if (t >= at) px.push([c, r, G]);
  for (const [at, c, r] of DRIPS) if (t >= at) px.push([c, r, D]);
  const up = (art, c0, from, to) => { const n = Math.ceil(clamp((t - from) / (to - from), 0, 1) * 7); for (const [c, r, color] of art) if (t >= from) { const row = r + 7 - n; if (row < 0) px.push([c0 + c, row, color]); } };
  up(MUSHROOM, 0, 0.45, 0.62);
  up(FLOWER, 10, 0.68, 0.9);
  return px;
}

// Moss and a flower grow on its case while it waits, then seep back into it.
async function quiet(g) {
  const me = g.me, p = me.pose, { eyes, variant } = p;
  if (!me.anchor) return;
  const grown = { kind: 'garden', owner: me, t: 0, drawFront() {
    const ctx = env.ctx, s = me.s, q = pointOf(me, [0, 0]), back = me.view === 'side' && me.face < 0;
    const alpha = ctx.globalAlpha;
    for (const [c, r, color, a = 1, h = 1] of garden(grown.t, true)) {
      ctx.globalAlpha = alpha * a;
      ctx.fillStyle = color; ctx.fillRect(q.x + ((back ? -c : c) - 0.5) * s, q.y + (r - 0.5) * s, s, h * s);
    }
    ctx.globalAlpha = alpha;
  } };
  props.add(grown);
  try {
    await wait(1250, g);
    await animate(3600, g, t => { grown.t = t; });
    p.eyes = 'down'; p.variant = 'oh';
    await wait(1400, g);
    await animate(3200, g, t => { grown.t = 1 - t; });
  } finally {
    props.delete(grown);
    Object.assign(p, { eyes, variant });
  }
}

export default {
  label: 'Time left',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, q = { pct: 99, glint: 0 };
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const endDrawing = filled(g, () => q);
    const x = me.x;
    let grown = null;
    try {
      p.eyes = 'up';
      await say(g, 'About 5 minutes left', 1500);
      await wait(400, g);
      p.eyes = 'wide'; p.variant = 'grin';
      await Promise.all([say(g, '3 seconds left', 1200), happyHop(g, 3)]);
      await wait(700, g);
      p.eyes = 'up'; p.variant = 'flat';
      await say(g, '9000 years left', 1700);
      // It sits down and waits.
      p.eyes = 'center'; p.legs = 'none';
      me.shape = { ...me.shapes.normal, leg: 0 };
      me.target = { ...me.shape, view: 'front', face: me.face };
      await wait(500, g);
      grown = { kind: 'garden', owner: me, t: 0, drawFront() {
        const ctx = env.ctx, s = me.s, X = Math.round(me.x) - Math.floor(me.shape.bw / 2) * s, Y = Math.round(me.y - me.jump + me.bob) - (me.shape.bh + me.shape.leg) * s;
        for (const [c, r, color] of garden(grown.t)) { ctx.fillStyle = color; ctx.fillRect(X + c * s, Y + r * s, s, s); }
      } };
      props.add(grown);
      const glance = [[0.2, 'left'], [0.32, 'center'], [0.5, 'closed'], [0.72, 'center'], [0.93, 'up']];
      await animate(6200, g, t => { grown.t = t; for (const [at, eyes] of glance) if (t >= at) p.eyes = eyes; });
      p.variant = 'oh';
      await wait(900, g);
      // Up it gets, and shakes it off.
      p.legs = 'stand'; p.variant = null; p.eyes = 'closed';
      setShape(me, 'normal', 'front');
      await wait(200, g);
      const s = me.s, X = me.x - Math.floor(me.shape.bw / 2) * s, Y = me.y - (me.shape.bh + me.shape.leg) * s;
      for (const [c, r, color] of garden(1)) {
        fx.emit({ kind: 'square', x: X + c * s, y: Y + r * s, vx: rand(-14, 14) * s, vy: -rand(6, 18) * s, g: 50 * s, life: rand(500, 900), size: 1, color, fade: 1 });
      }
      props.delete(grown); grown = null;
      me.moving = true;
      await animate(520, g, t => { me.x = x + Math.round(Math.sin(t * Math.PI * 7) * (1 - t) * 1.5) * s; });
    } finally {
      endDrawing();
      if (grown) props.delete(grown);
      if (isCurrent(g)) { me.moving = false; me.x = x; Object.assign(p, { eyes: 'center', variant: null, legs: 'stand' }); setShape(me, 'normal', 'front'); }
    }
  },
};
