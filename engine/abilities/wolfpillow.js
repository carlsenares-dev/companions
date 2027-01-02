// Asleep in her hood, with the wolf for a pillow and his tail for a blanket. He sleeps, too, with one ear up: when the pointer comes near,
// he opens an eye. Where there's no room for him, she only pulls the hood down.

import { wait } from '../core.js';
import { setShape, snapShape, standOnly } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { props } from '../stage.js';
import { calm, restingFor, distanceTo } from '../pointer.js';
import { wolf, comesUp, goesDown, liesDown, tailOver } from './wolfparts.js';

const NEAR = 30;                 // how close the pointer may come (her pixels)
const OFF = 6;                   // he lies this far to one side of her (his middle)

// Which way his head can be: all of him has to fit on what she sits on.
function roomFor(me) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q || q.at || standOnly(me.anchor)) return 0;
  const { s } = me, x2 = base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2;
  return [me.face || 1, -(me.face || 1)].find(d => me.x + d * OFF * s - 13 * s >= q.x1 && me.x + d * OFF * s + 13 * s <= x2) ?? 0;
}

export default {
  label: 'Wolf for a pillow',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose, { s } = me, dir = roomFor(me);
      p.eyes = 'closed'; await wait(300, g); p.eyes = 'center';
      if (dir) {
        const his = me.pillow = wolf(g, baseOf(me.anchor), me.x + dir * OFF * s, { face: dir });
        if (his) {
          p.eyes = dir > 0 ? 'right' : 'left';
          await comesUp(g, his);
          await wait(300, g);
          liesDown(his);
          await wait(420, g);
        }
      }
      setShape(me, 'side', 'side', dir || me.face || 1);
      await wait(200, g);
      Object.assign(p, { sit: true, legs: 'none' });
      if (me.pillow) me.tail = tailOver(me.pillow);
      await wait(350, g);
      p.variant = 'doze';
      await wait(300, g);
      snapShape(me);
    },
    sleeping(me, now) {
      if (!me.pillow) return;
      const awake = calm(now) && restingFor(now) < 1800 && distanceTo(me) < NEAR * me.s, { pose } = me.pillow.c;
      pose.variant = awake ? 'watch' : 'lie';
      pose.breath = !me.pose.breath;
    },
    zeds: me => ({ x: me.x - me.face * 2 * me.s, y: me.y - 17 * me.s }),
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      p.variant = null;
      await wait(260, g);
      Object.assign(p, { sit: false, legs: 'stand' });
      setShape(me, 'normal', 'front');
      if (me.tail) { props.delete(me.tail); me.tail = null; }
      if (me.pillow) { await goesDown(g, me.pillow); me.pillow = null; }
    },
    cutShort(me) {
      for (const k of ['pillow', 'tail']) { if (me[k]) props.delete(me[k]); me[k] = null; }
      Object.assign(me.pose, { variant: null, sit: false, legs: 'stand' });
    },
  },
};
