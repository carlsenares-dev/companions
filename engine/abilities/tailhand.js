// The hand at the end of the ahuizotl's tail, for his moves (tailears, pooldip, tailpull, tailflick, handheld): it
// takes the place of the tail in his drawing, goes wherever it likes at the end of a tail as long as it needs
// to be, and has a few looks of its own. Not an ability itself.

import { env, animate, lerp, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { inkAt } from '../ink.js';
import { redyed, undyed } from './bluedye.js';
import { drawTurned } from './weapons.js';

// Upright, the back of the hand toward you; the wrist is the middle of the last row's lower edge.
const LOOKS = {
  open: ['..H.H.H', '..H.H.H', '..HHHHH', '.HHHHHq', '...HHq.'],
  flat: ['....H...', '..H.H.H.', '..H.H.H.', '..H.H.H.', '..qHHHH.', '..qHHHH.', '..qHHHHH', '..qHHHHH', '..qHHHH.', '...qHH..'],
  two: ['.HH..HH', '.HH..HH', '.HH..HH', '..HHHHH', '.HHHHHq', '...HHq.'],
  point: ['...HH..', '...HH..', '...HH..', '..HHqHq', '.HHHHHq', '...HHq.'],
  fist: ['..HqHqH', '.HHHHHq', '...HHq.'],
};
const PX = Object.fromEntries(Object.entries(LOOKS).map(([k, rows]) => [k, rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 4, r - rows.length + 1, '@' + ch]])))]));
export const RISE = Object.fromEntries(Object.entries(LOOKS).map(([k, rows]) => [k, rows.length]));   // how tall each look is

// A point of his, from his middle (toward where he faces) and up from his feet, in his pixels.
function at(me, c, up) {
  const s = me.s, a = me.rot || 0, x = c * s, y = -up * s;
  return { x: me.x + x * Math.cos(a) - y * Math.sin(a), y: me.y - me.jump + me.bob + x * Math.sin(a) + y * Math.cos(a) };
}
// Where his tail starts, and where the hand is when it's only his tail (the wrist, as his drawing has it).
export const rootOf = me => (me.pose.variant === 'nap' ? at(me, -me.face * 7.5, 2.5) : me.view === 'side' ? at(me, -me.face * 6, 6) : at(me, 4, 5));
export const crownOf = me => at(me, 0, 15);          // the top of his head, seen from the front (his hand reaches higher)
export const homeOf = me => (me.view === 'side' ? at(me, -me.face * 10, 9.5) : at(me, 8.5, 12));

// The hand on its own: at (x, y) (its wrist), turned by rot, in one of its looks. front: in front of everyone, else
// behind them. held: pixels it holds up (their (0, 0) where its fingers are). under: a height on screen below
// which nothing of it shows (it's under water). side: which way the tail sets off (1 right, -1 left), or null
// for the way it grows. end() makes it his tail again.
export function tailHand(me, { front = false, carryInk = false } = {}) {
  const show = redyed(me, letter => ('TtHq'.includes(letter) ? null : letter));
  const hand = { kind: 'tailhand', owner: me, ...homeOf(me), rot: 0, look: 'open', front, held: null, under: null, side: null, slack: 1 };
  const paint = now => {
    const ctx = env.ctx, s = me.s, own = undyed(me), a = rootOf(me), b = hand, down = { x: -Math.sin(b.rot), y: Math.cos(b.rot) };
    if (me.alpha <= 0) return;
    const len = Math.hypot(b.x - a.x, b.y - a.y), out = hand.side ?? (me.view === 'side' ? -me.face : 1), pull = Math.max(3 * s, len * 0.42) * hand.slack;
    const c1 = { x: a.x + out * pull, y: a.y }, c2 = { x: b.x + down.x * pull, y: b.y + down.y * pull };
    ctx.save();
    if (hand.under !== null) { ctx.beginPath(); ctx.rect(0, 0, env.W, hand.under); ctx.clip(); }
    const body = own.design?.body || me.design.body, tail = carryInk && body.side?.tail;
    const n = Math.max(8, Math.ceil((len + pull) / s * 1.6)), T = own.color('@T', 0, 0, now), t2 = own.color('@t', 0, 0, now), done = new Set();
    for (const [dy, color] of [[1, t2], [0, T]]) for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
      const c = Math.round((k0 * a.x + k1 * c1.x + k2 * c2.x + k3 * b.x) / s) - 1, r = Math.round((k0 * a.y + k1 * c1.y + k2 * c2.y + k3 * b.y) / s) - 1, key = c + ',' + r + ',' + dy;
      if (done.has(key) || (dy && i % 4)) continue;
      done.add(key);
      ctx.fillStyle = color;
      ctx.fillRect(c * s, (r + dy) * s, 2 * s, dy ? s : 2 * s);
      if (tail && !dy) {
        const row = Math.min(tail.art.length - 1, Math.floor(t * tail.art.length));
        for (const col of [0, 1]) {
          const ink = inkAt(body, 'tail', col, row), ch = tail.art[row][col];
          // The curve puts its shading underneath, even where the joint drawing shades one side.
          const letter = ch === 't' ? 'T' : ch;
          if (!letter || letter === '.' || (letter === 'T' && ink === undefined)) continue;
          const top = own.color('@' + letter, 0, 0, now, ink);
          if (top !== T) {
            ctx.fillStyle = top;
            ctx.fillRect((c + (me.face < 0 ? 1 - col : col)) * s, r * s, s, 2 * s);
          }
        }
      }
    }
    const cos = Math.cos(b.rot), sin = Math.sin(b.rot), off = (x, y) => [b.x + (x * cos - y * sin) * s, b.y + (x * sin + y * cos) * s];
    if (hand.held) { const [x, y] = off(0.5, -2.5); drawTurned(hand.held, x, y, s, b.rot, null, now); }
    const [x, y] = off(0.5, -0.5);
    const tip = tail?.tip;
    const handPx = tip ? tip.art.flatMap((row, r) => [...row].flatMap((ch, c) =>
      ch === '.' ? [] : [[me.face < 0 ? c - 3 : 2 - c, -r, '@' + ch, inkAt(body, 'tailTip', c, r)]])) : PX[hand.look];
    drawTurned(handPx, x, y, s, b.rot, own, now);
    ctx.restore();
  };
  hand.draw = now => { if (!hand.front) paint(now); };
  hand.drawFront = now => { if (hand.front) paint(now); };
  hand.end = () => { props.delete(hand); show(); };
  props.add(hand);
  return hand;
}

// It goes to a point (or to where to() says) in ms, turning to rot on the way, over an arc `arc` of his pixels high.
export async function goes(g, hand, to, ms, { rot = hand.rot, look = null, arc = 0 } = {}) {
  const x0 = hand.x, y0 = hand.y, r0 = hand.rot, where = typeof to === 'function' ? to : () => to;
  if (look) hand.look = look;
  await animate(ms, g, t => {
    const k = easeInOut(t), q = where();
    hand.x = lerp(x0, q.x, k); hand.y = lerp(y0, q.y, k) - 4 * arc * g.me.s * k * (1 - k); hand.rot = lerp(r0, rot, k);
  });
}
// It waves, or wags a finger: n times to and fro.
export async function waves(g, hand, n = 2, wide = 0.38, ms = 330) {
  const r0 = hand.rot;
  await animate(n * ms, g, t => { hand.rot = r0 + wide * Math.sin(t * n * Math.PI * 2); });
  hand.rot = r0;
}
// Home again, and it's his tail once more.
export async function goesHome(g, hand, ms = 420) {
  await goes(g, hand, () => homeOf(g.me), ms, { rot: 0, look: 'open' });
}
