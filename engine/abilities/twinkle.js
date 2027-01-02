// Twinkling, a living sparkle's way of being pleased with itself (Spark): it scrunches its eyes
// shut and glows brighter and brighter, then in a flash a twinkle shines out of its top point and
// one of its side points, a ring of rainbow sparkles flies off it, and it bounces once, beaming.
//
// Also what Spark's other moves share: its pastel rainbow, glowing white-hot, where its middle and
// its points are (also while it spins), and specks of sparkle it leaves behind. Its light is its
// palette's letters I, Q, A and C (starlight.js), so a skin changes it too.

import { may, wait, animate, rand, pick, chance, easeInOut } from '../core.js';
import { pointOf, pulse } from '../companion.js';
import { blendHex } from '../color.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { starlightOf, starProp } from './starlight.js';
import { fitted } from './anybody.js';

// Its rainbow, as soft as the rest of it: pink, peach, lemon, mint, sky, lilac; and brighter, for
// its shooting star's tail.
export const RAINBOW = ['#FFB3C7', '#FFD1A1', '#FFF1A6', '#BDF2B4', '#B4DCFF', '#D6C2FF'];
export const BRIGHT = ['#FF8FB1', '#FFB067', '#FFE36B', '#8EE68A', '#7CC8FF', '#B79CFF'];

// Glowing: each of its colors blended toward its white-hot light by k (0..1); a rainbow skin's stay,
// and the rest of it glows toward white there (its light isn't a hex color in that skin).
export function glowing(me, k, light = starlightOf(me)[0]) {
  const hot = light[0] === '#' ? light.slice(0, 7) : '#FFFFFF';
  return c => (c[0] === '#' ? blendHex(c.slice(0, 7), hot, k) : c);
}

// Where its points are on screen: [top, right, left]. The widest row of its drawing (front or side)
// holds the side points; the top one is the middle of the first row.
export function pointsOf(me) {
  const body = me.design.body, art = me.view === 'side' && body.side ? body.side.art : body.art;
  const W = art[0].length, widest = Math.max(...art.map(row => row.replace(/^\.+|\.+$/g, '').length));
  const rows = art.map((row, r) => [row.replace(/^\.+|\.+$/g, '').length, r]).filter(([w]) => w === widest).map(([, r]) => r);
  const mid = rows.reduce((a, b) => a + b, 0) / rows.length, c = (W - 1) / 2;
  return [pointOf(me, [c, 0]), pointOf(me, [W - 1, mid]), pointOf(me, [0, mid])];
}

// Its middle on screen, as last drawn (the middle of its star, also while it's turned or spinning).
export const middleOf = me => (me.bbox ? { x: (me.bbox.l + me.bbox.r) / 2, y: (me.bbox.t + me.bbox.b) / 2 } : { x: me.x, y: me.y - 10 * me.s });

// Where its points are while it spins around its middle (rot, radians): [top, right, bottom, left].
export function spunPoints(me, rot = me.rot) {
  const m = middleOf(me), body = me.design.body, R = (body.art.length / 2) * me.s, Rx = (body.art[0].length / 2) * me.s;
  return [0, 1, 2, 3].map(k => {
    const a = rot + (k * Math.PI) / 2, r = k % 2 ? Rx : R;
    return { x: m.x + Math.sin(a) * r, y: m.y - Math.cos(a) * r };
  });
}

// A speck of sparkle left behind at (x, y), drifting off and fading: its gold and its rainbow, now
// and then a little star.
export function speck(me, x, y, { vx = 0, vy = 0, star = 0.12 } = {}) {
  const s = me.s;
  fx.emit({ kind: 'square', x: x + rand(-1, 1) * s, y: y + rand(-1, 1) * s, vx: vx + rand(-2, 2) * s, vy: vy + rand(-2, 1) * s,
    life: rand(380, 640), size: rand(0.35, 0.6), color: pick([...starlightOf(me).slice(0, 2), ...RAINBOW]), shrink: true, fade: 0.85 });
  if (chance(star)) fx.star(x + rand(-2, 2) * s, y + rand(-2, 2) * s, rand(380, 520));
}

// A twinkle shining out of a point at (x, y): it grows, flashes and shrinks away over ms.
async function shineAt(me, g, at, size = 5, ms = 520) {
  const star = starProp(me, { x: at.x, y: at.y, size: 0 });
  try {
    await animate(ms, g, t => { star.size = size * Math.sin(Math.PI * t); });
  } finally { props.delete(star); }
}

// It warms to white, holds one glint on its crown, then cools.
async function quiet(g) {
  const me = g.me, tint = me.tint, eyes = me.pose.eyes;
  const point = () => {
    const body = (me.look.design || me.design).body, row = (me.view === 'side' && body.side?.art || body.art)[0];
    const cols = [...row].flatMap((ch, c) => ch === '.' || ch === ' ' ? [] : [c]);
    return pointOf(me, [cols[Math.floor(cols.length / 2)] ?? (row.length - 1) / 2, 0]);
  };
  const wash = k => { me.tint = glowing(me, k, '#FFFFFF'); };
  let star;
  try {
    me.pose.eyes = 'closed';
    await animate(1700, g, t => wash(0.55 * easeInOut(t)));
    star = starProp(me, { size: 1, shimmer: 0 });
    const draw = star.drawFront;
    star.drawFront = now => { Object.assign(star, point()); draw(now); };
    star.alpha = 0;
    await animate(650, g, t => { star.alpha = easeInOut(t); });
    await wait(600, g);
    await animate(650, g, t => { star.alpha = 1 - easeInOut(t); });
    await animate(1700, g, t => wash(0.55 * (1 - easeInOut(t))));
  } finally {
    if (star) props.delete(star);
    me.tint = tint;
    me.pose.eyes = eyes;
  }
}

export default {
  label: 'Twinkles',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    try {
      // Eyes scrunched shut, a little crouch, and brighter and brighter.
      p.eyes = 'closed';
      pulse(me, 'squash');
      await wait(240, g);
      await animate(460, g, t => { me.tint = glowing(me, 0.45 * t * t); });
      // The flash: a twinkle from its top point and then a side point, and a ring of rainbow sparkles.
      pulse(me, 'stretch');
      const [top, right, left] = pointsOf(me), side = chance(0.5) ? right : left, mid = middleOf(me);
      const far = fitted(20, me.shapes.normal.bw, 13, 18);                       // (out past its sides)
      const first = shineAt(me, g, top, 6);
      first.catch(() => {});
      for (let k = 0; k < 18; k++) {
        const a = (k / 18) * Math.PI * 2;
        fx.emit({ kind: 'square', x: mid.x, y: mid.y, vx: Math.cos(a) * far * s, vy: Math.sin(a) * far * s, life: 560, size: 0.65,
          color: RAINBOW[k % RAINBOW.length], shrink: true, fade: 1 });
      }
      await wait(170, g);
      await shineAt(me, g, side, 4, 440);
      await first;
      // It cools down beaming, and bounces once.
      p.eyes = 'wide';
      await animate(380, g, t => { me.tint = glowing(me, 0.45 * (1 - t)); });
      me.tint = null;
      await animate(300, g, t => { me.jump = 2.5 * s * Math.sin(Math.PI * t); });
      me.jump = 0;
      fx.star(top.x + rand(-3, 3) * s, top.y - 2 * s, 500);
      await wait(500, g);
      p.eyes = 'center';
    } finally {
      me.tint = null; me.jump = 0;
    }
  },
};
