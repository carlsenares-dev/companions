// Going idle, the way Discord shows it: as it nods off, a yellow moon (the "Idle" status) comes up
// on its bottom corner, and stays while it sleeps; waking up, the moon turns into the green
// "Online" dot for a moment, and then that goes too. On an edge it sits down to sleep; on the
// floor it stays on its feet.

import { wait } from '../core.js';
import { applyRest, pointOf } from '../companion.js';
import { sprite, blit } from '../pixels.js';
import { props } from '../stage.js';
import { FLOOR } from '../world.js';
import * as fx from '../particles.js';

// A status dot in a dark ring, 5 pixels across: the moon, and online.
const legend = { D: '#1E1F22', Y: '#F0B232', G: '#23A55A' };
const IDLE = sprite(`
.DDD.
DDYYD
DYDDD
DDYYD
.DDD.
`, legend, -2, -2);
const ONLINE = sprite(`
.DDD.
DGGGD
DGGGD
DGGGD
.DDD.
`, legend, -2, -2);

// Its status on its bottom corner (the right one, as you look at it), drawn in front of everyone
// on every frame while it's there; status.art says which.
function showStatus(me, art) {
  const status = { kind: 'status', redraw: 'still', owner: me, art, drawFront(now) {
    const body = me.design.body, at = pointOf(me, [body.art[0].length - 1.5, body.art.length - 1.5]), k = Math.max(1, Math.round(me.s * 0.8));
    blit(status.art, at.x - k / 2, at.y - k / 2, k, now, null);
  } };
  props.add(status);
  return status;
}
const statusOf = me => [...props].find(p => p.kind === 'status' && p.owner === me);

export default {
  label: 'Goes idle',
  sleep: {
    async fallAsleep(g) {
      const me = g.me;
      if (me.anchor?.rest === 'stand' && me.anchor.ledge !== FLOOR) { me.anchor.rest = 'sit'; applyRest(me, me.anchor); }
      me.pose.eyes = 'closed';
      await wait(250, g);
      showStatus(me, IDLE);                                    // the moon comes up before the z's
      await wait(300, g);
    },
    async wakeUp(g) {
      const me = g.me, status = statusOf(me) || showStatus(me, IDLE);
      status.art = ONLINE;
      await wait(700, g);
      props.delete(status);
      const body = me.design.body, at = pointOf(me, [body.art[0].length - 1.5, body.art.length - 1.5]);
      fx.burst(at.x, at.y, me.s, ['#23A55A', '#7EE2A8', '#FFFFFF'], 6, 5, 0, 260);
      await wait(100, g);
    },
  },
};
