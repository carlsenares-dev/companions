// It worries, and then it breathes (Unread): it looks down at its number, and there's one more. And
// another. They come faster and faster, it's up on its toes, its brows are up, it's in a sweat, and
// at "9+" there's nothing for it: eyes shut. In... and out. With every breath out some of them are
// gone, and after the third there's nothing left but a smile. Oh, that's good.

import { clockNow } from '../clock.js';
import { may, env, wait, animate, lerp, rand, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { LOTS, worriesOf, count, setCount, relieved } from './worries.js';

const AGAIN = 3 * 60000;         // calm for at least this long after it (ms)
const BREATHS = [6, 3, 0];       // what's left of them after each breath out
const AIR = ['#CFE6F7', '#E6F2FB', '#B9D9F0'];

// The air it breathes: a soft round of it behind it, `r` of its pixels across the middle, growing
// as it breathes in.
const AROUND = '#A9CBEA';     // and of a small quiet breath, seen on white, too
function airProp(me, smooth = false) {
  const air = { kind: 'air', owner: me, r: 0, alpha: 0, draw() {
    if (air.alpha <= 0) return;
    const ctx = env.ctx, s = me.s, y0 = me.y - (me.shapes.normal.bh / 2 + me.shapes.normal.leg) * s, r = smooth ? 9 : Math.round(air.r);
    if (smooth) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, env.W, me.y); ctx.clip();
      ctx.translate(me.x, y0); ctx.scale(air.r / r, air.r / r);
    }
    ctx.globalAlpha *= air.alpha;
    ctx.fillStyle = smooth ? AROUND : AIR[0];
    for (let k = -r; k <= r; k++) {
      const half = Math.round(Math.sqrt(Math.max(0, (r + 0.4) ** 2 - k * k)));
      if (smooth) ctx.fillRect((-half - 0.5) * s, (k - 0.5) * s, (2 * half + 1) * s, s);
      else if (y0 + k * s < me.y) ctx.fillRect(Math.round(me.x - half * s), Math.round(y0 + k * s), (2 * half + 1) * s, s);
    }
    ctx.globalAlpha /= air.alpha;
    if (smooth) ctx.restore();
  } };
  if (smooth) air.layer = -1;
  props.add(air);
  return air;
}

// A drop of sweat off its brow.
export const sweat = (me, side) => fx.emit({ kind: 'sprite', art: [[0, 0, '#9AD4F5'], [0, 1, '#6DB9EA'], [1, 1, '#6DB9EA'], [0, 2, '#6DB9EA'], [1, 2, '#6DB9EA']],
  x: me.x + side * 7 * me.s, y: me.y - 13 * me.s, vx: side * 5 * me.s, vy: -5 * me.s, g: 26 * me.s, life: 620, scale: Math.max(1, Math.round(me.s * 0.7)) });

// Up it goes, one at a time, faster and faster, to `to`: up on its toes, looking about for help.
export async function fret(g, to = LOTS, { first = 420, last = 110 } = {}) {
  const me = g.me, p = me.pose, from = count(me);
  for (let n = from + 1; n <= to; n++) {
    const k = (n - from) / Math.max(1, to - from);
    setCount(me, n);
    if (n >= 3) p.variant = 'worry';
    p.eyes = n % 2 ? 'left' : 'right';
    if (n >= 5) sweat(me, n % 2 ? 1 : -1);
    await wait(lerp(first, last, k), g);
  }
}

export function exhale(me, s, half = 6) {
  for (const side of [-1, 1]) fx.emit({ kind: 'square', x: me.x + side * half * s, y: me.y - 8 * s, vx: side * rand(9, 15) * s, vy: rand(-3, 2) * s, life: rand(380, 620), size: rand(0.6, 1), color: AIR[Math.floor(rand(0, 3))], shrink: true, fade: 0.9 });
}

// One breath, in and out, with `left` of its worries left after it.
async function breathe(g, air, left) {
  const me = g.me, p = me.pose, s = me.s, from = count(me);
  p.eyes = 'closed'; p.armL = p.armR = 0.7;
  setShape(me, 'squash');
  me.target.leg = me.shapes.normal.leg;                    // filling up, not ducking
  await animate(950, g, t => { air.r = lerp(8, 13, easeInOut(t)); air.alpha = 0.55 * Math.min(1, t * 2); });
  await wait(220, g);
  p.armL = p.armR = 'side';
  setShape(me, 'normal');
  let next = 0;
  await animate(1150, g, t => {
    air.r = lerp(13, 8, easeInOut(t)); air.alpha = 0.55 * Math.min(1, (1 - t) * 2);
    setCount(me, Math.round(lerp(from, left, Math.min(1, t * 1.25))), { quiet: true });
    if (t < 0.7 && clockNow() > next) {
      next = clockNow() + 80;
      exhale(me, s);
    }
  });
}

// Three slow breaths lift its arms and open a small circle of air.
async function quiet(g) {
  const me = g.me, p = me.pose, { eyes, armL, armR } = p;
  if (!me.anchor) return;
  const air = airProp(me, true);
  try {
    for (let k = 0; k < 3; k++) {
      p.eyes = 'center';
      await animate(1300, g, t => {
        const q = easeInOut(t);
        air.r = lerp(6, 9, q); air.alpha = 0.55 * q;
        p.armL = p.armR = -0.32 * q;
      });
      p.eyes = 'closed';
      await animate(1550, g, t => {
        const q = 1 - easeInOut(t);
        air.r = lerp(6, 9, q); air.alpha = 0.55 * q;
        p.armL = p.armR = -0.32 * q;
      });
      await wait(250, g);
    }
  } finally {
    props.delete(air);
    Object.assign(p, { eyes, armL, armR });
  }
}

export default {
  label: 'Deep breath',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s, w = worriesOf(me);
    if (!me.anchor || (me.idle && clockNow() - (w.breathed ?? -Infinity) < AGAIN)) return;
    standHere(me);
    setShape(me, 'normal', 'front');
    w.breathed = clockNow();
    const air = airProp(me);
    try {
      p.eyes = 'down';
      await wait(700, g);
      await fret(g);
      // Far too many. A shiver all through it.
      p.eyes = 'wide'; p.armL = p.armR = 'up';
      me.rotAround = 'feet';
      await animate(700, g, t => { me.rot = 0.05 * Math.sin(t * Math.PI * 14) * (1 - t * 0.4); });
      me.rot = 0;
      p.variant = null; p.eyes = 'closed'; p.armL = p.armR = 'side';
      await wait(350, g);
      for (const left of BREATHS) await breathe(g, air, left);
      // Nothing left at all.
      relieved(me);
      fx.heart(me.x + 5 * s, me.y - 16 * s, s);
      await animate(1900, g, t => { me.rot = 0.06 * Math.sin(t * Math.PI * 4) * (1 - t); });
      relieved(me, false);
      p.eyes = 'center';
      await wait(300, g);
    } finally {
      props.delete(air);
      Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side' });
      me.rot = 0;
      if (count(me) > 1) setCount(me, 1, { quiet: true });  // cut short: it has its mind on something else now
      w.sign = null;
      setShape(me, 'normal', 'front');
    }
  },
};
