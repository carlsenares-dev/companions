// Knitting, what the spider does all day: it pulls out two needles and a ball of wool, and click, click,
// click, row by row, something grows in all the colors of its socks, the ball turning and shrinking beside
// it. Now and then it's for a friend close by: a woolly hat with a bobble, which it tosses over onto their
// head, and they wear it for a while. Else it's a long scarf, which it holds up, very pleased, and folds away.

import { may, env, wait, animate, chance, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { whileHere } from './recipient.js';
import { crownOf, friendToDress, wearAWhile } from './wearawhile.js';
import { drawBall, drawStrand, sockColor } from './wool.js';

const NEAR = 70;                 // a friend this close gets the hat (its pixels)
const WORN = 30000;              // ms the friend wears it
const ROWS = 7, WIDE = 3;        // what it knits: a scarf's rows, and how wide it is (its pixels)
const NEEDLE = '#E8DCC8', KNOB = '#C98A5E';

// The hat, its brim's middle at (0, 0): a bobble, stripes in three of its socks' colors, a pale brim.
export const hatPx = (me, wide = false) => {
  const [a, b, c, d] = [0, 2, 4, 7].map(k => sockColor(me, k)), pale = '#FFF6E6';
  const row = (r, from, to, color) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, r, color]);
  const bobble = [...row(-7, -1, 0, d), ...row(-6, -2, 1, d), ...row(-5, -1, 0, d)];
  if (wide) return [...bobble, ...row(-4, -4, 3, a), ...row(-3, -6, 5, d), ...row(-2, -7, 6, a), ...row(-1, -8, 7, d), ...row(0, -8, 7, a)];
  return [...bobble, ...row(-4, -3, 2, a), ...row(-3, -4, 3, b), ...row(-2, -4, 3, c), ...row(-1, -4, 3, a), ...row(0, -5, 4, pale)];
};

export default {
  label: 'Knits',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(220, g);
    const friend = friendToDress(me, NEAR), here = friend && whileHere(friend);
    const q = me.anchor && baseOf(me.anchor).geom(), side = q && me.x + 14 * s > q.x2 ? -1 : 1;
    // Its work, under its chin: the needles crossing, the rows hanging down and, once they reach the
    // floor, running along it away from the ball, the wool coming from the ball.
    const work = { kind: 'knitting', owner: me, rows: 0, click: 0, ball: 0, up: 0, drawFront(now) {
      const ctx = env.ctx, x = Math.round(me.x / s) * s, hang = 2 + Math.round(work.up), y = Math.round(me.y) - (hang + 1) * s;
      const bx = me.x + side * 11 * s, r = 1.2 + 1.8 * work.ball;
      if (work.ball > 0) {
        drawStrand(me, [{ x: bx, y: me.y - r * s }, { x: me.x + side * 8 * s, y: me.y - s }, { x: x + side * 3 * s, y }]);
        drawBall(me, bx, me.y - r * s, r, work.click * 0.7);
      }
      for (let r0 = 0; r0 < Math.floor(work.rows); r0++) {
        const down = Math.floor(work.rows) - 1 - r0, along = down - hang, half = Math.floor(WIDE / 2);   // the newest row is on the needles
        ctx.fillStyle = sockColor(me, r0);
        if (along >= 0) { ctx.fillRect(x - side * (half + 1 + along) * s, Math.round(me.y) - 2 * s, s, 2 * s); continue; }
        ctx.fillRect(x - half * s, y + (down + 1) * s, WIDE * s, s);
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        for (let c = r0 % 2; c < WIDE; c += 2) ctx.fillRect(x + (c - half) * s, y + (down + 1) * s, s, s);
      }
      for (const d of [-1, 1]) for (let k = 0; k < 6; k++) {     // the needles, one ahead of the other in turn
        const lift = Math.floor(work.click) % 2 === (d > 0 ? 1 : 0) ? 1 : 0;
        ctx.fillStyle = k === 5 ? KNOB : NEEDLE;
        ctx.fillRect(x + d * (k - 1) * s, y - (Math.floor(k / 3) - 1 + lift) * s, s, s);
      }
    } };
    props.add(work);
    try {
      await animate(260, g, t => { work.ball = easeOut(t); });
      p.eyes = 'down';
      const rows = friend ? 5 : ROWS;
      for (let k = 0; k < rows * 3; k++) {
        work.click++; work.rows = (k + 1) / 3; work.ball = 1 - 0.75 * (k + 1) / (rows * 3);
        if (k === Math.floor(rows * 1.5)) { p.eyes = 'center'; p.blink = true; await wait(140, g); p.blink = false; p.eyes = 'down'; }
        await wait(125, g);
      }
      p.eyes = 'center';
      if (here?.() && free(me, friend) && may(g, 'medium', [friend])) { props.delete(work); await gift(g, friend); return; }
      // Up it goes to look at: a scarf!
      work.ball = 0;
      await animate(280, g, t => { work.up = 5 * easeOut(t); });
      pulse(me, 'stretch');
      for (const d of [-1, 1, 0]) { fx.star(me.x + d * 6 * s, me.y - (12 - Math.abs(d) * 4) * s, 420); await wait(150, g); }
      p.eyes = 'closed';
      await wait(620, g);
      await animate(240, g, t => { work.rows = ROWS * (1 - t); });
    } finally { props.delete(work); p.eyes = 'center'; p.blink = false; }
    await wait(240, g);
  },
};

// The hat sails over onto the friend's head, a heart, and it keeps it on for a while.
export async function gift(g, friend) {
  const me = g.me, p = me.pose, s = me.s, px = hatPx(me), x0 = me.x, y0 = me.y - 6 * s;
  const here = whileHere(friend);
  const hat = { kind: 'woolhat', owner: me, x: x0, y: y0, drawFront: now => blit(px, hat.x, hat.y, s, now, null) };
  p.eyes = friend.x > me.x ? 'right' : 'left';
  props.add(hat);
  try {
    await animate(360, g, t => { hat.y = y0 - 5 * s * easeOut(t); });
    await wait(180, g);
    const y1 = hat.y;
    await animate(620, g, t => { const top = crownOf(friend); hat.x = x0 + (top.x - x0) * t; hat.y = y1 + (top.y - y1) * t - 36 * s * t * (1 - t); });
  } finally { props.delete(hat); }
  if (!wearAWhile(me, friend, px, WORN, null, here)) { p.eyes = 'center'; return; }
  if (chance(0.9)) fx.heart((me.x + friend.x) / 2, Math.min(me.y, friend.y) - 16 * s, s);
  p.eyes = 'closed';
  await wait(800, g);
  p.eyes = 'center';
}
