// A patient raised hand, acknowledged with a little nod before it lowers again.
import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { popIn } from './badge.js';
import { mark, HAND, above } from './teamsui.js';

export default {
  label: 'Raises hand',
  size: 'small',
  async idle(g) {
    const me = g.me;
    standHere(me); setShape(me, 'normal', 'front');
    const hand = mark(me, HAND, () => ({ ...above(me, 5), x: me.x + 5 * me.s }));
    hand.k = 0;
    try {
      me.pose.armR = 'up'; me.pose.eyes = 'up';
      await animate(260, g, t => { hand.k = popIn(t); });
      await wait(1700, g);
      me.pose.eyes = 'closed';
      await animate(350, g, t => { me.bob = Math.sin(t * Math.PI) * me.s; });
      me.bob = 0; me.pose.eyes = 'center';
      await animate(220, g, t => { hand.k = 1 - t; });
    } finally {
      props.delete(hand); me.bob = 0; Object.assign(me.pose, { armR: 'side', eyes: 'center' });
    }
  },
};
