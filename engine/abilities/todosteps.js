// Up its list (Clawd): a to-do list rolls out through the air from where it stands to where it's going, every
// line of it a step with a box and a scribble. It hops from one to the next, and each gets its green tick as it
// lands. All done! Then one more line pops up, right over its head. So up it goes again, tick, and down onto the
// spot. The lines it has left are struck through and fall away.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp } from '../core.js';
import { setShape, pulse, spotPoint, spotScale, heightOf } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { CHECK } from './quickfix.js';
import { popIn } from './badge.js';
import { onSpot, placeOn, settingOff } from './footing.js';

const WIDE = 28, HIGH = 9;                     // a line of the list, in half pixels of its own
const EVERY = 17;                              // how far apart the lines are, in its pixels, and at most so many
const MOST = 7;
const GONE = 620;                              // ms a line takes to fall away
const PAPER = '#FFFDF7', EDGE = '#8F857A', INK = '#A79C90', DONE = '#D9D2C8', TICK = '#2FA45B', TICKED = '#D9F2E0';
// (Its attacks are made of the same list: todofight.js. There it takes the color of a skin: `inks` of a line.)
export const PAINT = { paper: PAPER, edge: EDGE, ink: INK, done: DONE, tick: TICK, ticked: TICKED };
// The scribbles: [column, width] of the words in the two rows of a line.
const SCRIBBLES = [[[10, 7], [19, 6], [10, 11]], [[10, 4], [16, 9], [10, 8]], [[10, 10], [22, 3], [10, 5]], [[10, 6], [18, 4], [10, 13]]];

const half = s => Math.max(1, Math.round(s / 2));

// One line with its top's middle at (x, y).
export function drawLine(line, now) {
  const { edge: EDGE, tick: TICK, ticked: TICKED } = line.inks ?? PAINT, age = now - line.at, k = clamp(age / 170, 0, 1);
  if (age < 0) return;
  const out = line.left ? (now - line.left) / GONE : 0, ctx = env.ctx, u = half(line.s), a = ctx.globalAlpha;
  if (out >= 1) return;
  const W = Math.max(4, Math.round(WIDE * popIn(k))), give = line.ticked ? Math.round(Math.max(0, 1 - Math.abs((now - line.ticked) / 90 - 1)) * u) : 0;
  const X = Math.round(line.x - (W * u) / 2), Y = Math.round(line.y + give + (line.stays ? 0 : out * out * 14 * line.s));
  const box = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(X + c * u, Y + r * u, w * u, h * u); };
  ctx.globalAlpha = a * (1 - out);
  box(1, 0, W - 2, HIGH, EDGE); box(0, 1, W, HIGH - 2, EDGE); box(1, 1, W - 2, HIGH - 2, line.ticked ? TICKED : PAPER);
  if (k >= 1) {
    box(2, 2, 5, 5, line.ticked ? TICK : EDGE); if (!line.ticked) box(3, 3, 3, 3, PAPER);
    const [one, two, three] = SCRIBBLES[line.i % SCRIBBLES.length], ink = line.ticked ? DONE : INK;
    box(one[0], 2, one[1], 2, ink); box(two[0], 2, two[1], 2, ink); box(three[0], 5, three[1], 2, ink);
    if (line.ticked) {
      box(9, 4, 17, 1, EDGE);
      for (const [c, r] of CHECK) box(4 + c, 4 + r, 1, 1, '#FFFFFF');
    }
  }
  ctx.globalAlpha = a;
}

