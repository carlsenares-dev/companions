import { animate, wait } from '../core.js';
import { snapShape } from '../companion.js';
import { props } from '../stage.js';
import { backToFull, dropProp, dryness, showLook } from './drydown.js';
import { letDown } from './letdown.js';

export default {
  label: 'Dust mote',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, folds = ['nubs2', 'nubs1', 'tuck1', 'tuck2', 'tun'];
    let dry, drop;
    function fold(t) {
      dry ??= dryness(me);
      if (dry.edge === null) dry.to = t;
      const look = folds[Math.round(t * 4)];
      if (me.pose.variant !== look) showLook(me, look);
      me.pose.eyes = 'closed';
    }
    return letDown(spot, g, from, {
      opens: 540, sink: 14, sway: [9, 1850],
      leave: g => animate(650, g, fold),
      frame({ open, swing, t }) {
        if (!open) return;
        fold(open);
        me.rotAround = 'center';
        me.rot = swing * (1.3 + 0.6 * Math.cos(t / 150));
        me.jump = 3 * me.s * swing ** 2;
      },
      async lands(g) {
        if (!dry) return;
        showLook(me, 'tun', true);
        drop = dropProp(me);
        await animate(370, g, t => {
          drop.k = Math.min(1, t * 3);
          drop.x = me.x;
          drop.y = me.y + (Math.min(-me.shape.bh, me.rig?.hatTop ?? 0) - 9 + 10 * t ** 3) * me.s;
        });
        props.delete(drop);
        await animate(460, g, t => { dry.edge = dry.from = t; fold(1 - t); });
        dry.edge = null;
        showLook(me, null);
        me.pose.eyes = 'wide';
        await wait(180, g);
      },
      clean() { props.delete(drop); backToFull(me, dry); snapShape(me); },
    });
  },
};
