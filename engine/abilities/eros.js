// Eros, Aphrodite's little son, the winged boy with the golden bow whose arrows make anyone they
// strike fall in love. Called against a pest, he comes fluttering down out of the sky to hover by
// her, golden curls and little white wings; she points, he draws his bow and looses a golden arrow
// tipped with a heart. It strikes: a great heart beats over the pest, lovestruck, and it keels over,
// and Eros turns a happy loop in the air and flies off. In a duel his arrow strikes the other, and
// the heart beats over it a moment.
//
// The boy is shared with the moves that need him (sweethearts.js: he shoots Ares): erosProp, flyEros
// and shoot.

import { wait, animate, lerp, rand, pick, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf, drawTurned } from './weapons.js';
import { loveOf, heartProp, heartBurst, floatHeart, heartPx, overHead } from './hearts.js';

const COLORS = {
  Y: '#FFDA66', y: '#E0A030', S: '#FDE2CF', s: '#F0BCA2', c: '#F8A0AA', k: '#3A2A30',
  W: '#FFFFFF', w: '#E8E6F2', v: '#C3BED8', P: '#FF8FB3', p: '#E0608A', G: '#FFD54A', g: '#C98A12', t: '#FFF4D6',
};
// His looks: rows of letters, facing right, his middle at [5, 4]. Flying, his wings up and down, his
// bow in his hand; drawing it, an arrow on the string (aim); and loosed.
const UP = [
  'W.........',
  'WW...yYYy.',
  'wWW.yYYYYy',
  '.vwWYYSSSS',
  '..vwYSSkSS',
  '...vySScSs',
  '.....PPPS.',
  '.....PPp..',
  '.....S.S..',
];
const DOWN = [
  '..........',
  '.....yYYy.',
  '....yYYYYy',
  '....YYSSSS',
  '..WWYSSkSS',
  '.WwwySScSs',
  'Wwvv.PPPS.',
  '.v...PPp..',
  '.....S.S..',
];
const BOW = [[10, 2, 'g'], [11, 3, 'G'], [11, 4, 'G'], [11, 5, 'G'], [11, 6, 'G'], [11, 7, 'G'], [11, 8, 'G'], [10, 9, 'g']];
const STRING = [3, 4, 5, 6, 7, 8].map(r => [10, r, 't']);
const ARROW = [[8, 6, 'W'], [9, 6, 'g'], [10, 6, 'G'], [11, 6, 'G'], [12, 6, 'G'], [13, 5, 'P'], [13, 7, 'P'], [13, 6, 'p'], [14, 6, 'P']];
const cells = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, ch]])));
const LOOKS = Object.fromEntries(Object.entries({
  up: [...cells(UP), ...BOW, ...STRING], down: [...cells(DOWN), ...BOW, ...STRING], aim: [...cells(UP), ...BOW, ...ARROW], loose: [...cells(UP), ...BOW, ...STRING],
}).map(([k, px]) => [k, px.map(([c, r, ch]) => [c - 5, r - 4, COLORS[ch]])]));
const FLAPS = ['up', 'down'];

// Eros as a prop, drawn in front of everyone: his middle at (x, y), facing dir, flapping his little
// wings (unless he's drawing his bow: look 'aim' or 'loose'), at her pixel size.
export function erosProp(me, opts = {}) {
  const o = { kind: 'eros', owner: me, x: me.x, y: me.y, dir: 1, look: null, alpha: 1, bob: 0, ...opts };
  o.drawFront = now => {
    const px = LOOKS[o.look || FLAPS[Math.floor(now / 90) % 2]], s = me.s, bob = Math.round(Math.sin(now / 160) * o.bob) * s;
    blit(o.dir < 0 ? px.map(([c, r, t]) => [-1 - c, r, t]) : px, o.x, o.y + bob, s, now, null);
  };
  props.add(o);
  return o;
}

// He flies to `to` (a point, or a function read every frame) over ms, in an arc `lift` of her
// pixels high, facing the way he goes, a little trail of sparkles behind him. fn(t) runs alongside.
export async function flyEros(g, o, to, ms, { lift = 0, fn = () => {} } = {}) {
  const me = o.owner, s = me.s, x0 = o.x, y0 = o.y, goal = typeof to === 'function' ? to : () => to, light = loveOf(me);
  o.look = null;
  await animate(ms, g, t => {
    const q = goal(), k = easeInOut(t), x = lerp(x0, q.x, k), y = lerp(y0, q.y, k) - Math.sin(Math.PI * t) * lift * s;
    if (Math.abs(x - o.x) > 0.3) o.dir = Math.sign(x - o.x);
    Object.assign(o, { x, y });
    if (Math.random() < 0.35) fx.emit({ kind: 'square', x: o.x - o.dir * 4 * s, y: o.y + rand(-2, 2) * s, vx: -o.dir * rand(2, 5) * s, vy: rand(-2, 2) * s,
      life: rand(280, 460), size: rand(0.35, 0.6), color: pick(light), shrink: true, fade: 0.9 });
    fn(t);
  });
}