export default {
  // (It leaps out of the way of a big attack, or comes down: getaway.js.)
  leaves(me, x, y, lands) {
    fx.burst(x, y, me.s, [EDGE, PAPER, TICKED], lands ? 6 : 12, 10, 0, 340);
    if (lands) fx.emit({ kind: 'sprite', art: CHECK, x, y: y - heightOf(me) - 3 * me.s, vy: -5 * me.s, life: 620, scale: half(me.s) });
  },
  label: 'To-do stairs',
  size: 'big',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), x0 = me.x, y0 = me.y, stood = placeOn(from, x0, y0), dir = Math.sign(end.x - x0) || me.face || 1;
    const list = { kind: 'todoSteps', owner: me, lines: [], done: false, draw(now) {
      for (const line of list.lines) drawLine(line, now);
      if (list.done && list.lines.every(l => l.left && now - l.left > GONE)) props.delete(list);
    } };
    props.add(list);
    // The last line hangs a little over where it's going, the others on a slight curve up to it.
    const tall = heightOf(me, s1), last = { x: end.x, y: Math.max(tall, end.y - 7 * s1) };
    const dist = Math.hypot(last.x - x0, last.y - y0), n = clamp(Math.round(dist / (EVERY * s0)), 2, MOST), lift = Math.min(12 * s0, dist * 0.1);
    const start = clockNow();
    const placed = t => { const q = stood(); return { x: lerp(q.x, last.x, t), y: Math.max(tall, lerp(q.y, last.y, t) - Math.sin(Math.PI * t) * lift) }; };
    for (let i = 1; i <= n; i++) list.lines.push({ i, ...placed(i / n), s: Math.round(lerp(s0, s1, i / n)), at: start + 70 * i });
    // One hop onto `to()`, over the higher of the two ends.
    const hop = async (to, ms, s) => {
      const from = { x: me.x, y: me.y, s: me.s };
      let goal = to();
      await animate(ms, g, t => {
        goal = to() || goal;
        me.x = lerp(from.x, goal.x, t); me.y = lerp(from.y, goal.y, t);
        me.jump = 4 * (4 * from.s + Math.max(0, from.y - goal.y) * 0.25) * t * (1 - t);
        me.s = Math.round(lerp(from.s, s, t));
      });
      me.jump = 0;
      pulse(me, 'squash');
    };
    const tick = async (line, ms) => {
      line.ticked = clockNow();
      p.armL = p.armR = 'side'; p.eyes = 'closed';
      fx.star(line.x + 6 * line.s, line.y - line.s, 260, { color: '#7FE0A2' });
      await wait(ms, g);
    };
    let on = null;
    const step = async (line, ms, rest) => {
      p.armL = p.armR = 'up'; p.eyes = line.y < me.y - 3 * me.s ? 'up' : dir > 0 ? 'right' : 'left';
      if (on) on.left = clockNow();
      await hop(() => line, ms, line.s);
      on = line;
      await tick(line, rest);
    };
    try {
      p.eyes = 'up';
      await settingOff(g, from, stood, g => animate(200 + 70 * n, g, () => { for (const line of list.lines) Object.assign(line, placed(line.i / n)); }));
      for (const line of list.lines.slice(0, n)) await step(line, clamp(dist / n / s0 * 13, 230, 340), 90);
      // All done! And there's one more.
      end = spotPoint(me, spot) || end;
      p.eyes = 'closed'; p.armL = p.armR = 'up';
      await wait(240, g);
      const over = Math.min(tall + 6 * s1, last.y - tall);
      if (over > 8 * s1) {
        const more = { i: n + 1, x: end.x, y: last.y - over, s: s1, at: clockNow() };
        list.lines.push(more);
        p.eyes = 'wide'; p.armL = p.armR = 'side';
        await wait(300, g);
        p.eyes = 'up';
        await wait(260, g);
        await step(more, 360, 200);
      }
      on.left = clockNow(); on.stays = true;             // (it goes out where it hangs: it comes down past it)
      list.done = true;
      p.armL = p.armR = 'up'; p.eyes = 'down';
      await hop(() => spotPoint(me, spot) || end, 340, s1);
      fx.puff(me.x, me.y, s1);
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      await wait(140, onSpot(g, spot));
    } finally {
      for (const line of list.lines) line.left ||= clockNow();
      list.done = true;
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
  },
};
