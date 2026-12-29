// Sinking into a ring of flowers (Persephone), the way she goes down to the underworld and comes
// back up: flowers spring up in a ring around her feet, she closes her eyes, folds her hands and
// sinks slowly down into the ground among them, upright, petals rising past her; the flowers wilt
// after her. Where she's going a ring of flowers comes up out of the ground, and she rises in the
// middle of it, petals swirling up; the flowers fade.
//
// The flowers are her blooms (blossoms.js): narcissus and crocus in spring, pale asphodel in
// winter. me.sink (0..1) is how far she's in the ground: she's drawn lower and cut off at the
// surface.

import { wait, animate, rand, pick, easeInOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { ring, petals, petalsOf } from './blossoms.js';
import { hurried } from './souls.js';

// Down into the ground at her feet, among a ring of flowers (ms), and they wilt after her.
export async function sinkAway(g, ledge, ms = 1200) {
  const me = g.me, s = me.s, p = me.pose, blooms = ring(me, me.x, me.y, { ledge, n: 8, w: 8, grow: 300, stagger: 240 });
  try {
    p.eyes = 'down';
    await wait(560, g);
    Object.assign(p, { eyes: 'closed', armL: 'down', armR: 'down' });
    await animate(ms, g, t => {
      me.sink = easeInOut(t);
      if (Math.random() < 0.35) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - rand(0, 6) * s, vy: -rand(6, 12) * s, vx: rand(-2, 2) * s,
        life: rand(400, 700), size: rand(0.4, 0.65), color: pick(petalsOf(me)), shrink: true, fade: 0.9 });
    });
    me.sink = 1;
    blooms.wiltAll(500);
  } catch (e) { blooms.end(); throw e; }
}

// Up out of the ground at her feet in the middle of a ring of flowers (ms); they fade.
export async function riseUp(g, ledge, ms = 1100) {
  const me = g.me, s = me.s, p = me.pose;
  me.sink = 1;
  const blooms = ring(me, me.x, me.y, { ledge, n: 8, w: 8, grow: 300, stagger: 240 });
  try {
    await wait(520, g);
    Object.assign(p, { eyes: 'closed', armL: 'down', armR: 'down' });
    await animate(ms, g, t => {
      me.sink = 1 - easeInOut(t);
      if (Math.random() < 0.4) fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: me.y - rand(0, 4) * s, vy: -rand(8, 16) * s, vx: rand(-3, 3) * s,
        life: rand(400, 700), size: rand(0.4, 0.65), color: pick(petalsOf(me)), shrink: true, fade: 0.9 });
    });
    me.sink = 0;
    Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' });
    pulse(me, 'stretch');
    petals(me, me.x, me.y - 4 * s, { n: 10, vy: -12, spread: 9, fall: 8 });
    await wait(500, g);
    blooms.wiltAll(600);
  } catch (e) { blooms.end(); throw e; }
}

export default {
  label: 'Flower ring',
  size: 'medium',
  async travel(spot, g0, from) {
    const g = hurried(g0), me = g.me;
    let end = spotPoint(me, spot);
    if (!end) return;
    setShape(me, 'normal', 'front');
    me.moving = true;
    try {
      await sinkAway(g, from || null);
      await wait(rand(250, 450), g);
      end = spotPoint(me, spot) || end;
      Object.assign(me, { x: end.x, y: end.y, s: spotScale(me, spot) });
      await riseUp(g, baseOf(spot));
    } finally { me.sink = 0; Object.assign(me.pose, { eyes: 'center', armL: 'side', armR: 'side' }); }
    await wait(150, g);
  },
};