// His arrow, pointing up from its tip at (0, 0): a heart for a head (its point forward), a golden
// shaft, white fletching.
function arrowPx(me) {
  const shaft = [];
  for (let r = 3; r <= 7; r++) shaft.push([0, r, r === 7 ? COLORS.g : COLORS.G]);
  const fletch = [[-1, 7, COLORS.W], [1, 7, COLORS.W], [-1, 8, COLORS.w], [1, 8, COLORS.w]];
  const head = heartPx(0, [COLORS.W, loveOf(me)[2], loveOf(me)[3]]).map(([c, r, t]) => [c, 1 - r, t]);
  return [...head, ...shaft, ...fletch];
}

// He draws his bow at `at()` (a point read every frame) and looses: the arrow flies to it in a low arc
// and strikes. Resolves when it strikes.
export async function shoot(g, o, at) {
  const me = o.owner, s = me.s, light = loveOf(me);
  o.dir = Math.sign(at().x - o.x) || o.dir;
  o.look = 'aim';
  fx.star(o.x + o.dir * 6 * s, o.y - 4 * s, 320);
  await wait(520, g);
  o.look = 'loose';
  const px = arrowPx(me), from = { x: o.x + o.dir * 6 * s, y: o.y + 2 * s };
  const arrow = { kind: 'arrow', owner: me, alpha: 1, x: from.x, y: from.y, angle: o.dir * Math.PI / 2, drawFront: now => drawTurned(px, arrow.x, arrow.y, s, arrow.angle, null, now) };
  props.add(arrow);
  try {
    const q0 = at(), ms = Math.max(260, Math.min(520, Math.hypot(q0.x - from.x, q0.y - from.y) / s * 4));
    await animate(ms, g, t => {
      const q = at(), x = lerp(from.x, q.x, t), y = lerp(from.y, q.y, t) - Math.sin(Math.PI * t) * 5 * s;
      arrow.angle = Math.atan2(x - arrow.x, -(y - arrow.y)) || arrow.angle;
      Object.assign(arrow, { x, y });
      if (Math.random() < 0.6) fx.emit({ kind: 'square', x, y, vx: 0, vy: 0, life: rand(200, 320), size: 0.4, color: pick(light), shrink: true, fade: 0.9 });
    });
  } finally { props.delete(arrow); }
  await wait(120, g);
  o.look = null;
}

// Somewhere up in the sky on one side of her, where he comes from and goes.
const skyBy = (me, side) => ({ x: me.x + side * rand(60, 80) * me.s, y: Math.max(-20 * me.s, me.y - rand(70, 90) * me.s) });

export default {
  label: 'Eros and his arrow',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y) - 2 * s });
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    let eros = null, beat = null;
    try {
      // She raises her hand and calls him: he comes fluttering down out of the sky.
      Object.assign(p, { armR: 'up', eyes: 'up' });
      eros = erosProp(me, { ...skyBy(me, -dir), dir });
      const hover = () => ({ x: me.x + dir * 7 * s, y: me.y - 27 * s });
      await flyEros(g, eros, hover, 1300, { lift: -8 });
      eros.bob = 0.6;
      // She points it out to him...
      Object.assign(p, { armR: 1.5, eyes: dir > 0 ? 'right' : 'left' });
      await wait(260, g);
      // ...and he looses a golden arrow at it.
      await shoot(g, eros, target);
      const at = target();
      heartBurst(me, at.x, at.y, 6, 12);
      fx.star(at.x, at.y - 2 * s, 380);
      mite.hit = 1;
      // Lovestruck: a great heart beats over it, and it keels over.
      beat = heartProp(me, { ...overHead(mite, s, 4), size: 2, beat: 320 });
      p.armR = 'side';
      await animate(780, g, () => Object.assign(beat, overHead(mite, s, 4)));
      mite.hit = 0;
      props.delete(beat); beat = null;
      killMite(mite);
      floatHeart(me, at.x, at.y - 6 * s, { size: 1 });
      // Eros turns a happy loop in the air (not in a fight) and flies off, and she waves after him.
      eros.bob = 0;
      const c = { x: eros.x, y: eros.y - 5 * s };
      if (!mite.foe) await animate(700, g, t => {
        const a = Math.PI / 2 + t * Math.PI * 2;
        eros.x = c.x + Math.cos(a) * 5 * s * eros.dir; eros.y = c.y + Math.sin(a) * 5 * s;
      });
      p.armR = 'up';
      const away = skyBy(me, dir);
      await flyEros(g, eros, away, 1200, { lift: 6, fn: t => { eros.alpha = t > 0.7 ? (1 - t) / 0.3 : 1; p.armR = t < 0.6 && Math.sin(t * Math.PI * 8) < 0 ? 'reach' : 'up'; } });
    } finally {
      if (eros) props.delete(eros);
      if (beat) props.delete(beat);
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
