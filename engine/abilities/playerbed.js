// Guarding the bed (the player skins), with someone else on screen: it sits down under its patchwork
// blanket, sees who's coming for it, and builds a wall of cushions to either side. Safe; it shuts its
// eyes. The other one takes the wall apart from outside, one cushion after the other, and stands very
// still with one over its head when an eye opens. Then it's in, and has the blanket. It's pulled one
// way and the other, until it gives, and it's big enough for two. They sleep in it side by side, with
// the wall round both: the cushions are where the other one put them, on its far side.
//
// Made of its own cushions and blanket (playerbox.js, playerfort.js). Anyone not too big can be the
// other one. guardBed() is the whole of it, with both run tokens. Whenever one of them is called away
// it all tumbles down.

import { clockNow } from '../clock.js';
import { env, animate, wait, lerp, rand, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { HIGH, LONG } from './playerblocks.js';
import { cushion, drawCushion, toss, carry, tumble, dust, letGoOf, meanwhile, look, halfOf, highOf, handsOf, asTwo, placeAt, partnerFor } from './playerbox.js';
import { roomFor, patchwork, breathing, sitDown } from './playerfort.js';
import { walkOver } from './pond.js';

const AGAIN = 6 * 60000;          // this seldom at most, whoever starts it (ms, at normal activity)
// All in its pixels, from where it sits.
const OWN = 7.5;                  // the bed's half, for itself
const WALL = OWN + LONG / 2;      // the middle of a wall beside it
const TALL = 24;
const COZY = 5.4;                 // how high the blanket is
let last = -Infinity;

const fits = (me, o) => halfOf(me, o) <= 9 && highOf(me, o) <= 22;

// Where the bed goes, with the other one on its side d (1 right, -1 left): { ledge, x, d } or null.
export function bedSpot(me, o) {
  const near = Math.sign(o.x - me.x) || 1, there = OWN + 2 * halfOf(me, o) + 3 + 2 * LONG, here = OWN + LONG + 1;
  for (const d of [near, -near]) {
    const spot = roomFor(me, d > 0 ? here : there, d > 0 ? there : here, TALL, [o]);
    if (spot) return { ...spot, d };
  }
  return null;
}

function bedProp(me, at, d) {
  const stack = side => [0, 1].map(k => cushion(me, k + (side > 0 ? 2 : 0), side * WALL, HIGH * (k + 0.5)));
  const bed = { kind: 'cushionbed', owner: null, mine: stack(-d), wall: stack(d), l: -OWN, r: OWN, high: 0, asleep: false, at };
  bed.drawFront = now => {
    const o = at(), s = me.s, ctx = env.ctx;
    const paint = (color, l, low, w, h) => { ctx.fillStyle = color; ctx.fillRect(Math.round(o.x + l * s), Math.round(o.y - (low + h) * s), Math.round((l + w) * s) - Math.round(l * s), Math.round(h * s)); };
    if (bed.high > 0.3) patchwork(me, paint, bed.l, bed.r, bed.high + (bed.asleep ? breathing(me, now) : 0));
    for (const c of [...bed.mine, ...bed.wall]) drawCushion(me, at, c);
  };
  bed.falls = () => {
    if (!props.has(bed)) return;
    props.delete(bed);
    tumble(me, at, [...bed.mine, ...bed.wall]);
    const s = me.s, o = at();
    if (bed.high > 1) for (let k = 0; k < 12; k++) fx.emit({ kind: 'square', x: o.x + rand(bed.l, bed.r) * s, y: o.y - rand(1, 5) * s, vx: rand(-9, 9) * s, vy: -rand(3, 10) * s, g: 24 * s, life: rand(320, 620), size: rand(0.8, 1.4), color: me.look.color('@main', k, 0, clockNow()), fade: 1 });
  };
  props.add(bed);
  return bed;
}

// Along its surface to x() on screen, in little steps.
async function scoot(g, x, ms, steps = 2) {
  const me = g.me, x0 = me.x;
  me.moving = true;
  try { await animate(ms, g, t => { me.x = lerp(x0, x(), easeInOut(t)); me.jump = Math.abs(Math.sin(t * Math.PI * steps)) * 1.5 * me.s; }); } finally { me.moving = false; me.jump = 0; }
  const q = me.anchor?.ledge.geom?.();
  if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
}

export async function guardBed([mine, others]) {
  const me = mine.me, o = others.me, p = me.pose, s = me.s;
  const [g, h] = asTwo(mine, others);
  let bed = null;
  standHere(me); standHere(o);
  const spot = bedSpot(me, o);
  if (!spot) return;
  try {
    const { d } = spot, w = halfOf(me, o), arm = d > 0 ? 'armR' : 'armL', at = placeAt(spot), dx = spot.x - spot.ledge.geom().x1;
    const outside = OWN + LONG + w + 1, inside = OWN + 1 + w, far = outside + w + 1 + LONG / 2, x = u => at().x + d * u * s;
    // The other one comes along; it sits down, and up with the blanket.
    const comes = meanwhile((async () => { await wait(350, h); await travelTo({ ledge: spot.ledge, dx: dx + d * outside * s, rest: 'stand' }, h); setShape(o, 'normal', 'front'); look(o, -d); })());
    if (Math.abs(spot.x - me.x) > 1) await walkOver(g, spot.ledge, spot.x);
    setShape(me, 'normal', 'front');
    await wait(120, g);
    sitDown(me);
    bed = bedProp(me, at, d);
    await animate(300, g, t => { bed.high = COZY * easeOut(t); });
    p.eyes = 'closed';
    await comes;
    // A nice blanket, that. It's noticed.
    pulse(o, 'stretch');
    await wait(260, g);
    look(me, d);
    await wait(420, g);
    // So: a wall there, and one on the other side as well.
    for (const c of [...bed.wall, ...bed.mine]) {
      const key = c.x > 0 ? 'armR' : 'armL', a = at();
      p[key] = 2.6;
      await wait(50, g);
      meanwhile(toss(g, c, { x: a.x + Math.sign(c.x) * 4 * s, y: a.y - 13 * s }, { ms: 230, over: 5, spin: -Math.sign(c.x) * 3.14 }).then(() => { dust(me, at, c.x); if (c === bed.wall[1]) pulse(o, 'squash'); }));
      await animate(100, g, t => { p[key] = lerp(2.6, 0.4, easeOut(t)); });
      p[key] = 'none';
      look(me, c.x);
    }
    handsOf(me, 'none');
    await wait(240, g);
    look(me, 0);
    await wait(180, g);
    p.eyes = 'closed';
    await wait(380, g);
    // The other one takes the top one off... an eye opens. It isn't doing anything.
    const [low, top] = bed.wall, over = () => highOf(me, o) + HIGH / 2 - 0.5;
    look(o, -d); handsOf(o, 'up');
    await carry(g, me, at, top, d * outside, over(), { ms: 300, over: 3 });
    pulse(o, 'squash');
    await wait(130, g);
    look(me, d);
    look(o, d); handsOf(o, 'side');
    await wait(760, g);
    look(o, 0);
    await wait(160, g);
    p.eyes = 'closed';
    await wait(330, g);
    look(o, d);
    await carry(g, me, at, top, d * far, HIGH / 2, { ms: 300, over: 3 });
    dust(me, at, top.x);
    await wait(90, g);
    look(o, -d); handsOf(o, 'up');
    await carry(g, me, at, low, d * far, HIGH * 1.5, { ms: 420, over: over() + 2 });
    handsOf(o, 'side');
    await wait(110, g);
    // In it goes, the wall right behind it, and has the blanket.
    await Promise.all([scoot(h, () => x(inside), 420), animate(420, g, t => { low.x = top.x = d * lerp(far, inside + w + 1 + LONG / 2, easeInOut(t)); })]);
    sitDown(o);
    const full = OWN + 2 * w + 2, ends = (a, b) => { bed.l = d > 0 ? a : -b; bed.r = d > 0 ? b : -a; };   // (a: its own end, b: the other one's)
    const high = Math.min(COZY, Math.max(3.4, highOf(me, o) * 0.5));
    const pull = (a, b, ms) => { const from = d > 0 ? [bed.l, bed.r] : [-bed.r, -bed.l], up = bed.high; return animate(ms, g, t => { const e = easeOut(t); ends(lerp(from[0], a, e), lerp(from[1], b, e)); bed.high = lerp(up, high, t); }); };
    await wait(80, g);
    handsOf(me, 'side');
    await pull(OWN - 2, full, 230);
    o.pose.eyes = 'closed';
    await wait(300, g);
    // Cold. It looks where the blanket is, and pulls it back.
    look(me, 0);
    await animate(260, g, t => { const a = 0.18 * Math.abs(Math.sin(t * 22)); p.armL = a; p.armR = a; });
    look(me, d);
    await wait(230, g);
    p[arm] = 1.3;
    await pull(-OWN, OWN + 1, 170);
    look(o, 0);
    await wait(230, g);
    look(o, -d);
    await wait(120, g);
    await pull(OWN - 5, full, 170);
    // Both of them, now. It gives, and gives.
    await animate(560, g, t => { const k = Math.sin(t * 34) * 1.3 * (1 - t * 0.5); ends(lerp(OWN - 5, -1, t) + k, full - 2 + k); });
    await pull(-OWN - 0.5, full + 0.5, 130);
    pulse(me, 'squash'); pulse(o, 'squash'); sitDown(me); sitDown(o);
    fx.star(x(full / 2 - OWN / 2), at().y - (high + 3) * s, 420);
    handsOf(me, 'none');
    ends(-OWN, full);
    // Oh. Well, then.
    await wait(520, g);
    look(me, 0); look(o, 0);
    await wait(200, g);
    p.eyes = 'closed';
    await wait(240, g);
    o.pose.eyes = 'closed';
    bed.asleep = true;
    for (let k = 0; k < 6; k++) {
      await wait(rand(520, 700), g);
      const m = k % 2 ? o : me;
      fx.zed(m.x + 4 * s, at().y - (m === me ? 15 : highOf(me, o)) * s, s);
    }
    // Slept well, both.
    bed.asleep = false;
    look(o, 0);
    await wait(260, g);
    look(me, 0);
    await wait(260, g);
    look(me, d); look(o, -d);
    await wait(300, g);
    bed.falls();
    for (const m of [me, o]) { sitDown(m, false); setShape(m, 'stretch'); handsOf(m, 'up'); }
    await wait(420, g);
    for (const m of [me, o]) { setShape(m, 'normal'); handsOf(m, 'side'); look(m, 0); }
    await wait(300, g);
  } finally {
    bed?.falls();
    await letGoOf([mine, others]);
  }
}

export default {
  label: 'Shares its bed, after a while',
  async idle(g) {
    const me = g.me;
    if (!me.anchor || g.together) return;
    if (me.idle && clockNow() - last <= AGAIN * gatherings().wait) return;
    const o = partnerFor(me, o => fits(me, o) && bedSpot(me, o));
    if (o && hooks.playWith?.(me, [o], guardBed)) last = clockNow();
  },
};
