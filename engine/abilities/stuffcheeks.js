// Stuffing its cheeks, like a hamster. Now and then a sunflower seed or two turns up in front of it:
// it patters over, sits up holding each one in its paws (its "seed" look) and pushes it into a cheek,
// which puffs out (its "cheek" look, then "stuffed"), and it goes about like that with its cheeks
// full (its form, which it keeps: shapeshift.js) until, another time, it takes a seed back out and
// nibbles it in its paws, quick little bites, bits of shell flying (its "nibble" look), or empties
// them into its bedding (bedding.js). A pest goes into a cheek too: it wriggles in there a moment,
// the hamster pulls a face and spits it out, ptoo, and it lands on its back. In a duel the other
// one is stuffed in, too, as far as it goes: it sticks out of its mouth, struggling, until it's spat out.

import { clamp, lerp, rand, chance, wait, animate } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { miteTo, killMite, standHere } from '../acts.js';
import * as fx from '../particles.js';
import { props } from '../stage.js';
import { shove, ledgeOf, groundOf } from './weapons.js';
import { grab, homeOf, inside, put, sizeOf, throwOut } from './caught.js';
import { snackProp, appear, crumbs, SEED } from './snack.js';

const MOUTH = [7, 7];            // its mouth in its front drawing (seeds go in, pests come out)
const CHEEK = [12, 7];           // the cheek that fills first

export const cheeksFull = me => me.pose.form === 'cheek' || me.pose.form === 'stuffed';

// Facing you (sitting up), after a moment to turn.
async function faceYou(g) {
  if (g.me.view === 'front') return;
  setShape(g.me, 'normal', 'front');
  await wait(260, g);
}

// One more seed in: a cheek puffs out (the other one next), with a twinkle.
async function stuffIn(g) {
  const me = g.me, p = me.pose;
  p.variant = null;
  p.form = p.form === 'cheek' || p.form === 'stuffed' ? 'stuffed' : 'cheek';
  pulse(me, 'squash');
  const c = pointOf(me, CHEEK);
  fx.star(c.x + me.s, c.y - 2 * me.s, 380);
  await wait(320, g);
}

// A seed or two turn up beside it on its surface; it gathers them into its cheeks.
async function gather(g) {
  const me = g.me, s = me.s, p = me.pose, base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q) return;
  standHere(me);
  const lo = q.x1 + 8 * s, hi = q.x2 - 8 * s, side = me.x + 22 * s < hi ? 1 : me.x - 22 * s > lo ? -1 : 0;
  if (!side) return;
  const seeds = (chance(0.6) ? [11, 19] : [14]).map(d => snackProp(me, 'seed', { ledge: base, x: clamp(me.x + side * d * s, lo, hi), y: q.y, s }));
  try {
    for (const seed of seeds) { appear(seed); await wait(240, g); }
    // Ooh.
    p.eyes = side > 0 ? 'right' : 'left';
    pulse(me, 'stretch');
    await wait(450, g);
    for (const seed of seeds) {
      const at = base.geom();
      if (!at) return;
      await travelTo({ ledge: base, dx: seed.x - side * 4 * s - at.x1, rest: 'stand' }, g, 'walk');
      await faceYou(g);
      // Up in its paws, and into a cheek.
      props.delete(seed);
      p.variant = p.form === 'cheek' ? 'cheekseed' : 'seed';
      await wait(420, g);
      await stuffIn(g);
    }
  } finally { for (const seed of seeds) props.delete(seed); p.variant = null; }
  // Pleased with itself.
  p.eyes = 'closed';
  fx.heart(me.x, me.y - 13 * s, s);
  await wait(700, g);
  p.eyes = 'center';
}

// One seed back out of its cheek, nibbled in its paws.
async function nibble(g) {
  const me = g.me, s = me.s, p = me.pose;
  standHere(me);
  await faceYou(g);
  p.form = null;
  p.variant = 'seed';
  pulse(me, 'squash');
  await wait(380, g);
  for (let k = 0; k < 10; k++) {
    p.variant = k % 2 ? 'nibble' : 'seed';
    if (k % 2) { const m = pointOf(me, MOUTH); crumbs(m.x, m.y + s, s, 'seed', 2); }
    await wait(k % 4 === 3 ? 260 : 110, g);
  }
  // All gone: a lick of its lips.
  p.variant = null; p.eyes = 'closed';
  await wait(450, g);
  p.eyes = 'center';
}

// Empties its cheeks: its paws push the seeds out in a little shower (into its bedding, say).
export async function emptyCheeks(g) {
  const me = g.me, s = me.s, p = me.pose;
  if (!cheeksFull(me)) return;
  await faceYou(g);
  const m = pointOf(me, MOUTH);
  p.variant = 'spit';
  for (let k = 0; k < (p.form === 'stuffed' ? 5 : 2); k++) {
    fx.emit({ kind: 'sprite', art: SEED, x: m.x, y: m.y, vx: rand(-14, 14) * s, vy: -rand(8, 14) * s, g: 70 * s, life: 520, scale: s });
    await wait(90, g);
  }
  p.form = null; p.variant = null;
  pulse(me, 'squash');
  await wait(200, g);
}

