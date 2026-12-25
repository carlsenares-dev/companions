// How a sock sleeps: the way it goes into a drawer. It rolls itself up from the toes, tucks the last bit
// in under its cuff and is a ball. Socks are only ever rolled up in pairs, so that's what it dreams of:
// now and then a little cloud comes up over it with two socks in it, a left one and a right one.
//
// It needs the looks "roll1", "roll2" and "ball", each with a shape of the same name.

import { env, wait, clamp } from '../core.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { changesBy, setTo } from '../changes.js';
import * as fx from '../particles.js';
import { drawCopy } from './superposition.js';
import { wear } from './inchworm.js';

const ROLL = ['roll1', 'roll2', 'ball'];
const BREATH = 3400;                   // ms, in and out
const DREAM = 9000, SHOWN = 4200;      // ms from one dream to the next, and how long it lasts
const CLOUD = [10, 14, 18, 20, 20, 22, 22, 22, 20, 20, 16, 10];   // how wide each row of the cloud is (cells of two small pixels)
const breathes = now => Math.sin(now * 2 * Math.PI / BREATH) > 0.2;
const dreams = new WeakMap();

// The dream: two dots going up to a cloud, and in it the pair.
function dreamProp(me) {
  const D = { kind: 'sockdream', owner: me, t: 0, drawFront(now) {
    if (D.t <= 0) return;
    const ctx = env.ctx, s = me.s, u = Math.max(1, Math.round(s * 0.5)), dir = me.face, base = ctx.globalAlpha, fade = clamp(Math.min(D.t, 1 - D.t) * 9, 0, 1);
    const x = me.x + dir * 10 * s, y = me.y - 14 * s, cell = 2 * u;
    ctx.fillStyle = '#FFFFFF';
    ctx.globalAlpha = base * fade * 0.95;
    ctx.fillRect(Math.round(me.x + dir * 5 * s), Math.round(me.y - 10 * s), s, s);
    ctx.fillRect(Math.round(me.x + dir * 7 * s), Math.round(me.y - 13 * s), 2 * s, 2 * s);
    CLOUD.forEach((n, r) => ctx.fillRect(Math.round(x) - n / 2 * cell, Math.round(y) + (r - CLOUD.length) * cell, n * cell, cell));
    ctx.globalAlpha = base;
    const hop = k => Math.max(0, Math.sin(now / 260 + k * Math.PI)) * 2 * u;
    for (const [k, side] of [[0, 1], [1, -1]]) {
      drawCopy(me, now, { x: Math.round(x) - side * 8 * u, y: Math.round(y - 5 * u - hop(k)), s: u, alpha: fade, pose: { variant: null, eyes: 'closed' }, shape: { ...me.shapes.normal, view: 'front', face: side } });
    }
  } };
  changesBy(D, now => setTo(t => (t % DREAM < SHOWN ? t : breathes(t)), now));
  props.add(D);
  return D;
}

export default {
  label: 'Rolls up into a ball of sock',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      wear(me, null, 'front');
      p.eyes = 'down';
      await wait(300, g);
      for (const look of ROLL) { wear(me, look); await wait(230, g); }
      p.eyes = 'closed';
      fx.burst(me.x, me.y - 3 * me.s, me.s, ['#FFFFFF', '#EDE6DA'], 5, 4, 0, 300);
      dreams.set(me, dreamProp(me));
      await wait(260, g);
    },
    // It breathes, a row higher and a row lower, and dreams.
    sleeping(me, now) {
      const { bw, bh, leg } = me.shapes.ball, dream = dreams.get(me), at = now % DREAM;
      me.pose.variant = 'ball';
      me.shape = { bw, bh: bh + (breathes(now) ? 1 : 0), leg };
      me.target = { ...me.shape, view: me.view, face: me.face };
      if (dream) dream.t = at < SHOWN ? at / SHOWN : 0;
    },
    zeds: me => { const dream = dreams.get(me); return dream?.t > 0 ? false : { x: me.x + me.face * 4 * me.s, y: me.y - 10 * me.s }; },
    async wakeUp(g) {
      const me = g.me, p = me.pose, dream = dreams.get(me);
      if (dream) props.delete(dream);
      dreams.delete(me);
      p.eyes = 'center';
      for (const look of [...ROLL].reverse()) { wear(me, look); await wait(170, g); }
      wear(me, null);
      fx.star(me.x + me.face * 6 * me.s, me.y - 7 * me.s, 380);
      await wait(180, g);
    },
  },
};
