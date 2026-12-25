// Carrying things on its spines, the way hedgehogs do in the old stories: now and then an apple drops
// down beside it with a thud. It's startled into a ball (curlball.js), peeks out, unrolls, sniffs at
// the apple, then curls up again and rolls right over it, and up it comes with the apple stuck on its
// spines (its "apple" form, which it keeps: shapeshift.js), very pleased. Or an autumn leaf comes
// fluttering down and lands on its back, and it keeps that (its "leaf" form). Carrying something
// already, it shakes it off instead: a leaf flutters away, and an apple it eats, bite by bite, down to
// the core. What it carries falls off whenever it curls up (dropLoad: snack.js).

import { clamp, lerp, rand, chance, wait, animate, easeOut } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { snackProp, crumbs, dropLoad, LEAF } from './snack.js';
import { rollAlong } from './ballroll.js';
import { curlUp, uncurl, tremble } from './curlball.js';
import { curledBall, settle } from './curlroll.js';

const DUST = ['#E9E2D8', '#D8CFC2'];
const carries = me => me.pose.form === 'apple' || me.pose.form === 'leaf';

// An apple drops beside it; it rolls over it and keeps it on its spines.
async function apple(g, base, q) {
  const me = g.me, s = me.s, p = me.pose;
  const lo = q.x1 + 10 * s, hi = q.x2 - 10 * s, dir = me.x + 22 * s < hi ? 1 : me.x - 22 * s > lo ? -1 : 0;
  if (!dir) return leaf(g);
  const x = clamp(me.x + dir * 16 * s, lo, hi), fruit = snackProp(me, 'apple', { ledge: base, x, y: q.y, s }), top = 40 * s;
  fruit.lift = top;
  try {
    // Down it drops, thud, and a little bounce.
    await animate(420, g, t => { fruit.lift = top * (1 - t * t); });
    fx.burst(fruit.x, q.y, s, DUST, 6, 6, 0, 300);
    await animate(220, g, t => { fruit.lift = 4 * 2 * s * t * (1 - t); });
    fruit.lift = 0;
    // Eek: into a ball, a tremble, and a peek.
    await curlUp(g, dir, { quick: true });
    await tremble(g, 450);
    await uncurl(g, { peek: 900 });
    // A sniff at it, then a roll right over it.
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(500, g);
    await curlUp(g, dir);
    const ball = curledBall(me);
    me.rotAround = 'center';
    await rollAlong(g, ball, base, clamp(fruit.x + dir * 6 * s, lo, hi), { ms: 800, ease: t => t * t * (3 - 2 * t) });
    props.delete(fruit);
    await settle(g, ball, 0.2, 320);
    me.rot = 0; me.rotAround = 'feet'; me.jump = 0;
    p.form = 'apple';                                   // (shown as it unrolls)
    fx.star(me.x, me.y - 14 * s, 420);
    await uncurl(g, { peek: 300 });
  } finally { props.delete(fruit); me.rot = 0; me.rotAround = 'feet'; me.jump = 0; }
  await proud(g);
}

// A leaf flutters down onto its back.
async function leaf(g) {
  const me = g.me, s = me.s, p = me.pose, x0 = me.x + rand(-14, 14) * s, top = me.y - 46 * s;
  setShape(me, 'normal', 'front');
  const at = me.design.body.variants.leaf.behind[0], end = pointOf(me, [at[0] + 2, at[1] + 4]);   // where it lands on its back
  const falling = { kind: 'leaf', owner: me, x: x0, y: top, draw: now => blit(LEAF, falling.x, falling.y, s, now, null) };
  props.add(falling);
  try {
    p.eyes = 'up';
    await animate(1800, g, t => {
      falling.x = lerp(x0, end.x, easeOut(t)) + Math.sin(t * 9) * 4 * s * (1 - t);
      falling.y = lerp(top, end.y, t);
    });
  } finally { props.delete(falling); }
  p.form = 'leaf';
  pulse(me, 'squash');
  await wait(400, g);
  await proud(g);
}

// Pleased with what it's got: a look back at it, a happy hop and a heart.
async function proud(g) {
  const me = g.me, s = me.s, p = me.pose;
  setShape(me, 'normal', 'front');
  await wait(300, g);
  p.eyes = 'up';
  await wait(500, g);
  p.eyes = 'closed';
  fx.heart(me.x, me.y - 14 * s, s);
  await animate(260, g, t => { me.jump = 4 * 2 * s * t * (1 - t); });
  me.jump = 0;
  await wait(500, g);
  p.eyes = 'center';
}

// What it carries comes off: a leaf flutters away; an apple it eats.
async function shakeOff(g, base, q) {
  const me = g.me, s = me.s, p = me.pose, kind = p.form;
  setShape(me, 'normal', 'front');
  await wait(250, g);
  // A shake.
  me.rotAround = 'feet';
  try { await animate(420, g, t => { me.rot = 0.14 * Math.sin(t * 6 * Math.PI) * (1 - t); }); } finally { me.rot = 0; }
  if (kind === 'leaf' || !q) { dropLoad(me); await wait(700, g); return; }
  // The apple, down in front of it, and eaten bite by bite.
  p.form = null;
  const side = me.x + 16 * s < q.x2 ? 1 : -1;
  const fruit = snackProp(me, 'apple', { ledge: base, x: me.x + side * 11 * s, y: q.y, s });
  try {
    fx.burst(fruit.x, q.y, s, DUST, 4, 4, 0, 260);
    setShape(me, 'side', 'side', side);
    await wait(400, g);
    for (let b = 1; b <= 4; b++) {
      pulse(me, 'sideSquash');
      fruit.bites = b;
      crumbs(fruit.x - side * s, q.y - 3 * s, s, 'apple', 4);
      await wait(b === 4 ? 300 : 650, g);
    }
  } finally { props.delete(fruit); }
  setShape(me, 'normal', 'front');
  p.eyes = 'closed';
  await wait(600, g);
  p.eyes = 'center';
}

export default {
  label: 'Carries things on its spines',
  async idle(g) {
    const me = g.me, base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q) return;
    standHere(me);
    if (carries(me)) return shakeOff(g, base, q);
    if (chance(0.55)) return apple(g, base, q);
    return leaf(g);
  },
};
