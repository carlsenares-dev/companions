// Startled by nothing (Coo). She's pecking about, quite at ease. Nothing happens. She goes straight up in the
// air in a clatter of wings and feathers, hangs there, looks to one side, to the other and down, and there is
// still nothing. So she comes back down, and it never happened.
//
// startle() and settleDown() are shared with her other moves (crumbs.js, cooing.js).

import { clockNow } from '../clock.js';
import { may, wait, animate, lerp, rand, chance, isCurrent, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { beat, clap, feather, feathers, headroom } from './pigeonwings.js';

const HIGH = 20;                            // how high she goes, her pixels
const CRUMB = ['#E9C48A', '#C99A5B'];

// A peck at the ground in front of her, side-on: her head goes down, and up again.
export async function peckAt(g, { ms = 260, onHit = null, depth = 1 } = {}) {
  const p = g.me.pose;
  await animate(ms * 0.4, g, t => { p.nod = depth * t * t; });
  onHit?.();
  await wait(ms * 0.2, g);
  await animate(ms * 0.4, g, t => { p.nod = depth * (1 - t); });
  p.nod = 0;
}

// Straight up, as fast as she can. Leaves her up there, her wings beating (hover, then settleDown).
export async function startle(g, high = HIGH) {
  const me = g.me, p = me.pose, up = headroom(me, high);
  p.nod = 0;
  turnTo(me, 0);
  p.eyes = 'wide';
  pulse(me, 'squash');
  await wait(70, g);
  turnTo(me, 0);
  clap(me);
  feathers(me, 5);
  fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2'], 7, 8, 0, 340);
  let next = 0.25;
  await animate(430, g, t => {
    me.jump = up * easeOut(t) + Math.sin(t * Math.PI * 5) * me.s * (1 - t);
    p.variant = beat(me, clockNow(), 130);
    if (t > next) { next += 0.3; feather(me, me.x + rand(-5, 5) * me.s, me.y - me.jump); }
  });
}
// Hanging there for ms, looking where `eyes` says.
export async function hover(g, ms, eyes) {
  const me = g.me, p = me.pose, up = me.jump;
  p.eyes = eyes;
  await animate(ms, g, t => { me.jump = Math.max(0, up + Math.sin(t * Math.PI * 2) * 1.2 * me.s); p.variant = beat(me, clockNow(), 180); });
  me.jump = up;
}
export async function settleDown(g, ms = 900) {
  const me = g.me, p = me.pose, up = me.jump;
  await animate(ms, g, t => { me.jump = lerp(up, 0, easeInOut(t)); p.variant = beat(me, clockNow(), 210); });
  Object.assign(p, { variant: null, eyes: 'center' });
  me.jump = 0;
  pulse(me, 'squash');
  await wait(140, g);
}
// Whatever cut it short: her wings folded, her feet on the ground.
export function foldUp(g) {
  const me = g.me;
  if (!isCurrent(g)) return;
  me.jump = 0;
  Object.assign(me.pose, { variant: null, eyes: 'center', nod: 0 });
}

// She stops pecking, looks both ways, fluffs up and goes back to her crumbs.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const { target, face } = me, { eyes, nod, variant } = p;
  const peck = () => peckAt(g, { ms: 1400, depth: 0.86 });
  try {
    setShape(me, 'side', 'side', face);
    await wait(600, g);
    await peck();
    await wait(500, g);
    await peck();
    setShape(me, 'normal', 'front');
    await wait(600, g);
    for (const way of ['left', 'right']) {
      p.eyes = way;
      await wait(2000, g);
    }
    p.eyes = 'closed';
    p.variant = 'fluff';
    await animate(2000, g, t => {
      const k = Math.sin(Math.PI * t) ** 2;
      me.target.bw = 13 + Math.round(2 * k);
      me.target.bh = 12 - Math.round(k);
    });
    p.variant = null;
    p.eyes = 'center';
    setShape(me, 'side', 'side', face);
    await wait(600, g);
    await peck();
    setShape(me, 'normal', 'front');
    await wait(600, g);
  } finally {
    me.target = target;
    Object.assign(p, { eyes, nod, variant });
  }
}

export default {
  label: 'Gets scared',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const dir = chance(0.5) ? 1 : -1;
    try {
      setShape(me, 'side', 'side', dir);
      await wait(320, g);
      for (let i = 0; i < 2; i++) {
        await peckAt(g, { onHit: () => { const q = pointOf(me, [14, 11]); fx.burst(q.x, me.y - s, s, CRUMB, 3, 4, 20, 240); } });
        await wait(240 + i * 160, g);
      }
      p.variant = 'lead';
      await wait(150, g);
      p.variant = null;
      await wait(650, g);                    // (nothing happens)
      await startle(g);
      await hover(g, 420, 'left');
      await hover(g, 420, 'right');
      await hover(g, 520, 'down');
      await settleDown(g);
      p.eyes = 'left'; await wait(260, g);
      p.eyes = 'right'; await wait(260, g);
      // It never happened.
      p.eyes = 'closed';
      await animate(420, g, t => { me.rot = 0.06 * Math.sin(t * Math.PI * 6) * (1 - t); });
      me.rot = 0;
      await wait(420, g);
    } finally { foldUp(g); if (isCurrent(g)) me.rot = 0; }
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
