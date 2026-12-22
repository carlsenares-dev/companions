// Leaping like a dolphin (Nessie): she ducks into her water and springs out of it in an arc, and for
// that one moment all of her is to be seen: a round body, four flippers and a tail. The water she
// leaves drains away, a new patch wells up where she's going to land, and in she goes with a splash.
// A little hop on the spot is a bob up out of the water.

import { animate, clamp, lerp } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { waterOf, drops, splash } from './water.js';
import { apart, together, lochProp, leaveWater, headTo, thingsTo, turnTo, plop, GONE, UP } from './lochparts.js';

// Up out of the water and back, where she is.
async function bob(g) {
  const me = g.me, loch = apart(me);
  try {
    await animate(130, g, t => { me.sink = 0.16 * Math.sin(t * Math.PI / 2); });
    plop(me, 4);
    await animate(300, g, t => {
      me.sink = 0.16 * Math.max(0, 1 - t * 3);
      me.jump = 3.4 * me.s * Math.sin(Math.PI * clamp((t - 0.2) / 0.8, 0, 1));
      loch.things.forEach((h, i) => { h.up = 1 + 0.22 * Math.sin(Math.PI * clamp(t * 1.4 - 0.2 * (2 - i), 0, 1)); });
    });
  } finally { together(me, loch); }
}

// All of her in the air, to target() (read live), her size going over to s1.
export async function leap(g, target, { s1 = g.me.s, high = 14, speed = 62 } = {}) {
  const me = g.me, p = me.pose, s0 = me.s, x0 = me.x, y0 = me.y, water = waterOf(me);
  let end = target();
  if (!end) return false;
  const dir = me.face, dist = Math.hypot(end.x - x0, end.y - y0);
  const h = Math.max(0, y0 - end.y) * 0.3 + clamp(dist * 0.24, 7 * s0, high * s0);
  setShape(me, 'normal', 'front', dir); snapShape(me);
  Object.assign(p, { variant: 'leap', eyes: 'center' });
  Object.assign(me, { sink: 0, rotAround: 'center' });
  leaveWater(me, x0, y0);
  splash(me, x0, y0 - 2 * s0, water, 0.7);
  const goal = lochProp(me, { x: end.x, y: end.y, w: 0, face: dir });
  let next = 0;
  try {
    await animate(clamp(dist / (speed * s0), 0.42, 1.1) * 1000, g, t => {
      end = target() || end;
      me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t) - 4 * h * t * (1 - t);
      me.s = Math.round(lerp(s0, s1, clamp((t - 0.4) / 0.4, 0, 1)));
      const vy = (end.y - y0) - 4 * h * (1 - 2 * t), vx = Math.abs(end.x - x0) + 10 * s0;
      me.rot = dir * clamp(Math.atan2(vy, vx), -0.7, 0.7) * 0.8;
      Object.assign(goal, { x: end.x, y: end.y, w: clamp((t - 0.45) / 0.45, 0, 1) });
      const now = clockNow();
      if (now > next) { next = now + 55; drops(me, me.x - dir * 6 * me.s, me.y - 5 * me.s, water, { n: 1, speed: 6, up: 0.2, life: 420 }); }
    });
    Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0, rotAround: 'feet' });
    splash(me, end.x, end.y - 2 * s1, water, 1);
  } finally {
    props.delete(goal);
    p.variant = null; me.rot = 0; me.rotAround = 'feet';
  }
  return true;
}

export default {
  label: 'Leaps like a dolphin',
  async hop(target, g, toScale) {
    const me = g.me, s = me.s, end = target();
    if (!end) return false;
    if (Math.abs(end.x - me.x) < 3 * s && Math.abs(end.y - me.y) < 3 * s) { await bob(g); return true; }
    const dir = Math.abs(end.x - me.x) > s ? Math.sign(end.x - me.x) : me.face;
    let loch = null;
    try {
      await turnTo(g, dir);
      loch = apart(me);
      const humps = thingsTo(g, loch, 0, { ms: 200, gap: 60 });
      humps.catch(() => {});
      await headTo(g, GONE, 260);
      await humps;
      together(me, loch); loch = null;
      if (!await leap(g, target, { s1: toScale })) return false;
      // In she went; up comes her head, then the humps.
      loch = apart(me);
      for (const h of loch.things) h.up = 0;
      me.sink = 1;
      const up = thingsTo(g, loch, 1, { ms: 300, gap: 150 });
      up.catch(() => {});
      await headTo(g, UP, 380);
      await up;
    } finally { together(me, loch); }
    setShape(me, 'normal', 'front');
    return true;
  },
};
