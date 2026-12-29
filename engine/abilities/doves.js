// Aphrodite's doves, her sacred birds. Now and then she holds out her hand and two white doves come
// fluttering down out of the sky: one lands on her hand, the other on her crown of roses. They coo
// and bob their heads; the one on her crown hops down onto her arm beside the first, and the two of
// them bill, beak to beak, and a heart pops up between them. She shuts her eyes, fond of them, and
// off they fly together while she waves after them.
//
// The doves are shared with the moves that need them (rosebower.js: one sleeps on her bower):
// doveProp and flyDove.

import { wait, animate, lerp, rand, pick, easeInOut } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { floatHeart } from './hearts.js';

const COLORS = { W: '#FFFFFF', w: '#D5DAE6', v: '#B4BBCC', k: '#2A2A30', o: '#E89A9A', p: '#F07E92' };
export const FEATHERS = ['#FFFFFF', '#E6E9F0', '#D5DAE6'];
// Each look: rows of letters, facing right, and the point between its feet at the prop's (x, y).
const ART = {
  perch: [['....WW.', '...WWko', 'wWWWWW.', 'vwwWWw.', '...p.p.'], [4, 5]],
  blink: [['....WW.', '...WWWo', 'wWWWWW.', 'vwwWWw.', '...p.p.'], [4, 5]],
  // Its head bobbed down: cooing, or reaching over to bill.
  coo: [['.......', '....WW.', 'wWWWWko', 'vwwWWw.', '...p.p.'], [4, 5]],
  // Asleep, its head tucked in.
  tucked: [['.......', '..WWWW.', 'wWWWWWW', 'vwwWWw.', '...p.p.'], [4, 5]],
  up: [['..W.....', '..wW....', '...wW.WW', 'wWWWWWko', 'vwwWWw..'], [4, 5]],
  down: [['........', '......WW', 'wWWWWWko', 'vwwWWWw.', '...wW...', '..wv....'], [4, 4]],
};
const LOOKS = Object.fromEntries(Object.entries(ART).map(([k, [rows, at]]) => [k, rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - at[0], r - at[1], COLORS[ch]]])))]));
const FLAPS = ['up', 'down'];

// A dove as a prop, drawn in front of everyone: the point between its feet at (x, y), facing dir, in
// a look, or flapping (flap) its wings.
export function doveProp(me, opts = {}) {
  const o = { kind: 'dove', owner: me, x: me.x, y: me.y, dir: 1, look: 'perch', flap: false, alpha: 1, ...opts };
  o.drawFront = now => {
    const px = LOOKS[o.flap ? FLAPS[Math.floor(now / 70) % 2] : o.look];
    blit(o.dir < 0 ? px.map(([c, r, t]) => [-1 - c, r, t]) : px, o.x, o.y, me.s, now, null);
  };
  props.add(o);
  return o;
}

// It flies to `to` (a point, or a function read every frame) over ms, in an arc `lift` of her pixels
// high, flapping and facing the way it goes, and lands (unless land: false), a feather or two
// drifting down.
export async function flyDove(g, o, to, ms, { lift = 0, land = true, fn = () => {} } = {}) {
  const s = o.owner.s, x0 = o.x, y0 = o.y, goal = typeof to === 'function' ? to : () => to;
  o.flap = true;
  await animate(ms, g, t => {
    const q = goal(), k = easeInOut(t), x = lerp(x0, q.x, k), y = lerp(y0, q.y, k) - Math.sin(Math.PI * t) * lift * s;
    if (Math.abs(x - o.x) > 0.3) o.dir = Math.sign(x - o.x);
    Object.assign(o, { x, y });
    fn(t);
  });
  if (land) {
    Object.assign(o, goal(), { flap: false, look: 'perch' });
    fx.emit({ kind: 'square', x: o.x, y: o.y - 3 * s, vx: rand(-3, 3) * s, vy: -rand(1, 3) * s, g: 8 * s, life: rand(700, 1000), size: 0.5, color: pick(FEATHERS), wobble: true, fade: 1 });
  }
}

// Somewhere up in the sky on one side of her, where they come from and go.
export const skyBy = (me, side) => ({ x: me.x + side * rand(60, 85) * me.s, y: Math.max(-20 * me.s, me.y - rand(70, 90) * me.s) });

export default {
  label: 'White doves',
  size: 'big',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    if (me.anchor?.rest === 'lean') return;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    let a = null, b = null;
    try {
      // She holds out her hand, and two doves come fluttering down.
      Object.assign(p, { armR: 'hold', eyes: 'up' });
      await wait(250, g);
      const hand = () => { const h = handPoint(me, 'R'); return { x: h.x + s / 2, y: h.y - s / 2 }; };
      const arm = () => { const h = handPoint(me, 'R'); return { x: h.x - 3 * s, y: h.y - s / 2 }; };
      const crown = () => ({ x: me.x - s, y: me.bbox ? me.bbox.t + s : me.y - 15 * s });
      a = doveProp(me, { ...skyBy(me, 1), dir: -1 });
      b = doveProp(me, { ...skyBy(me, -1), dir: 1 });
      const fa = flyDove(g, a, hand, 1500, { lift: -10 });
      fa.catch(() => {});
      await wait(350, g);
      await flyDove(g, b, crown, 1400, { lift: -8 });
      await fa;
      a.dir = -1; b.dir = 1;
      p.eyes = 'right';
      // They coo and bob their heads.
      const sit = async (ms, fn = () => {}) => animate(ms, g, t => { Object.assign(a, hand()); Object.assign(b, b.on === 'arm' ? arm() : crown()); fn(t); });
      for (const [la, lb, ms] of [['coo', 'perch', 260], ['perch', 'coo', 260], ['coo', 'perch', 240], ['perch', 'blink', 160], ['perch', 'perch', 300]]) {
        a.look = la; b.look = lb;
        await sit(ms);
      }
      // The one on her crown hops down onto her arm beside the other...
      const from = { x: b.x, y: b.y };
      b.look = 'down';
      await animate(380, g, t => { const q = arm(); b.x = lerp(from.x, q.x, easeInOut(t)); b.y = lerp(from.y, q.y, t) - Math.sin(Math.PI * t) * 4 * s; });
      b.on = 'arm'; b.look = 'perch'; b.dir = 1;
      await sit(250);
      // ...and they bill, beak to beak: a heart pops up between them.
      a.look = 'coo'; b.look = 'coo';
      await sit(320);
      floatHeart(me, (a.x + b.x) / 2, a.y - 5 * s, { size: 1, vx: 0 });
      p.eyes = 'closed';
      await sit(500);
      a.look = 'perch'; b.look = 'perch';
      await sit(500);
      // Off they fly together, and she waves after them.
      p.eyes = 'up';
      Object.assign(p, { armR: 'up' });
      const away = skyBy(me, 1);
      const fb = flyDove(g, b, { x: away.x - 6 * s, y: away.y + 4 * s }, 1500, { lift: 6, land: false, fn: t => { b.alpha = t > 0.7 ? (1 - t) / 0.3 : 1; } });
      fb.catch(() => {});
      await flyDove(g, a, away, 1500, { lift: 8, land: false, fn: t => { a.alpha = t > 0.7 ? (1 - t) / 0.3 : 1; p.armR = t < 0.6 && Math.sin(t * Math.PI * 8) < 0 ? 'reach' : 'up'; } });
      await fb;
    } finally {
      if (a) props.delete(a);
      if (b) props.delete(b);
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
    await wait(200, g);
  },
};
