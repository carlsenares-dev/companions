// Hurling a thunderbolt, like Zeus on the old bronzes: it turns side-on and draws its bolt far
// back over its head, leaning back, while the bolt charges, crackling, sparks crawling over it.
// Then the arm whips forward and the bolt flies, spinning and spitting sparks, high over the pest,
// where it bursts into a great bolt of lightning that crashes down onto it, forking into the
// ground around it, in a flash that scorches the ground (and makes anyone near jump). A moment
// later it raises its empty hand to the sky and a new bolt comes down out of it, into its hand.
//
// It needs block arms and a thunderbolt it carries (its arms' "grip", see weapons.js); the
// lightning takes its outfit's colors (lightning.js).

import { wait, animate, lerp, clamp, rand, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { EMPTY, weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, itemProp, groundOf, onSurfaceOf } from './weapons.js';
import { startle } from './warcry.js';
import { lightningOf, bolt, flash, zap, scorch, crackle } from './lightning.js';

const DRAWN = 3.55, THROWN = 1.7, UP = 3.1;      // the arm's turn out from hanging (radians, forward): drawn back, thrown, raised
const BURST = 30;                                  // how high over the pest the bolt bursts into lightning, its pixels

// The bolt's tip as it holds it now, and a point `k` of the way along it.
export const boltTip = (me, k = 1) => along(me, fist(me), gripAngle(me), reachOf(itemPx(me, weaponOf(me))) * k);

// A new bolt out of the sky into its raised hand (after it threw its own): a thin strike from
// high above down into its fist, a flash, and it holds a bolt again. Its arm ends up raised.
export async function boltFromTheSky(g) {
  const me = g.me, s = me.s, p = me.pose, colors = lightningOf(me), tempo = g.tempo ?? 1, out0 = typeof p.armR === 'number' ? p.armR : 0;
  await animate(260, g, t => holdAt(me, lerp(out0, UP, easeOut(t)), 0));
  await wait(120, g);
  const sky = { x: fist(me).x + rand(-6, 6) * s, y: Math.max(-4 * s, (me.bbox ? me.bbox.t : me.y - 24 * s) - 34 * s) };
  bolt(me, () => sky, () => fist(me), { grow: 80, hold: 110, fade: 180, forks: 1, width: 1, jag: 2, colors, tempo });
  await wait(80, g);
  p.grip = null;
  const f = fist(me);
  flash(me, f.x, f.y - 2 * s, 6, 220, colors);
  zap(me, f.x, f.y - 2 * s, 10, 14, colors);
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  await wait(260, g);
}

export default {
  label: 'Hurls a thunderbolt',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, colors = lightningOf(me), tempo = g.tempo ?? 1;
    const reach = reachOf(itemPx(me, weaponOf(me))), a0 = carryAngle(me);
    // Where it strikes: the pest's middle (the ground under it at most), and the ground beside it.
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y - 1.5 * s) });
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    let charge = null, flying = null;
    try {
      // Drawn far back over its head, leaning back...
      p.grip = weaponOf(me);
      await animate(420, g, t => { const k = easeInOut(t); holdAt(me, lerp(0, DRAWN, k), lerp(a0, -0.35, k)); me.rot = -dir * 0.08 * k; });
      // ...and it charges: arcs crawl over the bolt, brighter and brighter.
      charge = crackle(me, () => boltTip(me, 0.55), { r: 4, every: 60, colors, sparks: 0.6 });
      await animate(620, g, t => { holdAt(me, DRAWN + 0.08 * Math.sin(t * 20) * t, -0.35); if (Math.random() < 0.5 * t) zap(me, boltTip(me).x, boltTip(me).y, 2, 9, colors); });
      charge.stop(); charge = null;
      // The throw: the arm whips forward and up, and the bolt flies, spinning and crackling, up
      // over the pest...
      let from = null;
      await animate(120, g, t => {
        const k = t * t;
        holdAt(me, lerp(DRAWN, THROWN, k), lerp(-0.35, 0.6, k));
        me.rot = dir * lerp(-0.08, 0.07, k);
        if (!from && p.armR < 2.6) { from = { ...fist(me) }; p.grip = EMPTY; }
      });
      from ||= { ...fist(me) };
      p.grip = EMPTY;
      const burst = () => { const q = target(); return { x: q.x, y: Math.max(4 * s, q.y - BURST * s) }; };
      const dist = Math.abs(burst().x - from.x), lift = clamp(dist * 0.2, 6 * s, 16 * s);
      flying = itemProp(me, weaponOf(me), { x: from.x, y: from.y, angle: 0, front: true });
      await animate(clamp(dist / (130 * s), 0.3, 0.6) * 1000, g, t => {
        const q = burst(), c = { x: lerp(from.x, q.x, 0.5), y: Math.min(from.y, q.y) - lift }, k = easeOut(t), u = 1 - k;
        flying.x = u * u * from.x + 2 * u * k * c.x + k * k * q.x;
        flying.y = u * u * from.y + 2 * u * k * c.y + k * k * q.y;
        flying.angle = dir * t * Math.PI * 4;
        if (Math.random() < 0.8) zap(me, flying.x, flying.y, 1, 6, colors);
        holdAt(me, lerp(THROWN, 2.2, easeOut(t)), lerp(0.6, 0.4, t));   // pointing after it
      });
      props.delete(flying); flying = null;
      // ...where it bursts into lightning that crashes down onto the pest. It points down at it.
      const top = burst(), beside = k => ({ x: onSurfaceOf(mite, mite.x + (k % 2 ? -1 : 1) * rand(4, 9) * s, s), y: ground() });
      flash(me, top.x, top.y, 7, 240, colors);
      zap(me, top.x, top.y, 10, 16, colors);
      bolt(me, () => top, target, { grow: 80, hold: 320, fade: 280, forks: 3, width: 2, jag: 3.5, step: 5, forkTo: beside, colors, tempo });
      await animate(80, g, t => { holdAt(me, lerp(2.2, 1.25, t), lerp(0.4, Math.PI / 2 + 0.3, t)); me.rot = dir * lerp(0.07, 0.11, t); });
      // It strikes: a flash, sparks, the ground scorched, and the pest is done for.
      const hit = target();
      flash(me, hit.x, hit.y, 12, 340, colors);
      zap(me, hit.x, hit.y, 18, 24, colors);
      fx.burst(hit.x, hit.y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 8, 10, 30, 360);
      fx.star(hit.x, hit.y - 3 * s, 420);
      scorch(me, hit.x, ground(), { wide: 5 });
      startle(me, 40);
      mite.hit = 1;
      killMite(mite);
      await animate(420, g, t => { me.rot = dir * 0.11 * (1 - easeOut(t)); holdAt(me, lerp(1.25, 0.7, easeOut(t)), Math.PI / 2 + 0.3); });
      me.rot = 0;
      await wait(200, g);
      // A new bolt out of the sky, into its raised hand, and back down as it carries it.
      await boltFromTheSky(g);
      await animate(280, g, t => holdAt(me, lerp(UP, 0, easeInOut(t)), lerp(0, a0, easeInOut(t))));
    } finally {
      charge?.stop();
      if (flying) props.delete(flying);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side' });
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
