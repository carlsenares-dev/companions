// A cassette's works (Mixtape): its reels turning, the little tape deck sign over its head, its two
// sides, and the tape itself, which is brown, thin and gets everywhere. Not an ability itself: its
// moves share this.
//
// The rims of its reels are drawn in four letters round and round, "1" to "4", with "1" a lighter
// tooth; which letter is drawn as which turns them (pose.swap, rig.js), either way round. Side B
// is a form (pose.form "sideb"), so it stays on it until it turns itself over again.

import { env, tick, wait, rand, pick } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';

export const sideOf = me => (me.pose.form === 'sideb' ? 'B' : 'A');
const ink = (me, letter) => me.look.color('@' + letter, 0, 0, 0);

// ---------- its reels ----------
const SWAPS = [0, 1, 2, 3].map(n => Object.fromEntries([0, 1, 2, 3].map(i => [i + 1, String(((i - n + 4) % 4) + 1)])));
// Turns its reels by `by` cells of their rims (forward, or back when it's negative). They stay where they stop.
export function turnReels(me, by) {
  me.reelTurn = ((me.reelTurn || 0) + by) % 4;
  me.pose.swap ??= () => SWAPS[((Math.floor(me.reelTurn) % 4) + 4) % 4];
}
// Reels running by themselves at `rate` cells a second (change it as they run), until stop().
export function runReels(g, rate) {
  const run = { rate, on: true, stop() { run.on = false; } };
  (async () => {
    for (let last = clockNow(); run.on;) {
      await tick(g);
      const now = clockNow();
      if (run.on) turnReels(g.me, run.rate * Math.min(0.1, (now - last) / 1000));
      last = now;
    }
  })().catch(() => {});                    // (the move they ran for was cut short)
  return run;
}

// ---------- the sign over its head ----------
const SIGNS = {
  play: ['#..', '##.', '###', '##.', '#..'],
  forward: ['#..#..', '##.##.', '######', '##.##.', '#..#..'],
  back: ['..#..#', '.##.##', '######', '.##.##', '..#..#'],
  stop: ['....', '####', '####', '####', '####'],
};
// A little key like a tape deck's over its head, in its own colors: 'play', 'forward', 'back' or 'stop'.
export function signProp(me, kind) {
  const sign = { kind: 'tapesign', owner: me, show: kind, t0: clockNow(), drawFront(now) {
    const rows = SIGNS[sign.show], w = rows[0].length + 4, h = rows.length + 4, s = me.s, ctx = env.ctx;
    const pop = Math.min(1, (now - sign.t0) / 110), x = Math.round(me.x - w * s / 2);
    const y = Math.max(s, Math.round(me.y - me.jump - (me.shape.bh + me.shape.leg + h + 1 + 2 * pop) * s));
    const box = (c, r, cw, ch, color) => { ctx.fillStyle = color; ctx.fillRect(x + c * s, y + r * s, cw * s, ch * s); };
    box(1, 0, w - 2, h, ink(me, 'D')); box(0, 1, w, h - 2, ink(me, 'D'));
    const lit = kind === 'stop' || Math.floor((now - sign.t0) / 180) % 3 < 2 ? ink(me, 'L') : ink(me, 's');
    rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '#') box(c + 2, r + 2, 1, 1, lit); }));
  } };
  props.add(sign);
  return sign;
}

// ---------- its two sides ----------
// Over it turns, like a page: narrower, edge-on, and round again with the other side to the front.
export async function flipOver(g, ms = 75) {
  const me = g.me, p = me.pose;
  const show = (shape, view, face) => { setShape(me, shape, view, face); snapShape(me); };
  try {
    show('side', 'side', 1);
    await wait(ms, g);
    p.variant = 'edge';
    show('normal', 'front');
    await wait(ms, g);
    p.form = p.form === 'sideb' ? null : 'sideb';
    p.variant = null;
    show('side', 'side', -1);
    await wait(ms, g);
  } finally {
    p.variant = null;
    show('normal', 'front', 1);
  }
}

// ---------- notes ----------
const noteIn = color => pick(NOTES).map(([c, r]) => [c, r, color]);
// A note floating up out of it, in one of its label's colors.
export function note(me, { slow = false } = {}) {
  const s = me.s, k = slow ? 0.55 : 1, side = rand(-1, 1);
  fx.emit({ kind: 'sprite', art: noteIn(ink(me, pick(['C', 'T', 'X', 'I']))), x: me.x + side * 9 * s, y: me.y - me.jump - (me.shape.bh + 5) * s,
    vx: side * 4 * k * s, vy: -7 * k * s, life: 1300 / k, scale: Math.max(1, Math.round(s * 0.6)), wobble: true });
}
// ...and one flying back in, for a tape running backwards.
export function noteBack(me) {
  const s = me.s, a = rand(0.15, 0.85) * Math.PI, far = rand(11, 15) * s, ms = 380;
  const x = me.x + Math.cos(a) * far, y = me.y - 9 * s - Math.sin(a) * far;
  fx.emit({ kind: 'sprite', art: noteIn(ink(me, pick(['C', 'T', 'X', 'I']))), x, y, vx: (me.x - x) / ms * 1000, vy: (me.y - 9 * s - y) / ms * 1000,
    life: ms, scale: Math.max(1, Math.round(s * 0.6)) });
}

// ---------- the tape ----------
// Draws tape along points [x, y] (screen pixels), one of its pixels wide, with a shine running along it.
export function drawTape(me, points, now) {
  const s = me.s, ctx = env.ctx, dark = ink(me, 'B'), light = ink(me, 'b'), done = new Set();
  let n = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i], steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / s));
    for (let k = 0; k <= steps; k++) {
      const x = Math.round((x0 + (x1 - x0) * k / steps) / s) * s, y = Math.round((y0 + (y1 - y0) * k / steps) / s) * s, key = x + ',' + y;
      if (done.has(key)) continue;
      done.add(key);
      ctx.fillStyle = (n++ + Math.floor(now / 90)) % 6 < 2 ? light : dark;
      ctx.fillRect(x, y, s, s);
    }
  }
}
