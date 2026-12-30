// Swinging on his thread for fun, now and then (Anansi, who gets about on one: webthread.js): up he goes
// a little way where he is, swings to and fro, and lets himself down again. Only where there's room above
// him, never over a line of text.

import { env, wait, animate, clamp, easeOut, easeInOut, stoppable, may } from '../core.js';
import { heightOf, setShape, handPoint, spotPoint } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { FLOOR, castleLeft } from '../world.js';
import { threadProp, reach, hold, hanging, landed } from './webthread.js';

const FUN = { up: 11, wide: 10, swings: 3 };           // how far up, how far to each side, how often

// He reaches for the short thread, swings once each way, and lowers himself as it fades.
async function quiet(g) {
  const { me } = g;
  standHere(me);
  if (!me.anchor) return;
  const { anchor, pose: p, target, jump, rot, rotAround, moving, along } = me;
  const { eyes, armL, armR } = p, dir = me.x <= env.W / 2 ? 1 : -1;
  const hand = dir > 0 ? 'R' : 'L', arm = dir > 0 ? 'armR' : 'armL';
  const spot = () => me.anchor === anchor && spotPoint(me, anchor);
  const scene = stoppable(g, () => !spot());
  const top = () => {
    const q = spot(), { s } = me;
    return q ? { x: q.x + dir * 8 * s, y: q.y - 20 * s } : null;
  };
  const thread = threadProp(me, top, () => {
    const h = handPoint(me, hand);
    return { x: h.x - me.s / 2, y: h.y - me.s / 2 };
  }, true);
  thread.out = 0;
  const at = (up, side) => {
    const q = spot();
    if (!q) return;
    me.x = q.x + side * me.s; me.y = q.y;
    me.jump = up * me.s; me.rot = -0.035 * side;
  };
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'up';
    await animate(1500, scene, t => {
      thread.out = easeInOut(t); p[arm] = 2.85 * easeInOut(t);
    });
    await wait(750, scene);
    if (!spot()) return;
    me.moving = true;
    me.along = baseOf(anchor);
    me.rotAround = 'center';
    await animate(1300, scene, t => at(3 * easeInOut(t), 0));
    p.eyes = 'closed';
    await animate(4200, scene, t => {
      const swing = Math.sin(2 * Math.PI * easeInOut(t));
      at(3 + 0.6 * swing ** 2, 3 * swing);
    });
    p.eyes = 'up';
    await animate(1300, scene, t => at(3 * (1 - easeInOut(t)), 0));
    me.moving = moving;
    me.along = along;
    await animate(1400, scene, t => {
      thread.alpha = 1 - easeInOut(t); p[arm] = 2.85 * thread.alpha;
    });
  } finally {
    props.delete(thread);
    const q = spot();
    if (q) { me.x = q.x; me.y = q.y; }
    Object.assign(me, { target, jump, rot, rotAround, moving, along });
    Object.assign(p, { eyes, armL, armR });
  }
}

export default {
  label: 'Swings',
  size: 'small',
  async idle(g) {
    if (!may(g, 'big')) return quiet(g);
    const me = g.me, s = me.s, base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q || q.at || base.kind === 'text') return;
    const right = base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2, room = Math.min(q.room ?? Infinity, q.y) - heightOf(me);
    const up = Math.min(FUN.up, room / s - 2);
    if (up < 5 || me.x - FUN.wide * s < q.x1 || me.x + FUN.wide * s > right) return;
    standHere(me);
    me.pose.eyes = 'up'; me.pose.armR = 'up';
    const x0 = me.x, top = { x: x0, y: q.room == null ? 0 : q.y - q.room }, thread = threadProp(me, () => hold(me), () => top);
    thread.out = 0;
    // Where he is on it: `up` pixels off the ground, `turn` round the top of the thread.
    const at = (up, turn) => {
      const now = base.geom();
      if (!now) return;
      const x = x0 + (now.x1 - q.x1), long = now.y - up * s - reach(me) - top.y;
      top.x = x;
      me.x = x + Math.sin(turn) * long;
      me.y = top.y + Math.cos(turn) * long + reach(me);
      me.rot = -turn * 1.6;
    };
    try {
      await animate(300, g, t => { thread.out = easeOut(t); });
      await wait(250, g);
      me.moving = true;
      hanging(me);
      await animate(900, g, t => at(up * easeInOut(t), 0));
      const wide = Math.asin(clamp((FUN.wide * s) / Math.max(1, q.y - up * s - reach(me) - top.y), 0, 0.6));
      await animate(FUN.swings * 1700, g, t => {
        const swing = Math.sin(t * FUN.swings * 2 * Math.PI) * Math.min(1, t * 5, (1 - t) * 5);
        at(up, wide * swing);
        me.pose.eyes = t < 0.5 ? 'closed' : swing < 0 ? 'left' : 'right';
      });
      await animate(900, g, t => at(up * (1 - easeInOut(t)), 0));
    } finally {
      props.delete(thread);
      landed(me);
      me.moving = false;
    }
    await wait(300, g);
  },
};