// In a duel: in it goes feet first, one push for each cheek, and the rest of it sticks out at the side. Ptoo.
async function stuffOther(g, mite, dir) {
  const me = g.me, s = me.s, p = me.pose, F = mite.foe, s0 = mite.s;
  if (!grab(mite)) { p.eyes = 'wide'; await wait(320, g); return; }
  const home = homeOf(mite), { w, h } = sizeOf(F), from = { x: F.x, y: F.y - (h / 2) * s0 };
  // (A flat one goes in as it is, a tall one lying down; `long`: how long it is, the way it goes in.)
  const flat = w > h * 0.9, long = flat ? w : h, lying = flat ? 0 : dir * Math.PI / 2, form = p.form;
  const small = Math.max(1, Math.min(Math.round(s0 * 0.7), Math.floor(11 * s / (flat ? h : w))));
  let it = null, out = 0.42;                                  // (how much of it is still out: 0.5 is all of it)
  try {
    const middle = () => { const m = pointOf(me, MOUTH); return { x: m.x + dir * out * long * small, y: m.y + s }; };
    await animate(280, g, t => { const m = middle(), z = t > 0.5 ? small : s0; put(mite, { x: lerp(from.x, m.x, t), y: lerp(from.y, m.y, t) + (h / 2) * z - 4 * 6 * s * t * (1 - t), s: z, rot: lying * t }); });
    it = inside(me, mite, now => { const m = middle(); return { x: m.x, y: m.y + Math.round(Math.sin(now / 40)) * 0.5 * s, s: small, rot: lying + 0.18 * Math.sin(now / 60), clip: dir > 0 ? { l: pointOf(me, MOUTH).x, t: -1e5, r: 1e5, b: 1e5 } : { l: -1e5, t: -1e5, r: pointOf(me, MOUTH).x, b: 1e5 } }; });
    for (const [cheek, left] of [['cheek', 0.32], ['stuffed', 0.22]]) {
      p.form = cheek; p.eyes = 'closed';
      out = left;
      pulse(me, 'squash');
      await wait(210, g);
    }
    p.eyes = 'wide';
    await wait(110, g);
    // Ptoo.
    const m = middle();
    props.delete(it);
    p.form = null; p.variant = 'spit';
    pulse(me, 'stretch');
    fx.burst(m.x, m.y - 2 * s, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 10, 10, 0, 340);
    await throwOut(g, mite, home, { from: { ...m, s: small, rot: lying }, s: s0, ms: 420, high: 8 });
    mite.down();
    p.variant = null; p.eyes = 'closed';
    await wait(80, g);
  } finally { if (it) props.delete(it); p.form = form; p.variant = null; }
  p.eyes = 'center';
}

export default {
  label: 'Full cheeks',
  size: 'medium',
  idle: g => (cheeksFull(g.me) ? nibble(g) : gather(g)),

  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const ledge = ledgeOf(mite), ground = groundOf(mite);
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 12 * s, 600);
    // A pounce, and it's got it.
    pulse(me, 'sideSquash');
    await wait(120, g);
    await shove(g, me.x + dir * 3 * s, 130);
    setShape(me, 'normal', 'front');
    if (mite.foe) { await stuffOther(g, mite, dir); return; }
    const from = { x: mite.x, y: mite.y }, s0 = mite.s;
    mite.hit = 1;
    mite.ledge = null;
    await animate(360, g, t => {
      const m = pointOf(me, MOUTH);
      mite.x = lerp(from.x, m.x, t); mite.y = lerp(from.y, m.y + s, t) - 4 * 3 * s * t * (1 - t);
      mite.s = Math.max(1, Math.round(s0 * (1 - 0.6 * t)));
    });
    mite.hit = 0;
    mite.alpha = 0;
    // In its cheek, wriggling.
    p.variant = 'cheek';
    pulse(me, 'squash');
    for (let k = 0; k < 5; k++) { p.variant = k % 2 ? 'stuffed' : 'cheek'; await wait(130, g); }
    // That's not a seed. A face, and ptoo.
    p.variant = 'cheek'; p.eyes = 'closed';
    await wait(380, g);
    p.variant = 'spit'; p.eyes = 'wide';
    pulse(me, 'stretch');
    const m = pointOf(me, MOUTH), q = ledge?.geom();
    const land = { x: q ? clamp(m.x + dir * 20 * s, q.x1 + 2 * s, q.x2 - 2 * s) : m.x + dir * 20 * s, y: q ? q.y : ground };
    mite.alpha = 1;
    await animate(520, g, t => {
      mite.x = lerp(m.x, land.x, t); mite.y = lerp(m.y, land.y, t) - 4 * 9 * s * t * (1 - t);
      mite.s = Math.round(lerp(s0 * 0.4, s0, Math.min(1, t * 2))) || 1;
      mite.face = Math.floor(t * 8) % 2 ? 1 : -1;             // tumbling
    });
    killMite(mite);
    // Blep.
    p.variant = null; p.eyes = 'closed';
    await wait(350, g);
    p.eyes = 'center';
  },
};
