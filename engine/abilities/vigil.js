// How Don Quixote spends the night: a knight keeps watch over his weapons until morning, standing. So he plants the lance, hangs
// the golden helmet on its tip and watches, straight as a post. For a moment. Then he snores, on his feet, and his moustache goes up and
// down with it. Nobody ever stole anything, so he must have been watching.

import { clockNow } from '../clock.js';
import { animate, easeInOut, easeOut, lerp, wait } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { changesBy } from '../changes.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { BARE, LONG, basinProp, besideHim, hasBasin, lanceProp, shoulder } from './quixoteparts.js';

const BREATH = 3600;                             // how long a breath takes
const HEAD = 14.5;                               // how high the rim of the basin sits on his head

// Everything of the night away, and he is as he was.
function put(me) {
  const o = me.napGear;
  me.napGear = null;
  props.delete(o?.lance); props.delete(o?.basin);
  me.pose.variant = null;
  shoulder(me);
  me.pose.armL = 'side';
}
// The basin for the night. (A hat that is chosen for him meanwhile takes its place: then it isn't there, until the hat goes.)
function keptBasin(me) { return Object.defineProperty(basinProp(me), 'hidden', { get: () => !hasBasin(me) }); }
// It between his head (0) and the tip of the lance (1).
function hangs({ lance, basin }, k) {
  basin.x = lerp(0, lance.x, k);
  basin.y = lerp(-HEAD, lance.y - LONG + 3, k) - 4 * Math.sin(Math.PI * k);
}

export default {
  label: 'Keeps watch',
  sleep: {
    zeds: me => ({ x: me.x + (me.napGear?.lance?.side > 0 ? -4 : 1) * me.s, y: me.y - 17 * me.s }),       // (over his head, where the lance isn't)
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      standHere(me);
      setShape(me, 'normal', 'front');
      const o = me.napGear = { lance: lanceProp(me, besideHim(me)), basin: null }, { lance } = o, right = lance.side > 0, arm = right ? 'armR' : 'armL';
      changesBy(lance, () => 0);
      await animate(460, g, t => lance.stands(easeInOut(t)));
      if (hasBasin(me)) {
        p[arm] = 'up';
        await wait(240, g);
        p.variant = BARE; p.eyes = right ? 'right' : 'left';
        o.basin = keptBasin(me);
        hangs(o, 0);
        await animate(520, g, t => hangs(o, easeInOut(t)));
        fx.star(me.x + o.basin.x * s, me.y + (o.basin.y - 2) * s, 420);
        await wait(260, g);
        p[arm] = 'side';
      }
      await wait(160, g);
      for (const eyes of ['left', 'right', 'center']) { p.eyes = eyes; await wait(380, g); }
      // (Wide awake.)
      p.eyes = 'down';
      await wait(420, g);
      p.eyes = 'closed';
      o.from = clockNow();
      o.basin ??= keptBasin(me);
      hangs(o, 1);
      // Now and then the gold catches the light.
      o.basin.glint = now => { const t = (now - o.from) % (2 * BREATH) - BREATH * 1.3; return t < 0 || t > 560 ? 0 : t < 130 || t > 430 ? 1 : 2; };
      changesBy(o.basin, now => (o.basin.hidden ? 0 : o.basin.glint(now)));
    },
    sleeping(me, now) {
      const o = me.napGear;
      if (!o?.from) return;
      me.pose.variant = !hasBasin(me) ? null : (now - o.from) % BREATH < BREATH * 0.42 ? 'snore' : BARE;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, o = me.napGear;
      if (!o) return;
      // (With a hat on there is nothing to take off the lance.)
      if (o.basin && !hasBasin(me)) { props.delete(o.basin); o.basin = null; }
      p.variant = o.basin ? BARE : null;
      if (o.basin) o.basin.glint = null;
      // All there? All there.
      p.eyes = 'wide';
      await wait(320, g);
      p.armL = 'side'; p.armR = 'side';
      const { lance } = o, right = lance.side > 0, arm = right ? 'armR' : 'armL';
      p.eyes = right ? 'right' : 'left';
      await wait(300, g);
      if (o.basin) {
        p[arm] = 'up';
        await animate(420, g, t => hangs(o, 1 - easeOut(t)));
        props.delete(o.basin); o.basin = null;
        p.variant = null;
        await wait(140, g);
        p[arm] = 'side';
      }
      await animate(360, g, t => lance.stands(1 - easeInOut(t)));
      put(me);
      p.eyes = 'center';
      await wait(160, g);
    },
    cutShort: put,
  },
};
