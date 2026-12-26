// Still at attention. The lever creeps up, the jaw falls open, and he cracks his own snore.
import { clockNow } from '../clock.js';
import { wait, animate, clamp, easeInOut } from '../core.js';
import { sprite, blit } from '../pixels.js';
import { props } from '../stage.js';
import { standHere } from '../acts.js';
import { turnTo } from './jump.js';
import { jaw } from './woodenjaw.js';

const Z = sprite('bbb\n..b\n.b.\nb..\nbbb', { b: '#7995DA' }, -1, -2);
const upper = Z.filter(([, row]) => row < 0), lower = Z.filter(([, row]) => row >= 0);

function stop(me) {
  props.delete(me.napGear);
  me.napGear = null;
  jaw(me, 0);
}

export default {
  label: 'Cracks a snore',
  sleep: {
    zeds: () => false,
    async fallAsleep(g) {
      const me = g.me;
      standHere(me);
      turnTo(me, me.face || 1);
      me.pose.armR = 2.8;
      await wait(420, g);
      await animate(600, g, t => { me.pose.armR = 2.8 * (1 - easeInOut(t)); });
      me.pose.eyes = 'closed';
      const drawn = t => t >= 0.36 && t <= 0.94;
      const o = me.napGear = { kind: 'snore', owner: me, start: clockNow(), t: 0, redraw: () => drawn(o.t) ? 'drift' : 'still' };
      o.drawFront = now => {
        const t = o.t, s = me.s, at = (x, y, art) => blit(art, me.x + me.face * x * s, me.y + y * s, s, now);
        if (!drawn(t)) return;
        if (t < 0.8) {
          const up = Math.sin(Math.PI * (t - 0.36) / 0.44);
          at(5 + 6 * up, -7 - 10 * up, Z);
        } else {
          const k = (t - 0.8) / 0.14;
          // Two intact pieces spring apart and fall, just clear of the ledge.
          at(5 + 6 * k, -7 - 7 * k + 9 * k * k, upper);
          at(5 + 10 * k, -7 + 4 * k * k, lower);
        }
      };
      props.add(o);
    },
    sleeping(me, now) {
      const o = me.napGear;
      if (!o) return;
      me.pose.breath = false;
      const t = o.t = (now - o.start) % 4000 / 4000;
      jaw(me, easeInOut(clamp(Math.min(t / 0.42, (0.8 - t) / 0.045), 0, 1)));
    },
    async wakeUp(g) {
      const me = g.me;
      stop(me);
      me.pose.eyes = 'wide';
      await wait(320, g);
      turnTo(me, 0);
      me.pose.eyes = 'center';
      await wait(220, g);
    },
    cutShort: stop,
  },
};
