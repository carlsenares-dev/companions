// Spitting, as llamas and guanacos do when they've had enough of someone (Koro): it turns to the
// pest, lays its ears flat back, tips up its nose and works up a mouthful, its cheeks round with it.
// Ptoo! A green glob sails over in an arc and lands with a splat, and drips. One more, bigger, to
// make its point; then it puts its nose in the air, satisfied. In a duel it keeps its distance
// ("range": "far").
//
// Its design draws the side looks "puff" (ears back, cheeks full) and "ptoo" (its lips a round O),
// and "mouth" in its side view is where the spit comes from.

import { env, wait, animate, lerp, rand, pick, clamp, easeOut, onPixel } from '../core.js';
import { setShape } from '../companion.js';
import { killMite, standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { cellPoint } from './heads.js';
import { groundOf } from './weapons.js';

const SPIT = ['#EDF5B4', '#BFD65A', '#93B23A', '#667F22'];   // its shine, its lit side, its middle, its shade
const GLOBS = [
  [[0, 0, SPIT[0]], [1, 0, SPIT[1]], [0, 1, SPIT[1]], [1, 1, SPIT[2]]],
  [[0, -1, SPIT[1]], [1, -1, SPIT[1]], [-1, 0, SPIT[1]], [0, 0, SPIT[0]], [1, 0, SPIT[1]], [2, 0, SPIT[2]],
    [-1, 1, SPIT[2]], [0, 1, SPIT[1]], [1, 1, SPIT[2]], [2, 1, SPIT[3]], [0, 2, SPIT[2]], [1, 2, SPIT[3]]],
];

// The glob in flight, in front of everyone.
function globProp(me, big) {
  const glob = { kind: 'spit', owner: me, x: 0, y: 0, drawFront(now) { blit(GLOBS[big ? 1 : 0], glob.x - me.s, glob.y - me.s, me.s, now, null); } };
  props.add(glob);
  return glob;
}

// What it leaves on the one it hit: a cap of it running down in drips, there until it's taken away.
function gooOn(me, mite) {
  const goo = { kind: 'goo', owner: me, t0: null, drawFront(now) {
    goo.t0 ??= now;
    if (!mite.alive || mite.alpha === 0) return;
    const s = mite.s ?? me.s, x = Math.round(mite.x), y = Math.round(mite.y - 5 * s), run = Math.min(4, (now - goo.t0) / 220), ctx = env.ctx;
    for (const [c, long, color] of [[-2, 0.4, SPIT[2]], [-1, 0.8, SPIT[1]], [0, 0.5, SPIT[1]], [1, 1, SPIT[2]], [2, 0.3, SPIT[3]]]) {
      ctx.fillStyle = color;
      ctx.fillRect(onPixel(x + (c - 0.5) * s), y, s, Math.round((1 + run * long) * s));
    }
  } };
  props.add(goo);
  return goo;
}

export default {
  label: 'Spit',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    let glob = null, goo = null;
    standHere(me);
    me.rotAround = 'feet';
    try {
      setShape(me, 'side', 'side', dir);
      await wait(220, g);
      for (const big of [false, true]) {
        // It works up a mouthful, its nose going up...
        p.variant = 'puff';
        await animate(big ? 520 : 340, g, t => { me.rot = -dir * (big ? 0.16 : 0.1) * easeOut(t); p.nod = -0.08 * easeOut(t); me.bob = -Math.round(Math.abs(Math.sin(t * Math.PI * (big ? 3 : 2))) * 0.6 * s); });
        me.bob = 0;
        // ...ptoo!
        p.variant = 'ptoo';
        me.rot = dir * 0.08; p.nod = 0.08;
        const from = cellPoint(me, me.design.body.side.mouth), to = () => ({ x: mite.x, y: Math.min(groundOf(mite), mite.y) - 3 * s });
        const far = Math.abs(to().x - from.x) / s;
        glob = globProp(me, big);
        fx.burst(from.x, from.y, s, SPIT, 3, 5, 10, 180);
        await animate(clamp(far * 11, 240, 620), g, t => {
          const end = to();
          glob.x = lerp(from.x, end.x, t); glob.y = lerp(from.y, end.y, t) - 4 * clamp(far * 0.14, 2, 8) * s * t * (1 - t);
          if (t > 0.25) { p.variant = null; me.rot = 0; p.nod = 0; }
          if (Math.random() < 0.45) fx.emit({ kind: 'square', x: glob.x, y: glob.y, vx: rand(-1, 1) * s, vy: rand(0, 3) * s, g: 20 * s, life: 260, size: 0.4, color: pick(SPIT), shrink: true, fade: 0.9 });
        });
        props.delete(glob); glob = null;
        // Splat.
        const at = to();
        fx.burst(at.x, at.y, s, SPIT, big ? 14 : 8, big ? 11 : 8, 50, 460);
        mite.hit = 1;
        goo ??= gooOn(me, mite);
        await wait(big ? 380 : 260, g);
        if (!big) mite.hit = 0;
      }
      killMite(mite);
      props.delete(goo); goo = null;
      // And that's that: its nose in the air.
      p.eyes = 'closed';
      await animate(220, g, t => { p.nod = -0.14 * easeOut(t); });
      await wait(420, g);
    } finally {
      for (const o of [glob, goo]) if (o) props.delete(o);
      me.rot = 0; me.bob = 0;
      Object.assign(p, { variant: null, nod: 0, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
