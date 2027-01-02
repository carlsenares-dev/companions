// Steam Friends' Snooze status: dim the client, close the eyes, a quiet gray status dot.
import { napTint, endDrawing } from './temporary.js';
import { wait, animate } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import { dim } from './sleepmode.js';
import { clientCard } from './steamparts.js';

const naps = new WeakMap();

export default {
  label: 'Snooze',
  sleep: {
    cutShort: endDrawing,
    async fallAsleep(g) {
      const me = g.me;
      Object.assign(me.pose, { eyes: 'closed', armL: 'side', armR: 'side' });
      await say(g, 'Snooze', 650);
      const dot = clientCard(me, { icon: 'dot', text: '', iconInk: '#92A2AE',
        at: () => pointOf(me, [me.design.body.art[0].length - 2, me.design.body.art.length + 1]) });
      naps.set(me, dot);
      dot.level = 0;
      napTint(me, c => props.has(dot) ? dim(c, dot.level * 0.7) : c);
      await animate(550, g, t => { dot.level = t; dot.k = t; });
    },
    zeds: me => ({ x: me.x + 4 * me.s, y: (me.bbox?.t ?? me.y - 13 * me.s) + 2 * me.s }),
    async wakeUp(g) {
      const me = g.me, dot = naps.get(me);
      naps.delete(me);
      if (!dot) return;
      try {
        dot.iconInk = '#67C1F5'; me.pose.eyes = 'center';
        await animate(350, g, t => { dot.level = 1 - t; });
        await wait(350, g);
        await animate(180, g, t => { dot.k = 1 - t; });
      } finally { props.delete(dot); endDrawing(me); }
    },
  },
};
