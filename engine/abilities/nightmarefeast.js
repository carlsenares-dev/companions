// Pests are nightmares, too (the Baku): it hums a lullaby through its trunk, soft lights and z's
// drift over, and the pest nods off. A dark little cloud rises around it and lifts it off the
// ground, still asleep, and the Baku sucks it up, cloud and pest and all. Gulp.
//
// In a duel the other one is too big to swallow: it's sneezed back out.

import { wait, animate, lerp, clamp, rand, pick, easeInOut } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { dreamProp, suckUp, gulp, trunkTip } from './dreamparts.js';

const SOFT = ['#C9D4FF', '#FFFFFF', '#FFF0B8'];

// A lullaby: soft dots and z's floating from its trunk over to the pest.
async function lullaby(g, mite) {
  const me = g.me, p = me.pose, s = me.s;
  p.variant = 'toot';
  let next = 0, zeds = 0;
  await animate(950, g, t => {
    me.rot = me.face * 0.03 * Math.sin(t * Math.PI * 4);
    const now = clockNow();
    if (now < next) return;
    next = now + 95;
    const q = trunkTip(me), ms = rand(520, 700);
    fx.emit({ kind: 'square', x: q.x, y: q.y, vx: (mite.x - q.x) / (ms / 1000), vy: (mite.y - 4 * s - q.y) / (ms / 1000) + rand(-4, 4) * s,
      life: ms, size: rand(0.6, 1), color: pick(SOFT), wobble: true, fade: 0.8 });
    if (zeds++ % 4 === 3) fx.zed(mite.x, mite.y - 6 * s, s);
  });
  me.rot = 0;
  p.variant = null;
}

export default {
  label: 'Sends pests to sleep and slurps them up',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, foe = mite.foe || null;
    let cloud = null, dozing = false;
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    try {
      await lullaby(g, mite);
      const from = { x: mite.x, y: mite.y, s: mite.s };
      const deep = foe ? 0 : 3 * s, at = { x: from.x, y: from.y - deep };      // (a foe is held by its middle, a pest by its feet)
      cloud = dreamProp(me, { at: () => at, mood: 'bad', size: foe ? 1.2 : 0.82, front: false });
      if (!foe) { props.delete(mite); props.add(mite); }      // (in front of its cloud)
      // Up it floats, fast asleep.
      const high = foe ? 7 : 9, x = from.x;
      if (!foe) mite.ledge = null;
      await animate(650, g, t => {
        cloud.k = Math.min(1, t * 1.4);
        const up = easeInOut(t) * high * s;
        mite.x = x; mite.y = from.y - up; at.y = from.y - deep - up;
        if (foe && mite.mode === 'held') { dozing = mite.still = true; Object.assign(foe.pose, { eyes: 'sleep', armL: 'side', armR: 'side', legs: 'stand' }); at.x = foe.x; }
        if (Math.random() < 0.04) fx.zed(mite.x, mite.y - 6 * s, s);
      });
      await animate(380, g, t => { mite.y = from.y - high * s + Math.sin(t * Math.PI * 2) * 0.6 * s; });
      const y = mite.y;
      await suckUp(g, cloud, { ms: foe ? 900 : 1000, up: 0.05, along: t => {
        const u = clamp((t - 0.12) / 0.75, 0, 1), k = u * u, tip = trunkTip(me);
        mite.x = lerp(x, tip.x, k); mite.y = lerp(y, tip.y, k);
        mite.s = Math.max(0.5, from.s * (1 - 0.8 * k));
        if (u >= 1) mite.alpha = 0;
      } });
      cloud = null;
      if (foe) {
        const caught = mite.mode === 'held';
        mite.hit = 1;
        p.variant = 'inhale';
        await wait(260, g);
        if (caught) {                                         // Achoo!
          const q = trunkTip(me);
          mite.alpha = 1;
          mite.still = false;
          mite.ledge = null;                                  // (head over heels)
          fx.burst(q.x, q.y, s, ['#FFFFFF', ...SOFT, ...mite.colors], 10, 9, 0, 300);
          await animate(360, g, t => {
            mite.s = lerp(from.s * 0.25, from.s, t);
            mite.x = lerp(q.x, from.x + dir * 4 * s, t); mite.y = lerp(q.y, from.y, t) - Math.sin(Math.PI * t) * 4 * s;
          });
        }
        mite.hit = 0;
      } else {
        mite.alive = false;
        props.delete(mite);
        await gulp(g);
      }
    } finally {
      if (cloud) props.delete(cloud);
      if (dozing) { mite.still = false; foe.pose.eyes = 'center'; }
      me.rot = 0; p.variant = null; p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    if (!foe) await wait(180, g);
  },
};
